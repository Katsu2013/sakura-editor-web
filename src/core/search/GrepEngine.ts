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

  const { regex: globalRegex, error: globalErr } = SearchEngine.buildRegexWithError(options, 'g');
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
    // 正規表現の置換パターン ($1, $&, $$ 等) を標準仕様どおり適用
    const matchStr = args[0] as string;
    return matchStr.replace(lineRegex, processedReplace);
  });

  return { newText, replacedCount, matches };
}
