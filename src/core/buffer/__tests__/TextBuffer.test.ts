import { describe, it, expect } from 'vitest';
import { TextBuffer } from '../TextBuffer';
import { UndoManager } from '../UndoManager';
import { BookmarkManager, BracketMatcher } from '../../navigation/BookmarkManager';

describe('TextBuffer', () => {
  it('correctly initializes text and line endings', () => {
    const text = '第一行\r\n第二行\r\n第三行';
    const buffer = new TextBuffer(text, 'CRLF');

    expect(buffer.getLineCount()).toBe(3);
    expect(buffer.getLine(0)).toBe('第一行');
    expect(buffer.getLine(1)).toBe('第二行');
    expect(buffer.getLine(2)).toBe('第三行');
    expect(buffer.getText()).toBe(text);
  });

  it('inserts text at arbitrary positions', () => {
    const buffer = new TextBuffer('Hello World', 'CRLF');
    buffer.insert({ line: 0, column: 5 }, ', Beautiful');
    expect(buffer.getText()).toBe('Hello, Beautiful World');
  });

  it('deletes single-line ranges correctly', () => {
    const buffer = new TextBuffer('Hello, Beautiful World', 'CRLF');
    buffer.deleteRange({
      start: { line: 0, column: 5 },
      end: { line: 0, column: 16 },
      isBoxSelect: false,
    });
    expect(buffer.getText()).toBe('Hello World');
  });

  it('deletes multi-line ranges correctly', () => {
    const text = 'Line1\r\nLine2\r\nLine3\r\nLine4';
    const buffer = new TextBuffer(text, 'CRLF');
    buffer.deleteRange({
      start: { line: 0, column: 3 },
      end: { line: 2, column: 2 },
      isBoxSelect: false,
    });
    expect(buffer.getText()).toBe('Linne3\r\nLine4');
  });

  it('converts all line endings (CRLF -> LF -> CR)', () => {
    const buffer = new TextBuffer('A\r\nB\r\nC', 'CRLF');
    buffer.convertAllLineEndings('LF');
    expect(buffer.getText()).toBe('A\nB\nC');
    expect(buffer.getLineEnding(0)).toBe('LF');

    buffer.convertAllLineEndings('CR');
    expect(buffer.getText()).toBe('A\rB\rC');
    expect(buffer.getLineEnding(0)).toBe('CR');

    buffer.convertAllLineEndings('CRLF');
    expect(buffer.getText()).toBe('A\r\nB\r\nC');
    expect(buffer.getLineEnding(0)).toBe('CRLF');
  });

  it('handles surrogate pair characters (emoji & rare kanji) safely', () => {
    const text = 'サクラ🌸エディタ𠮷野家';
    const buffer = new TextBuffer(text, 'CRLF');
    expect(buffer.getLine(0)).toBe(text);

    // Insert after emoji (🌸 is 2 code units: \uD83C\uDF38)
    // 'サクラ' is 3 code units, 🌸 is 2 units -> index 5
    buffer.insert({ line: 0, column: 5 }, '[挿入]');
    expect(buffer.getLine(0)).toBe('サクラ🌸[挿入]エディタ𠮷野家');
  });

  it('preserves mixed line endings (CRLF, LF, CR) and increments version on setLineEnding', () => {
    const mixed = 'Line1\r\nLine2\nLine3\rLine4';
    const buffer = new TextBuffer(mixed, 'CRLF');

    expect(buffer.getLineCount()).toBe(4);
    expect(buffer.getLineEnding(0)).toBe('CRLF');
    expect(buffer.getLineEnding(1)).toBe('LF');
    expect(buffer.getLineEnding(2)).toBe('CR');
    expect(buffer.getText()).toBe(mixed);
    expect(buffer.getText('LF')).toBe('Line1\nLine2\nLine3\nLine4');

    const prevVer = buffer.getVersion();
    buffer.setLineEnding(1, 'CRLF');
    expect(buffer.getVersion()).toBeGreaterThan(prevVer);
    expect(buffer.getText()).toBe('Line1\r\nLine2\r\nLine3\rLine4');
  });

  it('tracks incremental dirty line numbers across versions for multi-pane syntax cache invalidation', () => {
    const lines = Array.from({ length: 200 }, (_, i) => `line ${i}`);
    const buffer = new TextBuffer(lines.join('\n'), 'LF');
    const v0 = buffer.getVersion();
    expect(buffer.getMinDirtyLineSince(v0)).toBe(-1);

    buffer.insert({ line: 150, column: 0 }, 'X');
    const v1 = buffer.getVersion();
    expect(buffer.getMinDirtyLineSince(v0)).toBe(150);

    buffer.insert({ line: 120, column: 0 }, 'Y');
    expect(buffer.getMinDirtyLineSince(v0)).toBe(120);
    expect(buffer.getMinDirtyLineSince(v1)).toBe(120);
  });

  it('shifts modifiedLines accurately on multi-line insert, deleteRange, and deleteLines', () => {
    const buffer = new TextBuffer('L0\nL1\nL2\nL3', 'LF');
    buffer.replaceLine(2, 'L2-mod');
    expect(buffer.isLineModified(2)).toBe(true);

    // 行0に改行を2つ挿入すると、旧行2は行4へシフトする
    buffer.insert({ line: 0, column: 0 }, 'A\nB\n');
    expect(buffer.isLineModified(4)).toBe(true);
    expect(buffer.getLine(4)).toBe('L2-mod');

    // 行0を削除すると、旧行4は行3へシフトする
    buffer.deleteLines([0]);
    expect(buffer.isLineModified(3)).toBe(true);
    expect(buffer.getLine(3)).toBe('L2-mod');
  });

  it('performs visual-column accurate box select getTextInRange, deleteBox, and insertBox on fullwidth Japanese text', () => {
    // 'あいうえお': visual cols あ[0..2), い[2..4), う[4..6), え[6..8), お[8..10)
    const buffer = new TextBuffer('あいうえお\r\nかきくけこ', 'CRLF');
    const boxRange = {
      start: { line: 0, column: 0 },
      end: { line: 1, column: 0 },
      isBoxSelect: true,
      boxStartCol: 2,
      boxEndCol: 6,
    };
    expect(buffer.getTextInRange(boxRange, 4)).toBe('いう\r\nきく');

    buffer.deleteBox(0, 1, 2, 6, 4);
    expect(buffer.getLine(0)).toBe('あえお');
    expect(buffer.getLine(1)).toBe('かけこ');

    buffer.insertBox(0, 1, 2, ['XX', 'YY'], 4);
    expect(buffer.getLine(0)).toBe('あXXえお');
    expect(buffer.getLine(1)).toBe('かYYけこ');
  });

  it('early-exits visualColsToCharRange once endVisualCol is reached on long lines (P11)', () => {
    const longLine = 'abcdef' + 'x'.repeat(100_000);
    const res = TextBuffer.visualColsToCharRange(longLine, 0, 4, 4);
    expect(res).toEqual({ startIdx: 0, endIdx: 4, startVCol: 0, endVCol: 4 });

    const tabAndWide = 'あ\tBCDEF' + 'y'.repeat(10_000);
    // 'あ' = cols 0..2, '\t' = cols 2..4, 'B' = cols 4..5
    expect(TextBuffer.visualColsToCharRange(tabAndWide, 2, 5, 4)).toEqual({
      startIdx: 1,
      endIdx: 3,
      startVCol: 2,
      endVCol: 5,
    });
  });

  it('inserts 200,000+ lines without RangeError and keeps lineEndings synchronized (S06)', () => {
    const buffer = new TextBuffer('HEAD\r\nTAIL', 'CRLF');
    const pasteCount = 200_000;
    const pasteText = Array.from({ length: pasteCount }, (_, i) => `L${i}`).join('\n');

    const prevVer = buffer.getVersion();
    const endPos = buffer.insert({ line: 0, column: 4 }, pasteText, false);

    expect(buffer.getVersion()).toBeGreaterThan(prevVer);
    expect(buffer.getLineCount()).toBe(pasteCount + 1);
    expect(buffer.getLine(0)).toBe('HEADL0');
    expect(buffer.getLine(1)).toBe('L1');
    expect(buffer.getLine(pasteCount - 1)).toBe(`L${pasteCount - 1}`);
    expect(buffer.getLine(pasteCount)).toBe('TAIL');
    expect(endPos).toEqual({ line: pasteCount - 1, column: `L${pasteCount - 1}`.length });
    // All inserted line endings match defaultLineEnding ('CRLF'), and original line 0's CRLF stays before TAIL
    expect(buffer.getLineEnding(0)).toBe('CRLF');
    expect(buffer.getLineEnding(pasteCount - 1)).toBe('CRLF');

    // Deleting the huge range back restores exact original text
    buffer.deleteRange({
      start: { line: 0, column: 4 },
      end: endPos,
      isBoxSelect: false,
    });
    expect(buffer.getText()).toBe('HEAD\r\nTAIL');
  });

  it('preserves input CRLF/LF/CR endings when preserveInputEndings is true and changes only input EOL via setDefaultLineEnding (C08)', () => {
    const buffer = new TextBuffer('First\r\nSecond', 'CRLF');

    // Changing defaultLineEnding must NOT mutate existing lineEndings
    buffer.setDefaultLineEnding('LF');
    expect(buffer.getDefaultLineEnding()).toBe('LF');
    expect(buffer.getLineEnding(0)).toBe('CRLF');
    expect(buffer.getText()).toBe('First\r\nSecond');

    // Default insert (preserveInputEndings = false) uses new defaultLineEnding ('LF')
    buffer.insert({ line: 1, column: 6 }, '\r\nThird');
    expect(buffer.getLineEnding(0)).toBe('CRLF');
    expect(buffer.getLineEnding(1)).toBe('LF');
    expect(buffer.getText()).toBe('First\r\nSecond\nThird');

    // preserveInputEndings = true keeps each inserted line's exact CRLF / LF / CR
    buffer.insert({ line: 2, column: 5 }, '\r\nA\nB\rC', true);
    expect(buffer.getText()).toBe('First\r\nSecond\nThird\r\nA\nB\rC');
    expect(buffer.getLineEnding(0)).toBe('CRLF');
    expect(buffer.getLineEnding(1)).toBe('LF');
    expect(buffer.getLineEnding(2)).toBe('CRLF');
    expect(buffer.getLineEnding(3)).toBe('LF');
    expect(buffer.getLineEnding(4)).toBe('CR');

    // Explicit convertAllLineEndings still converts the whole buffer
    buffer.convertAllLineEndings('CR');
    expect(buffer.getText()).toBe('First\rSecond\rThird\rA\rB\rC');
  });

  it('replaces logical line ranges while preserving unselected lines and mixed line endings', () => {
    const buffer = new TextBuffer('L0\r\nL1\nL2\rL3', 'CRLF');

    // Shrink at EOF: replace [2, 3] with 1 line
    buffer.replaceLineRange(2, 3, ['MERGED']);
    expect(buffer.getText()).toBe('L0\r\nL1\nMERGED');
    expect(buffer.getLineEnding(0)).toBe('CRLF');
    expect(buffer.getLineEnding(1)).toBe('LF');

    // Expand in middle: replace [1, 1] with 2 lines
    buffer.replaceLineRange(1, 1, ['X', 'Y']);
    expect(buffer.getText()).toBe('L0\r\nX\r\nY\nMERGED');
    expect(buffer.getLineEnding(0)).toBe('CRLF');
    expect(buffer.getLineEnding(1)).toBe('CRLF');
    expect(buffer.getLineEnding(2)).toBe('LF');

    // Delete middle lines completely (empty replacement)
    buffer.replaceLineRange(1, 2, []);
    expect(buffer.getText()).toBe('L0\r\nMERGED');

    // Delete trailing line completely
    buffer.replaceLineRange(1, 1, []);
    expect(buffer.getText()).toBe('L0');
  });
});

