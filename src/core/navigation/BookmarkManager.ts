import type { Position } from '../buffer/types';
import type { TextBuffer } from '../buffer/TextBuffer';

export class BookmarkManager {
  private bookmarks: Set<number> = new Set();

  public toggle(line: number): boolean {
    if (this.bookmarks.has(line)) {
      this.bookmarks.delete(line);
      return false;
    } else {
      this.bookmarks.add(line);
      return true;
    }
  }

  /**
   * 指定行範囲 [startLine, endLine]（両端含む・逆順可）の各行のブックマークを反転する（C10: サクラエディタ複数行選択対応）
   */
  public toggleRange(startLine: number, endLine: number): void {
    const minLine = Math.max(0, Math.min(startLine, endLine));
    const maxLine = Math.max(0, Math.max(startLine, endLine));
    for (let l = minLine; l <= maxLine; l++) {
      this.toggle(l);
    }
  }

  /**
   * 指定行範囲 [startLine, endLine]（両端含む・逆順可）のブックマークを一括設定または解除する
   */
  public setRange(startLine: number, endLine: number, enabled: boolean): void {
    const minLine = Math.max(0, Math.min(startLine, endLine));
    const maxLine = Math.max(0, Math.max(startLine, endLine));
    for (let l = minLine; l <= maxLine; l++) {
      if (enabled) {
        this.bookmarks.add(l);
      } else {
        this.bookmarks.delete(l);
      }
    }
  }

  /**
   * 行の挿入・削除・分割・結合に合わせてブックマーク行番号をシフト・更新する（C10）
   * - startLine より前の行はそのまま維持
   * - [startLine, startLine + removedCount) 内の行は、insertedCount > 0 のとき先頭行 startLine のみ維持し、insertedCount === 0（行削除）のときは除去
   * - startLine + removedCount 以降の行は (insertedCount - removedCount) だけシフト
   */
  public adjustForLineEdit(
    startLine: number,
    removedCount: number,
    insertedCount: number
  ): void {
    if (this.bookmarks.size === 0) return;
    const sLine = Math.max(0, startLine);
    const removed = Math.max(0, removedCount);
    const inserted = Math.max(0, insertedCount);
    const delta = inserted - removed;

    if (delta === 0 && removed <= 1) return;

    const removedEnd = sLine + removed;
    const next = new Set<number>();

    for (const line of this.bookmarks) {
      if (line < sLine) {
        next.add(line);
      } else if (line >= removedEnd) {
        const shifted = line + delta;
        if (shifted >= 0) {
          next.add(shifted);
        }
      } else if (line === sLine && inserted > 0) {
        // 行分割・行結合時に起点行のブックマークを維持（本家 CDocLineMgr 互換）
        next.add(sLine);
      }
    }

    this.bookmarks = next;
  }

  /**
   * Undo / Redo 保存用にブックマーク行配列のスナップショットを取得する
   */
  public getSnapshot(): number[] {
    return this.getBookmarkedLines();
  }

  /**
   * Undo / Redo 時にスナップショットからブックマークを復元する
   */
  public restoreSnapshot(lines: number[]): void {
    const next = new Set<number>();
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (Number.isInteger(l) && l >= 0) {
        next.add(l);
      }
    }
    this.bookmarks = next;
  }

  public isBookmarked(line: number): boolean {
    return this.bookmarks.has(line);
  }

  public getNext(currentLine: number, totalLines: number): number | null {
    if (this.bookmarks.size === 0 || totalLines <= 0) return null;
    const sorted = Array.from(this.bookmarks)
      .filter((line) => line >= 0 && line < totalLines)
      .sort((a, b) => a - b);
    if (sorted.length === 0) return null;
    for (const line of sorted) {
      if (line > currentLine) {
        return line;
      }
    }
    // ループして先頭のブックマーク
    return sorted[0];
  }

  public getPrev(currentLine: number, totalLines?: number): number | null {
    if (this.bookmarks.size === 0) return null;
    if (totalLines !== undefined && totalLines <= 0) return null;
    const sorted = Array.from(this.bookmarks)
      .filter((line) => line >= 0 && (totalLines === undefined || line < totalLines))
      .sort((a, b) => b - a);
    if (sorted.length === 0) return null;
    for (const line of sorted) {
      if (line < currentLine) {
        return line;
      }
    }
    // ループして末尾のブックマーク
    return sorted[0];
  }

  public clearAll(): void {
    this.bookmarks.clear();
  }

  public getBookmarkedLines(): number[] {
    return Array.from(this.bookmarks).sort((a, b) => a - b);
  }

  public invert(totalLines: number): void {
    const newBookmarks = new Set<number>();
    for (let i = 0; i < totalLines; i++) {
      if (!this.bookmarks.has(i)) {
        newBookmarks.add(i);
      }
    }
    this.bookmarks = newBookmarks;
  }
}

