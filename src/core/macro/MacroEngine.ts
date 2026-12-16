import type { TextBuffer } from '../buffer/TextBuffer';
import type { Position, SelectionRange } from '../buffer/types';
import type { BookmarkManager } from '../navigation/BookmarkManager';

export interface MacroContext {
  buffer: TextBuffer;
  cursor: Position;
  selection: SelectionRange | null;
  bookmarkManager: BookmarkManager;
  setCursor: (pos: Position) => void;
  setSelection: (sel: SelectionRange | null) => void;
  triggerChange: () => void;
  undo?: () => void;
  redo?: () => void;
}

export interface MacroExecutionOptions {
  timeoutMs?: number;
  maxOps?: number;
  maxTextPerOp?: number;
  maxTotalInsertedChars?: number;
}

export type MacroOp =
  | { type: 'InsText'; text: string }
  | { type: 'Delete' }
  | { type: 'DeleteBack' }
  | { type: 'Down' }
  | { type: 'Up' }
  | { type: 'Left' }
  | { type: 'Right' }
  | { type: 'GoLineTop' }
  | { type: 'GoLineEnd' }
  | { type: 'GoFileTop' }
  | { type: 'GoFileEnd' }
  | { type: 'BookmarkSet' }
  | { type: 'BookmarkNext' }
  | { type: 'BookmarkPrev' }
  | { type: 'SelectAll' }
  | { type: 'Jump'; line: number; col: number }
  | { type: 'Undo' }
  | { type: 'Redo' };

export const DEFAULT_MACRO_TIMEOUT_MS = 5000;
export const DEFAULT_MAX_MACRO_OPS = 10000;
export const MAX_MACRO_SCRIPT_LENGTH = 200_000;
export const MAX_MACRO_TEXT_PER_OP = 100_000;
export const MAX_MACRO_TOTAL_INSERTED_CHARS = 1_000_000;

const ZERO_ARG_COMMANDS = new Set<string>([
  'Delete',
  'DeleteBack',
  'Down',
  'Up',
  'Left',
  'Right',
  'GoLineTop',
  'GoLineEnd',
  'GoFileTop',
  'GoFileEnd',
  'BookmarkSet',
  'BookmarkNext',
  'BookmarkPrev',
  'SelectAll',
  'Undo',
  'Redo',
]);

/**
 * 単純な JS 文字列リテラル ("..." または '...') を安全にパースする
 */
function parseStringLiteral(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed.length < 2) return null;
  const quote = trimmed[0];
  if ((quote !== '"' && quote !== "'") || trimmed[trimmed.length - 1] !== quote) {
    return null;
  }

  let result = '';
  for (let i = 1; i < trimmed.length - 1; i++) {
    const ch = trimmed[i];
    if (ch === '\\') {
      i++;
      if (i >= trimmed.length - 1) return null;
      const esc = trimmed[i];
      switch (esc) {
        case 'n':
          result += '\n';
          break;
        case 'r':
          result += '\r';
          break;
        case 't':
          result += '\t';
          break;
        case '\\':
          result += '\\';
          break;
        case '"':
          result += '"';
          break;
        case "'":
          result += "'";
          break;
        case 'u': {
          const hex = trimmed.slice(i + 1, i + 5);
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) return null;
          result += String.fromCharCode(parseInt(hex, 16));
          i += 4;
          break;
        }
        default:
          result += esc;
          break;
      }
    } else if (ch === quote) {
      // エスケープされていない同種クォートが途中にある（文字列結合等）
      return null;
    } else {
      result += ch;
    }
  }
  return result;
}

/**
 * 制御構文や任意式を含まない純粋なコマンド列 (.mac / Editor.xxx() 列) かどうかを解析する。
 * コマンド列のみであれば eval / Function を一切使わず安全に実行できる。
 */
