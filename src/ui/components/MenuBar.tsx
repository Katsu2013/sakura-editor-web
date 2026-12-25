import React, { useState, useEffect, useRef } from 'react';
import {
  extractAccessKeyFromText,
  getEventAccessKey,
  getTopmostDialogScope,
} from '../utils/AccessKeyManager';

export interface MenuAction {
  id: string;
  label: string;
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
  onHover?: () => void;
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
  onHover,
  onItemClick,
}) => {
  const [isSubOpen, setIsSubOpen] = useState(false);
  const rowRef = useRef<HTMLDivElement>(null);

  if (item.separator) {
    return <div className="sakura-dropdown-separator" />;
  }

  const hasChildren = item.children && item.children.length > 0;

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
        setIsSubOpen(true);
        onHover?.();
      }}
      onMouseLeave={() => setIsSubOpen(false)}
      onClick={(e) => {
        if (hasChildren) {
          e.stopPropagation();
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
      {hasChildren && isSubOpen && (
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
            <MenuItemRow key={child.id || cIdx} item={child} onItemClick={onItemClick} />
          ))}
        </div>
      )}
    </div>
  );
};

export const MenuBar: React.FC<MenuBarProps> = React.memo(({ groups }) => {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [highlightedIdx, setHighlightedIdx] = useState<number>(-1);
  const menuBarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuBarRef.current && !menuBarRef.current.contains(e.target as Node)) {
        setOpenIndex(null);
        setHighlightedIdx(-1);
      }
    };
    window.addEventListener('mousedown', handleClickOutside);
    return () => window.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // 本家 Win32 準拠: Alt+アクセスキーでトップメニュー展開、展開中は単キー／矢印／Enter／Esc で操作可能
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      // モーダルダイアログが開いている間はダイアログ側のアクセスキーを優先する
      if (getTopmostDialogScope()) return;

      // 1. トップレベルメニューアクセスキー (Alt + F / E / C / S / G / W / H 等)
      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        const key = getEventAccessKey(e);
        if (!key) return;

        // メニュー展開中ならまず現在のドロップダウン内アイテムのアクセスキーを確認
        if (openIndex !== null && groups[openIndex]) {
          const matchedItem = groups[openIndex].items.find(
            (it) => !it.separator && !it.disabled && extractAccessKeyFromText(it.label) === key
          );
          if (matchedItem && matchedItem.action) {
            e.preventDefault();
            e.stopPropagation();
            setOpenIndex(null);
            setHighlightedIdx(-1);
            matchedItem.action();
            return;
          }
        }

        const matchedGroupIdx = groups.findIndex((g) => g.accessKey.toUpperCase() === key);
        if (matchedGroupIdx >= 0) {
          e.preventDefault();
          e.stopPropagation();
          setOpenIndex((prev) => (prev === matchedGroupIdx ? null : matchedGroupIdx));
          setHighlightedIdx(-1);
          return;
        }
      }

      // 2. ドロップダウン展開中のキーボード操作 (単キーアクセスキー / 矢印 / Enter / Escape)
      if (openIndex !== null && groups[openIndex]) {
        const items = groups[openIndex].items;

        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          setOpenIndex(null);
          setHighlightedIdx(-1);
          return;
        }

        if (e.key === 'ArrowRight') {
          e.preventDefault();
          e.stopPropagation();
          setOpenIndex((openIndex + 1) % groups.length);
          setHighlightedIdx(-1);
          return;
        }

        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          e.stopPropagation();
          setOpenIndex((openIndex - 1 + groups.length) % groups.length);
          setHighlightedIdx(-1);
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
          return;
        }

        if (e.key === 'Enter' && highlightedIdx >= 0) {
          const target = items[highlightedIdx];
          if (target && !target.separator && !target.disabled && target.action) {
            e.preventDefault();
            e.stopPropagation();
            setOpenIndex(null);
            setHighlightedIdx(-1);
            target.action();
          }
          return;
        }

        // Alt なしの単キーアクセスキー (例: Alt+F → N で「新規作成(N)」実行)
        if (!e.ctrlKey && !e.metaKey && !e.altKey) {
          const key = getEventAccessKey(e);
          if (key) {
            const matchedItem = items.find(
              (it) => !it.separator && !it.disabled && extractAccessKeyFromText(it.label) === key
            );
            if (matchedItem && matchedItem.action) {
              e.preventDefault();
              e.stopPropagation();
              setOpenIndex(null);
              setHighlightedIdx(-1);
              matchedItem.action();
            }
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [groups, openIndex, highlightedIdx]);

  const handleItemClick = (action?: () => void) => {
    if (action) action();
    setOpenIndex(null);
    setHighlightedIdx(-1);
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
            }}
            onMouseEnter={() => {
              if (openIndex !== null) {
                setOpenIndex(idx);
                setHighlightedIdx(-1);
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
                  onHover={() => setHighlightedIdx(itemIdx)}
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
