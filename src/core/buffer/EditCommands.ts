import { TextBuffer } from './TextBuffer';
import type { Position, SelectionRange } from './types';

const WORD_CHAR_RE = /[a-zA-Z0-9_\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FAF]/;

export function getWordRangeAtCursor(lineText: string, col: number): { start: number; end: number; text: string } | null {
  const clamped = Math.max(0, Math.min(col, lineText.length));
  let start = clamped;
  let end = clamped;
  while (start > 0 && WORD_CHAR_RE.test(lineText[start - 1])) start--;
  while (end < lineText.length && WORD_CHAR_RE.test(lineText[end])) end++;
  if (start >= end) return null;
  return { start, end, text: lineText.slice(start, end) };
}

export function getLineCutStartRange(lineText: string, col: number): { start: number; end: number; text: string } | null {
  const end = Math.max(0, Math.min(col, lineText.length));
  if (end <= 0) return null;
  return { start: 0, end, text: lineText.slice(0, end) };
}

export function computeCutLineRange(
  buffer: TextBuffer,
  line: number
): { text: string; range: SelectionRange; nextLine: number } {
  const total = buffer.getLineCount();
  const safeLine = Math.max(0, Math.min(line, Math.max(0, total - 1)));
  const lineText = buffer.getLine(safeLine);
  const eolType = buffer.getLineEnding(safeLine);
  const eol = eolType === 'LF' ? '\n' : eolType === 'CR' ? '\r' : '\r\n';
  if (safeLine < total - 1) {
    return {
      text: lineText + eol,
      range: { start: { line: safeLine, column: 0 }, end: { line: safeLine + 1, column: 0 }, isBoxSelect: false },
      nextLine: safeLine,
    };
  }
  return {
    text: lineText,
    range: { start: { line: safeLine, column: 0 }, end: { line: safeLine, column: lineText.length }, isBoxSelect: false },
    nextLine: safeLine,
  };
}

export function computeTargetLineRange(
  cursor: Position,
  selection: SelectionRange | null
): { startLine: number; endLine: number } {
  if (!selection) {
    return { startLine: cursor.line, endLine: cursor.line };
  }
  const isRev =
    selection.start.line > selection.end.line ||
    (selection.start.line === selection.end.line && selection.start.column > selection.end.column);
  const normStart = isRev ? selection.end : selection.start;
  const normEnd = isRev ? selection.start : selection.end;
  const startLine = normStart.line;
  const endLine = normEnd.column === 0 && normEnd.line > startLine ? normEnd.line - 1 : normEnd.line;
  return { startLine, endLine };
}

export function applyIndentSpace(
  buffer: TextBuffer,
  startLine: number,
  endLine: number,
  tabSize: number
): number {
  const count = Math.max(1, tabSize);
  const spaces = ' '.repeat(count);
  let inserted = 0;
  for (let i = startLine; i <= endLine; i++) {
    buffer.insert({ line: i, column: 0 }, spaces);
    inserted += spaces.length;
  }
  return inserted;
}

export function computeUnindentSpaceRemovals(
  buffer: TextBuffer,
  startLine: number,
  endLine: number,
  tabSize: number
): Array<{ line: number; count: number }> {
  const maxRemove = Math.max(1, tabSize);
  const removals: Array<{ line: number; count: number }> = [];
  for (let i = startLine; i <= endLine; i++) {
    const line = buffer.getLine(i);
    const leadingSpaces = line.match(/^ +/)?.[0].length || 0;
    const count = Math.min(maxRemove, leadingSpaces);
    if (count > 0) removals.push({ line: i, count });
  }
  return removals;
}

export function applyUnindentSpace(
  buffer: TextBuffer,
  removals: ReadonlyArray<{ line: number; count: number }>
): number {
  let removed = 0;
  for (const r of removals) {
    buffer.deleteRange({
      start: { line: r.line, column: 0 },
      end: { line: r.line, column: r.count },
      isBoxSelect: false,
    });
    removed += r.count;
  }
  return removed;
}

export function computeMoveUpCursor(buffer: TextBuffer, cursor: Position): Position {
  const targetLine = Math.max(0, cursor.line - 1);
  const lineLen = buffer.getLine(targetLine)?.length ?? 0;
  return { line: targetLine, column: Math.min(cursor.column, lineLen) };
}
