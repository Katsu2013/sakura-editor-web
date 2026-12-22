import { describe, it, expect } from 'vitest';
import { SyntaxHighlighter } from '../SyntaxHighlighter';
import { DEFAULT_TYPE_SETTINGS } from '../../config/TypeSettingsModel';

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
});
