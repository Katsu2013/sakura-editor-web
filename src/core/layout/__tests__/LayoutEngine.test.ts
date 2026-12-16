import { describe, it, expect } from 'vitest';
import { LayoutEngine, getCharWidth } from '../LayoutEngine';

describe('LayoutEngine & getCharWidth', () => {
  it('calculates character widths correctly for halfwidth, fullwidth, and tabs', () => {
    // Halfwidth ASCII = 1
    expect(getCharWidth('a', 0, 4)).toBe(1);
    expect(getCharWidth('Z', 0, 4)).toBe(1);
    expect(getCharWidth('1', 0, 4)).toBe(1);

    // Halfwidth Katakana = 1
    expect(getCharWidth('ｱ', 0, 4)).toBe(1);

    // Fullwidth Hiragana/Katakana/Kanji = 2
    expect(getCharWidth('あ', 0, 4)).toBe(2);
    expect(getCharWidth('ア', 0, 4)).toBe(2);
    expect(getCharWidth('桜', 0, 4)).toBe(2);

    // Surrogate pair emoji & rare kanji = 2
    expect(getCharWidth('🌸', 0, 4)).toBe(2);
    expect(getCharWidth('𠮷', 0, 4)).toBe(2);

    // Tab stop at tabSize=4
    expect(getCharWidth('\t', 0, 4)).toBe(4);
    expect(getCharWidth('\t', 1, 4)).toBe(3);
    expect(getCharWidth('\t', 2, 4)).toBe(2);
    expect(getCharWidth('\t', 3, 4)).toBe(1);
    expect(getCharWidth('\t', 4, 4)).toBe(4);
  });

  it('wraps text at column boundaries', () => {
    // 10 columns wrap mode
    const engine = new LayoutEngine({ wrapMode: 'column', wrapColumn: 10, tabSize: 4 });
    // '1234567890123' -> 10 chars + 3 chars
    const spans = engine.layoutLogicalLine(0, '1234567890123');
    expect(spans.length).toBe(2);
    expect(spans[0].isWrappedLine).toBe(false);
    expect(spans[1].isWrappedLine).toBe(true);
    expect(spans[0].startCharIndex).toBe(0);
    expect(spans[0].endCharIndex).toBe(10);
    expect(spans[1].startCharIndex).toBe(10);
    expect(spans[1].endCharIndex).toBe(13);
  });

  it('respects Kinsoku Shori (gyoto prohibition)', () => {
    // 10 columns wrap mode: 'あああああ。' ('あああああ' = 10 cols, '。' is gyoto prohibited)
    const engine = new LayoutEngine({
      wrapMode: 'column',
      wrapColumn: 10,
      tabSize: 4,
      kinsoku: { enableKinsoku: true, enableHanging: false },
    });
    const spans = engine.layoutLogicalLine(0, 'あああああ。');
    // Because '。' cannot start a new line, the preceding 'あ' should wrap with '。'
    expect(spans.length).toBe(2);
    expect(spans[0].endCharIndex).toBe(4); // 'ああああ' (8 cols)
    expect(spans[1].startCharIndex).toBe(4); // 'あ。' (4 cols)
  });

  it('handles empty text correctly', () => {
    const engine = new LayoutEngine();
    const spans = engine.layoutLogicalLine(0, '');
    expect(spans.length).toBe(1);
    expect(spans[0].startCharIndex).toBe(0);
    expect(spans[0].endCharIndex).toBe(0);
  });
});
