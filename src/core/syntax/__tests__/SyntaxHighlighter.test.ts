import { describe, it, expect } from 'vitest';
import { SyntaxHighlighter } from '../SyntaxHighlighter';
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
});
