import { TextBuffer } from './TextBuffer';
import { LayoutEngine, type WrapConfig } from '../layout/LayoutEngine';
import { LineMap } from '../layout/LineMap';
import type { CharacterEncoding, Position, SelectionRange } from './types';
import { encodeUtf7 } from '../encoding/Utf7Codec';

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

export function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildCopyLinesText(
  buffer: TextBuffer,
  cursor: Position,
  selection: SelectionRange | null,
  mode: 'plain' | 'passage' | 'linenumber',
  quotePrefix = '> '
): string {
  const { startLine, endLine } = computeTargetLineRange(cursor, selection);
  const eol =
    buffer.getLineEnding(startLine) === 'LF'
      ? '\n'
      : buffer.getLineEnding(startLine) === 'CR'
      ? '\r'
      : '\r\n';
  const out: string[] = [];
  for (let l = startLine; l <= endLine; l++) {
    const text = buffer.getLine(l);
    if (mode === 'linenumber') {
      out.push(`${l + 1}: ${text}`);
    } else if (mode === 'passage') {
      out.push(`${quotePrefix}${text}`);
    } else {
      out.push(text);
    }
  }
  return out.join(eol) + eol;
}

export function buildColorHtmlText(
  buffer: TextBuffer,
  selection: SelectionRange | null,
  withLineNumber: boolean
): string {
  const raw = selection
    ? buffer.getTextInRange(selection)
    : buffer.getText();
  const startLine = selection ? Math.min(selection.start.line, selection.end.line) : 0;
  const htmlLines = raw.split(/\r\n|\n|\r/).map((ln, idx) => {
    const esc = escapeHtmlText(ln);
    if (!withLineNumber) return esc;
    const num = String(startLine + idx + 1).padStart(4, ' ');
    return `<span style="color:#888">${num}:</span> ${esc}`;
  });
  return `<pre style="font-family:monospace;white-space:pre">${htmlLines.join('\n')}</pre>`;
}

export function formatKeyBindListText(keyBindings: Record<string, string>): string {
  return Object.entries(keyBindings || {})
    .map(([cmd, key]) => `${key}\t${cmd}`)
    .sort()
    .join('\r\n');
}

export function formatDateTimePattern(formatStr: string, date: Date): string {
  const pad = (n: number) => n.toString().padStart(2, '0');
  return formatStr
    .replace(/YYYY|yyyy/g, date.getFullYear().toString())
    .replace(/MM/g, pad(date.getMonth() + 1))
    .replace(/DD|dd/g, pad(date.getDate()))
    .replace(/HH|hh/g, pad(date.getHours()))
    .replace(/mm/g, pad(date.getMinutes()))
    .replace(/ss/g, pad(date.getSeconds()));
}

export function decodeBase64ToText(input: string): { ok: true; text: string } | { ok: false } {
  const cleaned = input.replace(/\s+/g, '');
  if (!cleaned || cleaned.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(cleaned)) {
    return { ok: false };
  }
  try {
    const bin = atob(cleaned);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const text = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    return { ok: true, text };
  } catch {
    return { ok: false };
  }
}

export function decodeUuencodeToText(input: string): { ok: true; text: string } | { ok: false } {
  const rawLines = input.split(/\r?\n/);
  let inBody = false;
  const outBytes: number[] = [];
  let sawBegin = false;
  let sawEnd = false;
  for (const line of rawLines) {
    if (!inBody) {
      if (/^begin\s+[0-7]{3,4}\s+.+/.test(line)) {
        inBody = true;
        sawBegin = true;
      }
      continue;
    }
    if (line === 'end') {
      sawEnd = true;
      break;
    }
    if (line === '`' || line.length === 0) continue;
    const lenChar = line.charCodeAt(0);
    const byteLen = (lenChar - 32) & 0x3f;
    if (byteLen === 0) continue;
    let pos = 1;
    let written = 0;
    while (written < byteLen && pos + 3 < line.length) {
      const c1 = (line.charCodeAt(pos++) - 32) & 0x3f;
      const c2 = (line.charCodeAt(pos++) - 32) & 0x3f;
      const c3 = (line.charCodeAt(pos++) - 32) & 0x3f;
      const c4 = (line.charCodeAt(pos++) - 32) & 0x3f;
      if (written < byteLen) { outBytes.push(((c1 << 2) | (c2 >> 4)) & 0xff); written++; }
      if (written < byteLen) { outBytes.push(((c2 << 4) | (c3 >> 2)) & 0xff); written++; }
      if (written < byteLen) { outBytes.push(((c3 << 6) | c4) & 0xff); written++; }
    }
  }
  if (!sawBegin || !sawEnd) return { ok: false };
  const text = new TextDecoder('utf-8', { fatal: false }).decode(new Uint8Array(outBytes));
  return { ok: true, text };
}

