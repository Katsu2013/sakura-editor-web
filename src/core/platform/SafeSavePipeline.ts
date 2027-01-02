/**
 * 安全なファイル保存パイプライン（ハイブリッド非破壊方式）
 *
 * File System Access 仕様上、showSaveFilePicker() で既存ファイルを選択すると
 * メソッドが戻る前に既存ファイルが 0 バイト化される。
 * - 経路 A（主経路: showDirectoryPicker 利用可能時）:
 *   フォルダ選択＋ファイル名確定を先に行い、既存ファイルを変更しない状態で
 *   実名基準の保存時マクロ -> EditorConfig -> 欠落チェック -> エンコード -> 原本バックアップ ->
 *   createWritable({ keepExistingData: false }) + close() 成功時差し替え（失敗時 abort()）を実行する。
 * - 経路 B（フォールバック: showDirectoryPicker 非対応／SecurityError ブロック時）:
 *   中止し得る全処理を showSaveFilePicker() より前に完了させる。
 *   長時間のマクロ・変換で transient activation が切れた場合は再試行導線へ誘導する。
 */

export type SaveFileFilterId = 'text' | 'cpp' | 'js' | 'md' | 'all';

export const SAVE_FILE_FILTERS: Array<{
  id: SaveFileFilterId;
  label: string;
  description: string;
  extensions: string[];
}> = [
  {
    id: 'text',
    label: 'テキスト文書 (*.txt;*.log;*.ini;*.mac)',
    description: 'テキストファイル (*.txt;*.c;*.cpp;*.js;*.py;*.*)',
    extensions: ['.txt', '.log', '.ini', '.mac'],
  },
  {
    id: 'cpp',
    label: 'C/C++ ソース (*.c;*.cpp;*.h)',
    description: 'C/C++ ソースファイル',
    extensions: ['.c', '.cpp', '.h'],
  },
  {
    id: 'js',
    label: 'JavaScript / TypeScript (*.js;*.ts)',
    description: 'JavaScript / TypeScript ファイル',
    extensions: ['.js', '.ts'],
  },
  {
    id: 'md',
    label: 'Markdown (*.md)',
    description: 'Markdown 文書',
    extensions: ['.md'],
  },
  {
    id: 'all',
    label: 'すべてのファイル (*.*)',
    description: 'すべてのファイル',
    extensions: ['.txt', '.c', '.cpp', '.h', '.js', '.ts', '.py', '.html', '.md', '.log', '.ini', '.mac'],
  },
];

export interface WritableStreamLike {
  write(data: Uint8Array): Promise<void>;
  close(): Promise<void>;
  abort?(reason?: unknown): Promise<void>;
}

export interface FileHandleLike {
  name?: string;
  getFile(): Promise<{ name?: string; size: number; arrayBuffer(): Promise<ArrayBuffer> }>;
  createWritable(options?: { keepExistingData?: boolean }): Promise<WritableStreamLike>;
}

export interface DirectoryHandleLike {
  name?: string;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<FileHandleLike>;
}

export type SaveAbortReason =
  | 'skipped-unmodified'
  | 'invalid-filename'
  | 'overwrite-declined'
  | 'macro'
  | 'lossy'
  | 'backup-warning'
  | 'picker-abort'
  | 'picker-activation-lost'
  | 'overwrite-backup';

export interface SafeSavePipelineResult {
  saved: boolean;
  via: 'none' | 'directory' | 'picker' | 'overwrite' | 'download';
  handle?: FileHandleLike;
  textToSave?: string;
  encoded?: Uint8Array;
  abortedAt?: SaveAbortReason;
  abortedMessage?: string;
}

export function isNotFoundError(err: unknown): boolean {
  return Boolean(err && typeof err === 'object' && (err as { name?: string }).name === 'NotFoundError');
}

export function isDirectorySecurityError(err: unknown): boolean {
  return Boolean(err && typeof err === 'object' && (err as { name?: string }).name === 'SecurityError');
}

/**
 * Chrome の transient activation 切れ（ユーザー操作要件失効）による SecurityError を判定する。
 */
export function isTransientActivationError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; message?: string };
  if (e.name !== 'SecurityError') return false;
  const msg = (e.message || '').toLowerCase();
  return msg.includes('user gesture') || msg.includes('user activation') || msg.includes('transient');
}

/**
 * 経路 A（dirHandle.getFileHandle）で安全に使える単一ファイル名を検証する。
 * パス区切り・制御文字・Windows 予約文字・ドットのみの名前を拒否する。
 */
