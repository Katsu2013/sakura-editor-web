import React, { useState, useMemo, useRef, useEffect } from 'react';
import { ChevronDown, FileText, X } from 'lucide-react';
import { ContextMenu, type ContextMenuItem } from './ContextMenu';
import { CloseIcon, SaveIcon, CopyIcon } from './Icons/SakuraIcons';
import { stepMenuIndex } from '../../core/buffer/EditCommands';

export interface TabItem {
  id: string;
  title: string;
  isModified: boolean;
  filePath?: string;
  groupId?: number;
}

interface TabBarProps {
  tabs: TabItem[];
  activeTabId: string;
  onSelectTab: (id: string) => void;
  onCloseTab: (id: string) => void;
  onCloseOtherTabs?: (keepId: string) => void;
  onCloseAllTabs?: () => void;
  onSaveTab?: (id: string) => void;
  onNewTab: () => void;
  onReorderTabs?: (fromIndex: number, toIndex: number) => void;
  showCloseButton?: boolean;
  closeButtonMode?: 'auto' | 'none' | 'always';
  sortTabs?: boolean;
  showModifiedMarker?: boolean;
  position?: 'top' | 'bottom';
  equalWidth?: boolean;
  multiLine?: boolean;
  mouseWheelSwitch?: boolean;
  fontName?: string;
  showIcon?: boolean;
  customContextMenu?: Array<{ id: string; name: string; isSeparator?: boolean }>;
  onExecuteCommand?: (cmdId: string) => void;
}

