import React, { useState } from 'react';
import type { CharacterEncoding, LineEnding } from '../../../core/buffer/types';

export interface SaveAsParams {
  fileName: string;
  encoding: CharacterEncoding;
  lineEnding: LineEnding | 'keep';
  bom?: boolean;
}

interface SaveAsDialogProps {
  isOpen: boolean;
  currentTitle: string;
  currentEncoding: CharacterEncoding;
  currentLineEnding: LineEnding;
  currentHasBom?: boolean;
  onClose: () => void;
  onSave: (params: SaveAsParams) => void;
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
  currentTitle,
  currentEncoding,
  currentLineEnding,
  currentHasBom,
  onClose,
  onSave,
}) => {
  const [fileName, setFileName] = useState<string>(defaultSuggestedFileName(currentTitle));
  const [baseEncoding, setBaseEncoding] = useState<BaseEncodingChoice>(toBaseEncoding(currentEncoding));
  const [withBom, setWithBom] = useState<boolean>(toInitialBom(currentEncoding, currentHasBom));
  const [lineEnding, setLineEnding] = useState<LineEnding | 'keep'>('keep');

  const [prevSync, setPrevSync] = useState({ isOpen, currentTitle, currentEncoding, currentLineEnding, currentHasBom });
  if (
    prevSync.isOpen !== isOpen ||
    prevSync.currentTitle !== currentTitle ||
    prevSync.currentEncoding !== currentEncoding ||
    prevSync.currentLineEnding !== currentLineEnding ||
    prevSync.currentHasBom !== currentHasBom
  ) {
    setPrevSync({ isOpen, currentTitle, currentEncoding, currentLineEnding, currentHasBom });
    if (isOpen) {
      setFileName(defaultSuggestedFileName(currentTitle));
      setBaseEncoding(toBaseEncoding(currentEncoding));
      setWithBom(toInitialBom(currentEncoding, currentHasBom));
      setLineEnding('keep');
    }
  }

  if (!isOpen) return null;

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

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = fileName.trim();
    if (!trimmed) {
      alert('ファイル名を入力してください。');
      return;
    }
    onSave({
      fileName: trimmed,
      encoding: resolveFinalEncoding(),
      lineEnding,
      bom: supportsBom ? withBom : false,
    });
  };

  return (
    <div className="sakura-dialog-overlay" onClick={onClose}>
      <div
        className="sakura-dialog-window"
        onClick={(e) => e.stopPropagation()}
        style={{ width: '440px', maxWidth: 'calc(100vw - 24px)' }}
      >
        <div className="sakura-dialog-titlebar">
          <span>名前を付けて保存</span>
          <span style={{ cursor: 'pointer', padding: '0 4px' }} onClick={onClose}>
            ✕
          </span>
        </div>

        <form className="sakura-dialog-body" onSubmit={handleSubmit}>
          <div style={{ marginBottom: '10px' }}>
            <label style={{ display: 'block', marginBottom: '4px', fontWeight: 'bold' }}>
              ファイル名(N):
            </label>
            <input
              type="text"
              value={fileName}
              onChange={(e) => setFileName(e.target.value)}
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
              title="UTF-8 選択時に BOM (Byte Order Mark) の有無を指定できます"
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

          <div
            style={{
              fontSize: '11px',
              color: '#555',
              background: '#f5f5f5',
              border: '1px solid #d4d0c8',
              padding: '5px 8px',
              marginBottom: '12px',
              lineHeight: '1.4',
            }}
          >
            ※本家サクラエディタ Ver. 2.4.3 準拠のエンコード指定で保存します。対応ブラウザではこの後、保存先フォルダー選択ダイアログが開きます。
          </div>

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
