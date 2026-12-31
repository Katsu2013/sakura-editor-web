import { describe, it, expect } from 'vitest';
import {
  DEFAULT_PAGE_SETUP_SETTINGS,
  PAPER_DIMENSIONS,
  PAPER_LABELS,
  calculatePrintPages,
  fontHeightTenthMmToPt,
  formatHeaderFooter,
  getCharWidth,
  getLineWidth,
  getLinesPerPage,
  getPrintGridMetrics,
  getWrapColumn,
  parseHeaderFooterSections,
  resolveHeaderFooterSections,
  resolvePrintFontFamily,
  wrapLineByWidth,
} from '../PrintEngine';
import { getCharWidth as layoutGetCharWidth } from '../../layout/LayoutEngine';

describe('PrintEngine (C14 + C36)', () => {
  it('escapes && before splitting &l/&c/&r and before macro expansion (C36)', () => {
    // 'A&&rB' must NOT split on &r; it unescapes to literal 'A&rB'
    expect(parseHeaderFooterSections('A&&rB', 1, 3, 'doc.txt')).toEqual({
      left: 'A&rB',
      center: '',
      right: '',
    });

    // 'A&&&rB' has literal '&' followed by align macro '&r'
    expect(parseHeaderFooterSections('A&&&rB', 1, 3, 'doc.txt')).toEqual({
      left: 'A&',
      center: '',
      right: 'B',
    });

    // Escaped macros like &&f / &&p remain literal while unescaped macros expand
    expect(parseHeaderFooterSections('&l&&f=&f&c&p/&P&r&&F', 2, 5, 'memo.txt')).toEqual({
      left: '&f=memo.txt',
      center: '2/5',
      right: '&F',
    });

    // formatHeaderFooter also respects && escaping
    expect(formatHeaderFooter('R&&D: &f', 1, 1, 'notes.txt')).toBe('R&D: notes.txt');
  });

  it('expands &F (full path), &D (date), &T (time) alongside &f, &p, &P, &d, &t, &w (C36)', () => {
    const sec = parseHeaderFooterSections(
      '&l&F&c&D &T&r&f (&p/&P)',
      2,
      10,
      'readme.txt',
      'left',
      'C:\\work\\readme.txt'
    );

    expect(sec.left).toBe('C:\\work\\readme.txt');
    expect(sec.center).toMatch(/^\d{4}\/\d{2}\/\d{2} \d{2}:\d{2}:\d{2}$/);
    expect(sec.right).toBe('readme.txt (2/10)');

    // When fullPath is omitted, &F falls back to normalized title
    expect(formatHeaderFooter('&F | &d | &t', 1, 1, 'fallback.txt')).toMatch(
      /^fallback\.txt \| \d{4}\/\d{2}\/\d{2} \| \d{2}:\d{2}$/
    );

    // Untitled tab numbers like (無題)1 normalize to (無題) for $f / $F (v2.4.3 HLP000284)
    expect(formatHeaderFooter('$f', 1, 2, '(無題)1')).toBe('(無題)');
    expect(formatHeaderFooter('$F', 1, 2, '(無題)12')).toBe('(無題)');
    expect(resolveHeaderFooterSections(DEFAULT_PAGE_SETUP_SETTINGS, 'header', 1, 2, '(無題)1')).toEqual({
      left: '(無題)',
      center: '',
      right: '',
    });
    // Saved filenames with extensions stay intact
    expect(formatHeaderFooter('$f', 1, 1, '(無題)1.txt')).toBe('(無題)1.txt');
    // Explicit fullPath still takes precedence for $F
    expect(formatHeaderFooter('$F', 1, 1, '(無題)1', 'C:\\tmp\\saved.txt')).toBe('C:\\tmp\\saved.txt');
  });

  it('delegates char width to LayoutEngine.getCharWidth including CJK Radicals/Compatibility blocks (C36)', () => {
    const samples = ['A', 'あ', 'ｱ', '\u2E80', '\uF900', '🌸', '\t'];
    for (const ch of samples) {
      expect(getCharWidth(ch, 0, 4)).toBe(layoutGetCharWidth(ch, 0, 4));
    }
    expect(getCharWidth('\u2E80')).toBe(2);
    expect(getCharWidth('\uF900')).toBe(2);
  });

  it('reflects fontSizePt and lineSpacingRatio in lines-per-page and wrap columns (C14)', () => {
    const lines10pt = getLinesPerPage(DEFAULT_PAGE_SETUP_SETTINGS, { fontSizePt: 10 });
    const lines20pt = getLinesPerPage(DEFAULT_PAGE_SETUP_SETTINGS, { fontSizePt: 20 });
    const linesWideSpacing = getLinesPerPage(DEFAULT_PAGE_SETUP_SETTINGS, {
      fontSizePt: 10,
      lineSpacingRatio: 2.0,
    });

    expect(lines10pt).toBeGreaterThan(lines20pt);
    expect(lines10pt).toBeGreaterThan(linesWideSpacing);
    // Roughly half as many lines at double font size
    expect(lines20pt).toBeLessThanOrEqual(Math.ceil(lines10pt / 2) + 1);

    const wrap10pt = getWrapColumn(DEFAULT_PAGE_SETUP_SETTINGS, undefined, { fontSizePt: 10 });
    const wrap20pt = getWrapColumn(DEFAULT_PAGE_SETUP_SETTINGS, undefined, { fontSizePt: 20 });
    expect(wrap10pt).toBeGreaterThan(wrap20pt);

    // Same document produces more pages at larger font size
    const doc = Array.from({ length: 60 }, (_, i) => `Line ${i + 1}`).join('\n');
    const pages10 = calculatePrintPages(doc, DEFAULT_PAGE_SETUP_SETTINGS, undefined, { fontSizePt: 10 });
    const pages20 = calculatePrintPages(doc, DEFAULT_PAGE_SETUP_SETTINGS, undefined, { fontSizePt: 20 });
    expect(pages20.length).toBeGreaterThan(pages10.length);
  });

  it('expands TAB to tab stop width when calculating line width and wrapping print lines (C14)', () => {
    // 'A' (col 0->1), '\t' (col 1->4, width 3), 'BCD' (col 4->7) => total width 7
    expect(getLineWidth('A\tBCD', 4)).toBe(7);
    expect(getLineWidth('A\tBCD', 8)).toBe(11);

    // In 5-column wrap with tabSize=4, 'A\tBCD' wraps into 'A   B' (5 cols) + 'CD' (2 cols)
    const wrapped = wrapLineByWidth('A\tBCD', 5, 4);
    expect(wrapped).toEqual(['A   B', 'CD']);

    // calculatePrintPages passes customWrap (even small values like 5) and tabSize properly
    const pages = calculatePrintPages('A\tBCD', DEFAULT_PAGE_SETUP_SETTINGS, 5, { tabSize: 4 });
    expect(pages).toHaveLength(1);
    expect(pages[0]).toEqual([
      { lineNum: 1, text: 'A   B' },
      { lineNum: 0, text: 'CD' },
    ]);
  });

  it('expands header/footer macros in a single pass, subtracts line-number gutter width, and recomputes wrapped TAB at col 0 (S34 + C51)', () => {
    // Filename containing &D / &t must NOT be re-expanded
    expect(formatHeaderFooter('&f - &p', 1, 2, 'report_&D_&t.txt')).toBe('report_&D_&t.txt - 1');
    expect(parseHeaderFooterSections('&l&F&r&p/&P', 2, 5, 'x', 'left', 'C:\\dir\\&d_&t.txt')).toEqual({
      left: 'C:\\dir\\&d_&t.txt',
      center: '',
      right: '2/5',
    });

    // showLineNumbers=true reduces wrap column compared to showLineNumbers=false
    const withGutter = getWrapColumn({ ...DEFAULT_PAGE_SETUP_SETTINGS, showLineNumbers: true });
    const withoutGutter = getWrapColumn({ ...DEFAULT_PAGE_SETUP_SETTINGS, showLineNumbers: false });
    expect(withoutGutter - withGutter).toBe(6);

    // A '\t' carried over by head-kinsoku must expand to full tab width at col 0 of next line
    const wrapped = wrapLineByWidth('AA\t。', 5, 4);
    expect(wrapped).toEqual(['AA', '    。']);
  });

  it('matches v2.4.3 default grid metrics (150 cols x 82 lines at 24/10mm, 30%, A4) and header/footer enable toggles', () => {
    expect(DEFAULT_PAGE_SETUP_SETTINGS.marginTop).toBe(10);
    expect(DEFAULT_PAGE_SETUP_SETTINGS.marginBottom).toBe(20);
    expect(DEFAULT_PAGE_SETUP_SETTINGS.marginLeft).toBe(20);
    expect(DEFAULT_PAGE_SETUP_SETTINGS.marginRight).toBe(10);
    expect(DEFAULT_PAGE_SETUP_SETTINGS.showLineNumbers).toBe(false);
    expect(DEFAULT_PAGE_SETUP_SETTINGS.headerEnabled).toBe(false);
    expect(DEFAULT_PAGE_SETUP_SETTINGS.footerEnabled).toBe(false);
    expect(fontHeightTenthMmToPt(24).toFixed(1)).toBe('6.8');

    const metrics = getPrintGridMetrics(DEFAULT_PAGE_SETUP_SETTINGS);
    expect(metrics.charsPerLine).toBe(150);
    expect(metrics.linesPerPage).toBe(82);

    // B6 Envelope (176 x 125 mm): matches real v2.4.3 exactly (121 cols x 26 lines)
    const b6 = getPrintGridMetrics({ ...DEFAULT_PAGE_SETUP_SETTINGS, paperSize: 'EnvelopeB6' });
    expect(b6.charsPerLine).toBe(121);
    expect(b6.linesPerPage).toBe(26);

    // Clearing header/footer increases linesPerPage by +2 each (official help 2.1.0.0+)
    const noHfA4 = getPrintGridMetrics({
      ...DEFAULT_PAGE_SETUP_SETTINGS,
      headerLeft: '',
      headerCenter: '',
      headerRight: '',
      footerLeft: '',
      footerCenter: '',
      footerRight: '',
    });
    expect(noHfA4.linesPerPage).toBe(86);

    // Multi-column reduces chars per line
    const twoCol = getPrintGridMetrics({ ...DEFAULT_PAGE_SETUP_SETTINGS, columns: 2, columnGapMm: 7 });
    expect(twoCol.charsPerLine).toBeLessThan(metrics.charsPerLine);

    // Official v2.4.3: non-empty header/footer ALWAYS render even when custom-font checkbox (headerEnabled/footerEnabled) is false
    expect(resolveHeaderFooterSections(DEFAULT_PAGE_SETUP_SETTINGS, 'header', 1, 2, 'memo.txt')).toEqual({
      left: 'memo.txt',
      center: '',
      right: '',
    });
    expect(resolveHeaderFooterSections(DEFAULT_PAGE_SETUP_SETTINGS, 'footer', 2, 5, 'memo.txt')).toEqual({
      left: '',
      center: '- 2 -',
      right: '',
    });
    expect(
      resolveHeaderFooterSections(
        { ...DEFAULT_PAGE_SETUP_SETTINGS, headerLeft: '', headerCenter: '', headerRight: '' },
        'header',
        1,
        2,
        'memo.txt'
      )
    ).toEqual({ left: '', center: '', right: '' });
  });

  it('defines all 30 Win32 paper/envelope sizes with accurate mm conversions, font fallback, and kinsoku toggles', () => {
    const dimKeys = Object.keys(PAPER_DIMENSIONS);
    const labelKeys = Object.keys(PAPER_LABELS);
    expect(dimKeys).toHaveLength(30);
    expect(labelKeys).toEqual(dimKeys);

    expect(PAPER_DIMENSIONS.A5).toEqual({ widthMm: 148, heightMm: 210 });
    expect(PAPER_DIMENSIONS.Letter).toEqual({ widthMm: 215.9, heightMm: 279.4 });
    expect(PAPER_DIMENSIONS.Legal).toEqual({ widthMm: 215.9, heightMm: 355.6 });
    expect(PAPER_DIMENSIONS.Tabloid).toEqual({ widthMm: 279.4, heightMm: 431.8 });
    expect(PAPER_DIMENSIONS.Executive).toEqual({ widthMm: 184.15, heightMm: 266.7 });

    const a4 = getPrintGridMetrics(DEFAULT_PAGE_SETUP_SETTINGS);
    const a5 = getPrintGridMetrics({ ...DEFAULT_PAGE_SETUP_SETTINGS, paperSize: 'A5' });
    expect(a5.charsPerLine).toBeLessThan(a4.charsPerLine);
    expect(a5.linesPerPage).toBeLessThan(a4.linesPerPage);

    // Head/tail kinsoku toggles actually change wrapping output
    expect(wrapLineByWidth('ああ。', 4, 4, { head: true, tail: true })).toEqual(['あ', 'あ。']);
    expect(wrapLineByWidth('ああ。', 4, 4, { head: false, tail: false })).toEqual(['ああ', '。']);

    // CSS font fallback stack
    expect(resolvePrintFontFamily({ ...DEFAULT_PAGE_SETUP_SETTINGS, halfFontFamily: 'Consolas', fullFontFamily: 'ＭＳ 明朝' }))
      .toBe('"Consolas", "ＭＳ 明朝", monospace');
  });
});
