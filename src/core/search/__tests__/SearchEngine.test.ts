import { describe, it, expect } from 'vitest';
import { TextBuffer } from '../../buffer/TextBuffer';
import { SearchEngine } from '../SearchEngine';

describe('SearchEngine', () => {
  const text = 'サクラエディタはWindows向けのテキストエディタです。\r\nSakura Editor is fast.\r\nサクラ🌸エディタ';
  const buffer = new TextBuffer(text, 'CRLF');

  it('performs forward search (findNext)', () => {
    const match = SearchEngine.findNext(
      buffer,
      { query: 'エディタ', isRegex: false, matchCase: false, matchWholeWord: false },
      { line: 0, column: 0 }
    );
    expect(match).not.toBeNull();
    expect(match?.line).toBe(0);
    expect(match?.startCol).toBe(3);
    expect(match?.matchedText).toBe('エディタ');
  });

  it('performs backward search (findPrevious)', () => {
    const match = SearchEngine.findPrevious(
      buffer,
      { query: 'エディタ', isRegex: false, matchCase: false, matchWholeWord: false },
      { line: 2, column: 10 }
    );
    expect(match).not.toBeNull();
    expect(match?.line).toBe(2);
    expect(match?.matchedText).toBe('エディタ');
  });

  it('respects case sensitivity (matchCase)', () => {
    const matchInsensitive = SearchEngine.findNext(
      buffer,
      { query: 'sakura', isRegex: false, matchCase: false, matchWholeWord: false },
      { line: 0, column: 0 }
    );
    expect(matchInsensitive).not.toBeNull();
    expect(matchInsensitive?.matchedText).toBe('Sakura');

    const matchSensitive = SearchEngine.findNext(
      buffer,
      { query: 'sakura', isRegex: false, matchCase: true, matchWholeWord: false },
      { line: 0, column: 0 },
      false
    );
    expect(matchSensitive).toBeNull();
  });

  it('supports regex search with Japanese patterns', () => {
    const match = SearchEngine.findNext(
      buffer,
      { query: 'Win[a-z]+', isRegex: true, matchCase: false, matchWholeWord: false },
      { line: 0, column: 0 }
    );
    expect(match).not.toBeNull();
    expect(match?.matchedText).toBe('Windows');
  });

  it('finds surrogate pair emoji', () => {
    const match = SearchEngine.findNext(
      buffer,
      { query: '🌸', isRegex: false, matchCase: false, matchWholeWord: false },
      { line: 0, column: 0 }
    );
    expect(match).not.toBeNull();
    expect(match?.line).toBe(2);
    expect(match?.matchedText).toBe('🌸');
  });

  it('performs multi-line forward search and calculates endLine and endCol correctly', () => {
    const multiBuf = new TextBuffer('line1\r\nline2\r\nline3', 'CRLF');
    const match = SearchEngine.findNext(
      multiBuf,
      { query: 'line1\\r\\nline2', isRegex: true, matchCase: false, matchWholeWord: false },
      { line: 0, column: 0 }
    );
    expect(match).not.toBeNull();
    expect(match?.line).toBe(0);
    expect(match?.startCol).toBe(0);
    expect(match?.endLine).toBe(1);
    expect(match?.endCol).toBe(5);
  });

  it('performs multi-line backward search (findPreviousMultiLine)', () => {
    const multiBuf = new TextBuffer('abc\r\ndef\r\nabc\r\ndef', 'CRLF');
    const match = SearchEngine.findPrevious(
      multiBuf,
      { query: 'abc\\r\\ndef', isRegex: true, matchCase: false, matchWholeWord: false },
      { line: 1, column: 0 }
    );
    expect(match).not.toBeNull();
    expect(match?.line).toBe(0);
    expect(match?.startCol).toBe(0);
    expect(match?.endLine).toBe(1);
    expect(match?.endCol).toBe(3);
  });

  it('replaces single-line pattern with newlines safely in replaceAll', () => {
    const multiBuf = new TextBuffer('apple,banana,cherry', 'CRLF');
    const count = SearchEngine.replaceAll(
      multiBuf,
      { query: ',', isRegex: false, matchCase: false, matchWholeWord: false },
      '\r\n'
    );
    expect(count).toBe(2);
    expect(multiBuf.getLineCount()).toBe(3);
    expect(multiBuf.getLine(0)).toBe('apple');
    expect(multiBuf.getLine(1)).toBe('banana');
    expect(multiBuf.getLine(2)).toBe('cherry');
  });

  it('expands \\n and \\t in regex replaceAll', () => {
    const multiBuf = new TextBuffer('a:b', 'CRLF');
    const count = SearchEngine.replaceAll(
      multiBuf,
      { query: ':', isRegex: true, matchCase: false, matchWholeWord: false },
      '\\t'
    );
    expect(count).toBe(1);
    expect(multiBuf.getLine(0)).toBe('a\tb');
  });

  it('tags wrapped: true when searching wraps around buffer, and respects wrapAround: false', () => {
    const wrapBuf = new TextBuffer('apple\r\nbanana\r\norange', 'CRLF');
    // 末尾から前方検索すると先頭の apple に循環
    const wrappedMatch = SearchEngine.findNext(
      wrapBuf,
      { query: 'apple', isRegex: false, matchCase: false, matchWholeWord: false, wrapAround: true },
      { line: 2, column: 0 }
    );
    expect(wrappedMatch).not.toBeNull();
    expect(wrappedMatch?.line).toBe(0);
    expect(wrappedMatch?.wrapped).toBe(true);

    // wrapAround: false の場合は null を返す
    const noWrapMatch = SearchEngine.findNext(
      wrapBuf,
      { query: 'apple', isRegex: false, matchCase: false, matchWholeWord: false, wrapAround: false },
      { line: 2, column: 0 }
    );
    expect(noWrapMatch).toBeNull();
  });

  it('does not falsely match ^ anchor mid-line during findPrevious wrap-around', () => {
    const buf = new TextBuffer('prefix foo suffix\r\nbar', 'CRLF');
    // Cursor at line 0 col 5; searching backwards for ^foo with wrapAround must NOT match 'foo' at col 7
    const match = SearchEngine.findPrevious(
      buf,
      { query: '^foo', isRegex: true, matchCase: false, matchWholeWord: false, wrapAround: true },
      { line: 0, column: 5 }
    );
    expect(match).toBeNull();

    // When 'foo' really starts at col 0, findPrevious from col 0 wraps around and finds nothing before col 0 except wrap
    const buf2 = new TextBuffer('foo bar\r\nfoo baz', 'CRLF');
    const prevHit = SearchEngine.findPrevious(
      buf2,
      { query: '^foo', isRegex: true, matchCase: false, matchWholeWord: false, wrapAround: true },
      { line: 1, column: 0 }
    );
    expect(prevHit).not.toBeNull();
    expect(prevHit?.line).toBe(0);
    expect(prevHit?.startCol).toBe(0);
  });
});
