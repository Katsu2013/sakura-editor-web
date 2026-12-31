import type { TextBuffer } from '../buffer/TextBuffer';
import { lineEndingLength, lineEndingToString, type Position } from '../buffer/types';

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

    const parseSimpleClass = (atom: string): {
      negated: boolean;
      body: string;
      hasDigit: boolean;
      hasLower: boolean;
      hasUpper: boolean;
      hasUnderscore: boolean;
      hasSpace: boolean;
      hasOther: boolean;
    } | null => {
      if (!atom.startsWith('[') || !atom.endsWith(']')) return null;
      let body = atom.slice(1, -1);
      const negated = body.startsWith('^');
      if (negated) body = body.slice(1);
      if (!body) return null;
      let hasDigit = false;
      let hasLower = false;
      let hasUpper = false;
      let hasUnderscore = false;
      let hasSpace = false;
      let hasOther = false;
      for (let k = 0; k < body.length; k++) {
        if (body[k] === '\\' && k + 1 < body.length) {
          const esc = body[k + 1];
          k++;
          if (esc === 'd') hasDigit = true;
          else if (esc === 's') hasSpace = true;
          else if (esc === 'w') {
            hasDigit = true;
            hasLower = true;
            hasUpper = true;
            hasUnderscore = true;
          } else if (esc === 'D' || esc === 'S' || esc === 'W') return null;
          else if (esc === 't' || esc === 'r' || esc === 'n' || esc === 'f' || esc === 'v') hasSpace = true;
          else if (esc >= '0' && esc <= '9') hasDigit = true;
          else if (esc >= 'a' && esc <= 'z') hasLower = true;
          else if (esc >= 'A' && esc <= 'Z') hasUpper = true;
          else if (esc === '_') hasUnderscore = true;
          else hasOther = true;
          continue;
        }
        if (k + 2 < body.length && body[k + 1] === '-' && body[k + 2] !== '\\') {
          const cStart = body.charCodeAt(k);
          const cEnd = body.charCodeAt(k + 2);
          k += 2;
          if (cStart > cEnd) return null;
          if (cStart <= 57 && cEnd >= 48) hasDigit = true;
          if (cStart <= 122 && cEnd >= 97) hasLower = true;
          if (cStart <= 90 && cEnd >= 65) hasUpper = true;
          if (cStart <= 95 && cEnd >= 95) hasUnderscore = true;
          if (cStart <= 32 && cEnd >= 32) hasSpace = true;
          if (
            cStart < 32 ||
            (cStart > 32 && cStart < 48) ||
            (cEnd > 57 && cStart < 65) ||
            (cEnd > 90 && cStart < 95) ||
            (cEnd > 95 && cStart < 97) ||
            cEnd > 122
          ) {
            hasOther = true;
          }
          continue;
        }
        const ch = body[k];
        if (ch >= '0' && ch <= '9') hasDigit = true;
        else if (ch >= 'a' && ch <= 'z') hasLower = true;
        else if (ch >= 'A' && ch <= 'Z') hasUpper = true;
        else if (ch === '_') hasUnderscore = true;
        else if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') hasSpace = true;
        else hasOther = true;
      }
      return { negated, body, hasDigit, hasLower, hasUpper, hasUnderscore, hasSpace, hasOther };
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
      if (a.startsWith('[') && b.startsWith('[')) {
        const ca = parseSimpleClass(a);
        const cb = parseSimpleClass(b);
        if (ca && cb) {
          if (ca.negated !== cb.negated) {
            if (ca.body === cb.body) return false;
            return true;
          }
          if (!ca.negated && !cb.negated) {
            return (
              (ca.hasDigit && cb.hasDigit) ||
              (ca.hasLower && cb.hasLower) ||
              (ca.hasUpper && cb.hasUpper) ||
              (ca.hasUnderscore && cb.hasUnderscore) ||
              (ca.hasSpace && cb.hasSpace) ||
              (ca.hasOther && cb.hasOther)
            );
          }
        }
        return true;
      }
      if ((a === '\\w' || a === '\\d' || a === '\\s') && (b.startsWith('[') || b.length === 1)) {
        if (b.startsWith('[')) {
          const cb = parseSimpleClass(b);
          if (cb && cb.negated) {
            if (a === '\\s' && cb.body === '\\s') return false;
            if (a === '\\d' && cb.body === '\\d') return false;
            if (a === '\\w' && cb.body === '\\w') return false;
          }
          if (a === '\\d') return cb && !cb.negated ? cb.hasDigit : /[0-9]|\\d|\\w/.test(b);
          if (a === '\\s') return cb && !cb.negated ? cb.hasSpace : /\s|\\s/.test(b);
          if (a === '\\w') return cb && !cb.negated ? cb.hasDigit || cb.hasLower || cb.hasUpper || cb.hasUnderscore : true;
          return true;
        }
        if (a === '\\w') return /\w/.test(b);
        if (a === '\\d') return /\d/.test(b);
        if (a === '\\s') return /\s/.test(b);
      }
      if ((b === '\\w' || b === '\\d' || b === '\\s') && (a.startsWith('[') || a.length === 1)) {
        if (a.startsWith('[')) {
          const ca = parseSimpleClass(a);
          if (ca && ca.negated) {
            if (b === '\\s' && ca.body === '\\s') return false;
            if (b === '\\d' && ca.body === '\\d') return false;
            if (b === '\\w' && ca.body === '\\w') return false;
          }
          if (b === '\\d') return ca && !ca.negated ? ca.hasDigit : /[0-9]|\\d|\\w/.test(a);
          if (b === '\\s') return ca && !ca.negated ? ca.hasSpace : /\s|\\s/.test(a);
          if (b === '\\w') return ca && !ca.negated ? ca.hasDigit || ca.hasLower || ca.hasUpper || ca.hasUnderscore : true;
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

    const isMultiLine =
      options.query.includes('\n') ||
      options.query.includes('\r') ||
      (options.isRegex && (options.query.includes('\\n') || options.query.includes('\\r') || options.query.includes('\\R')));
    if (isMultiLine) {
      return this.findNextMultiLine(buffer, options, fromPos, shouldWrap);
    }

    const lineCount = buffer.getLineCount();
    const regex = this.buildRegex(options, 'g');
    if (!regex) return null;

    /**
     * 元行全体に対して RegExp.lastIndex を検索起点にして exec を回し、
     * 開始位置条件 [minStart, maxStartExclusive) を満たす最初の 1 件を返す。
     * (substring 切り出しによる ^ / $ アンカー誤マッチ、後読み (?<=...) の欠落、
     * 重なる候補の見落とし、循環時のカーソルまたぎ見落としを防止)
     */
    const findFirstInLine = (
      lineText: string,
      minStart: number,
      maxStartExclusive: number
    ): { start: number; end: number; text: string } | null => {
      const startIndex = Math.max(0, minStart);
      if (startIndex > lineText.length || startIndex >= maxStartExclusive) {
        return null;
      }
      regex.lastIndex = startIndex;
      let m: RegExpExecArray | null;
      while ((m = regex.exec(lineText)) !== null) {
        const start = m.index;
        const end = start + m[0].length;
        if (start >= maxStartExclusive) break;
        if (start >= startIndex) {
          return { start, end, text: m[0] };
        }
        if (m[0].length === 0) {
          if (regex.lastIndex >= lineText.length) break;
          regex.lastIndex++;
        }
      }
      return null;
    };

    // 現在行のカーソル以降を検索（元行全体に対して判定）
    const currentLine = buffer.getLine(fromPos.line);
    const hitAfter = findFirstInLine(currentLine, fromPos.column, currentLine.length + 1);
    if (hitAfter) {
      return {
        line: fromPos.line,
        startCol: hitAfter.start,
        endCol: hitAfter.end,
        matchedText: hitAfter.text,
      };
    }

    // 次の行から文末まで
    for (let l = fromPos.line + 1; l < lineCount; l++) {
      const lineText = buffer.getLine(l);
      const hit = findFirstInLine(lineText, 0, lineText.length + 1);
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

    // ループして先頭行から現在位置より前まで（現在行でも元行全体に対して判定し $ 誤マッチを防止）
    for (let l = 0; l <= fromPos.line; l++) {
      const lineText = buffer.getLine(l);
      const maxStartExclusive = l === fromPos.line ? fromPos.column : lineText.length + 1;
      const hit = findFirstInLine(lineText, 0, maxStartExclusive);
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

    const isMultiLine =
      options.query.includes('\n') ||
      options.query.includes('\r') ||
      (options.isRegex && (options.query.includes('\\n') || options.query.includes('\\r') || options.query.includes('\\R')));
    if (isMultiLine) {
      return this.findPreviousMultiLine(buffer, options, fromPos, shouldWrap);
    }

    const regex = this.buildRegex(options, 'g');
    if (!regex) return null;

    const lineCount = buffer.getLineCount();

    /**
     * 行全体に対して minStart を RegExp.lastIndex として exec ループを回し、
     * 開始位置・終端位置条件を満たす最後の 1 件だけを返す。
     * (substring 切り出しによる ^ / $ アンカー誤マッチ、折り返し時の重なり見落とし、
     * および matchAll 配列割り当てを排除)
     */
    const findLastInLine = (
      lineText: string,
      minStart: number,
      maxEnd: number
    ): { start: number; end: number; text: string } | null => {
      const startIndex = Math.max(0, minStart);
      if (startIndex > lineText.length || startIndex > maxEnd) {
        return null;
      }
      regex.lastIndex = startIndex;
      let lastHit: { start: number; end: number; text: string } | null = null;
      let m: RegExpExecArray | null;
      while ((m = regex.exec(lineText)) !== null) {
        const start = m.index;
        const end = start + m[0].length;
        if (start >= startIndex && end <= maxEnd) {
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
      const endingLen = lineEndingLength(buffer.getLineEnding(l));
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
    const regex = this.buildRegex(options, 'gm');
    if (!regex) return null;

    // fromPos のオフセットを計算（フリーカーソル等の行長超過をクランプ）
    let fromOffset = 0;
    const lineCount = buffer.getLineCount();
    const clampedLine = Math.max(0, Math.min(fromPos.line, Math.max(0, lineCount - 1)));
    for (let l = 0; l < clampedLine; l++) {
      const lineEndingLen = lineEndingLength(buffer.getLineEnding(l));
      fromOffset += buffer.getLine(l).length + lineEndingLen;
    }
    const clampedCol = Math.max(0, Math.min(fromPos.column, buffer.getLine(clampedLine).length));
    fromOffset += clampedCol;

    // 元テキスト全体に対して RegExp.lastIndex を検索起点にして前方検索
    // (substring 切り出しによる ^ / (?<=...) の誤判定および重なる候補の見落としを防ぐ)
    const searchStart = Math.max(0, fromOffset);
    if (searchStart <= fullText.length) {
      regex.lastIndex = searchStart;
      const hitAfter = regex.exec(fullText);
      if (hitAfter) {
        return this.offsetToMatch(buffer, hitAfter.index, hitAfter[0], false);
      }
    }

    if (!wrapAround) return null;

    // 循環検索時のみ先頭から起点より前に開始する一致を別に探す（元テキスト全体に対して判定し $ 誤マッチを防止）
    const maxStartExclusive = Math.max(0, Math.min(fromOffset, fullText.length));
    if (maxStartExclusive > 0) {
      regex.lastIndex = 0;
      const hitBefore = regex.exec(fullText);
      if (hitBefore && hitBefore.index < maxStartExclusive) {
        return this.offsetToMatch(buffer, hitBefore.index, hitBefore[0], true);
      }
    }

    return null;
  }

  /**
   * 複数行にまたがる後方検索（P06: 全一致配列を作らず逐次走査、'gm' で行頭/行末アンカー対応）
   */
  private static findPreviousMultiLine(
    buffer: TextBuffer,
    options: SearchOptions,
    fromPos: Position,
    wrapAround: boolean
  ): SearchMatch | null {
    const fullText = buffer.getText();
    const regex = this.buildRegex(options, 'gm');
    if (!regex) return null;

    // fromPos のオフセットを計算（行長超過をクランプ）
    let fromOffset = 0;
    const lineCount = buffer.getLineCount();
    const clampedLine = Math.max(0, Math.min(fromPos.line, Math.max(0, lineCount - 1)));
    for (let l = 0; l < clampedLine; l++) {
      const lineEndingLen = lineEndingLength(buffer.getLineEnding(l));
      fromOffset += buffer.getLine(l).length + lineEndingLen;
    }
    const clampedCol = Math.max(0, Math.min(fromPos.column, buffer.getLine(clampedLine).length));
    fromOffset += clampedCol;

    let lastBefore: { index: number; text: string } | null = null;
    let lastOverall: { index: number; text: string } | null = null;
    regex.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(fullText)) !== null) {
      const hit = { index: m.index, text: m[0] };
      lastOverall = hit;
      if (m.index + m[0].length <= fromOffset) {
        lastBefore = hit;
      } else if (!wrapAround) {
        break;
      }
      if (m[0].length === 0) {
        if (regex.lastIndex >= fullText.length) break;
        regex.lastIndex++;
      }
    }

    if (lastBefore) {
      return this.offsetToMatch(buffer, lastBefore.index, lastBefore.text, false);
    }

    if (!wrapAround) return null;

    // 循環時、fromOffset 以降で直前の一致と重なる候補も取りこぼさないよう fromOffset 起点も確認
    let lastAfterOrAt: { index: number; text: string } | null = null;
    if (fromOffset <= fullText.length) {
      regex.lastIndex = fromOffset;
      let m2: RegExpExecArray | null;
      while ((m2 = regex.exec(fullText)) !== null) {
        lastAfterOrAt = { index: m2.index, text: m2[0] };
        if (m2[0].length === 0) {
          if (regex.lastIndex >= fullText.length) break;
          regex.lastIndex++;
        }
      }
    }

    const wrappedHit = lastAfterOrAt ?? lastOverall;
    if (!wrappedHit) return null;
    return this.offsetToMatch(buffer, wrappedHit.index, wrappedHit.text, true);
  }

  /**
   * 正規表現置換文字列のサクラエディタ互換エスケープ (\n, \t, \r, \1..\9, $0, \$, \\) を
   * JavaScript String.prototype.replace 置換テンプレートへ単一パス変換する
   */
  public static processRegexReplaceText(replaceText: string, eolStr: string = '\n'): string {
    let out = '';
    for (let i = 0; i < replaceText.length; i++) {
      const ch = replaceText[i];
      if (ch === '\\' && i + 1 < replaceText.length) {
        const next = replaceText[i + 1];
        if (next === 'n') {
          out += eolStr;
          i++;
          continue;
        }
        if (next === 't') {
          out += '\t';
          i++;
          continue;
        }
        if (next === 'r') {
          out += '\r';
          i++;
          continue;
        }
        if (next >= '1' && next <= '9') {
          out += `$${next}`;
          i++;
          continue;
        }
        if (next === '$') {
          out += '$$';
          i++;
          continue;
        }
        if (next === '\\') {
          out += '\\';
          i++;
          continue;
        }
      } else if (ch === '$' && i + 1 < replaceText.length) {
        const next = replaceText[i + 1];
        if (next === '$') {
          out += '$$';
          i++;
          continue;
        }
        if (next === '0') {
          out += '$&';
          i++;
          continue;
        }
      }
      out += ch;
    }
    return out;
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

    const docEol =
      typeof buffer.getDefaultLineEnding === 'function' ? buffer.getDefaultLineEnding() : 'LF';
    const eolStr = lineEndingToString(docEol);
    const processedReplaceText = options.isRegex
      ? this.processRegexReplaceText(replaceText, eolStr)
      : replaceText;

    const isMultiLine =
      options.query.includes('\n') ||
      options.query.includes('\r') ||
      processedReplaceText.includes('\n') ||
      processedReplaceText.includes('\r') ||
      (options.isRegex && (options.query.includes('\\n') || options.query.includes('\\r') || options.query.includes('\\R')));

    const regex = this.buildRegex(options, isMultiLine ? 'gm' : 'g');
    if (!regex) return 0;

    const applyRegexTemplate = (template: string, args: unknown[]): string => {
      const match = String(args[0] ?? '');
      const lastArg = args[args.length - 1];
      const hasNamedGroups = typeof lastArg === 'object' && lastArg !== null;
      const fullStr = String(args[args.length - (hasNamedGroups ? 2 : 1)] ?? '');
      const offset = Number(args[args.length - (hasNamedGroups ? 3 : 2)] ?? 0);
      const captures = args.slice(1, args.length - (hasNamedGroups ? 3 : 2));
      return template.replace(/\$\$|\$&|\$`|\$'|\$(\d{1,2})/g, (tok, d) => {
        if (tok === '$$') return '$';
        if (tok === '$&') return match;
        if (tok === '$`') return fullStr.slice(0, offset);
        if (tok === "$'") return fullStr.slice(offset + match.length);
        const idx = parseInt(d, 10);
        if (idx >= 1 && idx <= captures.length) {
          return captures[idx - 1] !== undefined ? String(captures[idx - 1]) : '';
        }
        return tok;
      });
    };

    if (isMultiLine) {
      const fullText = buffer.getText();
      regex.lastIndex = 0;
      let count = 0;
      const newText = options.isRegex
        ? fullText.replace(regex, (...args) => {
            count++;
            return applyRegexTemplate(processedReplaceText, args);
          })
        : fullText.replace(regex, () => {
            count++;
            return processedReplaceText;
          });
      if (count === 0) return 0;
      buffer.setText(newText);
      return count;
    }

    let totalCount = 0;
    const lineCount = buffer.getLineCount();
    for (let l = 0; l < lineCount; l++) {
      const lineText = buffer.getLine(l);
      regex.lastIndex = 0;
      let lineCountMatches = 0;
      const newLineText = options.isRegex
        ? lineText.replace(regex, (...args) => {
            lineCountMatches++;
            return applyRegexTemplate(processedReplaceText, args);
          })
        : lineText.replace(regex, () => {
            lineCountMatches++;
            return processedReplaceText;
          });
      if (lineCountMatches > 0) {
        totalCount += lineCountMatches;
        buffer.replaceLine(l, newLineText);
      }
    }
    return totalCount;
  }

  /**
   * コンパイル済み正規表現で行内の全一致を返す（ループ外の再利用向け・ゼロ長一致ガード付）
   */
  public static findAllInLineWithRegex(
    lineText: string,
    compiledRegex: RegExp
  ): Array<{ startCol: number; endCol: number; matchText: string }> {
    const regex = compiledRegex.global
      ? compiledRegex
      : new RegExp(compiledRegex.source, `${compiledRegex.flags}g`);
    const results: Array<{ startCol: number; endCol: number; matchText: string }> = [];
    regex.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(lineText)) !== null) {
      if (m[0].length > 0) {
        results.push({
          startCol: m.index,
          endCol: m.index + m[0].length,
          matchText: m[0],
        });
      } else {
        if (regex.lastIndex >= lineText.length) break;
        regex.lastIndex++;
      }
    }
    return results;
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
   * テキスト全体からマッチ数をカウント（P06: 全一致配列を確保せず逐次カウント）
   */
  public static countMatches(text: string, options: SearchOptions): number {
    if (!options.query) return 0;
    const regex = this.buildRegex(options, 'gm');
    if (!regex) return 0;
    let count = 0;
    regex.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(text)) !== null) {
      count++;
      if (m[0].length === 0) {
        if (regex.lastIndex >= text.length) break;
        regex.lastIndex++;
      }
    }
    return count;
  }

  /**
   * TextBuffer から直接マッチ数をカウント（単一行検索時は全文連結を回避）
   */
  public static countMatchesInBuffer(buffer: TextBuffer, options: SearchOptions): number {
    if (!options.query) return 0;
    const isMultiLine =
      options.query.includes('\n') ||
      options.query.includes('\r') ||
      (options.isRegex && (options.query.includes('\\n') || options.query.includes('\\r') || options.query.includes('\\R')));
    if (isMultiLine) {
      return this.countMatches(buffer.getText(), options);
    }
    const regex = this.buildRegex(options, 'g');
    if (!regex) return 0;
    let count = 0;
    const lineCount = buffer.getLineCount();
    for (let l = 0; l < lineCount; l++) {
      const lineText = buffer.getLine(l);
      regex.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = regex.exec(lineText)) !== null) {
        count++;
        if (m[0].length === 0) {
          if (regex.lastIndex >= lineText.length) break;
          regex.lastIndex++;
        }
      }
    }
    return count;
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
        const UNICODE_WORD_CLASS = 'a-zA-Z0-9_\\u3040-\\u309F\\u30A0-\\u30FF\\u4E00-\\u9FFF';
        const NON_ASCII_WORD_RE = /[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF]/;
        const startProbe = isRegex ? query.replace(/^(?:\(\?:|\()+/, '') : query;
        const endProbe = isRegex ? query.replace(/(?:\)|[+*?]|\{\d+(?:,\d*)?\})+$/, '') : query;
        const startBoundary =
          startProbe.length > 0 && NON_ASCII_WORD_RE.test(startProbe[0])
            ? `(?<![${UNICODE_WORD_CLASS}])`
            : '\\b';
        const endBoundary =
          endProbe.length > 0 && NON_ASCII_WORD_RE.test(endProbe[endProbe.length - 1])
            ? `(?![${UNICODE_WORD_CLASS}])`
            : '\\b';
        pattern = `${startBoundary}${pattern}${endBoundary}`;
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
