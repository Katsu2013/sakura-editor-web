export type DiffType = 'unchanged' | 'added' | 'deleted' | 'removed' | 'modified';

export interface DiffOptions {
  /** 大文字・小文字を区別しない */
  ignoreCase?: boolean;
  /** すべての空白（半角スペース・TAB）を無視 */
  ignoreWhitespace?: boolean;
  /** 行頭の空白（半角スペース・TAB）を無視 */
  ignoreLeadingWhitespace?: boolean;
  /** 空行（空白のみの行を含む）を無視 */
  ignoreBlankLines?: boolean;
  /** Myers 探索の編集距離上限（超過時はアンカー分割・近似マッチへフォールバック） */
  maxEditDistance?: number;
}

export interface DiffLine {
  type: DiffType;
  /** 1-based line number in current document (undefined for 'deleted' lines) */
  lineA?: number;
  textA?: string;
  /** 1-based line number in other (comparison) document */
  lineB?: number;
  textB?: string;
  /** For 'deleted' lines: 1-based insertion line in current document (currentLines.length + 1 when at EOF) */
  anchorLineA?: number;
  /** True when a 'deleted' line is positioned after the final line of current document (EOF) */
  isEof?: boolean;
}

export interface DiffResult {
  lines: DiffLine[];
  /** 0-based current-document line index -> diff mark ('add' | 'del' | 'mod'). EOF deletion sets key = currentLines.length. */
  marks: Map<number, 'add' | 'del' | 'mod'>;
  /** True if one or more lines were deleted after the final line (EOF) of the current document */
  hasEofDeletion: boolean;
  /** True if exact search budget was exceeded and approximate anchor matching was used */
  isApproximate: boolean;
}

interface RawEditOp {
  kind: 'eq' | 'cur' | 'other';
  curIdx?: number;
  otherIdx?: number;
}

interface DiffBudgetState {
  maxMyersD: number;
  remainingWork: number;
  isApproximate: boolean;
}

const DEFAULT_MYERS_MAX_D = 256;
const MAX_HISTOGRAM_FREQ = 64;
const MAX_RECURSION_DEPTH = 64;
const MAX_WORK_UNITS = 100_000;
const APPROX_WINDOW = 64;

function isBlankLine(line: string): boolean {
  for (let i = 0; i < line.length; i++) {
    const c = line.charCodeAt(i);
    if (c !== 0x20 && c !== 0x09) return false;
  }
  return true;
}

function normalizeLine(line: string, options?: DiffOptions): string {
  if (!options) return line;
  let s = line;
  if (options.ignoreWhitespace) {
    s = s.replace(/[ \t]+/g, '');
  } else if (options.ignoreLeadingWhitespace) {
    s = s.replace(/^[ \t]+/, '');
  }
  if (options.ignoreCase) {
    s = s.toLowerCase();
  }
  return s;
}

