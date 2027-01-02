/**
 * ブラウザ環境 (Web SPA) でのメモリ枯渇・フリーズを防ぐファイルサイズ上限定義
 */
export const MAX_EDITOR_FILE_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB (ハード上限)
export const WARN_EDITOR_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB (確認警告)
export const MAX_GREP_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB (フォルダGrep対象上限)
export const MAX_CONFIG_FILE_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB (設定/マクロ/辞書ファイル上限)

export interface FileSizeCheckResult {
  allowed: boolean;
  needsConfirmation: boolean;
  message?: string;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * エディタで開くファイルのサイズ検証
 */
export function evaluateEditorFileSize(
  file: { name: string; size: number },
  maxBytes: number = MAX_EDITOR_FILE_SIZE_BYTES,
  warnBytes: number = WARN_EDITOR_FILE_SIZE_BYTES
): FileSizeCheckResult {
  if (file.size > maxBytes) {
    return {
      allowed: false,
      needsConfirmation: false,
      message: `ファイル「${file.name}」のサイズ（${formatBytes(file.size)}）が上限（${formatBytes(maxBytes)}）を超えているため開けません。`,
    };
  }
  if (file.size > warnBytes) {
    return {
      allowed: true,
      needsConfirmation: true,
      message: `ファイル「${file.name}」は大きいため（${formatBytes(file.size)}）、読み込みや描画に時間がかかる場合があります。開きますか？`,
    };
  }
  return { allowed: true, needsConfirmation: false };
}

/**
 * 設定・マクロ・辞書ファイル等の読み込みサイズ検証
 */
export function evaluateConfigFileSize(
  file: { name: string; size: number },
  maxBytes: number = MAX_CONFIG_FILE_SIZE_BYTES
): FileSizeCheckResult {
  if (file.size > maxBytes) {
    return {
      allowed: false,
      needsConfirmation: false,
      message: `ファイル「${file.name}」のサイズ（${formatBytes(file.size)}）が上限（${formatBytes(maxBytes)}）を超えています。`,
    };
  }
  return { allowed: true, needsConfirmation: false };
}

/**
 * UI確認付きでエディタ用ファイルサイズを検証する
 */
export function confirmEditorFileSize(
  file: { name: string; size: number },
  options?: { warnEnabled?: boolean; warnThresholdMb?: number }
): boolean {
  const warnBytes =
    options?.warnEnabled === false
      ? Number.POSITIVE_INFINITY
      : options?.warnThresholdMb !== undefined
        ? Math.max(1, options.warnThresholdMb) * 1024 * 1024
        : WARN_EDITOR_FILE_SIZE_BYTES;
  const res = evaluateEditorFileSize(file, MAX_EDITOR_FILE_SIZE_BYTES, warnBytes);
  if (!res.allowed) {
    if (res.message) alert(res.message);
    return false;
  }
  if (res.needsConfirmation && res.message) {
    return confirm(res.message);
  }
  return true;
}

/**
 * UI警告付きで設定/マクロ用ファイルサイズを検証する
 */
export function checkConfigFileSize(file: { name: string; size: number }): boolean {
  const res = evaluateConfigFileSize(file);
  if (!res.allowed) {
    if (res.message) alert(res.message);
    return false;
  }
  return true;
}

export const SAVE_AS_BACKUP_LIMITATION_MESSAGE =
  '別名保存で既存ファイルを選んで上書きする場合、ブラウザの仕様により上書き先の原本はバックアップできません（保存元文書の原本のみ退避します）。続けますか？';

/**
 * showSaveFilePicker() を呼ぶ前に、バックアップ有効時のみ事前確認を行う。
 * キャンセル時は false を返し、ピッカーを開かずに保存を中止する。
 */
export function confirmSaveAsBackupBeforePicker(
  backupEnabled: boolean,
  confirmFn: (message: string) => boolean = (msg) => window.confirm(msg)
): boolean {
  if (!backupEnabled) return true;
  return confirmFn(SAVE_AS_BACKUP_LIMITATION_MESSAGE);
}
