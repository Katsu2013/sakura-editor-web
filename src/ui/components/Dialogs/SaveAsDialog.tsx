import React, { useState } from 'react';
import type { CharacterEncoding, LineEnding } from '../../../core/buffer/types';
import {
  isDirectorySecurityError,
  SAVE_FILE_FILTERS,
  validateSaveFileName,
  type DirectoryHandleLike,
  type SaveFileFilterId,
} from '../../../core/platform/SafeSavePipeline';

export interface SaveAsParams {
  fileName: string;
  encoding: CharacterEncoding;
  lineEnding: LineEnding | 'keep';
  bom?: boolean;
  /** 経路 A（主経路）で選択済みの保存先フォルダハンドル */
  directoryHandle?: DirectoryHandleLike;
  /** 経路 B（標準保存ダイアログ / showSaveFilePicker）を明示指定した場合 true */
  useStandardPicker?: boolean;
  /** 選択中のファイル種類フィルタ ID */
  fileFilter?: SaveFileFilterId;
}

interface SaveAsDialogProps {
  isOpen: boolean;
  mode?: 'save-as' | 'put-file';
  pathHint?: string;
  contentLabel?: string;
  currentTitle: string;
  currentEncoding: CharacterEncoding;
  currentLineEnding: LineEnding;
  currentHasBom?: boolean;
  onClose: () => void;
  onSave: (params: SaveAsParams) => void;
  /** テスト差し替え用: showDirectoryPicker の有無 */
  hasDirectoryPickerOverride?: boolean;
  /** テスト差し替え用: フォルダ選択処理 */
  pickDirectoryOverride?: () => Promise<DirectoryHandleLike | undefined>;
}

type BaseEncodingChoice =
  | 'Shift_JIS'
  | 'ISO-2022-JP'
  | 'EUC-JP'
  | 'UTF-16LE'
  | 'UTF-16BE'
  | 'UTF-8'
  | 'UTF-7'
  | 'CESU-8'
  | 'Latin1';

function toBaseEncoding(enc: CharacterEncoding): BaseEncodingChoice {
  if (enc === 'UTF-8-BOM') return 'UTF-8';
  return enc;
}

function toInitialBom(enc: CharacterEncoding, currentHasBom?: boolean): boolean {
  if (enc === 'UTF-8-BOM') return true;
  if (enc === 'UTF-16LE' || enc === 'UTF-16BE') {
    return currentHasBom !== undefined ? currentHasBom : true;
  }
  if (enc === 'UTF-8') {
    return currentHasBom !== undefined ? currentHasBom : false;
  }
  return false;
}

function defaultSuggestedFileName(title: string): string {
  if (/^\(無題\)\d*$/.test(title) || title === '無題') {
    return `${title}.txt`;
  }
  return title;
}

