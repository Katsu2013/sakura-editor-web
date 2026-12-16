import { describe, it, expect, vi } from 'vitest';
import {
  MacroEngine,
  MacroRecorder,
  buildMacroSandboxIframeHtml,
  buildMacroWorkerSource,
  parseSafeCommandMacro,
  replayMacroOps,
  validateMacroOps,
  type MacroContext,
} from '../MacroEngine';
import { TextBuffer } from '../../buffer/TextBuffer';
import { BookmarkManager } from '../../navigation/BookmarkManager';

describe('MacroRecorder', () => {
  it('records commands correctly during recording session', () => {
    const recorder = new MacroRecorder();
    expect(recorder.getIsRecording()).toBe(false);
    expect(recorder.hasRecorded()).toBe(false);

    recorder.record('Editor.Down();');
    expect(recorder.hasRecorded()).toBe(false);

    recorder.start();
    expect(recorder.getIsRecording()).toBe(true);

    recorder.record('Editor.InsText("Hello");');
    recorder.record('Editor.Down();');
    recorder.record('Editor.GoLineEnd();');

    expect(recorder.hasRecorded()).toBe(true);

    const script = recorder.stop();
    expect(recorder.getIsRecording()).toBe(false);
    expect(script).toBe('Editor.InsText("Hello");\r\nEditor.Down();\r\nEditor.GoLineEnd();');
  });
});