export function parseSafeCommandMacro(script: string): MacroOp[] | null {
  const lines = script.split(/\r\n|\r|\n/);
  const ops: MacroOp[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('//') || line.startsWith('#')) {
      continue;
    }

    // S_Char(code)
    const charMatch = line.match(/^S_Char\(\s*(\d+)\s*\);?$/i);
    if (charMatch) {
      const code = parseInt(charMatch[1], 10);
      if (code === 13) {
        ops.push({ type: 'InsText', text: '\n' });
        continue;
      }
      if (code === 9) {
        ops.push({ type: 'InsText', text: '\t' });
        continue;
      }
      if (code >= 32 && code <= 0x10ffff) {
        ops.push({ type: 'InsText', text: String.fromCodePoint(code) });
        continue;
      }
      return null;
    }

    // Editor.Cmd(...) / S_Cmd(...) / Cmd(...)
    const callMatch = line.match(/^(?:Editor\.|S_)?([A-Za-z_][A-Za-z0-9_]*)\((.*)\);?$/);
    if (!callMatch) {
      return null;
    }

    const cmd = callMatch[1];
    const argsRaw = callMatch[2].trim();

    if (ZERO_ARG_COMMANDS.has(cmd)) {
      if (argsRaw !== '') return null;
      ops.push({ type: cmd } as MacroOp);
      continue;
    }

    if (cmd === 'InsText') {
      const parsed = parseStringLiteral(argsRaw);
      if (parsed === null) return null;
      ops.push({ type: 'InsText', text: parsed });
      continue;
    }

    if (cmd === 'Jump') {
      const parts = argsRaw.split(',').map((p) => p.trim());
      if (parts.length < 1 || parts.length > 2) return null;
      if (!/^\d+$/.test(parts[0])) return null;
      if (parts.length === 2 && !/^\d+$/.test(parts[1])) return null;
      ops.push({
        type: 'Jump',
        line: parseInt(parts[0], 10),
        col: parts.length === 2 ? parseInt(parts[1], 10) : 1,
      });
      continue;
    }

    // 未対応のコマンドや GetSelectedString 等の戻り値利用を含む場合は JS 実行へフォールバック
    return null;
  }

  return ops;
}

/**
 * サンドボックスから返却された操作ログを厳格に検証する（操作数・単一挿入文字数・総挿入文字数上限を含む）
 */
export function validateMacroOps(
  rawOps: unknown,
  maxOps: number = DEFAULT_MAX_MACRO_OPS,
  maxTextPerOp: number = MAX_MACRO_TEXT_PER_OP,
  maxTotalInsertedChars: number = MAX_MACRO_TOTAL_INSERTED_CHARS
): MacroOp[] {
  if (!Array.isArray(rawOps)) {
    throw new Error('マクロ実行結果が不正です。');
  }
  if (rawOps.length > maxOps) {
    throw new Error(`マクロの操作回数が上限（${maxOps}回）を超えました。`);
  }

  let totalInsertedChars = 0;
  const validated: MacroOp[] = [];
  for (const item of rawOps) {
    if (!item || typeof item !== 'object') {
      throw new Error('不正なマクロ操作が含まれています。');
    }
    const op = item as Record<string, unknown>;
    const type = op.type;
    if (typeof type !== 'string') {
      throw new Error('不正なマクロ操作タイプです。');
    }

    if (ZERO_ARG_COMMANDS.has(type)) {
      validated.push({ type } as MacroOp);
    } else if (type === 'InsText') {
      if (typeof op.text !== 'string') {
        throw new Error('InsText の引数が文字列ではありません。');
      }
      if (op.text.length > maxTextPerOp) {
        throw new Error(`InsText の1回あたり挿入文字数が上限（${maxTextPerOp.toLocaleString()}文字）を超えました。`);
      }
      totalInsertedChars += op.text.length;
      if (totalInsertedChars > maxTotalInsertedChars) {
        throw new Error(`マクロの総挿入文字数が上限（${maxTotalInsertedChars.toLocaleString()}文字）を超えました。`);
      }
      validated.push({ type: 'InsText', text: op.text });
    } else if (type === 'Jump') {
      const line = typeof op.line === 'number' && Number.isFinite(op.line) ? Math.floor(op.line) : 1;
      const col = typeof op.col === 'number' && Number.isFinite(op.col) ? Math.floor(op.col) : 1;
      validated.push({ type: 'Jump', line, col });
    } else {
      throw new Error(`許可されていないマクロ操作です: ${type}`);
    }
  }
  return validated;
}

/**
 * 検証済みの MacroOp 列をホスト側の MacroContext へ適用する。
 * 大量操作時の再描画嵐を防ぐため、UIコールバック (setCursor / setSelection / triggerChange) はバッチ化して末尾で反映する。
 */
