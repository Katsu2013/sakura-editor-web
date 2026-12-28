import React, { useState, useMemo, useRef, useEffect } from 'react';
import { ALL_COMMANDS } from '../../../core/config/CommandList';

interface CommandListDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onExecuteCommand: (commandId: string) => void;
}

export const CommandListDialog: React.FC<CommandListDialogProps> = ({
  isOpen,
  onClose,
  onExecuteCommand,
}) => {
  const [filterText, setFilterText] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('すべて');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const rowRefs = useRef<(HTMLTableRowElement | null)[]>([]);

  const categories = ['すべて', 'ファイル', '編集', '変換', '検索', 'ツール', '設定', 'ウィンドウ', 'ヘルプ'];

  const filteredCommands = useMemo(() => {
    return ALL_COMMANDS.filter((cmd) => {
      const matchCat = selectedCategory === 'すべて' || cmd.category === selectedCategory;
      if (!matchCat) return false;
      if (!filterText) return true;
      const lower = filterText.toLowerCase();
      return (
        cmd.name.toLowerCase().includes(lower) ||
        cmd.id.toLowerCase().includes(lower) ||
        cmd.shortcut.toLowerCase().includes(lower) ||
        cmd.description.toLowerCase().includes(lower)
      );
    });
  }, [selectedCategory, filterText]);

  useEffect(() => {
    if (!isOpen) return;
    const row = rowRefs.current[selectedIndex];
    if (row) {
      row.scrollIntoView({ block: 'nearest' });
    }
  }, [isOpen, selectedIndex, filteredCommands.length]);

  if (!isOpen) return null;

  const handleExecute = () => {
    if (filteredCommands.length > 0 && selectedIndex < filteredCommands.length) {
      const cmd = filteredCommands[selectedIndex];
      onClose();
      onExecuteCommand(cmd.id);
    }
  };

  const handleDialogKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (e.target instanceof HTMLSelectElement) return;
      if (filteredCommands.length === 0) return;
      e.preventDefault();
      setSelectedIndex((prev) => {
        if (e.key === 'ArrowDown') {
          return Math.min(prev + 1, filteredCommands.length - 1);
        }
        return Math.max(prev - 1, 0);
      });
    } else if (e.key === 'Enter') {
      if (e.target instanceof HTMLButtonElement) return;
      if (filteredCommands.length === 0) return;
      e.preventDefault();
      handleExecute();
    }
  };

  const selectedCommand = filteredCommands[selectedIndex];

  return (
    <div className="sakura-dialog-overlay" onClick={onClose}>
      <div
        className="sakura-dialog-window"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleDialogKeyDown}
        style={{ width: '660px', height: '480px', display: 'flex', flexDirection: 'column' }}
      >
        <div className="sakura-dialog-titlebar">
          <span>コマンド一覧</span>
          <button className="sakura-dialog-close" onClick={onClose}>✕</button>
        </div>

        <div style={{ padding: '8px 12px', flex: 1, display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {/* 上部フィルター & 分類セレクタ */}
          <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flex: 1 }}>
              <span style={{ fontSize: '12px' }}>絞り込み(F):</span>
              <input
                type="text"
                value={filterText}
                onChange={(e) => {
                  setFilterText(e.target.value);
                  setSelectedIndex(0);
                }}
                placeholder="機能名・ショートカットキーを入力..."
                style={{
                  flex: 1,
                  padding: '3px 6px',
                  fontSize: '12px',
                  border: '1px solid #7f9db9',
                  backgroundColor: '#ffffff',
                }}
                autoFocus
              />
              {filterText && (
                <button
                  onClick={() => setFilterText('')}
                  style={{ padding: '2px 6px', fontSize: '11px', cursor: 'pointer' }}
                >
                  ✕
                </button>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ fontSize: '12px' }}>分類:</span>
              <select
                value={selectedCategory}
                onChange={(e) => {
                  setSelectedCategory(e.target.value);
                  setSelectedIndex(0);
                }}
                style={{
                  padding: '3px 6px',
                  fontSize: '12px',
                  border: '1px solid #7f9db9',
                  backgroundColor: '#ffffff',
                }}
              >
                {categories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>

          {/* コマンド一覧テーブル */}
          <div
            style={{
              flex: 1,
              border: '2px inset #ffffff',
              backgroundColor: '#ffffff',
              overflowY: 'auto',
              fontFamily: 'var(--sakura-ui-font)',
              fontSize: '12px',
            }}
          >
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ backgroundColor: '#ece9d8', borderBottom: '1px solid #a0a0a0', textAlign: 'left', position: 'sticky', top: 0 }}>
                  <th style={{ padding: '4px 8px', width: '80px', borderRight: '1px solid #d4d0c8' }}>分類</th>
                  <th style={{ padding: '4px 8px', borderRight: '1px solid #d4d0c8' }}>機能名</th>
                  <th style={{ padding: '4px 8px', width: '130px', borderRight: '1px solid #d4d0c8' }}>ショートカット</th>
                  <th style={{ padding: '4px 8px', width: '110px' }}>コマンドID</th>
                </tr>
              </thead>
              <tbody>
                {filteredCommands.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ textAlign: 'center', padding: '20px', color: '#808080' }}>
                      該当するコマンドが見つかりません。
                    </td>
                  </tr>
                ) : (
                  filteredCommands.map((cmd, idx) => {
                    const isSelected = idx === selectedIndex;
                    return (
                      <tr
                        key={cmd.id}
                        ref={(el) => {
                          rowRefs.current[idx] = el;
                        }}
                        onClick={() => setSelectedIndex(idx)}
                        onDoubleClick={handleExecute}
                        style={{
                          backgroundColor: isSelected ? '#000080' : idx % 2 === 1 ? '#f8fafc' : '#ffffff',
                          color: isSelected ? '#ffffff' : '#000000',
                          cursor: 'pointer',
                          userSelect: 'none',
                        }}
                      >
                        <td style={{ padding: '3px 8px', borderRight: '1px solid #f0f0f0' }}>{cmd.category}</td>
                        <td style={{ padding: '3px 8px', borderRight: '1px solid #f0f0f0', fontWeight: 'bold' }}>{cmd.name}</td>
                        <td style={{ padding: '3px 8px', borderRight: '1px solid #f0f0f0', color: isSelected ? '#ffffff' : '#0000aa' }}>{cmd.shortcut}</td>
                        <td style={{ padding: '3px 8px', color: isSelected ? '#dbeafe' : '#64748b', fontSize: '11px', fontFamily: 'monospace' }}>{cmd.id}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* 説明パネル */}
          <div
            style={{
              padding: '6px 8px',
              backgroundColor: '#ffffef',
              border: '1px solid #d4d0c8',
              fontSize: '11px',
              color: '#333333',
              minHeight: '28px',
            }}
          >
            {selectedCommand ? (
              <span><strong>{selectedCommand.name}</strong>: {selectedCommand.description}</span>
            ) : (
              <span>コマンドを選択してください。</span>
            )}
          </div>

          {/* ダイアログボタン群 */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
            <button
              onClick={handleExecute}
              className="sakura-btn"
              disabled={filteredCommands.length === 0}
              style={{ fontWeight: 'bold', minWidth: '80px' }}
            >
              実行(E)
            </button>
            <button onClick={onClose} className="sakura-btn" style={{ minWidth: '80px' }}>
              閉じる
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