export const FONT_SIZE_STEPS_PT = [8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72] as const;

export function stepFontSizePt(currentPt: number, deltaStep: 1 | -1): number {
  const cur = Number.isFinite(currentPt) ? currentPt : 10;
  if (deltaStep > 0) {
    const next = FONT_SIZE_STEPS_PT.find((s) => s > cur);
    return next ?? FONT_SIZE_STEPS_PT[FONT_SIZE_STEPS_PT.length - 1];
  }
  for (let i = FONT_SIZE_STEPS_PT.length - 1; i >= 0; i--) {
    if (FONT_SIZE_STEPS_PT[i] < cur) return FONT_SIZE_STEPS_PT[i];
  }
  return FONT_SIZE_STEPS_PT[0];
}

export function computeMoveTabTargetIndex(
  currentIndex: number,
  totalTabs: number,
  direction: 'left' | 'right'
): number | null {
  if (currentIndex < 0 || currentIndex >= totalTabs) return null;
  if (direction === 'right') {
    return currentIndex < totalTabs - 1 ? currentIndex + 1 : null;
  }
  return currentIndex > 0 ? currentIndex - 1 : null;
}

export function isActionableCustMenu(
  raw: ReadonlyArray<{ id: string; name: string; isSeparator?: boolean }> | undefined
): boolean {
  return Array.isArray(raw) && raw.some((item) => !item.isSeparator && Boolean(item.id));
}

export function parseCustMenuCommandIndex(cmdId: string): number | null {
  const m = /^cust-menu-(\d+)$/.exec(cmdId);
  if (!m) return null;
  const idx = Number(m[1]);
  if (!Number.isInteger(idx) || idx < 1 || idx > 24) return null;
  return idx;
}

export interface CtrlCodeEntry {
  code: number;
  hex: string;
  name: string;
  caret: string;
  desc: string;
}

