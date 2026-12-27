import { LayoutEngine, type VisualLineSpan } from './LayoutEngine';
import type { TextBuffer } from '../buffer/TextBuffer';
import type { Position, VisualPosition } from '../buffer/types';

/** spread-splice でコールスタック上限に達しない安全な閾値 */
const SPLICE_SAFE_LIMIT = 4096;

function replaceArrayRange<T>(
  target: T[],
  start: number,
  deleteCount: number,
  inserted: T[]
): T[] {
  if (inserted.length <= SPLICE_SAFE_LIMIT) {
    target.splice(start, deleteCount, ...inserted);
    return target;
  }
  const next = new Array<T>(target.length - deleteCount + inserted.length);
  let dst = 0;
  for (let i = 0; i < start; i++) next[dst++] = target[i];
  for (let i = 0; i < inserted.length; i++) next[dst++] = inserted[i];
  for (let i = start + deleteCount; i < target.length; i++) next[dst++] = target[i];
  return next;
}

export class LineMap {
  private spans: VisualLineSpan[] = [];
  private logicalToSpanIndex: number[] = []; // 各論理行の最初の span インデックス
  private maxVisualColumn: number = 0;
  private layoutEngine: LayoutEngine;
  private buffer: TextBuffer;
  private syncedBufferVersion: number = -1;
  private lastWindowColumns: number = 80;

  constructor(buffer: TextBuffer, layoutEngine: LayoutEngine) {
    this.buffer = buffer;
    this.layoutEngine = layoutEngine;
    this.rebuildAll();
  }

  private static getSpanEndColumn(span: VisualLineSpan): number {
    if (span.endVisualColumn !== undefined) return span.endVisualColumn;
    const cols = span.visualColumns;
    return cols.length > 0 ? (cols[cols.length - 1] ?? 0) : 0;
  }

  /**
   * P31: 非折り返し行で遅延化された visualColumns をオンデマンドで展開する
   */
  public ensureSpanVisualColumns(span: VisualLineSpan): number[] {
    if (span.visualColumns.length > 0 || span.endCharIndex === span.startCharIndex) {
      return span.visualColumns;
    }
    const lineText = this.buffer.getLine(span.logicalLine);
    const cols = this.layoutEngine.computeSpanVisualColumns(
      lineText,
      span.startCharIndex,
      span.endCharIndex
    );
    span.visualColumns = cols;
    return cols;
  }

  private buildLineSpansForMap(logicalLine: number, lineText: string, windowColumns: number): VisualLineSpan[] {
    if (this.layoutEngine.getConfig().wrapMode === 'none') {
      if (lineText.length === 0) {
        return [{
          logicalLine,
          startCharIndex: 0,
          endCharIndex: 0,
          visualColumnStart: 0,
          visualColumns: [0],
          endVisualColumn: 0,
          isWrappedLine: false,
        }];
      }
      const width = this.layoutEngine.measureLineWidth(lineText);
      return [{
        logicalLine,
        startCharIndex: 0,
        endCharIndex: lineText.length,
        visualColumnStart: 0,
        visualColumns: [],
        endVisualColumn: width,
        isWrappedLine: false,
      }];
    }
    return this.layoutEngine.layoutLogicalLine(logicalLine, lineText, windowColumns);
  }

  /**
   * 1 つの VisualLineSpan の visualColumns 配列から、二分探索 O(log N) で
   * 指定表示桁に最も近い文字インデックスを返す（P08）。
   */
  public static visualColToCharIndex(
    visualColumns: number[],
    startCharIndex: number,
    visualCol: number
  ): number {
    const n = visualColumns.length - 1;
    if (n <= 0) return startCharIndex;

    let lo = 0;
    let hi = n;
    while (lo < hi) {
      const midIdx = (lo + hi) >>> 1;
      const midVal = (visualColumns[midIdx] + visualColumns[midIdx + 1]) * 0.5;
      if (visualCol < midVal) {
        hi = midIdx;
      } else {
        lo = midIdx + 1;
      }
    }
    return startCharIndex + lo;
  }

  public getSyncedBufferVersion(): number {
    return this.syncedBufferVersion;
  }

