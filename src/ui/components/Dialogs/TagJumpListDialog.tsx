import React, { useState, useEffect, useRef } from 'react';
import type { TagJumpCandidate } from '../../../core/buffer/EditCommands';

interface TagJumpListDialogProps {
  isOpen: boolean;
  symbol: string;
  candidates: ReadonlyArray<TagJumpCandidate>;
  onClose: () => void;
  onSelect: (candidate: TagJumpCandidate) => void;
}

export const TagJumpListDialog: React.FC<TagJumpListDialogProps> = ({
  isOpen,
  symbol,
  candidates,
  onClose,
  onSelect,
}) => {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      const id = setTimeout(() => listRef.current?.focus(), 0);
      return () => clearTimeout(id);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const safeIdx = Math.max(0, Math.min(selectedIdx, Math.max(0, candidates.length - 1)));
  const handleConfirm = (idx: number) => {
    const target = candidates[idx];
    if (target) onSelect(target);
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
      handleConfirm(safeIdx);
      return;
    }
    if (e.key === 'ArrowDown' && candidates.length > 0) {
      e.preventDefault();
      setSelectedIdx(Math.min(candidates.length - 1, safeIdx + 1));
    } else if (e.key === 'ArrowUp' && candidates.length > 0) {
      e.preventDefault();
      setSelectedIdx(Math.max(0, safeIdx - 1));
    }
  };

  return (
    <div className="sakura-dialog-overlay" onClick={onClose}>
      <div
        className="sakura-dialog-window"
        role="dialog"
        aria-modal="true"
        aria-label="タグジャンプリスト"
        style={{ width: '560px', maxWidth: '94vw' }}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="sakura-dialog-titlebar">
          <span>タグジャンプリスト: {symbol}（{candidates.length} 件）</span>
          <span style={{ cursor: 'pointer', padding: '0 4px' }} onClick={onClose}>✕</span>
        </div>
        <div style={{ padding: '8px 10px' }}>
          <div
            ref={listRef}
            tabIndex={0}
            style={{
              height: '240px',
              overflowY: 'auto',
              border: '1px solid #888',
              background: '#fff',
              fontSize: '12px',
              outline: 'none',
            }}
          >
            {candidates.map((cand, idx) => {
              const active = idx === safeIdx;
              return (
                <div
                  key={`${cand.tabId}:${cand.line}`}
                  onClick={() => setSelectedIdx(idx)}
                  onDoubleClick={() => handleConfirm(idx)}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '140px 54px 1fr',
                    gap: '6px',
                    padding: '3px 6px',
                    cursor: 'pointer',
                    background: active ? '#0078d7' : 'transparent',
                    color: active ? '#fff' : '#222',
                  }}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {cand.title}
                  </span>
                  <span style={{ textAlign: 'right', fontFamily: 'monospace' }}>
                    {cand.line + 1}行
                  </span>
                  <span style={{ fontFamily: 'monospace', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {cand.preview}
                  </span>
                </div>
              );
            })}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '10px' }}>
            <button
              className="sakura-dialog-btn primary"
              onClick={() => handleConfirm(safeIdx)}
            >
              ジャンプ(J)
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