export function replayMacroOps(ops: MacroOp[], context: MacroContext): void {
  const { buffer, bookmarkManager, setCursor, setSelection, triggerChange } = context;

  let cursorDirty = false;
  let selectionDirty = false;
  let contentDirty = false;

  const flushUiState = () => {
    if (selectionDirty) {
      setSelection(context.selection);
      selectionDirty = false;
    }
    if (cursorDirty) {
      setCursor(context.cursor);
      cursorDirty = false;
    }
    if (contentDirty) {
      triggerChange();
      contentDirty = false;
    }
  };

  for (const op of ops) {
    switch (op.type) {
      case 'InsText': {
        if (context.selection) {
          buffer.deleteRange(context.selection);
          context.selection = null;
          selectionDirty = true;
        }
        const newPos = buffer.insert(context.cursor, op.text);
        context.cursor = newPos;
        cursorDirty = true;
        contentDirty = true;
        break;
      }
      case 'Delete': {
        const curLine = buffer.getLine(context.cursor.line);
        if (context.cursor.column < curLine.length) {
          buffer.deleteRange({
            start: context.cursor,
            end: { line: context.cursor.line, column: context.cursor.column + 1 },
            isBoxSelect: false,
          });
          contentDirty = true;
        }
        break;
      }
      case 'DeleteBack': {
        if (context.cursor.column > 0) {
          buffer.deleteRange({
            start: { line: context.cursor.line, column: context.cursor.column - 1 },
            end: context.cursor,
            isBoxSelect: false,
          });
          context.cursor = { line: context.cursor.line, column: context.cursor.column - 1 };
          cursorDirty = true;
          contentDirty = true;
        }
        break;
      }
      case 'Down': {
        const nextLine = Math.min(buffer.getLineCount() - 1, context.cursor.line + 1);
        context.cursor = { line: nextLine, column: context.cursor.column };
        cursorDirty = true;
        break;
      }
      case 'Up': {
        const prevLine = Math.max(0, context.cursor.line - 1);
        context.cursor = { line: prevLine, column: context.cursor.column };
        cursorDirty = true;
        break;
      }
      case 'Left': {
        const prevCol = Math.max(0, context.cursor.column - 1);
        context.cursor = { line: context.cursor.line, column: prevCol };
        cursorDirty = true;
        break;
      }
      case 'Right': {
        const lineLen = buffer.getLine(context.cursor.line).length;
        const nextCol = Math.min(lineLen, context.cursor.column + 1);
        context.cursor = { line: context.cursor.line, column: nextCol };
        cursorDirty = true;
        break;
      }
      case 'GoLineTop': {
        context.cursor = { line: context.cursor.line, column: 0 };
        cursorDirty = true;
        break;
      }
      case 'GoLineEnd': {
        const lineLen = buffer.getLine(context.cursor.line).length;
        context.cursor = { line: context.cursor.line, column: lineLen };
        cursorDirty = true;
        break;
      }
      case 'GoFileTop': {
        context.cursor = { line: 0, column: 0 };
        cursorDirty = true;
        break;
      }
      case 'GoFileEnd': {
        const total = buffer.getLineCount();
        const lastLineLen = buffer.getLine(total - 1).length;
        context.cursor = { line: total - 1, column: lastLineLen };
        cursorDirty = true;
        break;
      }
      case 'BookmarkSet': {
        bookmarkManager.toggle(context.cursor.line);
        contentDirty = true;
        break;
      }
      case 'BookmarkNext': {
        const next = bookmarkManager.getNext(context.cursor.line, buffer.getLineCount());
        if (next !== null) {
          context.cursor = { line: next, column: 0 };
          cursorDirty = true;
        }
        break;
      }
      case 'BookmarkPrev': {
        const prev = bookmarkManager.getPrev(context.cursor.line);
        if (prev !== null) {
          context.cursor = { line: prev, column: 0 };
          cursorDirty = true;
        }
        break;
      }
      case 'SelectAll': {
        const total = buffer.getLineCount();
        const lastLen = buffer.getLine(total - 1).length;
        const sel: SelectionRange = {
          start: { line: 0, column: 0 },
          end: { line: total - 1, column: lastLen },
          isBoxSelect: false,
        };
        context.selection = sel;
        selectionDirty = true;
        break;
      }
      case 'Jump': {
        const targetLine = Math.max(0, Math.min(buffer.getLineCount() - 1, op.line - 1));
        const lineLen = buffer.getLine(targetLine).length;
        const targetCol = Math.max(0, Math.min(lineLen, op.col - 1));
        context.cursor = { line: targetLine, column: targetCol };
        cursorDirty = true;
        break;
      }
      case 'Undo': {
        flushUiState();
        context.undo?.();
        break;
      }
      case 'Redo': {
        flushUiState();
        context.redo?.();
        break;
      }
    }
  }

  flushUiState();
}

