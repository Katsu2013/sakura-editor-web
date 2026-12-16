import type { Position, SelectionRange } from './types';

export interface UndoStep {
  text: string;
  cursor: Position;
  selection: SelectionRange | null;
  description?: string;
}

export class UndoManager {
  private undoStack: UndoStep[] = [];
  private redoStack: UndoStep[] = [];
  private maxHistory: number = 100;
  private cleanText: string | null = null;

  constructor(maxHistory: number = 100, initialCleanText: string | null = null) {
    this.maxHistory = maxHistory;
    this.cleanText = initialCleanText;
  }

  public setCleanText(text: string | null): void {
    this.cleanText = text;
  }

  public isClean(text: string): boolean {
    if (this.cleanText === null) {
      return this.undoStack.length === 0;
    }
    return this.cleanText === text;
  }

  public pushState(step: UndoStep): void {
    // 直前の状態とテキストが全く同一であれば保存せず、カーソル・選択範囲のみ更新
    const last = this.undoStack[this.undoStack.length - 1];
    if (last && last.text === step.text) {
      last.cursor = step.cursor;
      last.selection = step.selection;
      return;
    }

    // 大容量ファイル（1MB以上、5MB以上）でのメモリ爆発（OOM）防止
    const textLen = step.text.length;
    const dynamicLimit = textLen > 5_000_000 ? 10 : textLen > 1_000_000 ? 25 : this.maxHistory;

    this.undoStack.push(step);
    while (this.undoStack.length > dynamicLimit) {
      this.undoStack.shift();
    }
    // 新しい操作が行われたらredoスタックをクリア
    this.redoStack = [];
  }

  public canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  public canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  public undo(currentState: UndoStep): UndoStep | null {
    if (this.undoStack.length === 0) return null;
    const previous = this.undoStack.pop()!;
    this.redoStack.push(currentState);
    return previous;
  }

  public redo(currentState: UndoStep): UndoStep | null {
    if (this.redoStack.length === 0) return null;
    const next = this.redoStack.pop()!;
    this.undoStack.push(currentState);
    return next;
  }

  public clear(): void {
    this.undoStack = [];
    this.redoStack = [];
  }
}