/** 本家サクラエディタ v2.4.3 CDlgCtrlCode と同一の制御文字一覧（0x00..0x1F, 0x7F） */
export const CTRL_CODE_ENTRIES: ReadonlyArray<CtrlCodeEntry> = [
  { code: 0x00, hex: '0x00', name: 'NUL', caret: '^@', desc: '空白 (NULL)' },
  { code: 0x01, hex: '0x01', name: 'SOH', caret: '^A', desc: 'ヘッダ開始 (Start Of Heading)' },
  { code: 0x02, hex: '0x02', name: 'STX', caret: '^B', desc: 'テキスト開始 (Start of TeXt)' },
  { code: 0x03, hex: '0x03', name: 'ETX', caret: '^C', desc: 'テキスト終了 (End of TeXt)' },
  { code: 0x04, hex: '0x04', name: 'EOT', caret: '^D', desc: '転送終了 (End Of Transmission)' },
  { code: 0x05, hex: '0x05', name: 'ENQ', caret: '^E', desc: '問合せ (ENQuiry)' },
  { code: 0x06, hex: '0x06', name: 'ACK', caret: '^F', desc: '肯定応答 (ACKnowledge)' },
  { code: 0x07, hex: '0x07', name: 'BEL', caret: '^G', desc: '警告ベル (BELl)' },
  { code: 0x08, hex: '0x08', name: 'BS', caret: '^H', desc: '後退 (Back Space)' },
  { code: 0x09, hex: '0x09', name: 'HT', caret: '^I', desc: '水平タブ (Horizontal Tabulation)' },
  { code: 0x0a, hex: '0x0A', name: 'LF', caret: '^J', desc: '改行 (Line Feed)' },
  { code: 0x0b, hex: '0x0B', name: 'VT', caret: '^K', desc: '垂直タブ (Vertical Tabulation)' },
  { code: 0x0c, hex: '0x0C', name: 'FF', caret: '^L', desc: '改ページ (Form Feed)' },
  { code: 0x0d, hex: '0x0D', name: 'CR', caret: '^M', desc: '復帰 (Carriage Return)' },
  { code: 0x0e, hex: '0x0E', name: 'SO', caret: '^N', desc: 'シフトアウト (Shift Out)' },
  { code: 0x0f, hex: '0x0F', name: 'SI', caret: '^O', desc: 'シフトイン (Shift In)' },
  { code: 0x10, hex: '0x10', name: 'DLE', caret: '^P', desc: '伝送制御拡張 (Data Link Escape)' },
  { code: 0x11, hex: '0x11', name: 'DC1', caret: '^Q', desc: '装置制御1 (XON)' },
  { code: 0x12, hex: '0x12', name: 'DC2', caret: '^R', desc: '装置制御2' },
  { code: 0x13, hex: '0x13', name: 'DC3', caret: '^S', desc: '装置制御3 (XOFF)' },
  { code: 0x14, hex: '0x14', name: 'DC4', caret: '^T', desc: '装置制御4' },
  { code: 0x15, hex: '0x15', name: 'NAK', caret: '^U', desc: '否定応答 (Negative AcKnowledge)' },
  { code: 0x16, hex: '0x16', name: 'SYN', caret: '^V', desc: '同期信号 (SYNchronous idle)' },
  { code: 0x17, hex: '0x17', name: 'ETB', caret: '^W', desc: '転送ブロック終了' },
  { code: 0x18, hex: '0x18', name: 'CAN', caret: '^X', desc: '取消 (CANcel)' },
  { code: 0x19, hex: '0x19', name: 'EM', caret: '^Y', desc: '媒体終端 (End of Medium)' },
  { code: 0x1a, hex: '0x1A', name: 'SUB', caret: '^Z', desc: '置換 (SUBstitute)' },
  { code: 0x1b, hex: '0x1B', name: 'ESC', caret: '^[', desc: 'エスケープ (ESCape)' },
  { code: 0x1c, hex: '0x1C', name: 'FS', caret: '^\\', desc: 'ファイル分離 (File Separator)' },
  { code: 0x1d, hex: '0x1D', name: 'GS', caret: '^]', desc: 'グループ分離 (Group Separator)' },
  { code: 0x1e, hex: '0x1E', name: 'RS', caret: '^^', desc: 'レコード分離 (Record Separator)' },
  { code: 0x1f, hex: '0x1F', name: 'US', caret: '^_', desc: 'ユニット分離 (Unit Separator)' },
  { code: 0x7f, hex: '0x7F', name: 'DEL', caret: 'DEL', desc: '削除 (DELete)' },
];

export type SelectCountMode = 'char' | 'byte';

/**
 * 本家 v2.4.3 SelectCountMode(nMode):
 *   0 = SELECT_COUNT_TOGGLE (文字数 ↔ バイト数)
 *   1 = SELECT_COUNT_BY_CHAR (文字数)
 *   2 = SELECT_COUNT_BY_BYTE (バイト数)
 */
export function resolveSelectCountMode(current: SelectCountMode, argMode: number): SelectCountMode {
  if (argMode === 0) return current === 'byte' ? 'char' : 'byte';
  if (argMode === 1) return 'char';
  if (argMode === 2) return 'byte';
  return current;
}

const utf8Encoder = new TextEncoder();

/**
 * 選択テキストの文字コード換算バイト長を計算する（巨大選択時は高速推定）。
 */
