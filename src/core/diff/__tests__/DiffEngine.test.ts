import { describe, it, expect } from 'vitest';
import { DiffEngine } from '../DiffEngine';

describe('DiffEngine', () => {
  it('returns all unchanged for identical text', () => {
    const res = DiffEngine.computeDiff('a\nb\nc', 'a\nb\nc');
    expect(res).toEqual([
      { type: 'unchanged', lineA: 1, textA: 'a', lineB: 1, textB: 'a' },
      { type: 'unchanged', lineA: 2, textA: 'b', lineB: 2, textB: 'b' },
      { type: 'unchanged', lineA: 3, textA: 'c', lineB: 3, textB: 'c' },
    ]);
  });

  it('detects insertions, deletions, and modifications accurately', () => {
    const res = DiffEngine.computeDiff('a\nb\nc\nd', 'a\nX\nc\nY\nd');
    expect(res.filter((r) => r.type !== 'unchanged')).toEqual([
      { type: 'removed', lineA: 2, textA: 'b' },
      { type: 'added', lineB: 2, textB: 'X' },
      { type: 'added', lineB: 4, textB: 'Y' },
    ]);
  });

  it('handles large multi-thousand-line files with small edits efficiently via prefix/suffix + Myers', () => {
    const linesA: string[] = [];
    for (let i = 0; i < 5000; i++) {
      linesA.push(`line-${i}`);
    }
    const linesB = [...linesA];
    linesB[2500] = 'line-2500-edited';
    linesB.splice(2505, 0, 'inserted-line');

    const res = DiffEngine.computeDiff(linesA.join('\n'), linesB.join('\n'));
    const removed = res.filter((r) => r.type === 'removed');
    const added = res.filter((r) => r.type === 'added');
    const unchanged = res.filter((r) => r.type === 'unchanged');

    expect(removed).toEqual([{ type: 'removed', lineA: 2501, textA: 'line-2500' }]);
    expect(added).toEqual([
      { type: 'added', lineB: 2501, textB: 'line-2500-edited' },
      { type: 'added', lineB: 2506, textB: 'inserted-line' },
    ]);
    expect(unchanged.length).toBe(4999);
  });
});
