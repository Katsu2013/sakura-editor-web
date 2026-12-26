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

/**
 * ファイル名パターン (例: "*.ts;*.tsx", "readme.*", "*.*") に一致するか判定する
 */
export function matchesWildcardPattern(filename: string, pattern: string): boolean {
  const trimmed = (pattern || '').trim();
  if (!trimmed || trimmed === '*.*' || trimmed === '*') return true;

  // パスが含まれている場合はベース名で比較
  const baseName = filename.split(/[\\/]/).pop() || filename;
  const patterns = trimmed
    .split(/[;,]/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (patterns.length === 0) return true;

  return patterns.some((p) => {
    if (p === '*' || p === '*.*') return true;
    const regexStr =
      '^' +
      p
        .replace(/[.+^${}()|[\]\\]/g, '\\$&')
        .replace(/\*/g, '.*')
        .replace(/\?/g, '.') +
      '$';
    try {
      return new RegExp(regexStr, 'i').test(baseName);
    } catch {
      return false;
    }
  });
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
  maxMatches: number = 2000
): GrepReplaceTextResult {
  const { regex: lineRegex, error: lineErr } = SearchEngine.buildRegexWithError(options, '');
  if (!lineRegex) {
    return { newText: text, replacedCount: 0, matches: [], error: lineErr };
  }

  const { regex: globalRegex, error: globalErr } = SearchEngine.buildRegexWithError(options, 'gm');
  if (!globalRegex) {
    return { newText: text, replacedCount: 0, matches: [], error: globalErr };
  }

  let processedReplace = replaceText;
  if (options.isRegex) {
    processedReplace = processedReplace
      .replace(/\\n/g, '\n')
      .replace(/\\t/g, '\t')
      .replace(/\\r/g, '\r');
  }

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
    if (!options.isRegex) {
      return processedReplace;
    }
    const matchStr = args[0] as string;
    const lastArg = args[args.length - 1];
    const hasNamedGroups = typeof lastArg === 'object' && lastArg !== null;
    const namedGroups = hasNamedGroups ? (lastArg as Record<string, string | undefined>) : undefined;
    const wholeIdx = hasNamedGroups ? args.length - 2 : args.length - 1;
    const offsetIdx = wholeIdx - 1;
    const offset = args[offsetIdx] as number;
    const whole = args[wholeIdx] as string;
    const captures = args.slice(1, offsetIdx) as Array<string | undefined>;
    return expandRegexReplacement(processedReplace, matchStr, captures, offset, whole, namedGroups);
  });

  return { newText, replacedCount, matches };
}
