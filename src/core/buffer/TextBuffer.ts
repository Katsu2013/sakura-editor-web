import { lineEndingToString, type LineEnding, type Position, type SelectionRange } from './types';
import { getCharWidth } from '../layout/LayoutEngine';

export interface LineChangeState {
  modified: boolean;
  saved: boolean;
}

/**
 * 論理行単位の変更差分（LineMap の差分更新・マルチペイン同期用）
 */
export interface BufferLineDelta {
  version: number;
  startLine: number;
  removedLogicalCount: number;
  insertedLogicalCount: number;
  fullRebuild?: boolean;
}

/** Function.prototype.apply / spread splice でコールスタック上限に達しない安全な閾値 */
const SPLICE_SAFE_LIMIT = 4096;

export class TextBuffer {
  private lines: string[] = [''];
  private lineEndings: LineEnding[] = [];
  private defaultLineEnding: LineEnding = 'CRLF';
  private modifiedLines: Set<number> = new Set();
  private version: number = 0;
  /** バージョンごとの変更行範囲履歴（マルチペイン安全に構文キャッシュ差分無効化を行うため） */
  private versionDirtyLog: Array<{
    version: number;
    minLine: number;
    maxLine: number;
    lineCountChanged: boolean;
  }> = [];
  /** バージョンごとの論理行差分履歴（LineMap のマルチペイン差分レイアウト同期用） */
  private versionDeltaLog: BufferLineDelta[] = [];

  constructor(initialText: string = '', defaultLineEnding: LineEnding = 'CRLF') {
    this.defaultLineEnding = defaultLineEnding;
    this.setText(initialText);
  }

  private bumpVersion(
    dirtyLine: number = 0,
    delta?: Omit<BufferLineDelta, 'version'>,
    dirtyEndLine?: number
  ): void {
    this.version++;
    const safeDirty = Math.max(0, dirtyLine);
    const maxLine = delta
      ? dirtyEndLine !== undefined
        ? Math.max(safeDirty, dirtyEndLine)
        : delta.removedLogicalCount > 0 || delta.insertedLogicalCount > 0
          ? Math.max(
              safeDirty,
              delta.startLine + Math.max(delta.removedLogicalCount, delta.insertedLogicalCount) - 1
            )
          : safeDirty
      : Math.max(safeDirty, this.lines.length - 1);
    const lineCountChanged = delta
      ? Boolean(delta.fullRebuild) || delta.removedLogicalCount !== delta.insertedLogicalCount
      : true;
    this.versionDirtyLog.push({
      version: this.version,
      minLine: safeDirty,
      maxLine,
      lineCountChanged,
    });
    if (this.versionDirtyLog.length > 64) {
      this.versionDirtyLog.shift();
    }
    this.versionDeltaLog.push(
      delta
        ? { version: this.version, ...delta }
        : {
            version: this.version,
            startLine: 0,
            removedLogicalCount: 0,
            insertedLogicalCount: 0,
            fullRebuild: true,
          }
    );
    if (this.versionDeltaLog.length > 64) {
      this.versionDeltaLog.shift();
    }
  }

  /**
   * 指定バージョン以降に発生した論理行差分の一覧を返す。
   * - 変更なし: []
   * - 履歴上限超過・初回・setText 等の全体変更あり: null（呼び出し側で rebuildAll を行う）
   */
  public getLineDeltasSince(prevVersion: number): BufferLineDelta[] | null {
    if (prevVersion === this.version) return [];
    if (prevVersion < 0 || this.versionDeltaLog.length === 0) return null;
    const oldest = this.versionDeltaLog[0];
    if (prevVersion < oldest.version - 1) return null;

    const deltas: BufferLineDelta[] = [];
    for (let i = 0; i < this.versionDeltaLog.length; i++) {
      const entry = this.versionDeltaLog[i];
      if (entry.version <= prevVersion) continue;
      if (entry.fullRebuild) return null;
      deltas.push(entry);
    }
    return deltas;
  }