/**
 * サンドボックス Worker 内で実行するスクリプト本体を生成する。
 * - Worker は opaque (null) origin の sandbox="allow-scripts" iframe 内から起動され、
 *   localStorage / document / window へは物理的にアクセスできない。
 * - 加えて CSP (default-src 'none'; connect-src 'none') により外部通信も遮断される。
 * - さらに Worker 内のネットワーク・ストレージ系グローバルも削除する（多層防御）。
 */
export function buildMacroWorkerSource(): string {
  return `
"use strict";
(function () {
  var globalsToDisable = [
    'fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'importScripts',
    'indexedDB', 'caches', 'BroadcastChannel', 'Worker', 'SharedWorker',
    'MessageChannel', 'localStorage', 'sessionStorage'
  ];
  var targets = [self];
  var proto = Object.getPrototypeOf(self);
  while (proto && proto !== Object.prototype) {
    targets.push(proto);
    proto = Object.getPrototypeOf(proto);
  }
  for (var t = 0; t < targets.length; t++) {
    for (var g = 0; g < globalsToDisable.length; g++) {
      try {
        delete targets[t][globalsToDisable[g]];
      } catch (_e) {
        try {
          Object.defineProperty(targets[t], globalsToDisable[g], {
            value: undefined,
            writable: false,
            configurable: false
          });
        } catch (_e2) {}
      }
    }
  }

  function createVirtualEditor(snapshot, maxOps, maxTextPerOp, maxTotalInsertedChars) {
    var lines = Array.isArray(snapshot.lines) && snapshot.lines.length > 0 ? snapshot.lines.slice() : [''];
    var cursor = { line: snapshot.cursor.line || 0, column: snapshot.cursor.column || 0 };
    var selection = snapshot.selection ? {
      start: { line: snapshot.selection.start.line, column: snapshot.selection.start.column },
      end: { line: snapshot.selection.end.line, column: snapshot.selection.end.column },
      isBoxSelect: Boolean(snapshot.selection.isBoxSelect)
    } : null;
    var bookmarks = new Set(Array.isArray(snapshot.bookmarks) ? snapshot.bookmarks : []);
    var ops = [];
    var totalInsertedChars = 0;

    function pushOp(op) {
      if (ops.length >= maxOps) {
        throw new Error('マクロの操作回数が上限（' + maxOps + '回）を超えました。');
      }
      ops.push(op);
    }

    function normalizeRange(sel) {
      var s = sel.start;
      var e = sel.end;
      if (s.line > e.line || (s.line === e.line && s.column > e.column)) {
        return { start: e, end: s };
      }
      return { start: s, end: e };
    }

    function deleteSelectionLocal() {
      if (!selection) return;
      var r = normalizeRange(selection);
      var sLine = Math.max(0, Math.min(lines.length - 1, r.start.line));
      var eLine = Math.max(0, Math.min(lines.length - 1, r.end.line));
      var prefix = lines[sLine].slice(0, r.start.column);
      var suffix = lines[eLine].slice(r.end.column);
      lines.splice(sLine, eLine - sLine + 1, prefix + suffix);
      cursor = { line: sLine, column: prefix.length };
      selection = null;
    }

    function insertTextLocal(text) {
      var str = String(text);
      var parts = str.split(/\\r\\n|\\r|\\n/);
      var curLine = lines[cursor.line] || '';
      var before = curLine.slice(0, cursor.column);
      var after = curLine.slice(cursor.column);
      if (parts.length === 1) {
        lines[cursor.line] = before + parts[0] + after;
        cursor = { line: cursor.line, column: before.length + parts[0].length };
      } else {
        var newLines = [before + parts[0]];
        for (var i = 1; i < parts.length - 1; i++) {
          newLines.push(parts[i]);
        }
        var lastPart = parts[parts.length - 1];
        newLines.push(lastPart + after);
        lines.splice(cursor.line, 1, ...newLines);
        cursor = { line: cursor.line + parts.length - 1, column: lastPart.length };
      }
    }

    var Editor = Object.freeze({
      InsText: function (text) {
        var str = String(text === undefined || text === null ? '' : text);
        if (str.length > maxTextPerOp) {
          throw new Error('InsText の1回あたり挿入文字数が上限（' + maxTextPerOp + '文字）を超えました。');
        }
        totalInsertedChars += str.length;
        if (totalInsertedChars > maxTotalInsertedChars) {
          throw new Error('マクロの総挿入文字数が上限（' + maxTotalInsertedChars + '文字）を超えました。');
        }
        if (selection) deleteSelectionLocal();
        insertTextLocal(str);
        pushOp({ type: 'InsText', text: str });
      },
      Delete: function () {
        var cur = lines[cursor.line] || '';
        if (cursor.column < cur.length) {
          lines[cursor.line] = cur.slice(0, cursor.column) + cur.slice(cursor.column + 1);
        }
        pushOp({ type: 'Delete' });
      },
      DeleteBack: function () {
        if (cursor.column > 0) {
          var cur = lines[cursor.line] || '';
          lines[cursor.line] = cur.slice(0, cursor.column - 1) + cur.slice(cursor.column);
          cursor = { line: cursor.line, column: cursor.column - 1 };
        }
        pushOp({ type: 'DeleteBack' });
      },
      Down: function () {
        cursor = { line: Math.min(lines.length - 1, cursor.line + 1), column: cursor.column };
        pushOp({ type: 'Down' });
      },
      Up: function () {
        cursor = { line: Math.max(0, cursor.line - 1), column: cursor.column };
        pushOp({ type: 'Up' });
      },
      Left: function () {
        cursor = { line: cursor.line, column: Math.max(0, cursor.column - 1) };
        pushOp({ type: 'Left' });
      },
      Right: function () {
        var len = (lines[cursor.line] || '').length;
        cursor = { line: cursor.line, column: Math.min(len, cursor.column + 1) };
        pushOp({ type: 'Right' });
      },
      GoLineTop: function () {
        cursor = { line: cursor.line, column: 0 };
        pushOp({ type: 'GoLineTop' });
      },
      GoLineEnd: function () {
        var len = (lines[cursor.line] || '').length;
        cursor = { line: cursor.line, column: len };
        pushOp({ type: 'GoLineEnd' });
      },
      GoFileTop: function () {
        cursor = { line: 0, column: 0 };
        pushOp({ type: 'GoFileTop' });
      },
      GoFileEnd: function () {
        var lastIdx = lines.length - 1;
        cursor = { line: lastIdx, column: (lines[lastIdx] || '').length };
        pushOp({ type: 'GoFileEnd' });
      },
      BookmarkSet: function () {
        if (bookmarks.has(cursor.line)) bookmarks.delete(cursor.line);
        else bookmarks.add(cursor.line);
        pushOp({ type: 'BookmarkSet' });
      },
      BookmarkNext: function () {
        var sorted = Array.from(bookmarks).sort(function (a, b) { return a - b; });
        var next = sorted.find(function (l) { return l > cursor.line; });
        if (next === undefined && sorted.length > 0) next = sorted[0];
        if (next !== undefined) cursor = { line: next, column: 0 };
        pushOp({ type: 'BookmarkNext' });
      },
      BookmarkPrev: function () {
        var sorted = Array.from(bookmarks).sort(function (a, b) { return b - a; });
        var prev = sorted.find(function (l) { return l < cursor.line; });
        if (prev === undefined && sorted.length > 0) prev = sorted[0];
        if (prev !== undefined) cursor = { line: prev, column: 0 };
        pushOp({ type: 'BookmarkPrev' });
      },
      SelectAll: function () {
        var lastIdx = lines.length - 1;
        selection = {
          start: { line: 0, column: 0 },
          end: { line: lastIdx, column: (lines[lastIdx] || '').length },
          isBoxSelect: false
        };
        pushOp({ type: 'SelectAll' });
      },
      GetSelectedString: function () {
        if (!selection) return '';
        var r = normalizeRange(selection);
        var sLine = Math.max(0, Math.min(lines.length - 1, r.start.line));
        var eLine = Math.max(0, Math.min(lines.length - 1, r.end.line));
        if (sLine === eLine) {
          return (lines[sLine] || '').slice(r.start.column, r.end.column);
        }
        var res = [(lines[sLine] || '').slice(r.start.column)];
        for (var l = sLine + 1; l < eLine; l++) {
          res.push(lines[l] || '');
        }
        res.push((lines[eLine] || '').slice(0, r.end.column));
        return res.join('\\n');
      },
      GetLineData: function (line) {
        var idx = Math.floor(Number(line)) - 1;
        if (idx < 0 || idx >= lines.length) return '';
        return lines[idx] || '';
      },
      GetLineCount: function () {
        return lines.length;
      },
      Jump: function (line, col) {
        var l = Number.isFinite(Number(line)) ? Math.floor(Number(line)) : 1;
        var c = Number.isFinite(Number(col)) ? Math.floor(Number(col)) : 1;
        var targetLine = Math.max(0, Math.min(lines.length - 1, l - 1));
        var len = (lines[targetLine] || '').length;
        var targetCol = Math.max(0, Math.min(len, c - 1));
        cursor = { line: targetLine, column: targetCol };
        pushOp({ type: 'Jump', line: l, col: c });
      },
      Undo: function () {
        pushOp({ type: 'Undo' });
      },
      Redo: function () {
        pushOp({ type: 'Redo' });
      }
    });

    return { Editor: Editor, ops: ops };
  }

  self.onmessage = function (ev) {
    var payload = ev.data || {};
    try {
      var env = createVirtualEditor(
        payload.snapshot,
        payload.maxOps || 10000,
        payload.maxTextPerOp || 100000,
        payload.maxTotalInsertedChars || 1000000
      );
      var Editor = env.Editor;
      var runner = new Function(
        'Editor',
        'S_InsText', 'InsText',
        'S_Delete', 'Delete',
        'S_DeleteBack', 'DeleteBack',
        'S_Down', 'Down',
        'S_Up', 'Up',
        'S_Left', 'Left',
        'S_Right', 'Right',
        'S_GoLineTop', 'GoLineTop',
        'S_GoLineEnd', 'GoLineEnd',
        'S_GoFileTop', 'GoFileTop',
        'S_GoFileEnd', 'GoFileEnd',
        'S_SelectAll', 'SelectAll',
        'S_BookmarkSet', 'BookmarkSet',
        'S_BookmarkNext', 'BookmarkNext',
        'S_BookmarkPrev', 'BookmarkPrev',
        'S_Jump', 'Jump',
        'S_Undo', 'Undo',
        'S_Redo', 'Redo',
        '"use strict";\\n' + String(payload.script || '')
      );
      runner(
        Editor,
        Editor.InsText, Editor.InsText,
        Editor.Delete, Editor.Delete,
        Editor.DeleteBack, Editor.DeleteBack,
        Editor.Down, Editor.Down,
        Editor.Up, Editor.Up,
        Editor.Left, Editor.Left,
        Editor.Right, Editor.Right,
        Editor.GoLineTop, Editor.GoLineTop,
        Editor.GoLineEnd, Editor.GoLineEnd,
        Editor.GoFileTop, Editor.GoFileTop,
        Editor.GoFileEnd, Editor.GoFileEnd,
        Editor.SelectAll, Editor.SelectAll,
        Editor.BookmarkSet, Editor.BookmarkSet,
        Editor.BookmarkNext, Editor.BookmarkNext,
        Editor.BookmarkPrev, Editor.BookmarkPrev,
        Editor.Jump, Editor.Jump,
        Editor.Undo, Editor.Undo,
        Editor.Redo, Editor.Redo
      );
      self.postMessage({ ok: true, ops: env.ops });
    } catch (err) {
      self.postMessage({ ok: false, error: err && err.message ? String(err.message) : String(err) });
    }
  };
})();
`;
}