  public rebuildAll(windowColumns: number = this.lastWindowColumns): void {
    const totalLines = this.buffer.getLineCount();
    const newSpans: VisualLineSpan[] = [];
    const newLogicalMap: number[] = new Array(totalLines);
    let maxCol = 0;

    for (let l = 0; l < totalLines; l++) {
      newLogicalMap[l] = newSpans.length;
      const lineText = this.buffer.getLine(l);
      const lineSpans = this.buildLineSpansForMap(l, lineText, windowColumns);
      for (let i = 0; i < lineSpans.length; i++) {
        const s = lineSpans[i];
        newSpans.push(s);
        const endCol = LineMap.getSpanEndColumn(s);
        if (endCol > maxCol) maxCol = endCol;
      }
    }

    this.spans = newSpans;
    this.logicalToSpanIndex = newLogicalMap;
    this.maxVisualColumn = maxCol;
    this.lastWindowColumns = windowColumns;
    this.syncedBufferVersion = this.buffer.getVersion();
  }

  /**
   * 複数行の挿入・削除・置換を差分レイアウト更新する（P01）。
   * 影響のある論理行のみを再折り返しし、後続の span.logicalLine と logicalToSpanIndex のみを調整する。
   */
  public applyLogicalLineChange(
    startLine: number,
    removedLogicalCount: number,
    insertedLogicalCount: number,
    windowColumns: number = this.lastWindowColumns
  ): void {
    const newTotalLines = this.buffer.getLineCount();
    const oldTotalLines = this.logicalToSpanIndex.length;

    if (
      startLine < 0 ||
      removedLogicalCount < 0 ||
      insertedLogicalCount < 0 ||
      startLine > oldTotalLines ||
      startLine + removedLogicalCount > oldTotalLines ||
      oldTotalLines - removedLogicalCount + insertedLogicalCount !== newTotalLines ||
      windowColumns !== this.lastWindowColumns
    ) {
      this.rebuildAll(windowColumns);
      return;
    }

    if (removedLogicalCount === 0 && insertedLogicalCount === 0) {
      this.syncedBufferVersion = this.buffer.getVersion();
      return;
    }

    const startSpanIdx =
      startLine < oldTotalLines ? (this.logicalToSpanIndex[startLine] ?? this.spans.length) : this.spans.length;
    const oldEndLogical = startLine + removedLogicalCount;
    const endSpanIdx =
      oldEndLogical < oldTotalLines
        ? (this.logicalToSpanIndex[oldEndLogical] ?? this.spans.length)
        : this.spans.length;
    const oldSpanCount = endSpanIdx - startSpanIdx;

    let oldMaxCol = 0;
    for (let i = startSpanIdx; i < endSpanIdx; i++) {
      const s = this.spans[i];
      if (s) {
        const endCol = LineMap.getSpanEndColumn(s);
        if (endCol > oldMaxCol) oldMaxCol = endCol;
      }
    }

    const insertedSpans: VisualLineSpan[] = [];
    const insertedLogicalMap: number[] = new Array(insertedLogicalCount);
    let newMaxCol = 0;

    for (let offset = 0; offset < insertedLogicalCount; offset++) {
      const logicalLine = startLine + offset;
      insertedLogicalMap[offset] = startSpanIdx + insertedSpans.length;
      const lineText = this.buffer.getLine(logicalLine);
      const lineSpans = this.layoutEngine.layoutLogicalLine(logicalLine, lineText, windowColumns);
      for (let i = 0; i < lineSpans.length; i++) {
        const s = lineSpans[i];
        insertedSpans.push(s);
        const endCol = LineMap.getSpanEndColumn(s);
        if (endCol > newMaxCol) newMaxCol = endCol;
      }
    }

    const spanDelta = insertedSpans.length - oldSpanCount;
    const logicalDelta = insertedLogicalCount - removedLogicalCount;

    // 1. spans を安全に差分置換
    this.spans = replaceArrayRange(this.spans, startSpanIdx, oldSpanCount, insertedSpans);

    // 2. 後続スパンの logicalLine をシフト（再折り返し不要）
    if (logicalDelta !== 0) {
      const afterInsertedStart = startSpanIdx + insertedSpans.length;
      for (let i = afterInsertedStart; i < this.spans.length; i++) {
        this.spans[i].logicalLine += logicalDelta;
      }
    }

    // 3. logicalToSpanIndex を安全に差分置換し、後続行の表示行オフセットを調整
    this.logicalToSpanIndex = replaceArrayRange(
      this.logicalToSpanIndex,
      startLine,
      removedLogicalCount,
      insertedLogicalMap
    );

    if (spanDelta !== 0) {
      for (let l = startLine + insertedLogicalCount; l < newTotalLines; l++) {
        this.logicalToSpanIndex[l] += spanDelta;
      }
    }

    // 4. maxVisualColumn を更新
    if (newMaxCol >= this.maxVisualColumn) {
      this.maxVisualColumn = newMaxCol;
    } else if (oldMaxCol >= this.maxVisualColumn) {
      let recomputedMax = 0;
      for (let i = 0; i < this.spans.length; i++) {
        const endCol = LineMap.getSpanEndColumn(this.spans[i]);
        if (endCol > recomputedMax) recomputedMax = endCol;
      }
      this.maxVisualColumn = recomputedMax;
    }

    this.lastWindowColumns = windowColumns;
    this.syncedBufferVersion = this.buffer.getVersion();
  }