export function validateSaveFileName(name: string): { valid: boolean; reason?: string } {
  const trimmed = name.trim();
  if (!trimmed) {
    return { valid: false, reason: 'ファイル名を入力してください。' };
  }
  if (trimmed === '.' || trimmed === '..') {
    return { valid: false, reason: 'ファイル名に「.」または「..」は使用できません。' };
  }
  if (/[\\/:*?"<>|]/.test(trimmed)) {
    return { valid: false, reason: 'ファイル名に使用できない文字（\\ / : * ? " < > | など）が含まれています。' };
  }
  for (let i = 0; i < trimmed.length; i++) {
    if (trimmed.charCodeAt(i) < 0x20) {
      return { valid: false, reason: 'ファイル名に制御文字は使用できません。' };
    }
  }
  return { valid: true };
}

/**
 * FileSystemFileHandle への安全な書き込み。
 * keepExistingData: false で一時領域（スワップファイル）へ書き出し、close() 成功時にのみ差し替える。
 * write()/close() 失敗時は abort() で一時変更を破棄しロックを解放してから再送出する。
 */
export async function writeFileHandleAtomically(
  handle: FileHandleLike,
  data: Uint8Array
): Promise<void> {
  const writable = await handle.createWritable({ keepExistingData: false });
  try {
    await writable.write(data);
    await writable.close();
  } catch (err) {
    if (typeof writable.abort === 'function') {
      try {
        await writable.abort(err);
      } catch {
        // abort 自体の失敗で元の例外を隠蔽しない
      }
    }
    throw err;
  }
}

export interface PrePreparedSavePayload {
  textToSave: string;
  encoded: Uint8Array;
}

export interface ExecuteSafeDirectorySaveParams {
  directoryHandle: DirectoryHandleLike;
  fileName: string;
  exportOnly: boolean;
  /** 既存ファイルが検出されたときの上書き確認。false で一切変更せず中止する。 */
  confirmOverwrite: (existingHandle: FileHandleLike, fileName: string) => boolean;
  /** 保存時自動実行マクロ。確定した実ファイル名（fileName）を渡す。 */
  runMacros?: (actualFileName: string) => Promise<{ proceedSave: boolean; abortedMessage?: string }>;
  /** マクロ完了後の本文取得と EditorConfig 適用（実ファイル名基準）。 */
  buildTextToSave: (actualFileName: string) => { textToSave: string; captureSnapshot?: () => void };
  ensureEncodingLoaded?: () => Promise<void>;
  confirmLossless: (textToSave: string) => boolean;
  encode: (textToSave: string) => Uint8Array;
  /** 既存ファイルがある場合、書き込み前に原本バイトを退避。false を返すと中止する。 */
  backupExistingTarget?: (existingHandle: FileHandleLike) => Promise<boolean>;
  writeHandle?: (handle: FileHandleLike, data: Uint8Array) => Promise<void>;
}

/**
 * 経路 A（主経路）: showDirectoryPicker() で取得したフォルダへの非破壊保存。
 * 既存ファイル有無を getFileHandle({ create: false }) で非破壊確認したうえで、
 * 確定した実ファイル名でマクロ・EditorConfig・欠落チェック・エンコード・バックアップ・書込を行う。
 */
export async function executeSafeDirectorySave(
  params: ExecuteSafeDirectorySaveParams
): Promise<SafeSavePipelineResult> {
  const cleanName = params.fileName.trim();
  const check = validateSaveFileName(cleanName);
  if (!check.valid) {
    return {
      saved: false,
      via: 'none',
      abortedAt: 'invalid-filename',
      abortedMessage: check.reason,
    };
  }

  // 1. 既存ファイルの有無を非破壊に確認（create: false）
  let existingHandle: FileHandleLike | undefined;
  try {
    existingHandle = await params.directoryHandle.getFileHandle(cleanName, { create: false });
  } catch (err) {
    if (!isNotFoundError(err)) {
      throw err;
    }
  }

  // 2. 既存ファイルと同名の場合は上書き確認（キャンセル時は無変更）
  if (existingHandle && !params.confirmOverwrite(existingHandle, cleanName)) {
    return { saved: false, via: 'none', abortedAt: 'overwrite-declined' };
  }

  // 3. 確定した実ファイル名で保存時自動実行マクロを実行
  if (!params.exportOnly && params.runMacros) {
    const macroOutcome = await params.runMacros(cleanName);
    if (!macroOutcome.proceedSave) {
      return {
        saved: false,
        via: 'none',
        abortedAt: 'macro',
        abortedMessage: macroOutcome.abortedMessage,
      };
    }
  }

  // 4. 実ファイル名で本文取得＋EditorConfig 整形＋スナップショット確保
  const { textToSave, captureSnapshot } = params.buildTextToSave(cleanName);
  captureSnapshot?.();

  // 5. 欠落チェック＋ユーザー確認
  if (params.ensureEncodingLoaded) {
    await params.ensureEncodingLoaded();
  }
  if (!params.confirmLossless(textToSave)) {
    return { saved: false, via: 'none', abortedAt: 'lossy', textToSave };
  }

  // 6. エンコード
  const encoded = params.encode(textToSave);

  // 7. 既存ファイルがあれば、書き込み前に原本バイトを読み取って退避
  if (existingHandle && params.backupExistingTarget) {
    const backupProceed = await params.backupExistingTarget(existingHandle);
    if (!backupProceed) {
      return {
        saved: false,
        via: 'none',
        handle: existingHandle,
        abortedAt: 'overwrite-backup',
        textToSave,
        encoded,
      };
    }
  }

  // 8. 既存なら既存ハンドル、新規なら create: true でハンドル取得して一時領域へ書き込み＋close() で差し替え
  const targetHandle =
    existingHandle ?? (await params.directoryHandle.getFileHandle(cleanName, { create: true }));
  const writer = params.writeHandle ?? writeFileHandleAtomically;
  await writer(targetHandle, encoded);

  return {
    saved: true,
    via: 'directory',
    handle: targetHandle,
    textToSave,
    encoded,
  };
}

export interface ExecuteSafeSaveParams {
  exportOnly: boolean;
  saveAs: boolean;
  existingHandle?: FileHandleLike;
  isModified: boolean;
  saveWithoutChange: boolean;
  targetTitle: string;
  hasSaveFilePicker: boolean;
  /** transient activation 切れ後の再試行時に、準備済みデータを再利用する。 */
  prePrepared?: PrePreparedSavePayload;
  /** 保存時自動実行マクロ。GetSaveFilename() には proposedFileName（別名保存時は候補名）を渡す。 */
  runMacros?: (proposedFileName: string) => Promise<{ proceedSave: boolean; abortedMessage?: string }>;
  /** マクロ完了後の本文取得と EditorConfig 適用。 */
  buildTextToSave: (proposedFileName: string) => { textToSave: string; captureSnapshot?: () => void };
  /** 文字コード辞書の事前ロード。 */
  ensureEncodingLoaded?: () => Promise<void>;
  /** 欠落文字チェック＋ユーザー確認。false を返すとピッカー・書込を行わず中止する。 */
  confirmLossless: (textToSave: string) => boolean;
  /** バイト列へのエンコード。例外送出時はピッカー・書込を行わず中止する。 */
  encode: (textToSave: string) => Uint8Array;
  /** 別名保存時のバックアップ不可事前確認（ピッカー前）。 */
  confirmSaveAsBackup: () => boolean;
  /** showSaveFilePicker() 呼び出し。AbortError 時は undefined を返すか再送出する。 */
  pickSaveFile?: () => Promise<FileHandleLike | undefined>;
  /** 別名保存／ダウンロード時の保存元文書 rawBytes 退避。 */
  backupSourceBytes?: () => void;
  /** 通常上書き時の既存ファイル原本退避。false を返すと createWritable() を呼ばず中止する。 */
  backupExistingTarget?: (handle: FileHandleLike) => Promise<boolean>;
  /** ピッカー非対応環境でのダウンロード保存。 */
  downloadFile?: (encoded: Uint8Array) => void;
  /** 書き込み実装差し替え用（既定は writeFileHandleAtomically）。 */
  writeHandle?: (handle: FileHandleLike, data: Uint8Array) => Promise<void>;
}

/**
 * 経路 B（フォールバック／通常上書き／ダウンロード）:
 * 中止可能な全工程を破壊的確定（showSaveFilePicker / createWritable）の前に完了させる保存オーケストレーター。
 */
export async function executeSafeSave(
  params: ExecuteSafeSaveParams
): Promise<SafeSavePipelineResult> {
  const {
    exportOnly,
    saveAs,
    existingHandle,
    isModified,
    saveWithoutChange,
    targetTitle,
    hasSaveFilePicker,
    prePrepared,
  } = params;

  const initialHandle = exportOnly ? undefined : existingHandle;
  if (!exportOnly && !saveAs && initialHandle && !isModified && !saveWithoutChange) {
    return { saved: false, via: 'none', abortedAt: 'skipped-unmodified' };
  }

  let textToSave: string;
  let encoded: Uint8Array;

  if (prePrepared) {
    textToSave = prePrepared.textToSave;
    encoded = prePrepared.encoded;
  } else {
    // 別名保存時はまだ showSaveFilePicker() を呼ばないため、確定前の候補名を渡す。
    // 通常上書き時は既存の fileHandle.name を使用する。
    const proposedFileName =
      !saveAs && initialHandle?.name ? initialHandle.name : targetTitle;

    // 1. 中止可能工程: 保存時自動実行マクロ（ピッカー前）
    if (!exportOnly && params.runMacros) {
      const macroOutcome = await params.runMacros(proposedFileName);
      if (!macroOutcome.proceedSave) {
        return {
          saved: false,
          via: 'none',
          abortedAt: 'macro',
          abortedMessage: macroOutcome.abortedMessage,
        };
      }
    }

    // 2. 中止可能工程: スナップショット確保＋本文取得＋EditorConfig 整形（ピッカー前）
    const built = params.buildTextToSave(proposedFileName);
    textToSave = built.textToSave;
    built.captureSnapshot?.();

    // 3. 中止可能工程: 文字コード欠落チェック＋ユーザー確認（ピッカー前）
    if (params.ensureEncodingLoaded) {
      await params.ensureEncodingLoaded();
    }
    if (!params.confirmLossless(textToSave)) {
      return { saved: false, via: 'none', abortedAt: 'lossy', textToSave };
    }

    // 4. 中止可能工程: エンコード（ピッカー前）
    encoded = params.encode(textToSave);
  }

  // 5. 保存先確定・バックアップ退避
  const needsPicker = saveAs || !initialHandle;
  let handle: FileHandleLike | undefined = initialHandle;
  let pickedViaSavePicker = false;

  if (needsPicker) {
    if (hasSaveFilePicker && params.pickSaveFile) {
      // File System Access 仕様上、showSaveFilePicker() 選択時点で既存ファイルが 0 バイト化されるため
      // バックアップ不可の事前確認をピッカー前に行う（再試行時も確認済みなら呼び出し側で制御）。
      if (!prePrepared && !params.confirmSaveAsBackup()) {
        return { saved: false, via: 'none', abortedAt: 'backup-warning', textToSave, encoded };
      }
      let picked: FileHandleLike | undefined;
      try {
        picked = await params.pickSaveFile();
      } catch (pickerErr) {
        if (isTransientActivationError(pickerErr)) {
          return {
            saved: false,
            via: 'none',
            abortedAt: 'picker-activation-lost',
            abortedMessage:
              '準備処理に時間がかかったため、ブラウザの操作要件（transient activation）が失効し保存ダイアログを開けませんでした。下のボタンから保存ダイアログを開き直してください。',
            textToSave,
            encoded,
          };
        }
        throw pickerErr;
      }
      if (!picked) {
        return { saved: false, via: 'none', abortedAt: 'picker-abort', textToSave, encoded };
      }
      handle = picked;
      pickedViaSavePicker = true;
    }
  }

  // 6. ダウンロード経路（ピッカー非対応環境）
  if (!handle) {
    params.backupSourceBytes?.();
    params.downloadFile?.(encoded);
    return { saved: true, via: 'download', textToSave, encoded };
  }

  // 7. バックアップ退避（別名保存時は保存元のみ／通常上書き時は書き込み前に保存先原本を退避）
  if (pickedViaSavePicker) {
    params.backupSourceBytes?.();
  } else if (params.backupExistingTarget) {
    const backupProceed = await params.backupExistingTarget(handle);
    if (!backupProceed) {
      return {
        saved: false,
        via: 'none',
        handle,
        abortedAt: 'overwrite-backup',
        textToSave,
        encoded,
      };
    }
  }

  // 8. 書き込み（失敗時は abort() して一時変更を破棄）
  const writer = params.writeHandle ?? writeFileHandleAtomically;
  await writer(handle, encoded);

  return {
    saved: true,
    via: pickedViaSavePicker ? 'picker' : 'overwrite',
    handle,
    textToSave,
    encoded,
  };
}
