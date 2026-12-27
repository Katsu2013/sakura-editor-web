import React, { useState, useEffect, useRef } from 'react';
import { DiffEngine, type DiffOptions, type DiffResult } from '../../../core/diff/DiffEngine';
import type { TextBuffer } from '../../../core/buffer/TextBuffer';

interface DiffDialogProps {
  isOpen: boolean;
  currentTitle: string;
  currentText: string;
  otherTabs: { id: string; title: string; text?: string; buffer?: TextBuffer }[];
  onClose: () => void;
  onJumpToLine?: (line: number) => void;
  onApplyDiffMarks?: (marks: Map<number, 'add' | 'del' | 'mod'>) => void;
}

const ROW_HEIGHT = 20;
const VIEWPORT_HEIGHT = 320;
const OVERSCAN = 8;

export const DiffDialog: React.FC<DiffDialogProps> = ({
  isOpen,
  currentTitle,
  currentText,
  otherTabs,
  onClose,
  onJumpToLine,
  onApplyDiffMarks,
}) => {
  const [selectedTargetTabId, setSelectedTargetTabId] = useState<string>(
    otherTabs[0]?.id || ''
  );
  const [diffResult, setDiffResult] = useState<DiffResult | null>(null);
  const [ignoreCase, setIgnoreCase] = useState(false);
  const [ignoreWhitespace, setIgnoreWhitespace] = useState(false);
  const [ignoreLeadingWhitespace, setIgnoreLeadingWhitespace] = useState(false);
  const [ignoreBlankLines, setIgnoreBlankLines] = useState(false);
  const [scrollTop, setScrollTop] = useState(0);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const otherTabsSignature = otherTabs.map((t) => t.id).join('\n');

  // ダイアログ再表示・タブID構成変化時に比較対象タブ選択と前回差分結果を再同期
  // (関係ない再描画での otherTabs 配列参照変化では diffResult を消さない)
  useEffect(() => {
    if (!isOpen) return;
    setDiffResult(null);
    setScrollTop(0);
    setSelectedTargetTabId((prev) =>
      otherTabs.some((t) => t.id === prev) ? prev : (otherTabs[0]?.id || '')
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, otherTabsSignature]);

  if (!isOpen) return null;

  const handleRunDiff = () => {
    const targetDoc = otherTabs.find((t) => t.id === selectedTargetTabId);
    if (!targetDoc) return;
    const options: DiffOptions = {
      ignoreCase,
      ignoreWhitespace,
      ignoreLeadingWhitespace,
      ignoreBlankLines,
    };
    const targetText = targetDoc.buffer ? targetDoc.buffer.getText() : (targetDoc.text ?? '');
    const result = DiffEngine.computeDiffDetailed(currentText, targetText, options);
    setDiffResult(result);
    setScrollTop(0);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  };

  const handleApplyMarks = () => {
    if (!diffResult || !onApplyDiffMarks) return;
    onApplyDiffMarks(new Map(diffResult.marks));
    onClose();
  };

  const targetTitle = otherTabs.find((t) => t.id === selectedTargetTabId)?.title || '比較対象なし';

  // P07: 5万行以上の結果でも可視範囲だけを描画する仮想リスト計算
  const totalLines = diffResult?.lines.length ?? 0;
  const startIndex = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
  const visibleCount = Math.ceil(VIEWPORT_HEIGHT / ROW_HEIGHT) + OVERSCAN * 2;
  const endIndex = Math.min(totalLines, startIndex + visibleCount);
  const visibleSlice = diffResult ? diffResult.lines.slice(startIndex, endIndex) : [];
  const topSpacerHeight = startIndex * ROW_HEIGHT;
  const bottomSpacerHeight = Math.max(0, (totalLines - endIndex) * ROW_HEIGHT);

  return (
    <div className="sakura-dialog-overlay" onClick={onClose}>
      <div
        className="sakura-dialog-window"
        onClick={(e) => e.stopPropagation()}
        style={{ width: '700px', maxHeight: '85vh', display: 'flex', flexDirection: 'column' }}
      >
        <div className="sakura-dialog-titlebar">
          <span>差分表示 (Diff)</span>
          <span style={{ cursor: 'pointer', padding: '0 4px' }} onClick={onClose}>✕</span>
        </div>

        <div className="sakura-dialog-body" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <label style={{ fontWeight: 'bold' }}>比較対象タブ:</label>
            <select
              value={selectedTargetTabId}
              onChange={(e) => setSelectedTargetTabId(e.target.value)}
              style={{ flexGrow: 1, padding: '3px' }}
            >
              {otherTabs.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
            <button className="sakura-dialog-btn primary" onClick={handleRunDiff}>
              比較実行(C)
            </button>
          </div>

          {/* C13: 本家互換の比較オプション */}
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '10px',
              fontSize: '11px',
              background: '#f5f5f5',
              border: '1px solid #d4d0c8',
              padding: '4px 8px',
            }}
          >
            <label style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>
              <input type="checkbox" checked={ignoreCase} onChange={(e) => setIgnoreCase(e.target.checked)} />
              大文字小文字同一視(I)
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>
              <input type="checkbox" checked={ignoreWhitespace} onChange={(e) => setIgnoreWhitespace(e.target.checked)} />
              空白無視(W)
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={ignoreLeadingWhitespace}
                onChange={(e) => setIgnoreLeadingWhitespace(e.target.checked)}
              />
              行頭空白無視(L)
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>
              <input type="checkbox" checked={ignoreBlankLines} onChange={(e) => setIgnoreBlankLines(e.target.checked)} />
              空行無視(B)
            </label>
          </div>

          <div style={{ fontSize: '11px', color: '#555555' }}>
            現在文書: <strong>{currentTitle}</strong> ↔ 比較先: <strong>{targetTitle}</strong>
            {diffResult && (
              <span style={{ marginLeft: '10px', color: '#333' }}>
                ({diffResult.lines.length.toLocaleString()} 行表示 / 差分マーク {diffResult.marks.size.toLocaleString()} 箇所)
              </span>
            )}
          </div>

          {diffResult?.isApproximate && (
            <div
              style={{
                fontSize: '11px',
                color: '#7c2d12',
                background: '#ffedd5',
                border: '1px solid #fdba74',
                padding: '4px 8px',
              }}
            >
              ※ 差分が大きいため、メモリ保護の近似比較モードで共通アンカーを抽出して表示しています。
            </div>
          )}

          {/* 仮想化差分ビュー (P07) */}
          <div
            ref={scrollContainerRef}
            onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
            style={{
              height: `${VIEWPORT_HEIGHT}px`,
              border: '1px solid #999999',
              background: '#ffffff',
              overflowY: 'auto',
              fontFamily: 'monospace',
              fontSize: '11px',
            }}
          >
            {diffResult === null ? (
              <div style={{ padding: '16px', color: '#888888', textAlign: 'center' }}>
                比較対象を選択して「比較実行」ボタンをクリックしてください。
              </div>
            ) : (
              <div>
                {topSpacerHeight > 0 && <div style={{ height: `${topSpacerHeight}px` }} />}
                {visibleSlice.map((dl, localIdx) => {
                  const idx = startIndex + localIdx;
                  let bgColor = '#ffffff';
                  let sign = '  ';
                  let textColor = '#000000';

                  if (dl.type === 'added') {
                    bgColor = '#e6ffec';
                    sign = '+ ';
                    textColor = '#008000';
                  } else if (dl.type === 'deleted' || dl.type === 'removed') {
                    bgColor = '#ffebe9';
                    sign = '- ';
                    textColor = '#cc0000';
                  } else if (dl.type === 'modified') {
                    bgColor = '#fef9c3';
                    sign = '~ ';
                    textColor = '#854d0e';
                  }

                  const jumpLine = dl.lineA ?? dl.anchorLineA;

                  return (
                    <div
                      key={idx}
                      style={{
                        height: `${ROW_HEIGHT}px`,
                        lineHeight: `${ROW_HEIGHT}px`,
                        boxSizing: 'border-box',
                        background: bgColor,
                        color: textColor,
                        padding: '0 6px',
                        borderBottom: '1px solid #f0f0f0',
                        whiteSpace: 'pre',
                        display: 'flex',
                        overflow: 'hidden',
                        cursor: jumpLine ? 'pointer' : 'default',
                      }}
                      onDoubleClick={() => {
                        if (jumpLine && onJumpToLine) {
                          onJumpToLine(jumpLine);
                          onClose();
                        }
                      }}
                      title={jumpLine ? `${jumpLine}行目付近へジャンプ` : undefined}
                    >
                      <span style={{ width: '48px', color: '#888888', flexShrink: 0 }}>
                        {dl.lineA ? `${dl.lineA}:` : dl.isEof ? 'EOF:' : '   '}
                      </span>
                      <span style={{ fontWeight: 'bold', width: '20px', flexShrink: 0 }}>{sign}</span>
                      <span style={{ flexGrow: 1, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {dl.textA ?? dl.textB ?? ''}
                      </span>
                    </div>
                  );
                })}
                {bottomSpacerHeight > 0 && <div style={{ height: `${bottomSpacerHeight}px` }} />}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px', marginTop: '6px' }}>
            {diffResult && (
              <button
                className="sakura-dialog-btn primary"
                onClick={handleApplyMarks}
                style={{ fontWeight: 'bold' }}
              >
                差分マークをエディタに反映(A)
              </button>
            )}
            <button className="sakura-dialog-btn" onClick={onClose}>
              閉じる
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