/**
 * opaque (null) origin の sandbox="allow-scripts" iframe 用 HTML を生成する。
 * CSP で connect-src 'none' / default-src 'none' を強制し、内部で Web Worker を起動して実行する。
 */
export function buildMacroSandboxIframeHtml(token: string): string {
  const workerSrcJson = JSON.stringify(buildMacroWorkerSource()).replace(/<\/script/gi, '<\\/script');
  const tokenJson = JSON.stringify(token);

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; worker-src blob:; connect-src 'none'; img-src 'none'; style-src 'none'; font-src 'none'; media-src 'none'; frame-src 'none';">
</head>
<body>
<script>
"use strict";
(function () {
  var TOKEN = ${tokenJson};
  var WORKER_SRC = ${workerSrcJson};
  var activeWorker = null;

  window.addEventListener('message', function (ev) {
    var data = ev.data;
    if (!data || data.token !== TOKEN || data.kind !== 'run') return;

    try {
      var blob = new Blob([WORKER_SRC], { type: 'application/javascript' });
      var url = URL.createObjectURL(blob);
      var worker = new Worker(url);
      activeWorker = worker;

      worker.onmessage = function (wEv) {
        URL.revokeObjectURL(url);
        worker.terminate();
        activeWorker = null;
        parent.postMessage({ token: TOKEN, ok: Boolean(wEv.data && wEv.data.ok), ops: wEv.data && wEv.data.ops, error: wEv.data && wEv.data.error }, '*');
      };
      worker.onerror = function (wErr) {
        URL.revokeObjectURL(url);
        worker.terminate();
        activeWorker = null;
        parent.postMessage({ token: TOKEN, ok: false, error: wErr && wErr.message ? String(wErr.message) : 'Worker execution error' }, '*');
      };

      worker.postMessage({
        script: data.script,
        snapshot: data.snapshot,
        maxOps: data.maxOps,
        maxTextPerOp: data.maxTextPerOp,
        maxTotalInsertedChars: data.maxTotalInsertedChars
      });
    } catch (err) {
      if (activeWorker) {
        try { activeWorker.terminate(); } catch (_e) {}
        activeWorker = null;
      }
      parent.postMessage({ token: TOKEN, ok: false, error: 'サンドボックスWorkerの起動に失敗しました: ' + (err && err.message ? err.message : String(err)) }, '*');
    }
  });

  parent.postMessage({ token: TOKEN, kind: 'ready' }, '*');
})();
</script>
</body>
</html>`;
}

export class MacroEngine {
  /**
   * サクラエディタのマクロ (.mac または .js) を安全に隔離実行する。
   * - 純粋なコマンド列 (.mac 等) は eval / Function を使わず直接解釈実行する。
   * - 任意の JavaScript 構文を含むマクロは、opaque (null) origin の sandbox iframe +
   *   CSP (connect-src 'none') + Web Worker 内でタイムアウト付き隔離実行し、
   *   検証済みの Editor 操作のみをホストへ反映する。
   */
  public static async executeMacro(
    scriptText: string,
    context: MacroContext,
    options: MacroExecutionOptions = {}
  ): Promise<void> {
    if (scriptText.length > MAX_MACRO_SCRIPT_LENGTH) {
      throw new Error(`マクロスクリプトのサイズが上限（${MAX_MACRO_SCRIPT_LENGTH.toLocaleString()}文字）を超えています。`);
    }

    const maxOps = options.maxOps ?? DEFAULT_MAX_MACRO_OPS;
    const timeoutMs = options.timeoutMs ?? DEFAULT_MACRO_TIMEOUT_MS;
    const maxTextPerOp = options.maxTextPerOp ?? MAX_MACRO_TEXT_PER_OP;
    const maxTotalInsertedChars = options.maxTotalInsertedChars ?? MAX_MACRO_TOTAL_INSERTED_CHARS;

    // 1. 純粋なコマンド列なら eval / Function なしで安全に実行
    const safeOps = parseSafeCommandMacro(scriptText);
    if (safeOps !== null) {
      const validated = validateMacroOps(safeOps, maxOps, maxTextPerOp, maxTotalInsertedChars);
      replayMacroOps(validated, context);
      return;
    }

    // 2. 任意 JS 構文を含む場合は隔離サンドボックス（opaque-origin iframe + CSP + Worker）で実行
    const normalizedScript = MacroEngine.normalizeMacroScript(scriptText);
    const ops = await MacroEngine.executeInIsolatedSandbox(
      normalizedScript,
      context,
      timeoutMs,
      maxOps,
      maxTextPerOp,
      maxTotalInsertedChars
    );
    const validated = validateMacroOps(ops, maxOps, maxTextPerOp, maxTotalInsertedChars);
    replayMacroOps(validated, context);
  }

  /**
   * スクリプトがコマンド列のみか、任意 JavaScript 構文を含むかを判定
   */
  public static isCommandOnlyMacro(scriptText: string): boolean {
    return parseSafeCommandMacro(scriptText) !== null;
  }

  private static createSnapshot(context: MacroContext) {
    const lineCount = context.buffer.getLineCount();
    const lines: string[] = [];
    for (let i = 0; i < lineCount; i++) {
      lines.push(context.buffer.getLine(i));
    }
    return {
      lines,
      cursor: { ...context.cursor },
      selection: context.selection
        ? {
            start: { ...context.selection.start },
            end: { ...context.selection.end },
            isBoxSelect: context.selection.isBoxSelect,
          }
        : null,
      bookmarks: context.bookmarkManager.getBookmarkedLines(),
    };
  }

  private static executeInIsolatedSandbox(
    normalizedScript: string,
    context: MacroContext,
    timeoutMs: number,
    maxOps: number,
    maxTextPerOp: number,
    maxTotalInsertedChars: number
  ): Promise<unknown> {
    if (typeof document === 'undefined' || typeof window === 'undefined') {
      throw new Error(
        'JavaScript 構文を含むマクロの実行にはブラウザの隔離サンドボックス環境（iframe + Web Worker）が必要です。'
      );
    }

    const snapshot = MacroEngine.createSnapshot(context);
    const token =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `macro-${Date.now()}-${Math.random().toString(36).slice(2)}`;

    return new Promise((resolve, reject) => {
      const iframe = document.createElement('iframe');
      // allow-same-origin を意図的に付与せず opaque (null) origin に隔離する
      iframe.setAttribute('sandbox', 'allow-scripts');
      iframe.style.display = 'none';
      iframe.setAttribute('aria-hidden', 'true');

      let settled = false;
      const cleanup = () => {
        window.removeEventListener('message', onMessage);
        clearTimeout(timer);
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
      };

      const finishResolve = (ops: unknown) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(ops);
      };

      const finishReject = (err: Error) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(err);
      };

      const timer = setTimeout(() => {
        finishReject(
          new Error(`マクロの実行がタイムアウトしました（${Math.round(timeoutMs / 1000)}秒）。無限ループ等の可能性があります。`)
        );
      }, timeoutMs);

      const onMessage = (ev: MessageEvent) => {
        if (ev.source !== iframe.contentWindow) return;
        const data = ev.data;
        if (!data || data.token !== token) return;

        if (data.kind === 'ready') {
          iframe.contentWindow?.postMessage(
            {
              token,
              kind: 'run',
              script: normalizedScript,
              snapshot,
              maxOps,
              maxTextPerOp,
              maxTotalInsertedChars,
            },
            '*'
          );
          return;
        }

        if (data.ok) {
          finishResolve(data.ops);
        } else {
          finishReject(new Error(data.error || 'マクロ実行中にエラーが発生しました。'));
        }
      };

      window.addEventListener('message', onMessage);
      iframe.srcdoc = buildMacroSandboxIframeHtml(token);
      document.body.appendChild(iframe);
    });
  }

  /**
   * サクラエディタの .mac 形式の記述を JavaScript 形式に変換
   */
  public static normalizeMacroScript(script: string): string {
    const lines = script.split(/\r\n|\r|\n/);
    const convertedLines: string[] = [];

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('//') || line.startsWith('#')) {
        continue;
      }

      // S_Char(13) 等の改行マクロ
      if (/^S_Char\(13\)/i.test(line)) {
        convertedLines.push('Editor.InsText("\\n");');
        continue;
      }
      if (/^S_Char\(9\)/i.test(line)) {
        convertedLines.push('Editor.InsText("\\t");');
        continue;
      }

      // S_ で始まるコマンドを Editor.xxx 呼び出しに変換
      if (/^S_([a-zA-Z0-9_]+)\((.*)\);?$/.test(line)) {
        convertedLines.push(line.replace(/^S_/, 'Editor.') + (line.endsWith(';') ? '' : ';'));
      } else {
        convertedLines.push(line);
      }
    }

    return convertedLines.join('\n');
  }
}

/**
 * キーボードマクロレコーダー (Ctrl+Shift+M / Ctrl+Shift+L)
 */
export class MacroRecorder {
  private isRecording: boolean = false;
  private recordedCommands: string[] = [];

  public start(): void {
    this.isRecording = true;
    this.recordedCommands = [];
  }

  public stop(): string {
    this.isRecording = false;
    return this.getMacroScript();
  }

  public getIsRecording(): boolean {
    return this.isRecording;
  }

  public record(command: string): void {
    if (!this.isRecording) return;
    this.recordedCommands.push(command);
  }

  public getMacroScript(): string {
    return this.recordedCommands.join('\r\n');
  }

  public hasRecorded(): boolean {
    return this.recordedCommands.length > 0;
  }
}
