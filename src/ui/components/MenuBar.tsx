import React, { useState, useEffect, useRef } from 'react';
import {
  extractAccessKeyFromText,
  getEventAccessKey,
  getTopmostDialogScope,
} from '../utils/AccessKeyManager';

export interface MenuAction {
  id: string;
  label: string;
  accessKey?: string;
  shortcut?: string;
  disabled?: boolean;
  separator?: boolean;
  icon?: string | React.ReactNode;
  checked?: boolean;
  children?: MenuAction[];
  action?: () => void;
}

export interface MenuGroup {
  title: string;
  accessKey: string;
  items: MenuAction[];
}

interface MenuBarProps {
  groups: MenuGroup[];
}

interface DropdownItemProps {
  item: MenuAction;
  isHighlighted?: boolean;
  forceSubOpen?: boolean;
  subHighlightedIdx?: number;
  onHover?: () => void;
  onSubHover?: (idx: number) => void;
  onItemClick: (action?: () => void) => void;
}

/**
 * ラベル中のアクセスキー "(N)" に下線 "(<u>N</u>)" を付けて表示する
 */
function renderLabelWithAccessKey(label: string): React.ReactNode {
  const match = label.match(/^(.*)\(([A-Za-z0-9])\)(.*)$/);
  if (!match) return label;
  return (
    <>
      {match[1]}(<u>{match[2]}</u>){match[3]}
    </>
  );
}

const MenuItemRow: React.FC<DropdownItemProps> = ({
  item,
  isHighlighted = false,
  forceSubOpen = false,
  subHighlightedIdx = -1,
  onHover,
  onSubHover,
  onItemClick,
}) => {
  const [isMouseSubOpen, setIsMouseSubOpen] = useState(false);
  const rowRef = useRef<HTMLDivElement>(null);

  if (item.separator) {
    return <div className="sakura-dropdown-separator" />;
  }

  const hasChildren = !!(item.children && item.children.length > 0);
  const isSubOpen = hasChildren && (isMouseSubOpen || forceSubOpen);

  return (
    <div
      ref={rowRef}
      className={`sakura-dropdown-item ${item.disabled ? 'disabled' : ''}`}
      style={{
        position: 'relative',
        ...(isHighlighted && !item.disabled
          ? { backgroundColor: '#316ac5', color: '#ffffff' }
          : {}),
      }}
      onMouseEnter={() => {
        setIsMouseSubOpen(true);
        onHover?.();
      }}
      onMouseLeave={() => setIsMouseSubOpen(false)}
      onClick={(e) => {
        if (hasChildren) {
          e.stopPropagation();
          setIsMouseSubOpen(true);
          return;
        }
        if (!item.disabled && item.action) {
          onItemClick(item.action);
        }
      }}
    >
      {/* アイコンまたはチェックマーク */}
      <div style={{ width: '18px', display: 'flex', alignItems: 'center', justifyContent: 'center', marginRight: '6px' }}>
        {item.checked ? (
          <span style={{ fontSize: '12px', fontWeight: 'bold', color: 'inherit' }}>✓</span>
        ) : typeof item.icon === 'string' ? (
          <span style={{ fontSize: '13px' }}>{item.icon}</span>
        ) : (
          item.icon || null
        )}
      </div>

      {/* ラベル（アクセスキーに下線表示） */}
      <span style={{ flexGrow: 1, whiteSpace: 'nowrap' }}>{renderLabelWithAccessKey(item.label)}</span>

      {/* ショートカット or サブメニュー矢印 */}
      {hasChildren ? (
        <span style={{ marginLeft: '16px', fontSize: '9px', color: 'inherit', opacity: 0.75 }}>▶</span>
      ) : item.shortcut ? (
        <span style={{ color: 'inherit', opacity: 0.7, marginLeft: '24px', fontSize: '11px', whiteSpace: 'nowrap' }}>
          {item.shortcut}
        </span>
      ) : null}

      {/* サブメニュー */}
      {isSubOpen && (
        <div
          className="sakura-dropdown"
          style={{
            position: 'absolute',
            top: -2,
            left: '100%',
            minWidth: '200px',
            boxShadow: '2px 2px 6px rgba(0,0,0,0.25)',
            zIndex: 300,
          }}
        >
          {item.children!.map((child, cIdx) => (
            <MenuItemRow
              key={child.id || cIdx}
              item={child}
              isHighlighted={forceSubOpen && subHighlightedIdx === cIdx}
              onHover={() => onSubHover?.(cIdx)}
              onItemClick={onItemClick}
            />
          ))}
        </div>
      )}
    </div>
  );
};

