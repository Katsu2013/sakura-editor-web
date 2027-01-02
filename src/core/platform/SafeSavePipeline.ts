/**
 * 安全なファイル保存パイプライン
 *
 * File System Access 仕様上、showSaveFilePicker() で既存ファイルを選択すると
 * メソッドが戻る前に既存ファイルが 0 バイト化される。
 * そのため、中止し得る処理（保存時自動実行マクロ、EditorConfig 整形、
 * 文字コード欠落チェックとユーザー確認、エンコード）をすべて
 * ピッカー／createWritable() より前に完了させる。
 */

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

export type SaveAbortReason =
  | 'skipped-unmodified'
  | 'macro'
  | 'lossy'
  | 'backup-warning'
  | 'picker-abort'
  | 'overwrite-backup';

export interface SafeSavePipelineResult {
  saved: boolean;
  via: 'none' | 'picker' | 'overwrite' | 'download';
  handle?: FileHandleLike;
  textToSave?: string;
  encoded?: Uint8Array;
  abortedAt?: SaveAbortReason;
  abortedMessage?: string;
}

/**
 * FileSystemFileHandle への安全な書き込み。
 * keepExistingData: false で一時領域へ書き出し、close() で差し替える。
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

export interface ExecuteSafeSaveParams {
  exportOnly: boolean;
  saveAs: boolean;
  existingHandle?: FileHandleLike;
  isModified: boolean;
  saveWithoutChange: boolean;
  targetTitle: string;
  hasSaveFilePicker: boolean;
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
  } = params;

  const initialHandle = exportOnly ? undefined : existingHandle;
  if (!exportOnly && !saveAs && initialHandle && !isModified && !saveWithoutChange) {
    return { saved: false, via: 'none', abortedAt: 'skipped-unmodified' };
  }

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
  const { textToSave, captureSnapshot } = params.buildTextToSave(proposedFileName);
  captureSnapshot?.();

  // 3. 中止可能工程: 文字コード欠落チェック＋ユーザー確認（ピッカー前）
  if (params.ensureEncodingLoaded) {
    await params.ensureEncodingLoaded();
  }
  if (!params.confirmLossless(textToSave)) {
    return { saved: false, via: 'none', abortedAt: 'lossy', textToSave };
  }

  // 4. 中止可能工程: エンコード（ピッカー前）
  const encoded = params.encode(textToSave);

  // 5. 保存先確定・バックアップ退避
  const needsPicker = saveAs || !initialHandle;
  let handle: FileHandleLike | undefined = initialHandle;
  let pickedViaSavePicker = false;

  if (needsPicker) {
    if (hasSaveFilePicker && params.pickSaveFile) {
      // File System Access 仕様上、showSaveFilePicker() 選択時点で既存ファイルが 0 バイト化されるため
      // バックアップ不可の事前確認をピッカー前に行う。
      if (!params.confirmSaveAsBackup()) {
        return { saved: false, via: 'none', abortedAt: 'backup-warning', textToSave, encoded };
      }
      const picked = await params.pickSaveFile();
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
