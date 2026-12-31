import React from 'react';

export interface MacroYesNoDialogProps {
  mode: 'yesno' | 'okcancel';
  message: string;
  onResolve: (positive: boolean) => void;
}

export const MacroYesNoDialog: React.FC<MacroYesNoDialogProps> = ({
  mode,
  message,
  onResolve,
}) => (
  <div
    className="sakura-dialog-overlay"
    onKeyDown={(e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onResolve(false);
      }
    }}
  >
    <div
      className="sakura-dialog-window"
      role="dialog"
      aria-modal="true"
      style={{ width: '380px', maxWidth: '90vw' }}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="sakura-dialog-titlebar">
        <span>マクロ確認</span>
        <span
          style={{ cursor: 'pointer', padding: '0 4px' }}
          onClick={() => onResolve(false)}
        >
          ✕
        </span>
      </div>
      <div style={{ padding: '16px', fontSize: '13px', whiteSpace: 'pre-wrap' }}>
        {message}
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', padding: '8px 16px 12px' }}>
        <button
          className="sakura-dialog-btn primary"
          autoFocus
          onClick={() => onResolve(true)}
        >
          {mode === 'okcancel' ? 'OK' : 'はい(Y)'}
        </button>
        <button
          className="sakura-dialog-btn"
          onClick={() => onResolve(false)}
        >
          {mode === 'okcancel' ? 'キャンセル' : 'いいえ(N)'}
        </button>
      </div>
    </div>
  </div>
);

export interface MacroInputDialogProps {
  message: string;
  value: string;
  maxLen: number;
  onChangeValue: (val: string) => void;
  onResolve: (val: string | null) => void;
}

export const MacroInputDialog: React.FC<MacroInputDialogProps> = ({
  message,
  value,
  maxLen,
  onChangeValue,
  onResolve,
}) => (
  <div
    className="sakura-dialog-overlay"
    onKeyDown={(e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onResolve(null);
      }
    }}
  >
    <div
      className="sakura-dialog-window"
      role="dialog"
      aria-modal="true"
      style={{ width: '420px', maxWidth: '92vw' }}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="sakura-dialog-titlebar">
        <span>マクロ入力</span>
        <span
          style={{ cursor: 'pointer', padding: '0 4px' }}
          onClick={() => onResolve(null)}
        >
          ✕
        </span>
      </div>
      <div style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <div style={{ fontSize: '13px', whiteSpace: 'pre-wrap' }}>{message}</div>
        <input
          type="text"
          autoFocus
          maxLength={maxLen}
          value={value}
          onChange={(e) => onChangeValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault();
              onResolve(value);
            }
          }}
          style={{ padding: '4px 6px', fontSize: '13px' }}
        />
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', padding: '4px 16px 12px' }}>
        <button
          className="sakura-dialog-btn primary"
          onClick={() => onResolve(value)}
        >
          OK
        </button>
        <button
          className="sakura-dialog-btn"
          onClick={() => onResolve(null)}
        >
          キャンセル
        </button>
      </div>
    </div>
  </div>
);
