export type DiffType = 'unchanged' | 'added' | 'removed' | 'modified';

export interface DiffLine {
  type: DiffType;
  lineA?: number;
  textA?: string;
  lineB?: number;
  textB?: string;
}

export class DiffEngine {
  /**
   * 2つの文字列を行単位で比較し、サクラエディタ風のDiff結果を生成
   * 前後一致行トリミング + Myers 差分アルゴリズム O((N+M)D) + push/reverse により数万行でも高速・省メモリ動作
   */
  public static computeDiff(textA: string, textB: string): DiffLine[] {
    const linesA = textA.split(/\r\n|\r|\n/);
    const linesB = textB.split(/\r\n|\r|\n/);

    const totalA = linesA.length;
    const totalB = linesB.length;

    // 1. 先頭・末尾の共通一致行を O(min(N, M)) でトリミング
    let prefix = 0;
    const minLen = Math.min(totalA, totalB);
    while (prefix < minLen && linesA[prefix] === linesB[prefix]) {
      prefix++;
    }

    let suffix = 0;
    while (
      suffix < minLen - prefix &&
      linesA[totalA - 1 - suffix] === linesB[totalB - 1 - suffix]
    ) {
      suffix++;
    }

    const prefixResult: DiffLine[] = [];
    for (let i = 0; i < prefix; i++) {
      prefixResult.push({
        type: 'unchanged',
        lineA: i + 1,
        textA: linesA[i],
        lineB: i + 1,
        textB: linesB[i],
      });
    }

    const midA = linesA.slice(prefix, totalA - suffix);
    const midB = linesB.slice(prefix, totalB - suffix);
    const midResult = DiffEngine.computeMyersMid(midA, midB, prefix);

    const suffixResult: DiffLine[] = [];
    const sufStartA = totalA - suffix;
    const sufStartB = totalB - suffix;
    for (let i = 0; i < suffix; i++) {
      suffixResult.push({
        type: 'unchanged',
        lineA: sufStartA + i + 1,
        textA: linesA[sufStartA + i],
        lineB: sufStartB + i + 1,
        textB: linesB[sufStartB + i],
      });
    }

    return [...prefixResult, ...midResult, ...suffixResult];
  }

  private static computeMyersMid(
    a: string[],
    b: string[],
    baseOffset: number
  ): DiffLine[] {
    const n = a.length;
    const m = b.length;

    if (n === 0 && m === 0) return [];
    if (n === 0) {
      return b.map((textB, idx) => ({
        type: 'added' as const,
        lineB: baseOffset + idx + 1,
        textB,
      }));
    }
    if (m === 0) {
      return a.map((textA, idx) => ({
        type: 'removed' as const,
        lineA: baseOffset + idx + 1,
        textA,
      }));
    }

    // Myers O((N+M)D) 探索。極端に差分が大きい場合は安全上限でフォールバックし OOM/フリーズを防ぐ
    const maxD = Math.min(n + m, 4000);
    const offset = maxD;
    let v = new Int32Array(2 * maxD + 1);
    const trace: Array<{ offset: number; slice: Int32Array; minK: number }> = [];

    let foundD = -1;
    for (let d = 0; d <= maxD; d++) {
      // トレースには実際に使う範囲 [-d, d] のみ保存してメモリ消費を大幅削減
      const minK = -d;
      const slice = v.slice(offset - d, offset + d + 1);
      trace.push({ offset: d, slice, minK });

      for (let k = -d; k <= d; k += 2) {
        const kIdx = offset + k;
        let x: number;
        if (k === -d || (k !== d && v[kIdx - 1] < v[kIdx + 1])) {
          x = v[kIdx + 1]; // 挿入 (下方向)
        } else {
          x = v[kIdx - 1] + 1; // 削除 (右方向)
        }
        let y = x - k;
        while (x < n && y < m && a[x] === b[y]) {
          x++;
          y++;
        }
        v[kIdx] = x;
        if (x >= n && y >= m) {
          foundD = d;
          break;
        }
      }
      if (foundD !== -1) break;
    }

    if (foundD === -1) {
      // 安全上限超過時: 単純削除→追加として安全に返却
      const fallback: DiffLine[] = [];
      for (let i = 0; i < n; i++) {
        fallback.push({ type: 'removed', lineA: baseOffset + i + 1, textA: a[i] });
      }
      for (let j = 0; j < m; j++) {
        fallback.push({ type: 'added', lineB: baseOffset + j + 1, textB: b[j] });
      }
      return fallback;
    }

    // バックトラック (push して最後 reverse することで O(N+M) を保証)
    const reversed: DiffLine[] = [];
    let x = n;
    let y = m;

    for (let d = foundD; d > 0; d--) {
      const snap = trace[d];
      const getV = (kVal: number) => snap.slice[kVal - snap.minK];
      const k = x - y;
      let prevK: number;
      if (k === -d || (k !== d && getV(k - 1) < getV(k + 1))) {
        prevK = k + 1;
      } else {
        prevK = k - 1;
      }
      const prevX = getV(prevK);
      const prevY = prevX - prevK;

      while (x > prevX && y > prevY) {
        reversed.push({
          type: 'unchanged',
          lineA: baseOffset + x,
          textA: a[x - 1],
          lineB: baseOffset + y,
          textB: b[y - 1],
        });
        x--;
        y--;
      }

      if (x === prevX) {
        reversed.push({
          type: 'added',
          lineB: baseOffset + y,
          textB: b[y - 1],
        });
        y--;
      } else {
        reversed.push({
          type: 'removed',
          lineA: baseOffset + x,
          textA: a[x - 1],
        });
        x--;
      }
    }

    while (x > 0 && y > 0) {
      reversed.push({
        type: 'unchanged',
        lineA: baseOffset + x,
        textA: a[x - 1],
        lineB: baseOffset + y,
        textB: b[y - 1],
      });
      x--;
      y--;
    }

    reversed.reverse();
    return reversed;
  }
}
