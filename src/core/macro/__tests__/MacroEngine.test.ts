import { describe, it, expect, vi } from 'vitest';
import appSrc from '../../../App.tsx?raw';
import {
  MacroEngine,
  MacroRecorder,
  buildMacroSandboxIframeHtml,
  buildMacroWorkerSource,
  formatSakuraMacroString,
  parseSafeCommandMacro,
  MACRO_DIALOG_SAB_BYTES,
  decodeBase64ToText,
  decodeUuencodeToText,
  replayMacroOps,
  resolveMacroFontSizePt,
  validateMacroOps,
  type MacroOp,
  type MacroContext,
} from '../MacroEngine';
import { TextBuffer } from '../../buffer/TextBuffer';
import { BookmarkManager } from '../../navigation/BookmarkManager';

describe('MacroRecorder', () => {
  it('records commands in authentic Sakura Editor .mac format with header and S_ReDraw(0)', () => {
    const recorder = new MacroRecorder();
    expect(recorder.getIsRecording()).toBe(false);
    expect(recorder.hasRecorded()).toBe(false);

    recorder.record('S_Down(0);');
    expect(recorder.hasRecorded()).toBe(false);

    recorder.start();
    expect(recorder.getIsRecording()).toBe(true);

    recorder.record(`S_InsText(${formatSakuraMacroString("Hello'World")});`);
    recorder.record('S_Down(0);');
    recorder.record('S_GoLineEnd(0);');

    expect(recorder.hasRecorded()).toBe(true);

    const script = recorder.stop();
    expect(recorder.getIsRecording()).toBe(false);
    expect(script).toBe(
      "//キーボードマクロのファイル\r\nS_InsText('Hello\\'World');\r\nS_Down(0);\r\nS_GoLineEnd(0);\r\nS_ReDraw(0);"
    );
    expect(MacroEngine.isCommandOnlyMacro(script)).toBe(true);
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

  it('executes real-world Sakura .mac files with (0) dummy args, S_ReDraw, selection, copy/paste, and line join deletion', async () => {
    const buffer = new TextBuffer('abc\r\ndef\r\nghi', 'CRLF');
    const context: MacroContext = {
      buffer,
      cursor: { line: 0, column: 0 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      setCursor: vi.fn(),
      setSelection: vi.fn(),
      triggerChange: vi.fn(),
      lineEnding: 'CRLF',
    };

    const macScript = [
      '//キーボードマクロのファイル',
      'S_Right_Sel(0);',
      'S_Right_Sel(0);',
      'S_Copy(0);',
      'S_GoLineEnd(0);',
      'S_Delete(0);', // EOL(col 3) で次行結合: "abcdef"、カーソルは col 3 のまま
      'S_Paste(0);',  // col 3 に "ab" を貼付 -> "abcabdef"
      'S_Char(0x3042);', // 「あ」 -> "abcabあdef"
      'S_ReDraw(0);',
    ].join('\r\n');

    expect(MacroEngine.isCommandOnlyMacro(macScript)).toBe(true);
    await MacroEngine.executeMacro(macScript, context);
    expect(buffer.getLine(0)).toBe('abcabあdef');
    expect(buffer.getLine(1)).toBe('ghi');
  });

  it('supports authentic Sakura bitflag SearchNext, ReplaceAll, and TextTransform commands', async () => {
    const buffer = new TextBuffer('foo 123\r\nFOO 456\r\nfoo 123', 'CRLF');
    const context: MacroContext = {
      buffer,
      cursor: { line: 0, column: 0 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      setCursor: vi.fn(),
      setSelection: vi.fn(),
      triggerChange: vi.fn(),
      lineEnding: 'CRLF',
    };

    // 0x04 (正規表現) | 0x02 (大小文字区別) = 6
    const macScript = [
      "S_ReplaceAll('foo (\\\\d+)', 'bar-$1', 6);",
      'S_ToUpper(0);',
      'S_SortAsc(0);',
      'S_Merge(0);',
    ].join('\r\n');

    await MacroEngine.executeMacro(macScript, context);
    expect(buffer.getLineCount()).toBe(2);
    expect(buffer.getLine(0)).toBe('BAR-123');
    expect(buffer.getLine(1)).toBe('FOO 456');
  });

  it('exposes authentic Sakura v2.4.3 JS query APIs (GetLineStr, IsTextSelected, ExpandParameter, GetLineCode, GetCharCode) in worker', () => {
    const workerSrc = buildMacroWorkerSource();
    const posted: any[] = [];
    const fakeSelf: Record<string, any> = {
      postMessage: (msg: any) => posted.push(msg),
    };
    new Function('self', workerSrc)(fakeSelf);

    fakeSelf.onmessage({
      data: {
        script: `
          const l0 = Editor.GetLineStr(0);
          const l1 = Editor.GetLineStr(1);
          const selState = Editor.IsTextSelected();
          const info = Editor.ExpandParameter("$f:$y:$x");
          const codes = Editor.GetLineCode() + "," + Editor.GetCharCode();
          Editor.GoFileEnd();
          Editor.InsText("\\n" + selState + "|" + info + "|" + codes + "|" + l0.trim() + "|" + l1.trim());
        `,
        snapshot: {
          lines: ['First', 'Second'],
          cursor: { line: 1, column: 2 },
          selection: { start: { line: 0, column: 0 }, end: { line: 0, column: 5 }, isBoxSelect: false },
          bookmarks: [],
          fileName: 'sample.txt',
          encoding: 'UTF-8',
          lineEnding: 'LF',
          clipboardText: '',
        },
        maxOps: 100,
      },
    });

    expect(posted[0].ok).toBe(true);
    const buffer = new TextBuffer('First\nSecond', 'LF');
    const context: MacroContext = {
      buffer,
      cursor: { line: 1, column: 2 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      setCursor: vi.fn(),
      setSelection: vi.fn(),
      triggerChange: vi.fn(),
      lineEnding: 'LF',
    };
    replayMacroOps(validateMacroOps(posted[0].ops), context);
    // LF -> GetLineCode()=3 (本家 v2.4.3 準拠), UTF-8 -> GetCharCode()=4
    expect(buffer.getLine(2)).toBe('1|sample.txt:2:3|3,4|Second|First');
  });

  it('keeps Worker virtual state in sync across SearchNext -> GetSelectedString -> InsText, ReplaceAll(0x40), BracketPair, and ExpandParameter($C/$b)', () => {
    const workerSrc = buildMacroWorkerSource();
    const posted: any[] = [];
    const fakeSelf: Record<string, any> = {
      postMessage: (msg: any) => posted.push(msg),
    };
    new Function('self', workerSrc)(fakeSelf);

    fakeSelf.onmessage({
      data: {
        script: `
          Editor.SearchNext("hello", 0);
          if (Editor.IsTextSelected() === 1) {
            const matched = Editor.ExpandParameter("$C/$b");
            Editor.InsText(matched.toUpperCase());
          }
          Editor.SetClipboard(0, "CLIP");
          Editor.ReplaceAll("world", "", 0x40);
          Editor.GoLineTop(0);
          Editor.SearchNext("(", 0);
          Editor.Left();
          Editor.BracketPair();
          Editor.InsText("!");
        `,
        snapshot: {
          lines: ['hello world (ok)'],
          cursor: { line: 0, column: 0 },
          selection: null,
          bookmarks: [],
          fileName: 'memo.md',
          encoding: 'UTF-8',
          lineEnding: 'CRLF',
          tabSize: 4,
          clipboardText: '',
        },
        maxOps: 100,
      },
    });

    expect(posted[0].ok).toBe(true);
    const buffer = new TextBuffer('hello world (ok)', 'CRLF');
    const context: MacroContext = {
      buffer,
      cursor: { line: 0, column: 0 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      setCursor: vi.fn(),
      setSelection: vi.fn(),
      triggerChange: vi.fn(),
      fileName: 'memo.md',
      encoding: 'UTF-8',
      lineEnding: 'CRLF',
      tabSize: 4,
    };
    replayMacroOps(validateMacroOps(posted[0].ops), context);
    expect(buffer.getLine(0)).toBe('HELLO/MD CLIP (ok!)');
  });

  it('executes LineDeleteToEnd, WordDelete, CopyCRLF, and PageDown in command-only .mac mode', async () => {
    const buffer = new TextBuffer('alpha beta gamma\r\nsecond line', 'CRLF');
    let copied = '';
    const context: MacroContext = {
      buffer,
      cursor: { line: 0, column: 6 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      setCursor: vi.fn(),
      setSelection: vi.fn(),
      triggerChange: vi.fn(),
      lineEnding: 'CRLF',
      setClipboardText: (t) => {
        copied = t;
      },
    };

    const mac = [
      'S_WordDelete(0);',
      'S_LineDeleteToEnd(0);',
      'S_SelectAll(0);',
      'S_CopyCRLF(0);',
      'S_ReDraw(0);',
    ].join('\r\n');

    expect(MacroEngine.isCommandOnlyMacro(mac)).toBe(true);
    await MacroEngine.executeMacro(mac, context);
    expect(buffer.getLine(0)).toBe('alpha ');
    expect(copied).toBe('alpha \r\nsecond line');
  });

  it('preserves UTF-16 surrogate pairs on Delete, DeleteBack, Left, and Right in both .mac and Worker JS modes (S13)', async () => {
    // 1. 直接コマンド実行 (.mac)
    const bufDel = new TextBuffer('😀Z', 'LF');
    const ctxDel: MacroContext = {
      buffer: bufDel,
      cursor: { line: 0, column: 0 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      setCursor: vi.fn(),
      setSelection: vi.fn(),
      triggerChange: vi.fn(),
      lineEnding: 'LF',
    };
    await MacroEngine.executeMacro('S_Delete(0);', ctxDel);
    expect(bufDel.getLine(0)).toBe('Z');

    const bufMoveAndBack = new TextBuffer('😀Z', 'LF');
    const ctxMove: MacroContext = {
      buffer: bufMoveAndBack,
      cursor: { line: 0, column: 0 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      setCursor: vi.fn(),
      setSelection: vi.fn(),
      triggerChange: vi.fn(),
      lineEnding: 'LF',
    };
    await MacroEngine.executeMacro('S_Right(0);\r\nS_DeleteBack(0);', ctxMove);
    expect(bufMoveAndBack.getLine(0)).toBe('Z');
    expect(ctxMove.cursor).toEqual({ line: 0, column: 0 });

    // Left もサロゲートペア 1 文字分 (2 UTF-16 units) 戻る
    const bufLeft = new TextBuffer('A😀Z', 'LF');
    const ctxLeft: MacroContext = {
      buffer: bufLeft,
      cursor: { line: 0, column: 3 }, // 'Z' の直前
      selection: null,
      bookmarkManager: new BookmarkManager(),
      setCursor: vi.fn(),
      setSelection: vi.fn(),
      triggerChange: vi.fn(),
      lineEnding: 'LF',
    };
    await MacroEngine.executeMacro('S_Left(0);\r\nS_Delete(0);', ctxLeft);
    expect(bufLeft.getLine(0)).toBe('AZ');

    // 2. Worker JS ランタイムでもサロゲートペア分断が発生せず、UTF-16BE の GetCharCode() が 6 を返す (S13 / C16)
    const workerSrc = buildMacroWorkerSource();
    const posted: any[] = [];
    const fakeSelf: Record<string, any> = {
      postMessage: (msg: any) => posted.push(msg),
    };
    new Function('self', workerSrc)(fakeSelf);

    fakeSelf.onmessage({
      data: {
        script: `
          Editor.Right();
          Editor.DeleteBack();
          Editor.GoLineEnd();
          Editor.InsText(":" + Editor.GetCharCode());
        `,
        snapshot: {
          lines: ['😀Z'],
          cursor: { line: 0, column: 0 },
          selection: null,
          bookmarks: [],
          fileName: 'emoji.txt',
          encoding: 'UTF-16BE',
          lineEnding: 'LF',
          tabSize: 4,
          clipboardText: '',
        },
        maxOps: 100,
      },
    });
    expect(posted[0].ok).toBe(true);
    const bufWorker = new TextBuffer('😀Z', 'LF');
    const ctxWorker: MacroContext = {
      buffer: bufWorker,
      cursor: { line: 0, column: 0 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      setCursor: vi.fn(),
      setSelection: vi.fn(),
      triggerChange: vi.fn(),
      encoding: 'UTF-16BE',
      lineEnding: 'LF',
    };
    replayMacroOps(validateMacroOps(posted[0].ops), ctxWorker);
    expect(bufWorker.getLine(0)).toBe('Z:6');
  });

  it('prevents MoveCursor/Jump/vertical moves from landing mid-surrogate and keeps Delete/DeleteBack pair-safe in both replayMacroOps and Worker (S13)', () => {
    const runWorker = (script: string, lines: string[], cursor: { line: number; column: number }) => {
      const workerSrc = buildMacroWorkerSource();
      const posted: Array<{ ok: boolean; ops?: unknown; error?: string }> = [];
      const fakeSelf: Record<string, unknown> = {
        postMessage: (msg: { ok: boolean; ops?: unknown; error?: string }) => posted.push(msg),
      };
      new Function('self', workerSrc)(fakeSelf);
      (fakeSelf.onmessage as (ev: { data: unknown }) => void)({
        data: {
          script,
          snapshot: {
            lines,
            cursor,
            selection: null,
            bookmarks: [],
            fileName: 'emoji.txt',
            encoding: 'UTF-8',
            lineEnding: 'LF',
            tabSize: 4,
            clipboardText: '',
          },
          maxOps: 100,
        },
      });
      expect(posted[0]?.ok).toBe(true);
      return validateMacroOps(posted[0]?.ops);
    };

    const makeCtx = (text: string, cursor: { line: number; column: number }): MacroContext => ({
      buffer: new TextBuffer(text, 'LF'),
      cursor: { ...cursor },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      setCursor: vi.fn(),
      setSelection: vi.fn(),
      triggerChange: vi.fn(),
      lineEnding: 'LF',
    });

    const hasLoneSurrogate = (text: string): boolean => {
      for (let i = 0; i < text.length; i++) {
        const code = text.charCodeAt(i);
        if (code >= 0xd800 && code <= 0xdbff) {
          const next = i + 1 < text.length ? text.charCodeAt(i + 1) : 0;
          if (next >= 0xdc00 && next <= 0xdfff) {
            i++;
            continue;
          }
          return true;
        }
        if (code >= 0xdc00 && code <= 0xdfff) {
          return true;
        }
      }
      return false;
    };

    // 1. replayMacroOps: 本文 "😀Z" に MoveCursor(1, 2, 0) -> Delete で孤立サロゲートが残らない
    const ctxMoveDel = makeCtx('😀Z', { line: 0, column: 0 });
    replayMacroOps(
      [
        { type: 'MoveCursor', row: 1, col: 2, sel: 0 },
        { type: 'Delete' },
      ],
      ctxMoveDel
    );
    expect(ctxMoveDel.buffer.getLine(0)).toBe('Z');
    expect(ctxMoveDel.cursor).toEqual({ line: 0, column: 0 });
    expect(hasLoneSurrogate(ctxMoveDel.buffer.getLine(0))).toBe(false);

    // 2. Worker でも MoveCursor(1, 2, 0) -> Delete が仮想状態・リプレイ結果ともに一致して破損しない
    const opsWorkerMoveDel = runWorker(
      `
        Editor.MoveCursor(1, 2, 0);
        const colAfterMove = Editor.ExpandParameter("$x");
        Editor.Delete();
        const afterDel = Editor.GetLineData(1);
        Editor.GoLineEnd();
        Editor.InsText("|" + colAfterMove + "|" + afterDel);
      `,
      ['😀Z'],
      { line: 0, column: 0 }
    );
    const ctxWorkerMoveDel = makeCtx('😀Z', { line: 0, column: 0 });
    replayMacroOps(opsWorkerMoveDel, ctxWorkerMoveDel);
    expect(ctxWorkerMoveDel.buffer.getLine(0)).toBe('Z|1|Z');
    expect(hasLoneSurrogate(ctxWorkerMoveDel.buffer.getLine(0))).toBe(false);

    // 3. Jump(1, 2) および縦移動 (Down) でもペア途中に入らず Delete で分断されない
    const ctxJumpDel = makeCtx('😀Z', { line: 0, column: 0 });
    replayMacroOps(
      [
        { type: 'Jump', line: 1, col: 2 },
        { type: 'Delete' },
      ],
      ctxJumpDel
    );
    expect(ctxJumpDel.buffer.getLine(0)).toBe('Z');
    expect(ctxJumpDel.cursor).toEqual({ line: 0, column: 0 });

    const opsWorkerJumpDel = runWorker(
      `
        Editor.Jump(1, 2);
        Editor.Delete();
        Editor.GoLineEnd();
        Editor.InsText("|" + Editor.GetLineData(1));
      `,
      ['😀Z'],
      { line: 0, column: 0 }
    );
    const ctxWorkerJumpDel = makeCtx('😀Z', { line: 0, column: 0 });
    replayMacroOps(opsWorkerJumpDel, ctxWorkerJumpDel);
    expect(ctxWorkerJumpDel.buffer.getLine(0)).toBe('Z|Z');

    const ctxDownDel = makeCtx('aX\n😀Z', { line: 0, column: 1 });
    replayMacroOps([{ type: 'Down' }, { type: 'Delete' }], ctxDownDel);
    expect(ctxDownDel.buffer.getLine(1)).toBe('Z');
    expect(ctxDownDel.cursor).toEqual({ line: 1, column: 0 });

    const opsWorkerDownDel = runWorker(
      `
        Editor.Down();
        Editor.Delete();
        Editor.GoLineEnd();
        Editor.InsText("|" + Editor.GetLineData(2));
      `,
      ['aX', '😀Z'],
      { line: 0, column: 1 }
    );
    const ctxWorkerDownDel = makeCtx('aX\n😀Z', { line: 0, column: 1 });
    replayMacroOps(opsWorkerDownDel, ctxWorkerDownDel);
    expect(ctxWorkerDownDel.buffer.getLine(1)).toBe('Z|Z');

    // 4. MoveCursor でペア途中を指定した直後の DeleteBack (Backspace) でもペアを分断しない
    const ctxMoveBack = makeCtx('A😀Z', { line: 0, column: 0 });
    replayMacroOps(
      [
        { type: 'MoveCursor', row: 1, col: 3, sel: 0 },
        { type: 'DeleteBack' },
      ],
      ctxMoveBack
    );
    expect(ctxMoveBack.buffer.getLine(0)).toBe('😀Z');
    expect(ctxMoveBack.cursor).toEqual({ line: 0, column: 0 });
    expect(hasLoneSurrogate(ctxMoveBack.buffer.getLine(0))).toBe(false);

    const opsWorkerMoveBack = runWorker(
      `
        Editor.MoveCursor(1, 3, 0);
        Editor.DeleteBack();
        Editor.GoLineEnd();
        Editor.InsText("|" + Editor.GetLineData(1));
      `,
      ['A😀Z'],
      { line: 0, column: 0 }
    );
    const ctxWorkerMoveBack = makeCtx('A😀Z', { line: 0, column: 0 });
    replayMacroOps(opsWorkerMoveBack, ctxWorkerMoveBack);
    expect(ctxWorkerMoveBack.buffer.getLine(0)).toBe('😀Z|😀Z');
    expect(hasLoneSurrogate(ctxWorkerMoveBack.buffer.getLine(0))).toBe(false);

    // 5. 初期カーソルが直接ペア途中 (col=1) に置かれていても Delete / DeleteBack がペアを丸ごと削除し孤立サロゲートを残さない
    const ctxMidDel = makeCtx('😀Z', { line: 0, column: 1 });
    replayMacroOps([{ type: 'Delete' }], ctxMidDel);
    expect(ctxMidDel.buffer.getLine(0)).toBe('Z');
    expect(ctxMidDel.cursor).toEqual({ line: 0, column: 0 });
    expect(hasLoneSurrogate(ctxMidDel.buffer.getLine(0))).toBe(false);

    const ctxMidBack = makeCtx('😀Z', { line: 0, column: 1 });
    replayMacroOps([{ type: 'DeleteBack' }], ctxMidBack);
    expect(ctxMidBack.buffer.getLine(0)).toBe('Z');
    expect(ctxMidBack.cursor).toEqual({ line: 0, column: 0 });
    expect(hasLoneSurrogate(ctxMidBack.buffer.getLine(0))).toBe(false);

    const opsWorkerMidDel = runWorker(
      `
        Editor.Delete();
        Editor.GoLineEnd();
        Editor.InsText("|" + Editor.GetLineData(1));
      `,
      ['😀Z'],
      { line: 0, column: 1 }
    );
    const ctxWorkerMidDel = makeCtx('😀Z', { line: 0, column: 1 });
    replayMacroOps(opsWorkerMidDel, ctxWorkerMidDel);
    expect(ctxWorkerMidDel.buffer.getLine(0)).toBe('Z|Z');
    expect(hasLoneSurrogate(ctxWorkerMidDel.buffer.getLine(0))).toBe(false);

    const opsWorkerMidBack = runWorker(
      `
        Editor.DeleteBack();
        Editor.GoLineEnd();
        Editor.InsText("|" + Editor.GetLineData(1));
      `,
      ['😀Z'],
      { line: 0, column: 1 }
    );
    const ctxWorkerMidBack = makeCtx('😀Z', { line: 0, column: 1 });
    replayMacroOps(opsWorkerMidBack, ctxWorkerMidBack);
    expect(ctxWorkerMidBack.buffer.getLine(0)).toBe('Z|Z');
    expect(hasLoneSurrogate(ctxWorkerMidBack.buffer.getLine(0))).toBe(false);
  });

  it('converts TABToSPACE and SPACEToTAB using visual tab stops in macros (C22)', async () => {
    const buffer = new TextBuffer('A\tB\r\nA   C', 'CRLF');
    const context: MacroContext = {
      buffer,
      cursor: { line: 0, column: 0 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      setCursor: vi.fn(),
      setSelection: vi.fn(),
      triggerChange: vi.fn(),
      lineEnding: 'CRLF',
      tabSize: 4,
    };
    await MacroEngine.executeMacro('S_TABToSPACE(0);', context);
    expect(buffer.getLine(0)).toBe('A   B');
    expect(buffer.getLine(1)).toBe('A   C');

    await MacroEngine.executeMacro('S_SPACEToTAB(0);', context);
    expect(buffer.getLine(0)).toBe('A\tB');
    expect(buffer.getLine(1)).toBe('A\tC');
  });

  it('preserves mixed line endings, unselected regions, and visual tab stops on multi-line stream selection and unselected text in replayMacroOps (C22)', () => {
    // 1. 混在改行本文 (CRLF / LF / CR) の先頭行列1〜最終行列2の通常複数行選択
    const mixed = 'A\tB\r\nC\tD\nE\tF\rG\tH';
    const buffer = new TextBuffer(mixed, 'CRLF');
    const context: MacroContext = {
      buffer,
      cursor: { line: 3, column: 2 },
      selection: {
        start: { line: 0, column: 1 },
        end: { line: 3, column: 2 },
        isBoxSelect: false,
      },
      bookmarkManager: new BookmarkManager(),
      setCursor: vi.fn(),
      setSelection: vi.fn(),
      triggerChange: vi.fn(),
      lineEnding: 'CRLF',
      tabSize: 4,
    };

    replayMacroOps([{ type: 'TABToSPACE' }], context);
    expect(buffer.getText()).toBe('A   B\r\nC   D\nE   F\rG   H');
    expect(buffer.getLineEnding(0)).toBe('CRLF');
    expect(buffer.getLineEnding(1)).toBe('LF');
    expect(buffer.getLineEnding(2)).toBe('CR');
    expect(context.selection).toEqual({
      start: { line: 0, column: 1 },
      end: { line: 3, column: 4 },
      isBoxSelect: false,
    });
    expect(context.cursor).toEqual({ line: 3, column: 4 });

    replayMacroOps([{ type: 'SPACEToTAB' }], context);
    expect(buffer.getText()).toBe(mixed);
    expect(buffer.getLineEnding(0)).toBe('CRLF');
    expect(buffer.getLineEnding(1)).toBe('LF');
    expect(buffer.getLineEnding(2)).toBe('CR');
    expect(context.selection).toEqual({
      start: { line: 0, column: 1 },
      end: { line: 3, column: 2 },
      isBoxSelect: false,
    });
    expect(context.cursor).toEqual({ line: 3, column: 2 });

    // 2. 選択外行・選択外前後・全角/記号/絵文字の表示桁を保持
    const richMixed = 'P\tQ\r\nあ\tB\tC\n※\tD\r😀\tE\tF\nZ\tW';
    const richBuf = new TextBuffer(richMixed, 'CRLF');
    const richCtx: MacroContext = {
      buffer: richBuf,
      cursor: { line: 3, column: 4 },
      selection: {
        start: { line: 1, column: 1 },
        end: { line: 3, column: 4 },
        isBoxSelect: false,
      },
      bookmarkManager: new BookmarkManager(),
      setCursor: vi.fn(),
      setSelection: vi.fn(),
      triggerChange: vi.fn(),
      lineEnding: 'CRLF',
      tabSize: 4,
    };

    replayMacroOps([{ type: 'TABToSPACE' }], richCtx);
    expect(richBuf.getText()).toBe('P\tQ\r\nあ  B   C\n※  D\r😀  E\tF\nZ\tW');
    expect(richBuf.getLineEnding(0)).toBe('CRLF');
    expect(richBuf.getLineEnding(1)).toBe('LF');
    expect(richBuf.getLineEnding(2)).toBe('CR');
    expect(richBuf.getLineEnding(3)).toBe('LF');
    expect(richCtx.selection).toEqual({
      start: { line: 1, column: 1 },
      end: { line: 3, column: 5 },
      isBoxSelect: false,
    });
    expect(richCtx.cursor).toEqual({ line: 3, column: 5 });

    replayMacroOps([{ type: 'SPACEToTAB' }], richCtx);
    expect(richBuf.getText()).toBe(richMixed);
    expect(richCtx.selection).toEqual({
      start: { line: 1, column: 1 },
      end: { line: 3, column: 4 },
      isBoxSelect: false,
    });
    expect(richCtx.cursor).toEqual({ line: 3, column: 4 });

    // 3. 未選択時の混在改行・表示桁保持・カーソルクランプ
    const fullMixed = 'A\tB\r\nあ\tC\n※\tD\r😀\tE';
    const fullBuf = new TextBuffer(fullMixed, 'CRLF');
    const fullCtx: MacroContext = {
      buffer: fullBuf,
      cursor: { line: 0, column: 3 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      setCursor: vi.fn(),
      setSelection: vi.fn(),
      triggerChange: vi.fn(),
      lineEnding: 'CRLF',
      tabSize: 4,
    };

    replayMacroOps([{ type: 'TABToSPACE' }], fullCtx);
    expect(fullBuf.getText()).toBe('A   B\r\nあ  C\n※  D\r😀  E');
    expect(fullBuf.getLineEnding(0)).toBe('CRLF');
    expect(fullBuf.getLineEnding(1)).toBe('LF');
    expect(fullBuf.getLineEnding(2)).toBe('CR');

    fullCtx.cursor = { line: 0, column: 5 };
    replayMacroOps([{ type: 'SPACEToTAB' }], fullCtx);
    expect(fullBuf.getText()).toBe(fullMixed);
    expect(fullBuf.getLineEnding(0)).toBe('CRLF');
    expect(fullBuf.getLineEnding(1)).toBe('LF');
    expect(fullBuf.getLineEnding(2)).toBe('CR');
    expect(fullCtx.cursor).toEqual({ line: 0, column: 3 });
  });

  it('keeps Worker virtual TABToSPACE/SPACEToTAB aligned with replayMacroOps across mixed line endings, unselected regions, visual columns, and S13 surrogate boundaries (C22)', () => {
    const runWorker = (
      script: string,
      snapshot: {
        lines: string[];
        lineEndings?: Array<'CRLF' | 'LF' | 'CR'>;
        cursor: { line: number; column: number };
        selection: {
          start: { line: number; column: number };
          end: { line: number; column: number };
          isBoxSelect: boolean;
        } | null;
        lineEnding?: 'CRLF' | 'LF' | 'CR';
        tabSize?: number;
      }
    ) => {
      const workerSrc = buildMacroWorkerSource();
      const posted: Array<{ ok: boolean; ops?: unknown; error?: string }> = [];
      const fakeSelf: Record<string, unknown> = {
        postMessage: (msg: { ok: boolean; ops?: unknown; error?: string }) => posted.push(msg),
      };
      new Function('self', workerSrc)(fakeSelf);
      (fakeSelf.onmessage as (ev: { data: unknown }) => void)({
        data: {
          script,
          snapshot: {
            bookmarks: [],
            fileName: 'mixed.txt',
            encoding: 'UTF-8',
            lineEnding: 'CRLF',
            tabSize: 4,
            clipboardText: '',
            ...snapshot,
          },
          maxOps: 100,
        },
      });
      expect(posted[0]?.ok).toBe(true);
      return validateMacroOps(posted[0]?.ops);
    };

    // 1. 通常複数行選択 + 混在改行 (CRLF / LF / CR)
    const mixed = 'A\tB\r\nC\tD\nE\tF\rG\tH';
    const opsMixed = runWorker(
      `
        Editor.TABToSPACE();
        const tabPos = Editor.ExpandParameter("$y:$x");
        const tabSel = Editor.GetSelectedString();
        const tabStrs = [Editor.GetLineStr(1), Editor.GetLineStr(2), Editor.GetLineStr(3), Editor.GetLineStr(4)];
        Editor.SPACEToTAB();
        const spPos = Editor.ExpandParameter("$y:$x");
        const spSel = Editor.GetSelectedString();
        const spStrs = [Editor.GetLineStr(1), Editor.GetLineStr(2), Editor.GetLineStr(3), Editor.GetLineStr(4)];
        Editor.MessageBox(JSON.stringify({ tabPos, tabSel, tabStrs, spPos, spSel, spStrs }));
      `,
      {
        lines: ['A\tB', 'C\tD', 'E\tF', 'G\tH'],
        lineEndings: ['CRLF', 'LF', 'CR'],
        cursor: { line: 3, column: 2 },
        selection: {
          start: { line: 0, column: 1 },
          end: { line: 3, column: 2 },
          isBoxSelect: false,
        },
      }
    );

    const messages1: string[] = [];
    const buf1 = new TextBuffer(mixed, 'CRLF');
    const ctx1: MacroContext = {
      buffer: buf1,
      cursor: { line: 3, column: 2 },
      selection: {
        start: { line: 0, column: 1 },
        end: { line: 3, column: 2 },
        isBoxSelect: false,
      },
      bookmarkManager: new BookmarkManager(),
      setCursor: vi.fn(),
      setSelection: vi.fn(),
      triggerChange: vi.fn(),
      lineEnding: 'CRLF',
      tabSize: 4,
      onMessage: (m) => messages1.push(m),
    };
    replayMacroOps(opsMixed, ctx1);

    expect(JSON.parse(messages1[0])).toEqual({
      tabPos: '4:5',
      tabSel: '   B\nC   D\nE   F\nG   ',
      tabStrs: ['A   B\r\n', 'C   D\n', 'E   F\r', 'G   H'],
      spPos: '4:3',
      spSel: '\tB\nC\tD\nE\tF\nG\t',
      spStrs: ['A\tB\r\n', 'C\tD\n', 'E\tF\r', 'G\tH'],
    });
    expect(buf1.getText()).toBe(mixed);
    expect(buf1.getLineEnding(0)).toBe('CRLF');
    expect(buf1.getLineEnding(1)).toBe('LF');
    expect(buf1.getLineEnding(2)).toBe('CR');
    expect(ctx1.selection).toEqual({
      start: { line: 0, column: 1 },
      end: { line: 3, column: 2 },
      isBoxSelect: false,
    });
    expect(ctx1.cursor).toEqual({ line: 3, column: 2 });

    // 2. 全角・記号 (※)・絵文字 (😀)・選択外保持の表示桁一致
    const richMixed = 'P\tQ\r\nあ\tB\tC\n※\tD\r😀\tE\tF\nZ\tW';
    const opsRich = runWorker(
      `
        Editor.TABToSPACE();
        Editor.MessageBox(JSON.stringify({
          lines: [
            Editor.GetLineData(1),
            Editor.GetLineData(2),
            Editor.GetLineData(3),
            Editor.GetLineData(4),
            Editor.GetLineData(5),
          ],
          pos: Editor.ExpandParameter("$y:$x"),
        }));
      `,
      {
        lines: ['P\tQ', 'あ\tB\tC', '※\tD', '😀\tE\tF', 'Z\tW'],
        lineEndings: ['CRLF', 'LF', 'CR', 'LF'],
        cursor: { line: 3, column: 4 },
        selection: {
          start: { line: 1, column: 1 },
          end: { line: 3, column: 4 },
          isBoxSelect: false,
        },
      }
    );

    const messages2: string[] = [];
    const buf2 = new TextBuffer(richMixed, 'CRLF');
    const ctx2: MacroContext = {
      buffer: buf2,
      cursor: { line: 3, column: 4 },
      selection: {
        start: { line: 1, column: 1 },
        end: { line: 3, column: 4 },
        isBoxSelect: false,
      },
      bookmarkManager: new BookmarkManager(),
      setCursor: vi.fn(),
      setSelection: vi.fn(),
      triggerChange: vi.fn(),
      lineEnding: 'CRLF',
      tabSize: 4,
      onMessage: (m) => messages2.push(m),
    };
    replayMacroOps(opsRich, ctx2);

    expect(JSON.parse(messages2[0])).toEqual({
      lines: ['P\tQ', 'あ  B   C', '※  D', '😀  E\tF', 'Z\tW'],
      pos: '4:6',
    });
    expect(buf2.getText()).toBe('P\tQ\r\nあ  B   C\n※  D\r😀  E\tF\nZ\tW');
    expect(ctx2.selection).toEqual({
      start: { line: 1, column: 1 },
      end: { line: 3, column: 5 },
      isBoxSelect: false,
    });
    expect(ctx2.cursor).toEqual({ line: 3, column: 5 });

    // 3. 未選択時の混在改行保持とカーソルクランプ
    const opsUnselected = runWorker(
      `
        Editor.SPACEToTAB();
        Editor.MessageBox(JSON.stringify({
          strs: [Editor.GetLineStr(1), Editor.GetLineStr(2), Editor.GetLineStr(3), Editor.GetLineStr(4)],
          pos: Editor.ExpandParameter("$y:$x"),
        }));
      `,
      {
        lines: ['A   B', 'あ  C', '※  D', '😀  E'],
        lineEndings: ['CRLF', 'LF', 'CR'],
        cursor: { line: 0, column: 5 },
        selection: null,
      }
    );

    const messages3: string[] = [];
    const buf3 = new TextBuffer('A   B\r\nあ  C\n※  D\r😀  E', 'CRLF');
    const ctx3: MacroContext = {
      buffer: buf3,
      cursor: { line: 0, column: 5 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      setCursor: vi.fn(),
      setSelection: vi.fn(),
      triggerChange: vi.fn(),
      lineEnding: 'CRLF',
      tabSize: 4,
      onMessage: (m) => messages3.push(m),
    };
    replayMacroOps(opsUnselected, ctx3);

    expect(JSON.parse(messages3[0])).toEqual({
      strs: ['A\tB\r\n', 'あ\tC\n', '※\tD\r', '😀\tE'],
      pos: '1:4',
    });
    expect(buf3.getText()).toBe('A\tB\r\nあ\tC\n※\tD\r😀\tE');
    expect(ctx3.cursor).toEqual({ line: 0, column: 3 });

    // 4. S13 維持: サロゲートペア途中の選択開始/終了でも分断・孤立サロゲートが発生しない
    const opsSurrogate = runWorker(
      `
        Editor.TABToSPACE();
        Editor.MessageBox(JSON.stringify({
          lines: [Editor.GetLineData(1), Editor.GetLineData(2)],
          pos: Editor.ExpandParameter("$y:$x"),
        }));
      `,
      {
        lines: ['😀\tB', 'C\t😀'],
        lineEndings: ['LF'],
        cursor: { line: 1, column: 3 },
        selection: {
          start: { line: 0, column: 1 },
          end: { line: 1, column: 3 },
          isBoxSelect: false,
        },
      }
    );

    const messages4: string[] = [];
    const buf4 = new TextBuffer('😀\tB\nC\t😀', 'CRLF');
    const ctx4: MacroContext = {
      buffer: buf4,
      cursor: { line: 1, column: 3 },
      selection: {
        start: { line: 0, column: 1 },
        end: { line: 1, column: 3 },
        isBoxSelect: false,
      },
      bookmarkManager: new BookmarkManager(),
      setCursor: vi.fn(),
      setSelection: vi.fn(),
      triggerChange: vi.fn(),
      lineEnding: 'CRLF',
      tabSize: 4,
      onMessage: (m) => messages4.push(m),
    };
    replayMacroOps(opsSurrogate, ctx4);

    expect(JSON.parse(messages4[0])).toEqual({
      lines: ['😀  B', 'C   😀'],
      pos: '2:7',
    });
    expect(buf4.getText()).toBe('😀  B\nC   😀');
    expect(buf4.getLineEnding(0)).toBe('LF');
    expect(ctx4.selection).toEqual({
      start: { line: 0, column: 0 },
      end: { line: 1, column: 6 },
      isBoxSelect: false,
    });
    expect(ctx4.cursor).toEqual({ line: 1, column: 6 });
  });

  it('supports overlapping SearchNext in macros (C20), authentic GetLineCount/GetLineStr on trailing EOL (C12), abort cleanup in sandbox HTML (S15), and DuplicateLine/# handling (C32)', async () => {
    // 1. C20 マクロ側: 本文 aaa、列 1 から S_SearchNext('aa', 0) で列 1..3 に一致
    const bufSearch = new TextBuffer('aaa', 'LF');
    const ctxSearch: MacroContext = {
      buffer: bufSearch,
      cursor: { line: 0, column: 1 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      setCursor: vi.fn(),
      setSelection: vi.fn(),
      triggerChange: vi.fn(),
      lineEnding: 'LF',
    };
    await MacroEngine.executeMacro("S_SearchNext('aa', 0);", ctxSearch);
    expect(ctxSearch.selection).toEqual({
      start: { line: 0, column: 1 },
      end: { line: 0, column: 3 },
      isBoxSelect: false,
    });

    // 2. C12: Worker の GetLineCount(0) は EOF 表示専用空行を数えず、GetLineStr は行ごとの改行を返す
    const workerSrc = buildMacroWorkerSource();
    const posted: Array<{ ok: boolean; ops?: unknown }> = [];
    const fakeSelf: Record<string, unknown> = {
      postMessage: (msg: { ok: boolean; ops?: unknown }) => posted.push(msg),
    };
    new Function('self', workerSrc)(fakeSelf);
    (fakeSelf.onmessage as (ev: { data: unknown }) => void)({
      data: {
        script: `
          const count = Editor.GetLineCount(0);
          const l1 = Editor.GetLineStr(1);
          const l2 = Editor.GetLineStr(2);
          Editor.SearchNext("aa", 0);
          const sel = Editor.GetSelectedString();
          Editor.MessageBox(JSON.stringify({ count, l1, l2, sel }));
        `,
        snapshot: {
          lines: ['A', 'B', ''],
          lineEndings: ['CRLF', 'LF'],
          cursor: { line: 0, column: 0 },
          selection: null,
          bookmarks: [],
          fileName: 'eol.txt',
          encoding: 'UTF-8',
          lineEnding: 'CRLF',
        },
        maxOps: 100,
      },
    });
    expect(posted[0]?.ok).toBe(true);
    const msgs: string[] = [];
    replayMacroOps(validateMacroOps(posted[0]?.ops), {
      buffer: new TextBuffer('A\r\nB\n', 'CRLF'),
      cursor: { line: 0, column: 0 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      setCursor: vi.fn(),
      setSelection: vi.fn(),
      triggerChange: vi.fn(),
      onMessage: (m) => msgs.push(m),
    });
    expect(JSON.parse(msgs[0])).toEqual({ count: 2, l1: 'A\r\n', l2: 'B\n', sel: '' });

    // 空文書は GetLineCount(0) === 0
    posted.length = 0;
    (fakeSelf.onmessage as (ev: { data: unknown }) => void)({
      data: {
        script: 'Editor.MessageBox(String(Editor.GetLineCount(0)));',
        snapshot: { lines: [''], lineEndings: [], cursor: { line: 0, column: 0 }, selection: null, bookmarks: [] },
        maxOps: 10,
      },
    });
    const emptyMsgs: string[] = [];
    replayMacroOps(validateMacroOps(posted[0]?.ops), {
      buffer: new TextBuffer('', 'CRLF'),
      cursor: { line: 0, column: 0 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      setCursor: vi.fn(),
      setSelection: vi.fn(),
      triggerChange: vi.fn(),
      onMessage: (m) => emptyMsgs.push(m),
    });
    expect(emptyMsgs[0]).toBe('0');

    // 3. S15: サンドボックス iframe HTML に abort ハンドラと terminate/revokeObjectURL が含まれる
    const html = buildMacroSandboxIframeHtml('tok');
    expect(html).toContain("data.kind === 'abort'");
    expect(html).toContain('activeWorker.terminate()');
    expect(html).toContain('URL.revokeObjectURL(activeUrl)');

    // 4. C32: # 始まり行をコメントとして無視しない、および DuplicateLine で混在改行を保持
    expect(parseSafeCommandMacro('# not a comment\nS_Down(0);')).toBeNull();
    const bufDup = new TextBuffer('first\nsecond\r\nthird', 'CRLF');
    await MacroEngine.executeMacro('S_DuplicateLine(0);', {
      buffer: bufDup,
      cursor: { line: 0, column: 2 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      setCursor: vi.fn(),
      setSelection: vi.fn(),
      triggerChange: vi.fn(),
      lineEnding: 'CRLF',
    });
    expect(bufDup.getText()).toBe('first\nfirst\nsecond\r\nthird');
    expect(bufDup.getLineEnding(0)).toBe('LF');
    expect(bufDup.getLineEnding(1)).toBe('LF');
    expect(bufDup.getLineEnding(2)).toBe('CRLF');
  });

  it('honors context.tabSize for box-selection Copy and Delete/Cut in replayMacroOps (§5.4.5)', () => {
    // With tabSize=8: '\tA' occupies visual cols 0..8 ('\t') and 8..9 ('A').
    // Box selection [8, 9) selects 'A' at tabSize=8, whereas at default tabSize=4 it would be past EOL!
    const buffer = new TextBuffer('\tA\n\tB', 'LF');
    let copied = '';
    const boxSel = {
      start: { line: 0, column: 0 },
      end: { line: 1, column: 0 },
      isBoxSelect: true,
      boxStartCol: 8,
      boxEndCol: 9,
    };
    const ctx: MacroContext = {
      buffer,
      cursor: { line: 0, column: 0 },
      selection: boxSel,
      bookmarkManager: new BookmarkManager(),
      setCursor: vi.fn(),
      setSelection: vi.fn(),
      triggerChange: vi.fn(),
      lineEnding: 'LF',
      tabSize: 8,
      setClipboardText: (t) => {
        copied = t;
      },
    };

    replayMacroOps([{ type: 'Copy' }, { type: 'Delete' }], ctx);
    expect(copied).toBe('A\nB');
    expect(buffer.getLine(0)).toBe('\t');
    expect(buffer.getLine(1)).toBe('\t');
  });

  it('handles literal $ in non-regex ReplaceAll, Sakura 0x100/0x200/0x300 modes, adjacent Merge, unsafe regex guard, and template-literal preservation (S28 + C49)', async () => {
    const bufLit = new TextBuffer('price=X', 'LF');
    replayMacroOps(
      [{ type: 'ReplaceAll', from: 'X', to: '$100 $& $$', opt: 0 }],
      {
        buffer: bufLit,
        cursor: { line: 0, column: 0 },
        selection: null,
        bookmarkManager: new BookmarkManager(),
        setCursor: vi.fn(),
        setSelection: vi.fn(),
        triggerChange: vi.fn(),
        lineEnding: 'LF',
      }
    );
    expect(bufLit.getLine(0)).toBe('price=$100 $& $$');

    // Merge collapses adjacent duplicates only
    const bufMerge = new TextBuffer('A\nA\nB\nA', 'LF');
    replayMacroOps([{ type: 'Merge' }], {
      buffer: bufMerge,
      cursor: { line: 0, column: 0 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      setCursor: vi.fn(),
      setSelection: vi.fn(),
      triggerChange: vi.fn(),
      lineEnding: 'LF',
    });
    expect(bufMerge.getText()).toBe('A\nB\nA');

    // 0x300 deletes matching lines
    const bufDel = new TextBuffer('keep 1\ndrop foo\nkeep 2\ndrop foo', 'LF');
    replayMacroOps([{ type: 'ReplaceAll', from: 'drop', to: '', opt: 0x300 }], {
      buffer: bufDel,
      cursor: { line: 0, column: 0 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      setCursor: vi.fn(),
      setSelection: vi.fn(),
      triggerChange: vi.fn(),
      lineEnding: 'LF',
    });
    expect(bufDel.getText()).toBe('keep 1\nkeep 2');

    // Unsafe ReDoS regex throws safe error
    const bufRe = new TextBuffer('aaaa', 'LF');
    expect(() =>
      replayMacroOps([{ type: 'ReplaceAll', from: '(a+)+$', to: 'x', opt: 0x04 }], {
        buffer: bufRe,
        cursor: { line: 0, column: 0 },
        selection: null,
        bookmarkManager: new BookmarkManager(),
        setCursor: vi.fn(),
        setSelection: vi.fn(),
        triggerChange: vi.fn(),
        lineEnding: 'LF',
      })
    ).toThrow();

    // normalizeMacroScript preserves blank lines, comments, and multi-line template literals
    const jsTemplate = 'const s = `\n  // keep comment\n  S_InsText("hi");\n\n`;\nS_ReDraw(0);';
    const norm = MacroEngine.normalizeMacroScript(jsTemplate);
    expect(norm).toContain('  // keep comment\n  S_InsText("hi");\n\n');
    expect(norm).toContain('Editor.ReDraw(0);');
  });
});

describe('MacroEngine host growth limits (低1)', () => {
  it('blocks excessive document growth from repeated DuplicateLine / Paste / non-regex ReplaceAll', () => {
    const bigLine = 'a'.repeat(60000);
    const buffer = new TextBuffer(bigLine, 'CRLF');
    const ctx = {
      buffer,
      cursor: { line: 0, column: 0 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      setCursor: () => {},
      setSelection: () => {},
      triggerChange: () => {},
      clipboardText: 'x'.repeat(200000),
    };

    // Repeated Paste exceeding 1,000,000 chars total growth
    expect(() =>
      replayMacroOps(
        Array.from({ length: 6 }, () => ({ type: 'Paste' as const })),
        ctx
      )
    ).toThrow(/上限/);

    // Non-regex ReplaceAll expanding small pattern into >1,000,000 chars
    const buf2 = new TextBuffer('a'.repeat(200), 'CRLF');
    expect(() =>
      replayMacroOps(
        [{ type: 'ReplaceAll', from: 'a', to: 'B'.repeat(10000), opt: 0 }],
        { ...ctx, buffer: buf2, clipboardText: '' }
      )
    ).toThrow(/上限/);

    // Repeated single Replace exceeding 1,000,000 chars total growth
    const buf3 = new TextBuffer('x'.repeat(20), 'CRLF');
    expect(() =>
      replayMacroOps(
        Array.from({ length: 12 }, () => ({
          type: 'Replace' as const,
          from: 'x',
          to: 'Y'.repeat(100000),
          opt: 0,
        })),
        { ...ctx, buffer: buf3, cursor: { line: 0, column: 0 }, selection: null, clipboardText: '' }
      )
    ).toThrow(/上限/);
  });

  it('blocks excessive document growth from repeated IndentTab across a large selection', () => {
    const lineCount = 200_000;
    const buffer = new TextBuffer('a\n'.repeat(lineCount - 1) + 'a', 'LF');
    expect(() =>
      replayMacroOps(
        Array.from({ length: 6 }, () => ({ type: 'IndentTab' as const })),
        {
          buffer,
          cursor: { line: lineCount - 1, column: 1 },
          selection: {
            start: { line: 0, column: 0 },
            end: { line: lineCount - 1, column: 1 },
            isBoxSelect: false,
          },
          bookmarkManager: new BookmarkManager(),
          setCursor: () => {},
          setSelection: () => {},
          triggerChange: () => {},
        }
      )
    ).toThrow(/上限/);
  }, 15000);

  it('blocks excessive document growth from TABToSPACE expansion', () => {
    const buffer = new TextBuffer('\t'.repeat(150_000), 'LF');
    expect(() =>
      replayMacroOps(
        [{ type: 'TABToSPACE' as const }],
        {
          buffer,
          cursor: { line: 0, column: 0 },
          selection: null,
          tabSize: 8,
          bookmarkManager: new BookmarkManager(),
          setCursor: () => {},
          setSelection: () => {},
          triggerChange: () => {},
        }
      )
    ).toThrow(/上限/);
  });
});

describe('MacroEngine.scriptMayReadClipboard (低2)', () => {
  it('ignores Paste/GetClipboard/Replace mentions inside comments and string literals', () => {
    expect(
      MacroEngine.scriptMayReadClipboard('// Paste from clipboard\n/* GetClipboard() */\nS_InsText("Paste ReplaceAll");\nS_InsText(`GetClipboard`);')
    ).toBe(false);
    expect(MacroEngine.scriptMayReadClipboard('S_InsText("hello \\"Paste\\" world");')).toBe(false);
  });

  it('detects actual clipboard-reading API calls outside comments and strings', () => {
    expect(MacroEngine.scriptMayReadClipboard('S_Paste(0);')).toBe(true);
    expect(MacroEngine.scriptMayReadClipboard('var s = GetClipboard(0);')).toBe(true);
    expect(MacroEngine.scriptMayReadClipboard('Editor.Paste();')).toBe(true);
    expect(MacroEngine.scriptMayReadClipboard("S_ReplaceAll('a', '', 0x40);")).toBe(true);
  });
});

describe('MacroEngine Phase 4 API expansion (16 official APIs)', () => {
  it('supports LineDeleteToStart, LineCutToStart, and WordCut', () => {
    let copied = '';
    const buffer = new TextBuffer('hello world test', 'LF');
    const ctx: MacroContext = {
      buffer,
      cursor: { line: 0, column: 6 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      setCursor: (p) => { ctx.cursor = p; },
      setSelection: (s) => { ctx.selection = s; },
      triggerChange: () => {},
      setClipboardText: (t) => { copied = t; },
    };

    replayMacroOps([{ type: 'LineCutToStart' }], ctx);
    expect(copied).toBe('hello ');
    expect(buffer.getLine(0)).toBe('world test');
    expect(ctx.cursor).toEqual({ line: 0, column: 0 });

    ctx.cursor = { line: 0, column: 6 };
    replayMacroOps([{ type: 'LineDeleteToStart' }], ctx);
    expect(buffer.getLine(0)).toBe('test');
    expect(ctx.cursor).toEqual({ line: 0, column: 0 });

    ctx.cursor = { line: 0, column: 2 };
    replayMacroOps([{ type: 'WordCut' }], ctx);
    expect(copied).toBe('test');
    expect(buffer.getLine(0)).toBe('');
  });

  it('supports CopyAddCRLF, CopyLines, CopyLinesWithLineNumber, and CopyFilename', () => {
    let copied = '';
    const buffer = new TextBuffer('alpha\nbeta\ngamma', 'LF');
    const ctx: MacroContext = {
      buffer,
      cursor: { line: 0, column: 0 },
      selection: { start: { line: 0, column: 2 }, end: { line: 1, column: 2 }, isBoxSelect: false },
      bookmarkManager: new BookmarkManager(),
      fileName: 'sample.txt',
      lineEnding: 'LF',
      setCursor: (p) => { ctx.cursor = p; },
      setSelection: (s) => { ctx.selection = s; },
      triggerChange: () => {},
      setClipboardText: (t) => { copied = t; },
    };

    replayMacroOps([{ type: 'CopyAddCRLF' }], ctx);
    expect(copied).toBe('pha\nbe');

    replayMacroOps([{ type: 'CopyLines' }], ctx);
    expect(copied).toBe('alpha\nbeta\n');

    replayMacroOps([{ type: 'CopyLinesWithLineNumber' }], ctx);
    expect(copied).toBe('1: alpha\n2: beta\n');

    replayMacroOps([{ type: 'CopyFilename' }], ctx);
    expect(copied).toBe('sample.txt');
  });

  it('supports selection/state query APIs inside the worker sandbox', () => {
    const workerSrc = buildMacroWorkerSource();
    const posted: Array<{ ok: boolean; error?: string; ops?: unknown[] }> = [];
    const fakeSelf = {
      postMessage: (msg: { ok: boolean; error?: string; ops?: unknown[] }) => posted.push(msg),
      onmessage: null as null | ((ev: { data: Record<string, unknown> }) => void),
    };
    const init = new Function('self', workerSrc);
    init(fakeSelf);

    fakeSelf.onmessage!({
      data: {
        script: `
          var info = [
            Editor.GetSelectLineFrom(),
            Editor.GetSelectColmFrom(),
            Editor.GetSelectColumnFrom(),
            Editor.GetSelectLineTo(),
            Editor.GetSelectColmTo(),
            Editor.GetSelectColumnTo(),
            Editor.IsInsMode(),
            Editor.IsPossibleUndo(),
            Editor.IsPossibleRedo()
          ].join(',');
          Editor.MessageBox(info);
        `,
        snapshot: {
          lines: ['abc', 'defgh'],
          cursor: { line: 1, column: 3 },
          selection: { start: { line: 0, column: 1 }, end: { line: 1, column: 3 }, isBoxSelect: false },
          fileName: 'test.txt',
          encoding: 'UTF-8',
          lineEnding: 'LF',
          tabSize: 4,
          clipboardText: '',
        },
        limits: { maxOps: 100, maxInsertCharsPerOp: 1000, maxTotalInsertChars: 10000 },
      },
    });

    expect(posted[0].ok).toBe(true);
    expect(posted[0].ops).toEqual([{ type: 'MessageBox', text: '1,2,2,2,4,4,1,0,0' }]);
  });
});

describe('MacroEngine Batch 2 API expansion (6 browser-safe APIs)', () => {
  it('supports BeginSelect, BeginBoxSelect, and ChangeTabWidth in replayMacroOps and validates bounds', () => {
    const buffer = new TextBuffer('\tabc\nあいう', 'LF');
    const ctx: MacroContext = {
      buffer,
      cursor: { line: 0, column: 2 },
      selection: null,
      tabSize: 4,
      bookmarkManager: new BookmarkManager(),
      setCursor: (p) => { ctx.cursor = p; },
      setSelection: (s) => { ctx.selection = s; },
      triggerChange: () => {},
    };

    replayMacroOps([{ type: 'BeginSelect' }], ctx);
    expect(ctx.selection).toEqual({
      start: { line: 0, column: 2 },
      end: { line: 0, column: 2 },
      isBoxSelect: false,
    });

    replayMacroOps([{ type: 'BeginBoxSelect' }], ctx);
    expect(ctx.selection).toEqual({
      start: { line: 0, column: 2 },
      end: { line: 0, column: 2 },
      isBoxSelect: true,
      boxStartCol: 5,
      boxEndCol: 5,
    });

    // ChangeTabWidth updates macro-local tabSize used by BeginBoxSelect / TABToSPACE
    ctx.cursor = { line: 0, column: 1 };
    replayMacroOps([{ type: 'ChangeTabWidth', width: 8 }, { type: 'BeginBoxSelect' }], ctx);
    expect(ctx.selection?.boxStartCol).toBe(8);

    // Boundary / invalid tab width rejected by validateMacroOps
    expect(() => validateMacroOps([{ type: 'ChangeTabWidth', width: 0 }], 100, 1000, 10000)).toThrow();
    expect(() => validateMacroOps([{ type: 'ChangeTabWidth', width: 65 }], 100, 1000, 10000)).toThrow();
  });

  it('supports BeginSelect, BeginBoxSelect, ChangeTabWidth, GetStrWidth, ErrorMsg, and WarnMsg in worker sandbox', () => {
    const workerSrc = buildMacroWorkerSource();
    const posted: Array<{ ok: boolean; error?: string; ops?: unknown[] }> = [];
    const fakeSelf = {
      postMessage: (msg: { ok: boolean; error?: string; ops?: unknown[] }) => posted.push(msg),
      onmessage: null as null | ((ev: { data: Record<string, unknown> }) => void),
    };
    const init = new Function('self', workerSrc);
    init(fakeSelf);

    fakeSelf.onmessage!({
      data: {
        script: `
          var prev = Editor.ChangeTabWidth(8);
          var invalidPrev = Editor.ChangeTabWidth(0);
          var w1 = Editor.GetStrWidth('a\\tb', 0);
          var w2 = Editor.GetStrWidth('あいう', 0);
          var wEmpty = Editor.GetStrWidth('', 0);
          var rErr = Editor.ErrorMsg('err');
          var rWarn = Editor.WarnMsg('warn');
          Editor.BeginSelect();
          Editor.BeginBoxSelect();
          Editor.MessageBox([prev, invalidPrev, w1, w2, wEmpty, rErr, rWarn].join(','));
        `,
        snapshot: {
          lines: ['\thello'],
          cursor: { line: 0, column: 1 },
          selection: null,
          fileName: 'test.txt',
          encoding: 'UTF-8',
          lineEnding: 'LF',
          tabSize: 4,
          clipboardText: '',
        },
        limits: { maxOps: 100, maxInsertCharsPerOp: 1000, maxTotalInsertChars: 10000 },
      },
    });

    expect(posted[0].ok).toBe(true);
    // prev=4, invalidPrev=8 (unchanged), w1='a'(1)+'\t'(7)+'b'(1)=9, w2=6, wEmpty=0, rErr=1, rWarn=1
    expect(posted[0].ops).toEqual([
      { type: 'ChangeTabWidth', width: 8 },
      { type: 'MessageBox', text: 'err' },
      { type: 'MessageBox', text: 'warn' },
      { type: 'BeginSelect' },
      { type: 'BeginBoxSelect' },
      { type: 'MessageBox', text: '4,8,9,6,0,1,1' },
    ]);
  });
});

describe('MacroEngine Phase A host-wired APIs (8 official APIs)', () => {
  it('replays CurLineTop/Center/Bottom, StatusMsg, and ChangeWrapColumn without moving cursor and tolerates missing callbacks', () => {
    const buffer = new TextBuffer('line1\nline2\nline3', 'LF');
    const scrollModes: string[] = [];
    const statusMsgs: Array<{ msg: string; flag?: number }> = [];
    const wrapCols: number[] = [];

    const ctx: MacroContext = {
      buffer,
      cursor: { line: 1, column: 2 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      setCursor: (p) => { ctx.cursor = p; },
      setSelection: (s) => { ctx.selection = s; },
      triggerChange: () => {},
      onScrollCursorLine: (m) => scrollModes.push(m),
      onStatusMessage: (msg, flag) => statusMsgs.push({ msg, flag }),
      onChangeWrapColumn: (col) => wrapCols.push(col),
    };

    replayMacroOps(
      [
        { type: 'CurLineTop' },
        { type: 'CurLineCenter' },
        { type: 'CurLineBottom' },
        { type: 'StatusMsg', text: 'hello status', flag: 1 },
        { type: 'ChangeWrapColumn', col: 120 },
      ],
      ctx
    );

    expect(scrollModes).toEqual(['top', 'center', 'bottom']);
    expect(statusMsgs).toEqual([{ msg: 'hello status', flag: 1 }]);
    expect(wrapCols).toEqual([120]);
    expect(ctx.cursor).toEqual({ line: 1, column: 2 });

    // Unwired environment must not throw
    const minimalCtx: MacroContext = {
      buffer,
      cursor: { line: 0, column: 0 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      setCursor: () => {},
      setSelection: () => {},
      triggerChange: () => {},
    };
    expect(() =>
      replayMacroOps(
        [
          { type: 'CurLineTop' },
          { type: 'CurLineCenter' },
          { type: 'CurLineBottom' },
          { type: 'StatusMsg', text: 'noop' },
          { type: 'ChangeWrapColumn', col: 80 },
        ],
        minimalCtx
      )
    ).not.toThrow();

    // Validation bounds
    expect(() => validateMacroOps([{ type: 'ChangeWrapColumn', col: 9 }], 100, 1000, 10000)).toThrow();
    expect(() => validateMacroOps([{ type: 'ChangeWrapColumn', col: 10241 }], 100, 1000, 10000)).toThrow();
    expect(() => validateMacroOps([{ type: 'StatusMsg', text: 'x'.repeat(2000) }], 100, 1000, 10000)).toThrow();
  });

  it('supports GetViewLines/Columns/Top, CurLine*, StatusMsg, and ChangeWrapColumn/Colm alias in worker sandbox', () => {
    const workerSrc = buildMacroWorkerSource();
    const posted: Array<{ ok: boolean; error?: string; ops?: unknown[] }> = [];
    const fakeSelf = {
      postMessage: (msg: { ok: boolean; error?: string; ops?: unknown[] }) => posted.push(msg),
      onmessage: null as null | ((ev: { data: Record<string, unknown> }) => void),
    };
    const init = new Function('self', workerSrc);
    init(fakeSelf);

    fakeSelf.onmessage!({
      data: {
        script: `
          var vl = Editor.GetViewLines();
          var vc = Editor.GetViewColumns();
          var vt = Editor.GetViewTop();
          var p1 = Editor.ChangeWrapColumn(100);
          var p2 = Editor.ChangeWrapColm(80);
          var p3 = Editor.ChangeWrapColm(0);
          var p4 = Editor.ChangeWrapColumn(5);
          Editor.CurLineTop();
          Editor.CurLineCenter();
          Editor.CurLineBottom();
          Editor.StatusMsg('done', 0);
          Editor.MessageBox([vl, vc, vt, p1, p2, p3, p4].join(','));
        `,
        snapshot: {
          lines: ['abc', 'def'],
          cursor: { line: 0, column: 0 },
          selection: null,
          fileName: 'view.txt',
          encoding: 'UTF-8',
          lineEnding: 'LF',
          tabSize: 4,
          viewLines: 30,
          viewColumns: 110,
          viewTop: 5,
          wrapColumn: 120,
          clipboardText: '',
        },
        limits: { maxOps: 100, maxInsertCharsPerOp: 1000, maxTotalInsertChars: 10000 },
      },
    });

    expect(posted[0].ok).toBe(true);
    expect(posted[0].ops).toEqual([
      { type: 'ChangeWrapColumn', col: 100 },
      { type: 'ChangeWrapColumn', col: 80 },
      { type: 'CurLineTop' },
      { type: 'CurLineCenter' },
      { type: 'CurLineBottom' },
      { type: 'StatusMsg', text: 'done', flag: 0 },
      { type: 'MessageBox', text: '30,110,5,120,100,80,80' },
    ]);

    // Defaults safely to 0 when snapshot view metrics are omitted
    posted.length = 0;
    fakeSelf.onmessage!({
      data: {
        script: `Editor.MessageBox([Editor.GetViewLines(), Editor.GetViewColumns(), Editor.GetViewTop()].join(','));`,
        snapshot: {
          lines: ['abc'],
          cursor: { line: 0, column: 0 },
          selection: null,
          fileName: 'view.txt',
          encoding: 'UTF-8',
          lineEnding: 'LF',
          tabSize: 4,
          clipboardText: '',
        },
        limits: { maxOps: 100, maxInsertCharsPerOp: 1000, maxTotalInsertChars: 10000 },
      },
    });
    expect(posted[0].ok).toBe(true);
    expect(posted[0].ops).toEqual([{ type: 'MessageBox', text: '0,0,0' }]);
  });
});

describe('MacroEngine Batch 3 API expansion (20 official A/B APIs)', () => {
  it('supports IndentSpace/UnindentSpace, Up2/Down2/_Sel, GoNext/PrevParagraph/_Sel, CopyLinesAsPassage, AddTail, InsertDate/Time, and kana aliases', () => {
    let copied = '';
    const buffer = new TextBuffer('p1 line1\np1 line2\n\np2 line1\np2 line2', 'LF');
    let lastSel: MacroContext['selection'] = null;
    const ctx: MacroContext = {
      buffer,
      cursor: { line: 0, column: 0 },
      selection: null,
      tabSize: 2,
      lineEnding: 'LF',
      bookmarkManager: new BookmarkManager(),
      setCursor: (p) => { ctx.cursor = p; },
      setSelection: (s) => { ctx.selection = s; lastSel = s; },
      triggerChange: () => {},
      setClipboardText: (t) => { copied = t; },
    };

    replayMacroOps([{ type: 'IndentSpace' }, { type: 'IndentSpace' }, { type: 'UnindentSpace' }], ctx);
    expect(buffer.getLine(0)).toBe('  p1 line1');

    replayMacroOps([{ type: 'Down2' }], ctx);
    expect(ctx.cursor.line).toBe(2);
    replayMacroOps([{ type: 'Up2_Sel' }], ctx);
    expect(ctx.cursor.line).toBe(0);
    expect(ctx.selection).not.toBeNull();

    ctx.selection = null;
    replayMacroOps([{ type: 'GoNextParagraph' }], ctx);
    expect(ctx.cursor.line).toBe(3);
    replayMacroOps([{ type: 'GoPrevParagraph' }], ctx);
    expect(ctx.cursor.line).toBe(0);

    replayMacroOps([{ type: 'GoNextParagraph_Sel' }], ctx);
    expect(ctx.cursor.line).toBe(3);
    expect((lastSel as MacroContext['selection'])?.start.line).toBe(0);
    replayMacroOps([{ type: 'GoPrevParagraph_Sel' }], ctx);
    expect(ctx.cursor.line).toBe(0);

    ctx.selection = { start: { line: 0, column: 0 }, end: { line: 1, column: 3 }, isBoxSelect: false };
    replayMacroOps([{ type: 'CopyLinesAsPassage' }], ctx);
    expect(copied).toBe('>   p1 line1\n> p1 line2\n');

    replayMacroOps([{ type: 'AddTail', text: '\nEND' }], ctx);
    expect(buffer.getLine(buffer.getLineCount() - 1)).toBe('END');

    const dateBuf = new TextBuffer('', 'LF');
    const dateCtx: MacroContext = {
      ...ctx,
      buffer: dateBuf,
      cursor: { line: 0, column: 0 },
      selection: null,
    };
    replayMacroOps([{ type: 'InsertDate' }, { type: 'InsText', text: ' ' }, { type: 'InsertTime' }], dateCtx);
    expect(dateBuf.getLine(0)).toMatch(/^\d{4}\/\d{2}\/\d{2} \d{2}:\d{2}:\d{2}$/);

    const kanaBuf = new TextBuffer('アイウ', 'LF');
    const kanaCtx: MacroContext = {
      ...ctx,
      buffer: kanaBuf,
      cursor: { line: 0, column: 0 },
      selection: null,
    };
    replayMacroOps([{ type: 'ToHankata' }], kanaCtx);
    expect(kanaBuf.getLine(0)).toBe('ｱｲｳ');
    replayMacroOps([{ type: 'HanKataToZenKata' }], kanaCtx);
    expect(kanaBuf.getLine(0)).toBe('アイウ');
    replayMacroOps([{ type: 'ToHankata' }, { type: 'HanKataToZenHira' }], kanaCtx);
    expect(kanaBuf.getLine(0)).toBe('あいう');
  });

  it('supports GetStrLayoutLength, LineColumnToIndex, and LineIndexToColumn inside worker sandbox', () => {
    const workerSrc = buildMacroWorkerSource();
    const posted: Array<{ ok: boolean; error?: string; ops?: unknown[] }> = [];
    const fakeSelf = {
      postMessage: (msg: { ok: boolean; error?: string; ops?: unknown[] }) => posted.push(msg),
      onmessage: null as null | ((ev: { data: Record<string, unknown> }) => void),
    };
    const init = new Function('self', workerSrc);
    init(fakeSelf);

    fakeSelf.onmessage!({
      data: {
        script: `
          var len = Editor.GetStrLayoutLength('aあ', 0);
          var idx = Editor.LineColumnToIndex(1, 4);
          var col = Editor.LineIndexToColumn(1, 3);
          Editor.MessageBox([len, idx, col].join(','));
        `,
        snapshot: {
          lines: ['aあb'],
          cursor: { line: 0, column: 0 },
          selection: null,
          fileName: 'k.txt',
          encoding: 'UTF-8',
          lineEnding: 'LF',
          tabSize: 4,
          clipboardText: '',
        },
        limits: { maxOps: 100, maxInsertCharsPerOp: 1000, maxTotalInsertChars: 10000 },
      },
    });

    expect(posted[0].ok).toBe(true);
    // 'aあ' width=3; on 'aあb': col 4 (1-based => vCol 3) is index 3 (1-based 'b'); index 3 ('b') starts at vCol 3 => col 4
    expect(posted[0].ops).toEqual([{ type: 'MessageBox', text: '3,3,4' }]);
  });
});

describe('MacroEngine Batch 4 API expansion (16 BoxSel + 4 query APIs)', () => {
  it('supports all 16 *_BoxSel cursor movement commands in replayMacroOps', () => {
    const buffer = new TextBuffer(Array.from({ length: 40 }, (_, i) => `line${i} wordA wordB`).join('\n'), 'LF');
    let lastSel: MacroContext['selection'] = null;
    const ctx: MacroContext = {
      buffer,
      cursor: { line: 5, column: 2 },
      selection: null,
      tabSize: 4,
      bookmarkManager: new BookmarkManager(),
      setCursor: (p) => { ctx.cursor = p; },
      setSelection: (s) => { ctx.selection = s; lastSel = s; },
      triggerChange: () => {},
    };

    replayMacroOps([{ type: 'Down_BoxSel' }], ctx);
    expect(ctx.cursor.line).toBe(6);
    expect((lastSel as MacroContext['selection'])?.isBoxSelect).toBe(true);

    replayMacroOps([{ type: 'Up_BoxSel' }], ctx);
    expect(ctx.cursor.line).toBe(5);
    replayMacroOps([{ type: 'Down2_BoxSel' }], ctx);
    expect(ctx.cursor.line).toBe(7);
    replayMacroOps([{ type: 'Up2_BoxSel' }], ctx);
    expect(ctx.cursor.line).toBe(5);
    replayMacroOps([{ type: 'Right_BoxSel' }], ctx);
    expect(ctx.cursor.column).toBe(3);
    replayMacroOps([{ type: 'Left_BoxSel' }], ctx);
    expect(ctx.cursor.column).toBe(2);
    replayMacroOps([{ type: 'WordRight_BoxSel' }], ctx);
    expect(ctx.cursor.column).toBeGreaterThan(2);
    replayMacroOps([{ type: 'WordLeft_BoxSel' }], ctx);
    expect(ctx.cursor.column).toBe(0);
    replayMacroOps([{ type: 'GoLineEnd_BoxSel' }], ctx);
    expect(ctx.cursor.column).toBe(buffer.getLine(5).length);
    replayMacroOps([{ type: 'GoLineTop_BoxSel' }], ctx);
    expect(ctx.cursor.column).toBe(0);
    replayMacroOps([{ type: 'PageDown_BoxSel' }], ctx);
    expect(ctx.cursor.line).toBe(30);
    replayMacroOps([{ type: 'PageUp_BoxSel' }], ctx);
    expect(ctx.cursor.line).toBe(5);
    replayMacroOps([{ type: 'HalfPageDown_BoxSel' }], ctx);
    expect(ctx.cursor.line).toBe(17);
    replayMacroOps([{ type: 'HalfPageUp_BoxSel' }], ctx);
    expect(ctx.cursor.line).toBe(5);
    replayMacroOps([{ type: 'GoFileEnd_BoxSel' }], ctx);
    expect(ctx.cursor.line).toBe(39);
    replayMacroOps([{ type: 'GoFileTop_BoxSel' }], ctx);
    expect(ctx.cursor).toEqual({ line: 0, column: 0 });
    expect((lastSel as MacroContext['selection'])?.isBoxSelect).toBe(true);
  });

  it('supports CompareVersion, GetDefaultCharLength, IsCurTypeExt, and IsSameTypeExt in worker sandbox', () => {
    const workerSrc = buildMacroWorkerSource();
    const posted: Array<{ ok: boolean; error?: string; ops?: unknown[] }> = [];
    const fakeSelf = {
      postMessage: (msg: { ok: boolean; error?: string; ops?: unknown[] }) => posted.push(msg),
      onmessage: null as null | ((ev: { data: Record<string, unknown> }) => void),
    };
    const init = new Function('self', workerSrc);
    init(fakeSelf);

    fakeSelf.onmessage!({
      data: {
        script: `
          var r = [
            Editor.CompareVersion('2.4.3.7173', '2.4.2.0'),
            Editor.CompareVersion('2.4.3', '2.4.3.0'),
            Editor.CompareVersion('1.0', '2.0'),
            Editor.GetDefaultCharLength(),
            Editor.IsCurTypeExt('.CPP'),
            Editor.IsCurTypeExt('txt'),
            Editor.IsSameTypeExt('c', 'hpp'),
            Editor.IsSameTypeExt('c', 'txt')
          ].join(',');
          Editor.MessageBox(r);
        `,
        snapshot: {
          lines: ['int main() {}'],
          cursor: { line: 0, column: 0 },
          selection: null,
          fileName: 'main.cpp',
          typeExtensions: 'c,cpp,h,hpp',
          encoding: 'UTF-8',
          lineEnding: 'LF',
          tabSize: 4,
          clipboardText: '',
        },
        limits: { maxOps: 100, maxInsertCharsPerOp: 1000, maxTotalInsertChars: 10000 },
      },
    });

    expect(posted[0].ok).toBe(true);
    expect(posted[0].ops).toEqual([{ type: 'MessageBox', text: '1,0,-1,1,1,0,1,0' }]);
  });

  it('dispatches all 20 tab/window macro APIs via onTabWindowAction and safely no-ops when unwired', async () => {
    const actions = [
      'FileNew', 'FileClose', 'WinClose', 'WinCloseAll', 'GroupClose',
      'TabMoveRight', 'TabMoveLeft', 'TabCloseOther', 'TabCloseLeft', 'TabCloseRight',
      'NextWindow', 'PrevWindow', 'SplitWinV', 'SplitWinH', 'SplitWinVH',
      'ShowToolbar', 'ShowFunckey', 'ShowTab', 'ShowStatusbar', 'ShowMiniMap',
    ] as const;

    // 1. Worker sandbox emits all 20 ops cleanly
    const workerSrc = buildMacroWorkerSource();
    const posted: Array<{ ok: boolean; error?: string; ops?: unknown[] }> = [];
    const fakeSelf = {
      postMessage: (msg: { ok: boolean; error?: string; ops?: unknown[] }) => posted.push(msg),
      onmessage: null as null | ((ev: { data: Record<string, unknown> }) => void),
    };
    const init = new Function('self', workerSrc);
    init(fakeSelf);

    fakeSelf.onmessage!({
      data: {
        script: actions.map((name) => `Editor.${name}();`).join('\n'),
        snapshot: {
          lines: ['hello'],
          cursor: { line: 0, column: 0 },
          selection: null,
          fileName: 'test.txt',
          encoding: 'UTF-8',
          lineEnding: 'LF',
          tabSize: 4,
          clipboardText: '',
        },
        limits: { maxOps: 100, maxInsertCharsPerOp: 1000, maxTotalInsertChars: 10000 },
      },
    });
    expect(posted[0].ok).toBe(true);
    expect(posted[0].ops).toEqual(actions.map((type) => ({ type })));

    // 2. Pure .mac execution via executeMacro dispatches all 20 actions in order
    const received: string[] = [];
    const ctx: MacroContext = {
      buffer: new TextBuffer('hello', 'LF'),
      cursor: { line: 0, column: 0 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      setCursor: vi.fn(),
      setSelection: vi.fn(),
      triggerChange: vi.fn(),
      onTabWindowAction: (action) => received.push(action),
    };
    await MacroEngine.executeMacro(actions.map((name) => `S_${name}(0);`).join('\n'), ctx);
    expect(received).toEqual([...actions]);

    // 3. Unwired context safely no-ops without throwing
    const unwiredCtx: MacroContext = {
      buffer: new TextBuffer('hello', 'LF'),
      cursor: { line: 0, column: 0 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      setCursor: vi.fn(),
      setSelection: vi.fn(),
      triggerChange: vi.fn(),
    };
    expect(() => replayMacroOps(actions.map((type) => ({ type })), unwiredCtx)).not.toThrow();
  });

  it('dispatches all 21 file/reopen/print/browse/viewmode macro APIs via onFileAction and safely no-ops when unwired', async () => {
    const actions = [
      'FileSave', 'FileSaveAll', 'FileSaveAsDialog', 'FileCloseOpen',
      'FileReopen', 'FileReopenSJIS', 'FileReopenJIS', 'FileReopenEUC', 'FileReopenLatin1',
      'FileReopenUNICODE', 'FileReopenUNICODEBE', 'FileReopenUTF8', 'FileReopenUTF7', 'FileReopenCESU8',
      'Print', 'PrintDialog', 'PrintPreview', 'PrintPageSetup', 'Browse', 'ViewMode', 'ReadOnly',
    ] as const;

    // 1. Worker sandbox emits all 21 ops cleanly (including optional arg on FileReopen*)
    const workerSrc = buildMacroWorkerSource();
    const posted: Array<{ ok: boolean; error?: string; ops?: unknown[] }> = [];
    const fakeSelf = {
      postMessage: (msg: { ok: boolean; error?: string; ops?: unknown[] }) => posted.push(msg),
      onmessage: null as null | ((ev: { data: Record<string, unknown> }) => void),
    };
    const init = new Function('self', workerSrc);
    init(fakeSelf);

    fakeSelf.onmessage!({
      data: {
        script: actions.map((name) => (name.startsWith('FileReopen') ? `Editor.${name}(0);` : `Editor.${name}();`)).join('\n'),
        snapshot: {
          lines: ['hello'],
          cursor: { line: 0, column: 0 },
          selection: null,
          fileName: 'test.txt',
          encoding: 'UTF-8',
          lineEnding: 'LF',
          tabSize: 4,
          clipboardText: '',
        },
        limits: { maxOps: 100, maxInsertCharsPerOp: 1000, maxTotalInsertChars: 10000 },
      },
    });
    expect(posted[0].ok).toBe(true);
    expect(posted[0].ops).toEqual(actions.map((type) => ({ type })));

    // 2. Pure .mac execution via executeMacro dispatches all 20 actions in order
    const received: string[] = [];
    const ctx: MacroContext = {
      buffer: new TextBuffer('hello', 'LF'),
      cursor: { line: 0, column: 0 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      setCursor: vi.fn(),
      setSelection: vi.fn(),
      triggerChange: vi.fn(),
      onFileAction: (action) => received.push(action),
    };
    await MacroEngine.executeMacro(actions.map((name) => `S_${name}(0);`).join('\n'), ctx);
    expect(received).toEqual([...actions]);

    // 3. Unwired context safely no-ops without throwing
    const unwiredCtx: MacroContext = {
      buffer: new TextBuffer('hello', 'LF'),
      cursor: { line: 0, column: 0 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      setCursor: vi.fn(),
      setSelection: vi.fn(),
      triggerChange: vi.fn(),
    };
    expect(() => replayMacroOps(actions.map((type) => ({ type })), unwiredCtx)).not.toThrow();
  });

  it('dispatches all 20 search/Grep/TagJump/Diff/Bookmark/FuncList macro APIs via onSearchAction and safely no-ops when unwired', async () => {
    const script = [
      'Editor.SearchDialog();',
      'Editor.ReplaceDialog();',
      'Editor.SearchStartPos();',
      'Editor.Grep("foo", "*.ts", ".", 2);',
      'Editor.GrepReplace("foo", "bar", "*.ts", ".");',
      'Editor.Outline(0);',
      'Editor.TagJump();',
      'Editor.TagJumpBack();',
      'Editor.DirectTagJump();',
      'Editor.KeywordTagJump("myFunc");',
      'Editor.Compare();',
      'Editor.DiffDialog();',
      'Editor.Diff("other.txt", 0);',
      'Editor.DiffNext();',
      'Editor.DiffPrev();',
      'Editor.DiffReset();',
      'Editor.BookmarkView();',
      'Editor.BookmarkPattern("TODO", 4);',
      'Editor.FuncListNext();',
      'Editor.FuncListPrev();',
    ].join('\n');

    const expectedOps = [
      { type: 'SearchDialog' },
      { type: 'ReplaceDialog' },
      { type: 'SearchStartPos' },
      { type: 'Grep', pattern: 'foo', file: '*.ts', folder: '.', option: 2 },
      { type: 'GrepReplace', pattern: 'foo', replace: 'bar', file: '*.ts', folder: '.' },
      { type: 'Outline', mode: 0 },
      { type: 'TagJump' },
      { type: 'TagJumpBack' },
      { type: 'DirectTagJump' },
      { type: 'KeywordTagJump', keyword: 'myFunc' },
      { type: 'Compare' },
      { type: 'DiffDialog' },
      { type: 'Diff', path: 'other.txt', option: 0 },
      { type: 'DiffNext' },
      { type: 'DiffPrev' },
      { type: 'DiffReset' },
      { type: 'BookmarkView' },
      { type: 'BookmarkPattern', pattern: 'TODO', option: 4 },
      { type: 'FuncListNext' },
      { type: 'FuncListPrev' },
    ];

    // 1. Worker sandbox emits all 20 ops with arguments intact
    const workerSrc = buildMacroWorkerSource();
    const posted: Array<{ ok: boolean; error?: string; ops?: unknown[] }> = [];
    const fakeSelf = {
      postMessage: (msg: { ok: boolean; error?: string; ops?: unknown[] }) => posted.push(msg),
      onmessage: null as null | ((ev: { data: Record<string, unknown> }) => void),
    };
    const init = new Function('self', workerSrc);
    init(fakeSelf);

    fakeSelf.onmessage!({
      data: {
        script,
        snapshot: {
          lines: ['hello'],
          cursor: { line: 0, column: 0 },
          selection: null,
          fileName: 'test.txt',
          encoding: 'UTF-8',
          lineEnding: 'LF',
          tabSize: 4,
          clipboardText: '',
        },
        limits: { maxOps: 100, maxInsertCharsPerOp: 1000, maxTotalInsertChars: 10000 },
      },
    });
    expect(posted[0].ok).toBe(true);
    expect(posted[0].ops).toEqual(expectedOps);

    // 2. replayMacroOps dispatches all 20 actions in order
    const received: unknown[] = [];
    const ctx: MacroContext = {
      buffer: new TextBuffer('hello', 'LF'),
      cursor: { line: 0, column: 0 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      setCursor: vi.fn(),
      setSelection: vi.fn(),
      triggerChange: vi.fn(),
      onSearchAction: (action) => received.push(action),
    };
    replayMacroOps(expectedOps as MacroOp[], ctx);
    expect(received).toEqual(expectedOps);

    // 3. Pure .mac execution works for zero-arg commands
    const zeroArgNames = [
      'SearchDialog', 'ReplaceDialog', 'SearchStartPos',
      'TagJump', 'TagJumpBack', 'DirectTagJump',
      'Compare', 'DiffDialog', 'DiffNext', 'DiffPrev', 'DiffReset',
      'BookmarkView', 'FuncListNext', 'FuncListPrev',
    ] as const;
    const receivedMac: string[] = [];
    const macCtx: MacroContext = {
      buffer: new TextBuffer('hello', 'LF'),
      cursor: { line: 0, column: 0 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      setCursor: vi.fn(),
      setSelection: vi.fn(),
      triggerChange: vi.fn(),
      onSearchAction: (action) => receivedMac.push(action.type),
    };
    await MacroEngine.executeMacro(zeroArgNames.map((n) => `S_${n}(0);`).join('\n'), macCtx);
    expect(receivedMac).toEqual([...zeroArgNames]);

    // 4. Unwired context safely no-ops without throwing
    const unwiredCtx: MacroContext = {
      buffer: new TextBuffer('hello', 'LF'),
      cursor: { line: 0, column: 0 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      setCursor: vi.fn(),
      setSelection: vi.fn(),
      triggerChange: vi.fn(),
    };
    expect(() => replayMacroOps(expectedOps as MacroOp[], unwiredCtx)).not.toThrow();
  });

  it('supports Cookie APIs (GetCookie/GetCookieDefault/SetCookie/DeleteCookie/GetCookieNames) with limits and isolated persistence', () => {
    const workerSrc = buildMacroWorkerSource();
    const posted: Array<{ ok: boolean; error?: string; ops?: unknown[] }> = [];
    const fakeSelf = {
      postMessage: (msg: { ok: boolean; error?: string; ops?: unknown[] }) => posted.push(msg),
      onmessage: null as null | ((ev: { data: Record<string, unknown> }) => void),
    };
    new Function('self', workerSrc)(fakeSelf);

    fakeSelf.onmessage!({
      data: {
        script: `
          var results = [
            Editor.GetCookie('window', 'missing'),
            Editor.GetCookieDefault('window', 'missing', 'fallback'),
            Editor.SetCookie('window', 'foo', 'bar'),
            Editor.SetCookie('window', 'baz_1', 'qux'),
            Editor.GetCookie('window', 'foo'),
            Editor.GetCookieNames('window'),
            Editor.SetCookie('invalid', 'foo', 'bar'),
            Editor.SetCookie('window', 'bad-key!', 'bar'),
            Editor.SetCookie('window', 'too_big', 'x'.repeat(5000)),
            Editor.DeleteCookie('window', 'foo'),
            Editor.GetCookie('window', 'foo'),
            Editor.DeleteCookie('window', 'foo'),
            Editor.GetCookieNames('window'),
            Editor.GetCookie('document', 'docKey')
          ];
          Editor.MessageBox(JSON.stringify(results));
        `,
        snapshot: {
          lines: ['hello'],
          cursor: { line: 0, column: 0 },
          selection: null,
          fileName: 'test.txt',
          encoding: 'UTF-8',
          lineEnding: 'LF',
          tabSize: 4,
          macroCookies: { window: {}, document: { docKey: 'docVal' } },
          clipboardText: '',
        },
        limits: { maxOps: 100, maxInsertCharsPerOp: 1000, maxTotalInsertChars: 10000 },
      },
    });

    expect(posted[0].ok).toBe(true);
    expect(posted[0].ops).toEqual([
      { type: 'SetCookie', scope: 'window', key: 'foo', value: 'bar' },
      { type: 'SetCookie', scope: 'window', key: 'baz_1', value: 'qux' },
      { type: 'DeleteCookie', scope: 'window', key: 'foo' },
      {
        type: 'MessageBox',
        text: JSON.stringify([
          '', 'fallback', 1, 1, 'bar', 'foo,baz_1', 0, 0, 0, 1, '', 0, 'baz_1', 'docVal',
        ]),
      },
    ]);
  });

  it('supports Layout/Logic line conversion, GetLineAttribute, IsShownStatus, DrawSwitch, and ChangeInsertSpace', () => {
    const workerSrc = buildMacroWorkerSource();
    const posted: Array<{ ok: boolean; error?: string; ops?: unknown[] }> = [];
    const fakeSelf = {
      postMessage: (msg: { ok: boolean; error?: string; ops?: unknown[] }) => posted.push(msg),
      onmessage: null as null | ((ev: { data: Record<string, unknown> }) => void),
    };
    new Function('self', workerSrc)(fakeSelf);

    fakeSelf.onmessage!({
      data: {
        script: `
          var results = [
            Editor.LogicToLayoutLineNum(1, 1),
            Editor.LogicToLayoutLineNum(2, 1),
            Editor.LogicToLayoutLineNum(2, 12),
            Editor.LayoutToLogicLineNum(1),
            Editor.LayoutToLogicLineNum(2),
            Editor.LayoutToLogicLineNum(3),
            Editor.LayoutToLogicLineNum(99),
            Editor.GetLineAttribute(1, 0),
            Editor.GetLineAttribute(2, 0),
            Editor.GetLineAttribute(2, 2),
            Editor.GetLineAttribute(0, 2),
            Editor.IsShownStatus(),
            Editor.GetDrawSwitch(),
            Editor.SetDrawSwitch(0),
            Editor.GetDrawSwitch(),
            Editor.SetDrawSwitch(1),
            Editor.ChangeInsertSpace(1),
            Editor.ChangeInsertSpace(-1)
          ];
          Editor.MessageBox(JSON.stringify(results));
        `,
        snapshot: {
          lines: ['short', '123456789012345', 'end'],
          cursor: { line: 1, column: 0 },
          selection: null,
          bookmarks: [1],
          modifiedLines: [1],
          fileName: 'test.txt',
          encoding: 'UTF-8',
          lineEnding: 'LF',
          tabSize: 4,
          wrapColumn: 10,
          isShownStatus: true,
          insertSpacesForTab: false,
          clipboardText: '',
        },
        limits: { maxOps: 100, maxInsertCharsPerOp: 1000, maxTotalInsertChars: 10000 },
      },
    });

    expect(posted[0].ok).toBe(true);
    expect(posted[0].ops).toEqual([
      { type: 'SetDrawSwitch', flag: 0 },
      { type: 'SetDrawSwitch', flag: 1 },
      { type: 'ChangeInsertSpace', mode: 1 },
      {
        type: 'MessageBox',
        text: JSON.stringify([
          1, 2, 3, 1, 2, 2, 0,
          0, 1, 1, 1,
          1,
          1, 1, 0, 0,
          0, 1,
        ]),
      },
    ]);

    // Host replay invokes callbacks properly
    const setDraw = vi.fn();
    const setInsSpace = vi.fn();
    const setCookie = vi.fn();
    const delCookie = vi.fn();
    replayMacroOps(
      [
        { type: 'SetCookie', scope: 'window', key: 'k', value: 'v' },
        { type: 'DeleteCookie', scope: 'window', key: 'k' },
        { type: 'SetDrawSwitch', flag: 0 },
        { type: 'ChangeInsertSpace', mode: 1 },
      ],
      {
        buffer: new TextBuffer('hello', 'LF'),
        cursor: { line: 0, column: 0 },
        selection: null,
        bookmarkManager: new BookmarkManager(),
        setCursor: vi.fn(),
        setSelection: vi.fn(),
        triggerChange: vi.fn(),
        onSetCookie: setCookie,
        onDeleteCookie: delCookie,
        onSetDrawSwitch: setDraw,
        onChangeInsertSpace: setInsSpace,
      }
    );
    expect(setCookie).toHaveBeenCalledWith('window', 'k', 'v');
    expect(delCookie).toHaveBeenCalledWith('window', 'k');
    expect(setDraw).toHaveBeenCalledWith(false);
    expect(setInsSpace).toHaveBeenCalledWith(true);
  });

  it('dispatches all 16 mode/type/setting/UI macro APIs via onModeAction and safely no-ops when unwired', async () => {
    const script = [
      'Editor.ChgmodINS();',
      'Editor.ChgCharSet(4, 1);',
      'Editor.ChgmodEOL(3);',
      'Editor.TypeList();',
      'Editor.ChangeType(2);',
      'Editor.OptionType();',
      'Editor.OptionCommon();',
      'Editor.OptionFavorite();',
      'Editor.SelectFont();',
      'Editor.SetFontSize(100, 0, 0);',
      'Editor.WrapWindowWidth();',
      'Editor.TextWrapMethod(2);',
      'Editor.SetMsgQuoteStr("> ");',
      'Editor.ToggleKeyHelpSearch(1);',
      'Editor.CommandList();',
      'Editor.About();',
    ].join('\n');

    const expectedOps = [
      { type: 'ChgmodINS' },
      { type: 'ChgCharSet', code: 4, bom: 1 },
      { type: 'ChgmodEOL', eol: 3 },
      { type: 'TypeList' },
      { type: 'ChangeType', index: 2 },
      { type: 'OptionType' },
      { type: 'OptionCommon' },
      { type: 'OptionFavorite' },
      { type: 'SelectFont' },
      { type: 'SetFontSize', size: 100, shift: 0, mode: 0 },
      { type: 'WrapWindowWidth' },
      { type: 'TextWrapMethod', method: 2 },
      { type: 'SetMsgQuoteStr', quote: '> ' },
      { type: 'ToggleKeyHelpSearch', mode: 1 },
      { type: 'CommandList' },
      { type: 'About' },
    ];

    const workerSrc = buildMacroWorkerSource();
    const posted: Array<{ ok: boolean; error?: string; ops?: unknown[] }> = [];
    const fakeSelf = {
      postMessage: (msg: { ok: boolean; error?: string; ops?: unknown[] }) => posted.push(msg),
      onmessage: null as null | ((ev: { data: Record<string, unknown> }) => void),
    };
    new Function('self', workerSrc)(fakeSelf);

    fakeSelf.onmessage!({
      data: {
        script,
        snapshot: {
          lines: ['hello'],
          cursor: { line: 0, column: 0 },
          selection: null,
          fileName: 'test.txt',
          encoding: 'UTF-8',
          lineEnding: 'LF',
          tabSize: 4,
          clipboardText: '',
        },
        limits: { maxOps: 100, maxInsertCharsPerOp: 1000, maxTotalInsertChars: 10000 },
      },
    });
    expect(posted[0].ok).toBe(true);
    expect(posted[0].ops).toEqual(expectedOps);

    const received: unknown[] = [];
    replayMacroOps(expectedOps as MacroOp[], {
      buffer: new TextBuffer('hello', 'LF'),
      cursor: { line: 0, column: 0 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      setCursor: vi.fn(),
      setSelection: vi.fn(),
      triggerChange: vi.fn(),
      onModeAction: (action) => received.push(action),
    });
    expect(received).toEqual(expectedOps);

    // Pure .mac execution works for zero-arg commands
    const zeroArgNames = [
      'ChgmodINS', 'TypeList', 'OptionType', 'OptionCommon',
      'OptionFavorite', 'SelectFont', 'WrapWindowWidth', 'CommandList', 'About',
    ] as const;
    const receivedMac: string[] = [];
    await MacroEngine.executeMacro(zeroArgNames.map((n) => `S_${n}(0);`).join('\n'), {
      buffer: new TextBuffer('hello', 'LF'),
      cursor: { line: 0, column: 0 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      setCursor: vi.fn(),
      setSelection: vi.fn(),
      triggerChange: vi.fn(),
      onModeAction: (action) => receivedMac.push(action.type),
    });
    expect(receivedMac).toEqual([...zeroArgNames]);

    // Unwired context safely no-ops
    expect(() =>
      replayMacroOps(expectedOps as MacroOp[], {
        buffer: new TextBuffer('hello', 'LF'),
        cursor: { line: 0, column: 0 },
        selection: null,
        bookmarkManager: new BookmarkManager(),
        setCursor: vi.fn(),
        setSelection: vi.fn(),
        triggerChange: vi.fn(),
      })
    ).not.toThrow();
  });

  it('resolves SetFontSize using official v2.4.3 1/10pt units, 8..72pt clamp, and step shifts', () => {
    // 絶対指定（1/10pt 単位・段階ステップへ丸めない）
    expect(resolveMacroFontSizePt(12, 100, 0)).toBe(10);
    expect(resolveMacroFontSizePt(12, 105, 0)).toBe(10.5);
    // 範囲外クランプ（80..720 -> 8..72pt）
    expect(resolveMacroFontSizePt(12, 50, 0)).toBe(8);
    expect(resolveMacroFontSizePt(12, 999, 0)).toBe(72);
    // 相対指定（int1=0 のとき int2 で段階ステップ移動）
    expect(resolveMacroFontSizePt(10, 0, 1)).toBe(11);
    expect(resolveMacroFontSizePt(10, 0, -1)).toBe(9);
    expect(resolveMacroFontSizePt(10, 0, -10)).toBe(8);
    expect(resolveMacroFontSizePt(10, 0, 20)).toBe(72);
    expect(resolveMacroFontSizePt(10.5, 0, 1)).toBe(11);
    expect(resolveMacroFontSizePt(12, 0, 0)).toBe(12);
  });

  it('supports Base64Decode, Uudecode, CtrlCode, CopyColorHtml, CopyKeyBindList, PasteBox, InsBoxText, InsertFileUsedRecently, and code conversion ops', async () => {
    // 1. Base64Decode valid & invalid
    expect(decodeBase64ToText('44GT44KT44Gr44Gh44Gv')).toEqual({ ok: true, text: 'こんにちは' });
    expect(decodeBase64ToText('!!!not-base64!!!')).toEqual({ ok: false });

    // 2. Uudecode valid & invalid
    const uuSample = 'begin 644 hi.txt\n%2&5L;&\\`\n`\nend\n';
    expect(decodeUuencodeToText(uuSample)).toEqual({ ok: true, text: 'Hello' });
    expect(decodeUuencodeToText('invalid uu')).toEqual({ ok: false });

    // 3. Invalid Base64 (with selection) leaves buffer unchanged and reports status; unselected also no-ops
    const bufInvalid = new TextBuffer('!!!bad!!!', 'LF');
    const statuses: string[] = [];
    replayMacroOps([{ type: 'Base64Decode' }], {
      buffer: bufInvalid,
      cursor: { line: 0, column: 0 },
      selection: { start: { line: 0, column: 0 }, end: { line: 0, column: 9 }, isBoxSelect: false },
      bookmarkManager: new BookmarkManager(),
      setCursor: vi.fn(),
      setSelection: vi.fn(),
      triggerChange: vi.fn(),
      onStatusMessage: (m) => statuses.push(m),
    });
    expect(bufInvalid.getText()).toBe('!!!bad!!!');
    expect(statuses.length).toBe(1);

    const bufUnselected = new TextBuffer('44GT44KT44Gr44Gh44Gv', 'LF');
    const unselectedStatuses: string[] = [];
    replayMacroOps([{ type: 'Base64Decode' }], {
      buffer: bufUnselected,
      cursor: { line: 0, column: 0 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      setCursor: vi.fn(),
      setSelection: vi.fn(),
      triggerChange: vi.fn(),
      onStatusMessage: (m) => unselectedStatuses.push(m),
    });
    expect(bufUnselected.getText()).toBe('44GT44KT44Gr44Gh44Gv');
    expect(unselectedStatuses.length).toBe(1);

    // 4. CopyColorHtml / CopyColorHtmlWithLineNumber escape HTML safely
    const bufHtml = new TextBuffer('<script>alert(1)</script>\nline2', 'LF');
    let copied = '';
    replayMacroOps([{ type: 'CopyColorHtmlWithLineNumber' }], {
      buffer: bufHtml,
      cursor: { line: 0, column: 0 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      setCursor: vi.fn(),
      setSelection: vi.fn(),
      triggerChange: vi.fn(),
      setClipboardText: (t) => { copied = t; },
    });
    expect(copied).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(copied).not.toContain('<script>');
    expect(copied).toContain('   1:</span>');
    expect(copied).toContain('   2:</span>');

    // 5. InsBoxText & PasteBox insert across lines at start column
    const bufBox = new TextBuffer('aaa\nbbb\nccc', 'LF');
    replayMacroOps([{ type: 'InsBoxText', text: '1\n2' }], {
      buffer: bufBox,
      cursor: { line: 0, column: 1 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      setCursor: vi.fn(),
      setSelection: vi.fn(),
      triggerChange: vi.fn(),
    });
    expect(bufBox.getText()).toBe('a1aa\nb2bb\nccc');

    const bufPasteBox = new TextBuffer('xxx\nyyy', 'LF');
    replayMacroOps([{ type: 'PasteBox', opt: 0 }], {
      buffer: bufPasteBox,
      cursor: { line: 0, column: 2 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      setCursor: vi.fn(),
      setSelection: vi.fn(),
      triggerChange: vi.fn(),
      clipboardText: 'A\nB',
    });
    expect(bufPasteBox.getText()).toBe('xxAx\nyyBy');
    expect(MacroEngine.scriptMayReadClipboard('S_PasteBox(0);')).toBe(true);

    // 6. CtrlCode inserts control character 0x01
    const bufCtrl = new TextBuffer('ab', 'LF');
    replayMacroOps([{ type: 'CtrlCode', code: 1 }], {
      buffer: bufCtrl,
      cursor: { line: 0, column: 1 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      setCursor: vi.fn(),
      setSelection: vi.fn(),
      triggerChange: vi.fn(),
    });
    expect(bufCtrl.getText()).toBe('a\x01b');

    // 7. Code conversion & clipboard/recent callbacks dispatch cleanly
    const codeModes: string[] = [];
    const copyKeys = vi.fn();
    const insertRecent = vi.fn();
    const allCodeOps = [
      'AutoToSJIS', 'JIStoSJIS', 'EUCtoSJIS', 'CodeCnvUNICODEtoSJIS',
      'CodeCnvUNICODEBEtoSJIS', 'UTF8toSJIS', 'UTF7toSJIS', 'SJIStoJIS', 'SJIStoEUC', 'SJIStoUTF8', 'SJIStoUTF7',
    ] as const;
    await MacroEngine.executeMacro(
      [...allCodeOps, 'CopyKeyBindList', 'InsertFileUsedRecently', 'CopyColorHtml'].map((n) => `S_${n}(0);`).join('\n'),
      {
        buffer: new TextBuffer('x', 'LF'),
        cursor: { line: 0, column: 0 },
        selection: null,
        bookmarkManager: new BookmarkManager(),
        setCursor: vi.fn(),
        setSelection: vi.fn(),
        triggerChange: vi.fn(),
        onCodeCnvAction: (m) => codeModes.push(m),
        onCopyKeyBindList: copyKeys,
        onInsertRecentFiles: insertRecent,
        setClipboardText: vi.fn(),
      }
    );
    expect(codeModes).toEqual([...allCodeOps]);
    expect(copyKeys).toHaveBeenCalledTimes(1);
    expect(insertRecent).toHaveBeenCalledTimes(1);
  });

  it('supports move history, modified-line jump, scroll/wheel, SetViewTop, MoveCursorLayout, and GoLogicalLineTop_BoxSel', async () => {
    // 1. Worker sandbox emits all 20 ops cleanly
    const script = [
      'Editor.MoveHistSet();',
      'Editor.MoveHistPrev();',
      'Editor.MoveHistNext();',
      'Editor.GoModifyLineNext();',
      'Editor.GoModifyLinePrev();',
      'Editor.GoModifyLineNext_Sel();',
      'Editor.GoModifyLinePrev_Sel();',
      'Editor.F_WndScrollDown();',
      'Editor.F_WndScrollUp();',
      'Editor.MoveCursorLayout(2, 3, 1);',
      'Editor.SetViewTop(10);',
      'Editor.WheelUp(2);',
      'Editor.WheelDown(2);',
      'Editor.WheelLeft(2);',
      'Editor.WheelRight(2);',
      'Editor.WheelPageUp(1);',
      'Editor.WheelPageDown(1);',
      'Editor.WheelPageLeft(1);',
      'Editor.WheelPageRight(1);',
      'Editor.GoLogicalLineTop_BoxSel(1, 0);',
    ].join('\n');

    const workerSrc = buildMacroWorkerSource();
    const posted: Array<{ ok: boolean; error?: string; ops?: unknown[] }> = [];
    const fakeSelf = {
      postMessage: (msg: { ok: boolean; error?: string; ops?: unknown[] }) => posted.push(msg),
      onmessage: null as null | ((ev: { data: Record<string, unknown> }) => void),
    };
    new Function('self', workerSrc)(fakeSelf);

    fakeSelf.onmessage!({
      data: {
        script,
        snapshot: {
          lines: ['aaa', '  bbb', 'ccc'],
          cursor: { line: 0, column: 0 },
          selection: null,
          fileName: 'test.txt',
          encoding: 'UTF-8',
          lineEnding: 'LF',
          tabSize: 4,
          clipboardText: '',
        },
        limits: { maxOps: 100, maxInsertCharsPerOp: 1000, maxTotalInsertChars: 10000 },
      },
    });
    expect(posted[0].ok).toBe(true);
    expect(posted[0].ops).toHaveLength(20);

    // 2. Host replay verifies scroll deltas, SetViewTop, MoveHist, MoveCursorLayout, GoLogicalLineTop_BoxSel
    const histCalls: string[] = [];
    const scrollDeltas: Array<[number, number]> = [];
    const viewTops: number[] = [];
    const buf = new TextBuffer('  hello\nworld\nend', 'LF');
    buf.insert({ line: 1, column: 0 }, '!'); // mark line 1 modified
    const ctx: MacroContext = {
      buffer: buf,
      cursor: { line: 0, column: 5 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      setCursor: (p) => { ctx.cursor = p; },
      setSelection: (s) => { ctx.selection = s; },
      triggerChange: vi.fn(),
      viewLines: 20,
      viewColumns: 40,
      onMoveHistAction: (a) => histCalls.push(a),
      onScrollDelta: (dl, dc) => scrollDeltas.push([dl, dc]),
      onSetViewTop: (ln) => viewTops.push(ln),
    };

    replayMacroOps(
      [
        { type: 'MoveHistSet' },
        { type: 'MoveHistPrev' },
        { type: 'MoveHistNext' },
        { type: 'F_WndScrollDown' },
        { type: 'F_WndScrollUp' },
        { type: 'WheelDown', count: 2 },
        { type: 'WheelUp', count: 1 },
        { type: 'WheelRight', count: 2 },
        { type: 'WheelLeft', count: 1 },
        { type: 'WheelPageDown', count: 1 },
        { type: 'WheelPageUp', count: 1 },
        { type: 'WheelPageRight', count: 1 },
        { type: 'WheelPageLeft', count: 1 },
        { type: 'SetViewTop', line: 10 },
      ],
      ctx
    );
    expect(histCalls).toEqual(['set', 'prev', 'next']);
    expect(scrollDeltas).toEqual([
      [1, 0], [-1, 0],
      [6, 0], [-3, 0],
      [0, 6], [0, -3],
      [20, 0], [-20, 0],
      [0, 40], [0, -40],
    ]);
    expect(viewTops).toEqual([10]);

    // GoModifyLineNext jumps to modified line 1
    replayMacroOps([{ type: 'GoModifyLineNext' }], ctx);
    expect(ctx.cursor.line).toBe(1);

    // MoveCursorLayout moves to 1-based (2, 3) -> (line 1, col 2)
    replayMacroOps([{ type: 'MoveCursorLayout', row: 2, col: 3, sel: 0 }], ctx);
    expect(ctx.cursor).toEqual({ line: 1, column: 2 });

    // GoLogicalLineTop_BoxSel extends box selection to first non-space col on line 0
    ctx.cursor = { line: 0, column: 5 };
    ctx.selection = null;
    replayMacroOps([{ type: 'GoLogicalLineTop_BoxSel', opt1: 1, opt2: 0 }], ctx);
    expect(ctx.cursor).toEqual({ line: 0, column: 2 });
    expect((ctx.selection as MacroContext['selection'])?.isBoxSelect).toBe(true);
  });

  it('dispatches CustMenu1..CustMenu20 with exact 1-based menu index and safely no-ops when unwired', async () => {
    const names = Array.from({ length: 20 }, (_, i) => `CustMenu${i + 1}` as const);
    const expectedIndices = Array.from({ length: 20 }, (_, i) => i + 1);

    // 1. Worker sandbox emits all 20 CustMenu ops
    const workerSrc = buildMacroWorkerSource();
    const posted: Array<{ ok: boolean; error?: string; ops?: unknown[] }> = [];
    const fakeSelf = {
      postMessage: (msg: { ok: boolean; error?: string; ops?: unknown[] }) => posted.push(msg),
      onmessage: null as null | ((ev: { data: Record<string, unknown> }) => void),
    };
    new Function('self', workerSrc)(fakeSelf);

    fakeSelf.onmessage!({
      data: {
        script: names.map((n) => `Editor.${n}();`).join('\n'),
        snapshot: {
          lines: ['hello'],
          cursor: { line: 0, column: 0 },
          selection: null,
          fileName: 'test.txt',
          encoding: 'UTF-8',
          lineEnding: 'LF',
          tabSize: 4,
          clipboardText: '',
        },
        limits: { maxOps: 100, maxInsertCharsPerOp: 1000, maxTotalInsertChars: 10000 },
      },
    });
    expect(posted[0].ok).toBe(true);
    expect(posted[0].ops).toEqual(names.map((type) => ({ type })));

    // 2. Pure .mac execution dispatches exact 1-based menu indices 1..20
    const received: number[] = [];
    await MacroEngine.executeMacro(names.map((n) => `S_${n}(0);`).join('\n'), {
      buffer: new TextBuffer('hello', 'LF'),
      cursor: { line: 0, column: 0 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      setCursor: vi.fn(),
      setSelection: vi.fn(),
      triggerChange: vi.fn(),
      onOpenCustMenu: (idx) => received.push(idx),
    });
    expect(received).toEqual(expectedIndices);

    // 3. Unwired context safely no-ops
    expect(() =>
      replayMacroOps(names.map((type) => ({ type })) as MacroOp[], {
        buffer: new TextBuffer('hello', 'LF'),
        cursor: { line: 0, column: 0 },
        selection: null,
        bookmarkManager: new BookmarkManager(),
        setCursor: vi.fn(),
        setSelection: vi.fn(),
        triggerChange: vi.fn(),
      })
    ).not.toThrow();
  });

  it('dispatches CustMenu21..24, PropertyFile, SetViewLeft, and CommitUndoBuffer', async () => {
    const custIndices: number[] = [];
    const viewLefts: number[] = [];
    const onProp = vi.fn();
    const onCommit = vi.fn();

    await MacroEngine.executeMacro(
      [
        'S_CustMenu21(0);',
        'S_CustMenu22(0);',
        'S_CustMenu23(0);',
        'S_CustMenu24(0);',
        'S_PropertyFile(0);',
        'S_CommitUndoBuffer(0);',
      ].join('\n'),
      {
        buffer: new TextBuffer('hello', 'LF'),
        cursor: { line: 0, column: 0 },
        selection: null,
        bookmarkManager: new BookmarkManager(),
        setCursor: vi.fn(),
        setSelection: vi.fn(),
        triggerChange: vi.fn(),
        onOpenCustMenu: (idx) => custIndices.push(idx),
        onPropertyFile: onProp,
        onCommitUndoBuffer: onCommit,
        onSetViewLeft: (col) => viewLefts.push(col),
      }
    );
    expect(custIndices).toEqual([21, 22, 23, 24]);
    expect(onProp).toHaveBeenCalledTimes(1);
    expect(onCommit).toHaveBeenCalledTimes(1);

    replayMacroOps([{ type: 'SetViewLeft', col: 15 }], {
      buffer: new TextBuffer('hello', 'LF'),
      cursor: { line: 0, column: 0 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      setCursor: vi.fn(),
      setSelection: vi.fn(),
      triggerChange: vi.fn(),
      onSetViewLeft: (col) => viewLefts.push(col),
    });
    expect(viewLefts).toEqual([15]);
  });

  it('YesNoBox spike: branches synchronously on IDYES(6)/IDNO(7) via SharedArrayBuffer and fails explicitly when unavailable', () => {
    const workerSrc = buildMacroWorkerSource();

    // 1. Without SharedArrayBuffer (non-crossOriginIsolated env), YesNoBox MUST throw explicitly (no fake value)
    const postedNoSab: Array<{ ok: boolean; error?: string; ops?: unknown[] }> = [];
    const fakeSelfNoSab = {
      postMessage: (msg: { ok: boolean; error?: string; ops?: unknown[] }) => postedNoSab.push(msg),
      onmessage: null as null | ((ev: { data: Record<string, unknown> }) => void),
    };
    new Function('self', workerSrc)(fakeSelfNoSab);
    fakeSelfNoSab.onmessage!({
      data: {
        script: 'var r = Editor.YesNoBox("continue?"); Editor.InsText(String(r));',
        snapshot: { lines: [''], cursor: { line: 0, column: 0 }, selection: null },
        limits: { maxOps: 100, maxInsertCharsPerOp: 1000, maxTotalInsertChars: 10000 },
        dialogSab: null,
      },
    });
    expect(postedNoSab[0].ok).toBe(false);
    expect(postedNoSab[0].error).toContain('SharedArrayBuffer');

    // 2. With SharedArrayBuffer + Atomics.wait stubbed deterministically, YesNoBox returns 6 (Yes) and 7 (No)
    //    and subsequent InsText reflects the chosen branch (ordering guaranteed)
    if (typeof SharedArrayBuffer !== 'undefined') {
      const runWithAnswer = (answerCode: 6 | 7) => {
        const sab = new SharedArrayBuffer(MACRO_DIALOG_SAB_BYTES);
        const view = new Int32Array(sab, 0, 3);
        const posted: Array<{ ok?: boolean; kind?: string; error?: string; ops?: unknown[] }> = [];
        const events: string[] = [];
        const origWait = Atomics.wait;
        Atomics.wait = ((arr: Int32Array, idx: number) => {
          events.push('wait');
          Atomics.store(arr, 1, answerCode);
          Atomics.store(arr, idx, 1);
          return 'ok';
        }) as unknown as typeof Atomics.wait;
        try {
          const fakeSelf = {
            postMessage: (msg: { ok?: boolean; kind?: string; error?: string; ops?: unknown[] }) => {
              if (msg.kind === 'dialog_yesno') {
                events.push('dialog');
                return;
              }
              events.push('done');
              posted.push(msg);
            },
            onmessage: null as null | ((ev: { data: Record<string, unknown> }) => void),
          };
          new Function('self', workerSrc)(fakeSelf);
          fakeSelf.onmessage!({
            data: {
              script: `
                var rc = Editor.YesNoBox("続行しますか？");
                if (rc === 6) {
                  Editor.InsText("YES_BRANCH");
                } else {
                  Editor.InsText("NO_BRANCH");
                }
              `,
              snapshot: { lines: [''], cursor: { line: 0, column: 0 }, selection: null },
              limits: { maxOps: 100, maxInsertCharsPerOp: 1000, maxTotalInsertChars: 10000 },
              dialogSab: sab,
            },
          });
          expect(view[1]).toBe(answerCode);
          return { posted, events };
        } finally {
          Atomics.wait = origWait;
        }
      };

      const yesRes = runWithAnswer(6);
      expect(yesRes.events).toEqual(['dialog', 'wait', 'done']);
      expect(yesRes.posted[0].ok).toBe(true);
      expect(yesRes.posted[0].ops).toEqual([{ type: 'InsText', text: 'YES_BRANCH' }]);

      const noRes = runWithAnswer(7);
      expect(noRes.events).toEqual(['dialog', 'wait', 'done']);
      expect(noRes.posted[0].ok).toBe(true);
      expect(noRes.posted[0].ops).toEqual([{ type: 'InsText', text: 'NO_BRANCH' }]);
    }
  });

  it('supports OkCancelBox, InputBox (UTF-8 multibyte/emoji), and CreateMenu synchronously via SharedArrayBuffer', () => {
    const workerSrc = buildMacroWorkerSource();

    // Non-SAB environment must fail explicitly for all 3 APIs
    for (const callExpr of [
      'Editor.OkCancelBox("ok?")',
      'Editor.InputBox("prompt", "init", 50)',
      'Editor.CreateMenu(1, "A,B")',
    ]) {
      const posted: Array<{ ok: boolean; error?: string }> = [];
      const fakeSelf = {
        postMessage: (msg: { ok: boolean; error?: string }) => posted.push(msg),
        onmessage: null as null | ((ev: { data: Record<string, unknown> }) => void),
      };
      new Function('self', workerSrc)(fakeSelf);
      fakeSelf.onmessage!({
        data: {
          script: callExpr,
          snapshot: { lines: [''], cursor: { line: 0, column: 0 }, selection: null },
          dialogSab: null,
        },
      });
      expect(posted[0].ok).toBe(false);
      expect(posted[0].error).toContain('SharedArrayBuffer');
    }

    if (typeof SharedArrayBuffer !== 'undefined') {
      const runWithResponder = (
        script: string,
        onDialog: (msg: Record<string, unknown>, view: Int32Array, bytes: Uint8Array) => void
      ) => {
        const sab = new SharedArrayBuffer(MACRO_DIALOG_SAB_BYTES);
        const view = new Int32Array(sab, 0, 3);
        const bytes = new Uint8Array(sab, 12);
        let lastDialog: Record<string, unknown> | null = null;
        const events: string[] = [];
        const posted: Array<{ ok?: boolean; ops?: unknown[]; error?: string }> = [];
        const origWait = Atomics.wait;
        Atomics.wait = ((arr: Int32Array) => {
          events.push('wait');
          if (lastDialog) onDialog(lastDialog, arr, bytes);
          Atomics.store(arr, 0, 1);
          return 'ok';
        }) as unknown as typeof Atomics.wait;
        try {
          const fakeSelf = {
            postMessage: (msg: Record<string, unknown>) => {
              if (typeof msg.kind === 'string' && msg.kind.startsWith('dialog_')) {
                events.push(msg.kind);
                lastDialog = msg;
                return;
              }
              events.push('done');
              posted.push(msg as { ok?: boolean; ops?: unknown[]; error?: string });
            },
            onmessage: null as null | ((ev: { data: Record<string, unknown> }) => void),
          };
          new Function('self', workerSrc)(fakeSelf);
          fakeSelf.onmessage!({
            data: {
              script,
              snapshot: { lines: [''], cursor: { line: 0, column: 0 }, selection: null },
              dialogSab: sab,
            },
          });
          return { events, posted, view };
        } finally {
          Atomics.wait = origWait;
        }
      };

      // OkCancelBox: 1=OK, 2=Cancel
      const okRes = runWithResponder('Editor.InsText(Editor.OkCancelBox("go?") === 1 ? "OK" : "CANCEL");', (_m, v) => Atomics.store(v, 1, 1));
      expect(okRes.events).toEqual(['dialog_okcancel', 'wait', 'done']);
      expect(okRes.posted[0].ops).toEqual([{ type: 'InsText', text: 'OK' }]);

      const cancelRes = runWithResponder('Editor.InsText(Editor.OkCancelBox("go?") === 1 ? "OK" : "CANCEL");', (_m, v) => Atomics.store(v, 1, 2));
      expect(cancelRes.posted[0].ops).toEqual([{ type: 'InsText', text: 'CANCEL' }]);

      // InputBox: Japanese + emoji UTF-8 round-trip, and cancel -> ""
      const enc = new TextEncoder().encode('日本語😀test');
      const inOk = runWithResponder('Editor.InsText(Editor.InputBox("name", "def", 50));', (_m, v, b) => {
        b.set(enc);
        Atomics.store(v, 2, enc.length);
        Atomics.store(v, 1, 1);
      });
      expect(inOk.events).toEqual(['dialog_input', 'wait', 'done']);
      expect(inOk.posted[0].ops).toEqual([{ type: 'InsText', text: '日本語😀test' }]);

      const inCancel = runWithResponder('Editor.InsText(Editor.InputBox("name", "def", 50) === "" ? "CANCELED" : "HAS");', (_m, v) => {
        Atomics.store(v, 2, 0);
        Atomics.store(v, 1, 0);
      });
      expect(inCancel.posted[0].ops).toEqual([{ type: 'InsText', text: 'CANCELED' }]);

      // CreateMenu: 1-based selected index, and cancel -> 0
      const menuSel = runWithResponder('Editor.InsText("SEL:" + Editor.CreateMenu(1, "A,-,B,C"));', (_m, v) => Atomics.store(v, 1, 2));
      expect(menuSel.events).toEqual(['dialog_menu', 'wait', 'done']);
      expect(menuSel.posted[0].ops).toEqual([{ type: 'InsText', text: 'SEL:2' }]);

      const menuCancel = runWithResponder('Editor.InsText("SEL:" + Editor.CreateMenu(1, "A,B"));', (_m, v) => Atomics.store(v, 1, 0));
      expect(menuCancel.posted[0].ops).toEqual([{ type: 'InsText', text: 'SEL:0' }]);
    }
  });

  it('supports GetSaveFilename (save-hook only), FileOpenDialog, FileSaveDialog, and FolderDialog (name-only Web alternative)', () => {
    const workerSrc = buildMacroWorkerSource();

    // Non-SAB environment must fail explicitly for the 3 dialog APIs (GetSaveFilename does NOT open a dialog)
    for (const expr of [
      'Editor.FileOpenDialog("a.txt", "*.txt")',
      'Editor.FileSaveDialog("b.txt", "*.txt")',
      'Editor.FolderDialog("select", ".")',
    ]) {
      const posted: Array<{ ok: boolean; error?: string }> = [];
      const fakeSelf = {
        postMessage: (msg: { ok: boolean; error?: string }) => posted.push(msg),
        onmessage: null as null | ((ev: { data: Record<string, unknown> }) => void),
      };
      new Function('self', workerSrc)(fakeSelf);
      fakeSelf.onmessage!({
        data: {
          script: expr,
          snapshot: { lines: [''], cursor: { line: 0, column: 0 }, selection: null },
          dialogSab: null,
        },
      });
      expect(posted[0].ok).toBe(false);
      expect(posted[0].error).toContain('SharedArrayBuffer');
    }

    // GetSaveFilename() must NOT require SharedArrayBuffer and must NOT open a dialog
    const runGetSaveFilename = (saveFileName?: string) => {
      const posted: Array<{ ok?: boolean; ops?: unknown[]; kind?: string }> = [];
      const fakeSelf = {
        postMessage: (msg: { ok?: boolean; ops?: unknown[]; kind?: string }) => posted.push(msg),
        onmessage: null as null | ((ev: { data: Record<string, unknown> }) => void),
      };
      new Function('self', workerSrc)(fakeSelf);
      fakeSelf.onmessage!({
        data: {
          script: 'Editor.InsText(Editor.GetSaveFilename() || "EMPTY");',
          snapshot: {
            lines: [''],
            cursor: { line: 0, column: 0 },
            selection: null,
            ...(saveFileName !== undefined ? { saveFileName } : {}),
          },
          dialogSab: null,
        },
      });
      return posted;
    };
    const gsEmpty = runGetSaveFilename();
    expect(gsEmpty).toHaveLength(1);
    expect(gsEmpty[0].ok).toBe(true);
    expect(gsEmpty[0].ops).toEqual([{ type: 'InsText', text: 'EMPTY' }]);

    const gsHook = runGetSaveFilename('保存メモ.txt');
    expect(gsHook).toHaveLength(1);
    expect(gsHook[0].ok).toBe(true);
    expect(gsHook[0].ops).toEqual([{ type: 'InsText', text: '保存メモ.txt' }]);

    if (typeof SharedArrayBuffer !== 'undefined') {
      const runPath = (script: string, returnName: string | null) => {
        const sab = new SharedArrayBuffer(MACRO_DIALOG_SAB_BYTES);
        const bytes = new Uint8Array(sab, 12);
        const events: string[] = [];
        const posted: Array<{ ok?: boolean; ops?: unknown[] }> = [];
        const origWait = Atomics.wait;
        Atomics.wait = ((arr: Int32Array) => {
          events.push('wait');
          if (returnName === null) {
            Atomics.store(arr, 1, 0);
            Atomics.store(arr, 2, 0);
          } else {
            const enc = new TextEncoder().encode(returnName);
            bytes.set(enc);
            Atomics.store(arr, 2, enc.length);
            Atomics.store(arr, 1, 1);
          }
          Atomics.store(arr, 0, 1);
          return 'ok';
        }) as unknown as typeof Atomics.wait;
        try {
          const fakeSelf = {
            postMessage: (msg: Record<string, unknown>) => {
              if (msg.kind === 'dialog_path') {
                events.push(`dialog_path:${msg.dialogKind}`);
                return;
              }
              events.push('done');
              posted.push(msg as { ok?: boolean; ops?: unknown[] });
            },
            onmessage: null as null | ((ev: { data: Record<string, unknown> }) => void),
          };
          new Function('self', workerSrc)(fakeSelf);
          fakeSelf.onmessage!({
            data: {
              script,
              snapshot: { lines: [''], cursor: { line: 0, column: 0 }, selection: null },
              dialogSab: sab,
            },
          });
          return { events, posted };
        } finally {
          Atomics.wait = origWait;
        }
      };

      const o1 = runPath('Editor.InsText(Editor.FileOpenDialog("x.txt", "*.txt"));', '資料.md');
      expect(o1.events).toEqual(['dialog_path:open', 'wait', 'done']);
      expect(o1.posted[0].ops).toEqual([{ type: 'InsText', text: '資料.md' }]);

      const s2 = runPath('Editor.InsText(Editor.FileSaveDialog("out.txt", "*.txt") || "CANCEL");', null);
      expect(s2.events).toEqual(['dialog_path:save', 'wait', 'done']);
      expect(s2.posted[0].ops).toEqual([{ type: 'InsText', text: 'CANCEL' }]);

      const f1 = runPath('Editor.InsText(Editor.FolderDialog("select folder", "."));', 'ドキュメント');
      expect(f1.events).toEqual(['dialog_path:folder', 'wait', 'done']);
      expect(f1.posted[0].ops).toEqual([{ type: 'InsText', text: 'ドキュメント' }]);
    }
  });

  it('never calls showSaveFilePicker inside macroPathDialogState modal (prevents clearing existing files)', () => {
    const startIdx = appSrc.indexOf('{macroPathDialogState && (');
    expect(startIdx).toBeGreaterThan(-1);
    const modalCodeOnly = appSrc
      .slice(startIdx)
      .split(/\r?\n/)
      .filter((line) => !line.trim().startsWith('//'))
      .join('\n');
    expect(modalCodeOnly).not.toContain('showSaveFilePicker');
  });

  it('dispatches CtrlCodeDialog, WindowList, RMenu, and SelectCountMode(nMode) via MacroEngine mode actions', () => {
    const actions: unknown[] = [];
    const buf = new (class {
      text = 'hello';
      getLineCount() { return 1; }
      getLine() { return this.text; }
      getText() { return this.text; }
      getLineEnding() { return 'CRLF' as const; }
      isLineModified() { return false; }
      getVersion() { return 1; }
    })();
    const ctx = {
      buffer: buf as unknown as import('../../buffer/TextBuffer').TextBuffer,
      cursor: { line: 0, column: 0 },
      selection: null,
      bookmarkManager: { getBookmarkedLines: () => [] } as unknown as import('../../navigation/BookmarkManager').BookmarkManager,
      setCursor: () => {},
      setSelection: () => {},
      triggerChange: () => {},
      onModeAction: (a: unknown) => actions.push(a),
    };

    const ops = [
      { type: 'CtrlCodeDialog' as const },
      { type: 'WindowList' as const },
      { type: 'RMenu' as const },
      { type: 'SelectCountMode' as const, mode: 2 },
    ];
    replayMacroOps(ops, ctx);
    expect(actions).toEqual(ops);
  });

  it('routes TraceOut to onTraceOut when provided and falls back to onMessage otherwise', () => {
    const traces: string[] = [];
    const messages: string[] = [];
    const buf = new (class {
      text = 'hello';
      getLineCount() { return 1; }
      getLine() { return this.text; }
      getText() { return this.text; }
      getLineEnding() { return 'CRLF' as const; }
      isLineModified() { return false; }
      getVersion() { return 1; }
    })();
    const baseCtx = {
      buffer: buf as unknown as import('../../buffer/TextBuffer').TextBuffer,
      cursor: { line: 0, column: 0 },
      selection: null,
      bookmarkManager: { getBookmarkedLines: () => [] } as unknown as import('../../navigation/BookmarkManager').BookmarkManager,
      setCursor: () => {},
      setSelection: () => {},
      triggerChange: () => {},
    };

    replayMacroOps([{ type: 'TraceOut', text: 'out-1' }], {
      ...baseCtx,
      onMessage: (m) => messages.push(m),
      onTraceOut: (m) => traces.push(m),
    });
    expect(traces).toEqual(['out-1']);
    expect(messages).toEqual([]);

    replayMacroOps([{ type: 'TraceOut', text: 'out-2' }], {
      ...baseCtx,
      onMessage: (m) => messages.push(m),
    });
    expect(messages).toEqual(['out-2']);
  });

  it('dispatches NextGroup and PrevGroup via MacroEngine mode actions', () => {
    const actions: unknown[] = [];
    const buf = new (class {
      text = 'hello';
      getLineCount() { return 1; }
      getLine() { return this.text; }
      getText() { return this.text; }
      getLineEnding() { return 'CRLF' as const; }
      isLineModified() { return false; }
      getVersion() { return 1; }
    })();
    replayMacroOps(
      [{ type: 'NextGroup' }, { type: 'PrevGroup' }],
      {
        buffer: buf as unknown as import('../../buffer/TextBuffer').TextBuffer,
        cursor: { line: 0, column: 0 },
        selection: null,
        bookmarkManager: { getBookmarkedLines: () => [] } as unknown as import('../../navigation/BookmarkManager').BookmarkManager,
        setCursor: () => {},
        setSelection: () => {},
        triggerChange: () => {},
        onModeAction: (a) => actions.push(a),
      }
    );
    expect(actions).toEqual([{ type: 'NextGroup' }, { type: 'PrevGroup' }]);
  });

  it('dispatches Complete, TileWinV, TileWinH, CopyTag, and TagMake via MacroEngine mode actions', () => {
    const actions: unknown[] = [];
    const buf = new (class {
      text = 'hello';
      getLineCount() { return 1; }
      getLine() { return this.text; }
      getText() { return this.text; }
      getLineEnding() { return 'CRLF' as const; }
      isLineModified() { return false; }
      getVersion() { return 1; }
    })();
    const ops = [
      { type: 'Complete' as const },
      { type: 'TileWinV' as const },
      { type: 'TileWinH' as const },
      { type: 'CopyTag' as const },
      { type: 'TagMake' as const },
    ];
    replayMacroOps(ops, {
      buffer: buf as unknown as import('../../buffer/TextBuffer').TextBuffer,
      cursor: { line: 0, column: 0 },
      selection: null,
      bookmarkManager: { getBookmarkedLines: () => [] } as unknown as import('../../navigation/BookmarkManager').BookmarkManager,
      setCursor: () => {},
      setSelection: () => {},
      triggerChange: () => {},
      onModeAction: (a) => actions.push(a),
    });
    expect(actions).toEqual(ops);
  });

  it('returns official v2.4.3 GetLineCode values (0=CRLF, 1=CR, 3=LF, 5=NEL, 6=LS, 7=PS)', () => {
    const workerSrc = buildMacroWorkerSource();
    const runGetLineCode = (lineEnding: 'CRLF' | 'CR' | 'LF' | 'NEL' | 'LS' | 'PS') => {
      const posted: Array<{ ok?: boolean; ops?: Array<{ type: string; text?: string }> }> = [];
      const fakeSelf = {
        onmessage: null as ((ev: { data: unknown }) => void) | null,
        postMessage(msg: unknown) {
          posted.push(msg as { ok?: boolean; ops?: Array<{ type: string; text?: string }> });
        },
      };
      new Function('self', workerSrc)(fakeSelf);
      fakeSelf.onmessage!({
        data: {
          script: 'Editor.InsText(String(Editor.GetLineCode()));',
          snapshot: { lines: ['a'], lineEnding, encoding: 'UTF-8', cursor: { line: 0, column: 0 } },
          dialogSab: null,
        },
      });
      return posted[0]?.ops?.[0]?.text;
    };

    expect(runGetLineCode('CRLF')).toBe('0');
    expect(runGetLineCode('CR')).toBe('1');
    expect(runGetLineCode('LF')).toBe('3');
    expect(runGetLineCode('NEL')).toBe('5');
    expect(runGetLineCode('LS')).toBe('6');
    expect(runGetLineCode('PS')).toBe('7');
  });

  it('dispatches C3 safe path-IO macros via onPathIoAction, caps dialogs at 20, and keeps external exec unavailable', () => {
    const workerSrc = buildMacroWorkerSource();
    const posted: Array<{ ok?: boolean; ops?: Array<Record<string, unknown>> }> = [];
    const fakeSelf = {
      onmessage: null as ((ev: { data: unknown }) => void) | null,
      postMessage(msg: unknown) {
        posted.push(msg as { ok?: boolean; ops?: Array<Record<string, unknown>> });
      },
    };
    new Function('self', workerSrc)(fakeSelf);

    const script = [
      'Editor.FileOpen("C:\\\\secret\\\\a.txt", 4, 1);',
      'Editor.FileSaveAs("C:\\\\secret\\\\b.txt", 0, 1);',
      'Editor.OpenHfromtoC();',
      'Editor.PutFile("C:\\\\secret\\\\c.txt", 4, 1);',
      'Editor.InsFile("C:\\\\secret\\\\d.txt", 4, 0);',
      'Editor.InsText(typeof Editor.ExecCommand + "," + typeof Editor.ExecCommandDialog + "," + typeof Editor.ExecExternalMacro);',
    ].join('\n');

    fakeSelf.onmessage!({
      data: {
        script,
        snapshot: { lines: ['hello'], lineEnding: 'LF', encoding: 'UTF-8', cursor: { line: 0, column: 0 } },
        dialogSab: null,
      },
    });

    expect(posted[0]?.ok).toBe(true);
    const ops = posted[0]?.ops ?? [];
    expect(ops[0]).toMatchObject({ type: 'FileOpen', pathHint: 'C:\\secret\\a.txt', charCode: 4, viewMode: 1 });
    expect(ops[1]).toMatchObject({ type: 'FileSaveAs', pathHint: 'C:\\secret\\b.txt', charCode: 0, eol: 1 });
    expect(ops[2]).toMatchObject({ type: 'OpenHfromtoC' });
    expect(ops[3]).toMatchObject({ type: 'PutFile', pathHint: 'C:\\secret\\c.txt', charCode: 4, option: 1 });
    expect(ops[4]).toMatchObject({ type: 'InsFile', pathHint: 'C:\\secret\\d.txt', charCode: 4, reserved: 0 });
    // External execution APIs remain permanently unimplemented
    expect(ops[5]).toMatchObject({ type: 'InsText', text: 'undefined,undefined,undefined' });

    // Dialog cap (20) enforced on picker-opening path-IO actions; OpenHfromtoC does not consume budget
    const seen: string[] = [];
    const notices: string[] = [];
    const spamOps = [
      { type: 'OpenHfromtoC' as const },
      ...Array.from({ length: 22 }, () => ({ type: 'FileOpen' as const, pathHint: 'x.txt' })),
    ];
    replayMacroOps(spamOps, {
      buffer: new TextBuffer('orig', 'LF'),
      cursor: { line: 0, column: 0 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      setCursor: vi.fn(),
      setSelection: vi.fn(),
      triggerChange: vi.fn(),
      onPathIoAction: (a) => seen.push(a.type),
      onStatusMessage: (m) => notices.push(m),
    });
    expect(seen[0]).toBe('OpenHfromtoC');
    expect(seen.filter((t) => t === 'FileOpen')).toHaveLength(20);
    expect(notices.length).toBe(2);

    // Oversized pathHint is truncated cleanly during validateMacroOps
    const validated = validateMacroOps([{ type: 'PutFile', pathHint: 'a'.repeat(2000), charCode: 4, option: 0 }], 100, 1000, 1000);
    expect((validated[0] as { pathHint?: string }).pathHint?.length).toBe(1024);
  });
});