  /**
   * 指定バージョン以降に変更された論理行範囲を返す。
   * - 変更なし: null
   * - 履歴上限超過・初回描画: 全体範囲（lineCountChanged: true）
   */
  public getDirtyRangeSince(
    prevVersion: number
  ): { minLine: number; maxLine: number; lineCountChanged: boolean } | null {
    if (prevVersion === this.version) return null;
    if (prevVersion < 0 || this.versionDirtyLog.length === 0) {
      return {
        minLine: 0,
        maxLine: Math.max(0, this.lines.length - 1),
        lineCountChanged: true,
      };
    }
    const oldest = this.versionDirtyLog[0];
    if (prevVersion < oldest.version - 1) {
      return {
        minLine: 0,
        maxLine: Math.max(0, this.lines.length - 1),
        lineCountChanged: true,
      };
    }

    let minLine = Number.MAX_SAFE_INTEGER;
    let maxLine = -1;
    let lineCountChanged = false;
    for (let i = this.versionDirtyLog.length - 1; i >= 0; i--) {
      const entry = this.versionDirtyLog[i];
      if (entry.version <= prevVersion) break;
      if (entry.minLine < minLine) minLine = entry.minLine;
      if (entry.maxLine > maxLine) maxLine = entry.maxLine;
      if (entry.lineCountChanged) lineCountChanged = true;
    }
    if (minLine === Number.MAX_SAFE_INTEGER) {
      return {
        minLine: 0,
        maxLine: Math.max(0, this.lines.length - 1),
        lineCountChanged: true,
      };
    }
    return { minLine, maxLine: Math.max(minLine, maxLine), lineCountChanged };
  }

  /**
   * 指定バージョン以降に変更された最小の論理行番号を返す。
   * - 変更なし: -1
   * - 履歴上限超過・初回描画: 0（先頭から再構築）
   */
  public getMinDirtyLineSince(prevVersion: number): number {
    if (prevVersion === this.version) return -1;
    if (prevVersion < 0 || this.versionDirtyLog.length === 0) return 0;
    const oldest = this.versionDirtyLog[0];
    if (prevVersion < oldest.version - 1) return 0;

    let minLine = Number.MAX_SAFE_INTEGER;
    for (let i = this.versionDirtyLog.length - 1; i >= 0; i--) {
      const entry = this.versionDirtyLog[i];
      if (entry.version <= prevVersion) break;
      if (entry.minLine < minLine) minLine = entry.minLine;
    }
    return minLine === Number.MAX_SAFE_INTEGER ? 0 : minLine;
  }

  /**
   * 行数の増減に合わせて modifiedLines の行番号をシフトする
   */
  private shiftModifiedLines(fromLine: number, delta: number): void {
    if (delta === 0 || this.modifiedLines.size === 0) return;
    const next = new Set<number>();
    for (const l of this.modifiedLines) {
      if (l < fromLine) {
        next.add(l);
      } else if (delta > 0) {
        next.add(l + delta);
      } else {
        // delta < 0: 削除範囲内の行は統合先行 (fromLine - 1) へ吸収、範囲後方はシフト
        const removedEnd = fromLine - delta;
        if (l >= removedEnd) {
          next.add(l + delta);
        } else if (fromLine > 0) {
          next.add(fromLine - 1);
        }
      }
    }
    this.modifiedLines = next;
  }

