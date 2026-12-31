import React, { useState } from 'react';
import type { CharacterEncoding, LineEnding } from '../../../core/buffer/types';

interface EncodingDialogProps {
  isOpen: boolean;
  currentEncoding: CharacterEncoding;
  currentLineEnding: LineEnding;
  currentHasBom?: boolean;
  isReadOnly?: boolean;
  onClose: () => void;
  onApply: (encoding: CharacterEncoding, lineEnding: LineEnding, hasBom?: boolean) => void;
}

function toBaseEncoding(enc: CharacterEncoding): CharacterEncoding {
  return enc === 'UTF-8-BOM' ? 'UTF-8' : enc;
}

function supportsBomOption(enc: CharacterEncoding): boolean {
  return enc === 'UTF-8' || enc === 'UTF-16LE' || enc === 'UTF-16BE' || enc === 'CESU-8';
}

export const EncodingDialog: React.FC<EncodingDialogProps> = ({
  isOpen,
  currentEncoding,
  currentLineEnding,
  currentHasBom,
  isReadOnly = false,
  onClose,
  onApply,
}) => {
  const initialBase = toBaseEncoding(currentEncoding);
  const initialBom =
    currentEncoding === 'UTF-8-BOM'
      ? true
      : currentHasBom !== undefined
        ? currentHasBom
        : currentEncoding === 'UTF-16LE' || currentEncoding === 'UTF-16BE';

  const [selectedEncoding, setSelectedEncoding] = useState<CharacterEncoding>(initialBase);
  const [hasBom, setHasBom] = useState<boolean>(initialBom);

  const [prevSync, setPrevSync] = useState({ isOpen, currentEncoding, currentHasBom });
  if (
    prevSync.isOpen !== isOpen ||
    prevSync.currentEncoding !== currentEncoding ||
    prevSync.currentHasBom !== currentHasBom
  ) {
    setPrevSync({ isOpen, currentEncoding, currentHasBom });
    if (isOpen) {
      const nextBase = toBaseEncoding(currentEncoding);
      setSelectedEncoding(nextBase);
      setHasBom(
        currentEncoding === 'UTF-8-BOM'
          ? true
          : currentHasBom !== undefined
            ? currentHasBom
            : currentEncoding === 'UTF-16LE' || currentEncoding === 'UTF-16BE'
      );
    }
  }

  if (!isOpen) return null;

  const canUseBom = supportsBomOption(selectedEncoding);

  const handleSelectEncoding = (next: CharacterEncoding) => {
    setSelectedEncoding(next);
    if (next === 'UTF-16LE' || next === 'UTF-16BE') {
      setHasBom(true);
    } else if (!supportsBomOption(next)) {
      setHasBom(false);
    }
  };

  const handleOk = () => {
    if (isReadOnly) return;
    const finalEncoding: CharacterEncoding =
      selectedEncoding === 'UTF-8' && hasBom ? 'UTF-8-BOM' : selectedEncoding;
    const finalBom = supportsBomOption(selectedEncoding) ? hasBom : false;
    onApply(finalEncoding, currentLineEnding, finalBom);
    onClose();
  };

  return (
    <div
      className="sakura-dialog-overlay"
      onClick={onClose}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <div
        className="sakura-dialog-window"
        role="dialog"
        aria-modal="true"
        aria-label="文字コードの指定"
        onClick={(e) => e.stopPropagation()}
        style={{ width: 'min(390px, calc(100vw - 24px))' }}
      >
        <div className="sakura-dialog-titlebar">
          <span>文字コードの指定</span>
          <span style={{ cursor: 'pointer', padding: '0 4px' }} onClick={onClose}>✕</span>
        </div>

        <div className="sakura-dialog-body" style={{ padding: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                <label
                  htmlFor="sakura-encoding-select"
                  style={{ whiteSpace: 'nowrap', fontSize: '12px' }}
                >
                  文字コードセット(C):
                </label>
                <select
                  id="sakura-encoding-select"
                  value={selectedEncoding}
                  onChange={(e) => handleSelectEncoding(e.target.value as CharacterEncoding)}
                  style={{ flex: 1, minWidth: 0, padding: '2px 4px', fontSize: '12px' }}
                >
                  <option value="Shift_JIS">Shift_JIS</option>
                  <option value="ISO-2022-JP">JIS</option>
                  <option value="EUC-JP">EUC</option>
                  <option value="UTF-16LE">UTF-16</option>
                  <option value="UTF-8">UTF-8</option>
                  <option value="UTF-7">UTF-7</option>
                  <option value="UTF-16BE">UTF-16BE</option>
                  <option value="CESU-8">CESU-8</option>
                  <option value="Latin1">Latin1</option>
                </select>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '12px', fontSize: '12px' }}>
                <label
                  style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#777777' }}
                  title="任意の Windows コードページ（CP）指定はブラウザ制約により未対応です"
                >
                  <input type="checkbox" disabled checked={false} />
                  CP
                </label>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    color: canUseBom ? '#000000' : '#777777',
                  }}
                  title={
                    canUseBom
                      ? '先頭に BOM（Byte Order Mark）を付与する'
                      : 'この文字コードでは BOM を指定できません'
                  }
                >
                  <input
                    type="checkbox"
                    checked={canUseBom && hasBom}
                    disabled={!canUseBom}
                    onChange={(e) => setHasBom(e.target.checked)}
                  />
                  BOM
                </label>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', flexShrink: 0 }}>
              <button
                type="button"
                className="sakura-dialog-btn primary"
                disabled={isReadOnly}
                onClick={handleOk}
                style={{ minWidth: '88px' }}
              >
                OK
              </button>
              <button
                type="button"
                className="sakura-dialog-btn"
                onClick={onClose}
                style={{ minWidth: '88px' }}
              >
                キャンセル(X)
              </button>
            </div>
          </div>

          {isReadOnly && (
            <div style={{ marginTop: '10px', fontSize: '11px', color: '#991b1b', background: '#fef2f2', border: '1px solid #fecaca', padding: '4px 6px' }}>
              ビューモード（読み取り専用）のため、文字コードの変更は適用できません。
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
