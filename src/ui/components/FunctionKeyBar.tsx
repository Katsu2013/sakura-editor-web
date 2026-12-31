import React, { useState, useEffect, useMemo } from 'react';
import {
  normalizeShortcutCombo,
  webIdToSakuraEntry,
} from '../../core/config/SakuraFunctionCodes';

export interface FunctionKeyItem {
  keyNum: number; // 1..12
  label: string;
  command: string;
}

export interface FunctionKeyBarProps {
  onExecuteCommand: (command: string) => void;
  position?: 'top' | 'bottom';
  groupCount?: number;
  keyBindings?: Record<string, string>;
  multiKeyBindings?: Record<string, string[]>;
  unboundKeys?: string[];
}

interface FnKeyDef {
  label: string;
  cmd: string;
  unsupportedReason?: string;
}

// 本家サクラエディタ 32bit Ver. 2.4.3.7173 既定ファンクションキー割当準拠
// F1（外部HTMLヘルプ）と F10（SQL*Plusで実行）はブラウザ制約により未対応のため非活性表示（.key等で再割当時は追随）
const DEFAULT_F_KEYS: Record<number, FnKeyDef> = {
  1: { label: '外部HTMLヘルプ', cmd: '', unsupportedReason: 'ブラウザ制約により外部HTMLヘルプ（.chm等）は未対応です' },
  2: { label: '次のブックマーク', cmd: 'bm-next' },
  3: { label: '次を検索', cmd: 'find-next' },
  4: { label: '上下に分割', cmd: 'split-h-toggle' },
  5: { label: '再描画', cmd: 'redraw' },
  6: { label: '範囲選択開始', cmd: 'begin-sel' },
  7: { label: '切り取り', cmd: 'cut' },
  8: { label: 'コピー', cmd: 'copy' },
  9: { label: '貼り付け', cmd: 'paste' },
  10: { label: 'SQL*Plusで実行', cmd: '', unsupportedReason: 'ブラウザ制約・セキュリティ方針により外部実行（SQL*Plus）は未対応です' },
  11: { label: 'アウトライン解析', cmd: 'outline' },
  12: { label: 'タグジャンプ', cmd: 'tag-jump' },
};

const SHIFT_F_KEYS: Record<number, FnKeyDef> = {
  1: { label: 'コマンド一覧', cmd: 'command-list' },
  2: { label: '前のブックマーク', cmd: 'bm-prev' },
  3: { label: '前を検索', cmd: 'find-prev' },
  4: { label: '左右に分割', cmd: 'split-v-toggle' },
  5: { label: '開き直す', cmd: 'ro-revert' },
  6: { label: '矩形範囲選択開始', cmd: 'begin-box' },
  7: { label: '前差分', cmd: 'diff-prev' },
  8: { label: 'CRLFコピー', cmd: 'copy-crlf' },
  9: { label: '折返しコピー', cmd: 'copy-wrap-nl' },
  10: { label: 'コマンド一覧', cmd: 'command-list' },
  11: { label: 'マーク', cmd: 'bm-toggle' },
  12: { label: 'タグバック', cmd: 'tag-jump-back' },
};

const CTRL_F_KEYS: Record<number, FnKeyDef> = {
  1: { label: 'プロパティ', cmd: 'prop' },
  2: { label: 'マーク', cmd: 'bm-toggle' },
  3: { label: 'マーク切替', cmd: 'toggle-search-mark' },
  4: { label: '閉じる', cmd: 'close' },
  5: { label: '外部コマンド', cmd: 'external-tool' },
  6: { label: '小文字', cmd: 'to-lower' },
  7: { label: '大文字', cmd: 'to-upper' },
  8: { label: '全角→半角', cmd: 'to-half' },
  9: { label: '全角カタ', cmd: 'to-kana' },
  10: { label: '全角ひら', cmd: 'to-hira' },
  11: { label: '半→全カタ', cmd: 'to-full-kana' },
  12: { label: '半→全ひら', cmd: 'to-full-hira' },
};

const ALT_F_KEYS: Record<number, FnKeyDef> = {
  1: { label: 'ヘルプ目次', cmd: 'about' },
  2: { label: '次マーク', cmd: 'bm-next' },
  3: { label: '次検索', cmd: 'find-next' },
  4: { label: '終了', cmd: 'exit-all-edit' },
  5: { label: '開き直す', cmd: 'ro-revert' },
  6: { label: '単語選択', cmd: 'select-word' },
  7: { label: '切取', cmd: 'cut' },
  8: { label: 'コピー', cmd: 'copy' },
  9: { label: '貼付', cmd: 'paste' },
  10: { label: 'コマンド一覧', cmd: 'command-list' },
  11: { label: 'アウトライン', cmd: 'outline' },
  12: { label: 'タグジャンプ', cmd: 'tag-jump' },
};

const DEFAULT_CMD_LABELS: Record<string, string> = (() => {
  const map: Record<string, string> = {};
  for (const table of [DEFAULT_F_KEYS, SHIFT_F_KEYS, CTRL_F_KEYS, ALT_F_KEYS]) {
    for (const def of Object.values(table)) {
      if (def.cmd && !(def.cmd in map)) {
        map[def.cmd] = def.label;
      }
    }
  }
  return map;
})();

function resolveCommandLabel(cmdId: string): string {
  if (DEFAULT_CMD_LABELS[cmdId]) return DEFAULT_CMD_LABELS[cmdId];
  const entry = webIdToSakuraEntry(cmdId);
  if (entry?.defaultLabel) {
    return entry.defaultLabel.replace(/\([A-Za-z0-9]\)|\.\.\.$/g, '').trim() || cmdId;
  }
  return cmdId;
}

