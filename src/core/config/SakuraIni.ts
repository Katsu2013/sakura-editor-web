import {
  DEFAULT_TYPE_SETTINGS,
  INITIAL_COLOR_SETTINGS,
  type ColorItemSetting,
  type RegexKeywordEntry,
  type TypeSettingItem,
} from './TypeSettingsModel';

declare module './TypeSettingsModel' {
  interface TypeSettingItem {
    lineCommentColumn1?: number;
    lineCommentColumn2?: number;
    lineCommentColumn3?: number;
  }
}
import {
  DEFAULT_COMMON_SETTINGS,
  type CommonSettingsModel,
  type MenuItemNode,
} from './CommonSettingsModel';
import { sanitizeCommonSettings } from './SettingsValidator';
import { classicSakuraTheme } from '../../renderer/CanvasRenderer';
import { CharEncoding } from '../encoding/CharEncoding';
import type { CharacterEncoding } from '../buffer/types';
import { SAKURA_OUTLINE_TYPES, outlineIdToKey } from '../outline/OutlineAnalyzer';
import {
  extractMenuAccessKey,
  normalizeShortcutCombo,
  parseShortcutToSakuraVk,
  sakuraTokenToWebEntry,
  sakuraVkToShortcutString,
  webIdToSakuraEntry,
} from './SakuraFunctionCodes';

export interface KeyBindingsState {
  keyBindings: Record<string, string>;
  multiKeyBindings?: Record<string, string[]>;
  unboundKeys?: string[];
}

export interface ParsedKeyBindingsDetail {
  keyBindings: Record<string, string>;
  multiKeyBindings: Record<string, string[]>;
  unboundKeys: string[];
}

/**
 * 既定ショートカット集合（.key 取込時に未使用の 0 スロットで unboundKeys が膨らまないよう判定に利用）
 */
const KNOWN_DEFAULT_SHORTCUTS: ReadonlySet<string> = new Set(
  [
    ...Object.values(DEFAULT_COMMON_SETTINGS.keyBindings),
    'Ctrl+Z', 'Ctrl+Y', 'Ctrl+Shift+Z', 'Ctrl+A', 'Ctrl+S', 'Ctrl+Shift+S',
    'Ctrl+O', 'Ctrl+N', 'Ctrl+F', 'Ctrl+R', 'Ctrl+G', 'Ctrl+J', 'Ctrl+Enter',
    'Ctrl+[', 'Ctrl+Shift+M', 'Ctrl+Shift+L', 'Ctrl+Shift+K', 'Ctrl+I', 'Ctrl+Shift+I',
    'Ctrl+D', 'Ctrl+Shift+C', 'Ctrl+Shift+P', 'Ctrl+P', 'Ctrl+Alt+P', 'Ctrl+B',
    'Alt+Enter', 'Ctrl+W', 'Ctrl+Tab', 'Ctrl+Shift+Tab', 'Ctrl+Alt+F5', 'Ctrl+Alt+Shift+F5',
    'Ctrl+1', 'Ctrl+2', 'Ctrl+3', 'Ctrl+4', 'Ctrl+5', 'Ctrl+6', 'Ctrl+7',
    'Ctrl+Alt+X', 'Ctrl+Alt+S', 'Ctrl+Alt+W', 'Ctrl+Alt+U',
    'Insert', 'Esc',
    'F1', 'Shift+F1', 'Ctrl+F1',
    'F2', 'Shift+F2', 'Ctrl+F2',
    'F3', 'Shift+F3', 'Ctrl+F3', 'Ctrl+Shift+F3',
    'F4', 'Shift+F4', 'Ctrl+F4', 'Alt+F4',
    'F5', 'Shift+F5', 'Ctrl+F5',
    'F6', 'Shift+F6', 'Ctrl+F6',
    'F7', 'Shift+F7', 'Ctrl+F7',
    'F8', 'Shift+F8', 'Ctrl+F8',
    'F9', 'Shift+F9', 'Ctrl+F9',
    'F10', 'Shift+F10', 'Ctrl+F10',
    'F11', 'Shift+F11', 'Ctrl+F11',
    'F12', 'Shift+F12', 'Ctrl+F12',
  ].map(normalizeShortcutCombo)
);

/**
 * サクラエディタ内部カラーキー <-> 本家 Ver. 2.4.3 .col / .ini の C[XXX] 識別子マッピング
 */
export const SAKURA_COLOR_CODE_MAP: ReadonlyArray<{ internalKey: string; sakuraCode: string }> = [
  { internalKey: 'text', sakuraCode: 'TXT' },
  { internalKey: 'ruler', sakuraCode: 'RUL' },
  { internalKey: 'caret', sakuraCode: 'CAR' },
  { internalKey: 'lineNumber', sakuraCode: 'LNO' },
  { internalKey: 'modifiedLine', sakuraCode: 'MOD' },
  { internalKey: 'selection', sakuraCode: 'SEL' },
  { internalKey: 'currentLine', sakuraCode: 'CBK' },
  { internalKey: 'lineEnd', sakuraCode: 'EOL' },
  { internalKey: 'eof', sakuraCode: 'EOF' },
  { internalKey: 'wrapMarker', sakuraCode: 'RAP' },
  { internalKey: 'tab', sakuraCode: 'TAB' },
  { internalKey: 'fullSpace', sakuraCode: 'ZEN' },
  { internalKey: 'halfSpace', sakuraCode: 'SPC' },
  { internalKey: 'bookmark', sakuraCode: 'MRK' },
  { internalKey: 'searchMark', sakuraCode: 'FND' },
  { internalKey: 'bracket', sakuraCode: 'BRC' },
  { internalKey: 'comment', sakuraCode: 'CMT' },
  { internalKey: 'string', sakuraCode: 'SQT' },
  { internalKey: 'doubleString', sakuraCode: 'WQT' },
  { internalKey: 'number', sakuraCode: 'NUM' },
  { internalKey: 'url', sakuraCode: 'URL' },
  { internalKey: 'keyword', sakuraCode: 'KW1' },
  { internalKey: 'keyword2', sakuraCode: 'KW2' },
  { internalKey: 'keyword3', sakuraCode: 'KW3' },
  { internalKey: 'keyword4', sakuraCode: 'KW4' },
  { internalKey: 'keyword5', sakuraCode: 'KW5' },
  { internalKey: 'keyword6', sakuraCode: 'KW6' },
  { internalKey: 'keyword7', sakuraCode: 'KW7' },
  { internalKey: 'keyword8', sakuraCode: 'KW8' },
  { internalKey: 'keyword9', sakuraCode: 'KW9' },
  { internalKey: 'keyword10', sakuraCode: 'KWA' },
  { internalKey: 'regex1', sakuraCode: 'RK1' },
  { internalKey: 'regex2', sakuraCode: 'RK2' },
  { internalKey: 'regex3', sakuraCode: 'RK3' },
  { internalKey: 'regex4', sakuraCode: 'RK4' },
  { internalKey: 'regex5', sakuraCode: 'RK5' },
  { internalKey: 'regex6', sakuraCode: 'RK6' },
  { internalKey: 'regex7', sakuraCode: 'RK7' },
  { internalKey: 'regex8', sakuraCode: 'RK8' },
  { internalKey: 'regex9', sakuraCode: 'RK9' },
  { internalKey: 'regex10', sakuraCode: 'RKA' },
];

const SAKURA_CODE_TO_INTERNAL: Record<string, string> = Object.fromEntries(
  SAKURA_COLOR_CODE_MAP.map(({ internalKey, sakuraCode }) => [sakuraCode, internalKey])
);
// 本家サクラエディタの各種別名・旧識別子
// 注意: 本家 Ver. 2.4.3.7173 の C[UND]（カーソル行アンダーライン）と C[EBK]（偶数行背景色）は
// C[CBK]（カーソル行背景色）・C[LNO]（行番号）とは別要素のため上書きマッピングしない
SAKURA_CODE_TO_INTERNAL['COM'] = 'comment';
SAKURA_CODE_TO_INTERNAL['GYO'] = 'lineNumber';
SAKURA_CODE_TO_INTERNAL['CUR'] = 'currentLine';
SAKURA_CODE_TO_INTERNAL['CRL'] = 'lineEnd';
SAKURA_CODE_TO_INTERNAL['BRK'] = 'bracket';
SAKURA_CODE_TO_INTERNAL['BMK'] = 'bookmark';
SAKURA_CODE_TO_INTERNAL['DGT'] = 'number';
SAKURA_CODE_TO_INTERNAL['DIG'] = 'number';
SAKURA_CODE_TO_INTERNAL['FND1'] = 'searchMark';
SAKURA_CODE_TO_INTERNAL['KW10'] = 'keyword10';
SAKURA_CODE_TO_INTERNAL['RK10'] = 'regex10';
SAKURA_CODE_TO_INTERNAL['RXA'] = 'regex10';
for (let i = 1; i <= 10; i++) {
  SAKURA_CODE_TO_INTERNAL[`RX${i}`] = `regex${i}`;
  if (i < 10) {
    SAKURA_CODE_TO_INTERNAL[`RK0${i}`] = `regex${i}`;
    SAKURA_CODE_TO_INTERNAL[`RX0${i}`] = `regex${i}`;
    SAKURA_CODE_TO_INTERNAL[`KW0${i}`] = i === 1 ? 'keyword' : `keyword${i}`;
  }
}

/**
 * 本家サクラエディタ Ver. 2.4.3 EColorIndexType の数値コード -> 正規表現色指定ラベル
 * (COLORIDX_URL=12, COLORIDX_KEYWORD1=15..24, COLORIDX_COMMENT=25, COLORIDX_SSTRING=26,
 *  COLORIDX_DIGIT=28, COLORIDX_REGEX1=29..38 等)
 */
const SAKURA_COLOR_INDEX_TO_REGEX_LABEL: Record<number, string> = {
  12: 'URL',
  15: '強調キーワード1',
  16: '強調キーワード2',
  17: '強調キーワード3',
  18: '強調キーワード4',
  19: '強調キーワード5',
  20: '強調キーワード6',
  21: '強調キーワード7',
  22: '強調キーワード8',
  23: '強調キーワード9',
  24: '強調キーワード10',
  25: 'コメント',
  26: '文字列',
  27: '文字列',
  28: '数値',
  29: '正規表現キーワード1',
  30: '正規表現キーワード2',
  31: '正規表現キーワード3',
  32: '正規表現キーワード4',
  33: '正規表現キーワード5',
  34: '正規表現キーワード6',
  35: '正規表現キーワード7',
  36: '正規表現キーワード8',
  37: '正規表現キーワード9',
  38: '正規表現キーワード10',
};

