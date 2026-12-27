import type { CharacterEncoding, LineEnding, Position, SelectionRange } from './types';

export interface UndoStep {
  text: string;
  cursor: Position;
  selection: SelectionRange | null;
  description?: string;
  lineEnding?: LineEnding;
  encoding?: CharacterEncoding;
  hasBom?: boolean;
}

interface TextPatch {
  start: number;
  deleteCount: number;
  insertText: string;
}

interface CompactUndoEntry {
  /** 直上のエントリのテキストから本エントリのテキストを復元する差分パッチ（スタック最上位のみ null） */
  patchFromNext: TextPatch | null;
  cursor: Position;
  selection: SelectionRange | null;
  description?: string;
  lineEnding?: LineEnding;
  encoding?: CharacterEncoding;
  hasBom?: boolean;
}

/**
 * V8 の SlicedString が巨大な親文字列を GC 解放阻害するのを防ぐため、
 * 小さな部分文字列を独立した新規文字列として複製する。
 */
function detachSubstring(str: string, sourceLength: number): string {
  if (str.length < 13 || str.length >= sourceLength) {
    return str;
  }
  const CHUNK = 4096;
  if (str.length <= CHUNK) {
    const codes = new Array<number>(str.length);
    for (let i = 0; i < str.length; i++) {
      codes[i] = str.charCodeAt(i);
    }
    return String.fromCharCode(...codes);
  }
  const parts: string[] = [];
  for (let offset = 0; offset < str.length; offset += CHUNK) {
    const end = Math.min(offset + CHUNK, str.length);
    const codes = new Array<number>(end - offset);
    for (let i = offset; i < end; i++) {
      codes[i - offset] = str.charCodeAt(i);
    }
    parts.push(String.fromCharCode(...codes));
  }
  return parts.join('');
}

/**
 * fromText から toText への最小単一区間差分パッチ（共通プレフィックス・サフィックス除去）を算出する
 */
function computePatch(fromText: string, toText: string): TextPatch {
  if (fromText === toText) {
    return { start: 0, deleteCount: 0, insertText: '' };
  }

  const fromLen = fromText.length;
  const toLen = toText.length;
  const minLen = Math.min(fromLen, toLen);

  let prefix = 0;
  while (prefix < minLen && fromText.charCodeAt(prefix) === toText.charCodeAt(prefix)) {
    prefix++;
  }

  let suffix = 0;
  const maxSuffix = minLen - prefix;
  while (
    suffix < maxSuffix &&
    fromText.charCodeAt(fromLen - 1 - suffix) === toText.charCodeAt(toLen - 1 - suffix)
  ) {
    suffix++;
  }

  const deleteCount = fromLen - prefix - suffix;
  const rawInsert = toText.slice(prefix, toLen - suffix);
  const insertText = detachSubstring(rawInsert, toLen);
  return { start: prefix, deleteCount, insertText };
}

function applyPatch(fromText: string, patch: TextPatch): string {
  if (patch.deleteCount === 0 && patch.insertText.length === 0) {
    return fromText;
  }
  return (
    fromText.slice(0, patch.start) +
    patch.insertText +
    fromText.slice(patch.start + patch.deleteCount)
  );
}

function cloneSelection(selection: SelectionRange | null): SelectionRange | null {
  if (!selection) return null;
  const cloned: SelectionRange = {
    start: { line: selection.start.line, column: selection.start.column },
    end: { line: selection.end.line, column: selection.end.column },
    isBoxSelect: selection.isBoxSelect,
  };
  if (selection.boxStartCol !== undefined) cloned.boxStartCol = selection.boxStartCol;
  if (selection.boxEndCol !== undefined) cloned.boxEndCol = selection.boxEndCol;
  return cloned;
}

function buildEntry(step: UndoStep): CompactUndoEntry {
  const entry: CompactUndoEntry = {
    patchFromNext: null,
    cursor: { line: step.cursor.line, column: step.cursor.column },
    selection: cloneSelection(step.selection),
  };
  if (step.description !== undefined) entry.description = step.description;
  if (step.lineEnding !== undefined) entry.lineEnding = step.lineEnding;
  if (step.encoding !== undefined) entry.encoding = step.encoding;
  if (step.hasBom !== undefined) entry.hasBom = step.hasBom;
  return entry;
}

function materializeStep(text: string, entry: CompactUndoEntry): UndoStep {
  const step: UndoStep = {
    text,
    cursor: { line: entry.cursor.line, column: entry.cursor.column },
    selection: cloneSelection(entry.selection),
  };
  if (entry.description !== undefined) step.description = entry.description;
  if (entry.lineEnding !== undefined) step.lineEnding = entry.lineEnding;
  if (entry.encoding !== undefined) step.encoding = entry.encoding;
  if (entry.hasBom !== undefined) step.hasBom = entry.hasBom;
  return step;
}

/** 差分パッチ総文字数の安全上限（約 100MB 相当の UTF-16 文字） */
const MAX_STORED_PATCH_CHARS = 50_000_000;

export class UndoManager {
  private undoStack: CompactUndoEntry[] = [];
  private undoTopText: string | null = null;
  private undoPatchChars: number = 0;

  private redoStack: CompactUndoEntry[] = [];
  private redoTopText: string | null = null;
  private redoPatchChars: number = 0;

