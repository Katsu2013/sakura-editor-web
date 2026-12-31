import React from 'react';
import type { CharacterEncoding, LineEnding, Position } from '../../core/buffer/types';
import { CharEncoding } from '../../core/encoding/CharEncoding';

export interface StatusBarConfig {
  showStatusbar?: boolean;
  showCursorPos?: boolean;
  showCharCount?: boolean;
  showEncoding?: boolean;
  showLineEnding?: boolean;
  showCharCode?: boolean;
  showInsOvr?: boolean;
  showZoom?: boolean;
  showMacroRec?: boolean;
  showTypeName?: boolean;
  widthCursorPos?: number;
  widthCharCount?: number;
  widthEncoding?: number;
  widthLineEnding?: number;
  selectCountMode?: 'char' | 'byte';
}

interface StatusBarProps {
  cursor: Position;
  visualCol: number;
  displayLineNumber?: number;
  lineNumberType?: 'logical' | 'visual';
  totalLines: number;
  selectedChars: number;
  selectedBytes?: number;
  selectedLines: number;
  encoding: CharacterEncoding;
  lineEnding: LineEnding;
  isOverstrike: boolean;
  currentCharCode: string;
  isRecordingMacro?: boolean;
  zoomPercent?: number;
  typeName?: string;
  config?: StatusBarConfig;
  statusMessage?: string;
  onPositionClick?: () => void;
  onEncodingClick?: () => void;
  onLineEndingClick?: (e: React.MouseEvent<HTMLDivElement>) => void;
  onMacroRecClick?: () => void;
  onOverstrikeClick?: () => void;
  onZoomClick?: () => void;
  onTypeClick?: () => void;
}

