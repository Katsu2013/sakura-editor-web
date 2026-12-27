import { describe, it, expect } from 'vitest';
import { TextTransform } from '../TextTransform';
import { TextBuffer } from '../../buffer/TextBuffer';

describe('TextTransform', () => {
  it('converts fullwidth katakana (including ョ and punctuation) to halfwidth accurately', () => {
    expect(TextTransform.zenKataToHan('ショコラ・コーヒー「テスト」')).toBe('ｼｮｺﾗ･ｺｰﾋｰ｢ﾃｽﾄ｣');
    expect(TextTransform.zenKataToHan('ガギグゲゴパピプペポヴ')).toBe('ｶﾞｷﾞｸﾞｹﾞｺﾞﾊﾟﾋﾟﾌﾟﾍﾟﾎﾟｳﾞ');
  });

  it('converts halfwidth katakana (including ｧ-ｮ, ﾔ-ﾖ, ﾗ-ﾛ, dakuten) to fullwidth accurately', () => {
    expect(TextTransform.hanKataToZen('ｼｮｺﾗ･ｺｰﾋｰ｢ﾃｽﾄ｣')).toBe('ショコラ・コーヒー「テスト」');
    expect(TextTransform.hanKataToZen('ｧｨｩｪｫｬｭｮﾔﾕﾖﾗﾘﾙﾚﾛ')).toBe('ァィゥェォャュョヤユヨラリルレロ');
    expect(TextTransform.hanKataToZen('ｶﾞﾊﾟｳﾞ')).toBe('ガパヴ');
  });

  it('converts fullwidth alphanumerics, katakana, and punctuation in toHalfWidth / toFullWidth', () => {
    expect(TextTransform.toHalfWidth('ＡＢＣ１２３　ショコラ・コーヒー「」')).toBe(
      'ABC123 ｼｮｺﾗ･ｺｰﾋｰ｢｣'
    );
    expect(TextTransform.toFullWidth('ABC123 ｼｮｺﾗ･ｺｰﾋｰ｢｣')).toBe(
      'ＡＢＣ１２３　ショコラ・コーヒー「」'
    );
  });

  it('round-trips every single fullwidth katakana character via zenKataToHan and hanKataToZen', () => {
    const allZen =
      'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲンァィゥェォッャュョガギグゲゴザジズゼゾダヂヅデドバビブベボパピプペポヴー・「」';
    const han = TextTransform.zenKataToHan(allZen);
    expect(TextTransform.hanKataToZen(han)).toBe(allZen);
  });

  it('aligns tabToSpaces and spacesToTab to visual tab stops while preserving single spaces and line endings (C22)', () => {
    expect(TextTransform.tabToSpaces('A\tB', 4)).toBe('A   B');
    expect(TextTransform.tabToSpaces('AB\tC', 4)).toBe('AB  C');
    expect(TextTransform.tabToSpaces('あ\tB', 4)).toBe('あ  B');
    expect(TextTransform.tabToSpaces('\tB', 4, 1)).toBe('   B');
    expect(TextTransform.tabToSpaces('A\tB\r\nC\tD\nE\tF', 4)).toBe('A   B\r\nC   D\nE   F');

    expect(TextTransform.spacesToTab('A   B', 4)).toBe('A\tB');
    expect(TextTransform.spacesToTab('A    B', 4)).toBe('A\t B');
    expect(TextTransform.spacesToTab('A B', 4)).toBe('A B');
    expect(TextTransform.spacesToTab('ABC B', 4)).toBe('ABC B');
    expect(TextTransform.spacesToTab('あ  B', 4)).toBe('あ\tB');
    expect(TextTransform.spacesToTab('   B', 4, 1)).toBe('\tB');
    expect(TextTransform.spacesToTab('A   B\r\nあ  C\nX   Y', 4)).toBe('A\tB\r\nあ\tC\nX\tY');
  });

  it('merges only adjacent duplicate lines per Sakura Merge spec while keeping removeDuplicateLines intact (S07)', () => {
    expect(TextTransform.mergeAdjacentDuplicateLines(['A', 'B', 'A', 'A'])).toEqual(['A', 'B', 'A']);
    expect(TextTransform.mergeAdjacentDuplicateLines(['X', 'X', 'X', 'Y', 'Y', 'X'])).toEqual(['X', 'Y', 'X']);
    // Global dedup remains backward-compatible
    expect(TextTransform.removeDuplicateLines(['A', 'B', 'A', 'A'])).toEqual(['A', 'B']);
  });

  it('scopes line transforms to selected lines only and preserves unselected lines and original mixed line endings (S07)', () => {
    // S07 exact regression case: A / B / A / A with last 2 lines selected -> A / B / A
    const buf = new TextBuffer('A\r\nB\nA\rA', 'CRLF');
    const res = TextTransform.transformLinesInSelection(
      buf,
      { start: { line: 2, column: 0 }, end: { line: 3, column: 1 }, isBoxSelect: false },
      TextTransform.mergeAdjacentDuplicateLines
    );
    expect(res.changed).toBe(true);
    expect(buf.getText()).toBe('A\r\nB\nA');
    expect(buf.getLineEnding(0)).toBe('CRLF');
    expect(buf.getLineEnding(1)).toBe('LF');

    // Reverse selection + end at column 0 boundary (excludes trailing line at col 0)
    const buf2 = new TextBuffer('  keep0  \r\n  z  \n  a  \r  keep3  ', 'CRLF');
    const res2 = TextTransform.transformLinesInSelection(
      buf2,
      // Reversed selection from line 3 col 0 up to line 1 col 0 -> targets lines 1 and 2 ONLY
      { start: { line: 3, column: 0 }, end: { line: 1, column: 0 }, isBoxSelect: false },
      TextTransform.sortLinesAsc
    );
    expect(res2.changed).toBe(true);
    expect(res2.startLine).toBe(1);
    expect(res2.endLine).toBe(2);
    expect(buf2.getText()).toBe('  keep0  \r\n  a  \n  z  \r  keep3  ');

    // LTrim & RTrim on box selection preserve unselected lines and endings
    const buf3 = new TextBuffer('  L0  \r\n  L1  \n  L2  \r  L3  ', 'CRLF');
    TextTransform.transformLinesInSelection(
      buf3,
      { start: { line: 1, column: 0 }, end: { line: 2, column: 0 }, isBoxSelect: true, boxStartCol: 0, boxEndCol: 4 },
      TextTransform.trimLineStart
    );
    expect(buf3.getText()).toBe('  L0  \r\nL1  \nL2  \r  L3  ');

    TextTransform.transformLinesInSelection(
      buf3,
      { start: { line: 1, column: 0 }, end: { line: 2, column: 0 }, isBoxSelect: true, boxStartCol: 0, boxEndCol: 4 },
      TextTransform.trimLineEnd
    );
    expect(buf3.getText()).toBe('  L0  \r\nL1\nL2\r  L3  ');

    // requireSelection: true is a no-op when unselected and does not bump buffer version
    const verBefore = buf3.getVersion();
    const noopRes = TextTransform.transformLinesInSelection(
      buf3,
      null,
      TextTransform.sortLinesDesc,
      { requireSelection: true }
    );
    expect(noopRes.changed).toBe(false);
    expect(buf3.getVersion()).toBe(verBefore);

    // Default unselected applies to all lines while preserving every line's original mixed endings
    const buf4 = new TextBuffer('  C\r\n  A\n  B', 'CRLF');
    TextTransform.transformLinesInSelection(buf4, null, TextTransform.trimLineStart);
    expect(buf4.getText()).toBe('C\r\nA\nB');
  });

  it('converts punctuation/dakuten/yen mappings and sorts by code-point order (C50)', () => {
    expect(TextTransform.zenKataToHan('。、゛゜')).toBe('｡､ﾞﾟ');
    expect(TextTransform.hanKataToZen('｡､ﾞﾟ')).toBe('。、゛゜');
    expect(TextTransform.toHalfWidth('￥test。、゛゜')).toBe('\\test｡､ﾞﾟ');
    expect(TextTransform.toFullWidth('｡､ﾞﾟ')).toBe('。、゛゜');

    // Binary/code-point sort: ASCII uppercase 'B' (0x42) precedes lowercase 'a' (0x61)
    expect(TextTransform.sortLinesAsc(['a', 'B', 'c', 'A'])).toEqual(['A', 'B', 'a', 'c']);
    expect(TextTransform.sortLinesDesc(['a', 'B', 'c', 'A'])).toEqual(['c', 'a', 'B', 'A']);
  });
});
