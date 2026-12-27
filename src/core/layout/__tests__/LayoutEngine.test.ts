import { describe, it, expect, vi } from 'vitest';
import { LayoutEngine, getCharWidth } from '../LayoutEngine';
import { LineMap } from '../LineMap';
import { TextBuffer } from '../../buffer/TextBuffer';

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

  it('tracks maxVisualColumn dynamically up to 10240+ columns across rebuildAll and updateLogicalLine', () => {
    const longLine = 'A'.repeat(10240);
    const buffer = new TextBuffer(`short\r\n${longLine}\r\nあいう`, 'CRLF');
    const engine = new LayoutEngine({ wrapMode: 'none', wrapColumn: 10240, tabSize: 4 });
    const lineMap = new LineMap(buffer, engine);

    expect(lineMap.getMaxVisualColumn()).toBe(10240);

    // Expanding line 0 beyond 10240 updates maxVisualColumn incrementally
    buffer.replaceLine(0, 'B'.repeat(12000));
    lineMap.updateLogicalLine(0);
    expect(lineMap.getMaxVisualColumn()).toBe(12000);

    // Shrinking the widest line recomputes maxVisualColumn accurately
    buffer.replaceLine(0, 'tiny');
    lineMap.updateLogicalLine(0);
    expect(lineMap.getMaxVisualColumn()).toBe(10240);

    buffer.replaceLine(1, 'small');
    lineMap.updateLogicalLine(1);
    // 'あいう' = 6 visual columns
    expect(lineMap.getMaxVisualColumn()).toBe(6);
  });

  it('supports English word wrap and granular head/tail kinsoku toggles', () => {
    const wordWrapEng = new LayoutEngine({
      wrapMode: 'column',
      wrapColumn: 10,
      tabSize: 4,
      kinsoku: { enableKinsoku: true, enableWordWrap: true },
    });
    // 'hello world' -> 'hello ' (6) + 'world' (5) instead of splitting 'world' at col 10
    const spans = wordWrapEng.layoutLogicalLine(0, 'hello world');
    expect(spans.length).toBe(2);
    expect('hello world'.slice(spans[0].startCharIndex, spans[0].endCharIndex)).toBe('hello ');
    expect('hello world'.slice(spans[1].startCharIndex, spans[1].endCharIndex)).toBe('world');

    // Disabling head kinsoku allows '。' at start of wrapped line
    const noHeadKinsoku = new LayoutEngine({
      wrapMode: 'column',
      wrapColumn: 10,
      tabSize: 4,
      kinsoku: { enableKinsoku: true, enableHeadKinsoku: false, enableHanging: false },
    });
    const noHeadSpans = noHeadKinsoku.layoutLogicalLine(0, 'あああああ。');
    expect(noHeadSpans.length).toBe(2);
    expect(noHeadSpans[0].endCharIndex).toBe(5);
    expect(noHeadSpans[1].startCharIndex).toBe(5);
  });

  it('preserves free-cursor visual column beyond end-of-line instead of snapping back to column 0', () => {
    const buffer = new TextBuffer('abc\r\nあいう', 'CRLF');
    const engine = new LayoutEngine({ wrapMode: 'none', wrapColumn: 80, tabSize: 4 });
    const lineMap = new LineMap(buffer, engine);

    // Line 0: 'abc' (len=3, endVCol=3), free cursor at col 10 -> visualColumn 10
    expect(lineMap.logicalToVisual({ line: 0, column: 10 })).toEqual({ visualLine: 0, visualColumn: 10 });
    // Line 1: 'あいう' (len=3, endVCol=6), free cursor at col 5 (+2 past EOL) -> visualColumn 8
    expect(lineMap.logicalToVisual({ line: 1, column: 5 })).toEqual({ visualLine: 1, visualColumn: 8 });
  });

  it('incrementally updates multi-line edits and cross-pane syncBufferVersion without full rebuild (P01)', () => {
    const initialLines = Array.from({ length: 20_000 }, (_, i) => `Line ${i}: content`);
    const buffer = new TextBuffer(initialLines.join('\n'), 'LF');
    const engine1 = new LayoutEngine({ wrapMode: 'column', wrapColumn: 80, tabSize: 4 });
    const engine2 = new LayoutEngine({ wrapMode: 'column', wrapColumn: 80, tabSize: 4 });

    const pane1Map = new LineMap(buffer, engine1);
    const pane2Map = new LineMap(buffer, engine2);

    const spy1 = vi.spyOn(engine1, 'layoutLogicalLine');
    const spy2 = vi.spyOn(engine2, 'layoutLogicalLine');

    // Insert a newline at line 5 (1 logical line -> 2 logical lines)
    buffer.insert({ line: 5, column: 6 }, '\n');
    pane1Map.applyLogicalLineChange(5, 1, 2, 80);

    // Only the 2 affected lines should have been re-laid out (NOT all 20,001 lines!)
    expect(spy1).toHaveBeenCalledTimes(2);
    expect(pane1Map.getVisualLineCount()).toBe(20_001);
    expect(pane1Map.getSpan(6)?.logicalLine).toBe(6);
    expect(pane1Map.getSpan(20_000)?.logicalLine).toBe(20_000);
    expect(pane1Map.logicalToVisual({ line: 19_999, column: 3 })).toEqual({
      visualLine: 19_999,
      visualColumn: 3,
    });

    // Pane 2 syncs via syncBufferVersion() and ALSO only re-lays out 2 lines!
    expect(pane2Map.syncBufferVersion(80)).toBe(true);
    expect(spy2).toHaveBeenCalledTimes(2);
    expect(pane2Map.getVisualLineCount()).toBe(20_001);
    expect(pane2Map.syncBufferVersion(80)).toBe(false);

    // Delete 3 lines (join lines 5..7 into 1) and verify exact match with a fresh LineMap
    spy1.mockClear();
    buffer.deleteRange({
      start: { line: 5, column: 2 },
      end: { line: 7, column: 4 },
      isBoxSelect: false,
    });
    pane1Map.applyLogicalLineChange(5, 3, 1, 80);
    expect(spy1).toHaveBeenCalledTimes(1);

    const reference = new LineMap(buffer, new LayoutEngine({ wrapMode: 'column', wrapColumn: 80, tabSize: 4 }));
    expect(pane1Map.getVisualLineCount()).toBe(reference.getVisualLineCount());
    for (const checkLine of [0, 4, 5, 6, 100, buffer.getLineCount() - 1]) {
      expect(pane1Map.logicalToVisual({ line: checkLine, column: 2 })).toEqual(
        reference.logicalToVisual({ line: checkLine, column: 2 })
      );
      expect(pane1Map.getSpan(checkLine)?.logicalLine).toBe(reference.getSpan(checkLine)?.logicalLine);
    }

    // Multi-delta sync on Pane 2 coalesces and matches reference
    spy2.mockClear();
    buffer.insert({ line: 10, column: 0 }, 'EXTRA\n');
    expect(pane2Map.syncBufferVersion(80)).toBe(true);
    expect(spy2.mock.calls.length).toBeLessThan(20);
    expect(pane2Map.getVisualLineCount()).toBe(buffer.getLineCount());
    expect(pane2Map.getSpan(pane2Map.getVisualLineCount() - 1)?.logicalLine).toBe(buffer.getLineCount() - 1);
  });

  it('uses binary search on long unwrapped and heavily wrapped lines with exact fullwidth/TAB/surrogate/free-cursor coordinates (P08)', () => {
    // 1. Long unwrapped line (100,000+ chars with ASCII, fullwidth, TAB, surrogate pair)
    const prefix = 'A\tあ🌸𠮷B';
    const tail = 'x'.repeat(100_000);
    const longText = prefix + tail;
    const buf1 = new TextBuffer(longText, 'LF');
    const map1 = new LineMap(buf1, new LayoutEngine({ wrapMode: 'none', wrapColumn: 80, tabSize: 4 }));

    // Verify prefix char positions:
    // idx 0: 'A' [0..1)
    // idx 1: '\t' [1..4) -> mid 2.5
    // idx 2: 'あ' [4..6) -> mid 5.0
    // idx 3..4: '🌸' [6..8) -> mid 7.0 (low surrogate at idx 4 snaps to idx 5)
    // idx 5..6: '𠮷' [8..10) -> mid 9.0 (low surrogate at idx 6 snaps to idx 7)
    // idx 7: 'B' [10..11)
    expect(map1.visualToLogical(0, 0)).toEqual({ line: 0, column: 0 });
    expect(map1.visualToLogical(0, 1)).toEqual({ line: 0, column: 1 });
    expect(map1.visualToLogical(0, 2)).toEqual({ line: 0, column: 1 });
    expect(map1.visualToLogical(0, 3)).toEqual({ line: 0, column: 2 });
    expect(map1.visualToLogical(0, 4)).toEqual({ line: 0, column: 2 });
    expect(map1.visualToLogical(0, 5)).toEqual({ line: 0, column: 3 });
    expect(map1.visualToLogical(0, 6)).toEqual({ line: 0, column: 3 });
    expect(map1.visualToLogical(0, 7)).toEqual({ line: 0, column: 5 }); // snapped past 🌸
    expect(map1.visualToLogical(0, 8)).toEqual({ line: 0, column: 5 });
    expect(map1.visualToLogical(0, 9)).toEqual({ line: 0, column: 7 }); // snapped past 𠮷
    expect(map1.visualToLogical(0, 10)).toEqual({ line: 0, column: 7 });
    expect(map1.visualToLogical(0, 11)).toEqual({ line: 0, column: 8 });

    // Near end of 100,000-char line
    const endVCol = 11 + 100_000;
    expect(map1.visualToLogical(0, endVCol - 1)).toEqual({ line: 0, column: longText.length - 1 });
    expect(map1.visualToLogical(0, endVCol)).toEqual({ line: 0, column: longText.length });
    expect(map1.logicalToVisual({ line: 0, column: longText.length })).toEqual({
      visualLine: 0,
      visualColumn: endVCol,
    });
    // Free cursor past EOL
    expect(map1.getVisualPos({ line: 0, column: longText.length + 15 })).toEqual({
      visualLine: 0,
      visualColumn: endVCol + 15,
    });

    // 2. Heavily wrapped line (100,000 chars at wrap=80 -> 1,250 spans)
    const wrappedLine = '0123456789'.repeat(10_000);
    const buf2 = new TextBuffer(wrappedLine, 'LF');
    const map2 = new LineMap(buf2, new LayoutEngine({ wrapMode: 'column', wrapColumn: 80, tabSize: 4 }));
    expect(map2.getVisualLineCount()).toBe(1250);

    // Wrap boundary (C39): col 80 resolves to the start of span 1 (visualColumn 0), col 81 to span 1 col 1
    expect(map2.logicalToVisual({ line: 0, column: 80 })).toEqual({ visualLine: 1, visualColumn: 0 });
    expect(map2.logicalToVisual({ line: 0, column: 81 })).toEqual({ visualLine: 1, visualColumn: 1 });
    // Near end of wrapped line (span 1249)
    expect(map2.logicalToVisual({ line: 0, column: 99_995 })).toEqual({ visualLine: 1249, visualColumn: 75 });
    expect(map2.logicalToVisual({ line: 0, column: 100_000 })).toEqual({ visualLine: 1249, visualColumn: 80 });
    // Free cursor past wrapped EOL
    expect(map2.logicalToVisual({ line: 0, column: 100_005 })).toEqual({ visualLine: 1249, visualColumn: 85 });
  });

  it('computes exact visualColumns end values on word-wrap, head-kinsoku, and tail-kinsoku rollback (§5.5.1)', () => {
    // 1. Word wrap: 'hello world' at wrapColumn=10 -> 'hello ' (6 cols) + 'world' (5 cols)
    const wordWrapEng = new LayoutEngine({
      wrapMode: 'column',
      wrapColumn: 10,
      tabSize: 4,
      kinsoku: { enableKinsoku: true, enableWordWrap: true },
    });
    const wordSpans = wordWrapEng.layoutLogicalLine(0, 'hello world');
    expect(wordSpans).toHaveLength(2);
    expect(wordSpans[0].endCharIndex).toBe(6);
    expect(wordSpans[0].visualColumns).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(wordSpans[1].visualColumns).toEqual([0, 1, 2, 3, 4, 5]);

    // 2. Head kinsoku: 'あああああ。' at wrapColumn=10, enableHanging=false -> 'ああああ' (8 cols) + 'あ。' (4 cols)
    const headEng = new LayoutEngine({
      wrapMode: 'column',
      wrapColumn: 10,
      tabSize: 4,
      kinsoku: { enableKinsoku: true, enableHeadKinsoku: true, enableHanging: false },
    });
    const headSpans = headEng.layoutLogicalLine(0, 'あああああ。');
    expect(headSpans).toHaveLength(2);
    expect(headSpans[0].endCharIndex).toBe(4);
    expect(headSpans[0].visualColumns).toEqual([0, 2, 4, 6, 8]);
    expect(headSpans[1].visualColumns).toEqual([0, 2, 4]);

    // 2b. Head kinsoku pushing out a surrogate pair ('🌸'): 'ああああ🌸。'
    const surrogateHeadSpans = headEng.layoutLogicalLine(0, 'ああああ🌸。');
    expect(surrogateHeadSpans).toHaveLength(2);
    expect(surrogateHeadSpans[0].endCharIndex).toBe(4);
    expect(surrogateHeadSpans[0].visualColumns).toEqual([0, 2, 4, 6, 8]);

    // 3. Tail kinsoku: 'ああああ「あ' at wrapColumn=10 -> 'ああああ' (8 cols) + '「あ' (4 cols)
    const tailEng = new LayoutEngine({
      wrapMode: 'column',
      wrapColumn: 10,
      tabSize: 4,
      kinsoku: { enableKinsoku: true, enableTailKinsoku: true, enableHanging: false },
    });
    const tailSpans = tailEng.layoutLogicalLine(0, 'ああああ「あ');
    expect(tailSpans).toHaveLength(2);
    expect(tailSpans[0].endCharIndex).toBe(4);
    expect(tailSpans[0].visualColumns).toEqual([0, 2, 4, 6, 8]);
    expect(tailSpans[1].startCharIndex).toBe(4);
    expect(tailSpans[1].visualColumns).toEqual([0, 2, 4]);
  });

  it('returns width 0 for zero-width combining marks and variation selectors (§5.5.7)', () => {
    expect(getCharWidth('\u0301', 1, 4)).toBe(0); // Combining Acute Accent (U+0300..U+036F)
    expect(getCharWidth('\u1AB0', 1, 4)).toBe(0); // Combining Diacritical Marks Extended
    expect(getCharWidth('\u1DC0', 1, 4)).toBe(0); // Combining Diacritical Marks Supplement
    expect(getCharWidth('\u20D0', 1, 4)).toBe(0); // Combining Diacritical Marks for Symbols
    expect(getCharWidth('\uFE0F', 2, 4)).toBe(0); // Variation Selector-16 (U+FE00..U+FE0F)
    expect(getCharWidth('\uFE20', 1, 4)).toBe(0); // Combining Half Marks
    expect(getCharWidth('\u200B', 1, 4)).toBe(0); // Zero Width Space (U+200B..U+200D)
    expect(getCharWidth('\u200D', 1, 4)).toBe(0); // Zero Width Joiner
    expect(getCharWidth('\uFEFF', 0, 4)).toBe(0); // ZWNBSP / BOM
    expect(getCharWidth('\u{E0100}', 2, 4)).toBe(0); // Variation Selector Supplement (IVS)

    // Layout column progression: 'e\u0301a' has visual width 2 (e=1, combining=0, a=1)
    const engine = new LayoutEngine({ wrapMode: 'none', wrapColumn: 80, tabSize: 4 });
    const spans = engine.layoutLogicalLine(0, 'e\u0301a');
    expect(spans[0].visualColumns).toEqual([0, 1, 1, 2]);

    // IVS Kanji + U+E0100: '葛\u{E0100}a' has visual width 3 (葛=2, IVS=0, a=1)
    const ivsSpans = engine.layoutLogicalLine(0, '葛\u{E0100}a');
    expect(ivsSpans[0].visualColumns).toEqual([0, 2, 2, 2, 3]);
  });
});

