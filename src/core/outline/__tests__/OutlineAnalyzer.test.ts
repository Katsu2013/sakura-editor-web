import { describe, it, expect } from 'vitest';
import { TextBuffer } from '../../buffer/TextBuffer';
import {
  DEFAULT_MARKDOWN_OUTLINE_RULE,
  SAKURA_OUTLINE_TYPES,
  SAKURA_STANDARD_OUTLINE_OPTIONS,
  analyzeOutline,
  analyzeOutlineWithRuleFile,
  parseOutlineRuleFile,
} from '../OutlineAnalyzer';

describe('OutlineAnalyzer (Sakura Editor 2.4.3.7173 authentic compatibility)', () => {
  it('exposes only authentic EOutlineType standard rules without invented Markdown standard rule', () => {
    const labels = SAKURA_STANDARD_OUTLINE_OPTIONS.map((o) => o.label);
    expect(labels).not.toContain('Markdown');
    expect(SAKURA_STANDARD_OUTLINE_OPTIONS.some((o) => o.id === SAKURA_OUTLINE_TYPES.FILE)).toBe(false);
    expect(SAKURA_STANDARD_OUTLINE_OPTIONS.find((o) => o.id === 1)?.label).toBe('C/C++');
    expect(SAKURA_STANDARD_OUTLINE_OPTIONS.find((o) => o.id === 16)?.label).toBe('C++');
    expect(SAKURA_STANDARD_OUTLINE_OPTIONS.find((o) => o.id === 3)?.label).toBe('テキスト');
    expect(SAKURA_STANDARD_OUTLINE_OPTIONS.find((o) => o.id === 10)?.label).toBe('HTML');
    expect(SAKURA_STANDARD_OUTLINE_OPTIONS.find((o) => o.id === 13)?.label).toBe('Python');
  });

  it('parses and executes authentic prefix-mode .rule files with /// and Lv=N', () => {
    const rule = [
      '// メモ用ルール',
      '; コメント行',
      '■ /// 大見出し,Lv=1',
      '  ・ /// 小見出し,Lv=2',
      '◆ /// 中見出し',
    ].join('\r\n');

    const parsed = parseOutlineRuleFile(rule);
    expect(parsed.isRegexMode).toBe(false);
    expect(parsed.rules).toHaveLength(3);
    expect(parsed.rules[0]).toMatchObject({ pattern: '■', groupName: '大見出し', level: 1 });
    expect(parsed.rules[1]).toMatchObject({ pattern: '・', groupName: '小見出し', level: 2 });

    const buf = new TextBuffer('■ 第1章\r\n  ・ 項目A\r\n通常行\r\n◆ 補足\r\n');
    const items = analyzeOutlineWithRuleFile(buf, rule);
    expect(items.map(({ line, level, text }) => ({ line, level, text }))).toEqual([
      { line: 1, level: 1, text: '■ 第1章' },
      { line: 2, level: 2, text: '・ 項目A' },
      { line: 4, level: 1, text: '◆ 補足' },
    ]);
  });

  it('parses and executes ;Mode=Regex .rule files including DEFAULT_MARKDOWN_OUTLINE_RULE', () => {
    const buf = new TextBuffer('# Title\n\n## Section A\nbody\n### Sub 1\n###### Deep\n');
    const items = analyzeOutline(buf, SAKURA_OUTLINE_TYPES.FILE, DEFAULT_MARKDOWN_OUTLINE_RULE);
    expect(items.map(({ line, level, text }) => ({ line, level, text }))).toEqual([
      { line: 1, level: 1, text: 'Title' },
      { line: 3, level: 2, text: 'Section A' },
      { line: 5, level: 3, text: 'Sub 1' },
      { line: 6, level: 6, text: 'Deep' },
    ]);
  });

  it('supports Except exclusion rules with higher priority than matching rules in both Normal and Regex modes (C11)', () => {
    // Even when Except appears AFTER the matching rule, it must exclude matched lines
    const normalRule = [
      '■ /// 見出し,Lv=1',
      '■【除外】 /// Except',
    ].join('\r\n');

    const normalBuf = new TextBuffer('■ 正常な見出し\n■【除外】無視すべき見出し\n■ 次の見出し\n');
    const normalItems = analyzeOutlineWithRuleFile(normalBuf, normalRule);
    expect(normalItems.map((i) => i.text)).toEqual(['■ 正常な見出し', '■ 次の見出し']);

    const regexRule = [
      ';Mode=Regex',
      '^.*function\\s+(\\w+) /// $1,Lv=1',
      '^\\s*// /// Except',
    ].join('\r\n');

    const regexBuf = new TextBuffer('// function commentedOut()\nfunction realFunc()\n  // function indentedComment()\n');
    const regexItems = analyzeOutlineWithRuleFile(regexBuf, regexRule);
    expect(regexItems.map(({ line, text }) => ({ line, text }))).toEqual([
      { line: 2, text: 'realFunc' },
    ]);
  });

  it('supports ;Mode=RegexReplace 3-field format (pattern /// replacement /// group,Lv=N) and Except (C11)', () => {
    const rule = [
      ';Mode=RegexReplace',
      '^\\s*function\\s+([A-Za-z_]\\w*).*$ /// $1 /// 関数,Lv=1',
      '^\\s*class\\s+([A-Za-z_]\\w*).*$ /// [Class] \\1 /// クラス,Lv=2',
      '^\\s*// ///  /// Except',
    ].join('\r\n');

    const parsed = parseOutlineRuleFile(rule);
    expect(parsed.mode).toBe('regexReplace');
    expect(parsed.isRegexMode).toBe(true);
    expect(parsed.rules).toHaveLength(2);
    expect(parsed.exceptRules).toHaveLength(1);

    const buf = new TextBuffer(
      [
        '// function ignoredFunc() {}',
        'function test',
        'function compute(a, b) {',
        '  class MyWidget extends Base {',
      ].join('\n')
    );

    const items = analyzeOutlineWithRuleFile(buf, rule);
    expect(items.map(({ line, level, text, groupName }) => ({ line, level, text, groupName }))).toEqual([
      { line: 2, level: 1, text: 'test', groupName: '関数' },
      { line: 3, level: 1, text: 'compute', groupName: '関数' },
      { line: 4, level: 2, text: '[Class] MyWidget', groupName: 'クラス' },
    ]);
  });

  it('parses C/C++ skipping block/line comments and strings while detecting inline functions, ctors/dtors, and multiline params (C33)', () => {
    const cppSource = [
      '/*',
      'void fakeInComment() {',
      'class FakeClass {',
      '*/',
      '// void fakeLineComment() {',
      'const char* s = "void fakeInString() {";',
      'namespace App {',
      'class MyClass {',
      'void protoOnly(int x);',
      'void realInline() {}',
      'MyClass::MyClass() {',
      'MyClass::~MyClass() {}',
      'int realMulti(',
      '  int a,',
      '  int b) {',
      'int realOk(int x) {',
      'int allmanStyle(int y)',
      '{',
      '  if (y > 0) {',
      '    return y;',
      '  }',
      '}',
    ].join('\n');

    const buf = new TextBuffer(cppSource);
    const items = analyzeOutline(buf, SAKURA_OUTLINE_TYPES.CPP);

    expect(items.map(({ line, text, kind }) => ({ line, text, kind }))).toEqual([
      { line: 7, text: 'namespace App', kind: 'class' },
      { line: 8, text: 'class MyClass', kind: 'class' },
      { line: 10, text: 'realInline()', kind: 'function' },
      { line: 11, text: 'MyClass::MyClass()', kind: 'function' },
      { line: 12, text: 'MyClass::~MyClass()', kind: 'function' },
      { line: 13, text: 'realMulti()', kind: 'function' },
      { line: 16, text: 'realOk()', kind: 'function' },
      { line: 17, text: 'allmanStyle()', kind: 'function' },
    ]);
  });

  it('handles FILETREE (20) distinctly without falling back to TEXT heading extraction (C33)', () => {
    const textBuf = new TextBuffer('■ トピック1\n【概要】\n第1章 はじめに\n');
    const textItems = analyzeOutline(textBuf, SAKURA_OUTLINE_TYPES.TEXT);
    expect(textItems).toHaveLength(3);

    const fileTreeItems = analyzeOutline(textBuf, SAKURA_OUTLINE_TYPES.FILETREE);
    expect(fileTreeItems).toEqual([]);
  });

  it('keeps standard TEXT rule separate from Markdown # headings and supports WZTXT / HTML / Python', () => {
    const textBuf = new TextBuffer('# Not a text heading\n■ トピック1\n【概要】\n');
    const textItems = analyzeOutline(textBuf, SAKURA_OUTLINE_TYPES.TEXT);
    expect(textItems.map((i) => i.text)).toEqual(['■ トピック1', '【概要】']);

    const wzBuf = new TextBuffer('. Chapter 1\n.. Section 1.1\n... Sub 1.1.1\n');
    const wzItems = analyzeOutline(wzBuf, SAKURA_OUTLINE_TYPES.WZTXT);
    expect(wzItems.map(({ level, text }) => ({ level, text }))).toEqual([
      { level: 1, text: 'Chapter 1' },
      { level: 2, text: 'Section 1.1' },
      { level: 3, text: 'Sub 1.1.1' },
    ]);

    const htmlBuf = new TextBuffer('<title>Doc</title>\n<h1>Top</h1>\n<h2>Sub</h2>\n');
    const htmlItems = analyzeOutline(htmlBuf, SAKURA_OUTLINE_TYPES.HTML);
    expect(htmlItems.map(({ level, text }) => ({ level, text }))).toEqual([
      { level: 1, text: '<title> Doc' },
      { level: 1, text: '<h1> Top' },
      { level: 2, text: '<h2> Sub' },
    ]);
  });

  it('expands $& and $1 in a single pass and rejects unsafe ReDoS regex rules via SearchEngine (S34)', () => {
    const rule = [
      ';Mode=Regex',
      '^#\\s+(.*)$ /// $& [$1],Lv=1',
      '^((a+)+)$ /// unsafe,Lv=2',
    ].join('\r\n');
    const parsed = parseOutlineRuleFile(rule);
    expect(parsed.rules).toHaveLength(1);

    const buf = new TextBuffer('# literal $1 heading\n');
    const items = analyzeOutlineWithRuleFile(buf, rule);
    expect(items).toHaveLength(1);
    expect(items[0].text).toBe('# literal $1 heading [literal $1 heading]');
  });

  it('waits across comma-continued initializers and trailing qualifiers in C++ and ignores // comment lines with /// (C54)', () => {
    const cpp = [
      'Foo::Foo(int a, int b)',
      '  : a_(a),',
      '    b_(b)',
      '{',
      '}',
      'int Foo::bar()',
      '  const noexcept',
      '  override',
      '{',
      '  return 1;',
      '}',
      'auto baz(int x)',
      '  -> int',
      '{',
      '  return x;',
      '}',
      'int proto(int x)',
      '  noexcept;',
    ].join('\n');
    const items = analyzeOutline(new TextBuffer(cpp), SAKURA_OUTLINE_TYPES.CPP);
    expect(items.map(({ line, text }) => ({ line, text }))).toEqual([
      { line: 1, text: 'Foo::Foo()' },
      { line: 6, text: 'Foo::bar()' },
      { line: 12, text: 'baz()' },
    ]);

    const ruleWithComment = [
      ';Mode=Regex',
      '// separator is /// group,Lv=1',
      '^#\\s+(.*)$ /// $1,Lv=1',
    ].join('\r\n');
    const parsed = parseOutlineRuleFile(ruleWithComment);
    expect(parsed.rules).toHaveLength(1);
    expect(parsed.rules[0].pattern).toBe('^#\\s+(.*)$');
  });
});
