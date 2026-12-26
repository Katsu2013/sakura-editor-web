import { LayoutEngine, type VisualLineSpan } from './LayoutEngine';
import type { TextBuffer } from '../buffer/TextBuffer';
import type { Position, VisualPosition } from '../buffer/types';

export class LineMap {
  private spans: VisualLineSpan[] = [];
  private logicalToSpanIndex: number[] = []; // 各論理行の最初のspanインデックス
  private maxVisualColumn: number = 0;
  private layoutEngine: LayoutEngine;
  private buffer: TextBuffer;

  constructor(buffer: TextBuffer, layoutEngine: LayoutEngine) {
    this.buffer = buffer;
    this.layoutEngine = layoutEngine;
    this.rebuildAll();
  }

  private static getSpanEndColumn(span: VisualLineSpan): number {
    const cols = span.visualColumns;
    return cols.length > 0 ? (cols[cols.length - 1] ?? 0) : 0;
  }

  public rebuildAll(windowColumns: number = 80): void {
    const totalLines = this.buffer.getLineCount();
    const newSpans: VisualLineSpan[] = [];
    const newLogicalMap: number[] = new Array(totalLines);
    let maxCol = 0;

    for (let l = 0; l < totalLines; l++) {
      newLogicalMap[l] = newSpans.length;
      const lineText = this.buffer.getLine(l);
      const lineSpans = this.layoutEngine.layoutLogicalLine(l, lineText, windowColumns);
      for (const s of lineSpans) {
        newSpans.push(s);
        const endCol = LineMap.getSpanEndColumn(s);
        if (endCol > maxCol) maxCol = endCol;
      }
    }

    this.spans = newSpans;
    this.logicalToSpanIndex = newLogicalMap;
    this.maxVisualColumn = maxCol;
  }

  /**
   * 指定論理行のレイアウトのみを再計算して差分更新（高速タイピング用）
   */
  public updateLogicalLine(logicalLine: number, windowColumns: number = 80): void {
    const totalLines = this.buffer.getLineCount();
    if (
      logicalLine < 0 ||
      logicalLine >= totalLines ||
      this.logicalToSpanIndex.length !== totalLines
    ) {
      this.rebuildAll(windowColumns);
      return;
    }

    const startSpanIdx = this.logicalToSpanIndex[logicalLine] ?? 0;
    const nextStartSpanIdx =
      logicalLine + 1 < totalLines
        ? (this.logicalToSpanIndex[logicalLine + 1] ?? this.spans.length)
        : this.spans.length;
    const oldSpanCount = nextStartSpanIdx - startSpanIdx;

    let oldMaxCol = 0;
    for (let i = startSpanIdx; i < nextStartSpanIdx; i++) {
      const s = this.spans[i];
      if (s) {
        const endCol = LineMap.getSpanEndColumn(s);
        if (endCol > oldMaxCol) oldMaxCol = endCol;
      }
    }

    const lineText = this.buffer.getLine(logicalLine);
    const newSpans = this.layoutEngine.layoutLogicalLine(logicalLine, lineText, windowColumns);
    let newMaxCol = 0;
    for (const s of newSpans) {
      const endCol = LineMap.getSpanEndColumn(s);
      if (endCol > newMaxCol) newMaxCol = endCol;
    }
    const delta = newSpans.length - oldSpanCount;

    // spans を差分置換
    this.spans.splice(startSpanIdx, oldSpanCount, ...newSpans);

    // 後続の logicalToSpanIndex をオフセット更新
    if (delta !== 0) {
      for (let l = logicalLine + 1; l < totalLines; l++) {
        if (this.logicalToSpanIndex[l] !== undefined) {
          this.logicalToSpanIndex[l] += delta;
        }
      }
    }

    if (newMaxCol >= this.maxVisualColumn) {
      this.maxVisualColumn = newMaxCol;
    } else if (oldMaxCol >= this.maxVisualColumn) {
      let recomputedMax = 0;
      for (const s of this.spans) {
        const endCol = LineMap.getSpanEndColumn(s);
        if (endCol > recomputedMax) recomputedMax = endCol;
      }
      this.maxVisualColumn = recomputedMax;
    }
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
   * 表示行 + 表示桁 (visualCol: 半角換算) から論理位置への変換
   */
  public visualToLogical(visualRow: number, visualCol: number): Position {
    if (this.spans.length === 0) return { line: 0, column: 0 };

    const row = Math.max(0, Math.min(visualRow, this.spans.length - 1));
    const span = this.spans[row];
    const lineText = this.buffer.getLine(span.logicalLine);

    if (span.visualColumns.length <= 1) {
      return { line: span.logicalLine, column: span.startCharIndex };
    }

    // visualColumns 配列から最も近い文字インデックスを特定
    let closestCharIdx = span.startCharIndex;

    for (let i = 0; i < span.visualColumns.length - 1; i++) {
      const vStart = span.visualColumns[i];
      const vEnd = span.visualColumns[i + 1];
      const mid = (vStart + vEnd) / 2;

      if (visualCol < mid) {
        closestCharIdx = span.startCharIndex + i;
        break;
      }
      closestCharIdx = span.startCharIndex + i + 1;
    }

    return {
      line: span.logicalLine,
      column: Math.min(closestCharIdx, lineText.length),
    };
  }

  /**
   * 論理位置から表示位置（表示行, 表示桁）への変換
   */
  public logicalToVisual(pos: Position): VisualPosition {
    const line = Math.max(0, Math.min(pos.line, this.buffer.getLineCount() - 1));
    const firstSpanIdx = this.logicalToSpanIndex[line] ?? 0;

    let targetSpanIdx = firstSpanIdx;
    let lastSpanIdxForLine = firstSpanIdx;
    while (
      targetSpanIdx < this.spans.length &&
      this.spans[targetSpanIdx].logicalLine === line
    ) {
      const span = this.spans[targetSpanIdx];
      lastSpanIdxForLine = targetSpanIdx;
      if (pos.column >= span.startCharIndex && pos.column <= span.endCharIndex) {
        const offset = pos.column - span.startCharIndex;
        const vCol = span.visualColumns[offset] ?? 0;
        return { visualLine: targetSpanIdx, visualColumn: vCol };
      }
      targetSpanIdx++;
    }

    // フリーカーソル等で行末を超えている場合は最終スパン末尾桁＋超過分で返す
    const lastSpan = this.spans[lastSpanIdxForLine];
    if (lastSpan && pos.column > lastSpan.endCharIndex) {
      const endVCol = LineMap.getSpanEndColumn(lastSpan);
      return {
        visualLine: lastSpanIdxForLine,
        visualColumn: endVCol + (pos.column - lastSpan.endCharIndex),
      };
    }

    // 見つからなければ最初のspan
    return { visualLine: firstSpanIdx, visualColumn: 0 };
  }
}
