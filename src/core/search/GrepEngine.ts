import { SearchEngine, type SearchOptions } from './SearchEngine';

export interface GrepLineMatch {
  line: number; // 1-based
  column: number; // 1-based
  lineText: string;
}

export interface GrepReplaceTextResult {
  newText: string;
  replacedCount: number;
  matches: GrepLineMatch[];
  error?: string;
}

export interface CompiledGrepFileFilter {
  readonly pattern: string;
  readonly hasIncludePatterns: boolean;
  matchesFile(filenameOrPath: string): boolean;
  isFolderExcluded(folderNameOrPath: string): boolean;
}

function wildcardTokenToRegExp(token: string): RegExp | null {
  const regexStr =
    '^' +
    token
      .replace(/[.+^${}()|[\]\\]/g, '\\$&')
      .replace(/\*/g, '.*')
      .replace(/\?/g, '.') +
    '$';
  try {
    return new RegExp(regexStr, 'i');
  } catch {
    return null;
  }
}

/**
 * サクラエディタ Grep ファイルパターン文字列をトークン分割する（C09）。
 * セミコロン・カンマ・空白区切り、およびダブルクォートで囲まれた空白付きパターンに対応。
 */
function tokenizeGrepPattern(rawPattern: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < rawPattern.length; i++) {
    const ch = rawPattern[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
      continue;
    }
    if (!inQuotes && (ch === ';' || ch === ',' || ch === ' ' || ch === '\t')) {
      if (current.length > 0) {
        tokens.push(current);
        current = '';
      }
      continue;
    }
    current += ch;
  }
  if (current.length > 0) {
    tokens.push(current);
  }
  return tokens;
}

/**
 * Grep ファイル・フォルダーパターンを 1 回だけ解析・コンパイルして再利用する（C09 / P10）。
 * - `!パターン`: 除外ファイル指定（除外が優先）
 * - `#パターン`: 除外フォルダー指定（除外が優先）
 * - 通常パターン: 対象ファイル指定（省略時は全ファイル対象）
 */
export function compileGrepFileFilter(pattern: string): CompiledGrepFileFilter {
  const trimmed = (pattern || '').trim();
  const tokens = trimmed ? tokenizeGrepPattern(trimmed) : [];

  const includeRegexes: RegExp[] = [];
  const excludeFileRegexes: RegExp[] = [];
  const excludeFolderRegexes: RegExp[] = [];
  let matchAllIncluded = false;

  for (const token of tokens) {
    if (token.startsWith('!')) {
      const sub = token.slice(1).trim();
      if (sub) {
        const re = wildcardTokenToRegExp(sub);
        if (re) excludeFileRegexes.push(re);
      }
    } else if (token.startsWith('#')) {
      const sub = token.slice(1).trim();
      if (sub) {
        const re = wildcardTokenToRegExp(sub);
        if (re) excludeFolderRegexes.push(re);
      }
    } else if (token === '*' || token === '*.*') {
      matchAllIncluded = true;
    } else {
      const re = wildcardTokenToRegExp(token);
      if (re) includeRegexes.push(re);
    }
  }

  const hasIncludePatterns = !matchAllIncluded && includeRegexes.length > 0;

  const isFolderExcluded = (folderNameOrPath: string): boolean => {
    if (excludeFolderRegexes.length === 0) return false;
    const segments = folderNameOrPath.split(/[\\/]/).filter(Boolean);
    for (const seg of segments) {
      for (let i = 0; i < excludeFolderRegexes.length; i++) {
        if (excludeFolderRegexes[i].test(seg)) return true;
      }
    }
    return false;
  };

  const matchesFile = (filenameOrPath: string): boolean => {
    const parts = filenameOrPath.split(/[\\/]/).filter(Boolean);
    const baseName = parts.length > 0 ? parts[parts.length - 1] : filenameOrPath;

    // 親フォルダーが除外指定に一致する場合は除外優先
    if (excludeFolderRegexes.length > 0 && parts.length > 1) {
      for (let p = 0; p < parts.length - 1; p++) {
        for (let r = 0; r < excludeFolderRegexes.length; r++) {
          if (excludeFolderRegexes[r].test(parts[p])) return false;
        }
      }
    }

    // 除外ファイル指定が優先
    for (let i = 0; i < excludeFileRegexes.length; i++) {
      if (excludeFileRegexes[i].test(baseName)) return false;
    }

    if (!hasIncludePatterns) return true;

    for (let i = 0; i < includeRegexes.length; i++) {
      if (includeRegexes[i].test(baseName)) return true;
    }
    return false;
  };

  return {
    pattern: trimmed,
    hasIncludePatterns,
    matchesFile,
    isFolderExcluded,
  };
}

let cachedWildcardPattern: string | null = null;
let cachedWildcardFilter: CompiledGrepFileFilter | null = null;

/**
 * ファイル名パターン (例: "*.ts;*.tsx", "*.cpp *.h !*.gen.cpp #node_modules") に一致するか判定する
 */
