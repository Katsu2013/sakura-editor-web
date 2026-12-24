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
    expect(SAKURA_STANDARD_OUTLINE_OPTIONS.find((o) => o.id === 1)?.label).toBe('C++');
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
});
