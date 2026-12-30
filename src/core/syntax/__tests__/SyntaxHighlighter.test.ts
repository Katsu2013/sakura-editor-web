import { describe, it, expect } from 'vitest';
import { SyntaxHighlighter, DocumentSyntaxStateTracker } from '../SyntaxHighlighter';
import { DEFAULT_TYPE_SETTINGS, DEFAULT_MARKDOWN_REGEX_KEYWORDS } from '../../config/TypeSettingsModel';
import { validateTypeSettingItem } from '../../config/SettingsValidator';

describe('SyntaxHighlighter', () => {
  it('does not highlight unconfigured words when keywordSet1 is empty', () => {
    const jsBase = DEFAULT_TYPE_SETTINGS.find((t) => t.id === 'type-js')!;
    const typeWithoutKeywords = {
      ...jsBase,
      keywordSet1: '',
      keywordSets2to10: Array(9).fill(''),
    };

    const rule = SyntaxHighlighter.buildRuleForType(typeWithoutKeywords, [
      { id: 1, name: 'JavaScript', caseSensitive: true, keywords: ['const', 'function', 'return'] },
    ]);

    const { tokens } = SyntaxHighlighter.tokenizeLine('const myFunc = function() { return 1; }', rule);
    const keywordTokens = tokens.filter((t) => t.type.startsWith('keyword'));
    expect(keywordTokens).toHaveLength(0);
  });

  it('does not force-highlight Markdown headings, lists, quotes, or backticks when regex keywords are disabled', () => {
    const mdBase = DEFAULT_TYPE_SETTINGS.find((t) => t.id === 'type-md')!;
    const mdDisabled = {
      ...mdBase,
      useRegexKeywords: false,
      regexKeywords: [],
    };
    const rule = SyntaxHighlighter.buildRuleForType(mdDisabled, [
      { id: 17, name: 'Markdown', caseSensitive: false, keywords: ['http', 'https', 'ftp', 'mailto'] },
    ]);

    for (const line of ['# Heading 1', '## Subheading', '- list item', '> quote line', '`inline` 123']) {
      const { tokens } = SyntaxHighlighter.tokenizeLine(line, rule);
      const nonText = tokens.filter((t) => t.type !== 'text');
      expect(nonText).toEqual([]);
    }
  });

  it('compiles all default Markdown regex keywords safely and highlights Markdown syntax accurately', () => {
    for (const entry of DEFAULT_MARKDOWN_REGEX_KEYWORDS) {
      expect(SyntaxHighlighter.compileRegexKeywordPattern(entry.pattern)).not.toBeNull();
    }

    const mdDefault = DEFAULT_TYPE_SETTINGS.find((t) => t.id === 'type-md')!;
    const rule = SyntaxHighlighter.buildRuleForType(mdDefault, []);

    const extract = (line: string) =>
      SyntaxHighlighter.tokenizeLine(line, rule).tokens
        .filter((t) => t.type !== 'text')
        .map((t) => ({ text: line.slice(t.start, t.end), type: t.type }));

    expect(extract('# Heading 1')).toEqual([{ text: '# Heading 1', type: 'regex1' }]);
    expect(extract('> Quoted line')).toEqual([{ text: '> Quoted line', type: 'regex2' }]);
    expect(extract('```typescript')).toEqual([{ text: '```typescript', type: 'regex4' }]);
    expect(extract('---')).toEqual([{ text: '---', type: 'regex7' }]);
    expect(extract('<!-- comment -->')).toEqual([{ text: '<!-- comment -->', type: 'comment' }]);

    // 1行内にリスト・太字・インラインコード・リンク・打ち消し線が混在するケース
    const mixed = '- **重要** な `code` と [リンク](https://example.com) と ~~旧仕様~~';
    expect(extract(mixed)).toEqual([
      { text: '- ', type: 'regex9' },
      { text: '**重要**', type: 'regex5' },
      { text: '`code`', type: 'regex3' },
      { text: '[リンク](https://example.com)', type: 'regex6' },
      { text: '~~旧仕様~~', type: 'regex8' },
    ]);

    // タスクリストと太字の混在
    expect(extract('- [x] **完了**')).toEqual([
      { text: '- [x]', type: 'regex10' },
      { text: '**完了**', type: 'regex5' },
    ]);

    // 通常の文章や単語 "http" は勝手に修飾されない
    expect(extract('普通の文章と http の説明 123')).toEqual([]);
  });

  it('highlights Markdown headings when configured via regexKeywords and respects useRegexKeywords toggle', () => {
    const mdBase = DEFAULT_TYPE_SETTINGS.find((t) => t.id === 'type-md')!;
    const configuredMd = {
      ...mdBase,
      useRegexKeywords: true,
      regexKeywords: [
        { id: 'r1', pattern: '^#{1,6}\\s+.*$', colorName: '正規表現キーワード1' },
        { id: 'r2', pattern: '/TODO/ki', colorName: '正規表現キーワード2' },
      ],
    };

    const ruleOn = SyntaxHighlighter.buildRuleForType(configuredMd, []);
    const headingLine = '# Title Section';
    const headingTokens = SyntaxHighlighter.tokenizeLine(headingLine, ruleOn).tokens;
    expect(headingTokens).toEqual([{ type: 'regex1', start: 0, end: headingLine.length }]);

    const todoLine = 'note: todo item';
    const todoTokens = SyntaxHighlighter.tokenizeLine(todoLine, ruleOn).tokens.filter((t) => t.type !== 'text');
    expect(todoTokens.map((t) => ({ text: todoLine.slice(t.start, t.end), type: t.type }))).toEqual([
      { text: 'todo', type: 'regex2' },
    ]);

    // useRegexKeywords: false ならマッチしない
    const ruleOff = SyntaxHighlighter.buildRuleForType({ ...configuredMd, useRegexKeywords: false }, []);
    const offTokens = SyntaxHighlighter.tokenizeLine(headingLine, ruleOff).tokens.filter((t) => t.type !== 'text');
    expect(offTokens).toEqual([]);
  });

  it('applies keyword sets and regex keywords even on Text / Base types', () => {
    const baseType = DEFAULT_TYPE_SETTINGS.find((t) => t.id === 'type-base')!;
    const configured = {
      ...baseType,
      keywordSet1: 'CustomJP',
      useRegexKeywords: true,
      regexKeywords: [{ id: 'r1', pattern: '/\\[WARN\\]/k', colorName: '正規表現キーワード3' }],
    };

    const rule = SyntaxHighlighter.buildRuleForType(configured, [
      { id: 1, name: 'CustomJP', caseSensitive: true, keywords: ['重要', '##'] },
    ]);

    const line = '[WARN] ## 重要 なお知らせ';
    const nonText = SyntaxHighlighter.tokenizeLine(line, rule).tokens
      .filter((t) => t.type !== 'text')
      .map((t) => ({ text: line.slice(t.start, t.end), type: t.type }));

    expect(nonText).toEqual([
      { text: '[WARN]', type: 'regex3' },
      { text: '##', type: 'keyword' },
      { text: '重要', type: 'keyword' },
    ]);
  });

  it('safely ignores empty or ReDoS-unsafe regex keyword patterns', () => {
    expect(SyntaxHighlighter.compileRegexKeywordPattern('///k')).toBeNull();
    expect(SyntaxHighlighter.compileRegexKeywordPattern('(a+)+$')).toBeNull();
    expect(SyntaxHighlighter.compileRegexKeywordPattern('[invalid')).toBeNull();
  });

  it('highlights only words present in configured keyword sets', () => {
    const jsBase = DEFAULT_TYPE_SETTINGS.find((t) => t.id === 'type-js')!;
    const customType = {
      ...jsBase,
      keywordSet1: 'CustomSet1',
      keywordSets2to10: ['CustomSet2', ...Array(8).fill('')],
    };

    const rule = SyntaxHighlighter.buildRuleForType(customType, [
      { id: 1, name: 'CustomSet1', caseSensitive: true, keywords: ['alpha'] },
      { id: 2, name: 'CustomSet2', caseSensitive: false, keywords: ['beta'] },
    ]);

    const line = 'const alpha BETA gamma';
    const { tokens } = SyntaxHighlighter.tokenizeLine(line, rule);
    const words = tokens
      .filter((t) => t.type !== 'text')
      .map((t) => ({ word: line.slice(t.start, t.end), type: t.type }));

    expect(words).toEqual([
      { word: 'alpha', type: 'keyword' },
      { word: 'BETA', type: 'keyword2' },
    ]);
  });

  it('does not force-highlight preprocessor or variable prefixes as keyword when not configured', () => {
    const cppBase = DEFAULT_TYPE_SETTINGS.find((t) => t.id === 'type-cpp')!;
    const cppNoKw = {
      ...cppBase,
      keywordSet1: '',
      keywordSets2to10: Array(9).fill(''),
    };
    const rule = SyntaxHighlighter.buildRuleForType(cppNoKw, []);

    const { tokens } = SyntaxHighlighter.tokenizeLine('#define FOO @bar $baz', rule);
    const keywordTokens = tokens.filter((t) => t.type.startsWith('keyword'));
    expect(keywordTokens).toHaveLength(0);
  });

  it('splits hyphenated identifiers normally unless a keyword set contains hyphenated keywords', () => {
    const jsBase = DEFAULT_TYPE_SETTINGS.find((t) => t.id === 'type-js')!;
    const jsRule = SyntaxHighlighter.buildRuleForType(
      { ...jsBase, keywordSet1: 'MyJS', keywordSets2to10: Array(9).fill('') },
      [{ id: 1, name: 'MyJS', caseSensitive: true, keywords: ['foo'] }]
    );

    const jsLine = 'foo-bar';
    const jsRes = SyntaxHighlighter.tokenizeLine(jsLine, jsRule);
    expect(
      jsRes.tokens.filter((t) => t.type === 'keyword').map((t) => jsLine.slice(t.start, t.end))
    ).toEqual(['foo']);

    const cssBase = DEFAULT_TYPE_SETTINGS.find((t) => t.id === 'type-css')!;
    const cssRule = SyntaxHighlighter.buildRuleForType(
      { ...cssBase, keywordSet1: 'CSS', keywordSets2to10: Array(9).fill('') },
      [{ id: 1, name: 'CSS', caseSensitive: false, keywords: ['font-family'] }]
    );
    const cssLine = 'font-family: monospace;';
    const cssRes = SyntaxHighlighter.tokenizeLine(cssLine, cssRule);
    expect(
      cssRes.tokens.filter((t) => t.type === 'keyword').map((t) => cssLine.slice(t.start, t.end))
    ).toEqual(['font-family']);
  });

  it('preserves useRegexKeywords and regexKeywords through SettingsValidator', () => {
    const mdBase = DEFAULT_TYPE_SETTINGS.find((t) => t.id === 'type-md')!;
    const validated = validateTypeSettingItem({
      ...mdBase,
      useRegexKeywords: true,
      regexKeywords: [{ id: 'r1', pattern: '^# .+$', colorName: '正規表現キーワード1' }],
    });
    expect(validated?.useRegexKeywords).toBe(true);
    expect(validated?.regexKeywords).toEqual([
      { id: 'r1', pattern: '^# .+$', colorName: '正規表現キーワード1' },
    ]);
  });

  it('respects stringEscape modes (PL/SQL double-quote & none) and stringLineOnly multiline strings', () => {
    const sqlBase = DEFAULT_TYPE_SETTINGS.find((t) => t.id === 'type-plsql')!;
    const plsqlRule = SyntaxHighlighter.buildRuleForType(
      { ...sqlBase, stringEscape: 'PL/SQL言語風 ""', stringLineOnly: true },
      []
    );
    const sqlLine = "SELECT 'it''s ok' FROM t";
    const sqlTokens = SyntaxHighlighter.tokenizeLine(sqlLine, plsqlRule).tokens;
    const strTok = sqlTokens.find((t) => t.type === 'string');
    expect(strTok).toBeDefined();
    expect(sqlLine.slice(strTok!.start, strTok!.end)).toBe("'it''s ok'");

    // stringEscape === 'なし' では \" でエスケープされない
    const jsBase = DEFAULT_TYPE_SETTINGS.find((t) => t.id === 'type-js')!;
    const noEscRule = SyntaxHighlighter.buildRuleForType(
      { ...jsBase, stringEscape: 'なし', stringLineOnly: true },
      []
    );
    const noEscLine = '"abc\\" def';
    const noEscStr = SyntaxHighlighter.tokenizeLine(noEscLine, noEscRule).tokens.find(
      (t) => t.type === 'doubleString'
    );
    expect(noEscLine.slice(noEscStr!.start, noEscStr!.end)).toBe('"abc\\"');

    // stringLineOnly === false で複数行文字列状態を次行へ引き継ぐ
    const multiRule = SyntaxHighlighter.buildRuleForType(
      { ...jsBase, stringLineOnly: false },
      []
    );
    const line1Res = SyntaxHighlighter.tokenizeLine('"hello', multiRule);
    expect(line1Res.nextState.multilineStringDelimiter).toBe('"');
    const line2Res = SyntaxHighlighter.tokenizeLine('world" + 1', multiRule, line1Res.nextState);
    expect(line2Res.nextState.multilineStringDelimiter).toBeUndefined();
    expect(line2Res.tokens[0]).toEqual({ type: 'doubleString', start: 0, end: 6 });
  });

  it('preserves regex keyword priority and non-overlapping matches across many patterns and hits (P12)', () => {
    const baseText = DEFAULT_TYPE_SETTINGS.find((t) => t.id === 'type-text')!;
    const regexRule = SyntaxHighlighter.buildRuleForType(
      {
        ...baseText,
        useRegexKeywords: true,
        regexKeywords: [
          { id: 'r1', pattern: '/aa/k', colorName: '正規表現キーワード1' },
          { id: 'r2', pattern: '/ab/k', colorName: '正規表現キーワード2' },
          { id: 'r3', pattern: '/bb/k', colorName: '正規表現キーワード3' },
          { id: 'r4', pattern: '/cc/k', colorName: '正規表現キーワード4' },
          { id: 'r5', pattern: '/dd/k', colorName: '正規表現キーワード5' },
          { id: 'r6', pattern: '/ee/k', colorName: '正規表現キーワード6' },
          { id: 'r7', pattern: '/ff/k', colorName: '正規表現キーワード7' },
          { id: 'r8', pattern: '/gg/k', colorName: '正規表現キーワード8' },
        ],
      },
      []
    );

    // "aab" では先勝ちで regex1 ("aa") が採用され、重なる regex2 ("ab") はスキップされる
    const overlapRes = SyntaxHighlighter.tokenizeLine('aab cc dd ee ff gg', regexRule);
    expect(overlapRes.tokens.filter((t) => t.type.startsWith('regex'))).toEqual([
      { type: 'regex1', start: 0, end: 2 },
      { type: 'regex4', start: 4, end: 6 },
      { type: 'regex5', start: 7, end: 9 },
      { type: 'regex6', start: 10, end: 12 },
      { type: 'regex7', start: 13, end: 15 },
      { type: 'regex8', start: 16, end: 18 },
    ]);

    // 高密度な 8 パターン混在行でもソートマージで全区間を正確に色分けできる
    const denseLine = 'aa bb cc dd ee ff gg '.repeat(200);
    const denseRes = SyntaxHighlighter.tokenizeLine(denseLine, regexRule);
    const r1Count = denseRes.tokens.filter((t) => t.type === 'regex1').length;
    const r8Count = denseRes.tokens.filter((t) => t.type === 'regex8').length;
    expect(r1Count).toBe(200);
    expect(r8Count).toBe(200);
  });

  it('matches Batch REM comments only at word boundaries followed by whitespace/EOL and avoids O(N^2) slowdown (C25 + P16)', () => {
    const batType = DEFAULT_TYPE_SETTINGS.find((t) => t.id === 'type-bat')!;
    const batRule = SyntaxHighlighter.buildRuleForType(batType, []);

    // echo remove_file.txt must NOT treat "remove_file.txt" as a REM comment
    const nonCommentLine = 'echo remove_file.txt';
    const nonCommentTokens = SyntaxHighlighter.tokenizeLine(nonCommentLine, batRule).tokens;
    expect(nonCommentTokens.filter((t) => t.type === 'comment')).toHaveLength(0);

    // Identifiers ending with rem (e.g., myrem foo) must NOT be treated as REM comment
    expect(
      SyntaxHighlighter.tokenizeLine('myrem foo', batRule).tokens.filter((t) => t.type === 'comment')
    ).toHaveLength(0);

    // True REM comments (uppercase/lowercase, leading spaces, tab, bare EOL REM, ::)
    for (const commentLine of ['REM comment text', '  rem\tindented comment', 'REM', ':: label comment']) {
      const commentToks = SyntaxHighlighter.tokenizeLine(commentLine, batRule).tokens.filter(
        (t) => t.type === 'comment'
      );
      expect(commentToks).toHaveLength(1);
    }

    // Performance check: 10,000 Japanese chars on Batch rule must avoid catastrophic slowdown
    // (warm-up + min of 3 runs + relaxed 500ms threshold to avoid parallel CPU-contention flakes)
    const longJpLine = 'あ'.repeat(10000);
    const longRes = SyntaxHighlighter.tokenizeLine(longJpLine, batRule); // warm-up + correctness check
    expect(longRes.tokens.filter((t) => t.type === 'comment')).toHaveLength(0);
    let minElapsed = Number.POSITIVE_INFINITY;
    for (let i = 0; i < 3; i++) {
      const t0 = performance.now();
      SyntaxHighlighter.tokenizeLine(longJpLine, batRule);
      minElapsed = Math.min(minElapsed, performance.now() - t0);
    }
    expect(minElapsed).toBeLessThan(500);
  });

  it('supports column-restricted line comments via lineCommentColumn1..3 (C25)', () => {
    const cobolBase = DEFAULT_TYPE_SETTINGS.find((t) => t.id === 'type-cobol')!;
    const cobolCol7 = {
      ...cobolBase,
      commentStyle: { line1: '*' },
      lineCommentColumn1: 6, // 0-based column 6 (COBOL column 7)
    };
    const rule = SyntaxHighlighter.buildRuleForType(cobolCol7, []);

    // '*' at column 6 -> comment from col 6 to EOL
    const commentLine = '000100* COMMENT LINE';
    const cToks = SyntaxHighlighter.tokenizeLine(commentLine, rule).tokens.filter((t) => t.type === 'comment');
    expect(cToks).toEqual([{ type: 'comment', start: 6, end: commentLine.length }]);

    // '*' at column 10 -> NOT a comment
    const exprLine = '000200    COMPUTE A = B * C.';
    const eToks = SyntaxHighlighter.tokenizeLine(exprLine, rule).tokens.filter((t) => t.type === 'comment');
    expect(eToks).toHaveLength(0);
  });

  it('invalidates DocumentSyntaxStateTracker cache when string/comment rule options change (C26)', () => {
    const jsBase = DEFAULT_TYPE_SETTINGS.find((t) => t.id === 'type-js')!;
    const lines = ['const s = "unclosed string', 'still string?"'];
    const tracker = new DocumentSyntaxStateTracker();

    const ruleLineOnly = SyntaxHighlighter.buildRuleForType({ ...jsBase, stringLineOnly: true }, []);
    expect(tracker.getInState(1, (i) => lines[i], lines.length, ruleLineOnly)).toEqual({});

    // Toggle stringLineOnly to false on the same tracker instance -> cache MUST invalidate immediately
    const ruleMultiLine = SyntaxHighlighter.buildRuleForType({ ...jsBase, stringLineOnly: false }, []);
    expect(tracker.getInState(1, (i) => lines[i], lines.length, ruleMultiLine)).toEqual({
      multilineStringDelimiter: '"',
    });

    // Toggling stringEscapeMode must also invalidate cache
    const escLines = ['"abc\\"', 'next line'];
    const ruleBackslash = SyntaxHighlighter.buildRuleForType(
      { ...jsBase, stringLineOnly: false, stringEscape: 'C/C++言語風 \\' },
      []
    );
    expect(tracker.getInState(1, (i) => escLines[i], escLines.length, ruleBackslash)).toEqual({
      multilineStringDelimiter: '"',
    });

    const ruleNoEsc = SyntaxHighlighter.buildRuleForType(
      { ...jsBase, stringLineOnly: false, stringEscape: 'なし' },
      []
    );
    expect(tracker.getInState(1, (i) => escLines[i], escLines.length, ruleNoEsc)).toEqual({});
  });

  it('reuses cached downstream states on convergence and tracks state without token allocation (P09)', () => {
    const jsBase = DEFAULT_TYPE_SETTINGS.find((t) => t.id === 'type-js')!;
    const rule = SyntaxHighlighter.buildRuleForType(jsBase, []);
    const lines = Array.from({ length: 1000 }, (_, idx) => `const x${idx} = ${idx};`);
    const tracker = new DocumentSyntaxStateTracker();

    // Initial full scan
    expect(tracker.getInState(999, (i) => lines[i], lines.length, rule)).toEqual({});

    // Single-line edit that does NOT change line-end state -> only line 1 should be rescanned
    lines[1] = 'const x1 = 999;';
    tracker.invalidateFrom(1);
    let readCount = 0;
    const stateAfterBenignEdit = tracker.getInState(
      999,
      (i) => {
        readCount++;
        return lines[i];
      },
      lines.length,
      rule
    );
    expect(stateAfterBenignEdit).toEqual({});
    expect(readCount).toBe(1);

    // Edit opening a block comment on line 1 that closes on line 4 -> converges at line 4, skips lines 5..998
    lines[1] = '/* open comment';
    lines[4] = 'close comment */ const x4 = 4;';
    tracker.invalidateFrom(1, 4);
    readCount = 0;
    const stateAt2 = tracker.getInState(
      2,
      (i) => {
        readCount++;
        return lines[i];
      },
      lines.length,
      rule
    );
    expect(stateAt2).toEqual({ blockCommentEnd: '*/' });

    const stateAt999 = tracker.getInState(
      999,
      (i) => {
        readCount++;
        return lines[i];
      },
      lines.length,
      rule
    );
    expect(stateAt999).toEqual({});
    expect(readCount).toBe(4); // lines 1, 2, 3, 4 only!

    // Unclosed comment propagates all the way to line 999
    lines[4] = 'still in comment';
    tracker.invalidateFrom(4);
    expect(tracker.getInState(999, (i) => lines[i], lines.length, rule)).toEqual({
      blockCommentEnd: '*/',
    });

    // scanLineStateOnly matches tokenizeLine nextState directly
    expect(SyntaxHighlighter.scanLineStateOnly('/* start', rule, {})).toEqual({
      blockCommentEnd: '*/',
    });
    expect(SyntaxHighlighter.scanLineStateOnly('end */ // /* ignored', rule, { blockCommentEnd: '*/' })).toEqual({});
  });

  it('parses numeric literals strictly with hex/binary/decimal/exponent rules and rejects invalid suffixes (C27)', () => {
    const jsBase = DEFAULT_TYPE_SETTINGS.find((t) => t.id === 'type-js')!;
    const rule = SyntaxHighlighter.buildRuleForType(
      { ...jsBase, keywordSet1: '', keywordSets2to10: Array(9).fill('') },
      []
    );
    const getNums = (line: string) =>
      SyntaxHighlighter.tokenizeLine(line, rule).tokens
        .filter((t) => t.type === 'number')
        .map((t) => line.slice(t.start, t.end));

    // Valid numbers
    expect(getNums('0x1A2F 0Xff_00 0b1010 42 3.14 1e+5 2.5E-3 100UL 3.5f')).toEqual([
      '0x1A2F',
      '0Xff_00',
      '0b1010',
      '42',
      '3.14',
      '1e+5',
      '2.5E-3',
      '100UL',
      '3.5f',
    ]);

    // Invalid numeric-like tokens must NOT highlight invalid suffix as number
    expect(getNums('123abcdef 10em 0x10g 0b102')).toEqual([]);

    // Multiple dots: 1.2.3 must NOT be treated as a single number token
    const dottedNums = getNums('1.2.3');
    expect(dottedNums).not.toContain('1.2.3');
    expect(dottedNums).toEqual(['1.2', '3']);
  });

  it('compiles Sakura/bregonig m<delim>...<delim>[flags] regex keyword patterns accurately (C28)', () => {
    const hashRx = SyntaxHighlighter.compileRegexKeywordPattern('m#https?://example\\.com#k');
    expect(hashRx).not.toBeNull();
    expect(hashRx!.flags).toBe('g');
    expect('visit https://example.com now'.match(hashRx!)).toEqual(['https://example.com']);

    const slashMRx = SyntaxHighlighter.compileRegexKeywordPattern('m/foo/ki');
    expect(slashMRx).not.toBeNull();
    expect(slashMRx!.flags).toContain('i');
    expect(slashMRx!.flags).not.toContain('k');
    expect('FOO bar foo'.match(slashMRx!)).toEqual(['FOO', 'foo']);

    const bangEscRx = SyntaxHighlighter.compileRegexKeywordPattern('m!a\\!b!kis');
    expect(bangEscRx).not.toBeNull();
    expect(bangEscRx!.flags).toContain('i');
    expect(bangEscRx!.flags).toContain('s');
    expect('A!B'.match(bangEscRx!)).toEqual(['A!B']);

    const pipeRx = SyntaxHighlighter.compileRegexKeywordPattern('m|foo\\|bar|k');
    expect(pipeRx).not.toBeNull();
    expect('foo|bar foo'.match(pipeRx!)).toEqual(['foo|bar']);

    // Empty m##k must return null
    expect(SyntaxHighlighter.compileRegexKeywordPattern('m##k')).toBeNull();

    // End-to-end highlight with m#...#k
    const baseText = DEFAULT_TYPE_SETTINGS.find((t) => t.id === 'type-text')!;
    const rule = SyntaxHighlighter.buildRuleForType(
      {
        ...baseText,
        useRegexKeywords: true,
        regexKeywords: [
          { id: 'r1', pattern: 'm#https?://example\\.com#k', colorName: '正規表現キーワード1' },
          { id: 'r2', pattern: 'm/TODO/ki', colorName: '正規表現キーワード2' },
        ],
      },
      []
    );
    const line = 'todo: https://example.com';
    const hits = SyntaxHighlighter.tokenizeLine(line, rule).tokens
      .filter((t) => t.type !== 'text')
      .map((t) => ({ text: line.slice(t.start, t.end), type: t.type }));
    expect(hits).toEqual([
      { text: 'todo', type: 'regex2' },
      { text: 'https://example.com', type: 'regex1' },
    ]);
  });

  it('handles escaped delimiters inside multiline strings on opening and continuation lines (S26)', () => {
    const jsBase = DEFAULT_TYPE_SETTINGS.find((t) => t.id === 'type-js')!;
    const rule = SyntaxHighlighter.buildRuleForType(jsBase, []);

    const line1 = 'const s = `hello \\` world';
    const r1 = SyntaxHighlighter.tokenizeLine(line1, rule);
    expect(r1.nextState.multilineStringDelimiter).toBe('`');
    expect(r1.tokens.filter((t) => t.type === 'string')).toHaveLength(1);

    const line2 = 'still \\` string` + 1';
    const r2 = SyntaxHighlighter.tokenizeLine(line2, rule, r1.nextState);
    expect(r2.nextState.multilineStringDelimiter).toBeUndefined();
    expect(r2.tokens[0]).toEqual({ type: 'string', start: 0, end: 16 });
  });

  it('derives string/number highlighting from colorSettings, avoids swallowing return-1 with hyphenated keywords, and coalesces text tokens (C48 + P27)', () => {
    const textBase = DEFAULT_TYPE_SETTINGS.find((t) => t.id === 'type-text')!;
    const textWithNum = {
      ...textBase,
      colorSettings: {
        ...textBase.colorSettings,
        number: { ...textBase.colorSettings.number, show: true },
        doubleString: { ...textBase.colorSettings.doubleString, show: true },
      },
    };
    const textRule = SyntaxHighlighter.buildRuleForType(textWithNum, []);
    const textLine = '"abc" 42';
    const textToks = SyntaxHighlighter.tokenizeLine(textLine, textRule).tokens
      .filter((t) => t.type !== 'text')
      .map((t) => ({ text: textLine.slice(t.start, t.end), type: t.type }));
    expect(textToks).toEqual([
      { text: '"abc"', type: 'doubleString' },
      { text: '42', type: 'number' },
    ]);

    const jsBase = DEFAULT_TYPE_SETTINGS.find((t) => t.id === 'type-js')!;
    const hyphenRule = SyntaxHighlighter.buildRuleForType(
      { ...jsBase, keywordSet1: 'Mixed', keywordSets2to10: Array(9).fill('') },
      [{ id: 1, name: 'Mixed', caseSensitive: true, keywords: ['return', 'data-test'] }]
    );
    const expr = 'return-1; data-test';
    const exprToks = SyntaxHighlighter.tokenizeLine(expr, hyphenRule).tokens
      .filter((t) => t.type !== 'text')
      .map((t) => ({ text: expr.slice(t.start, t.end), type: t.type }));
    expect(exprToks).toEqual([
      { text: 'return', type: 'keyword' },
      { text: '1', type: 'number' },
      { text: 'data-test', type: 'keyword' },
    ]);

    // P27: consecutive 'text' tokens are coalesced
    const plain = '   ===   ';
    const plainToks = SyntaxHighlighter.tokenizeLine(plain, textRule).tokens;
    expect(plainToks).toEqual([{ type: 'text', start: 0, end: plain.length }]);
  });
});