export class DiffEngine {
  /**
   * 現在の文書 (currentLines) を比較先文書 (otherLines) と比較し、
   * 本家サクラエディタ Ver. 2.4.3.7173 準拠の差分結果と行マークを生成する。
   *
   * - current のみに存在する行: 'added' (mark: 'add')
   * - 置換ブロックで対応する行: 'modified' (mark: 'mod')
   * - other のみに存在する行: 'deleted' (挿入位置 anchorLineA / EOF に mark: 'del')
   */
  public static diff(
    currentLines: readonly string[],
    otherLines: readonly string[],
    options?: DiffOptions
  ): DiffResult {
    const ignoreBlank = Boolean(options?.ignoreBlankLines);

    // ignoreBlankLines 時は非空行のみを抽出して差分計算し、空行は unchanged として再配置する
    const curIndices: number[] = [];
    const curNorm: string[] = [];
    for (let i = 0; i < currentLines.length; i++) {
      if (ignoreBlank && isBlankLine(currentLines[i])) continue;
      curIndices.push(i);
      curNorm.push(normalizeLine(currentLines[i], options));
    }

    const otherIndices: number[] = [];
    const otherNorm: string[] = [];
    for (let j = 0; j < otherLines.length; j++) {
      if (ignoreBlank && isBlankLine(otherLines[j])) continue;
      otherIndices.push(j);
      otherNorm.push(normalizeLine(otherLines[j], options));
    }

    const myersLimit =
      options?.maxEditDistance !== undefined && Number.isFinite(options.maxEditDistance)
        ? Math.max(0, Math.floor(options.maxEditDistance))
        : DEFAULT_MYERS_MAX_D;

    const budget: DiffBudgetState = {
      maxMyersD: myersLimit,
      remainingWork: MAX_WORK_UNITS,
      isApproximate: false,
    };

    const rawOps: RawEditOp[] = [];
    DiffEngine.diffRange(
      curNorm,
      0,
      curNorm.length,
      otherNorm,
      0,
      otherNorm.length,
      budget,
      0,
      rawOps
    );

    // フィルタ済みインデックスを元の行インデックスにマップし、スキップした空行を unchanged として差し込む
    const fullOps: RawEditOp[] = [];
    if (!ignoreBlank) {
      for (const op of rawOps) {
        fullOps.push(op);
      }
    } else {
      let nextCur = 0;
      let nextOther = 0;
      const flushBlankGap = (targetCur: number, targetOther: number) => {
        while (nextCur < targetCur && nextOther < targetOther) {
          fullOps.push({ kind: 'eq', curIdx: nextCur, otherIdx: nextOther });
          nextCur++;
          nextOther++;
        }
        while (nextCur < targetCur) {
          // current 側の空行は unchanged (マーク無し) として保持
          fullOps.push({ kind: 'eq', curIdx: nextCur });
          nextCur++;
        }
        // other 側のみの空行は ignoreBlankLines により無視
        nextOther = targetOther;
      };

      for (const op of rawOps) {
        if (op.kind === 'eq') {
          const origCur = curIndices[op.curIdx!];
          const origOther = otherIndices[op.otherIdx!];
          flushBlankGap(origCur, origOther);
          fullOps.push({ kind: 'eq', curIdx: origCur, otherIdx: origOther });
          nextCur = origCur + 1;
          nextOther = origOther + 1;
        } else if (op.kind === 'cur') {
          const origCur = curIndices[op.curIdx!];
          // 直前の空行を先に unchanged として出力
          while (nextCur < origCur) {
            fullOps.push({ kind: 'eq', curIdx: nextCur });
            nextCur++;
          }
          fullOps.push({ kind: 'cur', curIdx: origCur });
          nextCur = origCur + 1;
        } else {
          const origOther = otherIndices[op.otherIdx!];
          nextOther = origOther + 1;
          fullOps.push({ kind: 'other', otherIdx: origOther });
        }
      }
      flushBlankGap(currentLines.length, otherLines.length);
    }

    return DiffEngine.buildDiffResult(fullOps, currentLines, otherLines, budget.isApproximate);
  }

  /**
   * 2つの文字列を行単位で比較し、詳細な DiffResult を返す
   * @param currentText 現在の文書テキスト (lineA / textA)
   * @param otherText 比較先文書テキスト (lineB / textB)
   */
  public static computeDiffDetailed(
    currentText: string,
    otherText: string,
    options?: DiffOptions
  ): DiffResult {
    const currentLines = currentText.split(/\r\n|\r|\n/);
    const otherLines = otherText.split(/\r\n|\r|\n/);
    return DiffEngine.diff(currentLines, otherLines, options);
  }

  /**
   * 2つの文字列を行単位で比較し、DiffLine[] を生成する（既存呼び出し元互換 API）
   * @param currentText 現在の文書テキスト (lineA / textA)
   * @param otherText 比較先文書テキスト (lineB / textB)
   */
  public static computeDiff(
    currentText: string,
    otherText: string,
    options?: DiffOptions
  ): DiffLine[] {
    return DiffEngine.computeDiffDetailed(currentText, otherText, options).lines;
  }

