import React, { useState } from 'react';
import { evaluateSafeCommand } from '../../../core/tools/SafeCommandEvaluator';

interface ExternalToolDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onExecute: (command: string) => void;
}

export const ExternalToolDialog: React.FC<ExternalToolDialogProps> = ({
  isOpen,
  onClose,
  onExecute,
}) => {
  const [command, setCommand] = useState('');
  const [outputConsole, setOutputConsole] = useState('');

  if (!isOpen) return null;

  const handleRun = (e: React.FormEvent) => {
    e.preventDefault();
    if (!command.trim()) return;

    try {
      const result = evaluateSafeCommand(command);
      setOutputConsole(`> ${command}\n${result}\n`);
      onExecute(result);
    } catch (err: any) {
      setOutputConsole(`> ${command}\n[エラー]: ${err?.message || String(err)}\n`);
    }
  };

  return (
    <div className="sakura-dialog-overlay" onClick={onClose}>
      <div
        className="sakura-dialog-window"
        onClick={(e) => e.stopPropagation()}
        style={{ width: '500px', display: 'flex', flexDirection: 'column' }}
      >
        <div className="sakura-dialog-titlebar">
          <span>外部コマンド実行（内蔵ユーティリティ / 計算式）</span>
          <span style={{ cursor: 'pointer', padding: '0 4px' }} onClick={onClose}>✕</span>
        </div>

        <form onSubmit={handleRun} className="sakura-dialog-body" style={{ padding: '12px' }}>
          <div style={{ marginBottom: '10px' }}>
            <label style={{ display: 'block', fontSize: '12px', marginBottom: '4px' }}>
              コマンド / 計算式(C):
            </label>
            <input
              type="text"
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              placeholder="例: echo Hello / date / iso / uuid / 256 * 1024 / hex(255) / json {&quot;a&quot;:1}"
              style={{ width: '100%', padding: '4px', border: '1px solid #7f9db9', fontSize: '12px', boxSizing: 'border-box' }}
              autoFocus
            />
            <div style={{ fontSize: '10.5px', color: '#555555', marginTop: '4px', lineHeight: '1.4' }}>
              対応: <code>echo</code>, <code>date</code>, <code>iso</code>, <code>timestamp</code>, <code>uuid</code>, <code>json</code>, <code>base64</code>/<code>unbase64</code>, <code>urlencode</code>/<code>urldecode</code>, 四則演算・<code>Math.*</code>/<code>hex()</code>/<code>bin()</code>（任意JSコード実行は無効）
            </div>
          </div>

          <div style={{ marginBottom: '10px' }}>
            <label style={{ display: 'block', fontSize: '12px', marginBottom: '4px' }}>
              実行結果 / 標準出力(O):
            </label>
            <textarea
              readOnly
              value={outputConsole}
              style={{
                width: '100%',
                height: '110px',
                padding: '6px',
                border: '1px solid #7f9db9',
                backgroundColor: '#f8fafc',
                fontFamily: 'Consolas, monospace',
                fontSize: '11px',
                resize: 'none',
                boxSizing: 'border-box',
              }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button type="submit" className="sakura-dialog-btn primary">
              実行(X)
            </button>
            <button type="button" className="sakura-dialog-btn" onClick={onClose}>
              閉じる
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