  /**
   * 表示桁（半角幅単位: 全角=2, タブ=tabSize 揃え）を文字列の UTF-16 インデックス範囲へ変換
   */
  public static visualColsToCharRange(
    lineText: string,
    startVisualCol: number,
    endVisualCol: number,
    tabSize: number = 4
  ): { startIdx: number; endIdx: number; startVCol: number; endVCol: number } {
    const sCol = Math.max(0, Math.min(startVisualCol, endVisualCol));
    const eCol = Math.max(0, Math.max(startVisualCol, endVisualCol));
    let vCol = 0;
    let startIdx = -1;
    let endIdx = -1;
    let resolvedStartVCol = 0;
    let resolvedEndVCol = 0;

    for (let i = 0; i < lineText.length; ) {
      // 表示桁が終端に到達した時点で探索を打ち切る（長大行の狭い矩形選択で末尾まで全走査しない）
      if (sCol < eCol && vCol >= eCol) {
        break;
      }
      const code = lineText.charCodeAt(i);
      const isSurrogate = code >= 0xd800 && code <= 0xdbff && i + 1 < lineText.length;
      const ch = isSurrogate ? lineText.slice(i, i + 2) : lineText[i];
      const step = isSurrogate ? 2 : 1;
      const w = getCharWidth(ch, vCol, tabSize);
      const nextVCol = vCol + w;

      if (sCol === eCol) {
        if (vCol >= sCol && startIdx === -1) {
          startIdx = i;
          endIdx = i;
          resolvedStartVCol = vCol;
          resolvedEndVCol = vCol;
          break;
        }
      } else if (nextVCol > sCol && vCol < eCol) {
        if (startIdx === -1) {
          startIdx = i;
          resolvedStartVCol = vCol;
        }
        endIdx = i + step;
        resolvedEndVCol = nextVCol;
      }

      vCol = nextVCol;
      i += step;
    }

    if (startIdx === -1) {
      startIdx = lineText.length;
      endIdx = lineText.length;
      resolvedStartVCol = vCol;
      resolvedEndVCol = vCol;
    }

    return { startIdx, endIdx, startVCol: resolvedStartVCol, endVCol: resolvedEndVCol };
  }

  /**
   * 指定した表示桁に対応する挿入位置と、手前の実表示桁・不足空白数を返す
   */
  public static visualColToInsertIndex(
    lineText: string,
    targetVisualCol: number,
    tabSize: number = 4
  ): { index: number; visualCol: number; padSpaces: number } {
    const goal = Math.max(0, targetVisualCol);
    let vCol = 0;
    for (let i = 0; i < lineText.length; ) {
      if (vCol >= goal) {
        return { index: i, visualCol: vCol, padSpaces: 0 };
      }
      const code = lineText.charCodeAt(i);
      const isSurrogate = code >= 0xd800 && code <= 0xdbff && i + 1 < lineText.length;
      const ch = isSurrogate ? lineText.slice(i, i + 2) : lineText[i];
      const step = isSurrogate ? 2 : 1;
      const w = getCharWidth(ch, vCol, tabSize);
      if (vCol + w > goal) {
        return { index: i, visualCol: vCol, padSpaces: Math.max(0, goal - vCol) };
      }
      vCol += w;
      i += step;
    }
    return { index: lineText.length, visualCol: vCol, padSpaces: Math.max(0, goal - vCol) };
  }

  public getVersion(): number {
    return this.version;
  }

  public setText(text: string): void {
    this.bumpVersion(0);
    this.modifiedLines.clear();

    // 改行コード（CRLF, LF, CR）の検出と行分割（slice ベースで大容量ファイルも高速処理）
    const lines: string[] = [];
    const endings: LineEnding[] = [];
    let lineStart = 0;
    let i = 0;
    const len = text.length;

    while (i < len) {
      const code = text.charCodeAt(i);
      if (code === 13) { // '\r'
        lines.push(text.slice(lineStart, i));
        if (i + 1 < len && text.charCodeAt(i + 1) === 10) { // '\r\n'
          endings.push('CRLF');
          i += 2;
        } else {
          endings.push('CR');
          i += 1;
        }
        lineStart = i;
      } else if (code === 10) { // '\n'
        lines.push(text.slice(lineStart, i));
        endings.push('LF');
        i += 1;
        lineStart = i;
      } else if (code === 0x0085) { // NEL
        lines.push(text.slice(lineStart, i));
        endings.push('NEL');
        i += 1;
        lineStart = i;
      } else if (code === 0x2028) { // LS
        lines.push(text.slice(lineStart, i));
        endings.push('LS');
        i += 1;
        lineStart = i;
      } else if (code === 0x2029) { // PS
        lines.push(text.slice(lineStart, i));
        endings.push('PS');
        i += 1;
        lineStart = i;
      } else {
        i += 1;
      }
    }
    lines.push(text.slice(lineStart));

    this.lines = lines;
    this.lineEndings = endings;
  }

