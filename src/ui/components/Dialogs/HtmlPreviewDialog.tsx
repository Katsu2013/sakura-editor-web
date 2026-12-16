import React, { useState } from 'react';
import {
  buildSandboxedPreviewHtml,
  getPreviewIframeSandbox,
} from '../../../core/preview/HtmlPreview';

interface HtmlPreviewDialogProps {
  isOpen: boolean;
  docKey?: string;
  title: string;
  content: string;
  onClose: () => void;
}

export const HtmlPreviewDialog: React.FC<HtmlPreviewDialogProps> = ({
  isOpen,
  docKey,
  title,
  content,
  onClose,
}) => {
  // スクリプト許可は現在の表示文書キーにのみ紐付け、閉じたり別文書を開いたりすると自動で既定無効へ戻る
  const [allowedDocKey, setAllowedDocKey] = useState<string | null>(null);

  if (!isOpen) return null;

  const currentDocKey = docKey ?? title;
  const allowScripts = allowedDocKey === currentDocKey;

  const handleClose = () => {
    setAllowedDocKey(null);
    onClose();
  };

  const { isHtml, html } = buildSandboxedPreviewHtml(title, content);
  const sandboxAttr = getPreviewIframeSandbox(isHtml, allowScripts);

  return (
    <div className="sakura-dialog-overlay" onClick={handleClose}>
      <div
        className="sakura-dialog-window"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '86vw',
          height: '82vh',
          maxWidth: '1100px',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <div className="sakura-dialog-titlebar">
          <span>ブラウズ プレビュー (サンドボックス隔離) - {title}</span>
          <span style={{ cursor: 'pointer', padding: '0 4px' }} onClick={handleClose}>
            ✕
          </span>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            padding: '6px 10px',
            backgroundColor: '#f5f5f5',
            borderBottom: '1px solid #d0d0d0',
            fontSize: '11px',
            color: '#333333',
          }}
        >
          <span>
            🔒 別オリジン隔離サンドボックス（<code>allow-same-origin</code> 無効）で表示しているため、アプリの保存データにはアクセスできません。
          </span>
          {isHtml && (
            <label style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer', whiteSpace: 'nowrap' }}>
              <input
                type="checkbox"
                checked={allowScripts}
                onChange={(e) => setAllowedDocKey(e.target.checked ? currentDocKey : null)}
              />
              スクリプト実行を許可（この表示のみ・隔離内）
            </label>
          )}
        </div>

        <iframe
          key={`${currentDocKey}:${sandboxAttr}`}
          title={`プレビュー: ${title}`}
          sandbox={sandboxAttr}
          srcDoc={html}
          referrerPolicy="no-referrer"
          style={{
            flex: 1,
            width: '100%',
            border: 'none',
            backgroundColor: '#ffffff',
          }}
        />

        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            padding: '6px 10px',
            borderTop: '1px solid #d0d0d0',
            backgroundColor: '#f0f0f0',
          }}
        >
          <button className="sakura-dialog-btn primary" onClick={handleClose} style={{ minWidth: '80px' }}>
            閉じる
          </button>
        </div>
      </div>
    </div>
  );
};