  /**
   * 生の編集操作列 (eq / cur / other) から置換ブロックを 'modified' へ集約し、
   * DiffLine[] と行マーク Map を構築する
   */
  private static buildDiffResult(
    ops: RawEditOp[],
    currentLines: readonly string[],
    otherLines: readonly string[],
    isApproximate: boolean
  ): DiffResult {
    const lines: DiffLine[] = [];
    const marks = new Map<number, 'add' | 'del' | 'mod'>();
    let hasEofDeletion = false;

    let idx = 0;
    let curCursor = 0; // これまでに処理済みの currentLines 行数 (0-based 次の行位置)

    while (idx < ops.length) {
      const op = ops[idx];
      if (op.kind === 'eq') {
        const cIdx = op.curIdx;
        const oIdx = op.otherIdx;
        const dl: DiffLine = { type: 'unchanged' };
        if (cIdx !== undefined) {
          dl.lineA = cIdx + 1;
          dl.textA = currentLines[cIdx];
          curCursor = cIdx + 1;
        }
        if (oIdx !== undefined) {
          dl.lineB = oIdx + 1;
          dl.textB = otherLines[oIdx];
        }
        lines.push(dl);
        idx++;
        continue;
      }

      // 連続する非一致操作を 1 つのハンクとしてまとめる
      const curBlock: number[] = [];
      const otherBlock: number[] = [];
      while (idx < ops.length && ops[idx].kind !== 'eq') {
        if (ops[idx].kind === 'cur') {
          curBlock.push(ops[idx].curIdx!);
        } else {
          otherBlock.push(ops[idx].otherIdx!);
        }
        idx++;
      }

      const pairedCount = Math.min(curBlock.length, otherBlock.length);
      for (let p = 0; p < pairedCount; p++) {
        const cIdx = curBlock[p];
        const oIdx = otherBlock[p];
        lines.push({
          type: 'modified',
          lineA: cIdx + 1,
          textA: currentLines[cIdx],
          lineB: oIdx + 1,
          textB: otherLines[oIdx],
        });
        marks.set(cIdx, 'mod');
        curCursor = cIdx + 1;
      }

      for (let p = pairedCount; p < curBlock.length; p++) {
        const cIdx = curBlock[p];
        lines.push({
          type: 'added',
          lineA: cIdx + 1,
          textA: currentLines[cIdx],
        });
        marks.set(cIdx, 'add');
        curCursor = cIdx + 1;
      }

      if (otherBlock.length > pairedCount) {
        const anchorIdx = curCursor; // 0-based insertion point in currentLines (=== currentLines.length when EOF)
        const isEof = anchorIdx >= currentLines.length;
        const anchorLineA = anchorIdx + 1;
        for (let p = pairedCount; p < otherBlock.length; p++) {
          const oIdx = otherBlock[p];
          lines.push({
            type: 'deleted',
            lineB: oIdx + 1,
            textB: otherLines[oIdx],
            anchorLineA,
            isEof,
          });
        }
        if (isEof) {
          hasEofDeletion = true;
          if (!marks.has(currentLines.length)) {
            marks.set(currentLines.length, 'del');
          }
        } else if (!marks.has(anchorIdx)) {
          marks.set(anchorIdx, 'del');
        }
      }
    }

    return {
      lines,
      marks,
      hasEofDeletion,
      isApproximate,
    };
  }