  public getText(targetEnding?: LineEnding): string {
    const lineCount = this.lines.length;
    if (lineCount === 0) return '';
    if (lineCount === 1) return this.lines[0];

    if (targetEnding) {
      return this.lines.join(lineEndingToString(targetEnding));
    }

    const firstEnd = this.lineEndings[0] || this.defaultLineEnding;
    let uniform = true;
    for (let i = 0; i < lineCount - 1; i++) {
      if ((this.lineEndings[i] || this.defaultLineEnding) !== firstEnd) {
        uniform = false;
        break;
      }
    }
    if (uniform) {
      return this.lines.join(lineEndingToString(firstEnd));
    }

    const parts = new Array<string>(lineCount * 2 - 1);
    let p = 0;
    for (let i = 0; i < lineCount; i++) {
      parts[p++] = this.lines[i];
      if (i < lineCount - 1) {
        parts[p++] = lineEndingToString(this.lineEndings[i] || this.defaultLineEnding);
      }
    }
    return parts.join('');
  }

  public getLineCount(): number {
    return this.lines.length;
  }

  public getLine(lineNumber: number): string {
    if (lineNumber < 0 || lineNumber >= this.lines.length) return '';
    return this.lines[lineNumber];
  }

  public getLineEnding(lineNumber: number): LineEnding {
    if (lineNumber < 0 || lineNumber >= this.lineEndings.length) {
      return this.defaultLineEnding;
    }
    return this.lineEndings[lineNumber];
  }

  public setLineEnding(lineNumber: number, ending: LineEnding): void {
    if (lineNumber >= 0 && lineNumber < this.lineEndings.length) {
      if (this.lineEndings[lineNumber] !== ending) {
        this.bumpVersion(lineNumber, {
          startLine: lineNumber,
          removedLogicalCount: 0,
          insertedLogicalCount: 0,
        });
        this.lineEndings[lineNumber] = ending;
      }
    }
  }

  public getDefaultLineEnding(): LineEnding {
    return this.defaultLineEnding;
  }

  /**
   * 新規入力時の改行コードのみを変更する（既存行の lineEndings は一切変更しない）
   */
  public setDefaultLineEnding(ending: LineEnding): void {
    this.defaultLineEnding = ending;
  }

  public convertAllLineEndings(targetEnding: LineEnding): void {
    this.bumpVersion(0, {
      startLine: 0,
      removedLogicalCount: 0,
      insertedLogicalCount: 0,
    });
    for (let i = 0; i < this.lineEndings.length; i++) {
      this.lineEndings[i] = targetEnding;
    }
    this.defaultLineEnding = targetEnding;
  }

  public isLineModified(lineNumber: number): boolean {
    return this.modifiedLines.has(lineNumber);
  }

  public clearModifiedStatus(): void {
    this.modifiedLines.clear();
  }