describe('LineMap wrap boundary mapping (C39)', () => {
  it('maps the wrap boundary column to the start of the next visual line', () => {
    const buffer = new TextBuffer('1234567890123456789012345', 'CRLF');
    const engine = new LayoutEngine({ wrapMode: 'column', wrapColumn: 10, tabSize: 4 });
    const lineMap = new LineMap(buffer, engine);
    // spans: [0,10] [10,20] [20,25]
    expect(lineMap.logicalToVisual({ line: 0, column: 10 })).toEqual({ visualLine: 1, visualColumn: 0 });
    expect(lineMap.logicalToVisual({ line: 0, column: 20 })).toEqual({ visualLine: 2, visualColumn: 0 });
    expect(lineMap.logicalToVisual({ line: 0, column: 25 })).toEqual({ visualLine: 2, visualColumn: 5 });
    expect(lineMap.logicalToVisual({ line: 0, column: 9 })).toEqual({ visualLine: 0, visualColumn: 9 });
    // ArrowDown from column 0 must progress through every visual line (no snap-back loop)
    const pos = lineMap.visualToLogical(1, 0);
    expect(lineMap.logicalToVisual(pos).visualLine).toBe(1);
    const pos2 = lineMap.visualToLogical(2, 0);
    expect(lineMap.logicalToVisual(pos2).visualLine).toBe(2);
  });

  it('handles explicit empty kinsoku strings and consecutive tail-kinsoku opening brackets (S34 + C47)', () => {
    // Explicit empty headKinsoku must disable head-kinsoku fallback to DEFAULT_HEAD_KINSOKU
    const emptyHeadEng = new LayoutEngine({
      wrapMode: 'column',
      wrapColumn: 10,
      tabSize: 4,
      kinsoku: { enableKinsoku: true, enableHeadKinsoku: true, enableHanging: false, headKinsoku: '' },
    });
    const emptyHeadSpans = emptyHeadEng.layoutLogicalLine(0, 'あああああ。');
    expect(emptyHeadSpans).toHaveLength(2);
    expect(emptyHeadSpans[0].endCharIndex).toBe(5);

    // Consecutive opening brackets '「（' at end of wrap column must both wrap to next line
    const tailEng = new LayoutEngine({
      wrapMode: 'column',
      wrapColumn: 10,
      tabSize: 4,
      kinsoku: { enableKinsoku: true, enableTailKinsoku: true, enableHanging: false },
    });
    const tailSpans = tailEng.layoutLogicalLine(0, 'あああ「（あ');
    expect(tailSpans).toHaveLength(2);
    expect(tailSpans[0].endCharIndex).toBe(3); // 'あああ'
    expect(tailSpans[1].startCharIndex).toBe(3); // '「（あ'

    // Hanging punctuation with a surrogate pair pushes both code-unit entries into visualColumns
    const hangEng = new LayoutEngine({
      wrapMode: 'column',
      wrapColumn: 10,
      tabSize: 4,
      kinsoku: { enableKinsoku: true, enableHanging: true, hangingPunctuation: '🌸' },
    });
    const hangSpans = hangEng.layoutLogicalLine(0, 'あああああ🌸a');
    expect(hangSpans[0].endCharIndex).toBe(7); // 'あああああ' (5) + '🌸' (2 code units)
    expect(hangSpans[0].visualColumns).toEqual([0, 2, 4, 6, 8, 10, 12, 12]);
  });
});

