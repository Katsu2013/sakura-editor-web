import React, { useEffect } from 'react';

interface SaveConfirmDialogProps {
  isOpen: boolean;
  title: string;
  onYes: () => void;
  onNo: () => void;
  onCancel: () => void;
}

export const SaveConfirmDialog: React.FC<SaveConfirmDialogProps> = ({
  isOpen,
  title,
  onYes,
  onNo,
  onCancel,
}) => {
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'y' || e.key === 'Y') {
        e.preventDefault();
        onYes();
      } else if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        onNo();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onYes, onNo, onCancel]);

  if (!isOpen) return null;

  return (
    <div className="sakura-dialog-overlay" onClick={onCancel} style={{ zIndex: 9999 }}>
      <div
        className="sakura-dialog-window"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '420px',
          boxShadow: '0 4px 16px rgba(0,0,0,0.3)',
          fontFamily: '"Yu Gothic UI", "Meiryo UI", "メイリオ", "MS UI Gothic", sans-serif',
        }}
      >
        <div className="sakura-dialog-titlebar">
          <span>サクラエディタ</span>
          <span
            style={{ cursor: 'pointer', padding: '0 4px' }}
            onClick={onCancel}
            title="閉じる"
          >
            ✕
          </span>
        </div>

        <div className="sakura-dialog-body" style={{ padding: '16px 20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '20px' }}>
            <span style={{ fontSize: '32px', userSelect: 'none' }}>⚠️</span>
            <div style={{ fontSize: '12px', lineHeight: '1.6', color: '#111111' }}>
              <div>「{title}」への変更を保存しますか？</div>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button
              className="sakura-dialog-btn primary"
              onClick={onYes}
              autoFocus
              style={{ minWidth: '85px', padding: '5px 12px' }}
            >
              はい(&Y)
            </button>
            <button
              className="sakura-dialog-btn"
              onClick={onNo}
              style={{ minWidth: '85px', padding: '5px 12px' }}
            >
              いいえ(&N)
            </button>
            <button
              className="sakura-dialog-btn"
              onClick={onCancel}
              style={{ minWidth: '85px', padding: '5px 12px' }}
            >
              キャンセル
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