  /**
   * 省メモリ差分計算:
   * 1. 前後一致行トリミング O(min(N, M))
   * 2. 小編集距離 Myers (D <= maxMyersD, トレース最大 ~264 KB)
   * 3. 予算超過時は共通行有無チェック + Patience(一意行 LIS) / Histogram(低頻度アンカー) 分割統治
   * 4. それでも共通高頻度行のみの場合はウィンドウ近似マッチ (isApproximate = true)
   */
  private static diffRange(
    a: readonly string[],
    aStart: number,
    aEnd: number,
    b: readonly string[],
    bStart: number,
    bEnd: number,
    budget: DiffBudgetState,
    depth: number,
    out: RawEditOp[]
  ): void {
    // 1. 先頭一致行トリミング
    while (aStart < aEnd && bStart < bEnd && a[aStart] === b[bStart]) {
      out.push({ kind: 'eq', curIdx: aStart, otherIdx: bStart });
      aStart++;
      bStart++;
    }

    // 末尾一致行トリミング
    let suffix = 0;
    const maxSuffix = Math.min(aEnd - aStart, bEnd - bStart);
    while (
      suffix < maxSuffix &&
      a[aEnd - 1 - suffix] === b[bEnd - 1 - suffix]
    ) {
      suffix++;
    }
    const midAEnd = aEnd - suffix;
    const midBEnd = bEnd - suffix;

    const n = midAEnd - aStart;
    const m = midBEnd - bStart;

    if (n === 0) {
      for (let j = bStart; j < midBEnd; j++) {
        out.push({ kind: 'other', otherIdx: j });
      }
    } else if (m === 0) {
      for (let i = aStart; i < midAEnd; i++) {
        out.push({ kind: 'cur', curIdx: i });
      }
    } else {
      // 2. 予算内 Myers 探索 (D <= maxMyersD)
      const myersMaxD = Math.min(n + m, budget.maxMyersD);
      const myersOps =
        myersMaxD > 0 ? DiffEngine.tryBoundedMyers(a, aStart, n, b, bStart, m, myersMaxD) : null;

      if (myersOps !== null) {
        for (const op of myersOps) {
          out.push(op);
        }
      } else if (depth >= MAX_RECURSION_DEPTH || budget.remainingWork <= 0) {
        // 予算枯渇時は安全にウィンドウ近似へフォールバック
        budget.isApproximate = true;
        DiffEngine.windowedApproxDiff(a, aStart, midAEnd, b, bStart, midBEnd, out);
      } else {
        budget.remainingWork -= Math.max(1, n + m);
        // 3. Patience / Histogram アンカー分割
        DiffEngine.diffByAnchors(a, aStart, midAEnd, b, bStart, midBEnd, budget, depth, out);
      }
    }

    // 末尾一致行を出力
    for (let k = 0; k < suffix; k++) {
      out.push({ kind: 'eq', curIdx: midAEnd + k, otherIdx: midBEnd + k });
    }
  }