  /**
   * テキスト挿入
   * - S06: 20万行超の貼り付けでも spread-splice による RangeError を起こさない安全な配列構築
   * - C08: preserveInputEndings === true の場合、挿入文字列内の CRLF/LF/CR をそのまま保持する
   */
  public insert(
    pos: Position,
    text: string,
    preserveInputEndings: boolean = false
  ): Position {
    const lineIdx = Math.max(0, Math.min(pos.line, this.lines.length - 1));
    const currentLine = this.lines[lineIdx] || '';
    const colIdx = Math.max(0, Math.min(pos.column, currentLine.length));

    const before = currentLine.substring(0, colIdx);
    const after = currentLine.substring(colIdx);

    // 高速パス: 改行を含まない単一行挿入
    if (
      text.indexOf('\n') === -1 &&
      text.indexOf('\r') === -1 &&
      text.indexOf('\u0085') === -1 &&
      text.indexOf('\u2028') === -1 &&
      text.indexOf('\u2029') === -1
    ) {
      this.bumpVersion(lineIdx, {
        startLine: lineIdx,
        removedLogicalCount: 1,
        insertedLogicalCount: 1,
      });
      this.lines[lineIdx] = before + text + after;
      this.modifiedLines.add(lineIdx);
      return { line: lineIdx, column: colIdx + text.length };
    }

    // 改行コード（CRLF / LF / CR）を単一走査で分割
    const insertLines: string[] = [];
    const endingsToInsert: LineEnding[] = [];
    let segStart = 0;
    let i = 0;
    const len = text.length;
    while (i < len) {
      const code = text.charCodeAt(i);
      if (code === 13) { // '\r'
        insertLines.push(text.slice(segStart, i));
        if (i + 1 < len && text.charCodeAt(i + 1) === 10) {
          endingsToInsert.push(preserveInputEndings ? 'CRLF' : this.defaultLineEnding);
          i += 2;
        } else {
          endingsToInsert.push(preserveInputEndings ? 'CR' : this.defaultLineEnding);
          i += 1;
        }
        segStart = i;
      } else if (code === 10) { // '\n'
        insertLines.push(text.slice(segStart, i));
        endingsToInsert.push(preserveInputEndings ? 'LF' : this.defaultLineEnding);
        i += 1;
        segStart = i;
      } else if (code === 0x0085) { // NEL
        insertLines.push(text.slice(segStart, i));
        endingsToInsert.push(preserveInputEndings ? 'NEL' : this.defaultLineEnding);
        i += 1;
        segStart = i;
      } else if (code === 0x2028) { // LS
        insertLines.push(text.slice(segStart, i));
        endingsToInsert.push(preserveInputEndings ? 'LS' : this.defaultLineEnding);
        i += 1;
        segStart = i;
      } else if (code === 0x2029) { // PS
        insertLines.push(text.slice(segStart, i));
        endingsToInsert.push(preserveInputEndings ? 'PS' : this.defaultLineEnding);
        i += 1;
        segStart = i;
      } else {
        i += 1;
      }
    }
    insertLines.push(text.slice(segStart));

    const addedLineCount = insertLines.length - 1;
    const endCol = insertLines[addedLineCount].length;
    insertLines[0] = before + insertLines[0];
    insertLines[addedLineCount] = insertLines[addedLineCount] + after;

    this.bumpVersion(lineIdx, {
      startLine: lineIdx,
      removedLogicalCount: 1,
      insertedLogicalCount: insertLines.length,
    });

    if (insertLines.length <= SPLICE_SAFE_LIMIT) {
      this.lines.splice(lineIdx, 1, ...insertLines);
      this.lineEndings.splice(lineIdx, 0, ...endingsToInsert);
    } else {
      const oldLineCount = this.lines.length;
      const nextLines = new Array<string>(oldLineCount + addedLineCount);
      let dst = 0;
      for (let s = 0; s < lineIdx; s++) nextLines[dst++] = this.lines[s];
      for (let s = 0; s < insertLines.length; s++) nextLines[dst++] = insertLines[s];
      for (let s = lineIdx + 1; s < oldLineCount; s++) nextLines[dst++] = this.lines[s];
      this.lines = nextLines;

      const oldEndingCount = this.lineEndings.length;
      const nextEndings = new Array<LineEnding>(oldEndingCount + addedLineCount);
      dst = 0;
      for (let s = 0; s < lineIdx; s++) nextEndings[dst++] = this.lineEndings[s];
      for (let s = 0; s < endingsToInsert.length; s++) nextEndings[dst++] = endingsToInsert[s];
      for (let s = lineIdx; s < oldEndingCount; s++) nextEndings[dst++] = this.lineEndings[s];
      this.lineEndings = nextEndings;
    }

    // 挿入行より後ろの変更行マークをシフトしてから新規行をマーク
    this.shiftModifiedLines(lineIdx + 1, addedLineCount);
    for (let k = 0; k < insertLines.length; k++) {
      this.modifiedLines.add(lineIdx + k);
    }

    const endLine = lineIdx + addedLineCount;
    return { line: endLine, column: endCol };
  }

