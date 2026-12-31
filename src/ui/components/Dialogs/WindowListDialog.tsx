import React, { useState, useEffect, useRef } from 'react';
import { CharEncoding } from '../../../core/encoding/CharEncoding';
import type { CharacterEncoding } from '../../../core/buffer/types';

export interface WindowListEntry {
  id: string;
  title: string;
  isModified: boolean;
  isReadOnly?: boolean;
  encoding: CharacterEncoding;
  lineCount: number;
}

interface WindowListDialogProps {
  isOpen: boolean;
  tabs: ReadonlyArray<WindowListEntry>;
  activeTabId: string;
  onClose: () => void;
  onSelectTab: (tabId: string) => void;
}

export const WindowListDialog: React.FC<WindowListDialogProps> = ({
  isOpen,
  tabs,
  activeTabId,
  onClose,
  onSelectTab,
}) => {
  const [selectedId, setSelectedId] = useState<string>(activeTabId);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      const id = setTimeout(() => listRef.current?.focus(), 0);
      return () => clearTimeout(id);
    }
  }, [isOpen, activeTabId]);

  if (!isOpen) return null;

  const handleConfirm = (id: string) => {
    if (id && tabs.some((t) => t.id === id)) {
      onSelectTab(id);
    }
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
      handleConfirm(selectedId);
      return;
    }
    const idx = tabs.findIndex((t) => t.id === selectedId);
    if (e.key === 'ArrowDown' && tabs.length > 0) {
      e.preventDefault();
      setSelectedId(tabs[Math.min(tabs.length - 1, Math.max(0, idx + 1))].id);
    } else if (e.key === 'ArrowUp' && tabs.length > 0) {
      e.preventDefault();
      setSelectedId(tabs[Math.max(0, idx - 1)].id);
    }
  };

  return (
    <div className="sakura-dialog-overlay" onClick={onClose}>
      <div
        className="sakura-dialog-window"
        role="dialog"
        aria-modal="true"
        aria-label="ウィンドウ一覧"
        style={{ width: '500px', maxWidth: '94vw' }}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="sakura-dialog-titlebar">
          <span>ウィンドウ一覧（{tabs.length} 件）</span>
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
            {tabs.map((tab) => {
              const selected = tab.id === selectedId;
              const isActive = tab.id === activeTabId;
              return (
                <div
                  key={tab.id}
                  onClick={() => setSelectedId(tab.id)}
                  onDoubleClick={() => handleConfirm(tab.id)}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '18px 1fr 90px 64px',
                    gap: '6px',
                    padding: '3px 6px',
                    cursor: 'pointer',
                    background: selected ? '#0078d7' : 'transparent',
                    color: selected ? '#fff' : '#222',
                  }}
                >
                  <span style={{ textAlign: 'center' }}>{isActive ? '●' : ''}</span>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {tab.title}
                    {tab.isModified ? ' *' : ''}
                    {tab.isReadOnly ? ' [読取専用]' : ''}
                  </span>
                  <span style={{ fontSize: '11px', opacity: 0.9 }}>
                    {CharEncoding.getEncodingLabel(tab.encoding)}
                  </span>
                  <span style={{ fontSize: '11px', textAlign: 'right', opacity: 0.9 }}>
                    {tab.lineCount}行
                  </span>
                </div>
              );
            })}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '10px' }}>
            <button
              className="sakura-dialog-btn primary"
              onClick={() => handleConfirm(selectedId)}
            >
              アクティブにする(A)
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