function parseBoundedInt(raw: string | undefined, fallback: number, min: number, max: number): number {
  if (raw === undefined) return fallback;
  const n = parseInt(raw, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function parseBoolFlag(raw: string | undefined, fallback: boolean): boolean {
  if (raw === undefined) return fallback;
  if (raw === '1' || raw.toLowerCase() === 'true') return true;
  if (raw === '0' || raw.toLowerCase() === 'false') return false;
  return fallback;
}

/**
 * CSS カラー (#rrggbb / #rgb) を本家 Win32 COLORREF の 6桁 HEX (bbggrr) に変換
 * 例: 青 #0000ff -> ff0000, 赤 #ff0000 -> 0000ff, クリーム #ffffef -> efffff
 */
export function cssHexToSakuraBgr(color: string | undefined, fallback: string): string {
  const src = (color || fallback).trim();
  let rrggbb: string | null = null;
  const m6 = src.match(/^#?([0-9a-fA-F]{6})$/);
  if (m6) {
    rrggbb = m6[1].toLowerCase();
  } else {
    const m3 = src.match(/^#?([0-9a-fA-F]{3})$/);
    if (m3) {
      const [r, g, b] = m3[1].toLowerCase();
      rrggbb = `${r}${r}${g}${g}${b}${b}`;
    }
  }
  if (!rrggbb) {
    rrggbb = fallback.replace(/^#/, '').toLowerCase().padEnd(6, '0').slice(0, 6);
  }
  const r = rrggbb.slice(0, 2);
  const g = rrggbb.slice(2, 4);
  const b = rrggbb.slice(4, 6);
  return `${b}${g}${r}`;
}

/**
 * 本家 Win32 COLORREF の 6桁 HEX (bbggrr) を CSS #rrggbb に変換
 * 明示的に '#' で始まる場合は CSS #rrggbb としてそのまま解釈する
 */
export function sakuraBgrToCssHex(hex: string | undefined): string | undefined {
  if (!hex) return undefined;
  const trimmed = hex.trim();
  if (trimmed.startsWith('#')) {
    const body = trimmed.slice(1);
    if (/^[0-9a-fA-F]{6}$/.test(body)) return `#${body.toLowerCase()}`;
    if (/^[0-9a-fA-F]{3}$/.test(body)) {
      const [r, g, b] = body.toLowerCase();
      return `#${r}${r}${g}${g}${b}${b}`;
    }
    return undefined;
  }
  if (/^[0-9a-fA-F]{6}$/.test(trimmed)) {
    const bgr = trimmed.toLowerCase();
    const b = bgr.slice(0, 2);
    const g = bgr.slice(2, 4);
    const r = bgr.slice(4, 6);
    return `#${r}${g}${b}`;
  }
  return undefined;
}

/**
 * 正規表現キーワードの色指定ラベル <-> 本家 .ini コード (RK1..RK10, URL 等)
 */
export function regexColorNameToSakuraCode(colorName: string): string {
  const trimmed = (colorName || '').trim();
  const m = trimmed.match(/^正規表現キーワード([1-9]|10)$/);
  if (m) return m[1] === '10' ? 'RKA' : `RK${m[1]}`;
  if (trimmed.toUpperCase() === 'URL') return 'URL';
  if (trimmed === '強調キーワード1' || trimmed === 'キーワード (予約語)') return 'KW1';
  const km = trimmed.match(/^強調キーワード([2-9]|10)$/);
  if (km) return km[1] === '10' ? 'KWA' : `KW${km[1]}`;
  if (trimmed === 'コメント') return 'CMT';
  if (trimmed === '文字列') return 'SQT';
  if (trimmed === '数値') return 'NUM';
  return 'RK1';
}

export function sakuraCodeToRegexColorName(codeOrLabel: string): string {
  const trimmed = (codeOrLabel || '').trim();
  if (
    /^正規表現キーワード([1-9]|10)$/.test(trimmed) ||
    /^強調キーワード([1-9]|10)$/.test(trimmed) ||
    trimmed === 'URL' ||
    trimmed === 'コメント' ||
    trimmed === '文字列' ||
    trimmed === '数値'
  ) {
    return trimmed;
  }
  if (/^\d+$/.test(trimmed)) {
    const num = parseInt(trimmed, 10);
    if (SAKURA_COLOR_INDEX_TO_REGEX_LABEL[num]) {
      return SAKURA_COLOR_INDEX_TO_REGEX_LABEL[num];
    }
  }
  const upper = trimmed.toUpperCase();
  if (upper === 'RKA' || upper === 'RXA') return '正規表現キーワード10';
  const rk = upper.match(/^R[KX]0?([1-9]|10)$/);
  if (rk) return `正規表現キーワード${rk[1]}`;
  if (upper === 'URL') return 'URL';
  if (upper === 'KW1' || upper === 'KW01') return '強調キーワード1';
  if (upper === 'KWA') return '強調キーワード10';
  const kw = upper.match(/^KW0?([2-9]|10)$/);
  if (kw) return `強調キーワード${kw[1]}`;
  if (upper === 'COM' || upper === 'CMT') return 'コメント';
  if (upper === 'SQT' || upper === 'WQT') return '文字列';
  if (upper === 'DGT' || upper === 'DIG' || upper === 'NUM') return '数値';
  return '正規表現キーワード1';
}

interface ParsedIniSections {
  sections: Record<string, Record<string, string>>;
  flat: Record<string, string>;
  sectionLines: Record<string, Array<{ key: string; value: string }>>;
  sectionOrder: string[];
}

function parseIniText(iniText: string): ParsedIniSections {
  const cleaned = iniText.replace(/^\uFEFF/, '');
  const lines = cleaned.split(/\r\n|\r|\n/);
  const sections: Record<string, Record<string, string>> = {};
  const sectionLines: Record<string, Array<{ key: string; value: string }>> = {};
  const sectionOrder: string[] = [];
  const flat: Record<string, string> = {};
  let currentSection = '';

  for (const rawLine of lines) {
    const noCr = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine;
    const line = noCr.replace(/^\s+/, '');
    if (!line || line.startsWith(';') || line.startsWith('//')) continue;

    const trimmedLine = line.trimEnd();
    if (trimmedLine.startsWith('[') && trimmedLine.endsWith(']') && trimmedLine.length > 2) {
      currentSection = trimmedLine.slice(1, -1).trim();
      if (!sections[currentSection]) {
        sections[currentSection] = {};
        sectionLines[currentSection] = [];
        sectionOrder.push(currentSection);
      }
      continue;
    }

    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;

    const key = line.slice(0, eqIdx).trim();
    const value = line.slice(eqIdx + 1);

    if (!sections[currentSection]) {
      sections[currentSection] = {};
      sectionLines[currentSection] = [];
    }
    sections[currentSection][key] = value;
    sectionLines[currentSection].push({ key, value });
    flat[key] = value;
  }

  return { sections, flat, sectionLines, sectionOrder };
}

function serializeColorLines(
  colorSettings: Record<string, ColorItemSetting>,
  extraColorLines?: Record<string, string>
): string[] {
  const textBg = cssHexToSakuraBgr(colorSettings.text?.bg, '#fffbf0');
  const map: Record<string, string> = {
    CTL: `1,0,00ffff,${textBg},0`,
    CVL: `0,0,ff8080,${textBg},0`,
    DFA: `1,0,d20000,ffd0a2,0`,
    DFC: `1,0,006f00,c0fdbd,0`,
    DFD: `1,0,006ad5,ace9ff,0`,
    EBK: `0,0,000000,f3f3f3,0`,
    FN2: `1,0,000000,ffffa0,0`,
    FN3: `1,0,000000,99ff99,0`,
    FN4: `1,0,000000,9999ff,0`,
    FN5: `1,0,000000,ff66ff,0`,
    HDC: `0,0,400080,${textBg},0`,
    IME: `1,0,0000ff,${textBg},0`,
    NOT: `0,0,ffc0c0,${textBg},0`,
    PGV: `1,0,${textBg},ffe6be,0`,
    UND: `1,0,ff0000,${textBg},0`,
    VER: `0,0,c0c0c0,${textBg},0`,
  };

  if (extraColorLines) {
    for (const [code, val] of Object.entries(extraColorLines)) {
      const upper = code.toUpperCase();
      if (!SAKURA_CODE_TO_INTERNAL[upper] && val) {
        map[upper] = val;
      }
    }
  }

  for (const { internalKey, sakuraCode } of SAKURA_COLOR_CODE_MAP) {
    const base = INITIAL_COLOR_SETTINGS[internalKey];
    const item = colorSettings[internalKey] || base;
    if (!item) continue;
    const show = item.show === false ? 0 : 1;
    const bold = item.bold ? 1 : 0;
    const fg = cssHexToSakuraBgr(item.fg, base?.fg || '#000000');
    const bg = cssHexToSakuraBgr(item.bg, base?.bg || '#fffbf0');
    const underline = item.underline ? 1 : 0;
    map[sakuraCode] = `${show},${bold},${fg},${bg},${underline}`;
  }

  return Object.keys(map)
    .sort()
    .map((code) => `C[${code}]=${map[code]}`);
}

function parseColorEntriesFromPairs(
  pairs: Array<{ key: string; value: string }>
): { colors: Record<string, ColorItemSetting>; extraColorLines: Record<string, string> } {
  const out: Record<string, ColorItemSetting> = {};
  const extraColorLines: Record<string, string> = {};
  for (const { key, value } of pairs) {
    const m = key.match(/^C\[([A-Za-z0-9_]+)\]$/);
    if (!m) continue;
    const sakuraCode = m[1].toUpperCase();
    const internalKey = SAKURA_CODE_TO_INTERNAL[sakuraCode];
    if (!internalKey) {
      if (value.trim()) {
        extraColorLines[sakuraCode] = value.trim();
      }
      continue;
    }

    const base = INITIAL_COLOR_SETTINGS[internalKey];
    if (!base) continue;

    const parts = value.split(',').map((p) => p.trim());
    if (parts.length < 4) continue;

    const show = parts[0] !== '0';
    const bold = parts[1] === '1';
    const fg = sakuraBgrToCssHex(parts[2]) || base.fg;
    const bg = sakuraBgrToCssHex(parts[3]) || base.bg;
    const underline = parts.length >= 5 ? parts[4] === '1' : !!base.underline;

    out[internalKey] = {
      ...base,
      show,
      bold,
      fg,
      bg,
      underline,
    };
  }
  return { colors: out, extraColorLines };
}

function formatSakuraRegexPattern(pattern: string): string {
  const trimmed = (pattern || '').trim();
  if (!trimmed) return '';
  // 既に本家 bregonig 形式 (/.../k, m/.../ki, m#...#k 等) ならそのまま保持
  if (/^\/.+\/[a-zA-Z]*$/.test(trimmed)) {
    return trimmed;
  }
  if (trimmed.length >= 3 && trimmed[0] === 'm' && /^[^a-zA-Z0-9\s\\]$/.test(trimmed[1])) {
    const delim = trimmed[1];
    for (let pos = 2; pos < trimmed.length; pos++) {
      if (trimmed[pos] === '\\') {
        pos++;
        continue;
      }
      if (trimmed[pos] === delim && /^[a-zA-Z]*$/.test(trimmed.slice(pos + 1))) {
        return trimmed;
      }
    }
  }
  const escaped = trimmed.replace(/(?<!\\)\//g, '\\/');
  return `/${escaped}/k`;
}

export interface TypeIniExportOptions {
  typeIndex?: number;
  keywordSets?: ReadonlyArray<{ name: string; caseSensitive: boolean; keywords?: string[] }>;
}

function resolveKeywordSetMeta(
  kwName: string | undefined,
  keywordSets: ReadonlyArray<{ name: string; caseSensitive: boolean }>
): { index: number; caseSensitive: boolean } {
  const trimmed = (kwName || '').trim();
  if (!trimmed) return { index: -1, caseSensitive: true };
  const lower = trimmed.toLowerCase();
  const idx = keywordSets.findIndex((s) => s.name.trim().toLowerCase() === lower);
  if (idx >= 0) {
    return { index: idx, caseSensitive: keywordSets[idx].caseSensitive };
  }
  return { index: -1, caseSensitive: true };
}

function normalizeSingleFontFaceName(raw: string | undefined): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  const first = trimmed.split(',')[0].trim().replace(/^["']|["']$/g, '').trim();
  if (!first || /^(monospace|sans-serif|serif)$/i.test(first)) return '';
  return first.slice(0, 31);
}

function serializeTypeSectionBody(
  settings: TypeSettingItem,
  typeIndex: number = 0,
  keywordSets: ReadonlyArray<{ name: string; caseSensitive: boolean }> = DEFAULT_COMMON_SETTINGS.keyword.sets
): string[] {
  // 本家 nTextWrapMethod: 0=折り返さない, 1=指定桁で折り返す, 2=右端で折り返す
  const wrapMethodNum =
    settings.wrapConfig.wrapMode === 'none'
      ? 0
      : settings.wrapConfig.wrapMode === 'column'
      ? 1
      : 2;

  const cs = settings.commentStyle || {};
  const strType =
    settings.stringEscape === 'なし'
      ? 2
      : settings.stringEscape?.includes('""') || settings.stringEscape?.includes("''")
      ? 1
      : 0;
  const lineNumIsCRLF = settings.lineNumberType === 'visual' ? 0 : 1;
  const lineTermType = settings.lineTermType ?? 1;
  const wordWrapNum = settings.wordWrap ? 1 : 0;

  const allKwNames = [settings.keywordSet1 || '', ...(settings.keywordSets2to10 || Array(9).fill(''))];
  const kwIndices = allKwNames.map((name) => resolveKeywordSetMeta(name, keywordSets).index);

  // 本家 Ver. 2.4.3.7173 nInts 12要素パック:
  // [0]=nIdx, [1]=nMaxLineKetas, [2]=nColmSpace, [3]=nTabSpace, [4]=nKeyWordSetIdx[0],
  // [5]=nKeyWordSetIdx[1], [6]=nStringType, [7]=bLineNumIsCRLF, [8]=nLineTermType,
  // [9]=bWordWrap, [10]=nCurrentPrintSetting, [11]=reserved
  const nInts = [
    typeIndex,
    settings.wrapConfig.wrapColumn,
    settings.charSpacing || 0,
    settings.wrapConfig.tabSize,
    kwIndices[0],
    kwIndices[1],
    strType,
    lineNumIsCRLF,
    lineTermType,
    wordWrapNum,
    0,
    0,
  ].join(',');

  const lineTermChar = (settings.lineTermChar ?? ':').slice(0, 1) || ':';

  // 本家 Ver. 2.4.3.7173 の CImpExpType::Export 出力と厳密同一のキー集合・ASCII 昇順
  const lines: string[] = [
    ...serializeColorLines(settings.colorSettings, settings.extraColorLines),
    'FileTree(0).bIgnoreHidden=1',
    'FileTree(0).bIgnoreReadOny=0',
    'FileTree(0).bIgnoreSystem=0',
    'FileTree(0).eItemType=0',
    'FileTree(0).nDepth=0',
    'FileTree(0).szTargetFile=*.*',
    'FileTree(0).szTargetPath=.',
    ...(settings.regexKeywords || []).map((rk, idx) => {
      const num = String(idx).padStart(3, '0');
      const code = regexColorNameToSakuraCode(rk.colorName);
      return `RxKey[${num}]=${code},${formatSakuraRegexPattern(rk.pattern)}`;
    }),
    `bAutoIndent=${settings.autoIndent ? 1 : 0}`,
    `bAutoIndent_ZENSPACE=${settings.autoIndentZenSpace === false ? 0 : 1}`,
    'bChkEnterAtEnd=1',
    `bDefaultBom=${settings.defaultBom ? 1 : 0}`,
    'bDetectIndentationStyleOnFileLoad=1',
    'bFileTreeProject=1',
    `bHokanLoHiCase=${settings.hokanLoHiCase ? 1 : 0}`,
    'bIndentCppCommentIgnore=1',
    'bIndentCppStringIgnore=1',
    'bIndentCppUndoSep=0',
    `bInsSpace=${settings.insertSpacesForTab ? 1 : 0}`,
    `bKinsokuHead=${settings.kinsokuHeadFlag ? 1 : 0}`,
    `bKinsokuHide=${settings.kinsokuHideFlag ? 1 : 0}`,
    `bKinsokuKuto=${settings.kinsokuKutoFlag ? 1 : 0}`,
    `bKinsokuRet=${settings.kinsokuRetFlag ? 1 : 0}`,
    `bKinsokuTail=${settings.kinsokuTailFlag ? 1 : 0}`,
    'bOutlineDockDisp=0',
    'bOutlineSortDesc=0',
    `bPriorCesu8=${settings.priorCesu8 ? 1 : 0}`,
    `bRTrimPrevLine=${settings.rtrimPrevLine ? 1 : 0}`,
    `bStringEndLine=${settings.stringEndLine ? 1 : 0}`,
    `bStringLineOnly=${settings.stringLineOnly ? 1 : 0}`,
    'bTabArrow=0',
    'bTypeHtmlHelpIsSingle=1',
    `bUseDocumentIcon=${settings.useDocumentIcon ? 1 : 0}`,
    `bUseHokanByFile=${settings.useHokanByFile === false ? 0 : 1}`,
    `bUseHokanByKeyword=${settings.useHokanByKeyword ? 1 : 0}`,
    `bUseKeyHelpAllSearch=${settings.keyHelpHitNext ? 1 : 0}`,
    `bUseKeyHelpKeyDisp=${settings.keyHelpShowKeyword ? 1 : 0}`,
    `bUseKeyHelpPrefix=${settings.keyHelpPrefixMatch ? 1 : 0}`,
    `bUseKeyWordHelp=${settings.useKeyWordHelp ? 1 : 0}`,
    `bUseRegexKeyword=${settings.useRegexKeywords ? 1 : 0}`,
    `bUseTypeFont=${settings.useTypeFont ? 1 : 0}`,
    'bgImgOpacity=255',
    'bgImgPath=',
    'bgImgPos=0',
    'bgImgPosOffsetX=0',
    'bgImgPosOffsetY=0',
    'bgImgRepeartX=1',
    'bgImgRepeartY=1',
    'bgImgScrollX=1',
    'bgImgScrollY=1',
    `cLineTermChar=${lineTermChar}`,
    `eDefaultCodetype=${settings.defaultCodetype ?? 4}`,
    `eDefaultEoltype=${settings.defaultEoltype ?? 1}`,
    'eOutlineDockSide=0',
    `id=${typeIndex}`,
    'lf=0,0,0,0,0,0,0,0,0,0,0,0,0',
    `lfFaceName=${settings.useTypeFont ? normalizeSingleFontFaceName(settings.typeFontFaceName || settings.fontFamily) : ''}`,
    `nDefaultOutline=${settings.defaultOutline ?? 0}`,
    'nDockOutline=0',
    'nFileTreeItemCount=1',
    'nHokanType=0',
    'nImeState=256',
    'nIndentLayout=0',
    `nInts=${nInts}`,
    'nKeyHelpRMenuShowType=1',
    `nKeywordSelect10=${kwIndices[9]}`,
    `nKeywordSelect3=${kwIndices[2]}`,
    `nKeywordSelect4=${kwIndices[3]}`,
    `nKeywordSelect5=${kwIndices[4]}`,
    `nKeywordSelect6=${kwIndices[5]}`,
    `nKeywordSelect7=${kwIndices[6]}`,
    `nKeywordSelect8=${kwIndices[7]}`,
    `nKeywordSelect9=${kwIndices[8]}`,
    `nLineCommentColumn=${settings.lineCommentColumn1 ?? -1}`,
    `nLineCommentColumn2=${settings.lineCommentColumn2 ?? -1}`,
    `nLineCommentColumn3=${settings.lineCommentColumn3 ?? -1}`,
    `nLineNumWidth=${settings.lineNumWidth ?? 2}`,
    `nLineSpace=${settings.lineSpacing ?? 1}`,
    'nNoteLineOffset=0',
    'nOutlineSortCol=0',
    'nOutlineSortType=0',
    `nPointSize=${settings.useTypeFont ? Math.max(0, Math.round((settings.fontSize || 0) * 10)) : 0}`,
    `nSmartIndent=${settings.smartIndent ?? 0}`,
    `nTextWrapMethod=${wrapMethodNum}`,
    'nVertLineIdx1=0',
    `szBlockCommentFrom=${cs.block1?.start || ''}`,
    `szBlockCommentFrom2=${cs.block2?.start || ''}`,
    `szBlockCommentTo=${cs.block1?.end || ''}`,
    `szBlockCommentTo2=${cs.block2?.end || ''}`,
    'szExtHelp=',
    'szExtHtmlHelp=',
    'szFileTreeProjectIni=',
    `szHokanFile=${settings.hokanFile ?? ''}`,
    'szIndentChars=',
    `szKinsokuHead=${settings.kinsokuHead ?? ''}`,
    `szKinsokuKuto=${settings.kinsokuKuto ?? '、。，．､｡,.'}`,
    `szKinsokuTail=${settings.kinsokuTail ?? ''}`,
    `szLineComment=${cs.line1 || ''}`,
    `szLineComment2=${cs.line2 || ''}`,
    `szLineComment3=${cs.line3 || ''}`,
    `szOutlineRuleFilename=${settings.outlineRuleFilename ?? ''}`,
    `szTabViewString=${settings.tabViewString ?? '^       '}`,
    `szTypeExts=${settings.extensions}`,
    `szTypeName=${settings.name}`,
    'xyOutlineDock=0,0,0,0',
  ];

  return lines;
}

function serializeTypeExSection(
  settings: TypeSettingItem,
  keywordSets: ReadonlyArray<{ name: string; caseSensitive: boolean }> = DEFAULT_COMMON_SETTINGS.keyword.sets
): string[] {
  const allKwNames = [settings.keywordSet1 || '', ...(settings.keywordSets2to10 || Array(9).fill(''))];
  const lines: string[] = [];
  allKwNames.forEach((kwName, i) => {
    const trimmed = (kwName || '').trim();
    if (!trimmed) return;
    const slot = i + 1;
    const meta = resolveKeywordSetMeta(trimmed, keywordSets);
    const safeFile = SakuraIni.sanitizeConfigFileName(trimmed);
    lines.push(`szKeywordCase[${slot}]=${meta.caseSensitive ? 1 : 0}`);
    lines.push(`szKeywordFile[${slot}]=${safeFile}.kwd`);
    lines.push(`szKeyword[${slot}]=${trimmed}`);
  });
  return lines;
}

function parseDefaultEncoding(raw: string | undefined, fallback: CommonSettingsModel['file']['defaultEncoding']) {
  if (!raw) return fallback;
  // 本家 ECodeType 数値互換: 0=SJIS, 1=JIS, 2=EUC, 3=UTF-16LE, 4=UTF-8, 5=UTF-7(RFC 2152、自動判別非対象), 6=UTF-16BE
  switch (raw.trim()) {
    case '0': return 'Shift_JIS';
    case '1': return 'ISO-2022-JP';
    case '2': return 'EUC-JP';
    case '3': return 'UTF-16LE';
    case '4': return 'UTF-8';
    case '5': return 'UTF-7';
    case '6': return 'UTF-16BE';
    default: return raw;
  }
}

function parseDefaultEol(raw: string | undefined, fallback: CommonSettingsModel['file']['defaultLineEnding']) {
  if (!raw) return fallback;
  // 本家 EEolType 数値互換: 1=CRLF, 2=CR, 3=LF
  switch (raw.trim()) {
    case '1': return 'CRLF';
    case '2': return 'CR';
    case '3': return 'LF';
    default: return raw;
  }
}

export class SakuraIni {
  /**
   * 本家サクラエディタ Ver. 2.4.3.7173 の設定ファイル名変換ルール (例: "C/C++" -> "C／C++")
   * Windows ファイル名禁止文字を本家同様の全角文字へ変換する
   */
  public static sanitizeConfigFileName(name: string): string {
    return (name || 'settings')
      .replace(/\//g, '／')
      .replace(/\\/g, '￥')
      .replace(/:/g, '：')
      .replace(/\*/g, '＊')
      .replace(/\?/g, '？')
      .replace(/"/g, '”')
      .replace(/</g, '＜')
      .replace(/>/g, '＞')
      .replace(/\|/g, '｜');
  }

  /**
   * タイプ別設定に紐付いている強調キーワードセットの .kwd ファイル群を生成する
   * （本家サクラエディタ Ver. 2.4.3.7173 のタイプ別設定エクスポート仕様に準拠）
   */
  public static exportLinkedKeywordFiles(
    settings: TypeSettingItem,
    keywordSets: ReadonlyArray<{ name: string; caseSensitive: boolean; keywords: string[] }> = DEFAULT_COMMON_SETTINGS.keyword.sets
  ): Array<{ fileName: string; content: string; setName: string }> {
    const linkedNames = Array.from(
      new Set(
        [settings.keywordSet1 || '', ...(settings.keywordSets2to10 || [])]
          .map((n) => n.trim())
          .filter(Boolean)
      )
    );
    const out: Array<{ fileName: string; content: string; setName: string }> = [];
    for (const kwName of linkedNames) {
      const kwSet = keywordSets.find((s) => s.name.trim().toLowerCase() === kwName.toLowerCase());
      if (!kwSet) continue;
      out.push({
        setName: kwSet.name,
        fileName: `${SakuraIni.sanitizeConfigFileName(kwSet.name)}.kwd`,
        content: SakuraIni.exportKeywordsToKwd(kwSet.name, kwSet.keywords, kwSet.caseSensitive),
      });
    }
    return out;
  }

  /**
   * タイプ別設定にアウトラインルールファイル (OUTLINE_FILE=12) が設定されている場合、
   * 本家サクラエディタ互換 .rule ファイル (CRLF 終端) を生成する
   */
  public static exportOutlineRuleFile(
    settings: TypeSettingItem
  ): { fileName: string; content: string } | null {
    if (settings.defaultOutline !== SAKURA_OUTLINE_TYPES.FILE) return null;
    const rawContent = (settings.outlineRuleContent || '').replace(/^\uFEFF/, '');
    if (!rawContent.trim()) return null;
    const rawFile = (settings.outlineRuleFilename || '').trim();
    const baseName = rawFile ? rawFile.split(/[\\/]/).pop() || `${SakuraIni.sanitizeConfigFileName(settings.name)}.rule` : `${SakuraIni.sanitizeConfigFileName(settings.name)}.rule`;
    const normalizedCrlf = rawContent.replace(/\r\n|\r|\n/g, '\r\n');
    const content = normalizedCrlf.endsWith('\r\n') ? normalizedCrlf : `${normalizedCrlf}\r\n`;
    return { fileName: baseName, content };
  }

  /**
   * 指定文字コード（既定: UTF-8 BOM 付）で設定ファイル Blob を生成する
   * 本家 Windows 版サクラエディタ Ver. 2.4.3 は UTF-8 (BOM 付) / Shift_JIS 双方で文字化けなく読込可能
   */
  public static createConfigBlob(content: string, encoding: CharacterEncoding = 'UTF-8-BOM'): Blob {
    const encoded = CharEncoding.encode(content.replace(/^\uFEFF/, ''), encoding);
    return new Blob([encoded as BlobPart], { type: 'text/plain' });
  }

  /**
   * 外部設定ファイル (Shift_JIS / UTF-8 / UTF-8 BOM / UTF-16) を文字化けせずにデコード
   */
  public static async readConfigFileText(file: File): Promise<string> {
    await CharEncoding.ensureLoaded();
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    const decoded = CharEncoding.decode(bytes);
    return decoded.text.replace(/^\uFEFF/, '');
  }

  // =========================================================================
  // 1. 色設定ファイル (*.col) — 本家サクラエディタ Ver3 [SakuraColor] (BBGGRR)
  // =========================================================================

  public static exportColorsToCol(
    colorSettings: Record<string, ColorItemSetting>,
    _typeName?: string
  ): string {
    // 本家 CImpExpColors::Import は1行目が厳密に "; テキストエディタ色設定 Ver3" (WSTR_COLORDATA_HEAD3) であることを検証する
    const lines: string[] = [
      '; テキストエディタ色設定 Ver3',
      '',
      '[SakuraColor]',
      ...serializeColorLines(colorSettings),
      '',
    ];
    return lines.join('\r\n') + '\r\n';
  }

  public static parseColorsFromCol(text: string): Record<string, ColorItemSetting> | null {
    const trimmed = text.replace(/^\uFEFF/, '').trim();
    if (!trimmed) return null;

    const { sectionLines } = parseIniText(trimmed);
    const targetPairs =
      sectionLines['SakuraColor'] ||
      sectionLines['Type_Color'] ||
      sectionLines['TypeColor'] ||
      sectionLines['Types'] ||
      sectionLines['Colors'] ||
      Object.values(sectionLines).flat();

    const { colors: parsed } = parseColorEntriesFromPairs(targetPairs);
    return Object.keys(parsed).length > 0 ? parsed : null;
  }

  // =========================================================================
  // 2. 正規表現キーワードファイル (*.rkw) — 本家サクラエディタ Ver1 形式
  // =========================================================================

  public static exportRegexKeywordsToRkw(
    regexKeywords: RegexKeywordEntry[],
    _typeName?: string
  ): string {
    // 本家 CImpExpRegex::Export 準拠: 1行目 "// 正規表現キーワード Ver1" + RxKey[NNN]=<色識別子>,/<パターン>/k
    const lines: string[] = [
      '// 正規表現キーワード Ver1',
      '',
    ];
    regexKeywords.forEach((entry, idx) => {
      const num = String(idx).padStart(3, '0');
      const code = regexColorNameToSakuraCode(entry.colorName);
      lines.push(`RxKey[${num}]=${code},${formatSakuraRegexPattern(entry.pattern)}`);
    });
    return lines.join('\r\n') + '\r\n';
  }

  public static parseRegexKeywordsFromRkw(text: string): RegexKeywordEntry[] {
    const lines = text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/);
    const out: RegexKeywordEntry[] = [];

    for (let i = 0; i < lines.length && out.length < 200; i++) {
      const line = lines[i].trim();
      if (!line || line.startsWith('//') || line.startsWith(';') || line.startsWith('[')) continue;

      // 本家形式: RxKey[000]=正規表現キーワード1,/pattern/k または RxKey[000]=RK1,/pattern/k または RxKey[000]=29,/pattern/k
      const rxMatch = line.match(/^RxKey\[\d+\]\s*=\s*([^,]+),(.*)$/);
      if (rxMatch) {
        const colorName = sakuraCodeToRegexColorName(rxMatch[1]);
        const pattern = rxMatch[2].trim();
        if (pattern) {
          out.push({
            id: `regex-${Date.now()}-${out.length}`,
            pattern: pattern.slice(0, 500),
            colorName,
          });
        }
        continue;
      }

      // タブ区切り形式
      if (line.includes('\t')) {
        const parts = line.split('\t');
        const pattern = parts[0].trim();
        if (pattern) {
          out.push({
            id: `regex-${Date.now()}-${out.length}`,
            pattern: pattern.slice(0, 500),
            colorName: sakuraCodeToRegexColorName(parts[1] || '正規表現キーワード1'),
          });
        }
        continue;
      }

      // パターンのみ記述された行
      out.push({
        id: `regex-${Date.now()}-${out.length}`,
        pattern: line.slice(0, 500),
        colorName: '正規表現キーワード1',
      });
    }

    return out;
  }

  // =========================================================================
  // 3. 強調キーワードファイル (*.kwd) — 本家サクラエディタ Ver1 形式
  // =========================================================================

  public static exportKeywordsToKwd(
    setName: string,
    keywords: string[],
    caseSensitive: boolean = true
  ): string {
    // 本家サクラエディタ Ver. 2.4.3.7173 の CImpExpKeyWord::Export 実機出力準拠
    const lines: string[] = [
      `// ${setName} キーワード定義ファイル`,
      `// CASE=${caseSensitive ? 'True' : 'False'}`,
      '',
      ...keywords,
    ];
    return lines.join('\r\n') + '\r\n';
  }

  public static parseKwdFile(text: string): { keywords: string[]; caseSensitive?: boolean } {
    const lines = text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/);
    const result: string[] = [];
    const seen = new Set<string>();
    let caseSensitive: boolean | undefined = undefined;

    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      if (!trimmed) continue;
      if (trimmed.startsWith('//')) {
        const caseMatch = trimmed.match(/^\/\/\s*CASE\s*=\s*(True|False|1|0)\s*$/i);
        if (caseMatch) {
          const v = caseMatch[1].toLowerCase();
          caseSensitive = v === 'true' || v === '1';
        }
        continue;
      }
      // 本家サクラエディタ .kwd は '//' のみコメント行（'#' は #include 等があるため許可）
      if (trimmed.length <= 100 && !seen.has(trimmed)) {
        seen.add(trimmed);
        result.push(trimmed);
      }
    }
    return { keywords: result, caseSensitive };
  }

  public static parseKeywordsFromKwd(text: string): string[] {
    return SakuraIni.parseKwdFile(text).keywords;
  }

  /**
   * タイプ別設定 .ini の [TypeEx] セクションから関連キーワードセット名・ファイル名・大文字小文字設定を抽出する
   */
  public static parseTypeExKeywordMetadata(
    iniText: string
  ): Array<{ slot: number; name: string; fileName: string; caseSensitive?: boolean }> {
    const { sections } = parseIniText(iniText);
    const typeEx = sections['TypeEx'];
    if (!typeEx) return [];
    const results: Array<{ slot: number; name: string; fileName: string; caseSensitive?: boolean }> = [];
    for (let slot = 1; slot <= 10; slot++) {
      const name = (typeEx[`szKeyword[${slot}]`] || '').trim();
      const fileName = (typeEx[`szKeywordFile[${slot}]`] || '').trim();
      const rawCase = typeEx[`szKeywordCase[${slot}]`];
      if (!name && !fileName) continue;
      results.push({
        slot,
        name: name || fileName.replace(/\.kwd$/i, ''),
        fileName,
        caseSensitive: rawCase !== undefined ? parseBoolFlag(rawCase, true) : undefined,
      });
    }
    return results;
  }

  // =========================================================================
  // 3.5. キーワードヘルプファイル (*.khp) — 本家サクラエディタ Ver. 2.4.3 " /// " 形式
  // =========================================================================

  public static exportKeyHelpToKhp(
    entries: Array<{ keyword: string; description: string }>,
    title?: string
  ): string {
    const lines: string[] = [
      `; ${title ? `${title} ` : ''}キーワードヘルプ辞書ファイル`,
      '',
      ...entries
        .filter((e) => e.keyword.trim().length > 0)
        .map((e) => {
          const kw = e.keyword.trim();
          const desc = (e.description || '').replace(/\r\n|\r|\n/g, '\\n').trim();
          return `${kw} /// ${desc}`;
        }),
    ];
    return lines.join('\r\n') + '\r\n';
  }

  public static parseKeyHelpFromKhp(
    text: string
  ): Array<{ keyword: string; description: string }> {
    const lines = text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/);
    const out: Array<{ keyword: string; description: string }> = [];
    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      if (!trimmed || trimmed.startsWith(';')) continue;
      const sepIdx = rawLine.indexOf('///');
      if (sepIdx === -1) continue;
      const left = rawLine.slice(0, sepIdx).trim();
      const right = rawLine.slice(sepIdx + 3).trim().replace(/\\n/g, '\n');
      if (!left) continue;
      // 本家仕様: カンマ区切りで複数キーワードに同一説明を割り当て可能
      const keywords = left.split(',').map((k) => k.trim()).filter(Boolean);
      for (const kw of keywords) {
        out.push({ keyword: kw, description: right });
      }
    }
    return out;
  }

  // =========================================================================
  // 4. タイプ別設定ファイル (*.ini) — 本家サクラエディタ Ver. 2.4.3 [Types] 直下形式
  // =========================================================================

  public static exportTypeSettingToIni(
    settings: TypeSettingItem,
    options?: TypeIniExportOptions
  ): string {
    // 本家サクラエディタ 32bit Ver. 2.4.3.7173 の CImpExpType::Export 実機出力に厳密準拠:
    // 1行目: "; タイプ別設定 Ver1" + 空行 + [Types] + ([TypeEx]) + [Info] (szVersion / vStructureVersion=182)
    const keywordSets = options?.keywordSets || DEFAULT_COMMON_SETTINGS.keyword.sets;
    const resolvedTypeIndex =
      options?.typeIndex !== undefined && options.typeIndex >= 0
        ? options.typeIndex
        : Math.max(
            0,
            DEFAULT_TYPE_SETTINGS.findIndex((t) => t.id === settings.id || t.name === settings.name)
          );

    const typeExLines = serializeTypeExSection(settings, keywordSets);
    const lines: string[] = [
      '; タイプ別設定 Ver1',
      '',
      '[Types]',
      ...serializeTypeSectionBody(settings, resolvedTypeIndex, keywordSets),
    ];

    if (typeExLines.length > 0) {
      lines.push('', '[TypeEx]', ...typeExLines);
    }

    lines.push(
      '',
      '[Info]',
      'szVersion=2.4.3.7173',
      'vStructureVersion=182',
      ''
    );

    return lines.join('\r\n') + '\r\n';
  }

  public static parseTypeSettingFromIni(
    text: string,
    fallbackBase?: TypeSettingItem
  ): TypeSettingItem | null {
    const trimmed = text.replace(/^\uFEFF/, '').trim();
    if (!trimmed) return null;

    const { sections, flat, sectionLines, sectionOrder } = parseIniText(trimmed);

    // 本家 [Types] / [Types(0)] / [Type_Current] のいずれかを検出
    const primaryTypeSectionName =
      ('Types' in sections ? 'Types' : undefined) ||
      sectionOrder.find((s) => /^Types\(\d+\)$/.test(s)) ||
      ('Type_Current' in sections ? 'Type_Current' : undefined);

    const tSec = primaryTypeSectionName ? sections[primaryTypeSectionName] : flat;
    const tPairs = primaryTypeSectionName ? (sectionLines[primaryTypeSectionName] || []) : [];

    // 本家 [Types] 直下、または別セクション [Type_Color]/[TypeColor]/[SakuraColor]/[Type_RegexKeyword]/[RegexKeyword] をすべて受け入れる
    const colorPairs = [
      ...tPairs.filter((p) => /^C\[[A-Za-z0-9_]+\]$/.test(p.key)),
      ...(sectionLines['Type_Color'] || []),
      ...(sectionLines['TypeColor'] || []),
      ...(sectionLines['SakuraColor'] || []),
    ];

    const regexPairs = [
      ...tPairs.filter((p) => /^RxKey\[\d+\]$/.test(p.key)),
      ...(sectionLines['Type_RegexKeyword'] || []),
      ...(sectionLines['RegexKeyword'] || []),
    ];

    const hasTypeKeys =
      'szTypeName' in tSec ||
      'szTypeExts' in tSec ||
      'nMaxLineKetas' in tSec ||
      'nTabSpace' in tSec ||
      'nTabSize' in tSec ||
      'nInts' in tSec ||
      colorPairs.length > 0 ||
      regexPairs.length > 0;

    if (!hasTypeKeys) return null;

    const base = fallbackBase || DEFAULT_TYPE_SETTINGS[0];

    // 同一 INI 内の [KeyWord] またはデフォルト共通設定から nKeyWordSetIdx[n] の番号参照を解決
    const kwSec = sections['KeyWord'] || {};
    const resolveKwNameByIdx = (rawIdx: string | undefined): string | undefined => {
      if (rawIdx === undefined || rawIdx.trim() === '') return undefined;
      const idxNum = parseInt(rawIdx.trim(), 10);
      if (!Number.isFinite(idxNum)) return undefined;
      if (idxNum === -1) return '';
      if (idxNum < 0) return undefined;
      const pad2 = String(idxNum).padStart(2, '0');
      return (
        kwSec[`szKWName[${pad2}]`] ||
        kwSec[`szKWName[${idxNum}]`] ||
        kwSec[`szName[${pad2}]`] ||
        DEFAULT_COMMON_SETTINGS.keyword.sets[idxNum]?.name
      );
    };

    // 折り返し方法: 本家 nTextWrapMethod (0=なし, 1=指定桁, 2=右端) および旧 nWrapType (0=指定桁, 1=右端, 2=なし)
    let wrapMode: 'none' | 'column' | 'window' = base.wrapConfig.wrapMode;
    if (tSec['nTextWrapMethod'] !== undefined) {
      wrapMode =
        tSec['nTextWrapMethod'] === '1'
          ? 'column'
          : tSec['nTextWrapMethod'] === '2'
          ? 'window'
          : 'none';
    } else if (tSec['nWrapType'] !== undefined) {
      wrapMode =
        tSec['nWrapType'] === '1'
          ? 'window'
          : tSec['nWrapType'] === '2'
          ? 'none'
          : 'column';
    }

    // 本家 Ver. 2.4.3.7173 の nInts パック配列を分解
    // [0]=nIdx, [1]=nMaxLineKetas, [2]=nColmSpace, [3]=nTabSpace, [4]=nKeyWordSetIdx[0],
    // [5]=nKeyWordSetIdx[1], [6]=nStringType, [7]=bLineNumIsCRLF
    const nIntsRaw = tSec['nInts'] ? tSec['nInts'].split(',').map((v) => v.trim()) : [];
    const typeExSec = sections['TypeEx'] || {};

    const wrapColumn = parseBoundedInt(
      tSec['nMaxLineKetas'] ?? nIntsRaw[1] ?? flat['nMaxLineKetas'],
      base.wrapConfig.wrapColumn,
      10,
      10240
    );
    const tabSize = parseBoundedInt(
      tSec['nTabSpace'] ?? tSec['nTabSize'] ?? nIntsRaw[3] ?? flat['nTabSize'],
      base.wrapConfig.tabSize,
      1,
      64
    );
    const lineSpacing = parseBoundedInt(tSec['nLineSpace'] ?? flat['nLineSpace'], base.lineSpacing, 0, 40);
    const charSpacing = parseBoundedInt(tSec['nColmSpace'] ?? nIntsRaw[2], base.charSpacing, 0, 20);
    const rawPointSize = parseBoundedInt(tSec['nPointSize'], 0, 0, 720);
    const fontSize = rawPointSize > 0
      ? Math.max(6, Math.min(72, Math.round(rawPointSize / 10)))
      : parseBoundedInt(tSec['nFontSize'] ?? flat['nFontSize'], base.fontSize, 6, 72);
    const parsedFaceName = normalizeSingleFontFaceName(tSec['lfFaceName'] || tSec['szFontName'] || flat['szFontName']);
    const fontFamily = parsedFaceName || base.fontFamily;

    const lineNumberType: 'logical' | 'visual' =
      tSec['bLineNumIsCRLF'] !== undefined
        ? tSec['bLineNumIsCRLF'] === '0'
          ? 'visual'
          : 'logical'
        : nIntsRaw[7] !== undefined
        ? nIntsRaw[7] === '0'
          ? 'visual'
          : 'logical'
        : flat['nLineNumType'] === '1'
        ? 'visual'
        : base.lineNumberType;

    const { colors: parsedColors, extraColorLines: parsedExtraColorLines } = parseColorEntriesFromPairs(colorPairs);
    const mergedExtraColorLines: Record<string, string> = {
      ...(base.extraColorLines || {}),
      ...parsedExtraColorLines,
    };

    const mergedColors: Record<string, ColorItemSetting> = {
      ...INITIAL_COLOR_SETTINGS,
      ...(base.colorSettings || {}),
      ...parsedColors,
    };

    const showSymbols = {
      fullSpace:
        parsedColors.fullSpace !== undefined
          ? parsedColors.fullSpace.show !== false
          : parseBoolFlag(tSec['bShowFullSpace'] ?? flat['bShowFullSpace'], base.showSymbols.fullSpace),
      halfSpace:
        parsedColors.halfSpace !== undefined
          ? parsedColors.halfSpace.show !== false
          : parseBoolFlag(tSec['bShowHalfSpace'] ?? flat['bShowHalfSpace'], base.showSymbols.halfSpace),
      tab:
        parsedColors.tab !== undefined
          ? parsedColors.tab.show !== false
          : parseBoolFlag(tSec['bShowTab'] ?? flat['bShowTab'], base.showSymbols.tab),
      lineEnd:
        parsedColors.lineEnd !== undefined
          ? parsedColors.lineEnd.show !== false
          : parseBoolFlag(tSec['bShowEOL'] ?? flat['bShowEOL'], base.showSymbols.lineEnd),
      eof:
        parsedColors.eof !== undefined
          ? parsedColors.eof.show !== false
          : parseBoolFlag(tSec['bShowEOF'] ?? flat['bShowEOF'], base.showSymbols.eof),
    };

    // 正規表現キーワード ([Types] 直下および [RegexKeyword] 双方対応)
    const regexKeywords: RegexKeywordEntry[] = [];
    for (const pair of regexPairs) {
      const commaIdx = pair.value.indexOf(',');
      if (commaIdx === -1) continue;
      const colorCode = pair.value.slice(0, commaIdx).trim();
      const pattern = pair.value.slice(commaIdx + 1).trim();
      if (pattern) {
        regexKeywords.push({
          id: `regex-${Date.now()}-${regexKeywords.length}`,
          pattern: pattern.slice(0, 500),
          colorName: sakuraCodeToRegexColorName(colorCode),
        });
      }
    }

    // コメントスタイル (本家 szBlockCommentFrom / szBlockCommentFrom2 / szLineComment / szLineComment2 / szLineComment3 および [0]/[1]/[2] 双方対応)
    const b1From = tSec['szBlockCommentFrom[0]'] ?? tSec['szBlockCommentFrom'] ?? tSec['szCommentFrom1'];
    const b1To = tSec['szBlockCommentTo[0]'] ?? tSec['szBlockCommentTo'] ?? tSec['szCommentTo1'];
    const b2From = tSec['szBlockCommentFrom[1]'] ?? tSec['szBlockCommentFrom2'] ?? tSec['szCommentFrom2'];
    const b2To = tSec['szBlockCommentTo[1]'] ?? tSec['szBlockCommentTo2'] ?? tSec['szCommentTo2'];
    const l1 = tSec['szLineComment[0]'] ?? tSec['szLineComment'] ?? tSec['szLineComment1'];
    const l2 = tSec['szLineComment[1]'] ?? tSec['szLineComment2'];
    const l3 = tSec['szLineComment[2]'] ?? tSec['szLineComment3'];
    const lineCommentColumn1 = parseBoundedInt(
      tSec['nLineCommentColumn[0]'] ?? tSec['nLineCommentColumn'],
      base.lineCommentColumn1 ?? -1,
      -1,
      10240
    );
    const lineCommentColumn2 = parseBoundedInt(
      tSec['nLineCommentColumn[1]'] ?? tSec['nLineCommentColumn2'],
      base.lineCommentColumn2 ?? -1,
      -1,
      10240
    );
    const lineCommentColumn3 = parseBoundedInt(
      tSec['nLineCommentColumn[2]'] ?? tSec['nLineCommentColumn3'],
      base.lineCommentColumn3 ?? -1,
      -1,
      10240
    );

    const commentStyle: TypeSettingItem['commentStyle'] = {};
    if (b1From && b1To) commentStyle.block1 = { start: b1From.slice(0, 32), end: b1To.slice(0, 32) };
    if (b2From && b2To) commentStyle.block2 = { start: b2From.slice(0, 32), end: b2To.slice(0, 32) };
    if (l1) commentStyle.line1 = l1.slice(0, 32);
    if (l2) commentStyle.line2 = l2.slice(0, 32);
    if (l3) commentStyle.line3 = l3.slice(0, 32);

    const hasExplicitCommentKeys =
      'szBlockCommentFrom[0]' in tSec ||
      'szBlockCommentFrom' in tSec ||
      'szCommentFrom1' in tSec ||
      'szBlockCommentFrom[1]' in tSec ||
      'szBlockCommentFrom2' in tSec ||
      'szCommentFrom2' in tSec ||
      'szLineComment[0]' in tSec ||
      'szLineComment' in tSec ||
      'szLineComment1' in tSec ||
      'szLineComment[1]' in tSec ||
      'szLineComment2' in tSec ||
      'szLineComment[2]' in tSec ||
      'szLineComment3' in tSec;

    const kw1Resolved =
      typeExSec['szKeyword[1]'] !== undefined
        ? typeExSec['szKeyword[1]']
        : tSec['szKeyWordSet'] !== undefined
        ? tSec['szKeyWordSet']
        : resolveKwNameByIdx(tSec['nKeyWordSetIdx[0]'] ?? nIntsRaw[4]) ?? (base.keywordSet1 ?? '');

    const keywordSets2to10 = Array.from({ length: 9 }, (_, i) => {
      const slot = i + 2;
      const fromTypeEx = typeExSec[`szKeyword[${slot}]`];
      if (fromTypeEx !== undefined) return fromTypeEx.slice(0, 100);
      const explicit = tSec[`szKeyWordSet${slot}`];
      if (explicit !== undefined) return explicit.slice(0, 100);
      const byIdx = resolveKwNameByIdx(
        tSec[`nKeyWordSetIdx[${i + 1}]`] ?? (i === 0 ? nIntsRaw[5] : tSec[`nKeywordSelect${slot}`])
      );
      if (byIdx !== undefined) return byIdx.slice(0, 100);
      return (base.keywordSets2to10?.[i] ?? '').slice(0, 100);
    });

    const theme = { ...classicSakuraTheme, ...(base.theme || {}) };
    if (mergedColors.text?.fg) theme.textColor = mergedColors.text.fg;
    if (mergedColors.text?.bg) theme.background = mergedColors.text.bg;
    if (mergedColors.keyword?.fg) theme.keywordColor = mergedColors.keyword.fg;
    if (mergedColors.comment?.fg) theme.commentColor = mergedColors.comment.fg;
    if (mergedColors.string?.fg) theme.stringColor = mergedColors.string.fg;
    if (mergedColors.number?.fg) theme.numberColor = mergedColors.number.fg;
    if (mergedColors.url?.fg) theme.urlColor = mergedColors.url.fg;

    const name = (tSec['szTypeName'] || base.name || 'インポート設定').slice(0, 100);
    const syntaxName = (tSec['szSyntaxName'] || tSec['szTypeName'] || base.syntaxName || 'Text').slice(0, 100);
    const hasRegexInfo = 'bUseRegexKeyword' in tSec || regexPairs.length > 0 || 'RegexKeyword' in sections;

    // nInts[6] (nStringType: 0=C/C++言語風 \, 1=PL/SQL言語風 "", 2=なし) の復元
    const parsedStringEscape =
      tSec['szStringEscape'] !== undefined
        ? tSec['szStringEscape']
        : nIntsRaw[6] === '2'
        ? 'なし'
        : nIntsRaw[6] === '1'
        ? 'PL/SQL言語風 ""'
        : nIntsRaw[6] === '0'
        ? 'C/C++言語風 \\'
        : base.stringEscape ?? 'C/C++言語風 \\';

    const useTypeFont = parseBoolFlag(tSec['bUseTypeFont'], base.useTypeFont ?? false);
    const typeFontFaceName = (tSec['lfFaceName'] ?? base.typeFontFaceName ?? '').slice(0, 100);
    const rawTabView = tSec['szTabViewString'];
    const tabViewString =
      rawTabView !== undefined
        ? (rawTabView === '^' ? '^       ' : rawTabView.slice(0, 32))
        : (base.tabViewString ?? '^       ');

    const parsedDefaultOutline = parseBoundedInt(tSec['nDefaultOutline'], base.defaultOutline ?? 0, 0, 50);
    const parsedOutlineRuleFilename = (tSec['szOutlineRuleFilename'] ?? base.outlineRuleFilename ?? '').slice(0, 500);
    const parsedOutlineRule =
      tSec['nDefaultOutline'] !== undefined
        ? outlineIdToKey(parsedDefaultOutline)
        : (tSec['szOutlineRule'] || base.outlineRule || 'text').slice(0, 100);

    return {
      ...base,
      id: base.id,
      name,
      extensions: (tSec['szTypeExts'] ?? base.extensions).slice(0, 500),
      wrapConfig: { wrapMode, wrapColumn, tabSize },
      insertSpacesForTab: parseBoolFlag(tSec['bInsSpace'], base.insertSpacesForTab ?? false),
      lineSpacing,
      charSpacing,
      autoIndent: parseBoolFlag(tSec['bAutoIndent'], base.autoIndent),
      lineNumberType,
      showRuler: parseBoolFlag(tSec['bUseRuler'] ?? tSec['bDispRuler'] ?? flat['bShowRuler'], base.showRuler),
      showLineNumbers: parseBoolFlag(tSec['bUseLineNum'] ?? tSec['bDispLINE'] ?? flat['bShowLineNum'], base.showLineNumbers),
      fontSize,
      fontFamily,
      syntaxName,
      outlineRule: parsedOutlineRule,
      showSymbols,
      colorSettings: mergedColors,
      theme,
      keywordSet1: kw1Resolved.slice(0, 100),
      keywordSets2to10,
      commentStyle: hasExplicitCommentKeys ? commentStyle : (base.commentStyle || {}),
      lineCommentColumn1,
      lineCommentColumn2,
      lineCommentColumn3,
      stringEscape: parsedStringEscape.slice(0, 100),
      stringLineOnly: parseBoolFlag(tSec['bStringLineOnly'], base.stringLineOnly ?? false),
      stringEndLine: parseBoolFlag(tSec['bStringEndLine'], base.stringEndLine ?? false),
      smartIndent: parseBoundedInt(tSec['nSmartIndent'], base.smartIndent ?? 0, 0, 10),
      autoIndentZenSpace: parseBoolFlag(tSec['bAutoIndent_ZENSPACE'], base.autoIndentZenSpace ?? true),
      rtrimPrevLine: parseBoolFlag(tSec['bRTrimPrevLine'], base.rtrimPrevLine ?? false),
      defaultOutline: parsedDefaultOutline,
      outlineRuleFilename: parsedOutlineRuleFilename,
      outlineRuleContent: base.outlineRuleContent ?? '',
      wordWrap: parseBoolFlag(tSec['bWordWrap'] ?? nIntsRaw[9], base.wordWrap ?? false),
      kinsokuHeadFlag: parseBoolFlag(tSec['bKinsokuHead'], base.kinsokuHeadFlag ?? false),
      kinsokuTailFlag: parseBoolFlag(tSec['bKinsokuTail'], base.kinsokuTailFlag ?? false),
      kinsokuRetFlag: parseBoolFlag(tSec['bKinsokuRet'], base.kinsokuRetFlag ?? false),
      kinsokuHideFlag: parseBoolFlag(tSec['bKinsokuHide'], base.kinsokuHideFlag ?? false),
      kinsokuKutoFlag: parseBoolFlag(tSec['bKinsokuKuto'], base.kinsokuKutoFlag ?? false),
      kinsokuHead: (tSec['szKinsokuHead'] ?? base.kinsokuHead ?? '').slice(0, 500),
      kinsokuTail: (tSec['szKinsokuTail'] ?? base.kinsokuTail ?? '').slice(0, 500),
      kinsokuKuto: (tSec['szKinsokuKuto'] ?? base.kinsokuKuto ?? '、。，．､｡,.').slice(0, 200),
      defaultCodetype: parseBoundedInt(tSec['eDefaultCodetype'], base.defaultCodetype ?? 4, 0, 10),
      defaultEoltype: parseBoundedInt(tSec['eDefaultEoltype'], base.defaultEoltype ?? 1, 1, 5),
      defaultBom: parseBoolFlag(tSec['bDefaultBom'], base.defaultBom ?? false),
      priorCesu8: parseBoolFlag(tSec['bPriorCesu8'], base.priorCesu8 ?? false),
      useDocumentIcon: parseBoolFlag(tSec['bUseDocumentIcon'], base.useDocumentIcon ?? false),
      useHokanByFile: parseBoolFlag(tSec['bUseHokanByFile'], base.useHokanByFile ?? true),
      useHokanByKeyword: parseBoolFlag(tSec['bUseHokanByKeyword'], base.useHokanByKeyword ?? false),
      hokanLoHiCase: parseBoolFlag(tSec['bHokanLoHiCase'], base.hokanLoHiCase ?? false),
      hokanFile: (tSec['szHokanFile'] ?? base.hokanFile ?? '').slice(0, 500),
      useKeyWordHelp: parseBoolFlag(tSec['bUseKeyWordHelp'], base.useKeyWordHelp ?? false),
      keyHelpShowKeyword: parseBoolFlag(tSec['bUseKeyHelpKeyDisp'], base.keyHelpShowKeyword ?? false),
      keyHelpPrefixMatch: parseBoolFlag(tSec['bUseKeyHelpPrefix'], base.keyHelpPrefixMatch ?? false),
      keyHelpHitNext: parseBoolFlag(tSec['bUseKeyHelpAllSearch'], base.keyHelpHitNext ?? false),
      ...(Object.keys(mergedExtraColorLines).length > 0
        ? { extraColorLines: mergedExtraColorLines }
        : {}),
      lineNumWidth: parseBoundedInt(tSec['nLineNumWidth'], base.lineNumWidth ?? 2, 1, 10),
      lineTermType: parseBoundedInt(tSec['nLineTermType'] ?? nIntsRaw[8], base.lineTermType ?? 1, 0, 2),
      lineTermChar: ((tSec['cLineTermChar'] ?? base.lineTermChar ?? ':').slice(0, 1) || ':'),
      tabViewString,
      useTypeFont,
      typeFontFaceName,
      useRegexKeywords: parseBoolFlag(tSec['bUseRegexKeyword'], regexKeywords.length > 0 ? true : (base.useRegexKeywords ?? false)),
      regexKeywords: hasRegexInfo ? regexKeywords : (base.regexKeywords ? [...base.regexKeywords] : []),
    };
  }

  // =========================================================================
  // 5. 共通設定ファイル (sakura.ini) — 本家サクラエディタ Ver. 2.4.3 INI 形式
  // =========================================================================

  public static exportCommonSettingsToIni(
    settings: CommonSettingsModel,
    typeSettingsList?: TypeSettingItem[]
  ): string {
    const b = (v: boolean | undefined) => (v ? 1 : 0);
    const keyBindLines = SakuraIni.serializeKeyBindLines(settings.keyBindings, {
      multiKeyBindings: settings.multiKeyBindings,
      unboundKeys: settings.unboundKeys,
    });
    const mainMenuLines = SakuraIni.serializeMainMenuLines(settings.mainMenu.tree);
    const custMenuLines = SakuraIni.serializeCustMenuSectionLines(settings.custMenu.menus);

    const lines: string[] = [
      '; サクラエディタ 設定ファイル Ver. 2.4.3.7173',
      '',
      '[Common]',
      `bFreeCursor=${b(settings.general.freeCursor)}`,
      `bStopWordEnd=${b(settings.general.stopWordEnd)}`,
      `bStopParagraphEnd=${b(settings.general.stopParagraphEnd)}`,
      `bNoCursorMoveOnActivate=${b(settings.general.noCursorMoveOnActivate)}`,
      `szCursorShape=${settings.general.cursorShape}`,
      `nScrollLines=${settings.general.scrollLines}`,
      `bSmoothScroll=${b(settings.general.smoothScroll)}`,
      `bOverstrike=${b(settings.general.overstrike)}`,
      `bWordWrapByPunctuation=${b(settings.general.wordWrapByPunctuation)}`,
      `bShowModifiedGutter=${b(settings.general.showModifiedGutter)}`,
      `nFileHistoryMax=${settings.general.fileHistoryMax}`,
      `nFolderHistoryMax=${settings.general.folderHistoryMax}`,
      '',
      '[Window]',
      `bDispTOOLBAR=${b(settings.toolbar.showToolbar)}`,
      `bDispFUNCKEYWND=${b(settings.functionKey?.showFunctionKey)}`,
      `szFuncKeyPosition=${settings.functionKey?.position || 'bottom'}`,
      `bDispSTATUSBAR=${b(settings.statusbar.showStatusbar)}`,
      `bDispHSCROLLBAR=${b(settings.window.showHScrollbar)}`,
      `bDarkMode=${b(settings.window.darkMode)}`,
      `bMenuIcon=${b(settings.window.menuIcon)}`,
      `nRulerHeight=${settings.window.rulerHeight}`,
      `nRulerTextGap=${settings.window.rulerTextGap}`,
      `nLineNumTextGap=${settings.window.lineNumTextGap}`,
      `bSyncSplitVScroll=${b(settings.window.syncSplitVScroll)}`,
      `bSyncSplitHScroll=${b(settings.window.syncSplitHScroll)}`,
      `szActiveTitleFormat=${settings.window.activeTitleFormat}`,
      `szInactiveTitleFormat=${settings.window.inactiveTitleFormat}`,
      '',
      '[ToolBar]',
      `bDispToolBar=${b(settings.toolbar.showToolbar)}`,
      `bFlatButtons=${b(settings.toolbar.flatButtons)}`,
      `bShowTooltips=${b(settings.toolbar.showTooltips)}`,
      '',
      '[TabBar]',
      `bDispTabWnd=${b(settings.tabbar.showTabbar)}`,
      `bDispTabWndMultiWin=${b(settings.tabbar.groupMultiWin)}`,
      `bTabEqualWidth=${b(settings.tabbar.equalWidth)}`,
      `bTabSort=${b(settings.tabbar.sortTabs)}`,
      `bTabMultiLine=${b(settings.tabbar.multiLine)}`,
      `szTabPosition=${settings.tabbar.position}`,
      `szTabCloseButtonMode=${settings.tabbar.closeButtonMode}`,
      `bTabMouseWheelSwitch=${b(settings.tabbar.mouseWheelSwitch)}`,
      `bTabShowCloseButton=${b(settings.tabbar.showCloseButton)}`,
      `bTabShowModifiedMarker=${b(settings.tabbar.showModifiedMarker)}`,
      `szTabFontName=${settings.tabbar.fontName}`,
      '',
      '[File]',
      `szDefaultEncoding=${settings.file.defaultEncoding}`,
      `szDefaultLineEnding=${settings.file.defaultLineEnding}`,
      `bDefaultBom=${b(settings.file.defaultBom)}`,
      `bAutoSave=${b(settings.file.autoSave)}`,
      `nAutoSaveInterval=${settings.file.autoSaveIntervalMinutes}`,
      `bPersistSession=${b(settings.file.persistSession !== false)}`,
      `bMonitorFileUpdate=${b(settings.file.monitorFileUpdate)}`,
      `bAutoReloadModified=${b(settings.file.autoReloadModified)}`,
      '',
      '[Backup]',
      `bBackUp=${b(settings.backup.createBackup)}`,
      `szBackUpType=${settings.backup.backupType}`,
      `szBackUpExt=${settings.backup.backupExtension}`,
      `szBackUpFolder=${settings.backup.backupFolder}`,
      `bUseSpecificFolder=${b(settings.backup.useSpecificFolder)}`,
      `nBackUpCount=${settings.backup.maxGenerations}`,
      '',
      '[Format]',
      `szDateTimeFormat=${settings.format.dateTimeFormat}`,
      `szDateFormat=${settings.format.dateFormat}`,
      `szTimeFormat=${settings.format.timeFormat}`,
      `szInyouKigou=${settings.format.quoteString}`,
      `bQuoteAddSpace=${b(settings.format.quoteAddSpace)}`,
      `szHeaderFormat=${settings.format.headerFormat}`,
      `szFooterFormat=${settings.format.footerFormat}`,
      '',
      '[Grep]',
      `bGrepWholeWord=${b(settings.grep.matchWord)}`,
      `bGrepLoHiCase=${b(settings.grep.matchCase)}`,
      `bGrepRegularExp=${b(settings.grep.useRegex)}`,
      `bMarkMatches=${b(settings.grep.markMatches)}`,
      `bAutoCloseDialog=${b(settings.grep.autoCloseDialog)}`,
      `bGrepSubFolder=${b(settings.grep.grepIncludeSubfolders)}`,
      `bGrepRealtime=${b(settings.grep.grepRealtime)}`,
      `szGrepDefaultFolder=${settings.grep.grepDefaultFolder}`,
      '',
      '[Statusbar]',
      `bDispStatusbar=${b(settings.statusbar.showStatusbar)}`,
      `bShowCursorPos=${b(settings.statusbar.showCursorPos)}`,
      `bShowCharCount=${b(settings.statusbar.showCharCount)}`,
      `bShowEncoding=${b(settings.statusbar.showEncoding)}`,
      `bShowLineEnding=${b(settings.statusbar.showLineEnding)}`,
      `bShowCharCode=${b(settings.statusbar.showCharCode)}`,
      `bShowInsOvr=${b(settings.statusbar.showInsOvr)}`,
      `bShowZoom=${b(settings.statusbar.showZoom)}`,
      `bShowMacroRec=${b(settings.statusbar.showMacroRec)}`,
      '',
      '[Edit]',
      `bEnableBoxSelect=${b(settings.edit.enableBoxSelect)}`,
      `bEnableDragAndDrop=${b(settings.edit.enableDragAndDrop)}`,
      `bDropCopyWithoutCtrl=${b(settings.edit.dropCopyWithoutCtrl)}`,
      `bShowModifiedGutter=${b(settings.edit.showModifiedGutter)}`,
      `nMaxUndoCount=${settings.edit.maxUndoCount}`,
      `bWarnExternalModified=${b(settings.edit.warnExternalModified)}`,
      `bCopyLineWhenNoSelection=${b(settings.edit.copyLineWhenNoSelection ?? true)}`,
      `bConvertEolOnPaste=${b(settings.edit.convertEolOnPaste ?? false)}`,
      `bEnableExtEol=${b(settings.edit.enableExtEol ?? false)}`,
      `bAddCRLFWhenCopy=${b(settings.edit.addCrlfOnWrapCopy ?? false)}`,
      `bCopyAndDisablSelection=${b(settings.edit.unselectAfterCopy ?? false)}`,
      `bEnableLineModePaste=${b(settings.edit.enableLineModePaste ?? true)}`,
      `bSelectClickedURL=${b(settings.edit.clickableUrl ?? true)}`,
      `bOverWriteBoxDelete=${b(settings.edit.overWriteBoxDelete ?? false)}`,
      '',
      '[KeyBind]',
      ...keyBindLines,
      '',
      '[MainMenu]',
      ...mainMenuLines,
      '',
      '[CustMenu]',
      ...custMenuLines,
      '',
      '[KeyWord]',
      `nKeyWordSetCount=${settings.keyword.sets.length}`,
      ...settings.keyword.sets.flatMap((s, idx) => {
        const num = String(idx).padStart(2, '0');
        return [
          `szKWName[${num}]=${s.name}`,
          `bKWCase[${num}]=${b(s.caseSensitive)}`,
          `szKWWords[${num}]=${s.keywords.join(',')}`,
        ];
      }),
    ];

    if (typeSettingsList && typeSettingsList.length > 0) {
      typeSettingsList.forEach((t, idx) => {
        lines.push('', `[Types(${idx})]`, ...serializeTypeSectionBody(t, idx, settings.keyword.sets));
      });
    }

    lines.push(
      '',
      '[Info]',
      'szVersion=2.4.3.7173',
      'vStructureVersion=182',
      ''
    );

    return lines.join('\r\n') + '\r\n';
  }

  public static parseCommonSettingsFromIni(
    iniText: string
  ):
    | { ok: true; settings: CommonSettingsModel; typeSettings?: TypeSettingItem[]; strippedMacroCount: number }
    | { ok: false; error: string } {
    const { sections, sectionOrder, sectionLines } = parseIniText(iniText);

    const knownSections = [
      'Common',
      'Window',
      'ToolBar',
      'TabBar',
      'File',
      'Backup',
      'Format',
      'Grep',
      'Statusbar',
      'Edit',
      'KeyBind',
      'KeyWord',
    ];
    const hasAnySection = knownSections.some((sec) => sec in sections);
    if (!hasAnySection) {
      return { ok: false, error: '認識可能なサクラエディタ共通設定 INI セクションが含まれていません。' };
    }

    const c = sections['Common'] || {};
    const w = sections['Window'] || {};
    const tb = sections['ToolBar'] || {};
    const tab = sections['TabBar'] || {};
    const f = sections['File'] || {};
    const bk = sections['Backup'] || {};
    const fmt = sections['Format'] || {};
    const gr = sections['Grep'] || {};
    const sb = sections['Statusbar'] || {};
    const ed = sections['Edit'] || {};
    const kb = sections['KeyBind'] || {};
    const kw = sections['KeyWord'] || {};
    const mac = sections['Macro'] || {};

    const def = DEFAULT_COMMON_SETTINGS;

    // KeyWord セットの復元
    let keywordSets = def.keyword.sets;
    const kwCount = parseBoundedInt(kw['nKeyWordSetCount'], 0, 0, 100);
    if (kwCount > 0) {
      const parsedSets = [];
      for (let i = 0; i < kwCount; i++) {
        const num = String(i).padStart(2, '0');
        const name = kw[`szKWName[${num}]`] || kw[`szKWName[${i}]`];
        if (!name) continue;
        const caseSensitive = parseBoolFlag(kw[`bKWCase[${num}]`] ?? kw[`bKWCase[${i}]`], false);
        const wordsRaw = kw[`szKWWords[${num}]`] ?? kw[`szKWWords[${i}]`] ?? '';
        const keywords = wordsRaw
          .split(',')
          .map((s) => s.trim())
          .filter((s) => s.length > 0 && s.length <= 200);
        parsedSets.push({ id: i + 1, name, caseSensitive, keywords });
      }
      if (parsedSets.length > 0) keywordSets = parsedSets;
    }

    const strippedMacroCount = Object.keys(mac).filter((k) => /^Name\[|^File\[/i.test(k)).length;

    const parsedKeyBindDetail =
      Object.keys(kb).length > 0
        ? SakuraIni.parseKeyBindingsDetailed(
            `[KeyBind]\r\n${(sectionLines['KeyBind'] || []).map((p) => `${p.key}=${p.value}`).join('\r\n')}\r\n`
          )
        : null;
    const parsedKeyBindings = parsedKeyBindDetail ? parsedKeyBindDetail.keyBindings : def.keyBindings;
    const parsedMainMenu =
      sectionLines['MainMenu'] && sectionLines['MainMenu'].length > 0
        ? SakuraIni.parseMainMenuFromMnu(
            `[MainMenu]\r\n${sectionLines['MainMenu'].map((p) => `${p.key}=${p.value}`).join('\r\n')}\r\n`
          ) || def.mainMenu.tree
        : def.mainMenu.tree;
    const parsedCustMenus =
      sectionLines['CustMenu'] && sectionLines['CustMenu'].length > 0
        ? SakuraIni.parseAllCustMenusFromMnu(
            `[CustMenu]\r\n${sectionLines['CustMenu'].map((p) => `${p.key}=${p.value}`).join('\r\n')}\r\n`
          ) || def.custMenu.menus
        : def.custMenu.menus;

    const rawCandidate: Record<string, unknown> = {
      general: {
        freeCursor: parseBoolFlag(c['bFreeCursor'], def.general.freeCursor),
        stopWordEnd: parseBoolFlag(c['bStopWordEnd'], def.general.stopWordEnd),
        stopParagraphEnd: parseBoolFlag(c['bStopParagraphEnd'], def.general.stopParagraphEnd),
        noCursorMoveOnActivate: parseBoolFlag(c['bNoCursorMoveOnActivate'], def.general.noCursorMoveOnActivate),
        cursorShape: c['szCursorShape'] || def.general.cursorShape,
        scrollLines: parseBoundedInt(c['nScrollLines'], def.general.scrollLines, 1, 50),
        smoothScroll: parseBoolFlag(c['bSmoothScroll'], def.general.smoothScroll),
        overstrike: parseBoolFlag(c['bOverstrike'], def.general.overstrike),
        wordWrapByPunctuation: parseBoolFlag(c['bWordWrapByPunctuation'], def.general.wordWrapByPunctuation),
        showModifiedGutter: parseBoolFlag(c['bShowModifiedGutter'], def.general.showModifiedGutter),
        fileHistoryMax: parseBoundedInt(c['nFileHistoryMax'], def.general.fileHistoryMax, 0, 100),
        folderHistoryMax: parseBoundedInt(c['nFolderHistoryMax'], def.general.folderHistoryMax, 0, 100),
      },
      window: {
        showToolbar: parseBoolFlag(w['bDispTOOLBAR'] ?? tb['bDispToolBar'], def.window.showToolbar),
        showFunctionKey: parseBoolFlag(w['bDispFUNCKEYWND'], def.window.showFunctionKey),
        showStatusbar: parseBoolFlag(w['bDispSTATUSBAR'] ?? sb['bDispStatusbar'], def.window.showStatusbar),
        showHScrollbar: parseBoolFlag(w['bDispHSCROLLBAR'], def.window.showHScrollbar),
        darkMode: parseBoolFlag(w['bDarkMode'], def.window.darkMode),
        menuIcon: parseBoolFlag(w['bMenuIcon'], def.window.menuIcon),
        rulerHeight: parseBoundedInt(w['nRulerHeight'], def.window.rulerHeight, 8, 60),
        rulerTextGap: parseBoundedInt(w['nRulerTextGap'], def.window.rulerTextGap, 0, 40),
        lineNumTextGap: parseBoundedInt(w['nLineNumTextGap'], def.window.lineNumTextGap, 0, 40),
        syncSplitVScroll: parseBoolFlag(w['bSyncSplitVScroll'], def.window.syncSplitVScroll),
        syncSplitHScroll: parseBoolFlag(w['bSyncSplitHScroll'], def.window.syncSplitHScroll),
        activeTitleFormat: w['szActiveTitleFormat'] ?? def.window.activeTitleFormat,
        inactiveTitleFormat: w['szInactiveTitleFormat'] ?? def.window.inactiveTitleFormat,
      },
      toolbar: {
        showToolbar: parseBoolFlag(tb['bDispToolBar'] ?? w['bDispTOOLBAR'], def.toolbar.showToolbar),
        flatButtons: parseBoolFlag(tb['bFlatButtons'], def.toolbar.flatButtons),
        showTooltips: parseBoolFlag(tb['bShowTooltips'], def.toolbar.showTooltips),
      },
      tabbar: {
        showTabbar: parseBoolFlag(tab['bDispTabWnd'], def.tabbar.showTabbar),
        groupMultiWin: parseBoolFlag(tab['bDispTabWndMultiWin'], def.tabbar.groupMultiWin),
        equalWidth: parseBoolFlag(tab['bTabEqualWidth'], def.tabbar.equalWidth),
        sortTabs: parseBoolFlag(tab['bTabSort'], def.tabbar.sortTabs),
        multiLine: parseBoolFlag(tab['bTabMultiLine'], def.tabbar.multiLine),
        position: tab['szTabPosition'] || def.tabbar.position,
        closeButtonMode: tab['szTabCloseButtonMode'] || def.tabbar.closeButtonMode,
        mouseWheelSwitch: parseBoolFlag(tab['bTabMouseWheelSwitch'], def.tabbar.mouseWheelSwitch),
        showCloseButton: parseBoolFlag(tab['bTabShowCloseButton'], def.tabbar.showCloseButton),
        showModifiedMarker: parseBoolFlag(tab['bTabShowModifiedMarker'], def.tabbar.showModifiedMarker),
        fontName: tab['szTabFontName'] ?? def.tabbar.fontName,
      },
      file: {
        defaultEncoding: parseDefaultEncoding(f['szDefaultEncoding'] ?? f['nDefaultCharCode'], def.file.defaultEncoding),
        defaultLineEnding: parseDefaultEol(f['szDefaultLineEnding'] ?? f['nDefaultEol'], def.file.defaultLineEnding),
        defaultBom: parseBoolFlag(f['bDefaultBom'], def.file.defaultBom),
        autoSave: parseBoolFlag(f['bAutoSave'], def.file.autoSave),
        autoSaveIntervalMinutes: parseBoundedInt(f['nAutoSaveInterval'], def.file.autoSaveIntervalMinutes, 1, 1440),
        persistSession: parseBoolFlag(f['bPersistSession'], def.file.persistSession ?? true),
        monitorFileUpdate: parseBoolFlag(f['bMonitorFileUpdate'], def.file.monitorFileUpdate),
        autoReloadModified: parseBoolFlag(f['bAutoReloadModified'], def.file.autoReloadModified),
      },
      backup: {
        createBackup: parseBoolFlag(bk['bBackUp'], def.backup.createBackup),
        backupType: bk['szBackUpType'] || def.backup.backupType,
        backupExtension: bk['szBackUpExt'] ?? def.backup.backupExtension,
        backupFolder: bk['szBackUpFolder'] ?? def.backup.backupFolder,
        useSpecificFolder: parseBoolFlag(bk['bUseSpecificFolder'], def.backup.useSpecificFolder),
        maxGenerations: parseBoundedInt(bk['nBackUpCount'], def.backup.maxGenerations, 1, 50),
      },
      format: {
        dateTimeFormat: fmt['szDateTimeFormat'] ?? def.format.dateTimeFormat,
        dateFormat: fmt['szDateFormat'] ?? def.format.dateFormat,
        timeFormat: fmt['szTimeFormat'] ?? def.format.timeFormat,
        quoteString: fmt['szInyouKigou'] ?? def.format.quoteString,
        quoteAddSpace: parseBoolFlag(fmt['bQuoteAddSpace'], def.format.quoteAddSpace),
        headerFormat: fmt['szHeaderFormat'] ?? def.format.headerFormat,
        footerFormat: fmt['szFooterFormat'] ?? def.format.footerFormat,
      },
      grep: {
        matchWord: parseBoolFlag(gr['bGrepWholeWord'], def.grep.matchWord),
        matchCase: parseBoolFlag(gr['bGrepLoHiCase'], def.grep.matchCase),
        useRegex: parseBoolFlag(gr['bGrepRegularExp'], def.grep.useRegex),
        markMatches: parseBoolFlag(gr['bMarkMatches'], def.grep.markMatches),
        autoCloseDialog: parseBoolFlag(gr['bAutoCloseDialog'], def.grep.autoCloseDialog),
        grepIncludeSubfolders: parseBoolFlag(gr['bGrepSubFolder'], def.grep.grepIncludeSubfolders),
        grepRealtime: parseBoolFlag(gr['bGrepRealtime'], def.grep.grepRealtime),
        grepDefaultFolder: gr['szGrepDefaultFolder'] ?? def.grep.grepDefaultFolder,
      },
      statusbar: {
        showStatusbar: parseBoolFlag(sb['bDispStatusbar'] ?? w['bDispSTATUSBAR'], def.statusbar.showStatusbar),
        showCursorPos: parseBoolFlag(sb['bShowCursorPos'], def.statusbar.showCursorPos),
        showCharCount: parseBoolFlag(sb['bShowCharCount'], def.statusbar.showCharCount),
        showEncoding: parseBoolFlag(sb['bShowEncoding'], def.statusbar.showEncoding),
        showLineEnding: parseBoolFlag(sb['bShowLineEnding'], def.statusbar.showLineEnding),
        showCharCode: parseBoolFlag(sb['bShowCharCode'], def.statusbar.showCharCode),
        showInsOvr: parseBoolFlag(sb['bShowInsOvr'], def.statusbar.showInsOvr),
        showZoom: parseBoolFlag(sb['bShowZoom'], def.statusbar.showZoom),
        showMacroRec: parseBoolFlag(sb['bShowMacroRec'], def.statusbar.showMacroRec),
      },
      edit: {
        enableBoxSelect: parseBoolFlag(ed['bEnableBoxSelect'], def.edit.enableBoxSelect),
        enableDragAndDrop: parseBoolFlag(ed['bEnableDragAndDrop'], def.edit.enableDragAndDrop),
        dropCopyWithoutCtrl: parseBoolFlag(ed['bDropCopyWithoutCtrl'], def.edit.dropCopyWithoutCtrl),
        showModifiedGutter: parseBoolFlag(ed['bShowModifiedGutter'], def.edit.showModifiedGutter),
        maxUndoCount: parseBoundedInt(ed['nMaxUndoCount'], def.edit.maxUndoCount, 10, 50000),
        warnExternalModified: parseBoolFlag(ed['bWarnExternalModified'], def.edit.warnExternalModified),
        copyLineWhenNoSelection: parseBoolFlag(ed['bCopyLineWhenNoSelection'], def.edit.copyLineWhenNoSelection ?? true),
        convertEolOnPaste: parseBoolFlag(ed['bConvertEolOnPaste'], def.edit.convertEolOnPaste ?? false),
        enableExtEol: parseBoolFlag(ed['bEnableExtEol'], def.edit.enableExtEol ?? false),
        addCrlfOnWrapCopy: parseBoolFlag(ed['bAddCRLFWhenCopy'], def.edit.addCrlfOnWrapCopy ?? false),
        unselectAfterCopy: parseBoolFlag(ed['bCopyAndDisablSelection'], def.edit.unselectAfterCopy ?? false),
        enableLineModePaste: parseBoolFlag(ed['bEnableLineModePaste'], def.edit.enableLineModePaste ?? true),
        clickableUrl: parseBoolFlag(ed['bSelectClickedURL'], def.edit.clickableUrl ?? true),
        overWriteBoxDelete: parseBoolFlag(ed['bOverWriteBoxDelete'], def.edit.overWriteBoxDelete ?? false),
      },
      functionKey: {
        showFunctionKey: parseBoolFlag(w['bDispFUNCKEYWND'], def.functionKey?.showFunctionKey ?? true),
        position: w['szFuncKeyPosition'] || def.functionKey?.position || 'bottom',
      },
      mainMenu: {
        ...def.mainMenu,
        tree: parsedMainMenu,
      },
      custMenu: {
        ...def.custMenu,
        menus: parsedCustMenus,
      },
      keyBindings: parsedKeyBindings,
      ...(parsedKeyBindDetail && Object.keys(parsedKeyBindDetail.multiKeyBindings).length > 0
        ? { multiKeyBindings: parsedKeyBindDetail.multiKeyBindings }
        : {}),
      ...(parsedKeyBindDetail && parsedKeyBindDetail.unboundKeys.length > 0
        ? { unboundKeys: parsedKeyBindDetail.unboundKeys }
        : {}),
      keyword: {
        currentSetId: def.keyword.currentSetId,
        sets: keywordSets,
      },
    };

    const sanitized = sanitizeCommonSettings(rawCandidate, { stripMacros: true });

    // [Types(0)]..[Types(N)] セクションが同梱されていれば全タイプ別設定も一括復元
    const typeSectionNames = sectionOrder.filter((s) => /^Types\(\d+\)$/.test(s));
    let restoredTypes: TypeSettingItem[] | undefined = undefined;
    if (typeSectionNames.length > 0) {
      const kwHeaderLines = (sectionLines['KeyWord'] || []).map((p) => `${p.key}=${p.value}`);
      const kwBlock = kwHeaderLines.length > 0 ? `[KeyWord]\r\n${kwHeaderLines.join('\r\n')}\r\n\r\n` : '';
      const parsedList: TypeSettingItem[] = [];
      for (let i = 0; i < typeSectionNames.length; i++) {
        const secName = typeSectionNames[i];
        const pairs = sectionLines[secName] || [];
        const singleIni = `${kwBlock}[Types]\r\n${pairs.map((p) => `${p.key}=${p.value}`).join('\r\n')}\r\n`;
        const typeName = sections[secName]?.['szTypeName'];
        const matchedDefault =
          DEFAULT_TYPE_SETTINGS.find((d) => d.name === typeName) || DEFAULT_TYPE_SETTINGS[i] || DEFAULT_TYPE_SETTINGS[0];
        const parsedItem = SakuraIni.parseTypeSettingFromIni(singleIni, matchedDefault);
        if (parsedItem) {
          parsedList.push({
            ...parsedItem,
            id: matchedDefault.name === parsedItem.name ? matchedDefault.id : `type-${i + 1}-${parsedItem.name}`,
          });
        }
      }
      if (parsedList.length > 0) {
        restoredTypes = parsedList;
      }
    }

    return { ok: true, settings: sanitized, typeSettings: restoredTypes, strippedMacroCount };
  }

  // =========================================================================
  // 6. キー割り当てファイル (*.key) — 本家サクラエディタ Ver. 2.4.3.7173 Ver2 形式
  // =========================================================================

  private static serializeKeyBindLines(
    keyBindings: Record<string, string>,
    options?: {
      multiKeyBindings?: Record<string, string[]>;
      unboundKeys?: string[];
    }
  ): string[] {
    // 仮想キーコード単位にグループ化し、8 修飾スロット [none, Shift, Ctrl, Shift+Ctrl, Alt, Shift+Alt, Ctrl+Alt, Shift+Ctrl+Alt] へ配置
    const byVk = new Map<number, { label: string; slots: string[] }>();
    const unmappedEntries: Array<[string, string]> = [];

    const addBinding = (cmdId: string, shortcut: string) => {
      if (!shortcut) return;
      const parsed = parseShortcutToSakuraVk(shortcut);
      const fnEntry = webIdToSakuraEntry(cmdId);
      if (!parsed) {
        unmappedEntries.push([cmdId, shortcut]);
        return;
      }
      if (!byVk.has(parsed.vkCode)) {
        byVk.set(parsed.vkCode, { label: parsed.keyLabel, slots: Array(8).fill('0') });
      }
      const row = byVk.get(parsed.vkCode)!;
      row.slots[parsed.modIndex] = fnEntry ? fnEntry.macroName : cmdId;
    };

    // 複数キー割り当て（multiKeyBindings）がある場合はすべて出力し、keyBindings の値も漏れなく反映
    const multiMap = options?.multiKeyBindings;
    const emittedPairs = new Set<string>();
    if (multiMap) {
      for (const [cmdId, shortcuts] of Object.entries(multiMap)) {
        for (const sc of shortcuts) {
          const pairKey = `${cmdId}\u0000${sc.replace(/ /g, '').toUpperCase()}`;
          if (emittedPairs.has(pairKey)) continue;
          emittedPairs.add(pairKey);
          addBinding(cmdId, sc);
        }
      }
    }
    for (const [cmdId, shortcut] of Object.entries(keyBindings)) {
      const pairKey = `${cmdId}\u0000${shortcut.replace(/ /g, '').toUpperCase()}`;
      if (emittedPairs.has(pairKey)) continue;
      emittedPairs.add(pairKey);
      addBinding(cmdId, shortcut);
    }

    // 明示的に全スロット解除 (0) されたキーも空行として維持し、.key 往復で欠落させない
    if (options?.unboundKeys) {
      for (const sc of options.unboundKeys) {
        const parsed = parseShortcutToSakuraVk(sc);
        if (!parsed) continue;
        if (!byVk.has(parsed.vkCode)) {
          byVk.set(parsed.vkCode, { label: parsed.keyLabel, slots: Array(8).fill('0') });
        }
      }
    }

    const sortedVks = Array.from(byVk.entries()).sort((a, b) => a[0] - b[0]);
    const lines = sortedVks.map(([vk, row], idx) => {
      const num = String(idx).padStart(3, '0');
      const hexVk = vk.toString(16).toUpperCase().padStart(4, '0');
      return `KeyBind[${num}]=${hexVk},${row.slots.join(',')},${row.label}`;
    });

    for (const [cmdId, shortcut] of unmappedEntries) {
      lines.push(`${cmdId}=${shortcut}`);
    }
    return lines;
  }

  public static exportKeyBindingsToKey(
    keyBindings: Record<string, string>,
    options?: {
      multiKeyBindings?: Record<string, string[]>;
      unboundKeys?: string[];
    }
  ): string {
    const keyBindLines = SakuraIni.serializeKeyBindLines(keyBindings, options);
    const lines: string[] = [
      `// テキストエディタキー設定 Ver2 Count=${keyBindLines.length}`,
      '',
      '[KeyBind]',
      ...keyBindLines,
      '',
      '[Info]',
      'szVersion=2.4.3.7173',
      'vStructureVersion=182',
      '',
    ];
    return lines.join('\r\n') + '\r\n';
  }

  public static parseKeyBindingsDetailed(text: string): ParsedKeyBindingsDetail | null {
    const { sections, sectionLines, flat } = parseIniText(text);
    const kbPairs =
      sectionLines['KeyBind'] ||
      Object.entries(sections['KeyBind'] || flat).map(([key, value]) => ({ key, value }));
    const out: Record<string, string> = {};
    const multi: Record<string, string[]> = {};
    const unboundSet = new Set<string>();
    const unboundKeys: string[] = [];
    let parsedAnyRow = false;

    const addUnbound = (shortcut: string) => {
      const norm = normalizeShortcutCombo(shortcut);
      if (norm && !unboundSet.has(norm)) {
        unboundSet.add(norm);
        unboundKeys.push(shortcut);
      }
    };

    for (const { key, value } of kbPairs) {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;

      // 本家 Ver2 形式: KeyBind[000]=004E,0,0,FileNew,0,0,0,0,0,N
      if (/^KeyBind\[\d+\]$/i.test(key)) {
        const cols = value.split(',').map((c) => c.trim());
        if (cols.length >= 9) {
          const vkCode = parseInt(cols[0], 16);
          const keyLabel = cols[9] || '';
          if (Number.isFinite(vkCode) && vkCode > 0 && vkCode < 0x100) {
            parsedAnyRow = true;
            let rowHasBinding = false;
            for (let modIdx = 0; modIdx < 8; modIdx++) {
              const fnToken = cols[modIdx + 1];
              if (!fnToken || fnToken === '0') continue;
              rowHasBinding = true;
              const entry = sakuraTokenToWebEntry(fnToken);
              const cmdId = entry ? entry.webId : fnToken;
              const shortcut = sakuraVkToShortcutString(vkCode, modIdx, keyLabel);
              if (shortcut && cmdId.length <= 100) {
                out[cmdId] = shortcut;
                if (!multi[cmdId]) multi[cmdId] = [];
                const upper = normalizeShortcutCombo(shortcut);
                if (!multi[cmdId].some((s) => normalizeShortcutCombo(s) === upper)) {
                  multi[cmdId].push(shortcut);
                }
              }
            }
            if (!rowHasBinding) {
              // 全8修飾スロットが 0 の明示解除行: 修飾なしキーと全修飾組み合わせを解除対象として記録
              for (let modIdx = 0; modIdx < 8; modIdx++) {
                const sc = sakuraVkToShortcutString(vkCode, modIdx, keyLabel);
                if (sc) {
                  addUnbound(sc);
                }
              }
            } else {
              // 同一 VK 行内で明示的に 0 となっている修飾スロットは、既定ショートカットに存在するもののみ解除として記録
              for (let modIdx = 0; modIdx < 8; modIdx++) {
                const fnToken = cols[modIdx + 1];
                if (fnToken && fnToken !== '0') continue;
                const sc = sakuraVkToShortcutString(vkCode, modIdx, keyLabel);
                if (!sc) continue;
                if (KNOWN_DEFAULT_SHORTCUTS.has(normalizeShortcutCombo(sc))) {
                  addUnbound(sc);
                }
              }
            }
          }
        }
        continue;
      }

      // 旧・簡易形式 (cmdId=Ctrl+S) の後方互換
      if (key.length <= 100 && value.length <= 100 && !/^szVersion$|^vStructureVersion$/i.test(key)) {
        parsedAnyRow = true;
        out[key] = value;
        if (!multi[key]) multi[key] = [];
        const upper = normalizeShortcutCombo(value);
        if (!multi[key].some((s) => normalizeShortcutCombo(s) === upper)) {
          multi[key].push(value);
        }
      }
    }

    if (!parsedAnyRow && Object.keys(out).length === 0 && unboundKeys.length === 0) {
      return null;
    }
    return { keyBindings: out, multiKeyBindings: multi, unboundKeys };
  }

  /**
   * 既存のキー割り当て状態へ .key インポート解析結果をマージする。
   * - 今回割り当てたキーは既存の別コマンドからも除去し、先勝ち衝突を防ぐ
   * - 今回明示解除（0）されたキーは既存割り当てから除去し unboundKeys へ記録（既定復活抑止）
   * - 今回再割り当てされたキーは unboundKeys から除外する
   * - 無関係な既存割り当ておよび既存の無関係な解除キーはそのまま保持する
   */
  public static mergeImportedKeyBindings(
    current: KeyBindingsState,
    parsed: ParsedKeyBindingsDetail
  ): KeyBindingsState {
    const normKey = normalizeShortcutCombo;

    const importedUnboundSet = new Set<string>();
    for (const sc of parsed.unboundKeys) {
      const u = normKey(sc);
      if (u) importedUnboundSet.add(u);
    }

    const importedByCmd = new Map<string, string[]>();
    const importedBoundSet = new Set<string>();
    const addImported = (cmdId: string, sc: string) => {
      const trimmed = (sc || '').trim();
      if (!trimmed) return;
      const u = normKey(trimmed);
      if (!u) return;
      importedBoundSet.add(u);
      let list = importedByCmd.get(cmdId);
      if (!list) {
        list = [];
        importedByCmd.set(cmdId, list);
      }
      if (!list.some((existing) => normKey(existing) === u)) {
        list.push(trimmed);
      }
    };
    for (const [cmdId, shortcuts] of Object.entries(parsed.multiKeyBindings)) {
      for (const sc of shortcuts) addImported(cmdId, sc);
    }
    for (const [cmdId, sc] of Object.entries(parsed.keyBindings)) {
      addImported(cmdId, sc);
    }

    const nextKeyBindings: Record<string, string> = {};
    const nextMulti: Record<string, string[]> = {};
    const existingCmdIds = new Set<string>([
      ...Object.keys(current.keyBindings),
      ...Object.keys(current.multiKeyBindings || {}),
    ]);

    for (const cmdId of existingCmdIds) {
      const existingList: string[] = [];
      const seenExisting = new Set<string>();
      const pushExisting = (sc: string | undefined) => {
        if (!sc) return;
        const trimmed = sc.trim();
        if (!trimmed) return;
        const u = normKey(trimmed);
        if (!u || seenExisting.has(u)) return;
        seenExisting.add(u);
        existingList.push(trimmed);
      };
      if (current.multiKeyBindings?.[cmdId]) {
        for (const k of current.multiKeyBindings[cmdId]) pushExisting(k);
      }
      pushExisting(current.keyBindings[cmdId]);

      const kept = existingList.filter((k) => {
        const u = normKey(k);
        return !importedUnboundSet.has(u) && !importedBoundSet.has(u);
      });
      if (kept.length > 0) {
        nextMulti[cmdId] = kept;
        nextKeyBindings[cmdId] = kept[kept.length - 1];
      }
    }

    for (const [cmdId, shortcuts] of importedByCmd.entries()) {
      const mergedList = nextMulti[cmdId] ? [...nextMulti[cmdId]] : [];
      const seen = new Set(mergedList.map(normKey));
      for (const sc of shortcuts) {
        const u = normKey(sc);
        if (!u || seen.has(u)) continue;
        seen.add(u);
        mergedList.push(sc);
      }
      if (mergedList.length > 0) {
        nextMulti[cmdId] = mergedList;
        nextKeyBindings[cmdId] = mergedList[mergedList.length - 1];
      }
    }

    const mergedUnbound: string[] = [];
    const seenUnbound = new Set<string>();
    for (const sc of [...(current.unboundKeys || []), ...parsed.unboundKeys]) {
      const trimmed = (sc || '').trim();
      if (!trimmed) continue;
      const u = normKey(trimmed);
      if (!u || importedBoundSet.has(u) || seenUnbound.has(u)) continue;
      seenUnbound.add(u);
      mergedUnbound.push(trimmed);
    }

    return {
      keyBindings: nextKeyBindings,
      multiKeyBindings: Object.keys(nextMulti).length > 0 ? nextMulti : undefined,
      unboundKeys: mergedUnbound.length > 0 ? mergedUnbound : undefined,
    };
  }

  public static parseKeyBindingsFromKey(text: string): Record<string, string> | null {
    const detailed = SakuraIni.parseKeyBindingsDetailed(text);
    if (!detailed) return null;
    return Object.keys(detailed.keyBindings).length > 0 ? detailed.keyBindings : null;
  }

  // =========================================================================
  // 7. メニュー定義ファイル (*.mnu) — 本家サクラエディタ Ver. 2.4.3.7173 完全互換形式
  // =========================================================================

  private static serializeMainMenuLines(tree: MenuItemNode[]): string[] {
    // 本家 [MainMenu] 形式: MM[NNN]=<level>,<type:0=Popup,1=Command,2=Sep>,<EFunctionCode>,<AccessKey>,<Label>
    const lines: string[] = [];
    let idx = 0;
    const emitNode = (node: MenuItemNode, level: number) => {
      const num = String(idx++).padStart(3, '0');
      if (node.isSeparator) {
        lines.push(`MM[${num}]=${level},2,0,,`);
        return;
      }
      const hasChildren = Array.isArray(node.children) && node.children.length > 0;
      const accessKey = extractMenuAccessKey(node.label);
      if (level === 0 || hasChildren) {
        lines.push(`MM[${num}]=${level},0,0,${accessKey},${node.label}`);
        for (const ch of node.children || []) {
          emitNode(ch, level + 1);
        }
      } else {
        const entry = webIdToSakuraEntry(node.id);
        const codeToken = entry ? String(entry.code) : node.id;
        lines.push(`MM[${num}]=${level},1,${codeToken},${accessKey},${node.label}`);
      }
    };
    for (const root of tree) {
      emitNode(root, 0);
    }
    return lines;
  }

  public static exportMainMenuToMnu(tree: MenuItemNode[]): string {
    const lines: string[] = [
      '; メインメニュー設定 Ver1',
      '',
      '[MainMenu]',
      ...SakuraIni.serializeMainMenuLines(tree),
      '',
      '[Info]',
      'szVersion=2.4.3.7173',
      'vStructureVersion=182',
      '',
    ];
    return lines.join('\r\n') + '\r\n';
  }

  public static parseMainMenuFromMnu(text: string): MenuItemNode[] | null {
    const { sections, sectionLines } = parseIniText(text);
    const sec = sections['MainMenu'];
    const pairs = sectionLines['MainMenu'] || [];
    if (!sec || pairs.length === 0) return null;

    // 1. 本家 MM[NNN]=level,type,funcCode,accessKey,label 形式
    const mmPairs = pairs.filter((p) => /^MM\[\d+\]$/i.test(p.key));
    if (mmPairs.length > 0) {
      const roots: MenuItemNode[] = [];
      const stack: Array<{ level: number; node: MenuItemNode }> = [];
      let sepCounter = 0;

      for (const { value } of mmPairs) {
        const first4 = value.split(',');
        if (first4.length < 4) continue;
        const level = parseBoundedInt(first4[0].trim(), 0, 0, 5);
        const type = parseBoundedInt(first4[1].trim(), 1, 0, 2);
        const funcToken = first4[2].trim();
        const accessKey = first4[3].trim();
        const rawLabel = first4.slice(4).join(',').trim();

        let node: MenuItemNode;
        if (type === 2 || funcToken === 'SEP') {
          node = { id: `sep-${sepCounter++}`, label: '---', isSeparator: true };
        } else if (type === 0) {
          const label = rawLabel || (accessKey ? `メニュー(${accessKey})` : `メニュー${roots.length + 1}`);
          node = { id: `menu-${roots.length}-${sepCounter++}`, label, children: [] };
        } else {
          const entry = sakuraTokenToWebEntry(funcToken);
          const id = entry ? entry.webId : (funcToken || `cmd-${sepCounter++}`);
          const label = rawLabel || entry?.defaultLabel || id;
          node = { id, label };
        }

        while (stack.length > 0 && stack[stack.length - 1].level >= level) {
          stack.pop();
        }
        if (stack.length === 0 || level === 0) {
          if (!node.children && type === 0) node.children = [];
          roots.push(node);
          stack.push({ level, node });
        } else {
          const parent = stack[stack.length - 1].node;
          if (!parent.children) parent.children = [];
          parent.children.push(node);
          if (type === 0) {
            stack.push({ level, node });
          }
        }
      }
      if (roots.length > 0) return roots;
    }

    // 2. 旧形式 (nTopCount / Top[NN] / SubCount[NN] / Item[NN_NNN]) の後方互換
    const topCount = parseBoundedInt(sec['nTopCount'], 0, 0, 50);
    if (topCount <= 0) return null;

    const result: MenuItemNode[] = [];
    for (let ci = 0; ci < topCount; ci++) {
      const cNum = String(ci).padStart(2, '0');
      const topVal = sec[`Top[${cNum}]`];
      if (!topVal) continue;
      const commaIdx = topVal.indexOf(',');
      const id = (commaIdx !== -1 ? topVal.slice(0, commaIdx) : topVal).trim();
      const label = (commaIdx !== -1 ? topVal.slice(commaIdx + 1) : id).trim();

      const subCount = parseBoundedInt(sec[`SubCount[${cNum}]`], 0, 0, 200);
      const children: MenuItemNode[] = [];
      for (let si = 0; si < subCount; si++) {
        const sNum = String(si).padStart(3, '0');
        const itemVal = sec[`Item[${cNum}_${sNum}]`];
        if (!itemVal) continue;
        const iComma = itemVal.indexOf(',');
        const itemId = (iComma !== -1 ? itemVal.slice(0, iComma) : itemVal).trim();
        const itemLabel = (iComma !== -1 ? itemVal.slice(iComma + 1) : itemId).trim();
        if (itemId === 'SEP') {
          children.push({ id: `sep-${ci}-${si}`, label: itemLabel || '---', isSeparator: true });
        } else {
          children.push({ id: itemId, label: itemLabel });
        }
      }
      result.push({ id, label, children });
    }
    return result.length > 0 ? result : null;
  }

  private static serializeSingleCustMenuEntries(
    items: Array<{ id: string; name: string; isSeparator?: boolean }>,
    menuIdx: number,
    menuName?: string
  ): string[] {
    const mPad = String(menuIdx).padStart(2, '0');
    const lines: string[] = [
      `szCMName[${mPad}]=${menuName || (menuIdx === 0 ? '右クリックメニュー' : `カスタムメニュー${menuIdx}`)}`,
      `nCMCount[${mPad}]=${items.length}`,
    ];
    items.forEach((it, idx) => {
      const iPad = String(idx).padStart(2, '0');
      if (it.isSeparator) {
        lines.push(`nCMIF[${mPad}][${iPad}]=0`);
        lines.push(`cCMIK[${mPad}][${iPad}]=`);
      } else {
        const entry = webIdToSakuraEntry(it.id);
        const codeToken = entry ? String(entry.code) : it.id;
        const accessKey = extractMenuAccessKey(it.name);
        lines.push(`nCMIF[${mPad}][${iPad}]=${codeToken}`);
        lines.push(`cCMIK[${mPad}][${iPad}]=${accessKey}`);
      }
    });
    return lines;
  }

  private static serializeCustMenuSectionLines(
    menus: Record<number, Array<{ id: string; name: string; isSeparator?: boolean }>>
  ): string[] {
    const lines: string[] = [];
    const sortedIds = Object.keys(menus)
      .map((k) => parseInt(k, 10))
      .filter((n) => Number.isFinite(n) && n >= 0)
      .sort((a, b) => a - b);
    for (const id of sortedIds) {
      lines.push(...SakuraIni.serializeSingleCustMenuEntries(menus[id] || [], id));
    }
    return lines;
  }

  public static exportCustMenuToMnu(
    items: Array<{ id: string; name: string; isSeparator?: boolean }>,
    menuId: number,
    menuName?: string
  ): string {
    // 本家 [CustMenu] 形式 (szCMName / nCMCount / nCMIF[mm][ii] / cCMIK[mm][ii])
    const lines: string[] = [
      '; カスタムメニュー設定 Ver1',
      '',
      '[CustMenu]',
      ...SakuraIni.serializeSingleCustMenuEntries(items, menuId, menuName),
      '',
      '[Info]',
      'szVersion=2.4.3.7173',
      'vStructureVersion=182',
      '',
    ];
    return lines.join('\r\n') + '\r\n';
  }

  public static parseAllCustMenusFromMnu(
    text: string
  ): Record<number, Array<{ id: string; name: string; isSeparator?: boolean }>> | null {
    const { sections, sectionLines } = parseIniText(text);
    const cmPairs = sectionLines['CustMenu'] || [];
    const cmSec = sections['CustMenu'];
    if (!cmSec || cmPairs.length === 0) return null;

    const menuItemsByMenu = new Map<number, Map<number, { funcToken: string; accessKey: string }>>();
    for (const { key, value } of cmPairs) {
      const mFunc = key.match(/^nCMIF\[(\d+)\]\[(\d+)\]$/i);
      if (mFunc) {
        const mIdx = parseInt(mFunc[1], 10);
        const iIdx = parseInt(mFunc[2], 10);
        if (!menuItemsByMenu.has(mIdx)) menuItemsByMenu.set(mIdx, new Map());
        const existing = menuItemsByMenu.get(mIdx)!.get(iIdx) || { funcToken: '', accessKey: '' };
        existing.funcToken = value.trim();
        menuItemsByMenu.get(mIdx)!.set(iIdx, existing);
        continue;
      }
      const mKey = key.match(/^cCMIK\[(\d+)\]\[(\d+)\]$/i);
      if (mKey) {
        const mIdx = parseInt(mKey[1], 10);
        const iIdx = parseInt(mKey[2], 10);
        if (!menuItemsByMenu.has(mIdx)) menuItemsByMenu.set(mIdx, new Map());
        const existing = menuItemsByMenu.get(mIdx)!.get(iIdx) || { funcToken: '', accessKey: '' };
        existing.accessKey = value.trim();
        menuItemsByMenu.get(mIdx)!.set(iIdx, existing);
      }
    }

    if (menuItemsByMenu.size === 0) return null;
    const result: Record<number, Array<{ id: string; name: string; isSeparator?: boolean }>> = {};
    for (const [mIdx, itemMap] of menuItemsByMenu.entries()) {
      const sortedIndices = Array.from(itemMap.keys()).sort((a, b) => a - b);
      result[mIdx] = sortedIndices.map((iIdx) => {
        const raw = itemMap.get(iIdx)!;
        if (!raw.funcToken || raw.funcToken === '0' || raw.funcToken === 'SEP') {
          return { id: `sep-${mIdx}-${iIdx}`, name: '---', isSeparator: true };
        }
        const entry = sakuraTokenToWebEntry(raw.funcToken);
        const id = entry ? entry.webId : raw.funcToken;
        const baseName = entry ? entry.defaultLabel : id;
        const name = raw.accessKey && !baseName.includes(`(${raw.accessKey})`)
          ? `${baseName.replace(/\([A-Za-z0-9]\)$/, '')}(${raw.accessKey})`
          : baseName;
        return { id, name };
      });
    }
    return Object.keys(result).length > 0 ? result : null;
  }

  public static parseCustMenuFromMnu(
    text: string
  ): Array<{ id: string; name: string; isSeparator?: boolean }> | null {
    // 1. 本家 [CustMenu] (nCMIF[mm][ii] / cCMIK[mm][ii]) 形式
    const allNative = SakuraIni.parseAllCustMenusFromMnu(text);
    if (allNative) {
      const firstKey = Object.keys(allNative)
        .map((k) => parseInt(k, 10))
        .sort((a, b) => a - b)[0];
      if (firstKey !== undefined && allNative[firstKey].length > 0) {
        return allNative[firstKey];
      }
    }

    // 2. 旧形式 ([CustMenu_N] / nItemCount / Item[NNN]) の後方互換
    const { sections, sectionOrder } = parseIniText(text);
    const secName = sectionOrder.find((s) => /^CustMenu/i.test(s));
    if (!secName) return null;
    const sec = sections[secName];
    const count = parseBoundedInt(sec['nItemCount'], 0, 0, 200);
    if (count <= 0) return null;

    const out: Array<{ id: string; name: string; isSeparator?: boolean }> = [];
    for (let i = 0; i < count; i++) {
      const num = String(i).padStart(3, '0');
      const val = sec[`Item[${num}]`];
      if (!val) continue;
      const commaIdx = val.indexOf(',');
      const id = (commaIdx !== -1 ? val.slice(0, commaIdx) : val).trim();
      const name = (commaIdx !== -1 ? val.slice(commaIdx + 1) : id).trim();
      if (id === 'SEP') {
        out.push({ id: `sep-${i}`, name: name || '---', isSeparator: true });
      } else {
        out.push({ id, name });
      }
    }
    return out.length > 0 ? out : null;
  }

  // =========================================================================
  // 後方互換エイリアス
  // =========================================================================

  public static exportToIni(settings: TypeSettingItem): string {
    return SakuraIni.exportTypeSettingToIni(settings);
  }

  public static parseFromIni(iniText: string, fallbackBase?: TypeSettingItem): Partial<TypeSettingItem> {
    return SakuraIni.parseTypeSettingFromIni(iniText, fallbackBase) || {};
  }
}
