import React, { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import { TextBuffer } from '../../core/buffer/TextBuffer';
import { LayoutEngine } from '../../core/layout/LayoutEngine';
import { LineMap } from '../../core/layout/LineMap';
import { CanvasRenderer, type ViewportState } from '../../renderer/CanvasRenderer';
import { FontMetrics, type FontMetricsInfo } from '../../renderer/FontMetrics';
import { InputBridge, type InputBridgeHandlers } from '../../input/InputBridge';
import type { Position, SelectionRange } from '../../core/buffer/types';
import { SyntaxHighlighter, type SyntaxRule } from '../../core/syntax/SyntaxHighlighter';
import type { TypeSettingItem } from '../../core/config/TypeSettingsModel';
import { BookmarkManager, BracketMatcher } from '../../core/navigation/BookmarkManager';
import { formatSakuraMacroString } from '../../core/macro/MacroEngine';
import { ContextMenu, type ContextMenuItem } from './ContextMenu';
import {
  UndoIcon,
  RedoIcon,
  CutIcon,
  CopyIcon,
  PasteIcon,
  DeleteIcon,
  SelectAllIcon,
  ReconvertIcon,
  FindIcon,
  FindNextIcon,
  FindPrevIcon,
  ReplaceIcon,
  BookmarkIcon,
  PropertyIcon,
  WordCompleteIcon,
} from './Icons/SakuraIcons';
import { WordCompletionPopup, type CompletionCandidate } from './WordCompletionPopup';

interface EditorViewProps {
  buffer: TextBuffer;
  settings: TypeSettingItem;
  cursor: Position;
  selection: SelectionRange | null;
  onCursorChange: (pos: Position, visualCol: number, charCode: string) => void;
  onSelectionChange: (sel: SelectionRange | null) => void;
  onContentChange: () => void;
  onUndo: () => void;
  onRedo: () => void;
  inputBridgeRef: React.MutableRefObject<InputBridge | null>;
  bookmarkManager: BookmarkManager;
  searchHighlight: { query: string; isRegex: boolean; matchCase: boolean } | null;
  onClearSearchHighlight?: () => void;
  onOpenSearch?: () => void;
  onOpenReplace?: () => void;
  onFindNext?: () => void;
  onFindPrev?: () => void;
  onOpenProperty?: () => void;
  onToggleOverstrike?: () => void;
  diffMarks?: Map<number, 'add' | 'del' | 'mod'>;
  onOpenIncrementalSearch?: (backward?: boolean) => void;
  onLineDoubleClick?: (lineText: string, lineIndex: number) => void;
  zoomPercent?: number;
  onZoomChange?: (delta: number) => void;
  isOverstrike?: boolean;
  freeCursor?: boolean;
  showModifiedGutter?: boolean;
  readOnly?: boolean;
  commonKeywordSets?: Array<{ id?: number; name: string; caseSensitive?: boolean; keywords: string[] }>;
  onSave?: () => void;
  onOpenJump?: () => void;
  /** 内容を変更する直前に呼ばれる (Undo スナップショット保存用) */
  onBeforeChange?: () => void;
  /** キーマクロ記録コマンド送出ハンドラ */
  onRecordMacroCommand?: (cmd: string) => void;
  /** 水平スクロールバーの表示有無 (共通設定: ウィンドウ) */
  showHScrollbar?: boolean;
  /** ルーラーの高さ px (共通設定: ウィンドウ) */
  rulerHeight?: number;
  /** ブックマーク変更通知カウンタ (外部からの設定・解除時の即時再描画用) */
  bookmarkVersion?: number;
  /** ガターや右クリックメニューでブックマークを変更した際の通知 */
  onBookmarkChange?: () => void;
  /** 分割ペイン間の垂直スクロール同期値 */
  syncedScrollTop?: number;
  /** 分割ペイン間の水平スクロール同期値 */
  syncedScrollLeft?: number;
  /** 自ペインのスクロール変更通知 */
  onScrollViewport?: (scrollTop: number, scrollLeft: number) => void;
  /** 共通設定 カスタムメニュー (右クリックメニュー) 定義 */
  customContextMenu?: Array<{ id: string; name: string; isSeparator?: boolean }>;
  /** カスタム右クリックメニューからの汎用コマンド実行ハンドラ */
  onExecuteContextCommand?: (cmdId: string) => void;
  /** 共通設定: ホイールスクロール行数・修飾キー動作 */
  wheelScrollLines?: number;
  wheelPageModifier?: string;
  wheelHorizModifier?: string;
  /** 共通設定: カスタムキー割り当て (衝突時のグローバル委譲用) */
  customKeyBindings?: Record<string, string>;
}

const SYNTAX_KEYWORDS: Record<string, string[]> = {
  'C/C++': [
    'auto', 'break', 'case', 'char', 'const', 'continue', 'default', 'do', 'double',
    'else', 'enum', 'extern', 'float', 'for', 'goto', 'if', 'int', 'long', 'register',
    'return', 'short', 'signed', 'sizeof', 'static', 'struct', 'switch', 'typedef',
    'union', 'unsigned', 'void', 'volatile', 'while', 'class', 'public', 'protected',
    'private', 'template', 'typename', 'virtual', 'override', 'include', 'define',
    'std', 'vector', 'string', 'map', 'set', 'nullptr', 'true', 'false',
  ],
  'JavaScript/TypeScript': [
    'break', 'case', 'catch', 'class', 'const', 'continue', 'debugger', 'default',
    'delete', 'do', 'else', 'export', 'extends', 'finally', 'for', 'function',
    'if', 'import', 'in', 'instanceof', 'new', 'return', 'super', 'switch',
    'this', 'throw', 'try', 'typeof', 'var', 'void', 'while', 'with', 'yield',
    'let', 'static', 'async', 'await', 'interface', 'type', 'from', 'as',
    'null', 'undefined', 'true', 'false', 'console', 'window', 'document',
  ],
  'Python': [
    'and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue', 'def',
    'del', 'elif', 'else', 'except', 'False', 'finally', 'for', 'from', 'global',
    'if', 'import', 'in', 'is', 'lambda', 'None', 'nonlocal', 'not', 'or', 'pass',
    'raise', 'return', 'True', 'try', 'while', 'with', 'yield', 'self', 'print', 'range', 'len',
  ],
  'HTML': [
    'html', 'head', 'body', 'div', 'span', 'p', 'a', 'img', 'table', 'tr', 'td', 'th',
    'ul', 'ol', 'li', 'form', 'input', 'button', 'header', 'footer', 'nav', 'section',
    'script', 'style', 'title', 'meta', 'link', 'textarea', 'select', 'option',
  ],
};

/**
 * サクラエディタ準拠の文字種クラス判定（英数字・ひらがな・カタカナ・半角カナ・漢字・空白・記号）
 */
function getSakuraWordCharClass(ch: string): string {
  if (!ch) return 'none';
  if (ch === ' ' || ch === '\t' || ch === '\u3000') return 'space';
  const code = ch.charCodeAt(0);
  if (
    (code >= 0x30 && code <= 0x39) ||
    (code >= 0x41 && code <= 0x5a) ||
    (code >= 0x61 && code <= 0x7a) ||
    code === 0x5f
  ) {
    return 'ascii';
  }
  if (code >= 0x3040 && code <= 0x309f) return 'hiragana';
  if ((code >= 0x30a0 && code <= 0x30ff) || code === 0x30fc) return 'katakana';
  if (code >= 0xff66 && code <= 0xff9f) return 'halfKatakana';
  if (
    (code >= 0x4e00 && code <= 0x9fff) ||
    (code >= 0x3400 && code <= 0x4dbf) ||
    code === 0x3005 ||
    code === 0x3006 ||
    code === 0x30f6
  ) {
    return 'kanji';
  }
  return 'symbol';
}

function findSakuraWordBounds(lineText: string, col: number): { start: number; end: number } {
  if (!lineText) return { start: 0, end: 0 };
  const idx = Math.min(Math.max(0, col), lineText.length - 1);
  const targetCls = getSakuraWordCharClass(lineText[idx]);
  let start = idx;
  let end = idx + 1;
  while (start > 0 && getSakuraWordCharClass(lineText[start - 1]) === targetCls) start--;
  while (end < lineText.length && getSakuraWordCharClass(lineText[end]) === targetCls) end++;
  return { start, end };
}

export const EditorView: React.FC<EditorViewProps> = ({
  buffer,
  settings,
  cursor,
  selection,
  onCursorChange,
  onSelectionChange,
  onContentChange,
  onUndo,
  onRedo,
  inputBridgeRef,
  bookmarkManager,
  searchHighlight,
  onClearSearchHighlight,
  onOpenSearch,
  onOpenReplace,
  onFindNext,
  onFindPrev,
  onOpenProperty,
  onToggleOverstrike,
  diffMarks,
  onOpenIncrementalSearch,
  onLineDoubleClick,
  zoomPercent = 100,
  onZoomChange,
  isOverstrike = false,
  freeCursor = false,
  showModifiedGutter = true,
  readOnly = false,
  commonKeywordSets,
  onSave,
  onOpenJump,
  onBeforeChange,
  onRecordMacroCommand,
  showHScrollbar = true,
  rulerHeight = 20,
  bookmarkVersion = 0,
  onBookmarkChange,
  syncedScrollTop,
  syncedScrollLeft,
  onScrollViewport,
  customContextMenu,
  onExecuteContextCommand,
  wheelScrollLines = 3,
  wheelPageModifier = '組み合わせなし',
  wheelHorizModifier = '組み合わせなし',
  customKeyBindings,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<CanvasRenderer | null>(null);

  // IME 変換中 (未確定) 文字列
  const [imeText, setImeText] = useState<string | null>(null);

  // 単語補完状態
  const [isCompletionOpen, setIsCompletionOpen] = useState(false);
  const [completionAnchor, setCompletionAnchor] = useState({ x: 0, y: 0 });
  const [completionPrefix, setCompletionPrefix] = useState('');
  const [completionCandidates, setCompletionCandidates] = useState<CompletionCandidate[]>([]);

  const effectiveFontSize = Math.max(8, Math.round(settings.fontSize * (zoomPercent / 100)));

  const [metrics, setMetrics] = useState<FontMetricsInfo>(() =>
    FontMetrics.getMetrics(settings.fontFamily, effectiveFontSize)
  );

  // TypeSettingItem から LayoutEngine 用 WrapConfig（英文ワードラップ・禁則処理含む）を組み立てる
  const buildEffectiveWrapConfig = useCallback((s: TypeSettingItem) => ({
    ...s.wrapConfig,
    kinsoku: {
      enableKinsoku: !!(s.kinsokuHeadFlag || s.kinsokuTailFlag || s.kinsokuKutoFlag),
      enableWordWrap: !!s.wordWrap,
      enableHeadKinsoku: !!s.kinsokuHeadFlag,
      enableTailKinsoku: !!s.kinsokuTailFlag,
      enableHanging: !!s.kinsokuKutoFlag,
      headKinsoku: s.kinsokuHead || undefined,
      tailKinsoku: s.kinsokuTail || undefined,
      hangingPunctuation: s.kinsokuKuto || undefined,
    },
  }), []);

  const [layoutEngine] = useState<LayoutEngine>(
    () => new LayoutEngine(buildEffectiveWrapConfig(settings))
  );
  const [lineMap] = useState<LineMap>(
    () => new LineMap(buffer, layoutEngine)
  );

  const [viewport, setViewport] = useState<ViewportState>({
    scrollTop: 0,
    scrollLeft: 0,
    width: 800,
    height: 600,
  });

  // コンテキストメニュー状態
  const [contextMenu, setContextMenu] = useState<{ isOpen: boolean; x: number; y: number }>({
    isOpen: false,
    x: 0,
    y: 0,
  });

  // スクロールバーのドラッグ状態
  const [isDraggingVThumb, setIsDraggingVThumb] = useState(false);
  const [isDraggingHThumb, setIsDraggingHThumb] = useState(false);
  const dragStartPosRef = useRef({ mouse: 0, scroll: 0 });

  // キャレット点滅状態 (ref 管理 + フォーカス中ペインのみ直接 Canvas 再描画し、待機時の React 再レンダーを 0 に抑える)
  const caretVisibleRef = useRef(true);
  const isPaneFocusedRef = useRef(true);
  const requestRenderRef = useRef<() => void>(() => {});

  // 対括弧探索キャッシュ (buffer / version / cursor が同一なら全行スキャンしない)
  const bracketCacheRef = useRef<{
    buffer: TextBuffer | null;
    version: number;
    line: number;
    column: number;
    result: Position | null;
  }>({ buffer: null, version: -1, line: -1, column: -1, result: null });

  // シンタックスルール（設定・キーワードセット変更時のみ再構築し、毎フレームのlocalStorage読込・RegExp再コンパイルを防止）
  const syntaxRule = useMemo<SyntaxRule | undefined>(() => {
    return SyntaxHighlighter.buildRuleForType(settings, commonKeywordSets);
  }, [settings, commonKeywordSets]);

  // 再描画トリガー
  const requestRender = useCallback(() => {
    if (!rendererRef.current || !canvasRef.current) return;
    // bookmarkVersion を依存に含めることで外部ブックマーク操作でも確実に再描画
    void bookmarkVersion;
    const curBufVer = buffer.getVersion();
    let matchingBracket: Position | null;
    const bc = bracketCacheRef.current;
    if (
      bc.buffer === buffer &&
      bc.version === curBufVer &&
      bc.line === cursor.line &&
      bc.column === cursor.column
    ) {
      matchingBracket = bc.result;
    } else {
      matchingBracket = BracketMatcher.findMatchingBracket(buffer, cursor);
      bracketCacheRef.current = {
        buffer,
        version: curBufVer,
        line: cursor.line,
        column: cursor.column,
        result: matchingBracket,
      };
    }

    rendererRef.current.render(
      buffer,
      lineMap,
      metrics,
      viewport,
      cursor,
      selection,
      syntaxRule,
      undefined,
      settings.wrapConfig.wrapMode === 'column' ? settings.wrapConfig.wrapColumn : 0,
      imeText ? { text: imeText, cursor: imeText.length } : null,
      settings.showSymbols,
      bookmarkManager,
      matchingBracket,
      searchHighlight,
      {
        showRuler: settings.showRuler,
        rulerHeight,
        showLineNumbers: settings.showLineNumbers,
        lineNumberType: settings.lineNumberType,
        lineSpacing: settings.lineSpacing,
        showModifiedGutter,
        lineTermType: settings.lineTermType,
        lineTermChar: settings.lineTermChar,
        lineNumWidth: settings.lineNumWidth,
        isOverstrike,
        caretVisible: caretVisibleRef.current,
      },
      diffMarks,
      settings.colorSettings
    );
  }, [buffer, lineMap, metrics, viewport, cursor, selection, settings, bookmarkManager, bookmarkVersion, rulerHeight, searchHighlight, diffMarks, showModifiedGutter, isOverstrike, syntaxRule, imeText]);

  useEffect(() => {
    requestRenderRef.current = requestRender;
  }, [requestRender]);

  useEffect(() => {
    caretVisibleRef.current = true;
    const id = window.setInterval(() => {
      if (!isPaneFocusedRef.current || document.hidden) return;
      caretVisibleRef.current = !caretVisibleRef.current;
      requestRenderRef.current();
    }, 530);
    return () => window.clearInterval(id);
  }, [cursor.line, cursor.column, imeText]);

  // 行マップの再構築 (構築時のバッファ版数を記録し、二重構築を避ける)
  const lastBuiltVersionRef = useRef(-1);
  const rebuildLayout = useCallback(() => {
    lineMap.rebuildAll(Math.floor((viewport.width - 60) / metrics.charWidth));
    lastBuiltVersionRef.current = buffer.getVersion();
  }, [lineMap, viewport.width, metrics.charWidth, buffer]);

  // 設定・ビューポート幅・ズーム変更時のみフォントメトリクス更新および行マップ再構築
  // (requestRender を依存に含めないことで、カーソル移動・スクロール時の毎フレーム全行再レイアウトを完全に根絶)
  useEffect(() => {
    const curEffectiveFontSize = Math.max(8, Math.round(settings.fontSize * (zoomPercent / 100)));
    const newMetrics = FontMetrics.getMetrics(
      settings.fontFamily,
      curEffectiveFontSize
    );
    setMetrics((prev) =>
      prev.fontFamily === newMetrics.fontFamily &&
      prev.fontSize === newMetrics.fontSize &&
      prev.charWidth === newMetrics.charWidth &&
      prev.lineHeight === newMetrics.lineHeight
        ? prev
        : newMetrics
    );
    if (rendererRef.current && settings.theme) {
      rendererRef.current.setTheme(settings.theme);
    }
    layoutEngine.setConfig(buildEffectiveWrapConfig(settings));
    lineMap.rebuildAll(Math.floor((viewport.width - 60) / newMetrics.charWidth));
    lastBuiltVersionRef.current = buffer.getVersion();
  }, [settings, viewport.width, zoomPercent, layoutEngine, lineMap, buffer, buildEffectiveWrapConfig]);

  // バッファインスタンス変更時の行マップ再構築
  useEffect(() => {
    rebuildLayout();
  }, [buffer, rebuildLayout]);

  // Undo/Redo・貼り付け・他ペインでの編集など、buffer を直接更新した場合の再構築
  useEffect(() => {
    if (lastBuiltVersionRef.current !== buffer.getVersion()) {
      rebuildLayout();
      requestRender();
    }
  });

  useEffect(() => {
    requestRender();
  }, [requestRender]);

  // カーソル位置情報（ステータスバー用）の算出 & 自動スクロール & IME位置同期
  const updateCursorDetails = useCallback(
    (pos: Position) => {
      const vPos = lineMap.logicalToVisual(pos);
      const lineText = buffer.getLine(pos.line);
      const char = lineText[pos.column] || '';
      const charCode = char
        ? `U+${char.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')} ('${char}')`
        : '';
      onCursorChange(pos, vPos.visualColumn, charCode);

      const curLineHeight = metrics.lineHeight + (settings.lineSpacing || 0);
      const gutterW = rendererRef.current ? rendererRef.current.getGutterWidth(settings.showLineNumbers, buffer.getLineCount(), metrics.charWidth) : 32;
      const rulerH = rendererRef.current ? rendererRef.current.getRulerHeight(settings.showRuler) : 20;

      // ビューポート外への移動時に自動スクロール
      setViewport((prev) => {
        const curX = gutterW + vPos.visualColumn * metrics.charWidth;
        const curY = rulerH + vPos.visualLine * curLineHeight;

        let newScrollTop = prev.scrollTop;
        let newScrollLeft = prev.scrollLeft;

        if (curY < prev.scrollTop + rulerH) {
          newScrollTop = Math.max(0, curY - rulerH);
        } else if (curY + curLineHeight > prev.scrollTop + prev.height) {
          newScrollTop = curY + curLineHeight - prev.height;
        }

        if (curX < prev.scrollLeft + gutterW) {
          newScrollLeft = Math.max(0, curX - gutterW);
        } else if (curX + metrics.charWidth > prev.scrollLeft + prev.width) {
          newScrollLeft = curX + metrics.charWidth - prev.width;
        }

        if (newScrollTop !== prev.scrollTop || newScrollLeft !== prev.scrollLeft) {
          return { ...prev, scrollTop: newScrollTop, scrollLeft: newScrollLeft };
        }
        return prev;
      });

      // IME 入力位置の更新
      if (inputBridgeRef.current && rendererRef.current) {
        const x = gutterW + vPos.visualColumn * metrics.charWidth - viewport.scrollLeft;
        const y = rulerH + vPos.visualLine * curLineHeight - viewport.scrollTop;
        inputBridgeRef.current.updateCursorPosition(x, y);
      }
    },
    [buffer, lineMap, metrics, viewport.scrollLeft, viewport.scrollTop, onCursorChange, inputBridgeRef, settings]
  );

  // コンテナのリサイズ監視 & CanvasRenderer の単一インスタンス維持（マウント時に1度だけ生成し構文キャッシュを保持）
  const showHScrollbarRef = useRef(showHScrollbar);
  useEffect(() => {
    showHScrollbarRef.current = showHScrollbar;
    const container = containerRef.current;
    if (!container) return;
    const hBar = showHScrollbar ? 16 : 0;
    const rect = container.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      setViewport((prev) => {
        const nextW = Math.max(100, Math.floor(rect.width) - 16);
        const nextH = Math.max(100, Math.floor(rect.height) - hBar);
        if (prev.width === nextW && prev.height === nextH) return prev;
        return { ...prev, width: nextW, height: nextH };
      });
    }
  }, [showHScrollbar]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    if (canvasRef.current && !rendererRef.current) {
      rendererRef.current = new CanvasRenderer(canvasRef.current);
    }

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        const hBar = showHScrollbarRef.current ? 16 : 0;
        // スクロールバー幅 (16px) を差し引いた表示領域
        setViewport((prev) => {
          const nextW = Math.max(100, width - 16);
          const nextH = Math.max(100, height - hBar);
          if (prev.width === nextW && prev.height === nextH) return prev;
          return { ...prev, width: nextW, height: nextH };
        });
      }
    });
    ro.observe(container);

    return () => ro.disconnect();
  }, []);

  // 外部からのカーソル更新時（行ジャンプ・Grepジャンプ・タグジャンプ等）の自動スクロールおよびステータス追従 (P1-2是正)
  const lastObservedCursorRef = useRef<Position>({ line: -1, column: -1 });
  useEffect(() => {
    if (
      lastObservedCursorRef.current.line !== cursor.line ||
      lastObservedCursorRef.current.column !== cursor.column
    ) {
      lastObservedCursorRef.current = { line: cursor.line, column: cursor.column };
      updateCursorDetails(cursor);
    }
  }, [cursor.line, cursor.column, cursor, updateCursorDetails]);

  const effectiveLineHeight = metrics.lineHeight + (settings.lineSpacing || 0);
  const totalVisualLines = lineMap.getVisualLineCount();
  const maxScrollY = Math.max(0, totalVisualLines * effectiveLineHeight - viewport.height + 100);
  const minHorizontalCols = freeCursor ? Math.max(250, cursor.column + 20) : 0;
  const maxDocumentVisualCols = Math.max(lineMap.getMaxVisualColumn(), minHorizontalCols);
  const contentWidthPx = Math.max(viewport.width, (maxDocumentVisualCols + 12) * metrics.charWidth + 64);
  const maxScrollX = Math.max(0, contentWidthPx - viewport.width);

  // 分割ペイン間のスクロール同期（ループ防止付き）
  const onScrollViewportRef = useRef(onScrollViewport);
  const lastEmittedScrollRef = useRef({ top: 0, left: 0 });
  useEffect(() => {
    onScrollViewportRef.current = onScrollViewport;
  }, [onScrollViewport]);

  useEffect(() => {
    if (syncedScrollTop === undefined) return;
    const clamped = Math.max(0, Math.min(maxScrollY, syncedScrollTop));
    lastEmittedScrollRef.current.top = clamped;
    setViewport((prev) => (Math.abs(prev.scrollTop - clamped) < 0.5 ? prev : { ...prev, scrollTop: clamped }));
  }, [syncedScrollTop, maxScrollY]);

  useEffect(() => {
    if (syncedScrollLeft === undefined) return;
    const clamped = Math.max(0, Math.min(maxScrollX, syncedScrollLeft));
    lastEmittedScrollRef.current.left = clamped;
    setViewport((prev) => (Math.abs(prev.scrollLeft - clamped) < 0.5 ? prev : { ...prev, scrollLeft: clamped }));
  }, [syncedScrollLeft, maxScrollX]);

  useEffect(() => {
    const prev = lastEmittedScrollRef.current;
    if (Math.abs(prev.top - viewport.scrollTop) >= 0.5 || Math.abs(prev.left - viewport.scrollLeft) >= 0.5) {
      lastEmittedScrollRef.current = { top: viewport.scrollTop, left: viewport.scrollLeft };
      onScrollViewportRef.current?.(viewport.scrollTop, viewport.scrollLeft);
    }
  }, [viewport.scrollTop, viewport.scrollLeft]);

  // 単語補完用のバッファ単語キャッシュ（buffer.getVersion() が変わらない限り全文再走査しない）
  const wordCompletionCacheRef = useRef<{ buffer: TextBuffer | null; version: number; words: string[] }>({
    buffer: null,
    version: -1,
    words: [],
  });

  // 単語補完のトリガー
  const handleTriggerWordCompletion = useCallback(() => {
    const lineText = buffer.getLine(cursor.line);
    let startCol = cursor.column;
    while (startCol > 0 && /[a-zA-Z0-9_]/.test(lineText[startCol - 1])) {
      startCol--;
    }
    const prefix = lineText.slice(startCol, cursor.column);

    // Buffer 内の単語収集（版数キャッシュ利用）
    let uniqueWords: string[];
    const curVer = buffer.getVersion();
    if (wordCompletionCacheRef.current.buffer === buffer && wordCompletionCacheRef.current.version === curVer) {
      uniqueWords = wordCompletionCacheRef.current.words;
    } else {
      const fullText = buffer.getText();
      const wordMatches = fullText.match(/\b[a-zA-Z_][a-zA-Z0-9_]{1,}\b/g) || [];
      uniqueWords = Array.from(new Set(wordMatches));
      wordCompletionCacheRef.current = { buffer, version: curVer, words: uniqueWords };
    }

    // 予約語
    const kwList = SYNTAX_KEYWORDS[settings.syntaxName] || SYNTAX_KEYWORDS['JavaScript/TypeScript'] || [];

    const lowerPrefix = prefix.toLowerCase();
    const candList: CompletionCandidate[] = [];

    // 予約語から先頭一致
    for (const kw of kwList) {
      if (!prefix || kw.toLowerCase().startsWith(lowerPrefix)) {
        candList.push({ word: kw, isKeyword: true });
      }
    }
    // 本文単語から先頭一致
    for (const w of uniqueWords) {
      if ((!prefix || w.toLowerCase().startsWith(lowerPrefix)) && !candList.some((c) => c.word === w)) {
        candList.push({ word: w, isKeyword: false });
      }
    }

    if (candList.length === 0) return;

    // キャレットの画面座標計算
    const vPos = lineMap.logicalToVisual(cursor);
    const gutterW = rendererRef.current ? rendererRef.current.getGutterWidth(settings.showLineNumbers, buffer.getLineCount(), metrics.charWidth) : 56;
    const rulerH = rendererRef.current ? rendererRef.current.getRulerHeight(settings.showRuler) : 18;
    const curX = gutterW + vPos.visualColumn * metrics.charWidth - viewport.scrollLeft;
    const curY = rulerH + (vPos.visualLine + 1) * effectiveLineHeight - viewport.scrollTop;

    const rect = containerRef.current?.getBoundingClientRect();
    const screenX = (rect?.left || 0) + curX;
    const screenY = (rect?.top || 0) + curY;

    setCompletionPrefix(prefix);
    setCompletionCandidates(candList.slice(0, 80));
    setCompletionAnchor({ x: screenX, y: screenY });
    setIsCompletionOpen(true);
  }, [buffer, cursor, lineMap, settings.showLineNumbers, settings.showRuler, settings.syntaxName, metrics.charWidth, effectiveLineHeight, viewport.scrollLeft, viewport.scrollTop]);

  // メニュー／コマンド一覧からの「単語補完」呼び出しをアクティブペインで受信
  const handleTriggerWordCompletionRef = useRef(handleTriggerWordCompletion);
  useEffect(() => {
    handleTriggerWordCompletionRef.current = handleTriggerWordCompletion;
  }, [handleTriggerWordCompletion]);

  useEffect(() => {
    const onGlobalWordComplete = () => {
      if (isPaneFocusedRef.current) {
        handleTriggerWordCompletionRef.current();
      }
    };
    window.addEventListener('sakura-trigger-word-complete', onGlobalWordComplete);
    return () => window.removeEventListener('sakura-trigger-word-complete', onGlobalWordComplete);
  }, []);

  const handleSelectCompletion = useCallback((chosenWord: string) => {
    setIsCompletionOpen(false);
    const lineText = buffer.getLine(cursor.line);
    let startCol = cursor.column;
    while (startCol > 0 && /[a-zA-Z0-9_]/.test(lineText[startCol - 1])) {
      startCol--;
    }

    onBeforeChange?.();
    buffer.deleteRange({
      start: { line: cursor.line, column: startCol },
      end: cursor,
      isBoxSelect: false,
    });
    const newPos = buffer.insert({ line: cursor.line, column: startCol }, chosenWord);
    lineMap.rebuildAll();
    updateCursorDetails(newPos);
    onContentChange();
    inputBridgeRef.current?.focus();
  }, [buffer, cursor, lineMap, updateCursorDetails, onContentChange, inputBridgeRef, onBeforeChange]);

  // Props の最新参照を保持して InputBridge の再生成・フォーカス喪失を完全に防止
  const cursorRef = useRef(cursor);
  const selectionRef = useRef(selection);
  const bufferRef = useRef(buffer);
  const settingsRef = useRef(settings);
  const readOnlyRef = useRef(readOnly);
  const isOverstrikeRef = useRef(isOverstrike);
  const freeCursorRef = useRef(freeCursor);
  const preferredVisualColRef = useRef<number | null>(null);
  // 連続入力を 1 回の Undo にまとめるための状態
  const lastTypingRef = useRef<{ time: number; line: number; column: number } | null>(null);
  const beginEdit = (typing?: { line: number; column: number }) => {
    const now = Date.now();
    const last = lastTypingRef.current;
    if (typing && last && now - last.time < 1000 && last.line === typing.line && last.column === typing.column) {
      lastTypingRef.current = { time: now, line: typing.line, column: typing.column };
      return; // 直前の連続入力と同一操作
    }
    lastTypingRef.current = null;
    onBeforeChange?.();
  };

  const onRecordMacroCommandRef = useRef(onRecordMacroCommand);

  const bridgeHandlersRef = useRef<InputBridgeHandlers>({} as InputBridgeHandlers);

  useEffect(() => {
    onRecordMacroCommandRef.current = onRecordMacroCommand;
    cursorRef.current = cursor;
    selectionRef.current = selection;
    bufferRef.current = buffer;
    settingsRef.current = settings;
    readOnlyRef.current = readOnly;
    isOverstrikeRef.current = isOverstrike;
    freeCursorRef.current = freeCursor;

    bridgeHandlersRef.current = {
    onInsertText: (text) => {
      if (readOnlyRef.current) return;
      preferredVisualColRef.current = null;
      const curCursor = cursorRef.current;
      const curSelection = selectionRef.current;
      const curBuffer = bufferRef.current;
      const isPlainTyping = !curSelection && !text.includes('\n') && !text.includes('\r');
      beginEdit(isPlainTyping ? curCursor : undefined);
      let insertPos = curCursor;
      if (curSelection) {
        if (curSelection.isBoxSelect && curSelection.boxStartCol !== undefined && curSelection.boxEndCol !== undefined) {
          const tabSize = settingsRef.current.wrapConfig?.tabSize || 4;
          curBuffer.deleteBox(curSelection.start.line, curSelection.end.line, curSelection.boxStartCol, curSelection.boxEndCol, tabSize);
          const sLine = Math.min(curSelection.start.line, curSelection.end.line);
          const sVCol = Math.min(curSelection.boxStartCol, curSelection.boxEndCol);
          insertPos = {
            line: sLine,
            column: TextBuffer.visualColToInsertIndex(curBuffer.getLine(sLine), sVCol, tabSize).index,
          };
        } else {
          const res = curBuffer.deleteRange(curSelection);
          insertPos = res.newPos;
        }
        onSelectionChange(null);
      } else if (isOverstrikeRef.current && text !== '\n' && text !== '\r\n') {
        // 上書きモード: カーソル位置から文字数分を上書き
        const curLine = curBuffer.getLine(curCursor.line);
        const charsToOverwrite = text.length;
        const availableChars = Math.max(0, curLine.length - curCursor.column);
        const deleteCount = Math.min(charsToOverwrite, availableChars);
        if (deleteCount > 0) {
          curBuffer.deleteRange({
            start: curCursor,
            end: { line: curCursor.line, column: curCursor.column + deleteCount },
            isBoxSelect: false,
          });
        }
      }

      // フリーカーソル: 行末以降にカーソルがある場合、半角空白で埋める
      if (freeCursorRef.current && !curSelection) {
        const curLine = curBuffer.getLine(curCursor.line);
        if (curCursor.column > curLine.length) {
          const padSpaces = ' '.repeat(curCursor.column - curLine.length);
          curBuffer.insert({ line: curCursor.line, column: curLine.length }, padSpaces);
          insertPos = { line: curCursor.line, column: curCursor.column };
        }
      }

      // 自動インデント・改行時末尾空白削除・C/C++ スマートインデント処理
      let textToInsert = text;
      const curSettings = settingsRef.current;
      if (text === '\n') {
        const curLineText = curBuffer.getLine(insertPos.line);
        // 改行時に前行の末尾空白を削除 (bRTrimPrevLine)
        if (curSettings.rtrimPrevLine) {
          const beforeBreak = curLineText.slice(0, insertPos.column);
          const trimmedBefore = beforeBreak.replace(/[ \t]+$/, '');
          const trimLen = beforeBreak.length - trimmedBefore.length;
          if (trimLen > 0) {
            curBuffer.deleteRange({
              start: { line: insertPos.line, column: insertPos.column - trimLen },
              end: { line: insertPos.line, column: insertPos.column },
              isBoxSelect: false,
            });
            insertPos = { line: insertPos.line, column: insertPos.column - trimLen };
          }
        }
        if (curSettings.autoIndent) {
          const latestLineText = curBuffer.getLine(insertPos.line);
          const indentRegex = curSettings.autoIndentZenSpace !== false ? /^([ \t\u3000]+)/ : /^([ \t]+)/;
          const indentMatch = latestLineText.match(indentRegex);
          let nextIndent = indentMatch ? indentMatch[1] : '';
          // スマートインデント (C/C++: 行末が '{' なら1段字下げを追加)
          if (curSettings.smartIndent === 1) {
            const beforeCursorTrimmed = latestLineText.slice(0, insertPos.column).trimEnd();
            if (beforeCursorTrimmed.endsWith('{')) {
              const tabSize = curSettings.wrapConfig?.tabSize || 4;
              nextIndent += curSettings.insertSpacesForTab ? ' '.repeat(tabSize) : '\t';
            }
          }
          if (nextIndent) {
            textToInsert = '\n' + nextIndent;
          }
        }
      } else if (text === '}' && curSettings.smartIndent === 1 && !curSelection) {
        // スマートインデント (C/C++: 空白のみの行に '}' を入力したら1段逆インデント)
        const curLineText = curBuffer.getLine(insertPos.line);
        const beforeCursor = curLineText.slice(0, insertPos.column);
        if (/^[ \t]+$/.test(beforeCursor)) {
          const tabSize = curSettings.wrapConfig?.tabSize || 4;
          const removeLen = beforeCursor.endsWith('\t')
            ? 1
            : Math.min(tabSize, beforeCursor.length);
          if (removeLen > 0) {
            curBuffer.deleteRange({
              start: { line: insertPos.line, column: insertPos.column - removeLen },
              end: { line: insertPos.line, column: insertPos.column },
              isBoxSelect: false,
            });
            insertPos = { line: insertPos.line, column: insertPos.column - removeLen };
          }
        }
      }

      const newPos = curBuffer.insert(insertPos, textToInsert);
      if (!textToInsert.includes('\n') && !textToInsert.includes('\r')) {
        lineMap.updateLogicalLine(insertPos.line, Math.floor((viewport.width - 60) / metrics.charWidth));
        lastBuiltVersionRef.current = curBuffer.getVersion();
      } else {
        rebuildLayout();
      }
      if (isPlainTyping) lastTypingRef.current = { time: Date.now(), line: newPos.line, column: newPos.column };
      updateCursorDetails(newPos);
      onContentChange();
      if (textToInsert === '\n' || textToInsert === '\r\n') {
        onRecordMacroCommandRef.current?.('S_Char(13);');
      } else if (textToInsert === '\t') {
        onRecordMacroCommandRef.current?.('S_Char(9);');
      } else {
        onRecordMacroCommandRef.current?.(`S_InsText(${formatSakuraMacroString(textToInsert)});`);
      }
    },
    onDeleteChar: (direction) => {
      if (readOnlyRef.current) return;
      preferredVisualColRef.current = null;
      const curCursor = cursorRef.current;
      const curSelection = selectionRef.current;
      const curBuffer = bufferRef.current;
      const canDelete = curSelection
        ? true
        : direction === 'backspace'
          ? curCursor.column > 0 || curCursor.line > 0
          : curCursor.column < curBuffer.getLine(curCursor.line).length || curCursor.line < curBuffer.getLineCount() - 1;
      if (!canDelete) return;
      beginEdit();
      onRecordMacroCommandRef.current?.(direction === 'backspace' ? 'S_DeleteBack(0);' : 'S_Delete(0);');

      if (curSelection) {
        let newPos: Position;
        if (curSelection.isBoxSelect && curSelection.boxStartCol !== undefined && curSelection.boxEndCol !== undefined) {
          const tabSize = settingsRef.current.wrapConfig?.tabSize || 4;
          curBuffer.deleteBox(curSelection.start.line, curSelection.end.line, curSelection.boxStartCol, curSelection.boxEndCol, tabSize);
          const sLine = Math.min(curSelection.start.line, curSelection.end.line);
          const sVCol = Math.min(curSelection.boxStartCol, curSelection.boxEndCol);
          newPos = {
            line: sLine,
            column: TextBuffer.visualColToInsertIndex(curBuffer.getLine(sLine), sVCol, tabSize).index,
          };
        } else {
          const res = curBuffer.deleteRange(curSelection);
          newPos = res.newPos;
        }
        onSelectionChange(null);
        rebuildLayout();
        updateCursorDetails(newPos);
        onContentChange();
        return;
      }

      if (direction === 'backspace') {
        if (curCursor.column > 0) {
          const lineStr = curBuffer.getLine(curCursor.line);
          const isSurr =
            curCursor.column >= 2 &&
            lineStr.charCodeAt(curCursor.column - 2) >= 0xd800 &&
            lineStr.charCodeAt(curCursor.column - 2) <= 0xdbff;
          const delStep = isSurr ? 2 : 1;
          curBuffer.deleteRange({
            start: { line: curCursor.line, column: curCursor.column - delStep },
            end: curCursor,
            isBoxSelect: false,
          });
          const newPos = { line: curCursor.line, column: curCursor.column - delStep };
          lineMap.updateLogicalLine(curCursor.line, Math.floor((viewport.width - 60) / metrics.charWidth));
          lastBuiltVersionRef.current = curBuffer.getVersion();
          updateCursorDetails(newPos);
          onContentChange();
        } else if (curCursor.line > 0) {
          const prevLine = curBuffer.getLine(curCursor.line - 1);
          curBuffer.deleteRange({
            start: { line: curCursor.line - 1, column: prevLine.length },
            end: curCursor,
            isBoxSelect: false,
          });
          const newPos = { line: curCursor.line - 1, column: prevLine.length };
          rebuildLayout();
          updateCursorDetails(newPos);
          onContentChange();
        }
      } else {
        // delete
        const currentLine = curBuffer.getLine(curCursor.line);
        if (curCursor.column < currentLine.length) {
          const code = currentLine.charCodeAt(curCursor.column);
          const isSurr = code >= 0xd800 && code <= 0xdbff && curCursor.column + 1 < currentLine.length;
          const delStep = isSurr ? 2 : 1;
          curBuffer.deleteRange({
            start: curCursor,
            end: { line: curCursor.line, column: curCursor.column + delStep },
            isBoxSelect: false,
          });
          lineMap.updateLogicalLine(curCursor.line, Math.floor((viewport.width - 60) / metrics.charWidth));
          lastBuiltVersionRef.current = curBuffer.getVersion();
          updateCursorDetails(curCursor);
          onContentChange();
        } else if (curCursor.line < curBuffer.getLineCount() - 1) {
          curBuffer.deleteRange({
            start: curCursor,
            end: { line: curCursor.line + 1, column: 0 },
            isBoxSelect: false,
          });
          rebuildLayout();
          updateCursorDetails(curCursor);
          onContentChange();
        }
      }
    },
    onMoveCursor: (deltaLine, deltaCol, select, isBoxSelect) => {
      lastTypingRef.current = null;
      const curCursor = cursorRef.current;
      const curBuffer = bufferRef.current;
      let newPos: Position = { ...curCursor };
      const currentLineText = curBuffer.getLine(newPos.line);

      if (deltaLine === 0 && deltaCol !== 0) {
        // 水平移動: サロゲートペア境界・行末・行頭の折り返しに対応
        preferredVisualColRef.current = null;
        if (deltaCol < 0) {
          // 左移動
          if (newPos.column > 0) {
            const isSurr =
              newPos.column >= 2 &&
              newPos.column <= currentLineText.length &&
              currentLineText.charCodeAt(newPos.column - 2) >= 0xd800 &&
              currentLineText.charCodeAt(newPos.column - 2) <= 0xdbff &&
              currentLineText.charCodeAt(newPos.column - 1) >= 0xdc00 &&
              currentLineText.charCodeAt(newPos.column - 1) <= 0xdfff;
            newPos = { line: newPos.line, column: newPos.column - (isSurr ? 2 : 1) };
          } else if (newPos.line > 0) {
            // 前の行の行末へ
            const prevLineText = curBuffer.getLine(newPos.line - 1);
            newPos = { line: newPos.line - 1, column: prevLineText.length };
          }
        } else {
          // 右移動
          if (newPos.column < currentLineText.length) {
            const code = currentLineText.charCodeAt(newPos.column);
            const isSurr =
              code >= 0xd800 &&
              code <= 0xdbff &&
              newPos.column + 1 < currentLineText.length &&
              currentLineText.charCodeAt(newPos.column + 1) >= 0xdc00 &&
              currentLineText.charCodeAt(newPos.column + 1) <= 0xdfff;
            newPos = { line: newPos.line, column: newPos.column + (isSurr ? 2 : 1) };
          } else if (freeCursorRef.current) {
            newPos = { line: newPos.line, column: newPos.column + 1 };
          } else if (newPos.line < curBuffer.getLineCount() - 1) {
            // 次の行の行頭へ
            newPos = { line: newPos.line + 1, column: 0 };
          }
        }
      } else if (deltaLine !== 0) {
        // 垂直移動: 表示行・折り返し行および preferredVisualCol を考慮
        const vPos = lineMap.logicalToVisual(curCursor);
        if (preferredVisualColRef.current === null) {
          preferredVisualColRef.current = vPos.visualColumn;
        }
        let newVRow = vPos.visualLine + deltaLine;
        newVRow = Math.max(0, Math.min(newVRow, lineMap.getVisualLineCount() - 1));

        const targetVCol = preferredVisualColRef.current;
        newPos = lineMap.visualToLogical(newVRow, targetVCol);
        if (freeCursorRef.current) {
          newPos = { line: newPos.line, column: targetVCol };
        }
      }

      if (select || isBoxSelect) {
        const curSelection = selectionRef.current;
        const vPos = lineMap.logicalToVisual(newPos);
        if (!curSelection) {
          onSelectionChange({
            start: curCursor,
            end: newPos,
            isBoxSelect,
            boxStartCol: lineMap.logicalToVisual(curCursor).visualColumn,
            boxEndCol: vPos.visualColumn,
          });
        } else {
          onSelectionChange({
            ...curSelection,
            end: newPos,
            isBoxSelect: isBoxSelect || curSelection.isBoxSelect,
            boxEndCol: vPos.visualColumn,
          });
        }
      } else {
        onSelectionChange(null);
      }

      updateCursorDetails(newPos);
      const selSuffix = select || isBoxSelect ? '_Sel' : '';
      if (deltaLine < 0) {
        for (let i = 0; i < Math.abs(deltaLine); i++) onRecordMacroCommandRef.current?.(`S_Up${selSuffix}(0);`);
      } else if (deltaLine > 0) {
        for (let i = 0; i < deltaLine; i++) onRecordMacroCommandRef.current?.(`S_Down${selSuffix}(0);`);
      }
      if (deltaCol < 0) {
        for (let i = 0; i < Math.abs(deltaCol); i++) onRecordMacroCommandRef.current?.(`S_Left${selSuffix}(0);`);
      } else if (deltaCol > 0) {
        for (let i = 0; i < deltaCol; i++) onRecordMacroCommandRef.current?.(`S_Right${selSuffix}(0);`);
      }
    },
    onSetCursor: (pos, select) => {
      preferredVisualColRef.current = null;
      if (!select) onSelectionChange(null);
      updateCursorDetails(pos);
    },
    onBoxDrag: (sLine, eLine, sCol, eCol) => {
      onSelectionChange({
        start: { line: sLine, column: 0 },
        end: { line: eLine, column: 0 },
        isBoxSelect: true,
        boxStartCol: sCol,
        boxEndCol: eCol,
      });
    },
    onCopy: () => {
      const curSelection = selectionRef.current;
      const curBuffer = bufferRef.current;
      const tabSize = settingsRef.current.wrapConfig?.tabSize || 4;
      let textToCopy: string;
      if (curSelection) {
        textToCopy = curBuffer.getTextInRange(curSelection, tabSize);
      } else {
        // サクラエディタ標準: 未選択時 Ctrl+C で現在行全体（改行含む）をコピー
        const lineIdx = cursorRef.current.line;
        const eolType = curBuffer.getLineEnding(lineIdx);
        const eol = eolType === 'LF' ? '\n' : eolType === 'CR' ? '\r' : '\r\n';
        textToCopy = curBuffer.getLine(lineIdx) + eol;
      }
      navigator.clipboard.writeText(textToCopy).catch(() => {});
      onRecordMacroCommandRef.current?.('S_Copy(0);');
    },
    onCut: () => {
      if (readOnlyRef.current) return;
      const curSelection = selectionRef.current;
      const curBuffer = bufferRef.current;
      const tabSize = settingsRef.current.wrapConfig?.tabSize || 4;
      if (!curSelection) {
        // サクラエディタ標準: 未選択時 Ctrl+X / F7 で現在行全体（改行含む）を切り取り
        const lineIdx = cursorRef.current.line;
        const lineText = curBuffer.getLine(lineIdx);
        const eolType = curBuffer.getLineEnding(lineIdx);
        const eol = eolType === 'LF' ? '\n' : eolType === 'CR' ? '\r' : '\r\n';
        navigator.clipboard.writeText(lineText + eol).catch(() => {});
        beginEdit();
        onRecordMacroCommandRef.current?.('S_Cut(0);');
        curBuffer.deleteLines([lineIdx]);
        const nextLine = Math.min(lineIdx, Math.max(0, curBuffer.getLineCount() - 1));
        rebuildLayout();
        updateCursorDetails({ line: nextLine, column: 0 });
        onContentChange();
        return;
      }
      const textToCut = curBuffer.getTextInRange(curSelection, tabSize);
      navigator.clipboard.writeText(textToCut).catch(() => {});
      beginEdit();
      onRecordMacroCommandRef.current?.('S_Cut(0);');
      let newPos: Position;
      if (curSelection.isBoxSelect && curSelection.boxStartCol !== undefined && curSelection.boxEndCol !== undefined) {
        curBuffer.deleteBox(curSelection.start.line, curSelection.end.line, curSelection.boxStartCol, curSelection.boxEndCol, tabSize);
        const sLine = Math.min(curSelection.start.line, curSelection.end.line);
        const sVCol = Math.min(curSelection.boxStartCol, curSelection.boxEndCol);
        newPos = {
          line: sLine,
          column: TextBuffer.visualColToInsertIndex(curBuffer.getLine(sLine), sVCol, tabSize).index,
        };
      } else {
        const res = curBuffer.deleteRange(curSelection);
        newPos = res.newPos;
      }
      onSelectionChange(null);
      rebuildLayout();
      updateCursorDetails(newPos);
      onContentChange();
    },
    onPaste: (text) => {
      if (readOnlyRef.current) return;
      const curSelection = selectionRef.current;
      const curBuffer = bufferRef.current;
      const curCursor = cursorRef.current;
      const tabSize = settingsRef.current.wrapConfig?.tabSize || 4;
      let targetPos = curCursor;
      beginEdit();
      if (curSelection) {
        if (curSelection.isBoxSelect && curSelection.boxStartCol !== undefined && curSelection.boxEndCol !== undefined) {
          curBuffer.deleteBox(curSelection.start.line, curSelection.end.line, curSelection.boxStartCol, curSelection.boxEndCol, tabSize);
          const sLine = Math.min(curSelection.start.line, curSelection.end.line);
          const sVCol = Math.min(curSelection.boxStartCol, curSelection.boxEndCol);
          targetPos = {
            line: sLine,
            column: TextBuffer.visualColToInsertIndex(curBuffer.getLine(sLine), sVCol, tabSize).index,
          };
        } else {
          const res = curBuffer.deleteRange(curSelection);
          targetPos = res.newPos;
        }
        onSelectionChange(null);
      }
      const newPos = curBuffer.insert(targetPos, text);
      rebuildLayout();
      updateCursorDetails(newPos);
      onContentChange();
      onRecordMacroCommandRef.current?.('S_Paste(0);');
    },
    onDeleteSelection: () => {
      if (readOnlyRef.current) return;
      const curSelection = selectionRef.current;
      if (!curSelection) return;
      const curBuffer = bufferRef.current;
      beginEdit();
      onRecordMacroCommandRef.current?.('S_Delete(0);');
      let newPos: Position;
      if (curSelection.isBoxSelect && curSelection.boxStartCol !== undefined && curSelection.boxEndCol !== undefined) {
        curBuffer.deleteBox(curSelection.start.line, curSelection.end.line, curSelection.boxStartCol, curSelection.boxEndCol);
        newPos = {
          line: Math.min(curSelection.start.line, curSelection.end.line),
          column: Math.min(curSelection.boxStartCol, curSelection.boxEndCol),
        };
      } else {
        const res = curBuffer.deleteRange(curSelection);
        newPos = res.newPos;
      }
      onSelectionChange(null);
      rebuildLayout();
      updateCursorDetails(newPos);
      onContentChange();
    },
    onUndo: () => {
      onUndo?.();
    },
    onRedo: () => {
      onRedo?.();
    },
    onBookmarkToggle: () => {
      bookmarkManager.toggle(cursorRef.current.line);
      onBookmarkChange?.();
      requestRender();
      onRecordMacroCommandRef.current?.('S_BookmarkSet(0);');
    },
    onBookmarkNext: () => {
      const next = bookmarkManager.getNext(cursorRef.current.line, bufferRef.current.getLineCount());
      if (next !== null) {
        updateCursorDetails({ line: next, column: 0 });
        onRecordMacroCommandRef.current?.('S_BookmarkNext(0);');
      }
    },
    onBookmarkPrev: () => {
      const prev = bookmarkManager.getPrev(cursorRef.current.line);
      if (prev !== null) {
        updateCursorDetails({ line: prev, column: 0 });
        onRecordMacroCommandRef.current?.('S_BookmarkPrev(0);');
      }
    },
    onBracketJump: () => {
      const match = BracketMatcher.findMatchingBracket(bufferRef.current, cursorRef.current);
      if (match) {
        updateCursorDetails(match);
        onRecordMacroCommandRef.current?.('S_BracketPair(0);');
      }
    },
    onEscape: () => {
      if (selectionRef.current) {
        onSelectionChange(null);
      }
      onClearSearchHighlight?.();
      onRecordMacroCommandRef.current?.('S_CancelMode(0);');
    },
    onNavigateHome: (select, isFileTop) => {
      preferredVisualColRef.current = null;
      const curCursor = cursorRef.current;
      const curBuffer = bufferRef.current;
      let newPos: Position;
      if (isFileTop) {
        newPos = { line: 0, column: 0 };
        onRecordMacroCommandRef.current?.(select ? 'S_GoFileTop_Sel(0);' : 'S_GoFileTop(0);');
      } else {
        const vPos = lineMap.logicalToVisual(curCursor);
        const span = lineMap.getSpan(vPos.visualLine);
        if (span && span.isWrappedLine && curCursor.column !== span.startCharIndex) {
          // 折り返し行では表示行頭へ移動
          newPos = { line: curCursor.line, column: span.startCharIndex };
        } else {
          const curLineText = curBuffer.getLine(curCursor.line);
          const firstNonWs = curLineText.search(/\S/);
          const targetCol = curCursor.column === firstNonWs ? 0 : firstNonWs !== -1 ? firstNonWs : 0;
          newPos = { line: curCursor.line, column: targetCol };
        }
        onRecordMacroCommandRef.current?.(select ? 'S_GoLineTop_Sel(1);' : 'S_GoLineTop(1);');
      }
      if (select) {
        onSelectionChange({
          start: selectionRef.current ? selectionRef.current.start : curCursor,
          end: newPos,
          isBoxSelect: false,
        });
      } else {
        onSelectionChange(null);
      }
      updateCursorDetails(newPos);
    },
    onNavigateEnd: (select, isFileBottom) => {
      preferredVisualColRef.current = null;
      const curCursor = cursorRef.current;
      const curBuffer = bufferRef.current;
      let newPos: Position;
      if (isFileBottom) {
        const lastIdx = curBuffer.getLineCount() - 1;
        newPos = { line: lastIdx, column: curBuffer.getLine(lastIdx).length };
        onRecordMacroCommandRef.current?.(select ? 'S_GoFileEnd_Sel(0);' : 'S_GoFileEnd(0);');
      } else {
        const curLineLen = curBuffer.getLine(curCursor.line).length;
        const vPos = lineMap.logicalToVisual(curCursor);
        const span = lineMap.getSpan(vPos.visualLine);
        if (span && span.endCharIndex < curLineLen && curCursor.column !== span.endCharIndex) {
          // 折り返し行では表示行末へ移動
          newPos = { line: curCursor.line, column: span.endCharIndex };
        } else {
          newPos = { line: curCursor.line, column: curLineLen };
        }
        onRecordMacroCommandRef.current?.(select ? 'S_GoLineEnd_Sel(0);' : 'S_GoLineEnd(0);');
      }
      if (select) {
        onSelectionChange({
          start: selectionRef.current ? selectionRef.current.start : curCursor,
          end: newPos,
          isBoxSelect: false,
        });
      } else {
        onSelectionChange(null);
      }
      updateCursorDetails(newPos);
    },
    onNavigatePage: (direction, select) => {
      const curCursor = cursorRef.current;
      const linesPerPage = Math.max(1, Math.floor(viewport.height / effectiveLineHeight) - 1);
      const delta = direction === 'up' ? -linesPerPage : linesPerPage;
      const vPos = lineMap.logicalToVisual(curCursor);
      const maxVRow = Math.max(0, lineMap.getVisualLineCount() - 1);
      const targetVRow = Math.max(0, Math.min(maxVRow, vPos.visualLine + delta));
      const newPos = lineMap.visualToLogical(targetVRow, vPos.visualColumn);

      setViewport((prev) => ({
        ...prev,
        scrollTop: Math.max(0, Math.min(maxScrollY, prev.scrollTop + delta * effectiveLineHeight)),
      }));

      if (select) {
        onSelectionChange({
          start: selectionRef.current ? selectionRef.current.start : curCursor,
          end: newPos,
          isBoxSelect: false,
        });
      } else {
        onSelectionChange(null);
      }
      updateCursorDetails(newPos);
      onRecordMacroCommandRef.current?.(
        direction === 'up'
          ? select ? 'S_PageUp_Sel(0);' : 'S_PageUp(0);'
          : select ? 'S_PageDown_Sel(0);' : 'S_PageDown(0);'
      );
    },
    onNavigateWord: (direction, select) => {
      preferredVisualColRef.current = null;
      const curCursor = cursorRef.current;
      const curBuffer = bufferRef.current;
      let line = curCursor.line;
      let col = curCursor.column;
      const lineText = curBuffer.getLine(line);

      if (direction === 'left') {
        if (col > 0) {
          col--;
          while (col > 0 && getSakuraWordCharClass(lineText[col]) === 'space') col--;
          const cls = getSakuraWordCharClass(lineText[col]);
          while (col > 0 && getSakuraWordCharClass(lineText[col - 1]) === cls) col--;
        } else if (line > 0) {
          line--;
          col = curBuffer.getLine(line).length;
        }
      } else {
        if (col < lineText.length) {
          const cls = getSakuraWordCharClass(lineText[col]);
          while (col < lineText.length && getSakuraWordCharClass(lineText[col]) === cls) col++;
          while (col < lineText.length && getSakuraWordCharClass(lineText[col]) === 'space') col++;
        } else if (line < curBuffer.getLineCount() - 1) {
          line++;
          col = 0;
        }
      }

      const newPos = { line, column: col };
      if (select) {
        onSelectionChange({
          start: selectionRef.current ? selectionRef.current.start : curCursor,
          end: newPos,
          isBoxSelect: false,
        });
      } else {
        onSelectionChange(null);
      }
      updateCursorDetails(newPos);
      onRecordMacroCommandRef.current?.(
        direction === 'left'
          ? select ? 'S_WordLeft_Sel(0);' : 'S_WordLeft(0);'
          : select ? 'S_WordRight_Sel(0);' : 'S_WordRight(0);'
      );
    },
    onToggleOverstrike,
    onZoomWheel: (direction: number) => onZoomChange?.(direction),
    onWordComplete: handleTriggerWordCompletion,
    onIncrementalSearch: (backward) => onOpenIncrementalSearch?.(backward),
    onCompositionChange: (text) => setImeText(text),
    onSelectAll: () => {
      const curBuffer = bufferRef.current;
      const lastIdx = curBuffer.getLineCount() - 1;
      const lastLineLen = curBuffer.getLine(lastIdx).length;
      onSelectionChange({
        start: { line: 0, column: 0 },
        end: { line: lastIdx, column: lastLineLen },
        isBoxSelect: false,
      });
      updateCursorDetails({ line: lastIdx, column: lastLineLen });
      onRecordMacroCommandRef.current?.('S_SelectAll(0);');
    },
    onSave,
    onFind: onOpenSearch,
    onFindNext,
    onFindPrev,
    onReplace: onOpenReplace,
    onJump: onOpenJump,
    onIndent: () => {
      if (readOnlyRef.current) return;
      preferredVisualColRef.current = null;
      lastTypingRef.current = null;
      const curSelection = selectionRef.current;
      const curBuffer = bufferRef.current;
      const curSettings = settingsRef.current;
      const tabSize = curSettings.wrapConfig?.tabSize || 4;
      const tabStr = curSettings.insertSpacesForTab ? ' '.repeat(tabSize) : '\t';

      // 複数行選択時のみブロックインデント（単一行選択時は通常のタブ置換挿入）
      if (curSelection && curSelection.start.line !== curSelection.end.line) {
        const isReversed =
          curSelection.start.line > curSelection.end.line ||
          (curSelection.start.line === curSelection.end.line && curSelection.start.column > curSelection.end.column);
        const normStart = isReversed ? curSelection.end : curSelection.start;
        const normEnd = isReversed ? curSelection.start : curSelection.end;
        const sLine = normStart.line;
        // 終端が行頭 (column === 0) の行はインデント対象外 (サクラエディタ標準)
        const eLine = normEnd.column === 0 && normEnd.line > sLine ? normEnd.line - 1 : normEnd.line;

        beginEdit();
        for (let l = sLine; l <= eLine; l++) {
          curBuffer.insert({ line: l, column: 0 }, tabStr);
        }
        rebuildLayout();
        const nextNormStart = { line: normStart.line, column: normStart.column + tabStr.length };
        const nextNormEnd =
          normEnd.line <= eLine
            ? { line: normEnd.line, column: normEnd.column + tabStr.length }
            : { ...normEnd };
        onSelectionChange({
          ...curSelection,
          start: isReversed ? nextNormEnd : nextNormStart,
          end: isReversed ? nextNormStart : nextNormEnd,
        });
        onContentChange();
        onRecordMacroCommandRef.current?.('S_IndentTab(0);');
      } else {
        if (curSettings.insertSpacesForTab) {
          // ソフトタブ: 全角文字を考慮した表示桁 (visualColumn) 基準でタブストップへ揃える
          const curVCol = lineMap.logicalToVisual(cursorRef.current).visualColumn;
          const spacesCount = tabSize - (curVCol % tabSize);
          bridgeHandlersRef.current.onInsertText(' '.repeat(spacesCount));
        } else {
          bridgeHandlersRef.current.onInsertText('\t');
        }
      }
    },
    onUnindent: () => {
      if (readOnlyRef.current) return;
      preferredVisualColRef.current = null;
      lastTypingRef.current = null;
      const curSelection = selectionRef.current;
      const curBuffer = bufferRef.current;
      const curCursor = cursorRef.current;
      const tabSize = settingsRef.current.wrapConfig?.tabSize || 4;

      let sLine = curCursor.line;
      let eLine = curCursor.line;
      let isReversed = false;
      let normStart = curCursor;
      let normEnd = curCursor;

      if (curSelection) {
        isReversed =
          curSelection.start.line > curSelection.end.line ||
          (curSelection.start.line === curSelection.end.line && curSelection.start.column > curSelection.end.column);
        normStart = isReversed ? curSelection.end : curSelection.start;
        normEnd = isReversed ? curSelection.start : curSelection.end;
        sLine = normStart.line;
        eLine = normEnd.column === 0 && normEnd.line > sLine ? normEnd.line - 1 : normEnd.line;
      }

      // 削除対象が1行以上あるか事前確認（変更0件時の不要な Undo 記録を防止）
      const removals: Array<{ line: number; count: number }> = [];
      for (let l = sLine; l <= eLine; l++) {
        const line = curBuffer.getLine(l);
        if (line.startsWith('\t')) {
          removals.push({ line: l, count: 1 });
        } else {
          const leadingSpaces = line.match(/^ +/)?.[0].length || 0;
          const toRemove = Math.min(tabSize, leadingSpaces);
          if (toRemove > 0) {
            removals.push({ line: l, count: toRemove });
          }
        }
      }
      if (removals.length === 0) return;

      beginEdit();
      let removedStartCount = 0;
      let removedEndCount = 0;
      for (const r of removals) {
        curBuffer.deleteRange({
          start: { line: r.line, column: 0 },
          end: { line: r.line, column: r.count },
          isBoxSelect: false,
        });
        if (r.line === normStart.line) removedStartCount = r.count;
        if (r.line === normEnd.line) removedEndCount = r.count;
      }

      onRecordMacroCommandRef.current?.('S_UnindentTab(0);');
      rebuildLayout();
      if (curSelection) {
        const nextNormStart = { line: normStart.line, column: Math.max(0, normStart.column - removedStartCount) };
        const nextNormEnd = { line: normEnd.line, column: Math.max(0, normEnd.column - removedEndCount) };
        onSelectionChange({
          ...curSelection,
          start: isReversed ? nextNormEnd : nextNormStart,
          end: isReversed ? nextNormStart : nextNormEnd,
        });
      } else {
        updateCursorDetails({
          line: curCursor.line,
          column: Math.max(0, curCursor.column - removedStartCount),
        });
      }
      onContentChange();
    },
    onScroll: (dx, dy) => {
      setViewport((prev) => ({
        ...prev,
        scrollTop: Math.max(0, Math.min(prev.scrollTop + dy, maxScrollY)),
        scrollLeft: Math.max(0, Math.min(prev.scrollLeft + dx, maxScrollX)),
      }));
    },
    getCustomKeyBindings: () => customKeyBindings,
    getWheelConfig: () => ({
      scrollLines: wheelScrollLines,
      pageModifier: wheelPageModifier,
      horizModifier: wheelHorizModifier,
    }),
    };
  });

  // InputBridge の初期化 (マウント時に1度だけ生成し、フォーカスを維持)
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handlersProxy: InputBridgeHandlers = new Proxy({} as InputBridgeHandlers, {
      get: (_target, prop: keyof InputBridgeHandlers) => {
        return bridgeHandlersRef.current[prop];
      },
    });

    const bridge = new InputBridge(container, handlersProxy);
    inputBridgeRef.current = bridge;

    // 即座にフォーカスを当てる
    bridge.focus();
    const timer = setTimeout(() => {
      bridge.focus();
    }, 50);

    return () => {
      clearTimeout(timer);
      bridge.destroy();
      inputBridgeRef.current = null;
    };
  }, [inputBridgeRef]);

  // マウスイベント (クリック & ドラッグによる選択 / Alt 矩形選択 / ガタークリック)
  const isMouseDownRef = useRef(false);
  const isGutterDragRef = useRef(false);
  const gutterStartLineRef = useRef<number>(0);
  const dragStartLogicalRef = useRef<Position>({ line: 0, column: 0 });
  const dragStartVisualColRef = useRef<number>(0);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button === 2) return; // 右クリックはコンテキストメニューへ
    // クリック時に即座に不可視 textarea へフォーカス付与
    inputBridgeRef.current?.focus();
    lastTypingRef.current = null;

    if (!rendererRef.current) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;

    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    const gutterW = rendererRef.current.getGutterWidth(settings.showLineNumbers, buffer.getLineCount(), metrics.charWidth);
    const rulerH = rendererRef.current.getRulerHeight(settings.showRuler);

    if (mouseY < rulerH) return; // ルーラー領域

    const vRow = Math.max(0, Math.floor((mouseY - rulerH + viewport.scrollTop) / effectiveLineHeight));
    const vCol = Math.max(0, Math.round((mouseX - gutterW + viewport.scrollLeft) / metrics.charWidth));
    const pos = lineMap.visualToLogical(vRow, vCol);
    const finalPos = freeCursor ? { line: pos.line, column: vCol } : pos;

    // ガター（行番号・ブックマーク領域）クリック
    if (mouseX < gutterW) {
      if (mouseX < 16) {
        bookmarkManager.toggle(finalPos.line);
        onBookmarkChange?.();
        requestRender();
        return;
      }
      isMouseDownRef.current = true;
      isGutterDragRef.current = true;
      gutterStartLineRef.current = finalPos.line;
      const curLineLen = buffer.getLine(finalPos.line).length;
      onSelectionChange({
        start: { line: finalPos.line, column: 0 },
        end: { line: finalPos.line, column: curLineLen },
        isBoxSelect: false,
      });
      updateCursorDetails({ line: finalPos.line, column: curLineLen });
      return;
    }

    // Ctrl + クリックで URL / メールアドレスを開く (サクラエディタ標準)
    if (e.ctrlKey) {
      const lineText = buffer.getLine(finalPos.line);
      const urlMatches = lineText.match(/(https?:\/\/[^\s"'<>\u3000\uff08\uff09()]+|mailto:[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g);
      if (urlMatches) {
        for (const u of urlMatches) {
          const uStart = lineText.indexOf(u);
          const uEnd = uStart + u.length;
          if (finalPos.column >= uStart && finalPos.column <= uEnd) {
            window.open(u, '_blank');
            return;
          }
        }
      }
    }

    // トリプルクリックで現在論理行全体を選択 (サクラエディタ標準)
    if (e.detail === 3) {
      const curLineLen = buffer.getLine(finalPos.line).length;
      isMouseDownRef.current = false;
      onSelectionChange({
        start: { line: finalPos.line, column: 0 },
        end: { line: finalPos.line, column: curLineLen },
        isBoxSelect: false,
      });
      updateCursorDetails({ line: finalPos.line, column: curLineLen });
      return;
    }

    const isAlt = e.altKey;
    if (!e.shiftKey) {
      isMouseDownRef.current = true;
      isGutterDragRef.current = false;
      dragStartLogicalRef.current = finalPos;
      dragStartVisualColRef.current = vCol;
      preferredVisualColRef.current = vCol;
      onSelectionChange(null);
      updateCursorDetails(finalPos);
    } else {
      const anchorPos = selection ? selection.start : cursor;
      const anchorVCol =
        selection?.isBoxSelect && selection.boxStartCol !== undefined
          ? selection.boxStartCol
          : lineMap.logicalToVisual(anchorPos).visualColumn;
      isMouseDownRef.current = true;
      isGutterDragRef.current = false;
      dragStartLogicalRef.current = anchorPos;
      dragStartVisualColRef.current = anchorVCol;
      preferredVisualColRef.current = vCol;
      onSelectionChange({
        start: anchorPos,
        end: finalPos,
        isBoxSelect: isAlt || !!selection?.isBoxSelect,
        boxStartCol: anchorVCol,
        boxEndCol: vCol,
      });
      updateCursorDetails(finalPos);
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isMouseDownRef.current || !rendererRef.current) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;

    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    const gutterW = rendererRef.current.getGutterWidth(settings.showLineNumbers, buffer.getLineCount(), metrics.charWidth);
    const rulerH = rendererRef.current.getRulerHeight(settings.showRuler);

    const vRow = Math.max(0, Math.floor((mouseY - rulerH + viewport.scrollTop) / effectiveLineHeight));
    const vCol = Math.max(0, Math.round((mouseX - gutterW + viewport.scrollLeft) / metrics.charWidth));
    const pos = lineMap.visualToLogical(vRow, vCol);
    const finalPos = freeCursor ? { line: pos.line, column: vCol } : pos;

    if (isGutterDragRef.current) {
      const sLine = Math.min(gutterStartLineRef.current, finalPos.line);
      const eLine = Math.max(gutterStartLineRef.current, finalPos.line);
      const endLineLen = buffer.getLine(eLine).length;
      onSelectionChange({
        start: { line: sLine, column: 0 },
        end: { line: eLine, column: endLineLen },
        isBoxSelect: false,
      });
      updateCursorDetails({ line: eLine, column: endLineLen });
      return;
    }

    // ドラッグ中の画面端オートスクロール
    const scrollStep = effectiveLineHeight;
    let autoScrollY = 0;
    let autoScrollX = 0;
    if (mouseY < rulerH + 15) {
      autoScrollY = -scrollStep;
    } else if (mouseY > rect.height - 15) {
      autoScrollY = scrollStep;
    }
    if (mouseX < gutterW + 15) {
      autoScrollX = -metrics.charWidth * 2;
    } else if (mouseX > rect.width - 15) {
      autoScrollX = metrics.charWidth * 2;
    }

    if (autoScrollY !== 0 || autoScrollX !== 0) {
      setViewport((prev) => ({
        ...prev,
        scrollTop: Math.max(0, Math.min(prev.scrollTop + autoScrollY, maxScrollY)),
        scrollLeft: Math.max(0, Math.min(prev.scrollLeft + autoScrollX, maxScrollX)),
      }));
    }

    const isAlt = e.altKey;
    onSelectionChange({
      start: dragStartLogicalRef.current,
      end: finalPos,
      isBoxSelect: isAlt,
      boxStartCol: dragStartVisualColRef.current,
      boxEndCol: vCol,
    });

    updateCursorDetails(finalPos);
  };

  const handleMouseUp = () => {
    isMouseDownRef.current = false;
    isGutterDragRef.current = false;
  };

  // ダブルクリック（単語選択）
  const handleDoubleClick = (e: React.MouseEvent) => {
    inputBridgeRef.current?.focus();
    if (!rendererRef.current) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;

    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    const gutterW = rendererRef.current.getGutterWidth(settings.showLineNumbers, buffer.getLineCount(), metrics.charWidth);
    const rulerH = rendererRef.current.getRulerHeight(settings.showRuler);

    if (mouseY < rulerH || mouseX < gutterW) return;

    const vRow = Math.max(0, Math.floor((mouseY - rulerH + viewport.scrollTop) / effectiveLineHeight));
    const vCol = Math.max(0, Math.round((mouseX - gutterW + viewport.scrollLeft) / metrics.charWidth));
    const pos = lineMap.visualToLogical(vRow, vCol);

    const lineText = buffer.getLine(pos.line);
    if (!lineText) return;

    const { start: startCol, end: endCol } = findSakuraWordBounds(lineText, pos.column);

    // URL またはメールアドレスをダブルクリックした場合はブラウザで開く (サクラエディタ標準)
    const urlMatches = lineText.match(/(https?:\/\/[^\s"'<>\u3000\uff08\uff09()]+|mailto:[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g);
    if (urlMatches) {
      for (const u of urlMatches) {
        const uStart = lineText.indexOf(u);
        const uEnd = uStart + u.length;
        if (pos.column >= uStart && pos.column <= uEnd) {
          window.open(u, '_blank');
          return;
        }
      }
    }

    if (startCol < endCol) {
      onSelectionChange({
        start: { line: pos.line, column: startCol },
        end: { line: pos.line, column: endCol },
        isBoxSelect: false,
      });
      updateCursorDetails({ line: pos.line, column: endCol });
    }

    if (onLineDoubleClick) {
      onLineDoubleClick(lineText, pos.line);
    }
  };

  // 右クリック コンテキストメニュー
  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    setContextMenu({
      isOpen: true,
      x: e.clientX,
      y: e.clientY,
    });
  };

  // スクロールバードラッグ処理
  useEffect(() => {
    const handleWindowMouseMove = (e: MouseEvent) => {
      if (isDraggingVThumb) {
        const delta = e.clientY - dragStartPosRef.current.mouse;
        const trackHeight = viewport.height - 32;
        const scrollDelta = (delta / trackHeight) * maxScrollY;
        setViewport((prev) => ({
          ...prev,
          scrollTop: Math.max(0, Math.min(maxScrollY, dragStartPosRef.current.scroll + scrollDelta)),
        }));
      } else if (isDraggingHThumb) {
        const delta = e.clientX - dragStartPosRef.current.mouse;
        const trackWidth = viewport.width - 32;
        const scrollDelta = (delta / trackWidth) * maxScrollX;
        setViewport((prev) => ({
          ...prev,
          scrollLeft: Math.max(0, Math.min(maxScrollX, dragStartPosRef.current.scroll + scrollDelta)),
        }));
      }
    };

    const handleWindowMouseUp = () => {
      setIsDraggingVThumb(false);
      setIsDraggingHThumb(false);
    };

    if (isDraggingVThumb || isDraggingHThumb) {
      window.addEventListener('mousemove', handleWindowMouseMove);
      window.addEventListener('mouseup', handleWindowMouseUp);
      return () => {
        window.removeEventListener('mousemove', handleWindowMouseMove);
        window.removeEventListener('mouseup', handleWindowMouseUp);
      };
    }
  }, [isDraggingVThumb, isDraggingHThumb, maxScrollY, maxScrollX, viewport.height, viewport.width]);

  // コンテキストメニュー項目定義 (readOnly 保護・未選択時行コピー/切り取り・文字種境界単語選択対応)
  const tabSizeForCtx = settings.wrapConfig?.tabSize || 4;
  const defaultContextMenuItems: ContextMenuItem[] = [
    { id: 'cm-undo', label: '元に戻す(U)', shortcut: 'Ctrl+Z', icon: <UndoIcon size={14} />, disabled: readOnly, action: () => { if (!readOnly) onUndo(); } },
    { id: 'cm-redo', label: 'やり直し(R)', shortcut: 'Ctrl+Y', icon: <RedoIcon size={14} />, disabled: readOnly, action: () => { if (!readOnly) onRedo(); } },
    { id: 'cm-sep1', label: '', separator: true },
    {
      id: 'cm-cut',
      label: '切り取り(T)',
      shortcut: 'F7',
      icon: <CutIcon size={14} />,
      disabled: readOnly,
      action: () => {
        if (readOnly) return;
        bridgeHandlersRef.current.onCut();
      },
    },
    {
      id: 'cm-copy',
      label: 'コピー(C)',
      shortcut: 'F8',
      icon: <CopyIcon size={14} />,
      action: () => {
        bridgeHandlersRef.current.onCopy();
      },
    },
    {
      id: 'cm-paste',
      label: '貼り付け(P)',
      shortcut: 'F9',
      icon: <PasteIcon size={14} />,
      disabled: readOnly,
      action: async () => {
        if (readOnly) return;
        try {
          const text = await navigator.clipboard.readText();
          if (text) {
            bridgeHandlersRef.current.onPaste(text);
          }
        } catch {}
      },
    },
    {
      id: 'cm-del',
      label: '削除(D)',
      shortcut: 'Del',
      icon: <DeleteIcon size={14} />,
      disabled: readOnly,
      action: () => {
        if (readOnly) return;
        if (selection) {
          bridgeHandlersRef.current.onDeleteSelection?.();
        } else {
          bridgeHandlersRef.current.onDeleteChar('delete');
        }
      },
    },
    {
      id: 'cm-sel-all',
      label: 'すべて選択(A)',
      shortcut: 'Ctrl+A',
      icon: <SelectAllIcon size={14} />,
      action: () => {
        const lastIdx = buffer.getLineCount() - 1;
        onSelectionChange({
          start: { line: 0, column: 0 },
          end: { line: lastIdx, column: buffer.getLine(lastIdx).length },
          isBoxSelect: false,
        });
      },
    },
    { id: 'cm-sep2', label: '', separator: true },
    {
      id: 'cm-sel-word',
      label: '単語選択(W)',
      action: () => {
        const lineText = buffer.getLine(cursor.line);
        const { start: s, end: e } = findSakuraWordBounds(lineText, cursor.column);
        if (s < e) {
          onSelectionChange({ start: { line: cursor.line, column: s }, end: { line: cursor.line, column: e }, isBoxSelect: false });
          updateCursorDetails({ line: cursor.line, column: e });
        }
      },
    },
    {
      id: 'cm-sel-line',
      label: '行選択(L)',
      action: () => {
        const len = buffer.getLine(cursor.line).length;
        onSelectionChange({ start: { line: cursor.line, column: 0 }, end: { line: cursor.line, column: len }, isBoxSelect: false });
        updateCursorDetails({ line: cursor.line, column: len });
      },
    },
    {
      id: 'cm-reconvert',
      label: '再変換(R)',
      icon: <ReconvertIcon size={14} />,
      disabled: readOnly || !selection,
      action: () => {
        if (readOnly || !selection) return;
        const text = buffer.getTextInRange(selection, tabSizeForCtx);
        let reconverted = text;
        if (/[a-z]/.test(text)) {
          reconverted = text.toUpperCase();
        } else if (/[A-Z]/.test(text)) {
          reconverted = text.toLowerCase();
        }
        onBeforeChange?.();
        const delRes = buffer.deleteRange(selection);
        const endPos = buffer.insert(delRes.newPos, reconverted);
        rebuildLayout();
        onSelectionChange({ start: delRes.newPos, end: endPos, isBoxSelect: false });
        updateCursorDetails(endPos);
        onContentChange();
      },
    },
    { id: 'cm-sep3', label: '', separator: true },
    {
      id: 'cm-word-complete',
      label: '単語補完(W)',
      shortcut: 'Ctrl+Space',
      icon: <WordCompleteIcon size={14} />,
      action: handleTriggerWordCompletion,
    },
    { id: 'cm-find', label: '検索(F)...', shortcut: 'Ctrl+F', icon: <FindIcon size={14} />, action: onOpenSearch },
    { id: 'cm-find-next', label: '次を検索(N)', shortcut: 'F3', icon: <FindNextIcon size={14} />, action: onFindNext },
    { id: 'cm-find-prev', label: '前を検索(P)', shortcut: 'Shift+F3', icon: <FindPrevIcon size={14} />, action: onFindPrev },
    { id: 'cm-replace', label: '置換(R)...', shortcut: 'Ctrl+R', icon: <ReplaceIcon size={14} />, action: onOpenReplace },
    { id: 'cm-sep4', label: '', separator: true },
    {
      id: 'cm-bm',
      label: 'ブックマーク設定・解除(M)',
      shortcut: 'Ctrl+F2',
      icon: <BookmarkIcon size={14} />,
      action: () => {
        bookmarkManager.toggle(cursor.line);
        onBookmarkChange?.();
        requestRender();
      },
    },
    { id: 'cm-sep5', label: '', separator: true },
    { id: 'cm-prop', label: 'プロパティ(P)...', shortcut: 'Alt+Enter', icon: <PropertyIcon size={14} />, action: onOpenProperty },
  ];

  // 共通設定のカスタムメニュー (右クリックメニュー) が指定されている場合はそれを反映
  const builtinContextMap: Record<string, ContextMenuItem | undefined> = {
    undo: defaultContextMenuItems.find((i) => i.id === 'cm-undo'),
    redo: defaultContextMenuItems.find((i) => i.id === 'cm-redo'),
    cut: defaultContextMenuItems.find((i) => i.id === 'cm-cut'),
    copy: defaultContextMenuItems.find((i) => i.id === 'cm-copy'),
    paste: defaultContextMenuItems.find((i) => i.id === 'cm-paste'),
    del: defaultContextMenuItems.find((i) => i.id === 'cm-del'),
    delete: defaultContextMenuItems.find((i) => i.id === 'cm-del'),
    'select-all': defaultContextMenuItems.find((i) => i.id === 'cm-sel-all'),
    'select-word': defaultContextMenuItems.find((i) => i.id === 'cm-sel-word'),
    'select-line': defaultContextMenuItems.find((i) => i.id === 'cm-sel-line'),
    reconvert: defaultContextMenuItems.find((i) => i.id === 'cm-reconvert'),
    'word-complete': defaultContextMenuItems.find((i) => i.id === 'cm-word-complete'),
    find: defaultContextMenuItems.find((i) => i.id === 'cm-find'),
    'find-next': defaultContextMenuItems.find((i) => i.id === 'cm-find-next'),
    'find-prev': defaultContextMenuItems.find((i) => i.id === 'cm-find-prev'),
    replace: defaultContextMenuItems.find((i) => i.id === 'cm-replace'),
    'bm-toggle': defaultContextMenuItems.find((i) => i.id === 'cm-bm'),
    prop: defaultContextMenuItems.find((i) => i.id === 'cm-prop'),
    property: defaultContextMenuItems.find((i) => i.id === 'cm-prop'),
  };

  const contextMenuItems: ContextMenuItem[] =
    customContextMenu && customContextMenu.length > 0
      ? customContextMenu.map((item, idx) => {
          if (item.isSeparator || item.id === '---' || item.name === '---' || item.id.startsWith('sep')) {
            return { id: `cm-cust-sep-${idx}`, label: '', separator: true };
          }
          const builtin = builtinContextMap[item.id];
          if (builtin) {
            return {
              ...builtin,
              id: `cm-cust-${idx}-${item.id}`,
              label: item.name || builtin.label,
            };
          }
          return {
            id: `cm-cust-${idx}-${item.id}`,
            label: item.name || item.id,
            action: () => onExecuteContextCommand?.(item.id),
          };
        })
      : defaultContextMenuItems;

  // スクロールバーの幾何計算
  const vTrackHeight = Math.max(20, viewport.height - 32);
  const vThumbHeight = maxScrollY > 0 ? Math.max(20, (viewport.height / (totalVisualLines * effectiveLineHeight + 100)) * vTrackHeight) : vTrackHeight;
  const vThumbTop = maxScrollY > 0 ? (viewport.scrollTop / maxScrollY) * (vTrackHeight - vThumbHeight) : 0;

  const hTrackWidth = Math.max(20, viewport.width - 32);
  const hThumbWidth = maxScrollX > 0 ? Math.max(20, (viewport.width / contentWidthPx) * hTrackWidth) : hTrackWidth;
  const hThumbLeft = maxScrollX > 0 ? (viewport.scrollLeft / maxScrollX) * (hTrackWidth - hThumbWidth) : 0;

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      style={{
        position: 'relative',
        flexGrow: 1,
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        cursor: 'text',
        backgroundColor: settings.colorSettings?.text?.bg || '#fffbf0',
        outline: 'none',
      }}
      onFocus={() => {
        isPaneFocusedRef.current = true;
        caretVisibleRef.current = true;
        inputBridgeRef.current?.focus();
        requestRenderRef.current();
      }}
      onBlur={(e) => {
        if (!containerRef.current?.contains(e.relatedTarget as Node | null)) {
          isPaneFocusedRef.current = false;
        }
      }}
      onClick={() => {
        isPaneFocusedRef.current = true;
        inputBridgeRef.current?.focus();
      }}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onDoubleClick={handleDoubleClick}
      onContextMenu={handleContextMenu}
    >
      {/* エディタ描画キャンバス */}
      <canvas
        ref={canvasRef}
        style={{
          width: `${viewport.width}px`,
          height: `${viewport.height}px`,
          display: 'block',
        }}
      />

      {/* 垂直スクロールバー (Win32クラシックスタイル) */}
      <div
        onMouseDown={(e) => e.stopPropagation()}
        style={{
          position: 'absolute',
          top: 0,
          right: 0,
          width: '16px',
          height: `${viewport.height}px`,
          backgroundColor: '#f0f0f0',
          borderLeft: '1px solid #d0d0d0',
          userSelect: 'none',
          display: 'flex',
          flexDirection: 'column',
          zIndex: 4,
        }}
      >
        {/* 上ボタン */}
        <button
          type="button"
          onClick={() => setViewport((prev) => ({ ...prev, scrollTop: Math.max(0, prev.scrollTop - effectiveLineHeight) }))}
          style={{
            width: '16px',
            height: '16px',
            backgroundColor: '#e1e1e1',
            border: '1px outset #ffffff',
            padding: 0,
            fontSize: '9px',
            cursor: 'default',
            lineHeight: '14px',
          }}
        >
          ▲
        </button>

        {/* トラック & つまみ */}
        <div
          style={{ position: 'relative', flexGrow: 1, backgroundColor: '#f0f0f0' }}
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const clickY = e.clientY - rect.top;
            if (clickY < vThumbTop) {
              setViewport((prev) => ({ ...prev, scrollTop: Math.max(0, prev.scrollTop - viewport.height) }));
            } else if (clickY > vThumbTop + vThumbHeight) {
              setViewport((prev) => ({ ...prev, scrollTop: Math.min(maxScrollY, prev.scrollTop + viewport.height) }));
            }
          }}
        >
          <div
            onMouseDown={(e) => {
              e.stopPropagation();
              setIsDraggingVThumb(true);
              dragStartPosRef.current = { mouse: e.clientY, scroll: viewport.scrollTop };
            }}
            style={{
              position: 'absolute',
              top: `${vThumbTop}px`,
              left: '1px',
              width: '13px',
              height: `${vThumbHeight}px`,
              backgroundColor: '#cdcdcd',
              border: '1px outset #ffffff',
              cursor: 'default',
            }}
          />
        </div>

        {/* 下ボタン */}
        <button
          type="button"
          onClick={() => setViewport((prev) => ({ ...prev, scrollTop: Math.min(maxScrollY, prev.scrollTop + effectiveLineHeight) }))}
          style={{
            width: '16px',
            height: '16px',
            backgroundColor: '#e1e1e1',
            border: '1px outset #ffffff',
            padding: 0,
            fontSize: '9px',
            cursor: 'default',
            lineHeight: '14px',
          }}
        >
          ▼
        </button>
      </div>

      {/* 水平スクロールバー (Win32クラシックスタイル) */}
      {showHScrollbar && (
        <div
          onMouseDown={(e) => e.stopPropagation()}
          style={{
            position: 'absolute',
            bottom: 0,
            left: 0,
            height: '16px',
            width: `${viewport.width}px`,
            backgroundColor: '#f0f0f0',
            borderTop: '1px solid #d0d0d0',
            userSelect: 'none',
            display: 'flex',
            zIndex: 4,
          }}
        >
          {/* 左ボタン */}
          <button
            type="button"
            onClick={() => setViewport((prev) => ({ ...prev, scrollLeft: Math.max(0, prev.scrollLeft - metrics.charWidth * 4) }))}
            style={{
              width: '16px',
              height: '16px',
              backgroundColor: '#e1e1e1',
              border: '1px outset #ffffff',
              padding: 0,
              fontSize: '9px',
              cursor: 'default',
              lineHeight: '14px',
            }}
          >
            ◀
          </button>

          {/* トラック & つまみ */}
          <div
            style={{ position: 'relative', flexGrow: 1, backgroundColor: '#f0f0f0' }}
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const clickX = e.clientX - rect.left;
              if (clickX < hThumbLeft) {
                setViewport((prev) => ({ ...prev, scrollLeft: Math.max(0, prev.scrollLeft - viewport.width) }));
              } else if (clickX > hThumbLeft + hThumbWidth) {
                setViewport((prev) => ({ ...prev, scrollLeft: Math.min(maxScrollX, prev.scrollLeft + viewport.width) }));
              }
            }}
          >
            <div
              onMouseDown={(e) => {
                e.stopPropagation();
                setIsDraggingHThumb(true);
                dragStartPosRef.current = { mouse: e.clientX, scroll: viewport.scrollLeft };
              }}
              style={{
                position: 'absolute',
                top: '1px',
                left: `${hThumbLeft}px`,
                width: `${hThumbWidth}px`,
                height: '13px',
                backgroundColor: '#cdcdcd',
                border: '1px outset #ffffff',
                cursor: 'default',
              }}
            />
          </div>

          {/* 右ボタン */}
          <button
            type="button"
            onClick={() => setViewport((prev) => ({ ...prev, scrollLeft: Math.min(maxScrollX, prev.scrollLeft + metrics.charWidth * 4) }))}
            style={{
              width: '16px',
              height: '16px',
              backgroundColor: '#e1e1e1',
              border: '1px outset #ffffff',
              padding: 0,
              fontSize: '9px',
              cursor: 'default',
              lineHeight: '14px',
            }}
          >
            ▶
          </button>
        </div>
      )}

      {/* 右下コーナー グリップボックス */}
      {showHScrollbar && (
        <div
          style={{
            position: 'absolute',
            bottom: 0,
            right: 0,
            width: '16px',
            height: '16px',
            backgroundColor: '#e8e8e8',
            borderLeft: '1px solid #d0d0d0',
            borderTop: '1px solid #d0d0d0',
            zIndex: 5,
          }}
        />
      )}

      {/* 右クリック コンテキストメニュー */}
      <ContextMenu
        isOpen={contextMenu.isOpen}
        x={contextMenu.x}
        y={contextMenu.y}
        items={contextMenuItems}
        onClose={() => setContextMenu((prev) => ({ ...prev, isOpen: false }))}
      />

      {/* 単語補完ポップアップ (Win32 リストボックス) */}
      <WordCompletionPopup
        isOpen={isCompletionOpen}
        onClose={() => setIsCompletionOpen(false)}
        onSelect={handleSelectCompletion}
        anchorPos={completionAnchor}
        prefix={completionPrefix}
        candidates={completionCandidates}
      />
    </div>
  );
};
