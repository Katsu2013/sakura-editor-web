import React from 'react';
import type { CharacterEncoding, LineEnding } from '../../../core/buffer/types';

export interface AutoSaveItem {
  key: string;
  docId?: string;
  title: string;
  text: string;
  encoding?: CharacterEncoding;
  lineEnding?: LineEnding;
  hasBom?: boolean;
}

interface AutoSaveRecoveryDialogProps {
  isOpen: boolean;
  items: AutoSaveItem[];
  onRecover: (items: AutoSaveItem[]) => void;
  onDiscard: () => void;
  onCancel: () => void;
}

export const AutoSaveRecoveryDialog: React.FC<AutoSaveRecoveryDialogProps> = ({
  isOpen,
  items,
  onRecover,
  onDiscard,
  onCancel,
}) => {
  if (!isOpen || items.length === 0) return null;

  return (
    <div className="sakura-dialog-overlay" onClick={onCancel} style={{ zIndex: 9999 }}>
      <div
        className="sakura-dialog-window"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '500px',
          boxShadow: '0 4px 16px rgba(0,0,0,0.3)',
          fontFamily: '"Yu Gothic UI", "Meiryo UI", "メイリオ", "MS UI Gothic", sans-serif',
        }}
      >
        <div className="sakura-dialog-titlebar">
          <span>未保存ドキュメントの復元 - サクラエディタ</span>
          <span
            style={{ cursor: 'pointer', padding: '0 4px' }}
            onClick={onCancel}
            title="閉じる"
          >
            ✕
          </span>
        </div>

        <div className="sakura-dialog-body" style={{ padding: '16px 20px' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px', marginBottom: '14px' }}>
            <span style={{ fontSize: '32px', userSelect: 'none' }}>📂</span>
            <div style={{ fontSize: '12px', lineHeight: '1.6', color: '#111111' }}>
              <div style={{ fontWeight: 'bold', fontSize: '13px', marginBottom: '4px' }}>
                前回の未保存データが見つかりました（{items.length}件）
              </div>
              <div>
                ブラウザの異常終了や未保存で終了した編集内容が残っています。これらのファイルを新しいタブとして復元しますか？
              </div>
            </div>
          </div>

          <div
            style={{
              maxHeight: '140px',
              overflowY: 'auto',
              border: '1px solid #c0c0c0',
              background: '#ffffff',
              padding: '6px 10px',
              marginBottom: '16px',
              fontSize: '12px',
            }}
          >
            {items.map((item, idx) => (
              <div
                key={idx}
                style={{
                  padding: '4px 0',
                  borderBottom: idx < items.length - 1 ? '1px dotted #e0e0e0' : 'none',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <span>📄 {item.title}</span>
                <span style={{ color: '#777777', fontSize: '11px' }}>
                  {item.text.length.toLocaleString()} 文字
                </span>
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button
              className="sakura-dialog-btn primary"
              onClick={() => onRecover(items)}
              autoFocus
              style={{ minWidth: '95px', padding: '5px 12px' }}
            >
              復元する
            </button>
            <button
              className="sakura-dialog-btn"
              onClick={onDiscard}
              style={{ minWidth: '85px', padding: '5px 12px', color: '#b00000' }}
            >
              破棄する
            </button>
            <button
              className="sakura-dialog-btn"
              onClick={onCancel}
              style={{ minWidth: '85px', padding: '5px 12px' }}
            >
              後で
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
