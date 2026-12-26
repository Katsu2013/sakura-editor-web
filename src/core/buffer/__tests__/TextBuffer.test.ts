import { describe, it, expect } from 'vitest';
import { TextBuffer } from '../TextBuffer';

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
});