describe('UndoManager (S17 + P03)', () => {
  it('stores and restores lineEnding, encoding, and hasBom alongside text/cursor/selection (S17)', () => {
    const um = new UndoManager(50, 'A\r\nB');
    expect(um.isClean('A\r\nB')).toBe(true);

    // Step 1: CRLF -> LF conversion
    um.pushState({
      text: 'A\r\nB',
      cursor: { line: 0, column: 1 },
      selection: null,
      lineEnding: 'CRLF',
      encoding: 'UTF-8',
      hasBom: false,
    });

    // Step 2: encoding/BOM-only change (text unchanged: 'A\nB') must NOT be dropped
    um.pushState({
      text: 'A\nB',
      cursor: { line: 1, column: 0 },
      selection: { start: { line: 0, column: 0 }, end: { line: 0, column: 1 }, isBoxSelect: false },
      lineEnding: 'LF',
      encoding: 'UTF-8',
      hasBom: false,
    });

    expect(um.getUndoCount()).toBe(2);

    // Undo Step 2 (currently UTF-16LE + BOM, text 'A\nB')
    const back1 = um.undo({
      text: 'A\nB',
      cursor: { line: 1, column: 1 },
      selection: null,
      lineEnding: 'LF',
      encoding: 'UTF-16LE',
      hasBom: true,
    });
    expect(back1).toEqual({
      text: 'A\nB',
      cursor: { line: 1, column: 0 },
      selection: { start: { line: 0, column: 0 }, end: { line: 0, column: 1 }, isBoxSelect: false },
      lineEnding: 'LF',
      encoding: 'UTF-8',
      hasBom: false,
    });
    expect(um.isClean(back1!.text)).toBe(false);

    // Undo Step 1 -> back to original CRLF
    const back2 = um.undo(back1!);
    expect(back2).toEqual({
      text: 'A\r\nB',
      cursor: { line: 0, column: 1 },
      selection: null,
      lineEnding: 'CRLF',
      encoding: 'UTF-8',
      hasBom: false,
    });
    expect(um.isClean(back2!.text)).toBe(true);
    expect(um.canUndo()).toBe(false);
    expect(um.canRedo()).toBe(true);

    // Redo Step 1 and Step 2
    const fwd1 = um.redo(back2!);
    expect(fwd1?.text).toBe('A\nB');
    expect(fwd1?.lineEnding).toBe('LF');
    expect(fwd1?.encoding).toBe('UTF-8');
    expect(fwd1?.hasBom).toBe(false);

    const fwd2 = um.redo(fwd1!);
    expect(fwd2?.text).toBe('A\nB');
    expect(fwd2?.encoding).toBe('UTF-16LE');
    expect(fwd2?.hasBom).toBe(true);
    expect(um.canRedo()).toBe(false);
  });

  it('stores compact string deltas on multi-MB documents without duplicating full text per step (P03)', () => {
    const base = 'abcdefghij'.repeat(100_000); // 1,000,000 chars
    const um = new UndoManager(100, base);

    let current = base;
    const history: string[] = [base];
    const editCount = 20;

    for (let i = 0; i < editCount; i++) {
      um.pushState({
        text: current,
        cursor: { line: 0, column: i * 100 },
        selection: null,
      });
      const pos = 500_000 + i * 10;
      current = current.slice(0, pos) + `[E${i}]` + current.slice(pos + 2);
      history.push(current);
    }

    // 20 edits on a 1MB string should store only tiny deltas (< 2KB total), NOT 20MB!
    expect(um.getUndoCount()).toBe(editCount);
    expect(um.getStoredPatchChars()).toBeLessThan(1000);

    // Undo all 20 steps and verify exact text equality at every step
    for (let i = editCount - 1; i >= 0; i--) {
      const prev = um.undo({ text: current, cursor: { line: 0, column: 0 }, selection: null });
      expect(prev).not.toBeNull();
      expect(prev!.text).toBe(history[i]);
      current = prev!.text;
    }
    expect(um.isClean(current)).toBe(true);

    // Redo all 20 steps and verify exact text equality at every step
    for (let i = 1; i <= editCount; i++) {
      const next = um.redo({ text: current, cursor: { line: 0, column: 0 }, selection: null });
      expect(next).not.toBeNull();
      expect(next!.text).toBe(history[i]);
      current = next!.text;
    }
    expect(um.getStoredPatchChars()).toBeLessThan(1000);

    // setMaxSize & markClean
    um.setMaxSize(5);
    expect(um.getUndoCount()).toBe(5);
    um.markClean(current);
    expect(um.isClean(current)).toBe(true);
  });
});