  /**
   * 編集距離 D <= maxD の範囲のみで Myers 差分を実行。
   * トレースは最大 (maxD + 1)^2 * 4 バイト (既定 D=256 で約 264 KB) に厳格に制限される。
   * 上限超過時は null を返す。
   */
  private static tryBoundedMyers(
    a: readonly string[],
    aStart: number,
    n: number,
    b: readonly string[],
    bStart: number,
    m: number,
    maxD: number
  ): RawEditOp[] | null {
    const offset = maxD;
    const v = new Int32Array(2 * maxD + 1);
    const trace: Int32Array[] = [];

    let foundD = -1;
    for (let d = 0; d <= maxD; d++) {
      // [-d, d] のみスナップショット保存
      trace.push(v.slice(offset - d, offset + d + 1));

      for (let k = -d; k <= d; k += 2) {
        const kIdx = offset + k;
        let x: number;
        if (k === -d || (k !== d && v[kIdx - 1] < v[kIdx + 1])) {
          x = v[kIdx + 1]; // b 側を消費 (other)
        } else {
          x = v[kIdx - 1] + 1; // a 側を消費 (cur)
        }
        let y = x - k;
        while (x < n && y < m && a[aStart + x] === b[bStart + y]) {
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

    if (foundD === -1) return null;

    // バックトラック (push -> reverse で O(N+M))
    const reversed: RawEditOp[] = [];
    let x = n;
    let y = m;

    for (let d = foundD; d > 0; d--) {
      const snap = trace[d];
      const getV = (kVal: number) => snap[kVal + d];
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
        reversed.push({ kind: 'eq', curIdx: aStart + x - 1, otherIdx: bStart + y - 1 });
        x--;
        y--;
      }

      if (x === prevX) {
        reversed.push({ kind: 'other', otherIdx: bStart + y - 1 });
        y--;
      } else {
        reversed.push({ kind: 'cur', curIdx: aStart + x - 1 });
        x--;
      }
    }

    while (x > 0 && y > 0) {
      reversed.push({ kind: 'eq', curIdx: aStart + x - 1, otherIdx: bStart + y - 1 });
      x--;
      y--;
    }

    reversed.reverse();
    return reversed;
  }

  /**
   * 共通行の頻度解析に基づく分割統治 (Patience LIS -> Histogram 最希少一致 -> ウィンドウ近似)
   */
  private static diffByAnchors(
    a: readonly string[],
    aStart: number,
    aEnd: number,
    b: readonly string[],
    bStart: number,
    bEnd: number,
    budget: DiffBudgetState,
    depth: number,
    out: RawEditOp[]
  ): void {
    const countA = new Map<string, number>();
    const posAUnique = new Map<string, number>();
    for (let i = aStart; i < aEnd; i++) {
      const s = a[i];
      const c = (countA.get(s) || 0) + 1;
      countA.set(s, c);
      if (c === 1) posAUnique.set(s, i);
      else posAUnique.delete(s);
    }

    const countB = new Map<string, number>();
    const posBUnique = new Map<string, number>();
    let hasAnyCommon = false;
    for (let j = bStart; j < bEnd; j++) {
      const s = b[j];
      if (!countA.has(s)) continue;
      hasAnyCommon = true;
      const c = (countB.get(s) || 0) + 1;
      countB.set(s, c);
      if (c === 1) posBUnique.set(s, j);
      else posBUnique.delete(s);
    }

    // 共通行が 0 件なら厳密に全行差分 (近似ではない)
    if (!hasAnyCommon) {
      for (let i = aStart; i < aEnd; i++) out.push({ kind: 'cur', curIdx: i });
      for (let j = bStart; j < bEnd; j++) out.push({ kind: 'other', otherIdx: j });
      return;
    }

    // 3a. Patience アンカー: 双方に1回だけ出現する共通行の LIS を求める O(K log K)
    const uniquePairs: Array<{ ia: number; ib: number }> = [];
    for (const [s, ia] of posAUnique.entries()) {
      const ib = posBUnique.get(s);
      if (ib !== undefined) {
        uniquePairs.push({ ia, ib });
      }
    }

    if (uniquePairs.length > 0) {
      // posAUnique の挿入順は aStart..aEnd の昇順
      const anchors = DiffEngine.computeLIS(uniquePairs);
      let prevA = aStart;
      let prevB = bStart;
      for (const anchor of anchors) {
        if (prevA < anchor.ia || prevB < anchor.ib) {
          DiffEngine.diffRange(a, prevA, anchor.ia, b, prevB, anchor.ib, budget, depth + 1, out);
        }
        out.push({ kind: 'eq', curIdx: anchor.ia, otherIdx: anchor.ib });
        prevA = anchor.ia + 1;
        prevB = anchor.ib + 1;
      }
      if (prevA < aEnd || prevB < bEnd) {
        DiffEngine.diffRange(a, prevA, aEnd, b, prevB, bEnd, budget, depth + 1, out);
      }
      return;
    }

    // 3b. Histogram アンカー: 出現頻度が最も低い共通行 (合計 <= MAX_HISTOGRAM_FREQ) で最長一致ランを選択
    let bestLine: string | null = null;
    let bestFreq = MAX_HISTOGRAM_FREQ + 1;
    for (const [s, cb] of countB.entries()) {
      const ca = countA.get(s) || 0;
      const total = ca + cb;
      if (total < bestFreq) {
        bestFreq = total;
        bestLine = s;
      }
    }

    if (bestLine !== null) {
      const occA: number[] = [];
      for (let i = aStart; i < aEnd; i++) {
        if (a[i] === bestLine) occA.push(i);
      }
      const occB: number[] = [];
      for (let j = bStart; j < bEnd; j++) {
        if (b[j] === bestLine) occB.push(j);
      }

      const n = aEnd - aStart;
      const m = bEnd - bStart;
      let bestRunStartA = occA[0];
      let bestRunStartB = occB[0];
      let bestRunLen = 1;
      let bestDiagDist = Infinity;

      for (const ia of occA) {
        for (const ib of occB) {
          let left = 0;
          while (
            ia - left - 1 >= aStart &&
            ib - left - 1 >= bStart &&
            a[ia - left - 1] === b[ib - left - 1]
          ) {
            left++;
          }
          let right = 1;
          while (
            ia + right < aEnd &&
            ib + right < bEnd &&
            a[ia + right] === b[ib + right]
          ) {
            right++;
          }
          const runLen = left + right;
          const diagDist = Math.abs((ia - aStart) / n - (ib - bStart) / m);
          if (
            runLen > bestRunLen ||
            (runLen === bestRunLen && diagDist < bestDiagDist)
          ) {
            bestRunLen = runLen;
            bestRunStartA = ia - left;
            bestRunStartB = ib - left;
            bestDiagDist = diagDist;
          }
        }
      }

      if (bestRunStartA > aStart || bestRunStartB > bStart) {
        DiffEngine.diffRange(a, aStart, bestRunStartA, b, bStart, bestRunStartB, budget, depth + 1, out);
      }
      for (let r = 0; r < bestRunLen; r++) {
        out.push({ kind: 'eq', curIdx: bestRunStartA + r, otherIdx: bestRunStartB + r });
      }
      const afterA = bestRunStartA + bestRunLen;
      const afterB = bestRunStartB + bestRunLen;
      if (afterA < aEnd || afterB < bEnd) {
        DiffEngine.diffRange(a, afterA, aEnd, b, afterB, bEnd, budget, depth + 1, out);
      }
      return;
    }

    // 4. 全共通行が高頻度反復かつ編集距離超過: 決定的なウィンドウ近似マッチへフォールバック
    budget.isApproximate = true;
    DiffEngine.windowedApproxDiff(a, aStart, aEnd, b, bStart, bEnd, out);
  }

  /**
   * ib に関する最長増加部分列 (LIS) を O(K log K) で計算
   */
  private static computeLIS(
    pairs: ReadonlyArray<{ ia: number; ib: number }>
  ): Array<{ ia: number; ib: number }> {
    const k = pairs.length;
    if (k <= 1) return pairs.slice();

    const tails: number[] = []; // pairs へのインデックス
    const prev = new Int32Array(k);
    prev.fill(-1);

    for (let i = 0; i < k; i++) {
      const val = pairs[i].ib;
      let lo = 0;
      let hi = tails.length;
      while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (pairs[tails[mid]].ib < val) lo = mid + 1;
        else hi = mid;
      }
      if (lo > 0) prev[i] = tails[lo - 1];
      if (lo === tails.length) tails.push(i);
      else tails[lo] = i;
    }

    const res: Array<{ ia: number; ib: number }> = [];
    let cur = tails[tails.length - 1];
    while (cur !== -1) {
      res.push(pairs[cur]);
      cur = prev[cur];
    }
    res.reverse();
    return res;
  }

  /**
   * 予算超過時の決定的・省メモリ O((N+M) * APPROX_WINDOW) ウィンドウ同期フォールバック
   */
  private static windowedApproxDiff(
    a: readonly string[],
    aStart: number,
    aEnd: number,
    b: readonly string[],
    bStart: number,
    bEnd: number,
    out: RawEditOp[]
  ): void {
    let i = aStart;
    let j = bStart;

    while (i < aEnd && j < bEnd) {
      if (a[i] === b[j]) {
        out.push({ kind: 'eq', curIdx: i, otherIdx: j });
        i++;
        j++;
        continue;
      }

      // 近傍ウィンドウ内で最も近い同期点を探す
      let bestDist = Infinity;
      let bestI = -1;
      let bestJ = -1;
      const limitI = Math.min(aEnd, i + APPROX_WINDOW);
      const limitJ = Math.min(bEnd, j + APPROX_WINDOW);

      for (let d = 1; d < APPROX_WINDOW * 2 && d < bestDist; d++) {
        // b 側先行探索 (a[i] == b[j + d])
        if (j + d < limitJ && a[i] === b[j + d]) {
          bestDist = d;
          bestI = i;
          bestJ = j + d;
          break;
        }
        // a 側先行探索 (a[i + d] == b[j])
        if (i + d < limitI && a[i + d] === b[j]) {
          bestDist = d;
          bestI = i + d;
          bestJ = j;
          break;
        }
      }

      if (bestI !== -1) {
        while (i < bestI) {
          out.push({ kind: 'cur', curIdx: i });
          i++;
        }
        while (j < bestJ) {
          out.push({ kind: 'other', otherIdx: j });
          j++;
        }
      } else {
        out.push({ kind: 'cur', curIdx: i });
        out.push({ kind: 'other', otherIdx: j });
        i++;
        j++;
      }
    }

    while (i < aEnd) {
      out.push({ kind: 'cur', curIdx: i });
      i++;
    }
    while (j < bEnd) {
      out.push({ kind: 'other', otherIdx: j });
      j++;
    }
  }
}