  /**
   * バッファの最新バージョンと同期する（マルチペイン間での差分レイアウト同期）。
   * 変更があった場合は true、既に同期済みの場合は false を返す。
   */
  public syncBufferVersion(windowColumns: number = this.lastWindowColumns): boolean {
    const currentVersion = this.buffer.getVersion();
    if (currentVersion === this.syncedBufferVersion && windowColumns === this.lastWindowColumns) {
      return false;
    }

    if (windowColumns !== this.lastWindowColumns) {
      this.rebuildAll(windowColumns);
      return true;
    }

    const deltas = this.buffer.getLineDeltasSince(this.syncedBufferVersion);
    if (deltas === null) {
      this.rebuildAll(windowColumns);
      return true;
    }

    if (deltas.length === 0) {
      this.syncedBufferVersion = currentVersion;
      return false;
    }

    // 複数回の差分を単一の最小包含範囲へマージしてから applyLogicalLineChange で適用
    let hasLineEdit = false;
    let start = 0;
    let oldEnd = 0;
    let newEnd = 0;

    for (let i = 0; i < deltas.length; i++) {
      const d = deltas[i];
      if (d.removedLogicalCount === 0 && d.insertedLogicalCount === 0) {
        continue;
      }
      if (!hasLineEdit) {
        start = d.startLine;
        oldEnd = d.startLine + d.removedLogicalCount;
        newEnd = d.startLine + d.insertedLogicalCount;
        hasLineEdit = true;
      } else {
        if (d.startLine < start) {
          start = d.startLine;
        }
        const dEnd = d.startLine + d.removedLogicalCount;
        if (dEnd > newEnd) {
          oldEnd += dEnd - newEnd;
          newEnd = dEnd;
        }
        newEnd += d.insertedLogicalCount - d.removedLogicalCount;
      }
    }

    if (!hasLineEdit) {
      this.syncedBufferVersion = currentVersion;
      return false;
    }

    this.applyLogicalLineChange(start, oldEnd - start, newEnd - start, windowColumns);
    return true;
  }

  /**
   * 指定論理行のレイアウトのみを再計算して差分更新（高速タイピング用）
   */
  public updateLogicalLine(
    logicalLine: number,
    windowColumns: number = this.lastWindowColumns
  ): void {
    const totalLines = this.buffer.getLineCount();
    if (
      logicalLine < 0 ||
      logicalLine >= totalLines ||
      this.logicalToSpanIndex.length !== totalLines
    ) {
      this.rebuildAll(windowColumns);
      return;
    }
    this.applyLogicalLineChange(logicalLine, 1, 1, windowColumns);
  }

  public getVisualLineCount(): number {
    return this.spans.length;
  }

  public getMaxVisualColumn(): number {
    return this.maxVisualColumn;
  }

  public getSpan(visualRow: number): VisualLineSpan | undefined {
    return this.spans[visualRow];
  }

  /**
   * 指定論理行に対応する表示行インデックス範囲 [startVisualLine, endVisualLine]（両端含む）を返す
   */
  public getLogicalLineSpanRange(
    logicalLine: number
  ): { startVisualLine: number; endVisualLine: number } {
    if (this.spans.length === 0 || this.logicalToSpanIndex.length === 0) {
      return { startVisualLine: 0, endVisualLine: 0 };
    }
    const line = Math.max(0, Math.min(logicalLine, this.logicalToSpanIndex.length - 1));
    const startVisualLine = this.logicalToSpanIndex[line] ?? 0;
    const nextStart =
      line + 1 < this.logicalToSpanIndex.length
        ? (this.logicalToSpanIndex[line + 1] ?? this.spans.length)
        : this.spans.length;
    const endVisualLine = Math.max(startVisualLine, nextStart - 1);
    return { startVisualLine, endVisualLine };
  }

