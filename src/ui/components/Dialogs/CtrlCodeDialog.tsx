import React, { useState, useEffect, useRef } from 'react';
import { CTRL_CODE_ENTRIES } from '../../../core/buffer/EditCommands';

interface CtrlCodeDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onInsert: (code: number) => void;
}

export const CtrlCodeDialog: React.FC<CtrlCodeDialogProps> = ({ isOpen, onClose, onInsert }) => {
  const [selectedCode, setSelectedCode] = useState<number>(0x00);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      const id = setTimeout(() => listRef.current?.focus(), 0);
      return () => clearTimeout(id);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleConfirm = (code: number) => {
    onInsert(code);
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      handleConfirm(selectedCode);
      return;
    }
    const curIdx = CTRL_CODE_ENTRIES.findIndex((entry) => entry.code === selectedCode);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = CTRL_CODE_ENTRIES[Math.min(CTRL_CODE_ENTRIES.length - 1, Math.max(0, curIdx + 1))];
      setSelectedCode(next.code);
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prev = CTRL_CODE_ENTRIES[Math.max(0, curIdx - 1)];
      setSelectedCode(prev.code);
      return;
    }
    if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
      const upper = e.key.toUpperCase();
      const match = CTRL_CODE_ENTRIES.find((entry) => entry.caret === `^${upper}`);
      if (match) {
        e.preventDefault();
        setSelectedCode(match.code);
      }
    }
  };

  return (
    <div className="sakura-dialog-overlay" onClick={onClose}>
      <div
        className="sakura-dialog-window"
        role="dialog"
        aria-modal="true"
        aria-label="コントロールコードの入力"
        style={{ width: '440px', maxWidth: '94vw' }}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="sakura-dialog-titlebar">
          <span>コントロールコードの入力</span>
          <span style={{ cursor: 'pointer', padding: '0 4px' }} onClick={onClose}>✕</span>
        </div>
        <div style={{ padding: '8px 10px' }}>
          <div style={{ fontSize: '11px', color: '#444', marginBottom: '6px' }}>
            挿入する制御コードを選択してください（表記のキーでも選択可能）:
          </div>
          <div
            ref={listRef}
            tabIndex={0}
            style={{
              height: '260px',
              overflowY: 'auto',
              border: '1px solid #888',
              background: '#fff',
              fontSize: '12px',
              fontFamily: 'monospace',
              outline: 'none',
            }}
          >
            {CTRL_CODE_ENTRIES.map((entry) => {
              const active = entry.code === selectedCode;
              return (
                <div
                  key={entry.code}
                  onClick={() => setSelectedCode(entry.code)}
                  onDoubleClick={() => handleConfirm(entry.code)}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '48px 46px 46px 1fr',
                    gap: '4px',
                    padding: '2px 6px',
                    cursor: 'pointer',
                    background: active ? '#0078d7' : 'transparent',
                    color: active ? '#fff' : '#222',
                  }}
                >
                  <span>{entry.hex}</span>
                  <span style={{ fontWeight: 'bold' }}>{entry.name}</span>
                  <span>{entry.caret}</span>
                  <span style={{ fontFamily: 'sans-serif', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {entry.desc}
                  </span>
                </div>
              );
            })}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '10px' }}>
            <button
              className="sakura-dialog-btn primary"
              onClick={() => handleConfirm(selectedCode)}
            >
              挿入(I)
            </button>
            <button className="sakura-dialog-btn" onClick={onClose}>
              キャンセル
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
