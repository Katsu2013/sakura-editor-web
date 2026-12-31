import React from 'react';

interface OutputPanelProps {
  isOpen: boolean;
  lines: ReadonlyArray<string>;
  onClear: () => void;
  onClose: () => void;
}

export const OutputPanel: React.FC<OutputPanelProps> = ({ isOpen, lines, onClear, onClose }) => {
  if (!isOpen) return null;

  return (
    <div
      role="region"
      aria-label="アウトプットウィンドウ"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onClose();
        }
      }}
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '132px',
        minHeight: '80px',
        borderTop: '1px solid #808080',
        background: '#ffffff',
        fontSize: '12px',
        zIndex: 35,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '2px 8px',
          background: '#ece9d8',
          borderBottom: '1px solid #b8b8b8',
          fontSize: '11px',
          userSelect: 'none',
        }}
      >
        <span style={{ fontWeight: 'bold' }}>アウトプット（{lines.length} 件）</span>
        <div style={{ display: 'flex', gap: '6px' }}>
          <button
            className="sakura-btn"
            style={{ padding: '0 6px', fontSize: '11px' }}
            onClick={onClear}
          >
            クリア
          </button>
          <button
            className="sakura-btn"
            style={{ padding: '0 5px', fontSize: '11px' }}
            onClick={onClose}
            aria-label="アウトプットウィンドウを閉じる"
          >
            ✕
          </button>
        </div>
      </div>
      <div
        tabIndex={0}
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '4px 8px',
          fontFamily: 'monospace',
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-all',
          color: '#222',
          outline: 'none',
        }}
      >
        {lines.length === 0 ? (
          <span style={{ color: '#888' }}>（マクロ TraceOut の出力はここに表示されます）</span>
        ) : (
          lines.map((line, idx) => <div key={idx}>{line}</div>)
        )}
      </div>
    </div>
  );
};
