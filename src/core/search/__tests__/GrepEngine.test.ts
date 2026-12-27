import { describe, it, expect } from 'vitest';
import { SearchEngine } from '../SearchEngine';
import {
  compileGrepFileFilter,
  matchesWildcardPattern,
  replaceTextForGrep,
  searchLinesForGrep,
} from '../GrepEngine';

describe('GrepEngine & ReDoS guard', () => {
  it('does not miss consecutive matching lines (no g-flag lastIndex carry-over)', () => {
    const lines = ['foo 1', 'foo 2', 'foo 3', 'bar 4', 'foo 5'];
    const { matches } = searchLinesForGrep(lines, {
      query: 'foo',
      isRegex: false,
      matchCase: false,
      matchWholeWord: false,
    });

    expect(matches.map((m) => m.line)).toEqual([1, 2, 3, 5]);
    expect(matches[0].column).toBe(1);
  });

  it('honors matchWholeWord, matchCase, and reports accurate 1-based column', () => {
    const lines = ['const fooBar = 1;', 'const foo = 2;', 'const FOO = 3;'];
    const { matches } = searchLinesForGrep(lines, {
      query: 'foo',
      isRegex: false,
      matchCase: true,
      matchWholeWord: true,
    });

    expect(matches).toHaveLength(1);
    expect(matches[0]).toEqual({
      line: 2,
      column: 7,
      lineText: 'const foo = 2;',
    });
  });

  it('filters filenames accurately with wildcard patterns', () => {
    expect(matchesWildcardPattern('App.tsx', '*.ts;*.tsx')).toBe(true);
    expect(matchesWildcardPattern('index.ts', '*.ts;*.tsx')).toBe(true);
    expect(matchesWildcardPattern('style.css', '*.ts;*.tsx')).toBe(false);
    expect(matchesWildcardPattern('src/utils/test1.txt', 'test?.txt')).toBe(true);
    expect(matchesWildcardPattern('src/utils/test12.txt', 'test?.txt')).toBe(false);
    expect(matchesWildcardPattern('anything.md', '*.*')).toBe(true);
  });

  it('replaces text with whole-word and regex options accurately', () => {
    const res1 = replaceTextForGrep(
      'cat scatter cat',
      { query: 'cat', isRegex: false, matchCase: false, matchWholeWord: true },
      'dog'
    );
    expect(res1.newText).toBe('dog scatter dog');
    expect(res1.replacedCount).toBe(2);

    const res2 = replaceTextForGrep(
      'id=10, id=25',
      { query: 'id=(\\d+)', isRegex: true, matchCase: false, matchWholeWord: false },
      'num:$1'
    );
    expect(res2.newText).toBe('num:10, num:25');
    expect(res2.replacedCount).toBe(2);
  });

  it('preserves ^/$ anchors and lookbehind/lookahead assertions during regex replacement', () => {
    const resAnchor = replaceTextForGrep(
      'foo bar\nfoo baz\nbar foo',
      { query: '^(foo)\\s+(\\w+)$', isRegex: true, matchCase: false, matchWholeWord: false },
      '[$2:$1]'
    );
    expect(resAnchor.newText).toBe('[bar:foo]\n[baz:foo]\nbar foo');
    expect(resAnchor.replacedCount).toBe(2);

    const resLook = replaceTextForGrep(
      'price=100, count=200',
      { query: '(?<=price=)(\\d+)', isRegex: true, matchCase: true, matchWholeWord: false },
      '$$$1'
    );
    expect(resLook.newText).toBe('price=$100, count=200');
    expect(resLook.replacedCount).toBe(1);
  });

  it('blocks ReDoS-prone regex patterns (nested, adjacent overlapping, backrefs) while allowing safe patterns', () => {
    expect(SearchEngine.validateRegexSafety('(a+)+$').safe).toBe(false);
    expect(SearchEngine.validateRegexSafety('(a*)*b').safe).toBe(false);
    expect(SearchEngine.validateRegexSafety('([a-z]+)+').safe).toBe(false);
    expect(SearchEngine.validateRegexSafety('(a|aa)+').safe).toBe(false);
    expect(SearchEngine.validateRegexSafety('a*a*a*b').safe).toBe(false);
    expect(SearchEngine.validateRegexSafety('.*.*a').safe).toBe(false);
    expect(SearchEngine.validateRegexSafety('\\w+\\w+').safe).toBe(false);
    expect(SearchEngine.validateRegexSafety('[a-z]+[a-z]+').safe).toBe(false);
    expect(SearchEngine.validateRegexSafety('(.+)\\1+').safe).toBe(false);
    expect(SearchEngine.validateRegexSafety('a{5000}').safe).toBe(false);
    expect(SearchEngine.validateRegexSafety('a'.repeat(600)).safe).toBe(false);

    expect(SearchEngine.validateRegexSafety('^(foo|bar)\\d+\\.[a-z]+$').safe).toBe(true);
    expect(SearchEngine.validateRegexSafety('\\bTODO:\\s+.*').safe).toBe(true);
    expect(SearchEngine.validateRegexSafety('^\\s*\\w+\\s*$').safe).toBe(true);
    expect(SearchEngine.validateRegexSafety('\\d+[a-z]+').safe).toBe(true);

    const blocked = SearchEngine.buildRegexWithError({
      query: '(a+)+$',
      isRegex: true,
      matchCase: false,
      matchWholeWord: false,
    });
    expect(blocked.regex).toBeNull();
    expect(blocked.error).toBeTruthy();
  });

  it('supports Sakura ! file exclusions, # folder exclusions, whitespace/quoted separators, and pre-compiled matcher (C09 / P10)', () => {
    // C09: 除外指定が優先される
    expect(matchesWildcardPattern('same.gen.cpp', '*.cpp,!*.gen.cpp')).toBe(false);
    expect(matchesWildcardPattern('main.cpp', '*.cpp,!*.gen.cpp')).toBe(true);
    // 空白区切り
    expect(matchesWildcardPattern('main.cpp', '*.cpp *.h')).toBe(true);
    expect(matchesWildcardPattern('main.h', '*.cpp *.h')).toBe(true);
    expect(matchesWildcardPattern('main.txt', '*.cpp *.h')).toBe(false);
    // クォート付き空白ファイル名
    expect(matchesWildcardPattern('my doc.txt', '"my doc.txt" *.md')).toBe(true);
    // # フォルダー除外とコンパイル済みマッチャー再利用 (P10)
    const filter = compileGrepFileFilter('*.ts;*.tsx;README.* !*.d.ts #node_modules #dist');
    expect(filter.isFolderExcluded('node_modules')).toBe(true);
    expect(filter.isFolderExcluded('src/dist')).toBe(true);
    expect(filter.isFolderExcluded('src/core')).toBe(false);
    expect(filter.matchesFile('src/App.tsx')).toBe(true);
    expect(filter.matchesFile('src/types.d.ts')).toBe(false);
    expect(filter.matchesFile('node_modules/pkg/index.ts')).toBe(false);
    expect(filter.matchesFile('README.md')).toBe(true);
  });

  it('allows clearly disjoint character classes in validateRegexSafety (S34) and preserves \\\\n in replaceTextForGrep (S24)', () => {
    expect(SearchEngine.validateRegexSafety('[0-9]+[a-z]+').safe).toBe(true);
    expect(SearchEngine.validateRegexSafety('[A-Z]+[0-9]+').safe).toBe(true);
    expect(SearchEngine.validateRegexSafety('[^\\s]+\\s+').safe).toBe(true);
    expect(SearchEngine.validateRegexSafety('[^\\s]+[\\s]+').safe).toBe(true);
    expect(SearchEngine.validateRegexSafety('[a-z]+[a-z]+').safe).toBe(false);

    const rep = replaceTextForGrep(
      'foo',
      { query: 'foo', isRegex: true, matchCase: true, matchWholeWord: false },
      '\\\\n'
    );
    expect(rep.newText).toBe('\\n');

    const headDollar = replaceTextForGrep(
      'abc',
      { query: 'abc', isRegex: true, matchCase: true, matchWholeWord: false },
      '\\$',
      2000,
      'head'
    );
    expect(headDollar.newText).toBe('$abc');
  });
});