export const SaveAsDialog: React.FC<SaveAsDialogProps> = ({
  isOpen,
  mode = 'save-as',
  pathHint,
  contentLabel,
  currentTitle,
  currentEncoding,
  currentLineEnding,
  currentHasBom,
  onClose,
  onSave,
  hasDirectoryPickerOverride,
  pickDirectoryOverride,
}) => {
  const hasDirectoryPicker =
    hasDirectoryPickerOverride !== undefined
      ? hasDirectoryPickerOverride
      : typeof window !== 'undefined' && 'showDirectoryPicker' in window;

  const [fileName, setFileName] = useState<string>(defaultSuggestedFileName(currentTitle));
  const [fileFilter, setFileFilter] = useState<SaveFileFilterId>('text');
  const [baseEncoding, setBaseEncoding] = useState<BaseEncodingChoice>(toBaseEncoding(currentEncoding));
  const [withBom, setWithBom] = useState<boolean>(toInitialBom(currentEncoding, currentHasBom));
  const [lineEnding, setLineEnding] = useState<LineEnding | 'keep'>('keep');
  const [directoryHandle, setDirectoryHandle] = useState<DirectoryHandleLike | null>(null);
  const [useStandardPicker, setUseStandardPicker] = useState<boolean>(!hasDirectoryPicker);
  const [folderSecurityError, setFolderSecurityError] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const [prevSync, setPrevSync] = useState({
    isOpen,
    mode,
    currentTitle,
    currentEncoding,
    currentLineEnding,
    currentHasBom,
    hasDirectoryPicker,
  });
  if (
    prevSync.isOpen !== isOpen ||
    prevSync.mode !== mode ||
    prevSync.currentTitle !== currentTitle ||
    prevSync.currentEncoding !== currentEncoding ||
    prevSync.currentLineEnding !== currentLineEnding ||
    prevSync.currentHasBom !== currentHasBom ||
    prevSync.hasDirectoryPicker !== hasDirectoryPicker
  ) {
    setPrevSync({
      isOpen,
      mode,
      currentTitle,
      currentEncoding,
      currentLineEnding,
      currentHasBom,
      hasDirectoryPicker,
    });
    if (isOpen) {
      setFileName(defaultSuggestedFileName(currentTitle));
      setFileFilter('text');
      setBaseEncoding(toBaseEncoding(currentEncoding));
      setWithBom(toInitialBom(currentEncoding, currentHasBom));
      setLineEnding('keep');
      setDirectoryHandle(null);
      setUseStandardPicker(!hasDirectoryPicker);
      setFolderSecurityError(null);
      setValidationError(null);
    }
  }

  if (!isOpen) return null;

  const isPutFile = mode === 'put-file';
  const isPathB = !hasDirectoryPicker || useStandardPicker;
  const isUtf8 = baseEncoding === 'UTF-8';
  const isUtf16 = baseEncoding === 'UTF-16LE' || baseEncoding === 'UTF-16BE';
  const supportsBom = isUtf8 || isUtf16;
  const bomChecked = supportsBom ? withBom : false;
  const bomDisabled = !supportsBom;

  const resolveFinalEncoding = (): CharacterEncoding => {
    if (baseEncoding === 'UTF-8') {
      return withBom ? 'UTF-8-BOM' : 'UTF-8';
    }
    return baseEncoding;
  };

  const handlePickDirectory = async (): Promise<DirectoryHandleLike | null> => {
    setFolderSecurityError(null);
    setValidationError(null);
    try {
      let handle: DirectoryHandleLike | undefined;
      if (pickDirectoryOverride) {
        handle = await pickDirectoryOverride();
      } else if (typeof window !== 'undefined' && 'showDirectoryPicker' in window) {
        handle = await (
          window as unknown as {
            showDirectoryPicker: (opts?: {
              id?: string;
              mode?: 'read' | 'readwrite';
              startIn?: string;
            }) => Promise<DirectoryHandleLike>;
          }
        ).showDirectoryPicker({
          id: 'sakura-save-dir',
          mode: 'readwrite',
          startIn: 'documents',
        });
      }
      if (!handle) return null;
      setDirectoryHandle(handle);
      setUseStandardPicker(false);
      return handle;
    } catch (err: unknown) {
      if (err && typeof err === 'object' && (err as { name?: string }).name === 'AbortError') {
        return null;
      }
      if (isDirectorySecurityError(err)) {
        setFolderSecurityError(
          '選択したフォルダーはブラウザのセキュリティ制限により直接開けません（Desktop / Downloads / Documents 直下などのシステム保護フォルダー）。サブフォルダーを選び直すか、標準保存ダイアログへ切り替えてください。'
        );
        return null;
      }
      const msg = err instanceof Error ? err.message : String(err);
      setValidationError(`フォルダーの選択に失敗しました: ${msg}`);
      return null;
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setValidationError(null);
    const trimmed = fileName.trim();
    if (!isPathB) {
      const check = validateSaveFileName(trimmed);
      if (!check.valid) {
        setValidationError(check.reason || 'ファイル名を確認してください。');
        return;
      }
      let activeDir = directoryHandle;
      if (!activeDir) {
        // 保存ボタン押下（ユーザー操作直後）でフォルダー未選択ならそのままフォルダー選択を開く
        activeDir = await handlePickDirectory();
        if (!activeDir) return;
      }
      onSave({
        fileName: trimmed,
        encoding: resolveFinalEncoding(),
        lineEnding,
        bom: supportsBom ? withBom : false,
        directoryHandle: activeDir,
        useStandardPicker: false,
        fileFilter,
      });
      return;
    }

    if (!trimmed) {
      setValidationError('ファイル名を入力してください。');
      return;
    }
    onSave({
      fileName: trimmed,
      encoding: resolveFinalEncoding(),
      lineEnding,
      bom: supportsBom ? withBom : false,
      useStandardPicker: true,
      fileFilter,
    });
  };

  return (
    <div className="sakura-dialog-overlay" onClick={onClose}>
      <div
        className="sakura-dialog-window"
        role="dialog"
        aria-label={isPutFile ? 'ファイル出力 (PutFile)' : '名前を付けて保存'}
        onClick={(e) => e.stopPropagation()}
        style={{ width: '500px', maxWidth: 'calc(100vw - 24px)' }}
      >
        <div className="sakura-dialog-titlebar">
          <span>{isPutFile ? 'ファイル出力 (PutFile)' : '名前を付けて保存'}</span>
          <span style={{ cursor: 'pointer', padding: '0 4px' }} onClick={onClose}>
            ✕
          </span>
        </div>

        <form className="sakura-dialog-body" onSubmit={(e) => void handleSubmit(e)}>
          {isPutFile && (
            <div
              style={{
                fontSize: '11px',
                color: '#333',
                background: '#eef4ff',
                border: '1px solid #b5c7e3',
                padding: '5px 8px',
                marginBottom: '10px',
                lineHeight: '1.45',
              }}
            >
              マクロ PutFile により「{contentLabel || '本文全体'}」を出力します。
              {pathHint ? (
                <span>
                  <br />
                  引数パス「{pathHint}」へは直接書き込めないため、参照情報としてのみ扱います。
                </span>
              ) : null}
            </div>
          )}

          {hasDirectoryPicker && !useStandardPicker && (
            <div style={{ marginBottom: '10px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                <label style={{ fontWeight: 'bold' }}>保存先フォルダー(D):</label>
                <button
                  type="button"
                  onClick={() => {
                    setFolderSecurityError(null);
                    setUseStandardPicker(true);
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#0055aa',
                    textDecoration: 'underline',
                    cursor: 'pointer',
                    fontSize: '11px',
                    padding: 0,
                  }}
                >
                  標準保存ダイアログを使う
                </button>
              </div>
              <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                <input
                  type="text"
                  readOnly
                  value={directoryHandle ? directoryHandle.name || '(選択済み)' : '未選択'}
                  aria-label="選択中の保存先フォルダー"
                  style={{
                    flex: 1,
                    padding: '4px 6px',
                    boxSizing: 'border-box',
                    border: '1px solid #7f9db9',
                    background: '#f5f5f5',
                    fontSize: '12px',
                    color: directoryHandle ? '#111' : '#666',
                  }}
                />
                <button
                  type="button"
                  className="sakura-dialog-btn"
                  onClick={() => void handlePickDirectory()}
                  style={{ whiteSpace: 'nowrap' }}
                >
                  フォルダー選択(F)...
                </button>
              </div>
            </div>
          )}

          {folderSecurityError && (
            <div
              role="alert"
              style={{
                fontSize: '11px',
                color: '#7a1c1c',
                background: '#fff3f3',
                border: '1px solid #d48a8a',
                padding: '7px 9px',
                marginBottom: '10px',
                lineHeight: '1.45',
              }}
            >
              <div style={{ marginBottom: '6px' }}>{folderSecurityError}</div>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="sakura-dialog-btn"
                  onClick={() => void handlePickDirectory()}
                >
                  別フォルダーを選び直す
                </button>
                <button
                  type="button"
                  className="sakura-dialog-btn"
                  onClick={() => {
                    setFolderSecurityError(null);
                    setUseStandardPicker(true);
                  }}
                >
                  標準保存ダイアログへ切替
                </button>
                <button type="button" className="sakura-dialog-btn" onClick={onClose}>
                  キャンセル
                </button>
              </div>
            </div>
          )}

          {isPathB && hasDirectoryPicker && (
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '6px' }}>
              <button
                type="button"
                onClick={() => {
                  setFolderSecurityError(null);
                  setUseStandardPicker(false);
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#0055aa',
                  textDecoration: 'underline',
                  cursor: 'pointer',
                  fontSize: '11px',
                  padding: 0,
                }}
              >
                フォルダー選択方式（非破壊）に戻す
              </button>
            </div>
          )}

          <div style={{ marginBottom: '10px' }}>
            <label style={{ display: 'block', marginBottom: '4px', fontWeight: 'bold' }}>
              ファイル名(N):
            </label>
            <input
              type="text"
              value={fileName}
              onChange={(e) => {
                setFileName(e.target.value);
                if (validationError) setValidationError(null);
              }}
              autoFocus
              style={{
                width: '100%',
                padding: '4px 6px',
                boxSizing: 'border-box',
                border: '1px solid #7f9db9',
                fontSize: '12px',
              }}
            />
          </div>

          <div style={{ marginBottom: '10px' }}>
            <label style={{ display: 'block', marginBottom: '4px', fontWeight: 'bold' }}>
              ファイルの種類(T):
            </label>
            <select
              value={fileFilter}
              onChange={(e) => setFileFilter(e.target.value as SaveFileFilterId)}
              style={{ width: '100%', padding: '4px', fontSize: '12px' }}
            >
              {SAVE_FILE_FILTERS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-end', marginBottom: '10px' }}>
            <div style={{ flex: 1 }}>
              <label style={{ display: 'block', marginBottom: '4px', fontWeight: 'bold' }}>
                文字コードセット(C):
              </label>
              <select
                value={baseEncoding}
                onChange={(e) => {
                  const next = e.target.value as BaseEncodingChoice;
                  setBaseEncoding(next);
                  if (next === 'UTF-16LE' || next === 'UTF-16BE') {
                    setWithBom(true);
                  } else if (next !== 'UTF-8') {
                    setWithBom(false);
                  }
                }}
                style={{ width: '100%', padding: '4px', fontSize: '12px' }}
              >
                <option value="Shift_JIS">SJIS (Shift_JIS / CP932)</option>
                <option value="ISO-2022-JP">JIS (ISO-2022-JP)</option>
                <option value="EUC-JP">EUC (EUC-JP)</option>
                <option value="UTF-16LE">Unicode (UTF-16LE)</option>
                <option value="UTF-16BE">UnicodeBE (UTF-16BE)</option>
                <option value="UTF-8">UTF-8</option>
                <option value="UTF-7">UTF-7 (RFC 2152)</option>
                <option value="CESU-8">CESU-8</option>
                <option value="Latin1">Latin1 (ISO-8859-1)</option>
              </select>
            </div>

            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                height: '28px',
                padding: '0 4px',
                color: bomDisabled ? '#888' : 'inherit',
                cursor: bomDisabled ? 'default' : 'pointer',
                whiteSpace: 'nowrap',
              }}
              title="UTF-8 / UTF-16 選択時に BOM (Byte Order Mark) の有無を指定できます"
            >
              <input
                type="checkbox"
                checked={bomChecked}
                disabled={bomDisabled}
                onChange={(e) => setWithBom(e.target.checked)}
              />
              <span>BOM(B)</span>
            </label>
          </div>

          <div style={{ marginBottom: '12px' }}>
            <label style={{ display: 'block', marginBottom: '4px', fontWeight: 'bold' }}>
              改行コード(E):
            </label>
            <select
              value={lineEnding}
              onChange={(e) => setLineEnding(e.target.value as LineEnding | 'keep')}
              style={{ width: '100%', padding: '4px', fontSize: '12px' }}
            >
              <option value="keep">変換しない (現在: {currentLineEnding})</option>
              <option value="CRLF">CRLF (Windows標準 \r\n)</option>
              <option value="LF">LF (UNIX / macOS標準 \n)</option>
              <option value="CR">CR (Classic Mac \r)</option>
              <option value="NEL">NEL (U+0085)</option>
              <option value="PS">PS (U+2029)</option>
              <option value="LS">LS (U+2028)</option>
            </select>
          </div>

          {validationError && (
            <div
              role="alert"
              style={{
                fontSize: '11px',
                color: '#7a1c1c',
                background: '#fff3f3',
                border: '1px solid #d48a8a',
                padding: '5px 8px',
                marginBottom: '10px',
              }}
            >
              {validationError}
            </div>
          )}

          {isPathB ? (
            <div
              role="note"
              style={{
                fontSize: '11px',
                color: '#5c4100',
                background: '#fff9e6',
                border: '1px solid #e0c97f',
                padding: '6px 8px',
                marginBottom: '12px',
                lineHeight: '1.45',
              }}
            >
              ※標準保存ダイアログ経路（フォールバック）での注意事項:
              <br />
              ・GetSaveFilename() / EditorConfig は確定前の<strong>候補ファイル名基準</strong>で評価されます。
              <br />
              ・ブラウザ仕様により既存ファイル選択時点で 0 バイト化されるため、上書き承認後の書込失敗（容量不足等）では保存先が空になり得ます。
              {!hasDirectoryPicker && (
                <>
                  <br />
                  ・このブラウザは showDirectoryPicker 非対応のため本経路（またはダウンロード保存）を使用します。
                </>
              )}
            </div>
          ) : (
            <div
              style={{
                fontSize: '11px',
                color: '#555',
                background: '#f5f5f5',
                border: '1px solid #d4d0c8',
                padding: '5px 8px',
                marginBottom: '12px',
                lineHeight: '1.45',
              }}
            >
              ※フォルダー選択方式（非破壊）では、既存ファイルと同名の場合に上書き確認後、実ファイル名基準でマクロ・変換検証・バックアップ退避を行い、一時ファイルへ書き込み成功時のみ差し替えます。
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px' }}>
            <button type="submit" className="sakura-dialog-btn primary">
              保存(S)
            </button>
            <button type="button" className="sakura-dialog-btn" onClick={onClose}>
              キャンセル
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
