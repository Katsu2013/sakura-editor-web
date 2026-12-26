import type { TextBuffer } from '../buffer/TextBuffer';
import type { Position } from '../buffer/types';

export interface SearchOptions {
  query: string;
  isRegex: boolean;
  matchCase: boolean;
  matchWholeWord: boolean;
  wrapAround?: boolean; // 先頭(末尾)から再検索する
  notifyNotFound?: boolean; // 見つからないときに通知する
}

export interface SearchMatch {
  line: number;
  startCol: number;
  endLine?: number;
  endCol: number;
  matchedText: string;
  wrapped?: boolean; // 循環検索でマッチしたか
}

export interface GrepFileResult {
  fileName: string;
  filePath: string;
  line: number;
  column: number;
  lineText: string;
}

export const MAX_REGEX_PATTERN_LENGTH = 500;
export const MAX_REGEX_QUANTIFIER = 1000;

export interface RegexSafetyResult {
  safe: boolean;
  reason?: string;
}

export class SearchEngine {
  /**
   * 文字列を正規表現リテラルとして安全にエスケープする
   */
  public static escapeRegExp(text: string): string {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  /**
   * 壊滅的バックトラッキング (ReDoS) を引き起こしやすい正規表現パターンを静的に検出して拒否する
   */
  public static validateRegexSafety(pattern: string): RegexSafetyResult {
    if (pattern.length > MAX_REGEX_PATTERN_LENGTH) {
      return {
        safe: false,
        reason: `正規表現パターンが長すぎます（上限 ${MAX_REGEX_PATTERN_LENGTH} 文字）。`,
      };
    }

    let inCharClass = false;
    let escaped = false;
    let maxGroupDepth = 0;

    interface GroupFrame {
      hasUnboundedQuantifier: boolean;
      hasAlternation: boolean;
      branchStart: number;
      branches: string[];
      lastUnboundedAtom: string | null;
    }
    const groupStack: GroupFrame[] = [];
    let topLevelLastUnboundedAtom: string | null = null;

    const getLastUnboundedAtom = (): string | null =>
      groupStack.length > 0 ? groupStack[groupStack.length - 1].lastUnboundedAtom : topLevelLastUnboundedAtom;

    const setLastUnboundedAtom = (atom: string | null) => {
      if (groupStack.length > 0) {
        groupStack[groupStack.length - 1].lastUnboundedAtom = atom;
      } else {
        topLevelLastUnboundedAtom = atom;
      }
    };

    const atomsCanOverlap = (a: string, b: string, isTrailingDotWildcard = false): boolean => {
      if (a === b) return true;
      if (a === '.' || b === '.') {
        // 末尾の .* / .+ (例: \bTODO:\s+.*) は後続がなくバックトラックしないため許容する（.*.* は a === b で拒否済み）
        if (b === '.' && isTrailingDotWildcard) return false;
        return true;
      }
      // よく使われる重なり得る文字クラス shorthand
      if ((a === '\\w' && b === '\\d') || (a === '\\d' && b === '\\w')) return true;
      if (a.startsWith('[') && b.startsWith('[')) return true;
      if ((a === '\\w' || a === '\\d' || a === '\\s') && (b.startsWith('[') || b.length === 1)) {
        if (b.startsWith('[')) {
          if (a === '\\d') return /[0-9]|\\d|\\w/.test(b);
          if (a === '\\s') return /\s|\\s/.test(b);
          return true;
        }
        if (a === '\\w') return /\w/.test(b);
        if (a === '\\d') return /\d/.test(b);
        if (a === '\\s') return /\s/.test(b);
      }
      if ((b === '\\w' || b === '\\d' || b === '\\s') && (a.startsWith('[') || a.length === 1)) {
        if (a.startsWith('[')) {
          if (b === '\\d') return /[0-9]|\\d|\\w/.test(a);
          if (b === '\\s') return /\s|\\s/.test(a);
          return true;
        }
        if (b === '\\w') return /\w/.test(a);
        if (b === '\\d') return /\d/.test(a);
        if (b === '\\s') return /\s/.test(a);
      }
      return false;
    };

    const readQuantifierAt = (index: number): { endIndex: number; unbounded: boolean; repeats: boolean; tooLarge: boolean } | null => {
      const ch = pattern[index];
      if (ch === '+' || ch === '*') {
        let end = index + 1;
        if (pattern[end] === '?') end++;
        return { endIndex: end, unbounded: true, repeats: true, tooLarge: false };
      }
      if (ch === '{') {
        const rest = pattern.slice(index);
        const m = rest.match(/^\{(\d+)(?:,(\d*))?\}\??/);
        if (m) {
          const min = parseInt(m[1], 10);
          const hasComma = m[0].includes(',');
          const max = m[2] ? parseInt(m[2], 10) : hasComma ? Infinity : min;
          const tooLarge = min > MAX_REGEX_QUANTIFIER || (Number.isFinite(max) && max > MAX_REGEX_QUANTIFIER);
          const unbounded = max === Infinity || max - min > 1;
          const repeats = max > 1;
          return { endIndex: index + m[0].length, unbounded, repeats, tooLarge };
        }
      }
      return null;
    };

    for (let i = 0; i < pattern.length; i++) {
      const ch = pattern[i];
      if (escaped) {
        escaped = false;
        continue;
      }
      if (ch === '\\') {
        const next = pattern[i + 1];
        if (next !== undefined) {
          const atom = `\\${next}`;
          const isBackref = /[1-9]/.test(next);
          const q = readQuantifierAt(i + 2);
          if (q) {
            if (q.tooLarge) {
              return { safe: false, reason: `正規表現の繰り返し回数が大きすぎます（上限 ${MAX_REGEX_QUANTIFIER}）。` };
            }
            if (isBackref && q.repeats) {
              return {
                safe: false,
                reason: '後方参照に対する繰り返し（ReDoSリスク）が検出されたため実行を中止しました。',
              };
            }
            if (q.unbounded) {
              const prevAtom = getLastUnboundedAtom();
              if (prevAtom && atomsCanOverlap(prevAtom, atom)) {
                return {
                  safe: false,
                  reason: '重複しうる隣接量指定子（ReDoSリスク）が検出されたため実行を中止しました。',
                };
              }
              setLastUnboundedAtom(atom);
              if (groupStack.length > 0) {
                groupStack[groupStack.length - 1].hasUnboundedQuantifier = true;
              }
            } else {
              setLastUnboundedAtom(null);
            }
            i = q.endIndex - 1;
          } else {
            setLastUnboundedAtom(null);
            i++;
          }
        } else {
          escaped = true;
        }
        continue;
      }
      if (inCharClass) {
        if (ch === ']') inCharClass = false;
        continue;
      }
      if (ch === '[') {
        // 文字クラス全体を読み取って隣接量指定子判定に使う
        let end = i + 1;
        let clsEsc = false;
        while (end < pattern.length) {
          if (clsEsc) {
            clsEsc = false;
          } else if (pattern[end] === '\\') {
            clsEsc = true;
          } else if (pattern[end] === ']') {
            break;
          }
          end++;
        }
        if (end < pattern.length && pattern[end] === ']') {
          const atom = pattern.slice(i, end + 1);
          const q = readQuantifierAt(end + 1);
          if (q) {
            if (q.tooLarge) {
              return { safe: false, reason: `正規表現の繰り返し回数が大きすぎます（上限 ${MAX_REGEX_QUANTIFIER}）。` };
            }
            if (q.unbounded) {
              const prevAtom = getLastUnboundedAtom();
              if (prevAtom && atomsCanOverlap(prevAtom, atom)) {
                return {
                  safe: false,
                  reason: '重複しうる隣接量指定子（ReDoSリスク）が検出されたため実行を中止しました。',
                };
              }
              setLastUnboundedAtom(atom);
              if (groupStack.length > 0) {
                groupStack[groupStack.length - 1].hasUnboundedQuantifier = true;
              }
            } else {
              setLastUnboundedAtom(null);
            }
            i = q.endIndex - 1;
          } else {
            setLastUnboundedAtom(null);
            i = end;
          }
        } else {
          inCharClass = true;
        }
        continue;
      }
      if (ch === '(') {
        setLastUnboundedAtom(null);
        groupStack.push({
          hasUnboundedQuantifier: false,
          hasAlternation: false,
          branchStart: i + 1,
          branches: [],
          lastUnboundedAtom: null,
        });
        if (groupStack.length > maxGroupDepth) {
          maxGroupDepth = groupStack.length;
        }
        if (maxGroupDepth > 15) {
          return { safe: false, reason: '正規表現のグループネストが深すぎます。' };
        }
        continue;
      }
      if (ch === '|') {
        setLastUnboundedAtom(null);
        if (groupStack.length > 0) {
          const top = groupStack[groupStack.length - 1];
          top.hasAlternation = true;
          top.branches.push(pattern.slice(top.branchStart, i));
          top.branchStart = i + 1;
        }
        continue;
      }
      if (ch === ')') {
        const popped = groupStack.pop();
        if (popped) {
          popped.branches.push(pattern.slice(popped.branchStart, i));
          const q = readQuantifierAt(i + 1);
          if (q) {
            if (q.tooLarge) {
              return { safe: false, reason: `正規表現の繰り返し回数が大きすぎます（上限 ${MAX_REGEX_QUANTIFIER}）。` };
            }
            if (q.repeats && popped.hasUnboundedQuantifier) {
              return {
                safe: false,
                reason: 'ネストされた量指定子（ReDoSリスクのあるパターン）が検出されたため実行を中止しました。',
              };
            }
            // 重複・包含関係にある分岐に繰り返しが付くパターン (例: (a|aa)+, (a|a)+)
            if (q.repeats && popped.hasAlternation && popped.branches.length >= 2) {
              const cleaned = popped.branches.map((b) => b.replace(/^\?(?:[:=!]|<[=!])/, ''));
              for (let a = 0; a < cleaned.length; a++) {
                for (let b = a + 1; b < cleaned.length; b++) {
                  const ba = cleaned[a];
                  const bb = cleaned[b];
                  if (
                    ba.length > 0 &&
                    bb.length > 0 &&
                    /^[a-zA-Z0-9_]+$/.test(ba) &&
                    /^[a-zA-Z0-9_]+$/.test(bb) &&
                    (ba === bb || ba.startsWith(bb) || bb.startsWith(ba))
                  ) {
                    return {
                      safe: false,
                      reason: '曖昧な分岐と繰り返しの組み合わせ（ReDoSリスク）が検出されたため実行を中止しました。',
                    };
                  }
                }
              }
            }
            if (groupStack.length > 0 && (q.unbounded || popped.hasUnboundedQuantifier)) {
              groupStack[groupStack.length - 1].hasUnboundedQuantifier = true;
            }
            setLastUnboundedAtom(q.unbounded ? '.' : null);
            i = q.endIndex - 1;
          } else {
            if (popped.hasUnboundedQuantifier && groupStack.length > 0) {
              groupStack[groupStack.length - 1].hasUnboundedQuantifier = true;
            }
            setLastUnboundedAtom(null);
          }
        }
        continue;
      }

      // 通常文字アトム (例: a*a*a*b, .*.*a)
      const qNext = readQuantifierAt(i + 1);
      if (qNext) {
        if (qNext.tooLarge) {
          return { safe: false, reason: `正規表現の繰り返し回数が大きすぎます（上限 ${MAX_REGEX_QUANTIFIER}）。` };
        }
        if (qNext.unbounded) {
          const prevAtom = getLastUnboundedAtom();
          const restAfter = pattern.slice(qNext.endIndex);
          const isTrailingDot = ch === '.' && (restAfter === '' || restAfter === '$');
          if (prevAtom && atomsCanOverlap(prevAtom, ch, isTrailingDot)) {
            return {
              safe: false,
              reason: '重複しうる隣接量指定子（ReDoSリスク）が検出されたため実行を中止しました。',
            };
          }
          setLastUnboundedAtom(ch);
          if (groupStack.length > 0) {
            groupStack[groupStack.length - 1].hasUnboundedQuantifier = true;
          }
        } else {
          setLastUnboundedAtom(null);
        }
        i = qNext.endIndex - 1;
        continue;
      }

      const q = readQuantifierAt(i);
      if (q) {
        if (q.tooLarge) {
          return { safe: false, reason: `正規表現の繰り返し回数が大きすぎます（上限 ${MAX_REGEX_QUANTIFIER}）。` };
        }
        if (q.unbounded && groupStack.length > 0) {
          groupStack[groupStack.length - 1].hasUnboundedQuantifier = true;
        }
        i = q.endIndex - 1;
      } else if (ch !== '?') {
        setLastUnboundedAtom(null);
      }
    }

    return { safe: true };
  }

  /**
   * 現在のバッファ内を前方検索
   */
  public static findNext(
    buffer: TextBuffer,
    options: SearchOptions,
    fromPos: Position,
    wrapAround: boolean = true
  ): SearchMatch | null {
    if (!options.query) return null;
    const shouldWrap = options.wrapAround !== undefined ? options.wrapAround : wrapAround;

    const isMultiLine = options.query.includes('\n') || (options.isRegex && (options.query.includes('\\n') || options.query.includes('\\r') || options.query.includes('\\R')));
    if (isMultiLine) {
      return this.findNextMultiLine(buffer, options, fromPos, shouldWrap);
    }

    const lineCount = buffer.getLineCount();
    const regex = this.buildRegex(options);
    if (!regex) return null;

    // 現在行のカーソル以降を検索
    const currentLine = buffer.getLine(fromPos.line);
    const afterText = currentLine.substring(fromPos.column);
    const mFirst = afterText.match(regex);
    if (mFirst && mFirst.index !== undefined) {
      const matchStart = fromPos.column + mFirst.index;
      return {
        line: fromPos.line,
        startCol: matchStart,
        endCol: matchStart + mFirst[0].length,
        matchedText: mFirst[0],
      };
    }

    // 次の行から文末まで
    for (let l = fromPos.line + 1; l < lineCount; l++) {
      const lineText = buffer.getLine(l);
      const m = lineText.match(regex);
      if (m && m.index !== undefined) {
        return {
          line: l,
          startCol: m.index,
          endCol: m.index + m[0].length,
          matchedText: m[0],
        };
      }
    }

    if (!shouldWrap) return null;

    // ループして先頭行から現在位置まで
    for (let l = 0; l <= fromPos.line; l++) {
      const lineText = buffer.getLine(l);
      const maxCol = l === fromPos.line ? fromPos.column : lineText.length;
      const sub = lineText.substring(0, maxCol);
      const m = sub.match(regex);
      if (m && m.index !== undefined) {
        return {
          line: l,
          startCol: m.index,
          endCol: m.index + m[0].length,
          matchedText: m[0],
          wrapped: true,
        };
      }
    }

    return null;
  }

  /**
   * 後方検索
   */
  public static findPrevious(
    buffer: TextBuffer,
    options: SearchOptions,
    fromPos: Position,
    wrapAround: boolean = true
  ): SearchMatch | null {
    if (!options.query) return null;
    const shouldWrap = options.wrapAround !== undefined ? options.wrapAround : wrapAround;

    const isMultiLine = options.query.includes('\n') || (options.isRegex && (options.query.includes('\\n') || options.query.includes('\\r') || options.query.includes('\\R')));
    if (isMultiLine) {
      return this.findPreviousMultiLine(buffer, options, fromPos, shouldWrap);
    }

    const regex = this.buildRegex(options, 'g');
    if (!regex) return null;

    const lineCount = buffer.getLineCount();

    /**
     * 行全体に対して exec ループを回し、開始位置・終端位置条件を満たす最後の 1 件だけを返す。
     * (substring 切り出しによる ^ / $ アンカー誤マッチおよび matchAll 配列割り当てを排除)
     */
    const findLastInLine = (
      lineText: string,
      minStart: number,
      maxEnd: number
    ): { start: number; end: number; text: string } | null => {
      regex.lastIndex = 0;
      let lastHit: { start: number; end: number; text: string } | null = null;
      let m: RegExpExecArray | null;
      while ((m = regex.exec(lineText)) !== null) {
        const start = m.index;
        const end = start + m[0].length;
        if (start >= minStart && end <= maxEnd) {
          lastHit = { start, end, text: m[0] };
        }
        if (start > maxEnd) break;
        if (m[0].length === 0) {
          if (regex.lastIndex >= lineText.length) break;
          regex.lastIndex++;
        }
      }
      return lastHit;
    };

    // 現在行のカーソル以前
    const currentLine = buffer.getLine(fromPos.line);
    const hitBefore = findLastInLine(currentLine, 0, fromPos.column);
    if (hitBefore) {
      return {
        line: fromPos.line,
        startCol: hitBefore.start,
        endCol: hitBefore.end,
        matchedText: hitBefore.text,
      };
    }

    // 前の行から先頭まで
    for (let l = fromPos.line - 1; l >= 0; l--) {
      const lineText = buffer.getLine(l);
      const hit = findLastInLine(lineText, 0, lineText.length);
      if (hit) {
        return {
          line: l,
          startCol: hit.start,
          endCol: hit.end,
          matchedText: hit.text,
        };
      }
    }

    if (!shouldWrap) return null;

    // 末尾から現在行までループ（現在行でも元テキスト全体に対して判定し ^ 誤マッチを防止）
    for (let l = lineCount - 1; l >= fromPos.line; l--) {
      const lineText = buffer.getLine(l);
      const minCol = l === fromPos.line ? fromPos.column : 0;
      const hit = findLastInLine(lineText, minCol, lineText.length);
      if (hit) {
        return {
          line: l,
          startCol: hit.start,
          endCol: hit.end,
          matchedText: hit.text,
          wrapped: true,
        };
      }
    }

    return null;
  }

  /**
   * オフセット位置とマッチ文字列から SearchMatch を生成（複数行マッチの endLine/endCol 対応）
   */
  private static offsetToMatch(
    buffer: TextBuffer,
    matchOffset: number,
    matchedText: string,
    wrapped?: boolean
  ): SearchMatch | null {
    const lineCount = buffer.getLineCount();
    let curOffset = 0;
    let startLine = -1;
    let startCol = -1;

    for (let l = 0; l < lineCount; l++) {
      const lineLen = buffer.getLine(l).length;
      const endingLen = buffer.getLineEnding(l) === 'CRLF' ? 2 : 1;
      const nextOffset = curOffset + lineLen + endingLen;

      if (startLine === -1 && matchOffset >= curOffset && matchOffset <= curOffset + lineLen) {
        startLine = l;
        startCol = matchOffset - curOffset;
        break;
      }
      curOffset = nextOffset;
    }

    if (startLine === -1) return null;

    const matchLines = matchedText.split(/\r\n|\r|\n/);
    const endLine = startLine + matchLines.length - 1;
    const endCol =
      matchLines.length === 1
        ? startCol + matchedText.length
        : matchLines[matchLines.length - 1].length;

    return {
      line: startLine,
      startCol,
      endLine,
      endCol,
      matchedText,
      wrapped,
    };
  }

  /**
   * 複数行にまたがる前方検索
   */
  private static findNextMultiLine(
    buffer: TextBuffer,
    options: SearchOptions,
    fromPos: Position,
    wrapAround: boolean
  ): SearchMatch | null {
    const fullText = buffer.getText();
    const regex = this.buildRegex(options);
    if (!regex) return null;

    // fromPos のオフセットを計算
    let fromOffset = 0;
    const lineCount = buffer.getLineCount();
    for (let l = 0; l < fromPos.line && l < lineCount; l++) {
      const lineEndingLen = buffer.getLineEnding(l) === 'CRLF' ? 2 : 1;
      fromOffset += buffer.getLine(l).length + lineEndingLen;
    }
    fromOffset += fromPos.column;

    // fromOffset 以降を検索
    const afterText = fullText.substring(fromOffset);
    const m = afterText.match(regex);
    let matchOffset = -1;
    let matchedText = '';
    let isWrapped = false;

    if (m && m.index !== undefined) {
      matchOffset = fromOffset + m.index;
      matchedText = m[0];
    } else if (wrapAround) {
      const beforeText = fullText.substring(0, fromOffset);
      const mWrap = beforeText.match(regex);
      if (mWrap && mWrap.index !== undefined) {
        matchOffset = mWrap.index;
        matchedText = mWrap[0];
        isWrapped = true;
      }
    }

    if (matchOffset < 0) return null;

    return this.offsetToMatch(buffer, matchOffset, matchedText, isWrapped);
  }

  /**
   * 複数行にまたがる後方検索
   */
  private static findPreviousMultiLine(
    buffer: TextBuffer,
    options: SearchOptions,
    fromPos: Position,
    wrapAround: boolean
  ): SearchMatch | null {
    const fullText = buffer.getText();
    const regex = this.buildRegex(options, 'g');
    if (!regex) return null;

    // fromPos のオフセットを計算
    let fromOffset = 0;
    const lineCount = buffer.getLineCount();
    for (let l = 0; l < fromPos.line && l < lineCount; l++) {
      const lineEndingLen = buffer.getLineEnding(l) === 'CRLF' ? 2 : 1;
      fromOffset += buffer.getLine(l).length + lineEndingLen;
    }
    fromOffset += fromPos.column;

    const matches = [...fullText.matchAll(regex)];
    let targetMatch: RegExpExecArray | null = null;
    let isWrapped = false;
    for (const m of matches) {
      if (m.index !== undefined && m.index < fromOffset) {
        targetMatch = m;
      }
    }

    if (!targetMatch && wrapAround && matches.length > 0) {
      targetMatch = matches[matches.length - 1];
      isWrapped = true;
    }

    if (!targetMatch || targetMatch.index === undefined) return null;

    return this.offsetToMatch(buffer, targetMatch.index, targetMatch[0], isWrapped);
  }

  /**
   * テキスト全体の一括置換（巻き戻りや無限ループのない安全な単一パス実行）
   */
  public static replaceAll(
    buffer: TextBuffer,
    options: SearchOptions,
    replaceText: string
  ): number {
    if (!options.query) return 0;

    let processedReplaceText = replaceText;
    if (options.isRegex) {
      processedReplaceText = processedReplaceText
        .replace(/\\n/g, '\n')
        .replace(/\\t/g, '\t')
        .replace(/\\r/g, '\r');
    }

    const isMultiLine =
      options.query.includes('\n') ||
      processedReplaceText.includes('\n') ||
      processedReplaceText.includes('\r') ||
      (options.isRegex && (options.query.includes('\\n') || options.query.includes('\\r') || options.query.includes('\\R')));

    const regex = this.buildRegex(options, 'g');
    if (!regex) return 0;

    if (isMultiLine) {
      const fullText = buffer.getText();
      regex.lastIndex = 0;
      const matches = fullText.match(regex);
      if (!matches || matches.length === 0) return 0;
      regex.lastIndex = 0;
      const newText = fullText.replace(regex, processedReplaceText);
      buffer.setText(newText);
      return matches.length;
    }

    let totalCount = 0;
    const lineCount = buffer.getLineCount();
    for (let l = 0; l < lineCount; l++) {
      const lineText = buffer.getLine(l);
      regex.lastIndex = 0;
      const matches = lineText.match(regex);
      if (matches && matches.length > 0) {
        totalCount += matches.length;
        regex.lastIndex = 0;
        const newLineText = lineText.replace(regex, processedReplaceText);
        buffer.replaceLine(l, newLineText);
      }
    }
    return totalCount;
  }

  /**
   * 全マッチの取得（画面ハイライト用）
   */
  public static findAllInLine(
    lineText: string,
    options: SearchOptions
  ): { startCol: number; endCol: number }[] {
    if (!options.query) return [];
    const regex = this.buildRegex(options, 'g');
    if (!regex) return [];

    const results: { startCol: number; endCol: number }[] = [];
    const matches = [...lineText.matchAll(regex)];
    for (const m of matches) {
      if (m.index !== undefined && m[0].length > 0) {
        results.push({
          startCol: m.index,
          endCol: m.index + m[0].length,
        });
      }
    }
    return results;
  }

  /**
   * テキスト全体からマッチ数をカウント
   */
  public static countMatches(text: string, options: SearchOptions): number {
    if (!options.query) return 0;
    const regex = this.buildRegex(options, 'g');
    if (!regex) return 0;
    const matches = text.match(regex);
    return matches ? matches.length : 0;
  }

  public static buildRegexWithError(
    options: SearchOptions,
    flags: string = ''
  ): { regex: RegExp | null; error?: string } {
    const { query, isRegex, matchCase, matchWholeWord } = options;
    if (!query) return { regex: null };

    if (isRegex) {
      const safety = this.validateRegexSafety(query);
      if (!safety.safe) {
        return { regex: null, error: safety.reason };
      }
    }

    let flagStr = flags;
    if (!matchCase && !flagStr.includes('i')) {
      flagStr += 'i';
    }

    try {
      let pattern = isRegex
        ? query.replace(/\\R/g, '(?:\\r\\n|\\r|\\n)')
        : this.escapeRegExp(query);
      if (matchWholeWord) {
        pattern = `\\b${pattern}\\b`;
      }
      return { regex: new RegExp(pattern, flagStr) };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return { regex: null, error: `無効な正規表現です: ${msg}` };
    }
  }

  public static buildRegex(options: SearchOptions, flags: string = ''): RegExp | null {
    return this.buildRegexWithError(options, flags).regex;
  }
}