export const TabBar: React.FC<TabBarProps> = React.memo(({
  tabs,
  activeTabId,
  onSelectTab,
  onCloseTab,
  onCloseOtherTabs,
  onCloseAllTabs,
  onSaveTab,
  onNewTab,
  onReorderTabs,
  showCloseButton = true,
  closeButtonMode,
  sortTabs = false,
  showModifiedMarker = true,
  position = 'top',
  equalWidth = false,
  multiLine = false,
  mouseWheelSwitch = false,
  fontName,
  showIcon = false,
  customContextMenu,
  onExecuteCommand,
}) => {
  const [isTabMenuOpen, setIsTabMenuOpen] = useState(false);
  const [menuSelectedIdx, setMenuSelectedIdx] = useState(0);
  const tabMenuRef = useRef<HTMLDivElement>(null);
  const dropdownListRef = useRef<HTMLDivElement>(null);
  const [draggedIdx, setDraggedIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);
  const [hoveredTabId, setHoveredTabId] = useState<string | null>(null);
  const [tabContextMenu, setTabContextMenu] = useState<{
    isOpen: boolean;
    x: number;
    y: number;
    tabId: string;
  } | null>(null);

  useEffect(() => {
    if (!isTabMenuOpen) return;
    const handleMouseDown = (e: MouseEvent) => {
      if (tabMenuRef.current && !tabMenuRef.current.contains(e.target as Node)) {
        setIsTabMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setIsTabMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [isTabMenuOpen]);

  const effectiveCloseMode: 'auto' | 'none' | 'always' =
    closeButtonMode ?? (showCloseButton ? 'auto' : 'none');

  const displayedTabs = useMemo(() => {
    const indexed = tabs.map((tab, originalIndex) => ({ tab, originalIndex }));
    if (!sortTabs) return indexed;
    return [...indexed].sort((a, b) =>
      a.tab.title.localeCompare(b.tab.title, undefined, { numeric: true, sensitivity: 'base' })
    );
  }, [tabs, sortTabs]);

  useEffect(() => {
    const onOpenWinList = () => {
      const idx = displayedTabs.findIndex((entry) => entry.tab.id === activeTabId);
      setMenuSelectedIdx(idx >= 0 ? idx : 0);
      setIsTabMenuOpen(true);
    };
    window.addEventListener('sakura-open-winlist', onOpenWinList);
    return () => window.removeEventListener('sakura-open-winlist', onOpenWinList);
  }, [displayedTabs, activeTabId]);

  useEffect(() => {
    if (!isTabMenuOpen) return;
    const id = window.setTimeout(() => dropdownListRef.current?.focus(), 0);
    return () => window.clearTimeout(id);
  }, [isTabMenuOpen]);

  const groupOrder = useMemo(() => {
    const seen = new Set<number>();
    const out: number[] = [];
    for (const { tab } of displayedTabs) {
      const gid = typeof tab.groupId === 'number' && tab.groupId >= 1 ? tab.groupId : 1;
      if (!seen.has(gid)) {
        seen.add(gid);
        out.push(gid);
      }
    }
    return out;
  }, [displayedTabs]);
  const hasMultipleGroups = !sortTabs && groupOrder.length > 1;
  const activeGroupId = useMemo(() => {
    const activeTab = tabs.find((t) => t.id === activeTabId);
    return activeTab && typeof activeTab.groupId === 'number' && activeTab.groupId >= 1
      ? activeTab.groupId
      : 1;
  }, [tabs, activeTabId]);

  const contextMenuItems: ContextMenuItem[] = tabContextMenu
    ? [
        {
          id: 'tcm-close',
          label: '閉じる(C)',
          shortcut: 'Ctrl+F4',
          icon: <CloseIcon size={14} />,
          action: () => onCloseTab(tabContextMenu.tabId),
        },
        {
          id: 'tcm-close-other',
          label: '他のタブをすべて閉じる(O)',
          action: () => onCloseOtherTabs?.(tabContextMenu.tabId),
          disabled: tabs.length <= 1,
        },
        {
          id: 'tcm-close-all',
          label: 'すべてのタブを閉じる(A)',
          action: () => onCloseAllTabs?.(),
        },
        { id: 'tcm-sep1', label: '', separator: true },
        {
          id: 'tcm-save',
          label: '上書き保存(S)',
          shortcut: 'Ctrl+S',
          icon: <SaveIcon size={14} />,
          action: () => onSaveTab?.(tabContextMenu.tabId),
        },
        { id: 'tcm-sep2', label: '', separator: true },
        {
          id: 'tcm-copy-name',
          label: 'ファイル名をコピー',
          icon: <CopyIcon size={14} />,
          action: () => {
            const target = tabs.find((t) => t.id === tabContextMenu.tabId);
            if (target) navigator.clipboard.writeText(target.title);
          },
        },
        ...(customContextMenu && customContextMenu.length > 0
          ? [
              { id: 'tcm-sep-custom', label: '', separator: true },
              ...customContextMenu.map((item, idx) =>
                item.isSeparator
                  ? { id: `tcm-custom-sep-${idx}-${item.id}`, label: '', separator: true }
                  : {
                      id: `tcm-custom-${idx}-${item.id}`,
                      label: item.name,
                      action: () => onExecuteCommand?.(item.id),
                    }
              ),
            ]
          : []),
      ]
    : [];

  const isBottom = position === 'bottom';

  return (
    <div
      className="sakura-tabbar"
      onWheel={(e) => {
        if (!mouseWheelSwitch || displayedTabs.length <= 1) return;
        const curIdx = displayedTabs.findIndex((entry) => entry.tab.id === activeTabId);
        if (curIdx < 0) return;
        const nextIdx =
          e.deltaY > 0
            ? (curIdx + 1) % displayedTabs.length
            : (curIdx - 1 + displayedTabs.length) % displayedTabs.length;
        onSelectTab(displayedTabs[nextIdx].tab.id);
      }}
      style={{
        display: 'flex',
        alignItems: isBottom ? 'flex-start' : 'flex-end',
        justifyContent: 'space-between',
        background: '#e8e8e8',
        borderTop: isBottom ? '1px solid #b0b0b0' : 'none',
        borderBottom: isBottom ? 'none' : '1px solid #b0b0b0',
        padding: isBottom ? '0 4px 2px 4px' : '2px 4px 0 4px',
        position: 'relative',
        minHeight: '26px',
        height: multiLine ? 'auto' : '26px',
        boxSizing: 'border-box',
      }}
    >
      {/* 左側: タブ一覧 */}
      <div
        style={{
          display: 'flex',
          flexWrap: multiLine ? 'wrap' : 'nowrap',
          alignItems: isBottom ? 'flex-start' : 'flex-end',
          overflowX: multiLine ? 'visible' : 'auto',
          flexGrow: 1,
        }}
      >
        {displayedTabs.map(({ tab, originalIndex }, displayIdx) => {
          const isActive = tab.id === activeTabId;
          const marker = (tab.isModified && showModifiedMarker) ? ' *' : '';
          const isOver = !sortTabs && dragOverIdx === originalIndex;
          const isDragging = !sortTabs && draggedIdx === originalIndex;
          const curGid = typeof tab.groupId === 'number' && tab.groupId >= 1 ? tab.groupId : 1;
          const prevGid =
            displayIdx > 0
              ? typeof displayedTabs[displayIdx - 1].tab.groupId === 'number' &&
                (displayedTabs[displayIdx - 1].tab.groupId as number) >= 1
                ? (displayedTabs[displayIdx - 1].tab.groupId as number)
                : 1
              : curGid;
          const isGroupStart = hasMultipleGroups && (displayIdx === 0 || curGid !== prevGid);
          const groupLabelNum = isGroupStart ? groupOrder.indexOf(curGid) + 1 : 0;
          const isActiveGroup = curGid === activeGroupId;
          const showTabCloseBtn =
            effectiveCloseMode === 'always' ||
            (effectiveCloseMode === 'auto' && (isActive || hoveredTabId === tab.id));
          return (
            <React.Fragment key={tab.id}>
              {isGroupStart && (
                <div
                  aria-label={`タブグループ ${groupLabelNum}`}
                  title={`グループ ${groupLabelNum}`}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    height: '20px',
                    padding: '0 4px',
                    marginLeft: displayIdx === 0 ? '0px' : '6px',
                    marginRight: '2px',
                    marginBottom: isBottom ? '0px' : '1px',
                    borderLeft: displayIdx === 0 ? 'none' : '2px solid #7f9db9',
                    fontSize: '10px',
                    fontWeight: isActiveGroup ? 'bold' : 'normal',
                    color: isActiveGroup ? '#003399' : '#666666',
                    backgroundColor: isActiveGroup ? '#dce8f8' : '#e0e0e0',
                    borderRadius: '2px',
                    flexShrink: 0,
                    userSelect: 'none',
                  }}
                >
                  G{groupLabelNum}
                </div>
              )}
              <div
              className={`sakura-tab ${isActive ? 'active' : ''}`}
              draggable={!sortTabs}
              onMouseEnter={() => setHoveredTabId(tab.id)}
              onMouseLeave={() => setHoveredTabId((prev) => (prev === tab.id ? null : prev))}
              onDragStart={(e) => {
                if (sortTabs) {
                  e.preventDefault();
                  return;
                }
                e.dataTransfer.setData('text/plain', String(originalIndex));
                e.dataTransfer.effectAllowed = 'move';
                setDraggedIdx(originalIndex);
              }}
              onDragOver={(e) => {
                if (sortTabs) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (dragOverIdx !== originalIndex) {
                  setDragOverIdx(originalIndex);
                }
              }}
              onDragLeave={() => {
                if (dragOverIdx === originalIndex) {
                  setDragOverIdx(null);
                }
              }}
              onDrop={(e) => {
                if (sortTabs) return;
                e.preventDefault();
                const from = draggedIdx ?? parseInt(e.dataTransfer.getData('text/plain'), 10);
                if (!isNaN(from) && from !== originalIndex) {
                  onReorderTabs?.(from, originalIndex);
                }
                setDraggedIdx(null);
                setDragOverIdx(null);
              }}
              onDragEnd={() => {
                setDraggedIdx(null);
                setDragOverIdx(null);
              }}
              onClick={() => onSelectTab(tab.id)}
              onAuxClick={(e) => {
                if (e.button === 1) {
                  e.preventDefault();
                  e.stopPropagation();
                  onCloseTab(tab.id);
                }
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                setTabContextMenu({
                  isOpen: true,
                  x: e.clientX,
                  y: e.clientY,
                  tabId: tab.id,
                });
              }}
              title={tab.filePath || tab.title}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                padding: '2px 8px',
                ...(equalWidth ? { width: '120px', flexShrink: 0, justifyContent: 'space-between' } : {}),
                background: isOver ? '#d8e8ff' : isActive ? '#fffbf0' : '#e0e0e0',
                border: isOver ? '1px dashed #0066cc' : '1px solid #b0b0b0',
                borderTop: isBottom && isActive ? '1px solid #fffbf0' : isOver ? '1px dashed #0066cc' : '1px solid #b0b0b0',
                borderBottom: !isBottom && isActive ? '1px solid #fffbf0' : isOver ? '1px dashed #0066cc' : '1px solid #b0b0b0',
                borderTopLeftRadius: isBottom ? '0px' : '3px',
                borderTopRightRadius: isBottom ? '0px' : '3px',
                borderBottomLeftRadius: isBottom ? '3px' : '0px',
                borderBottomRightRadius: isBottom ? '3px' : '0px',
                marginRight: '2px',
                marginBottom: !isBottom && isActive ? '-1px' : '0px',
                marginTop: isBottom && isActive ? '-1px' : '0px',
                cursor: 'pointer',
                fontSize: '11px',
                fontWeight: isActive ? 'bold' : 'normal',
                color: '#000000',
                height: isActive ? '23px' : '21px',
                whiteSpace: 'nowrap',
                userSelect: 'none',
                zIndex: isActive ? 2 : 1,
                opacity: isDragging ? 0.5 : 1,
                boxShadow: isOver ? 'inset 0 0 4px #0066cc' : 'none',
              }}
            >
              {showIcon && (
                <FileText size={11} style={{ flexShrink: 0, color: '#555555' }} aria-hidden="true" />
              )}
              <span
                style={{
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  fontFamily: fontName && fontName.trim() ? fontName.trim() : undefined,
                }}
              >
                {tab.title}{marker}
              </span>
              {showTabCloseBtn && (
                <button
                  type="button"
                  title="このタブを閉じる"
                  aria-label={`${tab.title}を閉じる`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onCloseTab(tab.id);
                  }}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    padding: '0 1px',
                    margin: '0 -3px 0 0',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    color: '#555555',
                    borderRadius: '2px',
                    flexShrink: 0,
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = '#ffcccc';
                    e.currentTarget.style.color = '#990000';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'transparent';
                    e.currentTarget.style.color = '#555555';
                  }}
                >
                  <X size={11} />
                </button>
              )}
            </div>
            </React.Fragment>
          );
        })}
      </div>

      {/* 右側: タブ一覧メニューボタン & アクティブタブ閉じるボタン (サクラエディタ標準) */}
      <div ref={tabMenuRef} style={{ display: 'flex', alignItems: 'center', gap: '2px', marginBottom: isBottom ? '0px' : '2px', marginTop: isBottom ? '2px' : '0px', position: 'relative' }}>
        <button
          title="タブ一覧"
          style={{
            background: 'transparent',
            border: '1px solid transparent',
            cursor: 'pointer',
            padding: '2px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#444444',
            borderRadius: '2px',
          }}
          onClick={() => {
            if (!isTabMenuOpen) {
              const idx = displayedTabs.findIndex((entry) => entry.tab.id === activeTabId);
              setMenuSelectedIdx(idx >= 0 ? idx : 0);
            }
            setIsTabMenuOpen(!isTabMenuOpen);
          }}
          onMouseEnter={(e) => (e.currentTarget.style.background = '#d8d8d8')}
          onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
        >
          <ChevronDown size={13} />
        </button>

        {showCloseButton && effectiveCloseMode !== 'none' && (
          <button
            title="閉じる (Ctrl+F4)"
            style={{
              background: 'transparent',
              border: '1px solid transparent',
              cursor: 'pointer',
              padding: '2px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#444444',
              borderRadius: '2px',
            }}
            onClick={() => onCloseTab(activeTabId)}
            onMouseEnter={(e) => (e.currentTarget.style.background = '#ffcccc')}
            onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
          >
            <X size={13} />
          </button>
        )}

        {/* タブ一覧ドロップダウン (F_WINLIST: キーボード上下・Enter・Esc・IME対応) */}
        {isTabMenuOpen && (
          <div
            ref={dropdownListRef}
            tabIndex={-1}
            role="menu"
            aria-label="ウィンドウ一覧"
            className="sakura-dropdown"
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                e.stopPropagation();
                setMenuSelectedIdx((prev) => stepMenuIndex(prev, displayedTabs.length, 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                e.stopPropagation();
                setMenuSelectedIdx((prev) => stepMenuIndex(prev, displayedTabs.length, -1));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                e.stopPropagation();
                const target = displayedTabs[Math.min(menuSelectedIdx, Math.max(0, displayedTabs.length - 1))];
                if (target) {
                  onSelectTab(target.tab.id);
                }
                setIsTabMenuOpen(false);
              } else if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                setIsTabMenuOpen(false);
              }
            }}
            style={{
              position: 'absolute',
              ...(isBottom ? { bottom: '100%' } : { top: '100%' }),
              right: 0,
              minWidth: '160px',
              zIndex: 300,
              background: '#ffffff',
              border: '1px solid #808080',
              boxShadow: '2px 2px 4px rgba(0,0,0,0.2)',
              outline: 'none',
            }}
          >
            {displayedTabs.map(({ tab }, idx) => {
              const isHighlighted = idx === menuSelectedIdx;
              return (
                <div
                  key={tab.id}
                  role="menuitem"
                  className={`sakura-dropdown-item ${tab.id === activeTabId ? 'active' : ''}`}
                  style={{
                    padding: '3px 12px',
                    fontSize: '11px',
                    cursor: 'pointer',
                    background: isHighlighted ? '#0078d7' : undefined,
                    color: isHighlighted ? '#ffffff' : undefined,
                  }}
                  onMouseEnter={() => setMenuSelectedIdx(idx)}
                  onClick={() => {
                    onSelectTab(tab.id);
                    setIsTabMenuOpen(false);
                  }}
                >
                  <span>{idx + 1}: {tab.title}{tab.isModified ? ' *' : ''}</span>
                </div>
              );
            })}
            <div className="sakura-dropdown-separator" />
            <div
              className="sakura-dropdown-item"
              style={{ padding: '3px 12px', fontSize: '11px', cursor: 'pointer' }}
              onClick={() => {
                onNewTab();
                setIsTabMenuOpen(false);
              }}
            >
              <span>+ 新しいタブ</span>
            </div>
          </div>
        )}
      </div>

      {/* タブ用右クリックメニュー */}
      {tabContextMenu && (
        <ContextMenu
          isOpen={tabContextMenu.isOpen}
          x={tabContextMenu.x}
          y={tabContextMenu.y}
          items={contextMenuItems}
          onClose={() => setTabContextMenu(null)}
        />
      )}
    </div>
  );
});