describe('BookmarkManager (C10)', () => {
  it('supports toggleRange, setRange, snapshot/restore, and shifts bookmarks cleanly on line edits', () => {
    const bm = new BookmarkManager();

    // Multi-line toggleRange (including reversed selection order)
    bm.toggleRange(4, 2);
    expect(bm.getBookmarkedLines()).toEqual([2, 3, 4]);

    // Toggling overlapping range inverts each line in range
    bm.toggleRange(3, 5);
    expect(bm.getBookmarkedLines()).toEqual([2, 5]);

    // Prepend 2 lines before line 0 -> bookmarks shift +2
    bm.adjustForLineEdit(0, 0, 2);
    expect(bm.getBookmarkedLines()).toEqual([4, 7]);

    // Split line 4 into 2 lines (Enter on bookmarked line 4) -> 4 stays, 7 shifts to 8
    bm.adjustForLineEdit(4, 1, 2);
    expect(bm.getBookmarkedLines()).toEqual([4, 8]);

    // Save snapshot for Undo
    const snap = bm.getSnapshot();
    expect(snap).toEqual([4, 8]);

    // Join lines 4..6 into line 4 (removed=3, inserted=1) -> 4 stays, 8 shifts to 6
    bm.adjustForLineEdit(4, 3, 1);
    expect(bm.getBookmarkedLines()).toEqual([4, 6]);

    // Delete whole line 4 (removed=1, inserted=0) -> 4 removed, 6 shifts to 5
    bm.adjustForLineEdit(4, 1, 0);
    expect(bm.getBookmarkedLines()).toEqual([5]);

    // Restore snapshot (Undo)
    bm.restoreSnapshot(snap);
    expect(bm.getBookmarkedLines()).toEqual([4, 8]);

    // setRange
    bm.setRange(1, 3, true);
    expect(bm.getBookmarkedLines()).toEqual([1, 2, 3, 4, 8]);
    bm.setRange(2, 4, false);
    expect(bm.getBookmarkedLines()).toEqual([1, 8]);
  });
});

