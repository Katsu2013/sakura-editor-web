import { lineEndingToString, type CharacterEncoding, type LineEnding } from '../buffer/types';

/** EditorConfig 入力サイズ上限（64 KB: 巨大ファイルによるフリーズ防止） */
export const MAX_EDITORCONFIG_BYTES = 65_536;
export const MAX_EDITORCONFIG_SECTIONS = 200;
export const MAX_GLOB_PATTERN_LENGTH = 256;
export const MAX_BRACE_EXPANSIONS = 32;
const MAX_BRACE_DEPTH = 3;
const MAX_MATCH_OPS = 10_000;

export type EditorConfigIndentStyle = 'tab' | 'space';
export type EditorConfigEol = 'lf' | 'cr' | 'crlf';
/** EditorConfig charset。公式 5 種（latin1/utf-8/utf-8-bom/utf-16be/utf-16le）に加え、Web 版拡張として utf-7 を受理 */
export type EditorConfigCharset = 'latin1' | 'utf-7' | 'utf-8' | 'utf-8-bom' | 'utf-16be' | 'utf-16le';

export interface EditorConfigProperties {
  indent_style?: EditorConfigIndentStyle;
  indent_size?: number | 'tab';
  tab_width?: number;
  end_of_line?: EditorConfigEol;
  charset?: EditorConfigCharset;
  trim_trailing_whitespace?: boolean;
  insert_final_newline?: boolean;
  max_line_length?: number | 'off';
}

export interface EditorConfigSection {
  pattern: string;
  properties: EditorConfigProperties;
}

export interface ParsedEditorConfig {
  root: boolean;
  sections: EditorConfigSection[];
  truncated: boolean;
}

export interface ResolvedEditorConfig {
  indentStyle?: EditorConfigIndentStyle;
  indentSize?: number;
  tabWidth?: number;
  endOfLine?: EditorConfigEol;
  charset?: EditorConfigCharset;
  trimTrailingWhitespace?: boolean;
  insertFinalNewline?: boolean;
  maxLineLength?: number | 'off';
}

export interface EditorConfigSetting {
  enabled: boolean;
  content: string;
  fileName?: string;
}

function parseBool(val: string): boolean | undefined {
  if (val === 'true') return true;
  if (val === 'false') return false;
  return undefined;
}

function parsePositiveInt(val: string, max: number): number | undefined {
  if (!/^\d+$/.test(val)) return undefined;
  const n = parseInt(val, 10);
  if (!Number.isFinite(n) || n < 1 || n > max) return undefined;
  return n;
}

/**
 * `.editorconfig` テキストを安全にパースする（入力サイズ・セクション数上限あり）。
 * キー・値は小文字正規化し、セクションパターンは大文字小文字を保持する。
 */
export function parseEditorConfig(raw: string): ParsedEditorConfig {
  const truncated = raw.length > MAX_EDITORCONFIG_BYTES;
  const text = truncated ? raw.slice(0, MAX_EDITORCONFIG_BYTES) : raw;
  const lines = text.split(/\r\n|\r|\n/);

  let root = false;
  const sections: EditorConfigSection[] = [];
  let current: EditorConfigSection | null = null;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith(';')) {
      continue;
    }

    // セクションヘッダー: [pattern]
    if (trimmed.startsWith('[')) {
      const closeIdx = trimmed.lastIndexOf(']');
      if (closeIdx <= 1) {
        // 不正な閉じ括弧なしセクションは無視
        current = null;
        continue;
      }
      if (sections.length >= MAX_EDITORCONFIG_SECTIONS) {
        current = null;
        continue;
      }
      const pattern = trimmed.slice(1, closeIdx).trim();
      if (!pattern || pattern.length > MAX_GLOB_PATTERN_LENGTH) {
        current = null;
        continue;
      }
      current = { pattern, properties: {} };
      sections.push(current);
      continue;
    }

    const eqIdx = trimmed.indexOf('=');
    const colIdx = trimmed.indexOf(':');
    const sepIdx =
      eqIdx >= 0 && colIdx >= 0 ? Math.min(eqIdx, colIdx) : eqIdx >= 0 ? eqIdx : colIdx;
    if (sepIdx <= 0) continue;

    const key = trimmed.slice(0, sepIdx).trim().toLowerCase();
    const val = trimmed.slice(sepIdx + 1).trim().toLowerCase();
    if (!key || !val) continue;

    if (!current) {
      if (key === 'root') {
        const b = parseBool(val);
        if (b !== undefined) root = b;
      }
      continue;
    }

    const props = current.properties;
    switch (key) {
      case 'indent_style':
        if (val === 'tab' || val === 'space') props.indent_style = val;
        break;
      case 'indent_size':
        if (val === 'tab') {
          props.indent_size = 'tab';
        } else {
          const n = parsePositiveInt(val, 64);
          if (n !== undefined) props.indent_size = n;
        }
        break;
      case 'tab_width': {
        const n = parsePositiveInt(val, 64);
        if (n !== undefined) props.tab_width = n;
        break;
      }
      case 'end_of_line':
        if (val === 'lf' || val === 'cr' || val === 'crlf') props.end_of_line = val;
        break;
      case 'charset':
        if (
          val === 'latin1' ||
          val === 'utf-7' ||
          val === 'utf-8' ||
          val === 'utf-8-bom' ||
          val === 'utf-16be' ||
          val === 'utf-16le'
        ) {
          props.charset = val;
        }
        break;
      case 'trim_trailing_whitespace': {
        const b = parseBool(val);
        if (b !== undefined) props.trim_trailing_whitespace = b;
        break;
      }
      case 'insert_final_newline': {
        const b = parseBool(val);
        if (b !== undefined) props.insert_final_newline = b;
        break;
      }
      case 'max_line_length':
        if (val === 'off') {
          props.max_line_length = 'off';
        } else {
          const n = parsePositiveInt(val, 10_240);
          if (n !== undefined) props.max_line_length = n;
        }
        break;
      default:
        break;
    }
  }

  return { root, sections, truncated };
}