export class BracketMatcher {
  public static readonly MAX_BRACKET_SCAN_LINES = 5000;

  private static BRACKET_PAIRS: Record<string, string> = {
    '(': ')',
    ')': '(',
    '[': ']',
    ']': '[',
    '{': '}',
    '}': '{',
    '「': '」',
    '」': '「',
    '『': '』',
    '』': '『',
    '【': '】',
    '】': '【',
    '<': '>',
    '>': '<',
    '（': '）',
    '）': '（',
    '｛': '｝',
    '｝': '｛',
    '［': '］',
    '］': '［',
    '〈': '〉',
    '〉': '〈',
    '《': '》',
    '》': '《',
    '〔': '〕',
    '〕': '〔',
  };

  private static OPENING_BRACKETS = new Set([
    '(', '[', '{', '「', '『', '【', '<', '（', '｛', '［', '〈', '《', '〔',
  ]);
  private static ASCII_CODE_BRACKETS = new Set(['(', ')', '[', ']', '{', '}']);

  /**
   * 1行内の単純文字列リテラル ('...', "...") および行コメント (//...) 範囲を 1 でマークする
   */
  private static computeIgnoredMask(line: string): Uint8Array {
    const mask = new Uint8Array(line.length);
    let inQuote: "'" | '"' | null = null;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (inQuote !== null) {
        mask[i] = 1;
        if (c === '\\' && i + 1 < line.length) {
          mask[i + 1] = 1;
          i++;
        } else if (c === inQuote) {
          inQuote = null;
        }
      } else {
        if (c === '/' && i + 1 < line.length && line[i + 1] === '/') {
          mask.fill(1, i);
          break;
        }
        if (c === '/' && i + 1 < line.length && line[i + 1] === '*') {
          const closeIdx = line.indexOf('*/', i + 2);
          if (closeIdx === -1) {
            mask.fill(1, i);
            break;
          }
          mask.fill(1, i, closeIdx + 2);
          i = closeIdx + 1;
          continue;
        }
        if (c === '"' || c === "'") {
          inQuote = c;
          mask[i] = 1;
        }
      }
    }
    return mask;
  }

  public static findMatchingBracket(buffer: TextBuffer, pos: Position): Position | null {
    const lineText = buffer.getLine(pos.line);
    let startCol = pos.column;
    let ch = lineText[startCol];
    if (!ch || !this.BRACKET_PAIRS[ch]) {
      const prevCh = pos.column > 0 ? lineText[pos.column - 1] : '';
      if (prevCh && this.BRACKET_PAIRS[prevCh]) {
        startCol = pos.column - 1;
        ch = prevCh;
      } else {
        return null;
      }
    }

    const targetCh = this.BRACKET_PAIRS[ch];
    const isForward = this.OPENING_BRACKETS.has(ch);
    const totalLines = buffer.getLineCount();

    const checkIgnore = this.ASCII_CODE_BRACKETS.has(ch);
    const startLineMask = checkIgnore ? this.computeIgnoredMask(lineText) : null;
    const skipStringsAndComments = Boolean(startLineMask && startLineMask[startCol] === 0);

    let depth = 0;

    if (isForward) {
      // 前方探索
      const maxLine = Math.min(totalLines - 1, pos.line + this.MAX_BRACKET_SCAN_LINES);
      for (let l = pos.line; l <= maxLine; l++) {
        const text = l === pos.line ? lineText : buffer.getLine(l);
        if (l !== pos.line && text.indexOf(ch) === -1 && text.indexOf(targetCh) === -1) {
          continue;
        }
        const mask = skipStringsAndComments
          ? l === pos.line
            ? startLineMask
            : this.computeIgnoredMask(text)
          : null;
        const startC = l === pos.line ? startCol : 0;
        for (let c = startC; c < text.length; c++) {
          if (mask && mask[c] === 1) continue;
          if (text[c] === ch) {
            depth++;
          } else if (text[c] === targetCh) {
            depth--;
            if (depth === 0) {
              return { line: l, column: c };
            }
          }
        }
      }
    } else {
      // 後方探索
      const minLine = Math.max(0, pos.line - this.MAX_BRACKET_SCAN_LINES);
      for (let l = pos.line; l >= minLine; l--) {
        const text = l === pos.line ? lineText : buffer.getLine(l);
        if (l !== pos.line && text.indexOf(ch) === -1 && text.indexOf(targetCh) === -1) {
          continue;
        }
        const mask = skipStringsAndComments
          ? l === pos.line
            ? startLineMask
            : this.computeIgnoredMask(text)
          : null;
        const startC = l === pos.line ? startCol : text.length - 1;
        for (let c = startC; c >= 0; c--) {
          if (mask && mask[c] === 1) continue;
          if (text[c] === ch) {
            depth++;
          } else if (text[c] === targetCh) {
            depth--;
            if (depth === 0) {
              return { line: l, column: c };
            }
          }
        }
      }
    }

    return null;
  }
}