export function matchesWildcardPattern(filename: string, pattern: string): boolean {
  const key = (pattern || '').trim();
  if (!key || key === '*.*' || key === '*') return true;
  if (cachedWildcardPattern !== key || !cachedWildcardFilter) {
    cachedWildcardPattern = key;
    cachedWildcardFilter = compileGrepFileFilter(key);
  }
  return cachedWildcardFilter.matchesFile(filename);
}

/**
 * 行配列に対して Grep 検索を実行する。
 * 'g' フラグを使わないステートレス RegExp で exec() するため lastIndex 持ち越しによる見落としが発生しない。
 */
export function searchLinesForGrep(
  lines: string[],
  options: SearchOptions,
  maxMatches: number = 2000
): { matches: GrepLineMatch[]; error?: string } {
  const { regex, error } = SearchEngine.buildRegexWithError(options, '');
  if (!regex) {
    return { matches: [], error };
  }

  const matches: GrepLineMatch[] = [];
  for (let i = 0; i < lines.length; i++) {
    const lineText = lines[i];
    const m = regex.exec(lineText);
    if (m && m.index !== undefined) {
      matches.push({
        line: i + 1,
        column: m.index + 1,
        lineText,
      });
      if (matches.length >= maxMatches) break;
    }
  }
  return { matches };
}

/**
 * 正規表現置換文字列中の $$, $&, $`, $', $1..$99, $<name> をキャプチャ引数から直接展開する。
 * matchStr に正規表現を再適用しないため、^ / $ / 先読み・後読みを含むパターンでも正確に動作する。
 */
function expandRegexReplacement(
  template: string,
  matchStr: string,
  captures: Array<string | undefined>,
  offset: number,
  wholeText: string,
  namedGroups?: Record<string, string | undefined>
): string {
  return template.replace(/\$(?:\$|&|`|'|<([^>]+)>|(\d{1,2}))/g, (token, groupName?: string, digits?: string) => {
    if (token === '$$') return '$';
    if (token === '$&') return matchStr;
    if (token === '$`') return wholeText.slice(0, offset);
    if (token === "$'") return wholeText.slice(offset + matchStr.length);
    if (groupName !== undefined) {
      if (namedGroups && Object.prototype.hasOwnProperty.call(namedGroups, groupName)) {
        return namedGroups[groupName] ?? '';
      }
      return '';
    }
    if (digits !== undefined) {
      const idx = parseInt(digits, 10);
      if (idx >= 1 && idx <= captures.length) {
        return captures[idx - 1] ?? '';
      }
      // 2桁でグループ数を超える場合、1桁目のみ有効グループなら1桁目＋2桁目文字として展開 (ECMA-262準拠)
      if (digits.length === 2) {
        const firstIdx = parseInt(digits[0], 10);
        if (firstIdx >= 1 && firstIdx <= captures.length) {
          return (captures[firstIdx - 1] ?? '') + digits[1];
        }
      }
      return token;
    }
    return token;
  });
}

/**
 * テキスト全体に対して Grep 置換を実行する（単語一致・大文字小文字・正規表現・ReDoS 検証すべて適用）
 */
export function replaceTextForGrep(
  text: string,
  options: SearchOptions,
  replaceText: string,
  maxMatches: number = 2000,
  wrapMode?: 'head' | 'tail'
): GrepReplaceTextResult {
  const { regex: lineRegex, error: lineErr } = SearchEngine.buildRegexWithError(options, '');
  if (!lineRegex) {
    return { newText: text, replacedCount: 0, matches: [], error: lineErr };
  }

  const { regex: globalRegex, error: globalErr } = SearchEngine.buildRegexWithError(options, 'gm');
  if (!globalRegex) {
    return { newText: text, replacedCount: 0, matches: [], error: globalErr };
  }

  const processedReplace = options.isRegex
    ? SearchEngine.processRegexReplaceText(replaceText)
    : replaceText;

  const lines = text.split(/\r\n|\r|\n/);
  const matches: GrepLineMatch[] = [];
  for (let i = 0; i < lines.length; i++) {
    const m = lineRegex.exec(lines[i]);
    if (m && m.index !== undefined) {
      matches.push({
        line: i + 1,
        column: m.index + 1,
        lineText: lines[i],
      });
      if (matches.length >= maxMatches) break;
    }
  }

  let replacedCount = 0;
  const newText = text.replace(globalRegex, (...args) => {
    replacedCount++;
    const matchStr = args[0] as string;
    let expanded: string;
    if (!options.isRegex) {
      expanded = processedReplace;
    } else {
      const lastArg = args[args.length - 1];
      const hasNamedGroups = typeof lastArg === 'object' && lastArg !== null;
      const namedGroups = hasNamedGroups ? (lastArg as Record<string, string | undefined>) : undefined;
      const wholeIdx = hasNamedGroups ? args.length - 2 : args.length - 1;
      const offsetIdx = wholeIdx - 1;
      const offset = args[offsetIdx] as number;
      const whole = args[wholeIdx] as string;
      const captures = args.slice(1, offsetIdx) as Array<string | undefined>;
      expanded = expandRegexReplacement(processedReplace, matchStr, captures, offset, whole, namedGroups);
    }
    if (wrapMode === 'head') return expanded + matchStr;
    if (wrapMode === 'tail') return matchStr + expanded;
    return expanded;
  });

  return { newText, replacedCount, matches };
}