  /**
   * 範囲削除
   */
  public deleteRange(range: SelectionRange): { deletedText: string; newPos: Position } {
    let { start, end } = range;
    if (start.line > end.line || (start.line === end.line && start.column > end.column)) {
      const temp = start;
      start = end;
      end = temp;
    }

    const startLine = Math.max(0, Math.min(start.line, this.lines.length - 1));
    const endLine = Math.max(0, Math.min(end.line, this.lines.length - 1));

    this.bumpVersion(startLine, {
      startLine,
      removedLogicalCount: endLine - startLine + 1,
      insertedLogicalCount: 1,
    });

    const startText = this.lines[startLine];
    const endText = this.lines[endLine];

    const startCol = Math.max(0, Math.min(start.column, startText.length));
    const endCol = Math.max(0, Math.min(end.column, endText.length));

    let deletedText = '';

    if (startLine === endLine) {
      deletedText = startText.substring(startCol, endCol);
      this.lines[startLine] = startText.substring(0, startCol) + startText.substring(endCol);
      this.modifiedLines.add(startLine);
    } else {
      const parts: string[] = [];
      parts.push(startText.substring(startCol));
      parts.push(lineEndingToString(this.getLineEnding(startLine)));
      for (let i = startLine + 1; i < endLine; i++) {
        parts.push(this.lines[i]);
        parts.push(lineEndingToString(this.getLineEnding(i)));
      }
      parts.push(endText.substring(0, endCol));
      deletedText = parts.join('');

      const remainingLine = startText.substring(0, startCol) + endText.substring(endCol);
      const removedLineCount = endLine - startLine;

      this.lines.splice(startLine, removedLineCount + 1, remainingLine);
      this.lineEndings.splice(startLine, removedLineCount);

      this.shiftModifiedLines(startLine + 1, -removedLineCount);
      this.modifiedLines.add(startLine);
    }

    return {
      deletedText,
      newPos: { line: startLine, column: startCol },
    };
  }

  /**
   * 矩形削除 (Box Delete - 表示桁単位: 全角=2, タブ=tabSize 準拠)
   */
  public deleteBox(
    startLine: number,
    endLine: number,
    startCol: number,
    endCol: number,
    tabSize: number = 4
  ): string {
    const sLine = Math.max(0, Math.min(startLine, endLine));
    const eLine = Math.min(this.lines.length - 1, Math.max(startLine, endLine));
    const sCol = Math.min(startCol, endCol);
    const eCol = Math.max(startCol, endCol);

    const affectedCount = Math.max(0, eLine - sLine + 1);
    this.bumpVersion(sLine, {
      startLine: sLine,
      removedLogicalCount: affectedCount,
      insertedLogicalCount: affectedCount,
    });
    const deletedLines: string[] = [];

    for (let l = sLine; l <= eLine; l++) {
      const text = this.lines[l];
      const { startIdx, endIdx } = TextBuffer.visualColsToCharRange(text, sCol, eCol, tabSize);
      const left = text.substring(0, startIdx);
      const mid = text.substring(startIdx, endIdx);
      const right = text.substring(endIdx);

      deletedLines.push(mid);
      this.lines[l] = left + right;
      this.modifiedLines.add(l);
    }

    return deletedLines.join('\n');
  }

  /**
   * 矩形挿入 (Box Insert - 表示桁単位: 全角・タブ混在行でも垂直桁を正確に揃える)
   */
  public insertBox(
    startLine: number,
    endLine: number,
    col: number,
    textLines: string[],
    tabSize: number = 4
  ): void {
    const sLine = Math.max(0, Math.min(startLine, endLine));
    const eLine = Math.min(this.lines.length - 1, Math.max(startLine, endLine));
    const targetVCol = Math.max(0, col);

    const affectedCount = Math.max(0, eLine - sLine + 1);
    this.bumpVersion(sLine, {
      startLine: sLine,
      removedLogicalCount: affectedCount,
      insertedLogicalCount: affectedCount,
    });

    for (let i = 0; i <= eLine - sLine; i++) {
      const l = sLine + i;
      if (l >= this.lines.length) break;
      const insertStr = textLines[i % textLines.length] || '';
      const text = this.lines[l];
      const { index, visualCol } = TextBuffer.visualColToInsertIndex(text, targetVCol, tabSize);
      const pad = targetVCol > visualCol ? ' '.repeat(targetVCol - visualCol) : '';
      this.lines[l] = text.substring(0, index) + pad + insertStr + text.substring(index);
      this.modifiedLines.add(l);
    }
  }

