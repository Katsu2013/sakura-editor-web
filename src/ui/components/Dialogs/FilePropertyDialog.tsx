import React, { useMemo } from 'react';
import type { TextBuffer } from '../../../core/buffer/TextBuffer';
import { PropertyIcon } from '../Icons/SakuraIcons';
import { CharEncoding } from '../../../core/encoding/CharEncoding';
import type { CharacterEncoding } from '../../../core/buffer/types';

interface FilePropertyDialogProps {
  isOpen: boolean;
  title: string;
  encoding: string;
  lineEnding: string;
  buffer: TextBuffer;
  typeName?: string;
  isModified?: boolean;
  layoutLineCount?: number;
  onClose: () => void;
}

export const FilePropertyDialog: React.FC<FilePropertyDialogProps> = ({
  isOpen,
  title,
  encoding,
  lineEnding,
  buffer,
  typeName = '基本',
  isModified = false,
  layoutLineCount,
  onClose,
}) => {
  const bufferVersion = buffer.getVersion();
  const reportText = useMemo(() => {
    if (!isOpen) return '';
    void bufferVersion;
    const lineCount = buffer.getLineCount();
    const resolvedLayoutLines = layoutLineCount ?? lineCount;
    const rawChars = buffer.getRawCharacterCount();
    const text = buffer.getText();
    const charsNoSpaces = text.replace(/\s+/g, '').length;
    let byteSize = 0;
    try {
      byteSize = CharEncoding.encode(text, encoding as CharacterEncoding).length;
    } catch {
      byteSize = new Blob([text]).size;
    }

    const lines = [
      `ファイル名 ${title}`,
      `設定のタイプ ${typeName}`,
      `文字コード ${encoding}`,
      `行数 ${lineCount.toLocaleString()}行`,
      `レイアウト行数 ${resolvedLayoutLines.toLocaleString()}行`,
    ];
    if (isModified) {
      lines.push('変更されています。');
    }
    lines.push('');
    lines.push('--ファイル情報------------------');
    lines.push(`改行コード ${lineEnding}`);
    lines.push(`ファイルサイズ ${byteSize.toLocaleString()} バイト (${(byteSize / 1024).toFixed(2)} KB)`);
    lines.push(`文字数 (空白含む) ${rawChars.toLocaleString()} 文字`);
    lines.push(`文字数 (空白除く) ${charsNoSpaces.toLocaleString()} 文字`);
    return lines.join('\n');
  }, [isOpen, buffer, bufferVersion, encoding, title, typeName, isModified, layoutLineCount, lineEnding]);

  if (!isOpen) return null;

  return (
    <div className="sakura-dialog-overlay" onClick={onClose}>
      <div
        className="sakura-dialog-window"
        role="dialog"
        aria-modal="true"
        aria-label="ファイルのプロパティ"
        onClick={(e) => e.stopPropagation()}
        style={{ width: '440px', maxWidth: 'calc(100vw - 20px)', display: 'flex', flexDirection: 'column' }}
      >
        <div className="sakura-dialog-titlebar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <PropertyIcon size={14} />
            <span>ファイルのプロパティ</span>
          </div>
          <span style={{ cursor: 'pointer', padding: '0 4px' }} onClick={onClose}>✕</span>
        </div>

        <div className="sakura-dialog-body" style={{ padding: '10px 12px' }}>
          <textarea
            readOnly
            aria-label="プロパティ詳細"
            value={reportText}
            style={{
              width: '100%',
              height: '220px',
              boxSizing: 'border-box',
              padding: '6px 8px',
              fontFamily: '"Yu Gothic UI", "Meiryo UI", "MS UI Gothic", sans-serif',
              fontSize: '12px',
              lineHeight: 1.45,
              border: '1px solid #7f9db9',
              backgroundColor: '#f8fafc',
              color: '#111111',
              resize: 'none',
            }}
          />

          <div style={{ fontSize: '10px', color: '#475569', marginTop: '6px' }}>
            ※コマンド実行回数・OSファイル日時/属性はブラウザ版では未計測・非公開のため表示しません。
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '8px' }}>
            <button type="button" className="sakura-dialog-btn primary" onClick={onClose} autoFocus>
              閉じる(C)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