  private maxHistory: number = 100;
  private cleanText: string | null = null;

  constructor(maxHistory: number = 100, initialCleanText: string | null = null) {
    this.maxHistory = Math.max(1, Math.floor(maxHistory));
    this.cleanText = initialCleanText;
  }

  public setCleanText(text: string | null): void {
    this.cleanText = text;
  }

  public markClean(text: string | null): void {
    this.setCleanText(text);
  }

  public isClean(text: string): boolean {
    if (this.cleanText === null) {
      return this.undoStack.length === 0;
    }
    return this.cleanText === text;
  }

  public setMaxSize(maxHistory: number): void {
    this.maxHistory = Math.max(1, Math.floor(maxHistory));
    this.trimUndoStack();
  }

  public getUndoCount(): number {
    return this.undoStack.length;
  }

  public getRedoCount(): number {
    return this.redoStack.length;
  }

  /**
   * テスト・診断用: 差分パッチとして保持している合計文字数を返す
   * （最上位アンカー文字列を除く全履歴エントリの差分ペイロード合計）
   */
  public getStoredPatchChars(): number {
    return this.undoPatchChars + this.redoPatchChars;
  }

  private trimUndoStack(): void {
    while (
      this.undoStack.length > this.maxHistory ||
      (this.undoStack.length > 1 && this.undoPatchChars > MAX_STORED_PATCH_CHARS)
    ) {
      const removed = this.undoStack.shift();
      if (removed?.patchFromNext) {
        this.undoPatchChars -= removed.patchFromNext.insertText.length;
      }
    }
    if (this.undoStack.length === 0) {
      this.undoTopText = null;
      this.undoPatchChars = 0;
    }
  }

  private pushToUndoStack(step: UndoStep): void {
    if (this.undoStack.length > 0 && this.undoTopText !== null) {
      const prevTop = this.undoStack[this.undoStack.length - 1];
      const patch = computePatch(step.text, this.undoTopText);
      prevTop.patchFromNext = patch;
      this.undoPatchChars += patch.insertText.length;
    }
    this.undoStack.push(buildEntry(step));
    this.undoTopText = step.text;
    this.trimUndoStack();
  }

  private pushToRedoStack(step: UndoStep): void {
    if (this.redoStack.length > 0 && this.redoTopText !== null) {
      const prevTop = this.redoStack[this.redoStack.length - 1];
      const patch = computePatch(step.text, this.redoTopText);
      prevTop.patchFromNext = patch;
      this.redoPatchChars += patch.insertText.length;
    }
    this.redoStack.push(buildEntry(step));
    this.redoTopText = step.text;
  }

  public pushState(step: UndoStep): void {
    // 直前の状態とテキストおよび文字コード・改行・BOM が全く同一であれば保存せず、カーソル・選択範囲のみ更新
    const last = this.undoStack[this.undoStack.length - 1];
    if (
      last &&
      this.undoTopText === step.text &&
      last.lineEnding === step.lineEnding &&
      last.encoding === step.encoding &&
      last.hasBom === step.hasBom
    ) {
      last.cursor = { line: step.cursor.line, column: step.cursor.column };
      last.selection = cloneSelection(step.selection);
      if (step.description !== undefined) last.description = step.description;
      return;
    }

    this.pushToUndoStack(step);
    // 新しい操作が行われたら redo スタックをクリア
    this.redoStack = [];
    this.redoTopText = null;
    this.redoPatchChars = 0;
  }

  public canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  public canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  public undo(currentState: UndoStep): UndoStep | null {
    if (this.undoStack.length === 0 || this.undoTopText === null) return null;

    const prevEntry = this.undoStack.pop()!;
    const prevText = this.undoTopText;

    if (this.undoStack.length > 0) {
      const newTop = this.undoStack[this.undoStack.length - 1];
      const patch = newTop.patchFromNext;
      if (patch) {
        this.undoTopText = applyPatch(prevText, patch);
        this.undoPatchChars -= patch.insertText.length;
        newTop.patchFromNext = null;
      } else {
        this.undoTopText = prevText;
      }
    } else {
      this.undoTopText = null;
      this.undoPatchChars = 0;
    }

    this.pushToRedoStack(currentState);
    return materializeStep(prevText, prevEntry);
  }

  public redo(currentState: UndoStep): UndoStep | null {
    if (this.redoStack.length === 0 || this.redoTopText === null) return null;

    const nextEntry = this.redoStack.pop()!;
    const nextText = this.redoTopText;

    if (this.redoStack.length > 0) {
      const newTop = this.redoStack[this.redoStack.length - 1];
      const patch = newTop.patchFromNext;
      if (patch) {
        this.redoTopText = applyPatch(nextText, patch);
        this.redoPatchChars -= patch.insertText.length;
        newTop.patchFromNext = null;
      } else {
        this.redoTopText = nextText;
      }
    } else {
      this.redoTopText = null;
      this.redoPatchChars = 0;
    }

    this.pushToUndoStack(currentState);
    return materializeStep(nextText, nextEntry);
  }

  public clear(): void {
    this.undoStack = [];
    this.undoTopText = null;
    this.undoPatchChars = 0;
    this.redoStack = [];
    this.redoTopText = null;
    this.redoPatchChars = 0;
  }
}