describe('MacroEngine', () => {
  it('executes command-only text insertion, deletion, and cursor navigation without Function/eval', async () => {
    const buffer = new TextBuffer('Line1\nLine2\nLine3');
    const bookmarkManager = new BookmarkManager();
    const setCursor = vi.fn();
    const setSelection = vi.fn();
    const triggerChange = vi.fn();

    const context: MacroContext = {
      buffer,
      cursor: { line: 0, column: 5 },
      selection: null,
      bookmarkManager,
      setCursor,
      setSelection,
      triggerChange,
    };

    const macroScript = `
      Editor.InsText(" appended");
      Editor.Down();
      Editor.GoFileEnd();
    `;

    expect(MacroEngine.isCommandOnlyMacro(macroScript)).toBe(true);
    await MacroEngine.executeMacro(macroScript, context);

    expect(buffer.getLine(0)).toBe('Line1 appended');
    expect(triggerChange).toHaveBeenCalled();
    expect(setCursor).toHaveBeenCalledWith({ line: 2, column: 5 });
  });

  it('supports S_ prefixed sakura editor macro format including S_Char', async () => {
    const buffer = new TextBuffer('Initial');
    const bookmarkManager = new BookmarkManager();
    const setCursor = vi.fn();
    const setSelection = vi.fn();
    const triggerChange = vi.fn();

    const context: MacroContext = {
      buffer,
      cursor: { line: 0, column: 7 },
      selection: null,
      bookmarkManager,
      setCursor,
      setSelection,
      triggerChange,
    };

    const macroScript = `
      S_InsText(" Text");
      S_Char(13);
      S_InsText("NextLine");
      S_GoFileTop();
    `;

    await MacroEngine.executeMacro(macroScript, context);

    expect(buffer.getLine(0)).toBe('Initial Text');
    expect(buffer.getLine(1)).toBe('NextLine');
    expect(setCursor).toHaveBeenCalledWith({ line: 0, column: 0 });
  });

  it('supports undo and redo macro commands', async () => {
    const buffer = new TextBuffer('Sample');
    const bookmarkManager = new BookmarkManager();
    const setCursor = vi.fn();
    const setSelection = vi.fn();
    const triggerChange = vi.fn();
    const undo = vi.fn();
    const redo = vi.fn();

    const context: MacroContext = {
      buffer,
      cursor: { line: 0, column: 0 },
      selection: null,
      bookmarkManager,
      setCursor,
      setSelection,
      triggerChange,
      undo,
      redo,
    };

    const macroScript = `
      Editor.Undo();
      Editor.Redo();
    `;

    await MacroEngine.executeMacro(macroScript, context);

    expect(undo).toHaveBeenCalledTimes(1);
    expect(redo).toHaveBeenCalledTimes(1);
  });

  it('routes arbitrary JS scripts away from command-only parser', () => {
    expect(parseSafeCommandMacro('for (let i = 0; i < 3; i++) { Editor.InsText(String(i)); }')).toBeNull();
    expect(parseSafeCommandMacro('(function(){}).constructor("return localStorage")()')).toBeNull();
  });

  it('validates sandbox ops strictly and rejects disallowed, oversized, or excessive ops', () => {
    expect(() => validateMacroOps([{ type: 'EvalCode' }])).toThrow();
    expect(() => validateMacroOps([{ type: 'InsText', text: 123 }])).toThrow();
    expect(() =>
      validateMacroOps(
        Array.from({ length: 5 }, () => ({ type: 'Down' })),
        3
      )
    ).toThrow();
    // 1回あたり挿入文字数上限
    expect(() =>
      validateMacroOps([{ type: 'InsText', text: 'a'.repeat(50) }], 100, 20, 1000)
    ).toThrow();
    // 総挿入文字数上限
    expect(() =>
      validateMacroOps(
        [
          { type: 'InsText', text: 'a'.repeat(15) },
          { type: 'InsText', text: 'b'.repeat(15) },
        ],
        100,
        20,
        25
      )
    ).toThrow();
  });

  it('batches UI callbacks during replayMacroOps to avoid per-op re-render storms', () => {
    const buffer = new TextBuffer('');
    const setCursor = vi.fn();
    const setSelection = vi.fn();
    const triggerChange = vi.fn();
    const context: MacroContext = {
      buffer,
      cursor: { line: 0, column: 0 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      setCursor,
      setSelection,
      triggerChange,
    };

    const ops = Array.from({ length: 50 }, () => ({ type: 'InsText' as const, text: 'a' }));
    replayMacroOps(ops, context);

    expect(buffer.getLine(0)).toBe('a'.repeat(50));
    expect(triggerChange).toHaveBeenCalledTimes(1);
    expect(setCursor).toHaveBeenCalledTimes(1);
    expect(setCursor).toHaveBeenCalledWith({ line: 0, column: 50 });
  });

  it('builds sandbox iframe HTML with strict CSP and without allow-same-origin', () => {
    const html = buildMacroSandboxIframeHtml('test-token');
    expect(html).toContain("default-src 'none'");
    expect(html).toContain("connect-src 'none'");
    expect(html).not.toContain('allow-same-origin');
  });

  it('executes JS loops and query APIs inside worker source while stripping fetch/localStorage/indexedDB', () => {
    const workerSrc = buildMacroWorkerSource();
    const posted: any[] = [];
    const proto: Record<string, any> = {
      indexedDB: { open: () => 'SECRET' },
      XMLHttpRequest: function () {},
    };
    const fakeSelf: Record<string, any> = Object.create(proto);
    fakeSelf.fetch = () => 'SHOULD_BE_REMOVED';
    fakeSelf.localStorage = { getItem: () => 'SECRET' };
    fakeSelf.WebSocket = function () {};
    fakeSelf.postMessage = (msg: any) => posted.push(msg);

    // テスト専用の偽 self スコープで Worker 初期化コードを実行
    const initWorker = new Function('self', workerSrc);
    initWorker(fakeSelf);

    // 危険なグローバルが self およびプロトタイプから確実に除去されていること
    expect(fakeSelf.fetch).toBeUndefined();
    expect(fakeSelf.localStorage).toBeUndefined();
    expect(fakeSelf.indexedDB).toBeUndefined();
    expect(fakeSelf.XMLHttpRequest).toBeUndefined();
    expect(fakeSelf.WebSocket).toBeUndefined();
    expect(proto.indexedDB).toBeUndefined();
    expect(proto.XMLHttpRequest).toBeUndefined();

    // 1. JS ループ + GetLineCount / GetLineData / GetSelectedString が動作すること
    fakeSelf.onmessage({
      data: {
        script: `
          const sel = Editor.GetSelectedString();
          const count = Editor.GetLineCount();
          Editor.GoFileEnd();
          Editor.InsText("\\n" + sel + ":" + count + ":" + Editor.GetLineData(1));
        `,
        snapshot: {
          lines: ['Alpha', 'Beta'],
          cursor: { line: 0, column: 0 },
          selection: { start: { line: 0, column: 0 }, end: { line: 0, column: 5 }, isBoxSelect: false },
          bookmarks: [],
        },
        maxOps: 100,
      },
    });

    expect(posted[0].ok).toBe(true);
    const buffer = new TextBuffer('Alpha\nBeta');
    const context: MacroContext = {
      buffer,
      cursor: { line: 0, column: 0 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      setCursor: vi.fn(),
      setSelection: vi.fn(),
      triggerChange: vi.fn(),
    };
    replayMacroOps(validateMacroOps(posted[0].ops), context);
    expect(buffer.getLine(2)).toBe('Alpha:2:Alpha');

    // 2. 操作上限を超過する無限ループ相当の操作がエラーで中断されること
    posted.length = 0;
    fakeSelf.onmessage({
      data: {
        script: `
          for (let i = 0; i < 50; i++) {
            Editor.InsText("x");
          }
        `,
        snapshot: {
          lines: [''],
          cursor: { line: 0, column: 0 },
          selection: null,
          bookmarks: [],
        },
        maxOps: 10,
      },
    });

    expect(posted[0].ok).toBe(false);
    expect(posted[0].error).toContain('上限');
  });
});