export const FunctionKeyBar: React.FC<FunctionKeyBarProps> = React.memo(({
  onExecuteCommand,
  position = 'bottom',
  groupCount = 4,
  keyBindings,
  multiKeyBindings,
  unboundKeys,
}) => {
  const [isShift, setIsShift] = useState(false);
  const [isCtrl, setIsCtrl] = useState(false);
  const [isAlt, setIsAlt] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Shift') setIsShift(true);
      if (e.key === 'Control') setIsCtrl(true);
      if (e.key === 'Alt') setIsAlt(true);
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Shift') setIsShift(false);
      if (e.key === 'Control') setIsCtrl(false);
      if (e.key === 'Alt') setIsAlt(false);
    };
    const resetModifiers = () => {
      setIsShift(false);
      setIsCtrl(false);
      setIsAlt(false);
    };
    const handleVisibility = () => {
      if (document.hidden) resetModifiers();
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', resetModifiers);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', resetModifiers);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  const customComboToCmd = useMemo(() => {
    const map = new Map<string, string>();
    if (multiKeyBindings) {
      for (const [cmdId, list] of Object.entries(multiKeyBindings)) {
        if (!Array.isArray(list)) continue;
        for (const sc of list) {
          if (!sc) continue;
          const norm = normalizeShortcutCombo(sc);
          if (norm && !map.has(norm)) {
            map.set(norm, cmdId);
          }
        }
      }
    }
    if (keyBindings) {
      for (const [cmdId, sc] of Object.entries(keyBindings)) {
        if (!sc) continue;
        const norm = normalizeShortcutCombo(sc);
        if (norm && !map.has(norm)) {
          map.set(norm, cmdId);
        }
      }
    }
    return map;
  }, [keyBindings, multiKeyBindings]);

  const unboundSet = useMemo(() => {
    const set = new Set<string>();
    if (unboundKeys) {
      for (const sc of unboundKeys) {
        if (!sc) continue;
        const norm = normalizeShortcutCombo(sc);
        if (norm) set.add(norm);
      }
    }
    return set;
  }, [unboundKeys]);

  const getDef = (fNum: number): FnKeyDef => {
    const combo = isAlt
      ? `ALT+F${fNum}`
      : isShift
        ? `SHIFT+F${fNum}`
        : isCtrl
          ? `CTRL+F${fNum}`
          : `F${fNum}`;
    const customCmd = customComboToCmd.get(combo);
    if (customCmd) {
      return {
        label: resolveCommandLabel(customCmd),
        cmd: customCmd,
      };
    }
    if (unboundSet.has(combo)) {
      return { label: '', cmd: '' };
    }
    if (isAlt) return ALT_F_KEYS[fNum] || DEFAULT_F_KEYS[fNum];
    if (isShift) return SHIFT_F_KEYS[fNum] || DEFAULT_F_KEYS[fNum];
    if (isCtrl) return CTRL_F_KEYS[fNum] || DEFAULT_F_KEYS[fNum];
    return DEFAULT_F_KEYS[fNum];
  };

  const isTop = position === 'top';

  return (
    <div
      className="sakura-function-key-bar"
      style={{
        display: 'flex',
        alignItems: 'center',
        background: '#f0f0f0',
        borderTop: isTop ? 'none' : '1px solid #c0c0c0',
        borderBottom: isTop ? '1px solid #c0c0c0' : 'none',
        height: '24px',
        padding: '1px 2px',
        gap: '2px',
        userSelect: 'none',
        boxSizing: 'border-box',
        overflowX: 'auto',
      }}
    >
      {Array.from({ length: 12 }, (_, i) => i + 1).map((fNum) => {
        const def = getDef(fNum);
        const isDisabled = !def.cmd;
        const prefix = isAlt ? 'Alt+' : isShift ? 'Shift+' : isCtrl ? 'Ctrl+' : '';
        const effectiveGroup = Math.max(1, Math.min(12, groupCount || 4));
        const hasGroupGap = effectiveGroup < 12 && fNum > 1 && (fNum - 1) % effectiveGroup === 0;
        const titleText = def.unsupportedReason
          ? `${prefix}F${fNum}: ${def.label}（${def.unsupportedReason}）`
          : def.label
            ? `${prefix}F${fNum}: ${def.label}`
            : `${prefix}F${fNum}: （未割当）`;
        return (
          <button
            key={fNum}
            type="button"
            className="sakura-fn-btn"
            disabled={isDisabled}
            data-fn-key={`F${fNum}`}
            style={{
              flex: '1 1 0',
              minWidth: '58px',
              height: '20px',
              padding: '0 3px',
              marginLeft: hasGroupGap ? '6px' : undefined,
              fontSize: '11px',
              fontFamily: 'var(--sakura-ui-font)',
              background: isDisabled ? '#ececec' : '#e8e8e8',
              border: '1px solid #b0b0b0',
              borderRadius: '2px',
              cursor: isDisabled ? 'default' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-start',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              color: isDisabled ? '#777777' : '#222222',
            }}
            onClick={() => {
              if (!isDisabled) onExecuteCommand(def.cmd);
            }}
            title={titleText}
            onMouseEnter={(e) => { if (!isDisabled) e.currentTarget.style.background = '#dcebf8'; }}
            onMouseLeave={(e) => { if (!isDisabled) e.currentTarget.style.background = '#e8e8e8'; }}
            onMouseDown={(e) => { if (!isDisabled) e.currentTarget.style.background = '#b8d6f0'; }}
            onMouseUp={(e) => { if (!isDisabled) e.currentTarget.style.background = '#dcebf8'; }}
          >
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', fontSize: '11px' }}>
              {def.label}
            </span>
          </button>
        );
      })}
    </div>
  );
});