export function computeSelectedByteLength(text: string, encoding: CharacterEncoding): number {
  if (!text) return 0;
  if (encoding === 'UTF-7') {
    return encodeUtf7(text).byteLength;
  }
  if (encoding === 'UTF-8' || encoding === 'UTF-8-BOM' || encoding === 'CESU-8') {
    return utf8Encoder.encode(text).byteLength;
  }
  if (encoding === 'UTF-16LE' || encoding === 'UTF-16BE') {
    return text.length * 2;
  }
  if (encoding === 'Latin1') {
    return text.length;
  }
  // Shift_JIS / EUC-JP / ISO-2022-JP: ASCII=1, 半角カナ=1(SJIS)/2(EUC), その他=2
  if (encoding === 'Shift_JIS') {
    let bytes = 0;
    for (let i = 0; i < text.length; i++) {
      const cp = text.charCodeAt(i);
      bytes += cp <= 0x7f || (cp >= 0xff61 && cp <= 0xff9f) ? 1 : 2;
    }
    return bytes;
  }
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const cp = text.charCodeAt(i);
    bytes += cp <= 0x7f ? 1 : 2;
  }
  return bytes;
}

export interface TagJumpCandidate {
  tabId: string;
  title: string;
  line: number; // 0-based
  column: number; // 0-based
  preview: string;
}