export const StatusBar: React.FC<StatusBarProps> = React.memo(({
  cursor,
  visualCol,
  displayLineNumber,
  lineNumberType = 'logical',
  selectedChars,
  selectedBytes,
  selectedLines,
  encoding,
  lineEnding,
  isOverstrike,
  currentCharCode,
  isRecordingMacro = false,
  zoomPercent = 100,
  typeName,
  config = {},
  statusMessage,
  onPositionClick,
  onEncodingClick,
  onLineEndingClick,
  onMacroRecClick,
  onOverstrikeClick,
  onZoomClick,
  onTypeClick,
}) => {
  const encLabel = CharEncoding.getEncodingLabel(encoding);

  const showCursorPos = config.showCursorPos !== false;
  const showLineEnding = config.showLineEnding !== false;
  const showCharCode = config.showCharCode !== false;
  const showEncoding = config.showEncoding !== false;
  const showInsOvr = config.showInsOvr !== false;
  const showCharCount = config.showCharCount !== false;
  const showZoom = config.showZoom !== false;
  const showMacroRec = config.showMacroRec !== false;
  const showTypeName = config.showTypeName === true;
  const resolvedLineNumber = displayLineNumber !== undefined ? displayLineNumber : cursor.line + 1;

  return (
    <div
      className="sakura-statusbar"
      style={{
        display: 'flex',
        alignItems: 'center',
        background: '#f0f0f0',
        borderTop: '1px solid #b8b8b8',
        height: '22px',
        fontSize: '11px',
        padding: '0 2px',
        userSelect: 'none',
        boxSizing: 'border-box',
      }}
    >
      {/* 1. 左側 メッセージエリア（本家既定どおり未選択・通知なし時は空欄） */}
      <div
        className="sakura-status-panel"
        style={{
          flexGrow: 1,
          minWidth:
            config.widthCharCount && config.widthCharCount > 0
              ? `${config.widthCharCount}px`
              : undefined,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
          color: statusMessage ? '#003399' : '#333333',
          fontWeight: statusMessage ? 600 : 'normal',
        }}
      >
        {statusMessage ||
          (showCharCount && selectedChars > 0
            ? config.selectCountMode === 'byte'
              ? `選択中: ${selectedBytes ?? selectedChars}バイト (${selectedLines}行)`
              : `選択中: ${selectedChars}文字 (${selectedLines}行)`
            : '')}
      </div>

      {/* オプション: タイプ別設定名（本家既定では非表示） */}
      {showTypeName && typeName && (
        <div
          className="sakura-status-panel"
          style={{
            minWidth: '60px',
            padding: '0 6px',
            textAlign: 'center',
            color: '#000000',
            cursor: onTypeClick ? 'pointer' : 'default',
            fontWeight: 500,
          }}
          onClick={onTypeClick}
          title="クリックしてタイプ別設定一覧を開く"
        >
          {typeName}
        </div>
      )}

      {/* 2. 行・桁（本家標準: "22 行  38 桁"） */}
      {showCursorPos && (
        <div
          className="sakura-status-panel"
          style={{
            minWidth:
              config.widthCursorPos && config.widthCursorPos > 0
                ? `${config.widthCursorPos}px`
                : '90px',
            padding: '0 4px',
            textAlign: 'center',
            color: '#000000',
            cursor: onPositionClick ? 'pointer' : 'default',
            whiteSpace: 'pre',
          }}
          onClick={onPositionClick}
          title={
            lineNumberType === 'visual'
              ? '表示行番号 - クリックして指定行へジャンプ (Ctrl+J)'
              : 'クリックして指定行へジャンプ (Ctrl+J)'
          }
        >
          {`${resolvedLineNumber} 行  ${visualCol + 1} 桁`}
        </div>
      )}

      {/* 3. 文字コード値（本家 v2.4.3 では行末キャレット時に %4.0 露出不具合 Issue #2778 あり、Web版では再現せず Unicode 値を表示） */}
      {showCharCode && (
        <div
          className="sakura-status-panel"
          style={{
            minWidth: '100px',
            flexShrink: 0,
            padding: '0 6px',
            textAlign: 'center',
            color: '#000000',
            fontSize: '10px',
            whiteSpace: 'nowrap',
          }}
          title="文字コード値"
        >
          {currentCharCode}
        </div>
      )}

      {/* 4. 改行コード (CRLF / LF) */}
      {showLineEnding && (
        <div
          className="sakura-status-panel"
          style={{
            width:
              config.widthLineEnding && config.widthLineEnding > 0
                ? undefined
                : '54px',
            minWidth:
              config.widthLineEnding && config.widthLineEnding > 0
                ? `${config.widthLineEnding}px`
                : undefined,
            textAlign: 'center',
            cursor: onLineEndingClick ? 'pointer' : 'default',
            color: '#000000',
          }}
          onClick={(e) => onLineEndingClick?.(e)}
          title="クリックして入力改行コードを変更"
        >
          {lineEnding}
        </div>
      )}

      {/* 5. 文字コードセット (UTF-8 / SJIS) */}
      {showEncoding && (
        <div
          className="sakura-status-panel"
          style={{
            width:
              config.widthEncoding && config.widthEncoding > 0
                ? undefined
                : '74px',
            minWidth:
              config.widthEncoding && config.widthEncoding > 0
                ? `${config.widthEncoding}px`
                : undefined,
            textAlign: 'center',
            cursor: onEncodingClick ? 'pointer' : 'default',
            color: '#000000',
          }}
          onClick={onEncodingClick}
          title="クリックして文字コードを変更"
        >
          {encLabel}
        </div>
      )}

      {/* 6. REC (マクロ記録状態) - クリックで記録トグル */}
      {showMacroRec && (
        <div
          className="sakura-status-panel"
          style={{
            width: '46px',
            textAlign: 'center',
            color: isRecordingMacro ? '#cc0000' : '#a0a0a0',
            fontWeight: isRecordingMacro ? 'bold' : 'normal',
            cursor: onMacroRecClick ? 'pointer' : 'default',
          }}
          onClick={onMacroRecClick}
          title="クリックしてキーマクロ記録を開始/停止 (Ctrl+Shift+M)"
        >
          REC
        </div>
      )}

      {/* 7. 挿入/上書きモード (サクラエディタ標準: 挿入 / 上書) */}
      {showInsOvr && (
        <div
          className="sakura-status-panel"
          style={{
            width: '46px',
            textAlign: 'center',
            cursor: onOverstrikeClick ? 'pointer' : 'default',
            color: isOverstrike ? '#cc0000' : '#000000',
            fontWeight: isOverstrike ? 'bold' : 'normal',
          }}
          onClick={onOverstrikeClick}
          title="クリックして 挿入/上書き モード切替え (Insert)"
        >
          {isOverstrike ? '上書' : '挿入'}
        </div>
      )}

      {/* 8. ズーム倍率 (本家標準: "100 %") */}
      {showZoom && (
        <div
          className="sakura-status-panel"
          style={{
            width: '50px',
            textAlign: 'center',
            color: '#000000',
            cursor: onZoomClick ? 'pointer' : 'default',
            whiteSpace: 'pre',
          }}
          onClick={onZoomClick}
          title="クリックして拡大率を変更"
        >
          {`${zoomPercent} %`}
        </div>
      )}

      {/* 9. 右端リサイズグリップ (Windows標準外観) */}
      <div
        style={{
          width: '12px',
          height: '16px',
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'flex-end',
          paddingRight: '1px',
          paddingBottom: '1px',
          cursor: 'se-resize',
        }}
      >
        <svg width="10" height="10" viewBox="0 0 10 10">
          <circle cx="8" cy="8" r="1" fill="#808080" />
          <circle cx="8" cy="5" r="1" fill="#808080" />
          <circle cx="5" cy="8" r="1" fill="#808080" />
          <circle cx="8" cy="2" r="1" fill="#808080" />
          <circle cx="5" cy="5" r="1" fill="#808080" />
          <circle cx="2" cy="8" r="1" fill="#808080" />
        </svg>
      </div>
    </div>
  );
});
