import React, { useState, useEffect, useRef } from 'react';
import { MacroEngine } from '../../../core/macro/MacroEngine';
import { CharEncoding } from '../../../core/encoding/CharEncoding';
import type { CharacterEncoding, LineEnding } from '../../../core/buffer/types';
import { checkConfigFileSize } from '../../../core/platform/FileLimits';

interface MacroDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onExecute: (scriptText: string) => void;
  onScriptLoaded?: (scriptText: string) => void;
  lastRecordedScript: string;
}

const DEFAULT_MACRO_SAMPLE =
  `//キーボードマクロのファイル\r\nS_InsText('【サクラエディタマクロ実行】\\r\\n');\r\nS_BookmarkSet(0);\r\nS_Down(0);\r\nS_ReDraw(0);`;

export const MacroDialog: React.FC<MacroDialogProps> = ({
  isOpen,
  onClose,
  onExecute,
  onScriptLoaded,
  lastRecordedScript,
}) => {
  const [script, setScript] = useState(lastRecordedScript || DEFAULT_MACRO_SAMPLE);
  const [loadedFromFile, setLoadedFromFile] = useState<string | null>(null);
  const [macroEncoding, setMacroEncoding] = useState<CharacterEncoding>('Shift_JIS');
  const [macroLineEnding, setMacroLineEnding] = useState<LineEnding>('CRLF');
  const lastLoadedByFileRef = useRef<string | null>(null);

  useEffect(() => {
    if (isOpen && lastRecordedScript) {
      if (lastRecordedScript === lastLoadedByFileRef.current) {
        return;
      }
      lastLoadedByFileRef.current = null;
      setScript(lastRecordedScript);
      setLoadedFromFile(null);
    }
  }, [isOpen, lastRecordedScript]);

  if (!isOpen) return null;

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!checkConfigFileSize(file)) {
      e.target.value = '';
      return;
    }
    try {
      await CharEncoding.ensureLoaded();
      const arrayBuf = await file.arrayBuffer();
      const decoded = CharEncoding.decode(new Uint8Array(arrayBuf));
      setScript(decoded.text);
      setLoadedFromFile(file.name);
      lastLoadedByFileRef.current = decoded.text;
      setMacroEncoding(decoded.encoding);
      setMacroLineEnding(decoded.lineEnding);
      onScriptLoaded?.(decoded.text);
    } catch {
      alert('マクロファイルの読み込みに失敗しました。');
    } finally {
      e.target.value = '';
    }
  };

  const handleDownload = async () => {
    await CharEncoding.ensureLoaded();
    const eol = macroLineEnding === 'LF' ? '\n' : macroLineEnding === 'CR' ? '\r' : '\r\n';
    const normalized = script.replace(/\r\n|\r|\n/g, eol);
    let targetEncoding: CharacterEncoding = macroEncoding;
    // S15: Shift_JIS / EUC-JP / ISO-2022-JP で表現不能文字がある場合は無警告で ? 化せず確認する
    if (!CharEncoding.canEncodeLosslessly(normalized, targetEncoding)) {
      const switchToUtf8 = window.confirm(
        `選択された文字コード（${targetEncoding}）で表現できない文字が含まれています。\n` +
          `このまま保存すると「?」に置換されて文字化けします。\n\n` +
          `[OK] UTF-8 で保存する\n[キャンセル] 保存を中止する`
      );
      if (!switchToUtf8) return;
      targetEncoding = 'UTF-8';
      setMacroEncoding('UTF-8');
    }
    const bytes = CharEncoding.encode(normalized, targetEncoding);
    const blob = new Blob([bytes as unknown as BlobPart], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = loadedFromFile || 'macro.mac';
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

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '8px',
              marginBottom: '6px',
              padding: '4px 6px',
              background: '#f5f5f5',
              border: '1px solid #d4d0c8',
              fontSize: '11px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span>保存文字コード:</span>
              <select
                value={macroEncoding}
                onChange={(e) => setMacroEncoding(e.target.value as CharacterEncoding)}
                style={{ fontSize: '11px', padding: '1px 4px' }}
              >
                <option value="Shift_JIS">SJIS (Shift_JIS / 本家標準)</option>
                <option value="UTF-8">UTF-8</option>
                <option value="UTF-8-BOM">UTF-8 (BOM付)</option>
                <option value="UTF-16LE">Unicode (UTF-16LE)</option>
                <option value="UTF-16BE">UnicodeBE (UTF-16BE)</option>
                <option value="EUC-JP">EUC-JP</option>
                <option value="ISO-2022-JP">JIS (ISO-2022-JP)</option>
              </select>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span>改行:</span>
              <select
                value={macroLineEnding}
                onChange={(e) => setMacroLineEnding(e.target.value as LineEnding)}
                style={{ fontSize: '11px', padding: '1px 4px' }}
              >
                <option value="CRLF">CRLF</option>
                <option value="LF">LF</option>
                <option value="CR">CR</option>
              </select>
            </div>
          </div>

          <textarea
            value={script}
            onChange={(e) => {
              setScript(e.target.value);
              setLoadedFromFile(null);
              lastLoadedByFileRef.current = null;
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