  public replaceLine(lineNumber: number, text: string): void {
    if (lineNumber >= 0 && lineNumber < this.lines.length) {
      this.bumpVersion(lineNumber, {
        startLine: lineNumber,
        removedLogicalCount: 1,
        insertedLogicalCount: 1,
      });
      this.lines[lineNumber] = text;
      this.modifiedLines.add(lineNumber);
    }
  }

  /**
   * 指定範囲の論理行 [startLine, endLine]（両端含む）を置換する。
   * 範囲外の行と各行の元の改行コード（CRLF/LF/CR）を完全に保持する。
   */
  public replaceLineRange(
    startLine: number,
    endLine: number,
    replacementLines: string[],
    replacementEndings?: LineEnding[]
  ): void {
    const oldLineCount = this.lines.length;
    if (oldLineCount === 0) return;

    const sLine = Math.max(0, Math.min(startLine, oldLineCount - 1));
    const eLine = Math.max(sLine, Math.min(endLine, oldLineCount - 1));
    const removedCount = eLine - sLine + 1;

    const isFullRange = sLine === 0 && eLine === oldLineCount - 1;
    const effectiveLines =
      replacementLines.length === 0 && isFullRange ? [''] : replacementLines;
    const insertedCount = effectiveLines.length;
    const newLineCount = oldLineCount - removedCount + insertedCount;

    this.bumpVersion(sLine, {
      startLine: sLine,
      removedLogicalCount: removedCount,
      insertedLogicalCount: insertedCount,
    });

    // 行配列を更新（大規模配列では spread-splice を使わず安全に構築）
    if (insertedCount <= SPLICE_SAFE_LIMIT) {
      this.lines.splice(sLine, removedCount, ...effectiveLines);
    } else {
      const nextLines = new Array<string>(newLineCount);
      let dst = 0;
      for (let i = 0; i < sLine; i++) nextLines[dst++] = this.lines[i];
      for (let i = 0; i < insertedCount; i++) nextLines[dst++] = effectiveLines[i];
      for (let i = eLine + 1; i < oldLineCount; i++) nextLines[dst++] = this.lines[i];
      this.lines = nextLines;
    }

    // 改行コード配列を更新（範囲外の改行コードを厳密に保持）
    const oldEndings = this.lineEndings;
    const nextEndings = new Array<LineEnding>(Math.max(0, newLineCount - 1));
    let eDst = 0;

    // 1. 範囲より前の改行コード
    const prefixEndCount =
      insertedCount === 0 && eLine === oldLineCount - 1
        ? Math.max(0, sLine - 1)
        : sLine;
    for (let i = 0; i < prefixEndCount; i++) {
      nextEndings[eDst++] = oldEndings[i];
    }

    // 2. 置換区間内部の改行コード
    if (insertedCount > 1) {
      for (let k = 0; k < insertedCount - 1; k++) {
        if (replacementEndings && k < replacementEndings.length) {
          nextEndings[eDst++] = replacementEndings[k];
        } else if (sLine + k < eLine && sLine + k < oldEndings.length) {
          nextEndings[eDst++] = oldEndings[sLine + k];
        } else {
          nextEndings[eDst++] = this.defaultLineEnding;
        }
      }
    }

    // 3. 置換区間末尾と後続行の間の改行コード
    if (insertedCount > 0 && eLine < oldLineCount - 1 && eLine < oldEndings.length) {
      nextEndings[eDst++] = oldEndings[eLine];
    }

    // 4. 範囲より後ろの改行コード
    for (let i = eLine + 1; i < oldEndings.length; i++) {
      nextEndings[eDst++] = oldEndings[i];
    }

    this.lineEndings = nextEndings;

    // modifiedLines を正確にシフト・更新
    const delta = insertedCount - removedCount;
    const nextModified = new Set<number>();
    for (const l of this.modifiedLines) {
      if (l < sLine) {
        nextModified.add(l);
      } else if (l > eLine) {
        nextModified.add(l + delta);
      }
    }
    for (let k = 0; k < insertedCount; k++) {
      nextModified.add(sLine + k);
    }
    if (insertedCount === 0 && newLineCount > 0) {
      nextModified.add(Math.min(sLine, newLineCount - 1));
    }
    this.modifiedLines = nextModified;
  }

