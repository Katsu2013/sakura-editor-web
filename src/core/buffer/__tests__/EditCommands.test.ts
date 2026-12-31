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
  computeMoveDownCursor,
  computeMoveLeftCursor,
  computeMoveRightCursor,
  computeWordLeftCursor,
  computeWordRightCursor,
  computePageStepLines,
  computeNextParagraphCursor,
  computePrevParagraphCursor,
  findModifiedLine,
  computeExtendSelection,
  computeExtendBoxSelection,
  computeVisualColumn,
  computeWrappedLineEdgeCursor,
  buildCopyLinesText,
  buildColorHtmlText,
  escapeHtmlText,
  formatKeyBindListText,
  formatDateTimePattern,
  decodeBase64ToText,
  decodeUuencodeToText,
  stepFontSizePt,
  computeMoveTabTargetIndex,
  isActionableCustMenu,
  parseCustMenuCommandIndex,
  CTRL_CODE_ENTRIES,
  resolveSelectCountMode,
  computeSelectedByteLength,
  applyMoveHistoryAction,
  collectTagJumpCandidates,
  computeAutoScrollVelocity,
  appendOutputEntries,
  MAX_OUTPUT_ENTRIES,
  MAX_OUTPUT_TOTAL_CHARS,
  normalizeGroupId,
  getOrderedGroupIds,
  reorderTabsByGroup,
  separateTabToNewGroup,
  moveTabToAdjacentGroup,
  switchAdjacentGroup,
  shouldCloseSourceTabAfterTagJump,
  stepMenuIndex,
  getAutoExecOnSaveMacros,
  runSaveTimeMacros,
  findAdjacentOutlineLine,
  findMatchingHeaderOrSourceTabIndex,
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
    expect(officialCodes.length).toBe(322);
  });

  it('handles A-batch 2 cursor movement, word jumps, page steps, paragraph jump, and move history', () => {
    const buf = new TextBuffer('alpha beta\nhi\n\npara two\nline5', 'LF');

    // F_DOWN / F_UP2 / F_DOWN2
    expect(computeMoveDownCursor(buf, { line: 0, column: 8 })).toEqual({ line: 1, column: 2 });
    expect(computeMoveDownCursor(buf, { line: 0, column: 3 }, 2)).toEqual({ line: 2, column: 0 });
    expect(computeMoveDownCursor(buf, { line: 4, column: 1 }, -2)).toEqual({ line: 2, column: 0 });

    // F_LEFT / F_RIGHT across line boundaries
    expect(computeMoveLeftCursor(buf, { line: 0, column: 0 })).toEqual({ line: 0, column: 0 });
    expect(computeMoveLeftCursor(buf, { line: 1, column: 0 })).toEqual({ line: 0, column: 10 });
    expect(computeMoveRightCursor(buf, { line: 1, column: 2 })).toEqual({ line: 2, column: 0 });
    expect(computeMoveRightCursor(buf, { line: 4, column: 5 })).toEqual({ line: 4, column: 5 });

    // F_WORDLEFT / F_WORDRIGHT
    expect(computeWordLeftCursor(buf, { line: 0, column: 8 })).toEqual({ line: 0, column: 6 });
    expect(computeWordLeftCursor(buf, { line: 0, column: 6 })).toEqual({ line: 0, column: 0 });
    expect(computeWordRightCursor(buf, { line: 0, column: 0 })).toEqual({ line: 0, column: 6 });
    expect(computeWordRightCursor(buf, { line: 0, column: 6 })).toEqual({ line: 0, column: 10 });

    // F_HalfPage* / F_1Page*
    expect(computePageStepLines(0, true)).toBe(12);
    expect(computePageStepLines(0, false)).toBe(25);
    expect(computePageStepLines(40, true)).toBe(20);
    expect(computePageStepLines(40, false)).toBe(40);

    // F_GONEXTPARAGRAPH
    expect(computeNextParagraphCursor(buf, { line: 0, column: 2 })).toEqual({ line: 3, column: 0 });
    expect(computeNextParagraphCursor(buf, { line: 3, column: 1 })).toEqual({ line: 4, column: 0 });

    // F_JUMPHIST_SET / PREV / NEXT
    const hist: { items: Array<{ line: number; column: number }>; index: number } = { items: [], index: -1 };
    expect(applyMoveHistoryAction(hist, 'prev', { line: 0, column: 0 })).toBeNull();
    applyMoveHistoryAction(hist, 'set', { line: 1, column: 2 });
    applyMoveHistoryAction(hist, 'set', { line: 3, column: 4 });
    expect(applyMoveHistoryAction(hist, 'prev', { line: 3, column: 4 })).toEqual({ line: 1, column: 2 });
    expect(applyMoveHistoryAction(hist, 'prev', { line: 1, column: 2 })).toBeNull();
    expect(applyMoveHistoryAction(hist, 'next', { line: 1, column: 2 })).toEqual({ line: 3, column: 4 });
    expect(applyMoveHistoryAction(hist, 'next', { line: 3, column: 4 })).toBeNull();
  });

  it('registers all 20 A-batch 2 official function codes with exact v2.4.3 values', () => {
    const expected: Array<[string, number, string]> = [
      ['mv-down', 30312, 'F_DOWN'],
      ['mv-left', 30313, 'F_LEFT'],
      ['mv-right', 30314, 'F_RIGHT'],
      ['mv-up2', 30315, 'F_UP2'],
      ['mv-down2', 30316, 'F_DOWN2'],
      ['mv-word-left', 30320, 'F_WORDLEFT'],
      ['mv-word-right', 30321, 'F_WORDRIGHT'],
      ['mv-half-page-up', 30340, 'F_HalfPageUp'],
      ['mv-half-page-down', 30341, 'F_HalfPageDown'],
      ['mv-page-up', 30342, 'F_1PageUp'],
      ['mv-page-down', 30343, 'F_1PageDown'],
      ['cur-line-center', 30360, 'F_CURLINECENTER'],
      ['cur-line-top', 30361, 'F_CURLINETOP'],
      ['cur-line-bottom', 30362, 'F_CURLINEBOTTOM'],
      ['move-hist-prev', 30370, 'F_JUMPHIST_PREV'],
      ['move-hist-next', 30371, 'F_JUMPHIST_NEXT'],
      ['move-hist-set', 30372, 'F_JUMPHIST_SET'],
      ['wnd-scroll-down', 30380, 'F_WndScrollDown'],
      ['wnd-scroll-up', 30381, 'F_WndScrollUp'],
      ['mv-next-para', 30382, 'F_GONEXTPARAGRAPH'],
    ];

    for (const [webId, code, enumName] of expected) {
      const byWeb = webIdToSakuraEntry(webId);
      expect(byWeb?.code).toBe(code);
      expect(byWeb?.enumName).toBe(enumName);
      expect(sakuraTokenToWebEntry(code)?.webId).toBe(webId);
      expect(sakuraTokenToWebEntry(enumName)?.code).toBe(code);
    }
  });

  it('handles A-batch 3 prev paragraph, modified line search, and anchor-preserving selection extend', () => {
    const buf = new TextBuffer('para1 a\npara1 b\n\npara2 a\npara2 b\n\npara3', 'LF');

    // F_GOPREVPARAGRAPH
    expect(computePrevParagraphCursor(buf, { line: 4, column: 2 })).toEqual({ line: 0, column: 0 });
    expect(computePrevParagraphCursor(buf, { line: 6, column: 2 })).toEqual({ line: 3, column: 0 });
    expect(computePrevParagraphCursor(buf, { line: 0, column: 3 })).toEqual({ line: 0, column: 0 });

    // F_MODIFYLINE_NEXT / PREV (no modified lines -> -1, then circular search)
    expect(findModifiedLine(buf, 0, 'next')).toBe(-1);
    buf.insert({ line: 1, column: 0 }, 'X');
    buf.insert({ line: 4, column: 0 }, 'Y');
    expect(findModifiedLine(buf, 0, 'next')).toBe(1);
    expect(findModifiedLine(buf, 1, 'next')).toBe(4);
    expect(findModifiedLine(buf, 4, 'next')).toBe(1); // wraps around
    expect(findModifiedLine(buf, 1, 'prev')).toBe(4); // wraps around
    expect(findModifiedLine(buf, 4, 'prev')).toBe(1);

    // Selection extend preserves anchor and collapses when returning to anchor
    const s1 = computeExtendSelection({ line: 0, column: 2 }, null, { line: 0, column: 5 });
    expect(s1).toEqual({ start: { line: 0, column: 2 }, end: { line: 0, column: 5 }, isBoxSelect: false });
    const s2 = computeExtendSelection({ line: 0, column: 5 }, s1, { line: 0, column: 1 }); // crosses anchor
    expect(s2).toEqual({ start: { line: 0, column: 2 }, end: { line: 0, column: 1 }, isBoxSelect: false });
    const s3 = computeExtendSelection({ line: 0, column: 1 }, s2, { line: 0, column: 2 }); // back to anchor
    expect(s3).toBeNull();
  });

  it('registers all 20 A-batch 3 official function codes with exact v2.4.3 values', () => {
    const expected: Array<[string, number, string]> = [
      ['mv-prev-para', 30383, 'F_GOPREVPARAGRAPH'],
      ['wheel-up', 30385, 'F_WHEELUP'],
      ['wheel-down', 30386, 'F_WHEELDOWN'],
      ['wheel-left', 30387, 'F_WHEELLEFT'],
      ['wheel-right', 30388, 'F_WHEELRIGHT'],
      ['wheel-page-up', 30389, 'F_WHEELPAGEUP'],
      ['wheel-page-down', 30390, 'F_WHEELPAGEDOWN'],
      ['wheel-page-left', 30391, 'F_WHEELPAGELEFT'],
      ['wheel-page-right', 30392, 'F_WHEELPAGERIGHT'],
      ['modify-line-next', 30393, 'F_MODIFYLINE_NEXT'],
      ['modify-line-prev', 30394, 'F_MODIFYLINE_PREV'],
      ['begin-sel', 30410, 'F_BEGIN_SEL'],
      ['mv-up-sel', 30411, 'F_UP_SEL'],
      ['mv-down-sel', 30412, 'F_DOWN_SEL'],
      ['mv-left-sel', 30413, 'F_LEFT_SEL'],
      ['mv-right-sel', 30414, 'F_RIGHT_SEL'],
      ['mv-up2-sel', 30415, 'F_UP2_SEL'],
      ['mv-down2-sel', 30416, 'F_DOWN2_SEL'],
      ['mv-word-left-sel', 30420, 'F_WORDLEFT_SEL'],
      ['mv-word-right-sel', 30421, 'F_WORDRIGHT_SEL'],
    ];

    for (const [webId, code, enumName] of expected) {
      const byWeb = webIdToSakuraEntry(webId);
      expect(byWeb?.code).toBe(code);
      expect(byWeb?.enumName).toBe(enumName);
      expect(sakuraTokenToWebEntry(code)?.webId).toBe(webId);
      expect(sakuraTokenToWebEntry(enumName)?.code).toBe(code);
    }
  });

  it('handles A-batch 4 wrapped line edges and visual-column box selection', () => {
    const buf = new TextBuffer('0123456789abcdefghij\nあいう\tえお', 'LF');
    const wrapCfg = { wrapMode: 'column' as const, wrapColumn: 10, tabSize: 4 };

    // Wrapped line edges (F_GOLINETOP_SEL / F_GOLINEEND_SEL)
    expect(computeWrappedLineEdgeCursor(buf, { line: 0, column: 12 }, wrapCfg, 'top')).toEqual({ line: 0, column: 10 });
    expect(computeWrappedLineEdgeCursor(buf, { line: 0, column: 12 }, wrapCfg, 'end')).toEqual({ line: 0, column: 20 });
    expect(computeWrappedLineEdgeCursor(buf, { line: 0, column: 2 }, wrapCfg, 'top')).toEqual({ line: 0, column: 0 });
    expect(computeWrappedLineEdgeCursor(buf, { line: 0, column: 2 }, wrapCfg, 'end')).toEqual({ line: 0, column: 10 });

    // Visual column with full-width Japanese + tab
    expect(computeVisualColumn(buf, { line: 1, column: 3 }, 4)).toBe(6); // あいう = 6 cols
    const boxStart = computeExtendBoxSelection(buf, { line: 0, column: 2 }, null, { line: 0, column: 2 }, 4);
    expect(boxStart).toEqual({
      start: { line: 0, column: 2 },
      end: { line: 0, column: 2 },
      isBoxSelect: true,
      boxStartCol: 2,
      boxEndCol: 2,
    });
    const boxExt = computeExtendBoxSelection(buf, { line: 0, column: 2 }, boxStart, { line: 1, column: 3 }, 4);
    expect(boxExt).toEqual({
      start: { line: 0, column: 2 },
      end: { line: 1, column: 3 },
      isBoxSelect: true,
      boxStartCol: 2,
      boxEndCol: 6,
    });
  });

  it('registers all 20 A-batch 4 official function codes with exact v2.4.3 values', () => {
    const expected: Array<[string, number, string]> = [
      ['mv-line-top-sel', 30432, 'F_GOLINETOP_SEL'],
      ['mv-line-end-sel', 30433, 'F_GOLINEEND_SEL'],
      ['mv-half-page-up-sel', 30440, 'F_HalfPageUp_Sel'],
      ['mv-half-page-down-sel', 30441, 'F_HalfPageDown_Sel'],
      ['mv-page-up-sel', 30442, 'F_1PageUp_Sel'],
      ['mv-page-down-sel', 30443, 'F_1PageDown_Sel'],
      ['mv-file-top-sel', 30450, 'F_GOFILETOP_SEL'],
      ['mv-file-end-sel', 30451, 'F_GOFILEEND_SEL'],
      ['mv-next-para-sel', 30482, 'F_GONEXTPARAGRAPH_SEL'],
      ['mv-prev-para-sel', 30483, 'F_GOPREVPARAGRAPH_SEL'],
      ['modify-line-next-sel', 30484, 'F_MODIFYLINE_NEXT_SEL'],
      ['modify-line-prev-sel', 30485, 'F_MODIFYLINE_PREV_SEL'],
      ['begin-box', 30510, 'F_BEGIN_BOX'],
      ['mv-up-box', 30511, 'F_UP_BOX'],
      ['mv-down-box', 30512, 'F_DOWN_BOX'],
      ['mv-left-box', 30513, 'F_LEFT_BOX'],
      ['mv-right-box', 30514, 'F_RIGHT_BOX'],
      ['mv-up2-box', 30515, 'F_UP2_BOX'],
      ['mv-down2-box', 30516, 'F_DOWN2_BOX'],
      ['mv-word-left-box', 30520, 'F_WORDLEFT_BOX'],
    ];

    for (const [webId, code, enumName] of expected) {
      const byWeb = webIdToSakuraEntry(webId);
      expect(byWeb?.code).toBe(code);
      expect(byWeb?.enumName).toBe(enumName);
      expect(sakuraTokenToWebEntry(code)?.webId).toBe(webId);
      expect(sakuraTokenToWebEntry(enumName)?.code).toBe(code);
    }
  });

  it('handles A-batch 5 copy lines, XSS-safe HTML copy, keybind list, and time format', () => {
    const buf = new TextBuffer('<a>&"x"\nline2\nline3', 'LF');
    const sel = { start: { line: 0, column: 0 }, end: { line: 1, column: 3 }, isBoxSelect: false };

    expect(buildCopyLinesText(buf, { line: 0, column: 0 }, sel, 'plain')).toBe('<a>&"x"\nline2\n');
    expect(buildCopyLinesText(buf, { line: 0, column: 0 }, sel, 'passage', '> ')).toBe('> <a>&"x"\n> line2\n');
    expect(buildCopyLinesText(buf, { line: 0, column: 0 }, sel, 'linenumber')).toBe('1: <a>&"x"\n2: line2\n');

    expect(escapeHtmlText('<script>"&\'')).toBe('&lt;script&gt;&quot;&amp;&#39;');
    const html = buildColorHtmlText(buf, sel, true);
    expect(html).toContain('&lt;a&gt;&amp;&quot;x&quot;');
    expect(html).not.toContain('<a>');
    expect(html).toContain('   1:</span>');

    expect(formatKeyBindListText({ save: 'Ctrl+S', open: 'Ctrl+O' })).toBe('Ctrl+O\topen\r\nCtrl+S\tsave');
    expect(formatDateTimePattern('HH:mm:ss', new Date(2026, 0, 2, 9, 5, 7))).toBe('09:05:07');
  });

  it('registers all 18 implemented A-batch 5 official function codes with exact v2.4.3 values', () => {
    const expected: Array<[string, number, string]> = [
      ['mv-word-right-box', 30521, 'F_WORDRIGHT_BOX'],
      ['mv-logic-line-top-box', 30530, 'F_GOLOGICALLINETOP_BOX'],
      ['mv-line-top-box', 30532, 'F_GOLINETOP_BOX'],
      ['mv-line-end-box', 30533, 'F_GOLINEEND_BOX'],
      ['mv-half-page-up-box', 30540, 'F_HalfPageUp_BOX'],
      ['mv-half-page-down-box', 30541, 'F_HalfPageDown_BOX'],
      ['mv-page-up-box', 30542, 'F_1PageUp_BOX'],
      ['mv-page-down-box', 30543, 'F_1PageDown_BOX'],
      ['mv-file-top-box', 30550, 'F_GOFILETOP_BOX'],
      ['mv-file-end-box', 30551, 'F_GOFILEEND_BOX'],
      ['copy-lines', 30610, 'F_COPYLINES'],
      ['copy-lines-passage', 30611, 'F_COPYLINESASPASSAGE'],
      ['copy-lines-linenum', 30612, 'F_COPYLINESWITHLINENUMBER'],
      ['copy-color-html', 30613, 'F_COPY_COLOR_HTML'],
      ['copy-color-html-linenum', 30614, 'F_COPY_COLOR_HTML_LINENUMBER'],
      ['copy-fname', 30622, 'F_COPYFNAME'],
      ['copy-keybind-list', 30630, 'F_CREATEKEYBINDLIST'],
      ['ins-time', 30791, 'F_INS_TIME'],
    ];

    for (const [webId, code, enumName] of expected) {
      const byWeb = webIdToSakuraEntry(webId);
      expect(byWeb?.code).toBe(code);
      expect(byWeb?.enumName).toBe(enumName);
      expect(sakuraTokenToWebEntry(code)?.webId).toBe(webId);
      expect(sakuraTokenToWebEntry(enumName)?.code).toBe(code);
    }
  });

  it('handles A-batch 6 Base64/UU decoders cleanly without modifying invalid input', () => {
    expect(decodeBase64ToText('SGVsbG8=')).toEqual({ ok: true, text: 'Hello' });
    expect(decodeBase64ToText('!!!not-base64!!!')).toEqual({ ok: false });

    const uuValid = 'begin 644 hi.txt\n":&D`\n`\nend';
    expect(decodeUuencodeToText(uuValid)).toEqual({ ok: true, text: 'hi' });
    expect(decodeUuencodeToText('missing header')).toEqual({ ok: false });
  });

  it('registers all 20 A-batch 6 official function codes with exact v2.4.3 values', () => {
    const expected: Array<[string, number, string]> = [
      ['ins-recent-files', 30794, 'F_INS_FILE_USED_RECENTLY'],
      ['to-zen-kata', 30811, 'F_TOZENKAKUKATA'],
      ['to-zen-hira', 30812, 'F_TOZENKAKUHIRA'],
      ['codecnv-auto2sjis', 30850, 'F_CODECNV_AUTO2SJIS'],
      ['codecnv-jis2sjis', 30851, 'F_CODECNV_EMAIL'],
      ['codecnv-euc2sjis', 30852, 'F_CODECNV_EUC2SJIS'],
      ['codecnv-uni2sjis', 30853, 'F_CODECNV_UNICODE2SJIS'],
      ['codecnv-utf82sjis', 30854, 'F_CODECNV_UTF82SJIS'],
      ['codecnv-unibe2sjis', 30856, 'F_CODECNV_UNICODEBE2SJIS'],
      ['codecnv-sjis2jis', 30860, 'F_CODECNV_SJIS2JIS'],
      ['codecnv-sjis2euc', 30861, 'F_CODECNV_SJIS2EUC'],
      ['codecnv-sjis2utf8', 30862, 'F_CODECNV_SJIS2UTF8'],
      ['decode-base64', 30870, 'F_BASE64DECODE'],
      ['decode-uu', 30880, 'F_UUDECODE'],
      ['grep-replace-dlg', 30912, 'F_GREP_REPLACE_DLG'],
      ['outline-toggle', 30931, 'F_OUTLINE_TOGGLE'],
      ['direct-tag-jump', 30944, 'F_DIRECT_TAGJUMP'],
      ['bookmark-view', 30974, 'F_BOOKMARK_VIEW'],
      ['inc-search-prev', 30982, 'F_ISEARCH_PREV'],
      ['funclist-next', 30988, 'F_FUNCLIST_NEXT'],
    ];

    for (const [webId, code, enumName] of expected) {
      const byWeb = webIdToSakuraEntry(webId);
      expect(byWeb?.code).toBe(code);
      expect(byWeb?.enumName).toBe(enumName);
      expect(sakuraTokenToWebEntry(code)?.webId).toBe(webId);
      expect(sakuraTokenToWebEntry(enumName)?.code).toBe(code);
    }
  });

  it('handles A-batch 7 font size step (8..72pt) and tab move boundary checks', () => {
    expect(stepFontSizePt(10, 1)).toBe(11);
    expect(stepFontSizePt(12, 1)).toBe(14);
    expect(stepFontSizePt(72, 1)).toBe(72);
    expect(stepFontSizePt(14, -1)).toBe(12);
    expect(stepFontSizePt(8, -1)).toBe(8);

    expect(computeMoveTabTargetIndex(0, 3, 'left')).toBeNull();
    expect(computeMoveTabTargetIndex(0, 3, 'right')).toBe(1);
    expect(computeMoveTabTargetIndex(2, 3, 'right')).toBeNull();
    expect(computeMoveTabTargetIndex(2, 3, 'left')).toBe(1);
    expect(computeMoveTabTargetIndex(-1, 3, 'right')).toBeNull();
  });

  it('registers all 20 A-batch 7 official function codes with exact v2.4.3 values', () => {
    const expected: Array<[string, number, string]> = [
      ['funclist-prev', 30989, 'F_FUNCLIST_PREV'],
      ['type-setting-window', 31114, 'F_TYPE_WINDOW'],
      ['type-setting-screen', 31115, 'F_TYPE_SCREEN'],
      ['type-setting-helper', 31117, 'F_TYPE_HELPER'],
      ['type-setting-regex', 31118, 'F_TYPE_REGEX_KEYWORD'],
      ['type-setting-keyhelp', 31119, 'F_TYPE_KEYHELP'],
      ['font-size-up', 31122, 'F_SETFONTSIZEUP'],
      ['font-size-down', 31123, 'F_SETFONTSIZEDOWN'],
      ['win-close', 31320, 'F_WINCLOSE'],
      ['group-close', 31380, 'F_GROUPCLOSE'],
      ['tab-move-right', 31383, 'F_TAB_MOVERIGHT'],
      ['tab-move-left', 31384, 'F_TAB_MOVELEFT'],
      ['tab-close-other', 31388, 'F_TAB_CLOSEOTHER'],
      ['tab-close-left', 31389, 'F_TAB_CLOSELEFT'],
      ['tab-close-right', 31390, 'F_TAB_CLOSERIGHT'],
      ['toggle-key-search', 31431, 'F_TOGGLE_KEY_SEARCH'],
      ['menu-allfunc', 31445, 'F_MENU_ALLFUNC'],
      ['option-general', 32000, 'F_OPTION_GENERAL'],
      ['option-window', 32001, 'F_OPTION_WINDOW'],
      ['option-edit', 32002, 'F_OPTION_EDIT'],
    ];

    for (const [webId, code, enumName] of expected) {
      const byWeb = webIdToSakuraEntry(webId);
      expect(byWeb?.code).toBe(code);
      expect(byWeb?.enumName).toBe(enumName);
      expect(sakuraTokenToWebEntry(code)?.webId).toBe(webId);
      expect(sakuraTokenToWebEntry(enumName)?.code).toBe(code);
    }
  });

  it('handles A-batch 8 CustMenu1..20 registration, index parsing, and empty-menu guard', () => {
    expect(parseCustMenuCommandIndex('cust-menu-1')).toBe(1);
    expect(parseCustMenuCommandIndex('cust-menu-20')).toBe(20);
    expect(parseCustMenuCommandIndex('cust-menu-0')).toBeNull();
    expect(parseCustMenuCommandIndex('cust-menu-25')).toBeNull();
    expect(parseCustMenuCommandIndex('other')).toBeNull();

    expect(isActionableCustMenu(undefined)).toBe(false);
    expect(isActionableCustMenu([])).toBe(false);
    expect(isActionableCustMenu([{ id: 'sep1', name: '', isSeparator: true }])).toBe(false);
    expect(isActionableCustMenu([{ id: 'copy', name: 'コピー' }])).toBe(true);

    for (let i = 1; i <= 20; i++) {
      const webId = `cust-menu-${i}`;
      const code = 31500 + i;
      const enumName = `F_CUSTMENU_${i}`;
      const byWeb = webIdToSakuraEntry(webId);
      expect(byWeb?.code).toBe(code);
      expect(byWeb?.enumName).toBe(enumName);
      expect(sakuraTokenToWebEntry(code)?.webId).toBe(webId);
      expect(sakuraTokenToWebEntry(enumName)?.code).toBe(code);
    }
  });

  it('registers all 17 final A-batch 9 official function codes (CustMenu21..24 + 13 Option tabs)', () => {
    const expected: Array<[string, number, string]> = [
      ['cust-menu-21', 31521, 'F_CUSTMENU_21'],
      ['cust-menu-22', 31522, 'F_CUSTMENU_22'],
      ['cust-menu-23', 31523, 'F_CUSTMENU_23'],
      ['cust-menu-24', 31524, 'F_CUSTMENU_24'],
      ['option-file', 32003, 'F_OPTION_FILE'],
      ['option-backup', 32004, 'F_OPTION_BACKUP'],
      ['option-format', 32005, 'F_OPTION_FORMAT'],
      ['option-grep', 32007, 'F_OPTION_GREP'],
      ['option-keybind', 32008, 'F_OPTION_KEYBIND'],
      ['option-custmenu', 32009, 'F_OPTION_CUSTMENU'],
      ['option-toolbar', 32010, 'F_OPTION_TOOLBAR'],
      ['option-keyword', 32011, 'F_OPTION_KEYWORD'],
      ['option-helper', 32012, 'F_OPTION_HELPER'],
      ['option-fname', 32014, 'F_OPTION_FNAME'],
      ['option-tab', 32015, 'F_OPTION_TAB'],
      ['option-statusbar', 32016, 'F_OPTION_STATUSBAR'],
      ['option-mainmenu', 32018, 'F_OPTION_MAINMENU'],
    ];

    for (const [webId, code, enumName] of expected) {
      const byWeb = webIdToSakuraEntry(webId);
      expect(byWeb?.code).toBe(code);
      expect(byWeb?.enumName).toBe(enumName);
      expect(sakuraTokenToWebEntry(code)?.webId).toBe(webId);
      expect(sakuraTokenToWebEntry(enumName)?.code).toBe(code);
    }
    expect(parseCustMenuCommandIndex('cust-menu-21')).toBe(21);
    expect(parseCustMenuCommandIndex('cust-menu-24')).toBe(24);
  });

  it('handles B-batch 1 CTRL_CODE_ENTRIES, select count mode, byte length, and function code registration', () => {
    expect(CTRL_CODE_ENTRIES.length).toBe(33);
    expect(CTRL_CODE_ENTRIES[0].code).toBe(0x00);
    expect(CTRL_CODE_ENTRIES[31].code).toBe(0x1f);
    expect(CTRL_CODE_ENTRIES[32].code).toBe(0x7f);
    expect(new Set(CTRL_CODE_ENTRIES.map((e) => e.code)).size).toBe(33);

    expect(resolveSelectCountMode('char', 0)).toBe('byte');
    expect(resolveSelectCountMode('byte', 0)).toBe('char');
    expect(resolveSelectCountMode('byte', 1)).toBe('char');
    expect(resolveSelectCountMode('char', 2)).toBe('byte');
    expect(resolveSelectCountMode('char', 99)).toBe('char');

    expect(computeSelectedByteLength('abcあ', 'UTF-8')).toBe(6);
    expect(computeSelectedByteLength('abcあ', 'UTF-16LE')).toBe(8);
    expect(computeSelectedByteLength('abcあ', 'Shift_JIS')).toBe(5);
    expect(computeSelectedByteLength('ｱｲ', 'Shift_JIS')).toBe(2);
    expect(computeSelectedByteLength('ｱｲ', 'EUC-JP')).toBe(4);
    expect(computeSelectedByteLength('abc', 'Latin1')).toBe(3);

    const expected: Array<[string, number, string]> = [
      ['ctrl-code-dialog', 30792, 'F_CTRL_CODE_DIALOG'],
      ['select-count-mode', 31144, 'F_SELECT_COUNT_MODE'],
      ['dlg-win-list', 31337, 'F_DLGWINLIST'],
      ['menu-rbutton', 31580, 'F_MENU_RBUTTON'],
    ];
    for (const [webId, code, enumName] of expected) {
      expect(webIdToSakuraEntry(webId)?.code).toBe(code);
      expect(sakuraTokenToWebEntry(code)?.enumName).toBe(enumName);
    }
  });

  it('handles B-batch 2 tag jump candidates, autoscroll velocity, output capping, and function codes', () => {
    const aBuf = new TextBuffer('function foo() {}\nclass Bar {}\nfunction foo() {}\n');
    const bBuf = new TextBuffer('export function foo() {}\n');
    const tagsBuf = new TextBuffer('foo\ta.ts\t1;"\tf\nfoo\tb.ts\t1;"\tf\n');
    const tabs = [
      { id: 't-a', title: 'a.ts', buffer: aBuf },
      { id: 't-b', title: 'b.ts', buffer: bBuf },
      { id: 't-tags', title: 'tags', buffer: tagsBuf },
    ];
    expect(collectTagJumpCandidates(tabs, '')).toEqual([]);
    expect(collectTagJumpCandidates(tabs, 'nonexistent')).toEqual([]);
    expect(collectTagJumpCandidates(tabs, 'Bar')).toEqual([
      { tabId: 't-a', title: 'a.ts', line: 1, column: 0, preview: 'class Bar {}' },
    ]);
    const fooCands = collectTagJumpCandidates(tabs, 'foo');
    expect(fooCands.map((c) => `${c.tabId}:${c.line}`)).toEqual(['t-a:0', 't-b:0', 't-a:2']);

    expect(computeAutoScrollVelocity(100, 100, 110, 90)).toEqual({ vx: 0, vy: 0 });
    expect(computeAutoScrollVelocity(100, 100, 150, 50)).toEqual({ vx: 17, vy: -17 });
    expect(computeAutoScrollVelocity(0, 0, 1000, -1000)).toEqual({ vx: 80, vy: -80 });

    let lines: string[] = [];
    for (let i = 0; i < MAX_OUTPUT_ENTRIES + 25; i++) {
      lines = appendOutputEntries(lines, `line-${i}`);
    }
    expect(lines.length).toBe(MAX_OUTPUT_ENTRIES);
    expect(lines[0]).toBe('line-25');
    expect(lines[lines.length - 1]).toBe(`line-${MAX_OUTPUT_ENTRIES + 24}`);

    const bigLines = appendOutputEntries(
      ['a'.repeat(60_000)],
      'b'.repeat(60_000),
      MAX_OUTPUT_ENTRIES,
      MAX_OUTPUT_TOTAL_CHARS
    );
    expect(bigLines.length).toBe(1);
    expect(bigLines[0].length).toBe(60_000);

    const expected: Array<[string, number, string]> = [
      ['auto-scroll', 30384, 'F_AUTOSCROLL'],
      ['search-box', 30908, 'F_SEARCH_BOX'],
      ['tag-jump-list', 30942, 'F_TAGJUMP_LIST'],
      ['isearch-regexp-next', 30983, 'F_ISEARCH_REGEXP_NEXT'],
      ['isearch-regexp-prev', 30984, 'F_ISEARCH_REGEXP_PREV'],
      ['win-output', 31370, 'F_WIN_OUTPUT'],
    ];
    for (const [webId, code, enumName] of expected) {
      expect(webIdToSakuraEntry(webId)?.code).toBe(code);
      expect(sakuraTokenToWebEntry(code)?.enumName).toBe(enumName);
    }
  });

  it('registers B-batch 3 official Unicode EOL function codes (NEL/PS/LS) with exact v2.4.3 values', () => {
    const expected: Array<[string, number, string]> = [
      ['line-ending-nel', 31084, 'F_CHGMOD_EOL_NEL'],
      ['line-ending-ps', 31085, 'F_CHGMOD_EOL_PS'],
      ['line-ending-ls', 31086, 'F_CHGMOD_EOL_LS'],
    ];
    for (const [webId, code, enumName] of expected) {
      expect(webIdToSakuraEntry(webId)?.code).toBe(code);
      expect(sakuraTokenToWebEntry(code)?.enumName).toBe(enumName);
    }
  });

  it('handles tab group separation, adjacent move/switch, wrap-around, empty group removal, and 5 official codes', () => {
    // normalizeGroupId safeguards
    expect(normalizeGroupId(undefined)).toBe(1);
    expect(normalizeGroupId(0)).toBe(1);
    expect(normalizeGroupId(-3)).toBe(1);
    expect(normalizeGroupId(1.5)).toBe(1);
    expect(normalizeGroupId('2')).toBe(1);
    expect(normalizeGroupId(10_001)).toBe(1);
    expect(normalizeGroupId(3)).toBe(3);

    // 1-group no-op behavior
    const singleGroup = [
      { id: 'a', groupId: 1 },
      { id: 'b', groupId: 1 },
    ];
    expect(moveTabToAdjacentGroup(singleGroup, 'a', 'next')).toBeNull();
    expect(moveTabToAdjacentGroup(singleGroup, 'a', 'prev')).toBeNull();
    expect(switchAdjacentGroup(singleGroup, 'a', 'next')).toBeNull();
    expect(switchAdjacentGroup(singleGroup, 'a', 'prev')).toBeNull();
    expect(separateTabToNewGroup([{ id: 'only', groupId: 1 }], 'only')).toBeNull();

    // Separate active tab into new group
    const sep1 = separateTabToNewGroup(singleGroup, 'b');
    expect(sep1).not.toBeNull();
    expect(sep1!.newGroupId).toBe(2);
    expect(sep1!.tabs).toEqual([
      { id: 'a', groupId: 1 },
      { id: 'b', groupId: 2 },
    ]);

    // Sole tab in its group cannot be separated further
    expect(separateTabToNewGroup(sep1!.tabs, 'b')).toBeNull();
    expect(separateTabToNewGroup(sep1!.tabs, 'a')).toBeNull();

    // Build 3 groups: G1=[a,c], G2=[b], G3=[d]
    const threeGroups = reorderTabsByGroup([
      { id: 'a', groupId: 1 },
      { id: 'b', groupId: 2 },
      { id: 'c', groupId: 1 },
      { id: 'd', groupId: 3 },
    ]);
    expect(getOrderedGroupIds(threeGroups)).toEqual([1, 2, 3]);
    expect(threeGroups.map((t) => t.id)).toEqual(['a', 'c', 'b', 'd']);

    // Switch wrap-around + remembered active tab preference & fallback
    expect(switchAdjacentGroup(threeGroups, 'a', 'next')).toEqual({ targetGroupId: 2, targetTabId: 'b' });
    expect(switchAdjacentGroup(threeGroups, 'a', 'prev')).toEqual({ targetGroupId: 3, targetTabId: 'd' });
    expect(switchAdjacentGroup(threeGroups, 'b', 'prev', { 1: 'c' })).toEqual({ targetGroupId: 1, targetTabId: 'c' });
    expect(switchAdjacentGroup(threeGroups, 'b', 'prev', { 1: 'deleted' })).toEqual({ targetGroupId: 1, targetTabId: 'a' });

    // Move last tab out of G2 -> empty G2 disappears automatically
    const moved = moveTabToAdjacentGroup(threeGroups, 'b', 'next');
    expect(moved).not.toBeNull();
    expect(moved!.targetGroupId).toBe(3);
    expect(getOrderedGroupIds(moved!.tabs)).toEqual([1, 3]);

    // Move with wrap-around from first group prev -> last group
    const wrapped = moveTabToAdjacentGroup(moved!.tabs, 'a', 'prev');
    expect(wrapped).not.toBeNull();
    expect(wrapped!.targetGroupId).toBe(3);

    // Verify all 5 official function codes
    const expected: Array<[string, number, string]> = [
      ['next-group', 31381, 'F_NEXTGROUP'],
      ['prev-group', 31382, 'F_PREVGROUP'],
      ['tab-separate', 31385, 'F_TAB_SEPARATE'],
      ['tab-joint-next', 31386, 'F_TAB_JOINTNEXT'],
      ['tab-joint-prev', 31387, 'F_TAB_JOINTPREV'],
    ];
    for (const [webId, code, enumName] of expected) {
      expect(webIdToSakuraEntry(webId)?.code).toBe(code);
      expect(sakuraTokenToWebEntry(code)?.enumName).toBe(enumName);
    }
  });

  it('handles F_WINLIST dropdown index wrapping and F_TAGJUMP_CLOSE safety decision', () => {
    // F_WINLIST dropdown keyboard navigation wraps cleanly
    expect(stepMenuIndex(0, 3, 1)).toBe(1);
    expect(stepMenuIndex(2, 3, 1)).toBe(0);
    expect(stepMenuIndex(0, 3, -1)).toBe(2);
    expect(stepMenuIndex(-1, 3, 1)).toBe(1);
    expect(stepMenuIndex(0, 0, 1)).toBe(0);

    // F_TAGJUMP_CLOSE only closes source tab when jump succeeded to a DIFFERENT tab
    expect(shouldCloseSourceTabAfterTagJump('tab-a', { jumped: false })).toBe(false);
    expect(shouldCloseSourceTabAfterTagJump('tab-a', { jumped: true, targetTabId: 'tab-a' })).toBe(false);
    expect(shouldCloseSourceTabAfterTagJump('tab-a', { jumped: true, targetTabId: 'tab-b' })).toBe(true);

    // Exact v2.4.3 function code registrations
    expect(webIdToSakuraEntry('tag-jump-close')?.code).toBe(30945);
    expect(sakuraTokenToWebEntry(30945)?.enumName).toBe('F_TAGJUMP_CLOSE');
    expect(webIdToSakuraEntry('win-list')?.code).toBe(31336);
    expect(sakuraTokenToWebEntry(31336)?.enumName).toBe('F_WINLIST');
    // Distinct from F_DLGWINLIST (31337)
    expect(webIdToSakuraEntry('dlg-win-list')?.code).toBe(31337);
  });

  it('handles save-time auto-execution macros, re-entry guard, missing scripts, and error abort', async () => {
    const macros = [
      { id: 5, name: 'second', autoExecOnSave: true },
      { id: 2, name: 'first', autoExecOnSave: true },
      { id: 1, name: 'manual', autoExecOnSave: false },
      { id: 9, name: 'missing', autoExecOnSave: true },
    ];
    expect(getAutoExecOnSaveMacros(macros).map((m) => m.id)).toEqual([2, 5, 9]);

    // 1. Normal run executes in id order and skips missing script with notice
    const executed: number[] = [];
    const notices: string[] = [];
    const ok = await runSaveTimeMacros({
      macros,
      isAlreadyRunning: false,
      isReadOnly: false,
      getScript: (id) => (id === 9 ? null : `// macro ${id}`),
      execute: async (_script, macro) => {
        executed.push(macro.id);
      },
      onSkipNotice: (msg) => notices.push(msg),
    });
    expect(ok).toEqual({ proceedSave: true, ranCount: 2 });
    expect(executed).toEqual([2, 5]);
    expect(notices.length).toBe(1);

    // 2. Re-entry guard skips macros and allows nested save to proceed
    const reExec: number[] = [];
    const reEntry = await runSaveTimeMacros({
      macros,
      isAlreadyRunning: true,
      isReadOnly: false,
      getScript: () => '// noop',
      execute: async (_s, m) => { reExec.push(m.id); },
    });
    expect(reEntry).toEqual({ proceedSave: true, ranCount: 0 });
    expect(reExec).toEqual([]);

    // 3. Read-only doc skips macros cleanly
    const roNotices: string[] = [];
    const roRes = await runSaveTimeMacros({
      macros,
      isAlreadyRunning: false,
      isReadOnly: true,
      getScript: () => '// noop',
      execute: async () => { throw new Error('should not run'); },
      onSkipNotice: (msg) => roNotices.push(msg),
    });
    expect(roRes).toEqual({ proceedSave: true, ranCount: 0 });
    expect(roNotices.length).toBe(1);

    // 4. Error/timeout aborts save with clear error message
    const errRes = await runSaveTimeMacros({
      macros: [{ id: 1, name: 'boom', autoExecOnSave: true }],
      isAlreadyRunning: false,
      isReadOnly: false,
      getScript: () => 'throw new Error("bad")',
      execute: async () => { throw new Error('timeout 5s'); },
    });
    expect(errRes.proceedSave).toBe(false);
    expect(errRes.abortedMessage).toContain('boom');
    expect(errRes.abortedMessage).toContain('timeout 5s');
  });

  it('findAdjacentOutlineLine stops at boundaries without wrapping (official v2.4.3 FuncListNext/Prev)', () => {
    const items = [{ line: 2 }, { line: 10 }, { line: 25 }];
    expect(findAdjacentOutlineLine([], 0, 'next')).toBeNull();
    expect(findAdjacentOutlineLine(items, 0, 'next')).toBe(2);
    expect(findAdjacentOutlineLine(items, 2, 'next')).toBe(10);
    expect(findAdjacentOutlineLine(items, 25, 'next')).toBeNull();
    expect(findAdjacentOutlineLine(items, 30, 'next')).toBeNull();
    expect(findAdjacentOutlineLine(items, 30, 'prev')).toBe(25);
    expect(findAdjacentOutlineLine(items, 10, 'prev')).toBe(2);
    expect(findAdjacentOutlineLine(items, 2, 'prev')).toBeNull();
    expect(findAdjacentOutlineLine(items, 0, 'prev')).toBeNull();
  });

  it('registers UTF-7 official function codes (F_FILE_REOPEN_UTF7, F_CODECNV_UTF72SJIS, F_CODECNV_SJIS2UTF7)', () => {
    const expected: Array<[string, number, string]> = [
      ['ro-utf7', 30116, 'F_FILE_REOPEN_UTF7'],
      ['codecnv-utf72sjis', 30855, 'F_CODECNV_UTF72SJIS'],
      ['codecnv-sjis2utf7', 30863, 'F_CODECNV_SJIS2UTF7'],
    ];
    for (const [webId, code, enumName] of expected) {
      expect(webIdToSakuraEntry(webId)?.code).toBe(code);
      expect(sakuraTokenToWebEntry(code)?.enumName).toBe(enumName);
    }
  });

  it('registers C3 safe alternative official codes (F_FILESAVE_QUIET, F_OPTION_PLUGIN, F_TILE_V, F_TILE_H)', () => {
    const expected: Array<[string, number, string]> = [
      ['save-quiet', 30121, 'F_FILESAVE_QUIET'],
      ['option-plugin', 32017, 'F_OPTION_PLUGIN'],
      ['tile-v', 31331, 'F_TILE_V'],
      ['tile-h', 31332, 'F_TILE_H'],
    ];
    for (const [webId, code, enumName] of expected) {
      expect(webIdToSakuraEntry(webId)?.code).toBe(code);
      expect(sakuraTokenToWebEntry(code)?.enumName).toBe(enumName);
    }
  });

  it('findMatchingHeaderOrSourceTabIndex switches only among open tabs with official v2.4.3 extensions', () => {
    const tabs = ['main.cpp', 'other.txt', 'Main.hpp', 'util.h', 'util.c++'];
    expect(findMatchingHeaderOrSourceTabIndex(tabs, 0)).toBe(2); // main.cpp -> Main.hpp
    expect(findMatchingHeaderOrSourceTabIndex(tabs, 2)).toBe(0); // Main.hpp -> main.cpp
    expect(findMatchingHeaderOrSourceTabIndex(tabs, 3)).toBe(4); // util.h -> util.c++
    expect(findMatchingHeaderOrSourceTabIndex(tabs, 4)).toBe(3); // util.c++ -> util.h
    expect(findMatchingHeaderOrSourceTabIndex(tabs, 1)).toBe(-1); // non-C/C++
    expect(findMatchingHeaderOrSourceTabIndex(['solo.cpp'], 0)).toBe(-1); // no matching tab
  });
});