/**
 * `{a,b}` および `{num1..num2}` を上限付きで展開する（ネスト深度・展開数制限で爆弾パターン防止）。
 */
function expandBraces(pattern: string, depth = 0): string[] {
  if (depth > MAX_BRACE_DEPTH) return [pattern];

  let openIdx = -1;
  let closeIdx = -1;
  let braceLevel = 0;

  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i];
    if (ch === '\\') {
      i++;
      continue;
    }
    if (ch === '[') {
      i++;
      while (i < pattern.length && pattern[i] !== ']') {
        if (pattern[i] === '\\') i++;
        i++;
      }
      continue;
    }
    if (ch === '{') {
      if (braceLevel === 0) openIdx = i;
      braceLevel++;
    } else if (ch === '}' && braceLevel > 0) {
      braceLevel--;
      if (braceLevel === 0) {
        closeIdx = i;
        break;
      }
    }
  }

  if (openIdx < 0 || closeIdx < 0) return [pattern];

  const prefix = pattern.slice(0, openIdx);
  const body = pattern.slice(openIdx + 1, closeIdx);
  const suffix = pattern.slice(closeIdx + 1);

  // {num1..num2} 数値範囲展開
  const rangeMatch = body.match(/^(-?\d+)\.\.(-?\d+)$/);
  let parts: string[] = [];
  if (rangeMatch) {
    const start = parseInt(rangeMatch[1], 10);
    const end = parseInt(rangeMatch[2], 10);
    if (Number.isFinite(start) && Number.isFinite(end) && Math.abs(end - start) < MAX_BRACE_EXPANSIONS) {
      const step = start <= end ? 1 : -1;
      for (let n = start; step > 0 ? n <= end : n >= end; n += step) {
        parts.push(String(n));
      }
    } else {
      // 上限超過の巨大数値範囲は安全のため未展開のまま返す（フリーズ防止）
      return [];
    }
  } else {
    // カンマ区切り（ネスト括弧内カンマを無視）
    let level = 0;
    let segStart = 0;
    let hasComma = false;
    for (let i = 0; i < body.length; i++) {
      const ch = body[i];
      if (ch === '\\') {
        i++;
        continue;
      }
      if (ch === '{') level++;
      else if (ch === '}' && level > 0) level--;
      else if (ch === ',' && level === 0) {
        hasComma = true;
        parts.push(body.slice(segStart, i));
        segStart = i + 1;
      }
    }
    if (!hasComma) {
      // カンマも .. も含まない単一 {foo} はリテラル扱い
      return expandBraces(suffix, depth).map((s) => `${prefix}\\{${body}\\}${s}`);
    }
    parts.push(body.slice(segStart));
  }

  const out: string[] = [];
  const expandedSuffixes = expandBraces(suffix, depth + 1);
  for (const part of parts) {
    const inner = expandBraces(part, depth + 1);
    for (const p of inner) {
      for (const s of expandedSuffixes) {
        if (out.length >= MAX_BRACE_EXPANSIONS) return out;
        out.push(`${prefix}${p}${s}`);
      }
    }
  }
  return out;
}