/**
 * メニュー展開時にエディタ不可視 textarea から確実にフォーカスを外し、
 * Alt+F -> n 等の操作文字が本文へ漏れるのを防止する
 */
function blurEditorTextareaIfFocused(): void {
  if (typeof document === 'undefined') return;
  const active = document.activeElement as HTMLElement | null;
  if (active && active.getAttribute('aria-label') === 'サクラエディタ本文') {
    if (active instanceof HTMLTextAreaElement) {
      active.value = '';
    }
    active.blur();
  }
}

export const MenuBar: React.FC<MenuBarProps> = React.memo(({ groups }) => {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [highlightedIdx, setHighlightedIdx] = useState<number>(-1);
  const [openSubItemIdx, setOpenSubItemIdx] = useState<number | null>(null);
  const [subHighlightedIdx, setSubHighlightedIdx] = useState<number>(-1);
  const menuBarRef = useRef<HTMLDivElement>(null);

  const closeMenu = () => {
    setOpenIndex(null);
    setHighlightedIdx(-1);
    setOpenSubItemIdx(null);
    setSubHighlightedIdx(-1);
  };

  // メニュー展開状態を body.dataset へ同期し、InputBridge 側の誤入力を二重ガード
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (openIndex !== null) {
      document.body.dataset.sakuraMenuOpen = 'true';
      blurEditorTextareaIfFocused();
    } else {
      delete document.body.dataset.sakuraMenuOpen;
    }
    return () => {
      delete document.body.dataset.sakuraMenuOpen;
    };
  }, [openIndex]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuBarRef.current && !menuBarRef.current.contains(e.target as Node)) {
        closeMenu();
      }
    };
    window.addEventListener('mousedown', handleClickOutside);
    return () => window.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // 本家 Win32 準拠: Alt+アクセスキーでトップメニュー展開、展開中はサブメニュー含め単キー／矢印／Enter／Esc で完全操作
  useEffect(() => {
    const findFirstActionable = (list: MenuAction[]): number =>
      list.findIndex((it) => !it.separator && !it.disabled);

    const executeMenuAction = (action: () => void) => {
      closeMenu();
      blurEditorTextareaIfFocused();
      // キーダウンの同フレームで新規タブ等の textarea へ文字が流れ込まないよう次マイクロタスクで実行
      queueMicrotask(() => {
        action();
      });
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      // メニュー展開中は IME 状態でもエディタへの文字漏れを抑止する
      if (openIndex === null && e.isComposing) return;
      // モーダルダイアログが開いている間はダイアログ側のアクセスキーを優先する
      if (getTopmostDialogScope()) return;

      // 1. トップレベルメニューアクセスキー (Alt + F / E / C / S / G / W / H 等)
      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        const key = getEventAccessKey(e);
        if (!key) return;

        // メニュー展開中ならまず現在のドロップダウン内アイテムのアクセスキーを確認
        if (openIndex !== null && groups[openIndex]) {
          const matchedIdx = groups[openIndex].items.findIndex(
            (it) => !it.separator && !it.disabled && (it.accessKey?.toUpperCase() ?? extractAccessKeyFromText(it.label)) === key
          );
          if (matchedIdx >= 0) {
            const matchedItem = groups[openIndex].items[matchedIdx];
            e.preventDefault();
            e.stopPropagation();
            if (matchedItem.children && matchedItem.children.length > 0) {
              setHighlightedIdx(matchedIdx);
              setOpenSubItemIdx(matchedIdx);
              setSubHighlightedIdx(findFirstActionable(matchedItem.children));
            } else if (matchedItem.action) {
              executeMenuAction(matchedItem.action);
            }
            return;
          }
        }

        const matchedGroupIdx = groups.findIndex((g) => g.accessKey.toUpperCase() === key);
        if (matchedGroupIdx >= 0) {
          e.preventDefault();
          e.stopPropagation();
          blurEditorTextareaIfFocused();
          setOpenIndex((prev) => (prev === matchedGroupIdx ? null : matchedGroupIdx));
          setHighlightedIdx(-1);
          setOpenSubItemIdx(null);
          setSubHighlightedIdx(-1);
          return;
        }
      }

      // 2. ドロップダウン展開中のキーボード操作 (サブメニュー含む単キーアクセスキー / 矢印 / Enter / Escape)
      if (openIndex !== null && groups[openIndex]) {
        const items = groups[openIndex].items;
        const activeSubParent = openSubItemIdx !== null ? items[openSubItemIdx] : undefined;
        const activeSubItems = activeSubParent?.children;

        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          if (openSubItemIdx !== null) {
            setOpenSubItemIdx(null);
            setSubHighlightedIdx(-1);
          } else {
            closeMenu();
          }
          return;
        }

        // サブメニュー展開中の操作
        if (openSubItemIdx !== null && activeSubItems && activeSubItems.length > 0) {
          if (e.key === 'ArrowLeft') {
            e.preventDefault();
            e.stopPropagation();
            setOpenSubItemIdx(null);
            setSubHighlightedIdx(-1);
            return;
          }
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            e.stopPropagation();
            const actionable = activeSubItems
              .map((it, idx) => (!it.separator && !it.disabled ? idx : -1))
              .filter((idx) => idx >= 0);
            if (actionable.length === 0) return;
            const pos = actionable.indexOf(subHighlightedIdx);
            const nextPos =
              e.key === 'ArrowDown'
                ? (pos + 1) % actionable.length
                : (pos - 1 + actionable.length) % actionable.length;
            setSubHighlightedIdx(actionable[nextPos]);
            return;
          }
          if (e.key === 'Enter' && subHighlightedIdx >= 0) {
            const subTarget = activeSubItems[subHighlightedIdx];
            if (subTarget && !subTarget.separator && !subTarget.disabled && subTarget.action) {
              e.preventDefault();
              e.stopPropagation();
              executeMenuAction(subTarget.action);
            }
            return;
          }
          if (!e.ctrlKey && !e.metaKey && !e.altKey) {
            const key = getEventAccessKey(e);
            if (key) {
              e.preventDefault();
              e.stopPropagation();
              const subMatch = activeSubItems.find(
                (it) => !it.separator && !it.disabled && (it.accessKey?.toUpperCase() ?? extractAccessKeyFromText(it.label)) === key
              );
              if (subMatch && subMatch.action) {
                executeMenuAction(subMatch.action);
              }
              return;
            }
          }
        }

        if (e.key === 'ArrowRight') {
          e.preventDefault();
          e.stopPropagation();
          const curItem = highlightedIdx >= 0 ? items[highlightedIdx] : undefined;
          if (curItem && !curItem.disabled && curItem.children && curItem.children.length > 0) {
            setOpenSubItemIdx(highlightedIdx);
            setSubHighlightedIdx(findFirstActionable(curItem.children));
          } else {
            setOpenIndex((openIndex + 1) % groups.length);
            setHighlightedIdx(-1);
            setOpenSubItemIdx(null);
            setSubHighlightedIdx(-1);
          }
          return;
        }

        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          e.stopPropagation();
          setOpenIndex((openIndex - 1 + groups.length) % groups.length);
          setHighlightedIdx(-1);
          setOpenSubItemIdx(null);
          setSubHighlightedIdx(-1);
          return;
        }

        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          e.stopPropagation();
          const actionableIndices = items
            .map((it, idx) => (!it.separator && !it.disabled ? idx : -1))
            .filter((idx) => idx >= 0);
          if (actionableIndices.length === 0) return;
          const pos = actionableIndices.indexOf(highlightedIdx);
          if (e.key === 'ArrowDown') {
            setHighlightedIdx(actionableIndices[(pos + 1) % actionableIndices.length]);
          } else {
            setHighlightedIdx(
              actionableIndices[(pos - 1 + actionableIndices.length) % actionableIndices.length]
            );
          }
          setOpenSubItemIdx(null);
          setSubHighlightedIdx(-1);
          return;
        }

        if (e.key === 'Enter' && highlightedIdx >= 0) {
          const target = items[highlightedIdx];
          if (target && !target.separator && !target.disabled) {
            e.preventDefault();
            e.stopPropagation();
            if (target.children && target.children.length > 0) {
              setOpenSubItemIdx(highlightedIdx);
              setSubHighlightedIdx(findFirstActionable(target.children));
            } else if (target.action) {
              executeMenuAction(target.action);
            }
          }
          return;
        }

        // Alt なしの単キーアクセスキー (例: Alt+F → N で「新規作成(N)」実行、W で「開き直す(W)」展開)
        if (!e.ctrlKey && !e.metaKey && !e.altKey) {
          const key = getEventAccessKey(e);
          if (key) {
            // メニュー展開中の単一文字キーは本文へ漏らさないよう必ず消費する
            e.preventDefault();
            e.stopPropagation();
            const matchedIdx = items.findIndex(
              (it) => !it.separator && !it.disabled && (it.accessKey?.toUpperCase() ?? extractAccessKeyFromText(it.label)) === key
            );
            if (matchedIdx >= 0) {
              const matchedItem = items[matchedIdx];
              if (matchedItem.children && matchedItem.children.length > 0) {
                setHighlightedIdx(matchedIdx);
                setOpenSubItemIdx(matchedIdx);
                setSubHighlightedIdx(findFirstActionable(matchedItem.children));
              } else if (matchedItem.action) {
                executeMenuAction(matchedItem.action);
              }
            }
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [groups, openIndex, highlightedIdx, openSubItemIdx, subHighlightedIdx]);

  const handleItemClick = (action?: () => void) => {
    closeMenu();
    if (action) action();
  };

  return (
    <div className="sakura-menu-bar" ref={menuBarRef}>
      {groups.map((group, idx) => (
        <div key={group.title} style={{ position: 'relative' }}>
          <div
            className={`sakura-menu-item ${openIndex === idx ? 'active' : ''}`}
            onClick={() => {
              setOpenIndex(openIndex === idx ? null : idx);
              setHighlightedIdx(-1);
              setOpenSubItemIdx(null);
              setSubHighlightedIdx(-1);
            }}
            onMouseEnter={() => {
              if (openIndex !== null) {
                setOpenIndex(idx);
                setHighlightedIdx(-1);
                setOpenSubItemIdx(null);
                setSubHighlightedIdx(-1);
              }
            }}
          >
            {group.title}(<u>{group.accessKey}</u>)
          </div>

          {openIndex === idx && (
            <div className="sakura-dropdown" style={{ minWidth: '220px' }}>
              {group.items.map((item, itemIdx) => (
                <MenuItemRow
                  key={item.id || itemIdx}
                  item={item}
                  isHighlighted={highlightedIdx === itemIdx}
                  forceSubOpen={openSubItemIdx === itemIdx}
                  subHighlightedIdx={subHighlightedIdx}
                  onHover={() => {
                    setHighlightedIdx(itemIdx);
                    if (openSubItemIdx !== null && openSubItemIdx !== itemIdx) {
                      setOpenSubItemIdx(null);
                      setSubHighlightedIdx(-1);
                    }
                  }}
                  onSubHover={(subIdx) => setSubHighlightedIdx(subIdx)}
                  onItemClick={handleItemClick}
                />
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
});