describe('LineMap P31 lazy visualColumns & C39 preferEndOfPrevLine', () => {
  it('avoids eager visualColumns allocation in wrapMode=none and expands lazily on access (P31)', () => {
    const buffer = new TextBuffer('hello\t世界\r\nabcdefghij\r\n🌸test', 'CRLF');
    const engine = new LayoutEngine({ wrapMode: 'none', wrapColumn: 80, tabSize: 4 });
    const lineMap = new LineMap(buffer, engine);

    const span0 = lineMap.getSpan(0)!;
    expect(span0.visualColumns.length).toBe(0);
    expect(span0.endVisualColumn).toBe(12); // 'hello'(5) + tab(3->8) + '世界'(4->12)
    expect(lineMap.getMaxVisualColumn()).toBe(12);

    // Lazily expanded on logicalToVisual / ensureSpanVisualColumns
    expect(lineMap.logicalToVisual({ line: 0, column: 6 })).toEqual({ visualLine: 0, visualColumn: 8 });
    expect(span0.visualColumns.length).toBe(buffer.getLine(0).length + 1);
    expect(lineMap.visualToLogical(0, 8)).toEqual({ line: 0, column: 6 });

    // Unaccessed lines remain lazy
    expect(lineMap.getSpan(1)!.visualColumns.length).toBe(0);
  });

  it('supports preferEndOfPrevLine for wrapped-line End key display without breaking ArrowDown C39', () => {
    const buffer = new TextBuffer('1234567890123456789012345', 'CRLF');
    const engine = new LayoutEngine({ wrapMode: 'column', wrapColumn: 10, tabSize: 4 });
    const lineMap = new LineMap(buffer, engine);

    // Default C39 behavior: boundary maps to start of next visual line
    expect(lineMap.logicalToVisual({ line: 0, column: 10 })).toEqual({ visualLine: 1, visualColumn: 0 });
    // End-key affinity: boundary displays at end of current visual line
    expect(lineMap.logicalToVisual({ line: 0, column: 10 }, true)).toEqual({ visualLine: 0, visualColumn: 10 });
    expect(lineMap.logicalToVisual({ line: 0, column: 20 }, true)).toEqual({ visualLine: 1, visualColumn: 10 });
  });
});