  /**
   * 表示行 + 表示桁 (visualCol: 半角換算) から論理位置への変換（二分探索 O(log N)）
   */
  public visualToLogical(visualRow: number, visualCol: number): Position {
    if (this.spans.length === 0) return { line: 0, column: 0 };

    const row = Math.max(0, Math.min(visualRow, this.spans.length - 1));
    const span = this.spans[row];
    const lineText = this.buffer.getLine(span.logicalLine);
    const cols = this.ensureSpanVisualColumns(span);

    if (cols.length <= 1) {
      return { line: span.logicalLine, column: span.startCharIndex };
    }

    let closestCharIdx = LineMap.visualColToCharIndex(
      cols,
      span.startCharIndex,
      visualCol
    );

    // サロゲートペアの下位サロゲートに着地した場合はペア直後の境界へ補正
    if (
      closestCharIdx > 0 &&
      closestCharIdx < lineText.length &&
      lineText.charCodeAt(closestCharIdx) >= 0xdc00 &&
      lineText.charCodeAt(closestCharIdx) <= 0xdfff &&
      lineText.charCodeAt(closestCharIdx - 1) >= 0xd800 &&
      lineText.charCodeAt(closestCharIdx - 1) <= 0xdbff
    ) {
      closestCharIdx++;
    }

    return {
      line: span.logicalLine,
      column: Math.min(closestCharIdx, lineText.length),
    };
  }

  /**
   * 論理位置から表示位置（表示行, 表示桁）への変換（折り返し行内を二分探索 O(log K)）
   * @param preferEndOfPrevLine C39副作用解消: true のとき折り返し境界を前行末尾として返す（End キー用）
   */
  public logicalToVisual(pos: Position, preferEndOfPrevLine: boolean = false): VisualPosition {
    if (this.spans.length === 0) {
      return { visualLine: 0, visualColumn: 0 };
    }

    const lineCount = this.buffer.getLineCount();
    const line = Math.max(0, Math.min(pos.line, lineCount - 1));
    const { startVisualLine: firstSpanIdx, endVisualLine: lastSpanIdxForLine } =
      this.getLogicalLineSpanRange(line);

    if (pos.column < 0) {
      return { visualLine: firstSpanIdx, visualColumn: 0 };
    }

    const lastSpan = this.spans[lastSpanIdxForLine];
    if (!lastSpan) {
      return { visualLine: firstSpanIdx, visualColumn: 0 };
    }

    // フリーカーソル等で行末を超えている場合は最終スパン末尾桁＋超過分で返す
    if (pos.column > lastSpan.endCharIndex) {
      const endVCol = LineMap.getSpanEndColumn(lastSpan);
      return {
        visualLine: lastSpanIdxForLine,
        visualColumn: endVCol + (pos.column - lastSpan.endCharIndex),
      };
    }

    // 単一スパン高速パス
    if (firstSpanIdx === lastSpanIdxForLine) {
      if (pos.column === lastSpan.endCharIndex) {
        return { visualLine: firstSpanIdx, visualColumn: LineMap.getSpanEndColumn(lastSpan) };
      }
      if (pos.column === lastSpan.startCharIndex) {
        return { visualLine: firstSpanIdx, visualColumn: 0 };
      }
      const cols = this.ensureSpanVisualColumns(lastSpan);
      const offset = pos.column - lastSpan.startCharIndex;
      return { visualLine: firstSpanIdx, visualColumn: cols[offset] ?? 0 };
    }

    // 複数折り返しスパンを二分探索
    let lo = firstSpanIdx;
    let hi = lastSpanIdxForLine;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      const cond = preferEndOfPrevLine
        ? this.spans[mid].endCharIndex < pos.column
        : this.spans[mid].endCharIndex <= pos.column;
      if (cond) {
        lo = mid + 1;
      } else {
        hi = mid;
      }
    }

    const span = this.spans[lo];
    if (span && pos.column >= span.startCharIndex && pos.column <= span.endCharIndex) {
      const cols = this.ensureSpanVisualColumns(span);
      const offset = pos.column - span.startCharIndex;
      return { visualLine: lo, visualColumn: cols[offset] ?? 0 };
    }

    return { visualLine: firstSpanIdx, visualColumn: 0 };
  }

  /**
   * logicalToVisual のエイリアス
   */
  public getVisualPos(pos: Position): VisualPosition {
    return this.logicalToVisual(pos);
  }
}
