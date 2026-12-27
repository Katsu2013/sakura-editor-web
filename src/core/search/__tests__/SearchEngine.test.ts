import { describe, it, expect, vi } from 'vitest';
import { TextBuffer } from '../../buffer/TextBuffer';
import { UndoManager } from '../../buffer/UndoManager';
import { SearchEngine } from '../SearchEngine';
import { replaceInSelection } from '../SelectionReplace';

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
    // From { line: 1, column: 3 } (end of first match), finds first match without wrapping
    const match = SearchEngine.findPrevious(
      multiBuf,
      { query: 'abc\\r\\ndef', isRegex: true, matchCase: false, matchWholeWord: false },
      { line: 1, column: 3 }
    );
    expect(match).not.toBeNull();
    expect(match?.line).toBe(0);
    expect(match?.startCol).toBe(0);
    expect(match?.endLine).toBe(1);
    expect(match?.endCol).toBe(3);
    expect(match?.wrapped).toBe(false);

    // From { line: 1, column: 0 } (inside first match), first match does not end <= fromOffset so wraps to line 2
    const wrapped = SearchEngine.findPrevious(
      multiBuf,
      { query: 'abc\\r\\ndef', isRegex: true, matchCase: false, matchWholeWord: false },
      { line: 1, column: 0 }
    );
    expect(wrapped).not.toBeNull();
    expect(wrapped?.line).toBe(2);
    expect(wrapped?.wrapped).toBe(true);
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

  it('does not slice lines on forward regex search so ^, $, and (?<=...) remain accurate (C20)', () => {
    const buf = new TextBuffer('AB\nB', 'LF');
    // 行途中 (col 1) から ^B を前方検索しても 0行目 col 1 には誤一致せず、1行目 col 0 に一致する
    const hitCaret = SearchEngine.findNext(
      buf,
      { query: '^B', isRegex: true, matchCase: true, matchWholeWord: false, wrapAround: false },
      { line: 0, column: 1 }
    );
    expect(hitCaret).toEqual({
      line: 1,
      startCol: 0,
      endCol: 1,
      matchedText: 'B',
    });

    // 後読み (?<=A)B が col 1 からの前方検索で欠落しない
    const hitLookbehind = SearchEngine.findNext(
      buf,
      { query: '(?<=A)B', isRegex: true, matchCase: true, matchWholeWord: false, wrapAround: false },
      { line: 0, column: 1 }
    );
    expect(hitLookbehind).toEqual({
      line: 0,
      startCol: 1,
      endCol: 2,
      matchedText: 'B',
    });

    // 循環検索時の行途中 $ 誤一致を防止
    const hitDollar = SearchEngine.findNext(
      new TextBuffer('AB', 'LF'),
      { query: 'A$', isRegex: true, matchCase: true, matchWholeWord: false, wrapAround: true },
      { line: 0, column: 1 }
    );
    expect(hitDollar).toBeNull();

    // 複数行前方検索でも fullText を切り出さず後読みが機能する
    const multiBuf = new TextBuffer('AB\nC\nB\nC', 'LF');
    const hitMulti = SearchEngine.findNext(
      multiBuf,
      { query: '(?<=A)B\\nC', isRegex: true, matchCase: true, matchWholeWord: false, wrapAround: false },
      { line: 0, column: 1 }
    );
    expect(hitMulti).toMatchObject({
      line: 0,
      startCol: 1,
      endLine: 1,
      endCol: 1,
      matchedText: 'B\nC',
    });

    // 複数行前方検索で ^ アンカーが行途中に誤一致しない
    const hitMultiCaret = SearchEngine.findNext(
      multiBuf,
      { query: '^B\\nC', isRegex: true, matchCase: true, matchWholeWord: false, wrapAround: false },
      { line: 0, column: 1 }
    );
    expect(hitMultiCaret).toEqual({
      line: 2,
      startCol: 0,
      endLine: 3,
      endCol: 1,
      matchedText: 'B\nC',
      wrapped: false,
    });

    // 複数行循環検索でも行途中 $ の誤一致を防止
    const hitMultiDollar = SearchEngine.findNext(
      new TextBuffer('AB\nCD', 'LF'),
      { query: 'AB\\nC$', isRegex: true, matchCase: true, matchWholeWord: false, wrapAround: true },
      { line: 1, column: 1 }
    );
    expect(hitMultiDollar).toBeNull();
  });

  it('finds overlapping forward matches from cursor without wrap-around in both single-line and multi-line search (C20)', () => {
    // 単一行: 本文 "aaa"、検索 "aa"、カーソル列 1、循環なしで列 1..3 に一致
    const singleBuf = new TextBuffer('aaa', 'LF');
    const hitOverlapPlain = SearchEngine.findNext(
      singleBuf,
      { query: 'aa', isRegex: false, matchCase: true, matchWholeWord: false, wrapAround: false },
      { line: 0, column: 1 }
    );
    expect(hitOverlapPlain).toEqual({
      line: 0,
      startCol: 1,
      endCol: 3,
      matchedText: 'aa',
    });

    // 正規表現 + 後読み + 重なる候補
    const hitOverlapLookbehind = SearchEngine.findNext(
      singleBuf,
      { query: '(?<=a)aa', isRegex: true, matchCase: true, matchWholeWord: false, wrapAround: false },
      { line: 0, column: 1 }
    );
    expect(hitOverlapLookbehind).toEqual({
      line: 0,
      startCol: 1,
      endCol: 3,
      matchedText: 'aa',
    });

    // 起点以降に一致がない場合: 循環なしは null、循環ありのみ起点前へ戻る
    const missNoWrap = SearchEngine.findNext(
      singleBuf,
      { query: 'aa', isRegex: false, matchCase: true, matchWholeWord: false, wrapAround: false },
      { line: 0, column: 2 }
    );
    expect(missNoWrap).toBeNull();

    const hitWrap = SearchEngine.findNext(
      singleBuf,
      { query: 'aa', isRegex: false, matchCase: true, matchWholeWord: false, wrapAround: true },
      { line: 0, column: 2 }
    );
    expect(hitWrap).toEqual({
      line: 0,
      startCol: 0,
      endCol: 2,
      matchedText: 'aa',
      wrapped: true,
    });

    // 複数行: 重なる候補 "a\na" を 1 行目先頭から循環なしで検索すると 1..2 行目に一致
    const multiOverlapBuf = new TextBuffer('a\na\na', 'LF');
    const hitMultiOverlap = SearchEngine.findNext(
      multiOverlapBuf,
      { query: 'a\\na', isRegex: true, matchCase: true, matchWholeWord: false, wrapAround: false },
      { line: 1, column: 0 }
    );
    expect(hitMultiOverlap).toEqual({
      line: 1,
      startCol: 0,
      endLine: 2,
      endCol: 1,
      matchedText: 'a\na',
      wrapped: false,
    });

    const missMultiNoWrap = SearchEngine.findNext(
      multiOverlapBuf,
      { query: 'a\\na', isRegex: true, matchCase: true, matchWholeWord: false, wrapAround: false },
      { line: 2, column: 0 }
    );
    expect(missMultiNoWrap).toBeNull();

    const hitMultiWrap = SearchEngine.findNext(
      multiOverlapBuf,
      { query: 'a\\na', isRegex: true, matchCase: true, matchWholeWord: false, wrapAround: true },
      { line: 2, column: 0 }
    );
    expect(hitMultiWrap).toEqual({
      line: 0,
      startCol: 0,
      endLine: 1,
      endCol: 1,
      matchedText: 'a\na',
      wrapped: true,
    });
  });

  it('finds cursor-straddling wrap-around matches, backward overlapping wrap matches, multiline backward ^ anchor, and streaming counts (C20 / P06)', () => {
    // 1. 循環前方検索でカーソル位置をまたぐ一致を見落とさない (単一行・複数行)
    const straddleSingle = SearchEngine.findNext(
      new TextBuffer('aba', 'LF'),
      { query: 'ab', isRegex: false, matchCase: true, matchWholeWord: false, wrapAround: true },
      { line: 0, column: 1 }
    );
    expect(straddleSingle).toEqual({
      line: 0,
      startCol: 0,
      endCol: 2,
      matchedText: 'ab',
      wrapped: true,
    });

    const straddleMulti = SearchEngine.findNext(
      new TextBuffer('a\nb', 'LF'),
      { query: 'a\\nb', isRegex: true, matchCase: true, matchWholeWord: false, wrapAround: true },
      { line: 0, column: 1 }
    );
    expect(straddleMulti).toEqual({
      line: 0,
      startCol: 0,
      endLine: 1,
      endCol: 1,
      matchedText: 'a\nb',
      wrapped: true,
    });

    // 2. 後方循環検索で重なる候補 (aaa, aa, col 1) を見落とさない
    const prevOverlapWrap = SearchEngine.findPrevious(
      new TextBuffer('aaa', 'LF'),
      { query: 'aa', isRegex: false, matchCase: true, matchWholeWord: false, wrapAround: true },
      { line: 0, column: 1 }
    );
    expect(prevOverlapWrap).toEqual({
      line: 0,
      startCol: 1,
      endCol: 3,
      matchedText: 'aa',
      wrapped: true,
    });

    // 3. 複数行後方検索で m フラグ (^ アンカー) が効き、フリーカーソル列超過もクランプされる
    const multiPrevCaret = SearchEngine.findPrevious(
      new TextBuffer('xx\nB\nC\nyy', 'LF'),
      { query: '^B\\nC', isRegex: true, matchCase: true, matchWholeWord: false, wrapAround: false },
      { line: 3, column: 99 }
    );
    expect(multiPrevCaret).toEqual({
      line: 1,
      startCol: 0,
      endLine: 2,
      endCol: 1,
      matchedText: 'B\nC',
      wrapped: false,
    });

    // 4. P06: countMatches / countMatchesInBuffer がバッファ更新に追従しゼロ長一致でも安全
    const countBuf = new TextBuffer('cat\ncat dog', 'LF');
    const opts = { query: 'cat', isRegex: false, matchCase: true, matchWholeWord: true };
    expect(SearchEngine.countMatchesInBuffer(countBuf, opts)).toBe(2);
    countBuf.insert({ line: 1, column: 7 }, ' cat');
    expect(SearchEngine.countMatchesInBuffer(countBuf, opts)).toBe(3);
    expect(SearchEngine.countMatches('ab\ncd', { query: '^', isRegex: true, matchCase: true, matchWholeWord: false })).toBe(2);
  });

  it('guards unselected selection-replace and preserves outside text, mixed EOLs, and single-step Undo on box/stream replace (S12)', () => {
    // 1. 未選択時は無変更かつ Undo も積まれない
    const bufUnselected = new TextBuffer('foo\r\nfoo', 'CRLF');
    const onBeforeUnselected = vi.fn();
    const resUnselected = replaceInSelection(
      bufUnselected,
      null,
      { query: 'foo', isRegex: false, matchCase: true, matchWholeWord: false },
      'bar',
      'selected',
      4,
      onBeforeUnselected
    );
    expect(resUnselected.status).toBe('no-selection');
    expect(bufUnselected.getText()).toBe('foo\r\nfoo');
    expect(onBeforeUnselected).not.toHaveBeenCalled();

    // 2. 矩形選択では選択列内のみ置換し、矩形外の文字と混在改行コードを保持し、Undo 1 回で完全復元できる
    const bufBox = new TextBuffer('AxB\r\nCxD\nExF', 'CRLF');
    const undoBox = new UndoManager(100, bufBox.getText());
    const onBeforeBox = vi.fn(() => {
      undoBox.pushState({
        text: bufBox.getText(),
        cursor: { line: 0, column: 0 },
        selection: null,
      });
    });
    const resBox = replaceInSelection(
      bufBox,
      {
        start: { line: 0, column: 0 },
        end: { line: 1, column: 2 },
        isBoxSelect: true,
        boxStartCol: 0,
        boxEndCol: 2,
      },
      { query: 'x', isRegex: false, matchCase: true, matchWholeWord: false },
      'Y',
      'selected',
      4,
      onBeforeBox
    );
    expect(resBox.status).toBe('replaced');
    expect(resBox.count).toBe(2);
    expect(onBeforeBox).toHaveBeenCalledTimes(1);
    expect(bufBox.getLine(0)).toBe('AYB');
    expect(bufBox.getLine(1)).toBe('CYD');
    expect(bufBox.getLine(2)).toBe('ExF');
    expect(bufBox.getLineEnding(0)).toBe('CRLF');
    expect(bufBox.getLineEnding(1)).toBe('LF');

    // Undo 1 操作で元の状態に戻る
    const undone = undoBox.undo({
      text: bufBox.getText(),
      cursor: { line: 1, column: 2 },
      selection: null,
    });
    expect(undone).not.toBeNull();
    bufBox.setText(undone!.text);
    expect(bufBox.getText()).toBe('AxB\r\nCxD\nExF');
    expect(bufBox.getLineEnding(0)).toBe('CRLF');
    expect(bufBox.getLineEnding(1)).toBe('LF');

    // 3. 逆方向ストリーム選択でも混在改行コードと選択外文字を保持
    const bufStream = new TextBuffer('foo 1\r\nfoo 2\nfoo 3', 'CRLF');
    const resStream = replaceInSelection(
      bufStream,
      {
        start: { line: 1, column: 3 },
        end: { line: 0, column: 0 },
        isBoxSelect: false,
      },
      { query: 'foo', isRegex: false, matchCase: true, matchWholeWord: false },
      'BAR',
      'selected',
      4
    );
    expect(resStream.status).toBe('replaced');
    expect(resStream.count).toBe(2);
    expect(bufStream.getLine(0)).toBe('BAR 1');
    expect(bufStream.getLine(1)).toBe('BAR 2');
    expect(bufStream.getLine(2)).toBe('foo 3');
    expect(bufStream.getLineEnding(0)).toBe('CRLF');
    expect(bufStream.getLineEnding(1)).toBe('LF');
  });

  it('treats $100, $&, and $$ literally in non-regex replaceAll (single-line and multi-line) (§5.5.3)', () => {
    const buf = new TextBuffer('price=PRICE\r\nbonus=PRICE', 'CRLF');
    const count = SearchEngine.replaceAll(
      buf,
      { query: 'PRICE', isRegex: false, matchCase: true, matchWholeWord: false },
      '$100 / $& / $$'
    );
    expect(count).toBe(2);
    expect(buf.getLine(0)).toBe('price=$100 / $& / $$');
    expect(buf.getLine(1)).toBe('bonus=$100 / $& / $$');

    // Multi-line non-regex replacement also keeps $ tokens literal
    const multiBuf = new TextBuffer('A,B', 'LF');
    const multiCount = SearchEngine.replaceAll(
      multiBuf,
      { query: ',', isRegex: false, matchCase: true, matchWholeWord: false },
      '\n$100/$&/$$\n'
    );
    expect(multiCount).toBe(1);
    expect(multiBuf.getText()).toBe('A\n$100/$&/$$\nB');
  });

  it('supports Sakura $0 and \\1..\\9 in regex replaceAll and gm flags for multi-line ^ replacement (§5.5.3)', () => {
    // $0 -> whole match, \1..\2 -> capture groups
    const buf1 = new TextBuffer('foo=123\nbar=456', 'LF');
    const count1 = SearchEngine.replaceAll(
      buf1,
      { query: '([a-z]+)=(\\d+)', isRegex: true, matchCase: true, matchWholeWord: false },
      '[$0] => \\2:\\1'
    );
    expect(count1).toBe(2);
    expect(buf1.getLine(0)).toBe('[foo=123] => 123:foo');
    expect(buf1.getLine(1)).toBe('[bar=456] => 456:bar');

    // Escaped $$0 / \$0 / \\1 remain literal
    const bufEsc = new TextBuffer('abc', 'LF');
    SearchEngine.replaceAll(
      bufEsc,
      { query: '(abc)', isRegex: true, matchCase: true, matchWholeWord: false },
      '$$0|\\$0|\\\\1'
    );
    expect(bufEsc.getLine(0)).toBe('$0|$0|\\1');

    // Multi-line replaceAll uses 'gm' so ^ matches every line start
    const bufMulti = new TextBuffer('line1\nline2\nline3', 'LF');
    const countMulti = SearchEngine.replaceAll(
      bufMulti,
      { query: '^', isRegex: true, matchCase: true, matchWholeWord: false },
      '---\n'
    );
    expect(countMulti).toBe(3);
    expect(bufMulti.getText()).toBe('---\nline1\n---\nline2\n---\nline3');
  });

  it('supports Unicode-aware matchWholeWord for Japanese words while preserving ASCII \\b (§5.5.3)', () => {
    const jpBuf = new TextBuffer('サクラエディタと サクラ と「サクラ」\ncatalog cat cat_1', 'LF');

    // Standalone Japanese word matches 'サクラ' surrounded by spaces or punctuation, NOT 'サクラエディタ'
    const jpCount = SearchEngine.countMatchesInBuffer(jpBuf, {
      query: 'サクラ',
      isRegex: false,
      matchCase: false,
      matchWholeWord: true,
    });
    expect(jpCount).toBe(2);

    const firstJp = SearchEngine.findNext(
      jpBuf,
      { query: 'サクラ', isRegex: false, matchCase: false, matchWholeWord: true },
      { line: 0, column: 0 }
    );
    expect(firstJp).toMatchObject({ line: 0, startCol: 9, endCol: 12, matchedText: 'サクラ' });

    // ASCII \b remains intact: only standalone 'cat' matches (not 'catalog' or 'cat_1')
    const asciiCount = SearchEngine.countMatchesInBuffer(jpBuf, {
      query: 'cat',
      isRegex: false,
      matchCase: false,
      matchWholeWord: true,
    });
    expect(asciiCount).toBe(1);
  });

  it('uses document default EOL for regex \\n in replaceAll (S24)', () => {
    const crlfBuf = new TextBuffer('a,b,c', 'CRLF');
    const count = SearchEngine.replaceAll(
      crlfBuf,
      { query: ',', isRegex: true, matchCase: false, matchWholeWord: false },
      '\\n'
    );
    expect(count).toBe(2);
    expect(crlfBuf.getText()).toBe('a\r\nb\r\nc');
    expect(crlfBuf.getLineEnding(0)).toBe('CRLF');
    expect(crlfBuf.getLineEnding(1)).toBe('CRLF');
  });

  it('handles \\\\n and trailing $ in SelectionReplace regex head/tail modes (S24)', async () => {
    const { replaceInSelection } = await import('../SelectionReplace');
    const buf = new TextBuffer('foo bar', 'LF');
    const sel = { start: { line: 0, column: 0 }, end: { line: 0, column: 7 }, isBoxSelect: false };

    const headRes = replaceInSelection(
      buf,
      sel,
      { query: 'foo', isRegex: true, matchCase: true, matchWholeWord: false },
      '\\$',
      'head'
    );
    expect(headRes.status).toBe('replaced');
    expect(buf.getLine(0)).toBe('$foo bar');

    const escBuf = new TextBuffer('foo', 'LF');
    const escRes = replaceInSelection(
      escBuf,
      { start: { line: 0, column: 0 }, end: { line: 0, column: 3 }, isBoxSelect: false },
      { query: 'foo', isRegex: true, matchCase: true, matchWholeWord: false },
      '\\\\n',
      'selected'
    );
    expect(escRes.status).toBe('replaced');
    expect(escBuf.getLine(0)).toBe('\\n');
  });

  it('supports findAllInLineWithRegex with zero-length guards and single-pass replaceAll counting (P33)', () => {
    const matches = SearchEngine.findAllInLineWithRegex('foo bar foo', /foo/g);
    expect(matches).toEqual([
      { startCol: 0, endCol: 3, matchText: 'foo' },
      { startCol: 8, endCol: 11, matchText: 'foo' },
    ]);

    // Non-global regex and zero-length match pattern must not loop infinitely
    const zeroLen = SearchEngine.findAllInLineWithRegex('a  b', /(?:\b|\s*)/);
    expect(zeroLen.every((m) => m.endCol > m.startCol)).toBe(true);

    const buf = new TextBuffer('id=1, id=2\r\nid=3', 'CRLF');
    const count = SearchEngine.replaceAll(
      buf,
      { query: 'id=(\\d+)', isRegex: true, matchCase: true, matchWholeWord: false },
      '[$1]'
    );
    expect(count).toBe(3);
    expect(buf.getText()).toBe('[1], [2]\r\n[3]');
  });
});
