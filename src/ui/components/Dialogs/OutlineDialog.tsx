import React, { useState, useMemo, useEffect, useRef } from 'react';
import type { TextBuffer } from '../../../core/buffer/TextBuffer';
import { OutlineIcon } from '../Icons/SakuraIcons';
import {
  analyzeOutline,
  outlineIdToLabel,
  outlineKeyToId,
  SAKURA_OUTLINE_TYPES,
  type OutlineItem,
} from '../../../core/outline/OutlineAnalyzer';

export type { OutlineItem };

interface OutlineDialogProps {
  isOpen: boolean;
  buffer: TextBuffer;
  syntaxName: string;
  outlineRule: string;
  defaultOutline?: number;
  outlineRuleFilename?: string;
  outlineRuleContent?: string;
  onClose: () => void;
  onJumpToLine: (lineNumber: number) => void;
}

export const OutlineDialog: React.FC<OutlineDialogProps> = ({
  isOpen,
  buffer,
  outlineRule,
  defaultOutline,
  outlineRuleFilename,
  outlineRuleContent,
  onClose,
  onJumpToLine,
}) => {
  const [filterText, setFilterText] = useState('');
  const [selectedIdx, setSelectedIdx] = useState<number>(0);
  const resetKey = `${isOpen ? 1 : 0}:${filterText}`;
  const [prevResetKey, setPrevResetKey] = useState(resetKey);
  if (resetKey !== prevResetKey) {
    setPrevResetKey(resetKey);
    setSelectedIdx(0);
  }
  const itemRefs = useRef<Array<HTMLDivElement | null>>([]);

  const resolvedOutlineId =
    defaultOutline !== undefined ? defaultOutline : outlineKeyToId(outlineRule, SAKURA_OUTLINE_TYPES.TEXT);

  const titleLabel =
    resolvedOutlineId === SAKURA_OUTLINE_TYPES.FILE && outlineRuleFilename
      ? `ルールファイル: ${outlineRuleFilename}`
      : outlineIdToLabel(resolvedOutlineId);

  // ドキュメント内容の解析 (本家 EOutlineType + .rule / .rul 完全準拠)
  const items = useMemo<OutlineItem[]>(() => {
    if (!isOpen) return [];
    return analyzeOutline(buffer, resolvedOutlineId, outlineRuleContent);
  }, [isOpen, buffer, resolvedOutlineId, outlineRuleContent]);

  const filteredItems = useMemo(() => {
    if (!filterText) return items;
    const lower = filterText.toLowerCase();
    return items.filter((item) => item.text.toLowerCase().includes(lower));
  }, [items, filterText]);

  useEffect(() => {
    if (!isOpen) return;
    const el = itemRefs.current[selectedIdx];
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [isOpen, selectedIdx, filteredItems.length]);

  if (!isOpen) return null;

  const handleJump = (item: OutlineItem) => {
    onJumpToLine(item.line);
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filteredItems.length > 0) {
        setSelectedIdx((prev) => Math.min(filteredItems.length - 1, prev + 1));
      }
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filteredItems.length > 0) {
        setSelectedIdx((prev) => Math.max(0, prev - 1));
      }
      return;
    }
    if (e.key === 'Enter') {
      const target = filteredItems[selectedIdx];
      if (target) {
        e.preventDefault();
        handleJump(target);
      }
    }
  };

  return (
    <div className="sakura-dialog-overlay" onClick={onClose}>
      <div
        className="sakura-dialog-window"
        tabIndex={-1}
        onKeyDown={handleKeyDown}
        onClick={(e) => e.stopPropagation()}
        style={{ width: '460px', height: '480px', display: 'flex', flexDirection: 'column', outline: 'none' }}
      >
        <div className="sakura-dialog-titlebar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <OutlineIcon size={14} />
            <span>アウトライン解析 ({titleLabel})</span>
          </div>
          <span style={{ cursor: 'pointer', padding: '0 4px' }} onClick={onClose}>✕</span>
        </div>

        <div className="sakura-dialog-body" style={{ flexGrow: 1, display: 'flex', flexDirection: 'column', padding: '8px' }}>
          {/* 検索・絞り込みフィルター */}
          <div style={{ marginBottom: '6px', display: 'flex', gap: '6px', alignItems: 'center' }}>
            <span style={{ fontSize: '12px' }}>絞り込み:</span>
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="見出し・関数名でフィルター..."
              style={{ flexGrow: 1, padding: '3px 6px', border: '1px solid #7f9db9', fontSize: '12px' }}
              autoFocus
            />
          </div>

          {/* 解析結果リストボックス */}
          <div
            style={{
              flexGrow: 1,
              backgroundColor: '#ffffff',
              border: '2px inset #d0d0d0',
              overflowY: 'auto',
              fontFamily: 'var(--sakura-ui-font)',
              fontSize: '12px',
            }}
          >
            {filteredItems.length === 0 ? (
              <div style={{ padding: '16px', color: '#666666', textAlign: 'center' }}>
                アウトライン項目が見つかりませんでした。
              </div>
            ) : (
              filteredItems.map((item, idx) => {
                const isSelected = selectedIdx === idx;
                return (
                  <div
                    key={idx}
                    ref={(el) => {
                      itemRefs.current[idx] = el;
                    }}
                    onClick={() => setSelectedIdx(idx)}
                    onDoubleClick={() => handleJump(item)}
                    style={{
                      padding: '3px 6px',
                      paddingLeft: `${Math.max(6, item.level * 16)}px`,
                      backgroundColor: isSelected ? '#3399ff' : 'transparent',
                      color: isSelected ? '#ffffff' : '#000000',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <span style={{ color: isSelected ? '#e0f2fe' : '#64748b', fontSize: '10px', minWidth: '34px' }}>
                      {item.line}行:
                    </span>
                    <span style={{ fontWeight: item.level === 1 ? 'bold' : 'normal' }}>
                      {item.text}
                    </span>
                  </div>
                );
              })
            )}
          </div>

          {/* ボタングループ */}
          <div style={{ marginTop: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '11px', color: '#64748b' }}>
              項目数: {filteredItems.length} 件 (ダブルクリックで即時ジャンプ)
            </span>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button
                type="button"
                className="sakura-dialog-btn primary"
                disabled={!filteredItems[selectedIdx]}
                onClick={() => {
                  if (filteredItems[selectedIdx]) {
                    handleJump(filteredItems[selectedIdx]);
                  }
                }}
              >
                ジャンプ(J)
              </button>
              <button type="button" className="sakura-dialog-btn" onClick={onClose}>
                閉じる
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
