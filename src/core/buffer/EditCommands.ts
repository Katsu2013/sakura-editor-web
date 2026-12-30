import { TextBuffer } from './TextBuffer';
import { LayoutEngine, type WrapConfig } from '../layout/LayoutEngine';
import { LineMap } from '../layout/LineMap';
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

export function computeMoveDownCursor(buffer: TextBuffer, cursor: Position, deltaLines = 1): Position {
  const maxLine = Math.max(0, buffer.getLineCount() - 1);
  const targetLine = Math.max(0, Math.min(maxLine, cursor.line + deltaLines));
  const lineLen = buffer.getLine(targetLine)?.length ?? 0;
  return { line: targetLine, column: Math.min(cursor.column, lineLen) };
}

export function computeMoveLeftCursor(buffer: TextBuffer, cursor: Position): Position {
  if (cursor.column > 0) {
    return { line: cursor.line, column: cursor.column - 1 };
  }
  if (cursor.line > 0) {
    const prevLine = cursor.line - 1;
    return { line: prevLine, column: buffer.getLine(prevLine)?.length ?? 0 };
  }
  return { line: 0, column: 0 };
}

export function computeMoveRightCursor(buffer: TextBuffer, cursor: Position): Position {
  const lineLen = buffer.getLine(cursor.line)?.length ?? 0;
  if (cursor.column < lineLen) {
    return { line: cursor.line, column: cursor.column + 1 };
  }
  const maxLine = Math.max(0, buffer.getLineCount() - 1);
  if (cursor.line < maxLine) {
    return { line: cursor.line + 1, column: 0 };
  }
  return { line: cursor.line, column: lineLen };
}

export function computeWordLeftCursor(buffer: TextBuffer, cursor: Position): Position {
  const lineText = buffer.getLine(cursor.line) ?? '';
  let col = Math.max(0, Math.min(cursor.column, lineText.length));
  if (col > 0) {
    col--;
    while (col > 0 && !WORD_CHAR_RE.test(lineText[col])) col--;
    while (col > 0 && WORD_CHAR_RE.test(lineText[col - 1])) col--;
  }
  return { line: cursor.line, column: col };
}

export function computeWordRightCursor(buffer: TextBuffer, cursor: Position): Position {
  const lineText = buffer.getLine(cursor.line) ?? '';
  let col = Math.max(0, Math.min(cursor.column, lineText.length));
  if (col < lineText.length) {
    col++;
    while (col < lineText.length && WORD_CHAR_RE.test(lineText[col])) col++;
    while (col < lineText.length && !WORD_CHAR_RE.test(lineText[col])) col++;
  }
  return { line: cursor.line, column: col };
}

export function computePageStepLines(viewLines: number, isHalf: boolean): number {
  const base = viewLines > 0 ? viewLines : 25;
  return isHalf ? Math.max(1, Math.floor(base / 2)) : Math.max(1, base);
}

export function computeNextParagraphCursor(buffer: TextBuffer, cursor: Position): Position {
  const maxLine = Math.max(0, buffer.getLineCount() - 1);
  let l = Math.max(0, Math.min(cursor.line, maxLine));
  while (l < maxLine && buffer.getLine(l).trim() !== '') l++;
  while (l < maxLine && buffer.getLine(l).trim() === '') l++;
  return { line: l, column: 0 };
}

export function applyMoveHistoryAction(
  hist: { items: Position[]; index: number },
  action: 'set' | 'prev' | 'next',
  currentCursor: Position
): Position | null {
  if (action === 'set') {
    hist.items = hist.items.slice(0, hist.index + 1);
    hist.items.push({ ...currentCursor });
    if (hist.items.length > 100) hist.items.shift();
    hist.index = hist.items.length - 1;
    return null;
  }
  if (action === 'prev') {
    if (hist.index > 0) {
      hist.index -= 1;
      return { ...hist.items[hist.index] };
    }
    return null;
  }
  if (hist.index >= 0 && hist.index < hist.items.length - 1) {
    hist.index += 1;
    return { ...hist.items[hist.index] };
  }
  return null;
}

export function computePrevParagraphCursor(buffer: TextBuffer, cursor: Position): Position {
  const maxLine = Math.max(0, buffer.getLineCount() - 1);
  let l = Math.max(0, Math.min(cursor.line, maxLine));
  while (l > 0 && buffer.getLine(l).trim() !== '') l--;
  while (l > 0 && buffer.getLine(l).trim() === '') l--;
  while (l > 0 && buffer.getLine(l - 1).trim() !== '') l--;
  return { line: l, column: 0 };
}

export function findModifiedLine(
  buffer: TextBuffer,
  currentLine: number,
  direction: 'next' | 'prev'
): number {
  const total = buffer.getLineCount();
  if (total === 0) return -1;
  const cur = Math.max(0, Math.min(currentLine, total - 1));
  if (direction === 'next') {
    for (let i = cur + 1; i < total; i++) {
      if (buffer.isLineModified(i)) return i;
    }
    for (let i = 0; i <= cur; i++) {
      if (buffer.isLineModified(i)) return i;
    }
  } else {
    for (let i = cur - 1; i >= 0; i--) {
      if (buffer.isLineModified(i)) return i;
    }
    for (let i = total - 1; i >= cur; i--) {
      if (buffer.isLineModified(i)) return i;
    }
  }
  return -1;
}

export function computeExtendSelection(
  currentCursor: Position,
  currentSelection: SelectionRange | null,
  nextCursor: Position
): SelectionRange | null {
  const anchor = currentSelection ? currentSelection.start : currentCursor;
  if (anchor.line === nextCursor.line && anchor.column === nextCursor.column) {
    return null;
  }
  return { start: { ...anchor }, end: { ...nextCursor }, isBoxSelect: false };
}

export function computeVisualColumn(buffer: TextBuffer, pos: Position, tabSize: number): number {
  const lineText = buffer.getLine(pos.line) ?? '';
  const safeCol = Math.max(0, Math.min(pos.column, lineText.length));
  return TextBuffer.visualColsToCharRange(
    lineText.slice(0, safeCol),
    0,
    Number.MAX_SAFE_INTEGER,
    tabSize
  ).endVCol;
}

export function computeExtendBoxSelection(
  buffer: TextBuffer,
  currentCursor: Position,
  currentSelection: SelectionRange | null,
  nextCursor: Position,
  tabSize: number
): SelectionRange {
  const anchor = currentSelection ? currentSelection.start : currentCursor;
  const boxStartCol =
    currentSelection?.isBoxSelect && currentSelection.boxStartCol !== undefined
      ? currentSelection.boxStartCol
      : computeVisualColumn(buffer, anchor, tabSize);
  const boxEndCol = computeVisualColumn(buffer, nextCursor, tabSize);
  return {
    start: { ...anchor },
    end: { ...nextCursor },
    isBoxSelect: true,
    boxStartCol,
    boxEndCol,
  };
}

export function computeWrappedLineEdgeCursor(
  buffer: TextBuffer,
  cursor: Position,
  wrapConfig: WrapConfig,
  edge: 'top' | 'end'
): Position {
  const lm = new LineMap(buffer, new LayoutEngine(wrapConfig));
  const vis = lm.logicalToVisual(cursor);
  const span = lm.getSpan(vis.visualLine);
  if (!span) {
    return {
      line: cursor.line,
      column: edge === 'top' ? 0 : (buffer.getLine(cursor.line)?.length ?? 0),
    };
  }
  return {
    line: span.logicalLine,
    column: edge === 'top' ? span.startCharIndex : span.endCharIndex,
  };
}