type GlobToken =
  | { kind: 'lit'; ch: string }
  | { kind: 'anyChar' }
  | { kind: 'star' }
  | { kind: 'globstar' }
  | { kind: 'class'; negated: boolean; chars: Set<string>; ranges: Array<[number, number]> };

function tokenizeGlob(pattern: string): GlobToken[] | null {
  const tokens: GlobToken[] = [];
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i];
    if (ch === '\\') {
      if (i + 1 < pattern.length) {
        tokens.push({ kind: 'lit', ch: pattern[i + 1] });
        i++;
      } else {
        tokens.push({ kind: 'lit', ch: '\\' });
      }
      continue;
    }
    if (ch === '*') {
      if (i + 1 < pattern.length && pattern[i + 1] === '*') {
        while (i + 1 < pattern.length && pattern[i + 1] === '*') i++;
        if (tokens.length === 0 || tokens[tokens.length - 1].kind !== 'globstar') {
          tokens.push({ kind: 'globstar' });
        }
      } else if (tokens.length === 0 || tokens[tokens.length - 1].kind !== 'star') {
        tokens.push({ kind: 'star' });
      }
      continue;
    }
    if (ch === '?') {
      tokens.push({ kind: 'anyChar' });
      continue;
    }
    if (ch === '[') {
      let j = i + 1;
      let negated = false;
      if (j < pattern.length && pattern[j] === '!') {
        negated = true;
        j++;
      }
      const chars = new Set<string>();
      const ranges: Array<[number, number]> = [];
      let closed = false;
      while (j < pattern.length) {
        if (pattern[j] === ']' && (chars.size > 0 || ranges.length > 0)) {
          closed = true;
          break;
        }
        let c1 = pattern[j];
        if (c1 === '\\' && j + 1 < pattern.length) {
          j++;
          c1 = pattern[j];
        }
        if (j + 2 < pattern.length && pattern[j + 1] === '-' && pattern[j + 2] !== ']') {
          let c2 = pattern[j + 2];
          j += 2;
          if (c2 === '\\' && j + 1 < pattern.length) {
            j++;
            c2 = pattern[j];
          }
          ranges.push([c1.charCodeAt(0), c2.charCodeAt(0)]);
        } else {
          chars.add(c1);
        }
        j++;
      }
      if (!closed) {
        return null;
      }
      tokens.push({ kind: 'class', negated, chars, ranges });
      i = j;
      continue;
    }
    tokens.push({ kind: 'lit', ch });
  }
  return tokens;
}

function matchTokens(tokens: ReadonlyArray<GlobToken>, text: string): boolean {
  const m = tokens.length;
  const n = text.length;
  // メモ化 DP により最悪計算量を O(m * n) に制限（ReDoS を構造的に排除）
  const visited = new Uint8Array((m + 1) * (n + 1));
  const stack: Array<[number, number]> = [[0, 0]];
  let ops = 0;

  while (stack.length > 0) {
    if (++ops > MAX_MATCH_OPS) return false;
    const [ti, si] = stack.pop()!;
    if (ti === m && si === n) return true;
    const key = ti * (n + 1) + si;
    if (visited[key]) continue;
    visited[key] = 1;
    if (ti >= m) continue;

    const tok = tokens[ti];
    if (tok.kind === 'globstar') {
      stack.push([ti + 1, si]);
      if (si < n) stack.push([ti, si + 1]);
    } else if (tok.kind === 'star') {
      stack.push([ti + 1, si]);
      if (si < n && text[si] !== '/') stack.push([ti, si + 1]);
    } else if (tok.kind === 'anyChar') {
      if (si < n && text[si] !== '/') stack.push([ti + 1, si + 1]);
    } else if (tok.kind === 'lit') {
      if (si < n && text[si] === tok.ch) stack.push([ti + 1, si + 1]);
    } else if (tok.kind === 'class' && si < n) {
      const ch = text[si];
      if (ch === '/') continue;
      const code = ch.charCodeAt(0);
      let hit = tok.chars.has(ch);
      if (!hit) {
        for (const [lo, hi] of tok.ranges) {
          if (code >= lo && code <= hi) {
            hit = true;
            break;
          }
        }
      }
      if (tok.negated ? !hit : hit) {
        stack.push([ti + 1, si + 1]);
      }
    }
  }
  return false;
}

/**
 * EditorConfig セクションのグロブパターンをファイル名／相対パスへマッチさせる。
 * - `/` を含まないパターンはベースネームにマッチ。
 * - `/` を含むパターンは先頭 `/` を正規化してパス全体にマッチ。
 */