describe('BracketMatcher (§5.4.4)', () => {
  it('matches bracket immediately before cursor (e.g. foo()|) while prioritizing character at cursor', () => {
    const buffer = new TextBuffer('foo()\nbar(baz)', 'LF');

    // Cursor right after ')' in 'foo()|' (col 5) -> matches '(' at col 3
    expect(BracketMatcher.findMatchingBracket(buffer, { line: 0, column: 5 })).toEqual({
      line: 0,
      column: 3,
    });

    // Cursor right after '(' in 'bar(|baz)' (col 4) -> matches ')' at col 7
    expect(BracketMatcher.findMatchingBracket(buffer, { line: 1, column: 4 })).toEqual({
      line: 1,
      column: 7,
    });

    // Cursor directly on ')' in 'foo(|)' (col 4) prioritizes ')' -> matches '(' at col 3
    expect(BracketMatcher.findMatchingBracket(buffer, { line: 0, column: 4 })).toEqual({
      line: 0,
      column: 3,
    });
  });

  it('ignores ASCII brackets inside quoted strings and // line comments, unless starting bracket is inside one', () => {
    const code = [
      'function demo() {',
      '  const a = "}"; // }',
      "  const b = '\\'}'; // { not a brace",
      '  return [1, 2];',
      '}',
    ].join('\n');
    const buffer = new TextBuffer(code, 'LF');

    // Forward scan from '{' at line 0 col 16 skips strings and comments to reach line 4 col 0
    expect(BracketMatcher.findMatchingBracket(buffer, { line: 0, column: 16 })).toEqual({
      line: 4,
      column: 0,
    });

    // Backward scan from '}' at line 4 col 0 (and cursor after '}' at col 1) reaches line 0 col 16
    expect(BracketMatcher.findMatchingBracket(buffer, { line: 4, column: 0 })).toEqual({
      line: 0,
      column: 16,
    });
    expect(BracketMatcher.findMatchingBracket(buffer, { line: 4, column: 1 })).toEqual({
      line: 0,
      column: 16,
    });

    // Fallback: starting bracket inside a string still matches its peer inside the string
    const strBuf = new TextBuffer('const s = "(hello)";', 'LF');
    expect(BracketMatcher.findMatchingBracket(strBuf, { line: 0, column: 11 })).toEqual({
      line: 0,
      column: 17,
    });
  });

  it('enforces MAX_BRACKET_SCAN_LINES scan limit to avoid full-file stalls on unclosed brackets', () => {
    const withinLimitLines = ['{', ...Array.from({ length: BracketMatcher.MAX_BRACKET_SCAN_LINES - 1 }, () => 'x'), '}'];
    const bufWithin = new TextBuffer(withinLimitLines.join('\n'), 'LF');
    expect(BracketMatcher.findMatchingBracket(bufWithin, { line: 0, column: 0 })).toEqual({
      line: BracketMatcher.MAX_BRACKET_SCAN_LINES,
      column: 0,
    });

    const overLimitLines = ['{', ...Array.from({ length: BracketMatcher.MAX_BRACKET_SCAN_LINES }, () => 'x'), '}'];
    const bufOver = new TextBuffer(overLimitLines.join('\n'), 'LF');
    expect(BracketMatcher.findMatchingBracket(bufOver, { line: 0, column: 0 })).toBeNull();
    // Backward over-limit check as well
    expect(
      BracketMatcher.findMatchingBracket(bufOver, { line: BracketMatcher.MAX_BRACKET_SCAN_LINES + 1, column: 0 })
    ).toBeNull();
  });
});

