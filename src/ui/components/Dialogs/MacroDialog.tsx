import React, { useState } from 'react';
import { MacroEngine } from '../../../core/macro/MacroEngine';
import { checkConfigFileSize } from '../../../core/platform/FileLimits';

interface MacroDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onExecute: (scriptText: string) => void;
  lastRecordedScript: string;
}

export const MacroDialog: React.FC<MacroDialogProps> = ({
  isOpen,
  onClose,
  onExecute,
  lastRecordedScript,
}) => {
  const [script, setScript] = useState(
    lastRecordedScript ||
      `// サクラエディタ マクロ例\nEditor.InsText("【サクラエディタマクロ実行】\\n");\nEditor.BookmarkSet();\nEditor.Down();`
  );
  const [loadedFromFile, setLoadedFromFile] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!checkConfigFileSize(file)) {
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setScript(reader.result);
        setLoadedFromFile(file.name);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleDownload = () => {
    const blob = new Blob([script], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'macro.mac';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExecuteClick = () => {
    const isCommandOnly = MacroEngine.isCommandOnlyMacro(script);
    if (loadedFromFile || !isCommandOnly) {
      const sourceNote = loadedFromFile
        ? `外部ファイル「${loadedFromFile}」から読み込まれたマクロ`
        : 'JavaScript 構文を含むマクロ';
      const ok = window.confirm(
        `${sourceNote}を実行しますか？\n\n` +
          `※マクロは隔離されたサンドボックス環境（localStorage・外部通信遮断）で実行され、現在の編集文書に対してのみ作用します。\n` +
          `信頼できる内容であることを確認してから実行してください。`
      );
      if (!ok) return;
    }
    onExecute(script);
    onClose();
  };

  return (
    <div className="sakura-dialog-overlay" onClick={onClose}>
      <div className="sakura-dialog-window" onClick={(e) => e.stopPropagation()} style={{ width: '540px' }}>
        <div className="sakura-dialog-titlebar">
          <span>マクロの実行・管理</span>
          <span style={{ cursor: 'pointer', padding: '0 4px' }} onClick={onClose}>✕</span>
        </div>

        <div className="sakura-dialog-body">
          <div
            style={{
              fontSize: '11px',
              background: '#fffbe6',
              border: '1px solid #e5c96e',
              padding: '6px 8px',
              marginBottom: '8px',
              color: '#5c4700',
              lineHeight: '1.5',
            }}
          >
            <strong>セキュリティ通知:</strong> マクロは隔離サンドボックス（ストレージ・外部通信遮断／タイムアウト5秒）で実行されます。外部から入手した未検証のマクロは内容を確認してから実行してください。
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <label style={{ fontWeight: 'bold' }}>
              マクロスクリプト (.mac / .js){loadedFromFile ? ` - ${loadedFromFile}` : ''}:
            </label>
            <div style={{ display: 'flex', gap: '6px' }}>
              <label className="sakura-dialog-btn" style={{ cursor: 'pointer', textAlign: 'center' }}>
                ファイルを開く...
                <input
                  type="file"
                  accept=".mac,.js,.txt"
                  style={{ display: 'none' }}
                  onChange={handleFileUpload}
                />
              </label>
              <button className="sakura-dialog-btn" onClick={handleDownload}>
                保存...
              </button>
            </div>
          </div>

          <textarea
            value={script}
            onChange={(e) => {
              setScript(e.target.value);
              setLoadedFromFile(null);
            }}
            style={{
              width: '100%',
              height: '180px',
              fontFamily: 'monospace',
              fontSize: '12px',
              padding: '6px',
              boxSizing: 'border-box',
              border: '1px solid #7f9db9',
            }}
          />

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px', marginTop: '10px' }}>
            <button
              className="sakura-dialog-btn primary"
              onClick={handleExecuteClick}
            >
              実行(E)
            </button>
            <button className="sakura-dialog-btn" onClick={onClose}>
              閉じる
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