export function matchEditorConfigGlob(pattern: string, filePath: string): boolean {
  if (!pattern || pattern.length > MAX_GLOB_PATTERN_LENGTH) return false;
  const normalizedPath = filePath.replace(/\\/g, '/').replace(/^\/+/, '');
  const baseName = normalizedPath.includes('/')
    ? normalizedPath.slice(normalizedPath.lastIndexOf('/') + 1)
    : normalizedPath;
  const hasSlash = pattern.includes('/');
  const target = hasSlash ? normalizedPath : baseName;
  const normPattern = hasSlash ? pattern.replace(/^\/+/, '') : pattern;

  const variants = expandBraces(normPattern);
  for (const variant of variants) {
    const tokens = tokenizeGlob(variant);
    if (!tokens) continue;
    if (matchTokens(tokens, target)) return true;
  }
  return false;
}

/**
 * 複数マッチセクションを後勝ちでマージし、indent_size / tab_width の公式相互規定を解決する。
 */
export function resolveEditorConfig(
  config: ParsedEditorConfig,
  filePath: string
): ResolvedEditorConfig {
  const merged: EditorConfigProperties = {};
  for (const section of config.sections) {
    if (matchEditorConfigGlob(section.pattern, filePath)) {
      Object.assign(merged, section.properties);
    }
  }

  const out: ResolvedEditorConfig = {};
  if (merged.indent_style !== undefined) out.indentStyle = merged.indent_style;

  if (merged.indent_size === 'tab') {
    if (merged.tab_width !== undefined) {
      out.tabWidth = merged.tab_width;
      out.indentSize = merged.tab_width;
    }
  } else if (merged.indent_size !== undefined) {
    out.indentSize = merged.indent_size;
    out.tabWidth = merged.tab_width ?? merged.indent_size;
  } else if (merged.tab_width !== undefined) {
    out.tabWidth = merged.tab_width;
  }

  if (merged.end_of_line !== undefined) out.endOfLine = merged.end_of_line;
  if (merged.charset !== undefined) out.charset = merged.charset;
  if (merged.trim_trailing_whitespace !== undefined) {
    out.trimTrailingWhitespace = merged.trim_trailing_whitespace;
  }
  if (merged.insert_final_newline !== undefined) {
    out.insertFinalNewline = merged.insert_final_newline;
  }
  if (merged.max_line_length !== undefined) out.maxLineLength = merged.max_line_length;
  return out;
}

export function editorConfigCharsetToEncoding(charset: EditorConfigCharset): CharacterEncoding {
  switch (charset) {
    case 'latin1': return 'Latin1';
    case 'utf-7': return 'UTF-7';
    case 'utf-8': return 'UTF-8';
    case 'utf-8-bom': return 'UTF-8-BOM';
    case 'utf-16le': return 'UTF-16LE';
    case 'utf-16be': return 'UTF-16BE';
  }
}

export function editorConfigEolToLineEnding(eol: EditorConfigEol): LineEnding {
  switch (eol) {
    case 'lf': return 'LF';
    case 'cr': return 'CR';
    case 'crlf': return 'CRLF';
  }
}

/**
 * 保存時 EditorConfig 整形を適用する（各行の既存改行コード CRLF/LF/CR/NEL/PS/LS を厳密保持）。
 */
export function applyEditorConfigOnSave(
  text: string,
  props: ResolvedEditorConfig,
  defaultEol: LineEnding
): string {
  let result = text;

  if (props.trimTrailingWhitespace) {
    const parts: string[] = [];
    let segStart = 0;
    const len = result.length;
    for (let i = 0; i < len; i++) {
      const code = result.charCodeAt(i);
      if (code === 13) {
        const line = result.slice(segStart, i).replace(/[ \t]+$/, '');
        if (i + 1 < len && result.charCodeAt(i + 1) === 10) {
          parts.push(line, '\r\n');
          i++;
        } else {
          parts.push(line, '\r');
        }
        segStart = i + 1;
      } else if (code === 10 || code === 0x0085 || code === 0x2028 || code === 0x2029) {
        const line = result.slice(segStart, i).replace(/[ \t]+$/, '');
        parts.push(line, result[i]);
        segStart = i + 1;
      }
    }
    parts.push(result.slice(segStart).replace(/[ \t]+$/, ''));
    result = parts.join('');
  }

  if (props.insertFinalNewline && result.length > 0) {
    const last = result.charCodeAt(result.length - 1);
    const hasFinalNewline =
      last === 10 || last === 13 || last === 0x0085 || last === 0x2028 || last === 0x2029;
    if (!hasFinalNewline) {
      result += lineEndingToString(defaultEol);
    }
  }

  return result;
}
