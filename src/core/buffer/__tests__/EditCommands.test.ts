import { describe, it, expect } from 'vitest';
import { TextBuffer } from '../TextBuffer';
import {
  getWordRangeAtCursor,
  getLineCutStartRange,
  computeCutLineRange,
  computeTargetLineRange,
  applyIndentSpace,
  computeUnindentSpaceRemovals,
  applyUnindentSpace,
  computeMoveUpCursor,
} from '../EditCommands';
import { SAKURA_FUNCTION_TABLE, webIdToSakuraEntry, sakuraTokenToWebEntry } from '../../config/SakuraFunctionCodes';

describe('EditCommands (Command A-batch 1)', () => {
  it('F_WordCut range matches word under cursor and returns null on whitespace', () => {
    expect(getWordRangeAtCursor('hello world', 2)).toEqual({ start: 0, end: 5, text: 'hello' });
    expect(getWordRangeAtCursor('こんにちは 世界', 2)).toEqual({ start: 0, end: 5, text: 'こんにちは' });
    expect(getWordRangeAtCursor('   ', 1)).toBeNull();
  });

  it('F_LineCutToStart / F_LineDeleteToStart range cuts from col 0 to caret', () => {
    expect(getLineCutStartRange('abcdef', 3)).toEqual({ start: 0, end: 3, text: 'abc' });
    expect(getLineCutStartRange('abcdef', 0)).toBeNull();
    expect(getLineCutStartRange('abcdef', 99)).toEqual({ start: 0, end: 6, text: 'abcdef' });
  });

  it('F_CUT_LINE preserves actual EOL on non-last line and omits EOL on last line', () => {
    const buf = new TextBuffer('first\nsecond\nlast', 'LF');
    const r0 = computeCutLineRange(buf, 0);
    expect(r0.text).toBe('first\n');
    expect(r0.range.end).toEqual({ line: 1, column: 0 });
    buf.deleteRange(r0.range);
    expect(buf.getLine(0)).toBe('second');

    const rLast = computeCutLineRange(buf, 1);
    expect(rLast.text).toBe('last');
    expect(rLast.range.end).toEqual({ line: 1, column: 4 });
  });

  it('F_INDENT_SPACE and F_UNINDENT_SPACE respect tabSize and do not strip hard tabs', () => {
    const buf = new TextBuffer('a\n\tb\n  c\n    d', 'CRLF');
    const { startLine, endLine } = computeTargetLineRange(
      { line: 0, column: 0 },
      { start: { line: 0, column: 0 }, end: { line: 3, column: 0 }, isBoxSelect: false }
    );
    expect(startLine).toBe(0);
    expect(endLine).toBe(2);

    const inserted = applyIndentSpace(buf, 0, 1, 4);
    expect(inserted).toBe(8);
    expect(buf.getLine(0)).toBe('    a');
    expect(buf.getLine(1)).toBe('    \tb');

    const removals = computeUnindentSpaceRemovals(buf, 0, 3, 4);
    expect(removals).toEqual([
      { line: 0, count: 4 },
      { line: 1, count: 4 },
      { line: 2, count: 2 },
      { line: 3, count: 4 },
    ]);
    expect(applyUnindentSpace(buf, removals)).toBe(14);
    expect(buf.getLine(0)).toBe('a');
    expect(buf.getLine(1)).toBe('\tb');
    expect(buf.getLine(2)).toBe('c');
    expect(buf.getLine(3)).toBe('d');

    // Hard tab alone must not be removed by UnindentSpace
    expect(computeUnindentSpaceRemovals(buf, 1, 1, 4)).toEqual([]);
  });

  it('F_UP moves cursor up 1 line and clamps column to shorter line', () => {
    const buf = new TextBuffer('hi\nhello world', 'CRLF');
    expect(computeMoveUpCursor(buf, { line: 1, column: 8 })).toEqual({ line: 0, column: 2 });
    expect(computeMoveUpCursor(buf, { line: 0, column: 2 })).toEqual({ line: 0, column: 2 });
  });

  it('registers all 18 implemented A-batch 1 official function codes with exact v2.4.3 values', () => {
    const expected: Array<[string, number, string]> = [
      ['save-as-path', 30106, 'F_FILESAVEAS'],
      ['open-dropdown', 30108, 'F_FILEOPEN_DROPDOWN'],
      ['ro-sjis', 30111, 'F_FILE_REOPEN_SJIS'],
      ['ro-jis', 30112, 'F_FILE_REOPEN_JIS'],
      ['ro-euc', 30113, 'F_FILE_REOPEN_EUC'],
      ['ro-unicode', 30114, 'F_FILE_REOPEN_UNICODE'],
      ['ro-utf8', 30115, 'F_FILE_REOPEN_UTF8'],
      ['ro-unicode-be', 30117, 'F_FILE_REOPEN_UNICODEBE'],
      ['ro-cesu8', 30118, 'F_FILE_REOPEN_CESU8'],
      ['ro-latin1', 30122, 'F_FILE_REOPEN_LATIN1'],
      ['exit-all-editors', 30194, 'F_EXITALLEDITORS'],
      ['word-cut', 30232, 'F_WordCut'],
      ['line-cut-to-start', 30240, 'F_LineCutToStart'],
      ['line-del-to-start', 30242, 'F_LineDeleteToStart'],
      ['cut-line', 30244, 'F_CUT_LINE'],
      ['indent-space', 30262, 'F_INDENT_SPACE'],
      ['unindent-space', 30263, 'F_UNINDENT_SPACE'],
      ['mv-up', 30311, 'F_UP'],
    ];

    for (const [webId, code, enumName] of expected) {
      const byWeb = webIdToSakuraEntry(webId);
      expect(byWeb?.code).toBe(code);
      expect(byWeb?.enumName).toBe(enumName);
      expect(sakuraTokenToWebEntry(code)?.webId).toBe(webId);
      expect(sakuraTokenToWebEntry(enumName)?.code).toBe(code);
    }

    const officialCodes = SAKURA_FUNCTION_TABLE.filter((e) => e.code >= 30000 && e.code <= 32767);
    expect(officialCodes.length).toBe(140);
  });
});
