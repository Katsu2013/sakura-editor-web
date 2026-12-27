import { describe, it, expect } from 'vitest';
import { DiffEngine } from '../DiffEngine';

describe('DiffEngine (C13 + P07)', () => {
  it('returns all unchanged and empty marks for identical text', () => {
    const res = DiffEngine.diff(['a', 'b', 'c'], ['a', 'b', 'c']);
    expect(res.lines).toEqual([
      { type: 'unchanged', lineA: 1, textA: 'a', lineB: 1, textB: 'a' },
      { type: 'unchanged', lineA: 2, textA: 'b', lineB: 2, textB: 'b' },
      { type: 'unchanged', lineA: 3, textA: 'c', lineB: 3, textB: 'c' },
    ]);
    expect(res.marks.size).toBe(0);
    expect(res.hasEofDeletion).toBe(false);
    expect(res.isApproximate).toBe(false);
  });

  it('marks current-doc-only lines as added, replaced blocks as modified, and other-doc-only lines as deleted with insertion anchor / EOF (C13)', () => {
    // 1. Current has an inserted line ('NEW')
    const addedRes = DiffEngine.diff(['a', 'NEW', 'b'], ['a', 'b']);
    expect(addedRes.lines.filter((l) => l.type !== 'unchanged')).toEqual([
      { type: 'added', lineA: 2, textA: 'NEW' },
    ]);
    expect(addedRes.marks.get(1)).toBe('add');
    expect(addedRes.hasEofDeletion).toBe(false);

    // 2. Current replaced 'old' with 'new'
    const modRes = DiffEngine.diff(['a', 'new', 'c'], ['a', 'old', 'c']);
    expect(modRes.lines.filter((l) => l.type !== 'unchanged')).toEqual([
      { type: 'modified', lineA: 2, textA: 'new', lineB: 2, textB: 'old' },
    ]);
    expect(modRes.marks.get(1)).toBe('mod');

    // 3. Other has a line deleted before line 2 ('b') in current
    const delMidRes = DiffEngine.diff(['a', 'b'], ['a', 'GONE', 'b']);
    expect(delMidRes.lines.filter((l) => l.type !== 'unchanged')).toEqual([
      { type: 'deleted', lineB: 2, textB: 'GONE', anchorLineA: 2, isEof: false },
    ]);
    expect(delMidRes.marks.get(1)).toBe('del');
    expect(delMidRes.hasEofDeletion).toBe(false);

    // 4. Other has trailing line(s) deleted at EOF of current
    const delEofRes = DiffEngine.diff(['a', 'b'], ['a', 'b', 'TAIL1', 'TAIL2']);
    expect(delEofRes.lines.filter((l) => l.type !== 'unchanged')).toEqual([
      { type: 'deleted', lineB: 3, textB: 'TAIL1', anchorLineA: 3, isEof: true },
      { type: 'deleted', lineB: 4, textB: 'TAIL2', anchorLineA: 3, isEof: true },
    ]);
    expect(delEofRes.hasEofDeletion).toBe(true);
    expect(delEofRes.marks.get(2)).toBe('del');
  });

  it('handles unequal replacement blocks cleanly (pairs modified + surplus added or deleted)', () => {
    // 2 lines in current replacing 1 line in other
    const growRes = DiffEngine.diff(['a', 'X1', 'X2', 'c'], ['a', 'b', 'c']);
    expect(growRes.lines.filter((l) => l.type !== 'unchanged')).toEqual([
      { type: 'modified', lineA: 2, textA: 'X1', lineB: 2, textB: 'b' },
      { type: 'added', lineA: 3, textA: 'X2' },
    ]);
    expect(growRes.marks.get(1)).toBe('mod');
    expect(growRes.marks.get(2)).toBe('add');

    // 1 line in current replacing 2 lines in other
    const shrinkRes = DiffEngine.diff(['a', 'X1', 'c'], ['a', 'b1', 'b2', 'c']);
    expect(shrinkRes.lines.filter((l) => l.type !== 'unchanged')).toEqual([
      { type: 'modified', lineA: 2, textA: 'X1', lineB: 2, textB: 'b1' },
      { type: 'deleted', lineB: 3, textB: 'b2', anchorLineA: 3, isEof: false },
    ]);
    expect(shrinkRes.marks.get(1)).toBe('mod');
    expect(shrinkRes.marks.get(2)).toBe('del');
  });

  it('supports ignoreCase, ignoreWhitespace, ignoreLeadingWhitespace, and ignoreBlankLines options (C13)', () => {
    // ignoreCase
    expect(DiffEngine.diff(['Hello', 'WORLD'], ['hello', 'world'], { ignoreCase: true }).marks.size).toBe(0);
    expect(DiffEngine.diff(['Hello'], ['hello'], { ignoreCase: false }).marks.get(0)).toBe('mod');

    // ignoreWhitespace
    expect(
      DiffEngine.diff(['a  b\tc'], ['ab c'], { ignoreWhitespace: true }).marks.size
    ).toBe(0);

    // ignoreLeadingWhitespace (only leading whitespace ignored, interior spaces still matter)
    expect(
      DiffEngine.diff(['  \tfoo bar'], ['foo bar'], { ignoreLeadingWhitespace: true }).marks.size
    ).toBe(0);
    expect(
      DiffEngine.diff(['  foo  bar'], ['foo bar'], { ignoreLeadingWhitespace: true }).marks.get(0)
    ).toBe('mod');

    // ignoreBlankLines
    const blankRes = DiffEngine.diff(
      ['a', '', '   ', 'b'],
      ['a', 'b', ''],
      { ignoreBlankLines: true }
    );
    expect(blankRes.marks.size).toBe(0);
    expect(blankRes.hasEofDeletion).toBe(false);
    expect(blankRes.lines.every((l) => l.type === 'unchanged')).toBe(true);
  });

  it('computeDiff keeps backward-compatible string API with corrected current-vs-other direction', () => {
    const res = DiffEngine.computeDiff('a\nX\nc\nY\nd', 'a\nb\nc\nd');
    expect(res.filter((r) => r.type !== 'unchanged')).toEqual([
      { type: 'modified', lineA: 2, textA: 'X', lineB: 2, textB: 'b' },
      { type: 'added', lineA: 4, textA: 'Y' },
    ]);
  });

  it('handles large multi-thousand-line files with small edits efficiently', () => {
    const otherLines: string[] = [];
    for (let i = 0; i < 5000; i++) {
      otherLines.push(`line-${i}`);
    }
    const currentLines = [...otherLines];
    currentLines[2500] = 'line-2500-edited';
    currentLines.splice(2505, 0, 'inserted-line');

    const res = DiffEngine.diff(currentLines, otherLines);
    const modified = res.lines.filter((r) => r.type === 'modified');
    const added = res.lines.filter((r) => r.type === 'added');
    const unchanged = res.lines.filter((r) => r.type === 'unchanged');

    expect(modified).toEqual([
      {
        type: 'modified',
        lineA: 2501,
        textA: 'line-2500-edited',
        lineB: 2501,
        textB: 'line-2500',
      },
    ]);
    expect(added).toEqual([{ type: 'added', lineA: 2506, textA: 'inserted-line' }]);
    expect(unchanged.length).toBe(4999);
    expect(res.isApproximate).toBe(false);
  });

  it('matches middle common line in 2501x2501 high-diff input without OOM or dropping anchors (P07)', () => {
    const n = 2501;
    const mid = 1250;
    const cur: string[] = [];
    const other: string[] = [];
    for (let i = 0; i < n; i++) {
      if (i === mid) {
        cur.push('COMMON_MIDDLE_ANCHOR');
        other.push('COMMON_MIDDLE_ANCHOR');
      } else {
        cur.push(`cur-unique-${i}`);
        other.push(`other-unique-${i}`);
      }
    }

    const res = DiffEngine.diff(cur, other);
    const unchanged = res.lines.filter((l) => l.type === 'unchanged');
    expect(unchanged).toEqual([
      {
        type: 'unchanged',
        lineA: mid + 1,
        textA: 'COMMON_MIDDLE_ANCHOR',
        lineB: mid + 1,
        textB: 'COMMON_MIDDLE_ANCHOR',
      },
    ]);
    expect(res.isApproximate).toBe(false);
    expect(res.lines.filter((l) => l.type === 'modified')).toHaveLength(n - 1);
  });

  it('sets isApproximate=true and produces deterministic output when high-frequency repetitive input exceeds budget (P07)', () => {
    const cur: string[] = [];
    const other: string[] = [];
    for (let i = 0; i < 400; i++) {
      cur.push(i % 2 === 0 ? 'A' : 'B');
      other.push(i % 3 === 0 ? 'A' : 'B');
    }

    const res1 = DiffEngine.diff(cur, other, { maxEditDistance: 16 });
    const res2 = DiffEngine.diff(cur, other, { maxEditDistance: 16 });

    expect(res1.isApproximate).toBe(true);
    expect(res1.lines).toEqual(res2.lines);
    // Still syncs matching runs instead of dropping everything
    expect(res1.lines.some((l) => l.type === 'unchanged')).toBe(true);
  });
});