  public deleteLines(lineIndices: number[]): void {
    if (lineIndices.length === 0) return;
    const toDelete = new Set(lineIndices);
    let minDeleted = this.lines.length;
    for (const idx of toDelete) {
      if (idx >= 0 && idx < minDeleted) minDeleted = idx;
    }
    this.bumpVersion(minDeleted < this.lines.length ? minDeleted : 0);

    const newLines: string[] = [];
    const newEndings: LineEnding[] = [];
    const nextModified = new Set<number>();

    for (let i = 0; i < this.lines.length; i++) {
      if (!toDelete.has(i)) {
        const newIdx = newLines.length;
        newLines.push(this.lines[i]);
        if (i < this.lineEndings.length) {
          newEndings.push(this.lineEndings[i]);
        }
        if (this.modifiedLines.has(i)) {
          nextModified.add(newIdx);
        }
      }
    }
    if (newLines.length === 0) {
      newLines.push('');
      nextModified.add(0);
    } else if (newEndings.length >= newLines.length) {
      newEndings.length = newLines.length - 1;
    }

    this.lines = newLines;
    this.lineEndings = newEndings;
    this.modifiedLines = nextModified;
    this.modifiedLines.add(Math.min(minDeleted, newLines.length - 1));
  }

  public getRawCharacterCount(): number {
    let count = 0;
    for (const l of this.lines) {
      count += l.length;
    }
    return count;
  }

  /**
   * 選択範囲のテキストを取得 (矩形選択は表示桁単位で正確にスライス)
   */
  public getTextInRange(range: SelectionRange, tabSize: number = 4): string {
    let { start, end } = range;
    if (start.line > end.line || (start.line === end.line && start.column > end.column)) {
      const temp = start;
      start = end;
      end = temp;
    }

    const eol = lineEndingToString(this.defaultLineEnding);

    if (range.isBoxSelect && range.boxStartCol !== undefined && range.boxEndCol !== undefined) {
      const sLine = Math.max(0, Math.min(start.line, end.line));
      const eLine = Math.min(this.lines.length - 1, Math.max(start.line, end.line));
      const sCol = Math.min(range.boxStartCol, range.boxEndCol);
      const eCol = Math.max(range.boxStartCol, range.boxEndCol);
      const lines: string[] = [];
      for (let l = sLine; l <= eLine; l++) {
        const text = this.lines[l];
        const { startIdx, endIdx } = TextBuffer.visualColsToCharRange(text, sCol, eCol, tabSize);
        lines.push(text.substring(startIdx, endIdx));
      }
      return lines.join(eol);
    }

    const startLine = Math.max(0, Math.min(start.line, this.lines.length - 1));
    const endLine = Math.max(0, Math.min(end.line, this.lines.length - 1));

    if (startLine === endLine) {
      const text = this.lines[startLine] || '';
      return text.substring(start.column, end.column);
    }

    const parts: string[] = [];
    parts.push((this.lines[startLine] || '').substring(start.column));
    parts.push(lineEndingToString(this.getLineEnding(startLine)));
    for (let l = startLine + 1; l < endLine; l++) {
      parts.push(this.lines[l] || '');
      parts.push(lineEndingToString(this.getLineEnding(l)));
    }
    parts.push((this.lines[endLine] || '').substring(0, end.column));
    return parts.join('');
  }
}