describe('TextBuffer Chapter 12 P1 regressions (S24 / S26)', () => {
  it('preserves mixed EOLs in getTextInRange (non-box) and deleteRange (S24)', () => {
    const buf = new TextBuffer('a\nb\r\nc\rd', 'CRLF');
    const range = {
      start: { line: 0, column: 0 },
      end: { line: 3, column: 1 },
      isBoxSelect: false,
    };
    expect(buf.getTextInRange(range)).toBe('a\nb\r\nc\rd');
    const del = buf.deleteRange(range);
    expect(del.deletedText).toBe('a\nb\r\nc\rd');
  });

  it('tracks min/max dirty range and lineCountChanged in getDirtyRangeSince (S26)', () => {
    const buf = new TextBuffer('l0\nl1\nl2\nl3\nl4', 'LF');
    const v0 = buf.getVersion();
    expect(buf.getDirtyRangeSince(v0)).toBeNull();

    buf.replaceLine(2, 'l2-mod');
    expect(buf.getDirtyRangeSince(v0)).toEqual({
      minLine: 2,
      maxLine: 2,
      lineCountChanged: false,
    });

    buf.replaceLine(4, 'l4-mod');
    expect(buf.getDirtyRangeSince(v0)).toEqual({
      minLine: 2,
      maxLine: 4,
      lineCountChanged: false,
    });
    expect(buf.getMinDirtyLineSince(v0)).toBe(2);

    const v1 = buf.getVersion();
    buf.insert({ line: 1, column: 2 }, '\nnew');
    expect(buf.getDirtyRangeSince(v1)).toEqual({
      minLine: 1,
      maxLine: 2,
      lineCountChanged: true,
    });
  });

  it('splits, preserves, edits, and inserts Unicode EOLs (NEL/PS/LS) without rewriting existing lines', () => {
    // 1. Mixed CRLF / LF / CR / NEL / PS / LS round-trip
    const mixed = 'a\r\nb\nc\rd\u0085e\u2029f\u2028g';
    const buf = new TextBuffer(mixed);
    expect(buf.getLineCount()).toBe(7);
    expect([
      buf.getLineEnding(0),
      buf.getLineEnding(1),
      buf.getLineEnding(2),
      buf.getLineEnding(3),
      buf.getLineEnding(4),
      buf.getLineEnding(5),
    ]).toEqual(['CRLF', 'LF', 'CR', 'NEL', 'PS', 'LS']);
    expect(buf.getText()).toBe(mixed);

    // 2. Changing default input EOL must NOT modify existing line endings
    const vBefore = buf.getVersion();
    buf.setDefaultLineEnding('NEL');
    expect(buf.getVersion()).toBe(vBefore);
    expect(buf.getLineEnding(0)).toBe('CRLF');
    expect(buf.getText()).toBe(mixed);

    // 3. Pressing Enter inserts active defaultLineEnding (NEL / PS / LS)
    buf.insert({ line: 6, column: 1 }, '\nh');
    expect(buf.getLineEnding(6)).toBe('NEL');
    expect(buf.getLine(7)).toBe('h');

    buf.setDefaultLineEnding('PS');
    buf.insert({ line: 7, column: 1 }, '\ni');
    expect(buf.getLineEnding(7)).toBe('PS');

    buf.setDefaultLineEnding('LS');
    buf.insert({ line: 8, column: 1 }, '\nj');
    expect(buf.getLineEnding(8)).toBe('LS');
    expect(buf.getText()).toBe(`${mixed}\u0085h\u2029i\u2028j`);

    // 4. Range read and delete preserve exact NEL/PS/LS characters
    const sel = {
      start: { line: 3, column: 0 },
      end: { line: 6, column: 1 },
      isBoxSelect: false,
    };
    expect(buf.getTextInRange(sel)).toBe('d\u0085e\u2029f\u2028g');
    const del = buf.deleteRange(sel);
    expect(del.deletedText).toBe('d\u0085e\u2029f\u2028g');
    expect(buf.getLineEnding(0)).toBe('CRLF');
    expect(buf.getLineEnding(1)).toBe('LF');
    expect(buf.getLineEnding(2)).toBe('CR');

    // 5. Paste with preserveInputEndings keeps incoming NEL/PS/LS
    const pasteBuf = new TextBuffer('x\r\ny');
    pasteBuf.insert({ line: 1, column: 1 }, '1\u00852\u20293\u20284', true);
    expect(pasteBuf.getText()).toBe('x\r\ny1\u00852\u20293\u20284');
  });
});