export function collectTagJumpCandidates(
  tabs: ReadonlyArray<{ id: string; title: string; buffer: TextBuffer }>,
  symbol: string
): TagJumpCandidate[] {
  const word = symbol.trim();
  if (!word) return [];
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const defRegex = new RegExp(`\\b(function|def|class|struct|interface|type|enum)\\s+${escaped}\\b|^#+\\s+.*${escaped}`, 'i');
  const seen = new Set<string>();
  const out: TagJumpCandidate[] = [];

  const pushUnique = (cand: TagJumpCandidate) => {
    const key = `${cand.tabId}:${cand.line}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(cand);
  };

  // 1. tags タブからの候補
  const tagsTab = tabs.find((t) => t.title.toLowerCase() === 'tags');
  if (tagsTab) {
    const cnt = tagsTab.buffer.getLineCount();
    for (let i = 0; i < cnt; i++) {
      const tl = tagsTab.buffer.getLine(i);
      if (!tl.startsWith(`${word}\t`)) continue;
      const cols = tl.split('\t');
      const targetTitle = cols[1]?.trim() || '';
      const patternPart = cols[2] || '';
      const targetTab = tabs.find(
        (t) =>
          t.title === targetTitle ||
          t.title.endsWith('/' + targetTitle) ||
          t.title.endsWith('\\' + targetTitle)
      );
      if (!targetTab) continue;
      const lineNumMatch = patternPart.match(/^(\d+)/);
      let foundLine = lineNumMatch ? Math.max(0, parseInt(lineNumMatch[1], 10) - 1) : -1;
      if (foundLine === -1) {
        const rawPattern = patternPart.replace(/^\/\^/, '').replace(/\$\/;"?.*$/, '').replace(/\\\\/g, '\\');
        for (let l = 0; l < targetTab.buffer.getLineCount(); l++) {
          if (targetTab.buffer.getLine(l) === rawPattern || defRegex.test(targetTab.buffer.getLine(l))) {
            foundLine = l;
            break;
          }
        }
      }
      if (foundLine >= 0 && foundLine < targetTab.buffer.getLineCount()) {
        pushUnique({
          tabId: targetTab.id,
          title: targetTab.title,
          line: foundLine,
          column: 0,
          preview: targetTab.buffer.getLine(foundLine),
        });
      }
    }
  }

  // 2. 開いている全タブの定義行検索
  for (const doc of tabs) {
    if (doc.title.toLowerCase() === 'tags') continue;
    const total = doc.buffer.getLineCount();
    for (let i = 0; i < total; i++) {
      const text = doc.buffer.getLine(i);
      if (defRegex.test(text)) {
        pushUnique({
          tabId: doc.id,
          title: doc.title,
          line: i,
          column: 0,
          preview: text,
        });
      }
    }
  }
  return out;
}

export function computeAutoScrollVelocity(
  anchorX: number,
  anchorY: number,
  currentX: number,
  currentY: number,
  deadZone = 12
): { vx: number; vy: number } {
  const dx = currentX - anchorX;
  const dy = currentY - anchorY;
  const calc = (delta: number) => {
    const abs = Math.abs(delta);
    if (abs <= deadZone) return 0;
    const scaled = Math.min(80, Math.round((abs - deadZone) * 0.45));
    return delta > 0 ? scaled : -scaled;
  };
  return { vx: calc(dx), vy: calc(dy) };
}

export const MAX_OUTPUT_ENTRIES = 500;
export const MAX_OUTPUT_TOTAL_CHARS = 100_000;

export function appendOutputEntries(
  prev: ReadonlyArray<string>,
  message: string,
  maxEntries = MAX_OUTPUT_ENTRIES,
  maxTotalChars = MAX_OUTPUT_TOTAL_CHARS
): string[] {
  const safeMsg = message.length > maxTotalChars ? message.slice(0, maxTotalChars) : message;
  const next = [...prev, safeMsg];
  while (next.length > maxEntries) {
    next.shift();
  }
  let total = next.reduce((sum, s) => sum + s.length, 0);
  while (total > maxTotalChars && next.length > 1) {
    const removed = next.shift()!;
    total -= removed.length;
  }
  return next;
}

export const DEFAULT_TAB_GROUP_ID = 1;

export interface TabGroupLike {
  id: string;
  groupId?: number;
}

export function normalizeGroupId(raw: unknown): number {
  return typeof raw === 'number' && Number.isInteger(raw) && raw >= 1 && raw <= 10_000
    ? raw
    : DEFAULT_TAB_GROUP_ID;
}

/** 出現順にユニークなグループID配列を返す（空グループは自動的に除外） */
export function getOrderedGroupIds(tabs: ReadonlyArray<TabGroupLike>): number[] {
  const seen = new Set<number>();
  const out: number[] = [];
  for (const t of tabs) {
    const gid = normalizeGroupId(t.groupId);
    if (!seen.has(gid)) {
      seen.add(gid);
      out.push(gid);
    }
  }
  return out;
}

/** 出現グループ順に安定整列し、同一グループのタブを必ず連続させる */
export function reorderTabsByGroup<T extends TabGroupLike>(tabs: ReadonlyArray<T>): T[] {
  const groupOrder = getOrderedGroupIds(tabs);
  const buckets = new Map<number, T[]>();
  for (const gid of groupOrder) buckets.set(gid, []);
  for (const t of tabs) {
    const gid = normalizeGroupId(t.groupId);
    buckets.get(gid)!.push(t);
  }
  const out: T[] = [];
  for (const gid of groupOrder) {
    out.push(...buckets.get(gid)!);
  }
  return out;
}

/** F_TAB_SEPARATE: アクティブタブを新規グループへ分離（同一グループ内が1タブのみなら null） */
export function separateTabToNewGroup<T extends TabGroupLike>(
  tabs: ReadonlyArray<T>,
  activeTabId: string
): { tabs: T[]; newGroupId: number } | null {
  const active = tabs.find((t) => t.id === activeTabId);
  if (!active) return null;
  const activeGroupId = normalizeGroupId(active.groupId);
  const sameGroupCount = tabs.filter((t) => normalizeGroupId(t.groupId) === activeGroupId).length;
  if (sameGroupCount <= 1) return null;

  let maxGid = DEFAULT_TAB_GROUP_ID;
  for (const t of tabs) {
    const gid = normalizeGroupId(t.groupId);
    if (gid > maxGid) maxGid = gid;
  }
  const newGroupId = maxGid + 1;
  const updated = tabs.map((t) => (t.id === activeTabId ? { ...t, groupId: newGroupId } : t));
  return { tabs: reorderTabsByGroup(updated), newGroupId };
}

/** F_TAB_JOINTNEXT / F_TAB_JOINTPREV: アクティブタブを隣接グループへ循環移動（1グループのみなら null） */
export function moveTabToAdjacentGroup<T extends TabGroupLike>(
  tabs: ReadonlyArray<T>,
  activeTabId: string,
  direction: 'next' | 'prev'
): { tabs: T[]; targetGroupId: number } | null {
  const active = tabs.find((t) => t.id === activeTabId);
  if (!active) return null;
  const groupOrder = getOrderedGroupIds(tabs);
  if (groupOrder.length <= 1) return null;

  const curGid = normalizeGroupId(active.groupId);
  const curIdx = groupOrder.indexOf(curGid);
  if (curIdx < 0) return null;

  const targetIdx =
    direction === 'next'
      ? (curIdx + 1) % groupOrder.length
      : (curIdx - 1 + groupOrder.length) % groupOrder.length;
  const targetGroupId = groupOrder[targetIdx];

  const updated = tabs.map((t) => (t.id === activeTabId ? { ...t, groupId: targetGroupId } : t));
  return { tabs: reorderTabsByGroup(updated), targetGroupId };
}

/** F_NEXTGROUP / F_PREVGROUP: 隣接グループへ循環切替し、アクティブにすべきタブIDを返す（1グループのみなら null） */
export function switchAdjacentGroup(
  tabs: ReadonlyArray<TabGroupLike>,
  activeTabId: string,
  direction: 'next' | 'prev',
  lastActiveByGroup?: Readonly<Record<number, string>>
): { targetGroupId: number; targetTabId: string } | null {
  const active = tabs.find((t) => t.id === activeTabId);
  if (!active) return null;
  const groupOrder = getOrderedGroupIds(tabs);
  if (groupOrder.length <= 1) return null;

  const curGid = normalizeGroupId(active.groupId);
  const curIdx = groupOrder.indexOf(curGid);
  if (curIdx < 0) return null;

  const targetIdx =
    direction === 'next'
      ? (curIdx + 1) % groupOrder.length
      : (curIdx - 1 + groupOrder.length) % groupOrder.length;
  const targetGroupId = groupOrder[targetIdx];
  const groupTabs = tabs.filter((t) => normalizeGroupId(t.groupId) === targetGroupId);
  if (groupTabs.length === 0) return null;

  const rememberedId = lastActiveByGroup?.[targetGroupId];
  const remembered = rememberedId ? groupTabs.find((t) => t.id === rememberedId) : undefined;
  return {
    targetGroupId,
    targetTabId: remembered ? remembered.id : groupTabs[0].id,
  };
}

export type TagJumpResult =
  | { jumped: true; targetTabId: string }
  | { jumped: false };

/**
 * F_TAGJUMP_CLOSE（閉じてタグジャンプ）実行後にジャンプ元タブを閉じるか判定する。
 * - ジャンプ失敗時は閉じない。
 * - ジャンプ先が同一タブ（sourceTabId === targetTabId）の場合は、編集中のタブを意図せず
 *   閉じる事故を防ぐため閉じない。
 */
export function shouldCloseSourceTabAfterTagJump(
  sourceTabId: string,
  result: TagJumpResult
): boolean {
  return result.jumped && result.targetTabId !== sourceTabId;
}

/** ウィンドウ一覧ドロップダウン等の循環インデックス移動 */
export function stepMenuIndex(curIdx: number, length: number, delta: 1 | -1): number {
  if (length <= 0) return 0;
  const safe = curIdx < 0 || curIdx >= length ? 0 : curIdx;
  return (safe + delta + length) % length;
}

/**
 * 保存時自動実行マクロ対象（autoExecOnSave === true）を id 昇順で返す。
 */
export function getAutoExecOnSaveMacros<T extends { id: number; autoExecOnSave?: boolean }>(
  macros: ReadonlyArray<T>
): T[] {
  return macros.filter((m) => Boolean(m.autoExecOnSave)).sort((a, b) => a.id - b.id);
}

/**
 * 保存時自動実行マクロの実行結果・再入制御。
 * - 再入中（マクロ内からの保存）はスキップしてそのまま保存を進める（無限再帰防止）。
 * - 実行エラー／タイムアウト時は保存を中止し、編集内容と元ファイルを保持する。
 */
export async function runSaveTimeMacros(params: {
  macros: ReadonlyArray<{ id: number; name?: string; autoExecOnSave?: boolean }>;
  isAlreadyRunning: boolean;
  isReadOnly: boolean;
  getScript: (macroId: number) => string | null;
  execute: (script: string, macro: { id: number; name?: string }) => Promise<void>;
  onSkipNotice?: (message: string) => void;
}): Promise<{ proceedSave: boolean; ranCount: number; abortedMessage?: string }> {
  if (params.isAlreadyRunning) {
    return { proceedSave: true, ranCount: 0 };
  }
  const targets = getAutoExecOnSaveMacros(params.macros);
  if (targets.length === 0) {
    return { proceedSave: true, ranCount: 0 };
  }
  if (params.isReadOnly) {
    params.onSkipNotice?.('ビューモード（読み取り専用）のため、保存時自動実行マクロはスキップしました。');
    return { proceedSave: true, ranCount: 0 };
  }

  let ranCount = 0;
  for (const macro of targets) {
    const script = params.getScript(macro.id);
    if (!script) {
      params.onSkipNotice?.(
        `保存時マクロ「${macro.name || macro.id}」のスクリプトが未読込のためスキップしました。`
      );
      continue;
    }
    try {
      await params.execute(script, macro);
      ranCount++;
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      return {
        proceedSave: false,
        ranCount,
        abortedMessage: `保存時マクロ「${macro.name || macro.id}」でエラーが発生したため保存を中止しました: ${reason}`,
      };
    }
  }
  return { proceedSave: true, ranCount };
}

/**
 * 本家 v2.4.3 準拠: FuncListNext / FuncListPrev は先頭・末尾で循環せず境界で停止する。
 */
export function findAdjacentOutlineLine(
  items: ReadonlyArray<{ line: number }>,
  curLine: number,
  direction: 'next' | 'prev'
): number | null {
  if (items.length === 0) return null;
  if (direction === 'next') {
    const found = items.find((it) => it.line > curLine);
    return found ? found.line : null;
  }
  for (let i = items.length - 1; i >= 0; i--) {
    if (items[i].line < curLine) return items[i].line;
  }
  return null;
}

const C_SOURCE_EXTS = ['c', 'cpp', 'cxx', 'cc', 'cp', 'c++'] as const;
const C_HEADER_EXTS = ['h', 'hpp', 'hxx', 'hh', 'hp', 'h++'] as const;

/**
 * 本家 v2.4.3 OpenHfromtoC の Web 版安全代替:
 * 開いているタブの中からのみ同名（拡張子違い）の C/C++ ヘッダー／ソースを検索する。
 * 任意パスへのファイル探索・新規タブ捏造は行わない。
 */
export function findMatchingHeaderOrSourceTabIndex(
  titles: ReadonlyArray<string>,
  currentIndex: number
): number {
  if (currentIndex < 0 || currentIndex >= titles.length) return -1;
  const curTitle = titles[currentIndex];
  const dotIdx = curTitle.lastIndexOf('.');
  if (dotIdx <= 0 || dotIdx === curTitle.length - 1) return -1;
  const baseLower = curTitle.slice(0, dotIdx).toLowerCase();
  const extLower = curTitle.slice(dotIdx + 1).toLowerCase();

  const isSource = (C_SOURCE_EXTS as readonly string[]).includes(extLower);
  const isHeader = (C_HEADER_EXTS as readonly string[]).includes(extLower);
  if (!isSource && !isHeader) return -1;

  const candidates = isSource ? C_HEADER_EXTS : C_SOURCE_EXTS;
  for (const candExt of candidates) {
    const targetLower = `${baseLower}.${candExt}`;
    const idx = titles.findIndex((t, i) => i !== currentIndex && t.toLowerCase() === targetLower);
    if (idx !== -1) return idx;
  }
  return -1;
}
