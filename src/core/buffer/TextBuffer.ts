import type { LineEnding, Position, SelectionRange } from './types';
import { getCharWidth } from '../layout/LayoutEngine';

export interface LineChangeState {
  modified: boolean;
  saved: boolean;
}

export class TextBuffer {
  private lines: string[] = [''];
  private lineEndings: LineEnding[] = [];
  private defaultLineEnding: LineEnding = 'CRLF';
  private modifiedLines: Set<number> = new Set();
  private version: number = 0;
  /** バージョンごとの最小変更行履歴（マルチペイン安全に構文キャッシュ差分無効化を行うため） */
  private versionDirtyLog: Array<{ version: number; dirtyLine: number }> = [];

  constructor(initialText: string = '', defaultLineEnding: LineEnding = 'CRLF') {
    this.defaultLineEnding = defaultLineEnding;
    this.setText(initialText);
  }

  private bumpVersion(dirtyLine: number = 0): void {
    this.version++;
    this.versionDirtyLog.push({ version: this.version, dirtyLine: Math.max(0, dirtyLine) });
    if (this.versionDirtyLog.length > 64) {
      this.versionDirtyLog.shift();
    }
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
      if (entry.dirtyLine < minLine) minLine = entry.dirtyLine;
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
   * 指定した表示桁に対応する挿入位置と、手前の実表示桁を返す
   */
  public static visualColToInsertIndex(
    lineText: string,
    targetVisualCol: number,
    tabSize: number = 4
  ): { index: number; visualCol: number } {
    const goal = Math.max(0, targetVisualCol);
    let vCol = 0;
    for (let i = 0; i < lineText.length; ) {
      if (vCol >= goal) {
        return { index: i, visualCol: vCol };
      }
      const code = lineText.charCodeAt(i);
      const isSurrogate = code >= 0xd800 && code <= 0xdbff && i + 1 < lineText.length;
      const ch = isSurrogate ? lineText.slice(i, i + 2) : lineText[i];
      const step = isSurrogate ? 2 : 1;
      const w = getCharWidth(ch, vCol, tabSize);
      if (vCol + w > goal) {
        return { index: i, visualCol: vCol };
      }
      vCol += w;
      i += step;
    }
    return { index: lineText.length, visualCol: vCol };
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

    const endingStr = (end: LineEnding): string => {
      switch (end) {
        case 'CRLF': return '\r\n';
        case 'LF': return '\n';
        case 'CR': return '\r';
      }
    };

    if (targetEnding) {
      return this.lines.join(endingStr(targetEnding));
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
      return this.lines.join(endingStr(firstEnd));
    }

    const parts = new Array<string>(lineCount * 2 - 1);
    let p = 0;
    for (let i = 0; i < lineCount; i++) {
      parts[p++] = this.lines[i];
      if (i < lineCount - 1) {
        parts[p++] = endingStr(this.lineEndings[i] || this.defaultLineEnding);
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
        this.bumpVersion(lineNumber);
        this.lineEndings[lineNumber] = ending;
      }
    }
  }

  public setDefaultLineEnding(ending: LineEnding): void {
    this.defaultLineEnding = ending;
  }

  public convertAllLineEndings(targetEnding: LineEnding): void {
    this.bumpVersion(0);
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
   * 単純テキスト挿入
   */
  public insert(pos: Position, text: string): Position {
    const lineIdx = Math.max(0, Math.min(pos.line, this.lines.length - 1));
    const currentLine = this.lines[lineIdx] || '';
    const colIdx = Math.max(0, Math.min(pos.column, currentLine.length));

    const before = currentLine.substring(0, colIdx);
    const after = currentLine.substring(colIdx);

    // テキストを行分割（正規表現）
    const insertLines = text.split(/\r\n|\r|\n/);

    this.bumpVersion(lineIdx);

    if (insertLines.length === 1) {
      // 単一行の挿入
      this.lines[lineIdx] = before + insertLines[0] + after;
      this.modifiedLines.add(lineIdx);
      return { line: lineIdx, column: colIdx + insertLines[0].length };
    }

    // 複数行にまたがる挿入
    const firstLine = before + insertLines[0];
    const lastLine = insertLines[insertLines.length - 1] + after;
    const middleLines = insertLines.slice(1, -1);

    const newLines = [firstLine, ...middleLines, lastLine];
    const addedLineCount = insertLines.length - 1;
    const endingsToInsert: LineEnding[] = [];
    for (let k = 0; k < addedLineCount; k++) {
      endingsToInsert.push(this.defaultLineEnding);
    }

    this.lines.splice(lineIdx, 1, ...newLines);
    this.lineEndings.splice(lineIdx, 0, ...endingsToInsert);

    // 挿入行より後ろの変更行マークをシフトしてから新規行をマーク
    this.shiftModifiedLines(lineIdx + 1, addedLineCount);
    for (let k = 0; k < newLines.length; k++) {
      this.modifiedLines.add(lineIdx + k);
    }

    const endLine = lineIdx + addedLineCount;
    const endCol = insertLines[insertLines.length - 1].length;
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

    this.bumpVersion(startLine);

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
      for (let i = startLine + 1; i < endLine; i++) {
        parts.push(this.lines[i]);
      }
      parts.push(endText.substring(0, endCol));
      deletedText = parts.join('\n');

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

    this.bumpVersion(sLine);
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
    const eLine = Math.max(startLine, endLine);
    const targetVCol = Math.max(0, col);

    this.bumpVersion(sLine);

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
      this.bumpVersion(lineNumber);
      this.lines[lineNumber] = text;
      this.modifiedLines.add(lineNumber);
    }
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

    const eol = this.defaultLineEnding === 'LF' ? '\n' : this.defaultLineEnding === 'CR' ? '\r' : '\r\n';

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
    for (let l = startLine + 1; l < endLine; l++) {
      parts.push(this.lines[l] || '');
    }
    parts.push((this.lines[endLine] || '').substring(0, end.column));
    return parts.join(eol);
  }
}
