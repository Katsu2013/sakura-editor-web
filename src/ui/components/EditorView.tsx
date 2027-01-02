import React, { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import { TextBuffer } from '../../core/buffer/TextBuffer';
import { LayoutEngine } from '../../core/layout/LayoutEngine';
import { LineMap } from '../../core/layout/LineMap';
import { CanvasRenderer, type ViewportState } from '../../renderer/CanvasRenderer';
import { FontMetrics, type FontMetricsInfo } from '../../renderer/FontMetrics';
import { InputBridge, type InputBridgeHandlers } from '../../input/InputBridge';
import { lineEndingToString, type Position, type SelectionRange } from '../../core/buffer/types';
import { SyntaxHighlighter, type SyntaxRule, type DocumentSyntaxStateTracker } from '../../core/syntax/SyntaxHighlighter';
import type { TypeSettingItem } from '../../core/config/TypeSettingsModel';
import { BookmarkManager, BracketMatcher } from '../../core/navigation/BookmarkManager';
import { computeAutoScrollVelocity } from '../../core/buffer/EditCommands';
import { formatSakuraMacroString } from '../../core/macro/MacroRecorder';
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
import { WordCompletionPopup, type CompletionCandidate, type CompletionDecideKeys } from './WordCompletionPopup';

interface EditorViewProps {
  buffer: TextBuffer;
  settings: TypeSettingItem;
  cursor: Position;
  selection: SelectionRange | null;
  onCursorChange: (pos: Position, visualCol: number, charCode: string, visualLine?: number) => void;
  onSelectionChange: (sel: SelectionRange | null) => void;
  onContentChange: () => void;
  onUndo: () => void;
  onRedo: () => void;
  inputBridgeRef: React.MutableRefObject<InputBridge | null>;
  bookmarkManager: BookmarkManager;
  searchHighlight: { query: string; isRegex: boolean; matchCase: boolean; matchWholeWord?: boolean } | null;
  sharedSyntaxRule?: SyntaxRule;
  sharedSyntaxTracker?: DocumentSyntaxStateTracker;
  enableUnselectedLineCopy?: boolean;
  copyUnselectedVisualLine?: boolean;
  preservePastedLineEndings?: boolean;
  addCrlfOnWrapCopy?: boolean;
  unselectAfterCopy?: boolean;
  enableLineModePaste?: boolean;
  clickableUrl?: boolean;
  overWriteBoxDelete?: boolean;
  compDecideKeys?: CompletionDecideKeys;
  onBookmarksEdited?: (startLine: number, removedCount: number, insertedCount: number) => void;
  /** §5.1.2: アクティブペイン通知 */
  onPaneFocus?: () => void;
  /** §5.1.2: アクティブペインかどうか（マウント時の自動フォーカス制御用） */
  isActivePane?: boolean;
  /** §5.3: 共通設定の各種エディタ動作設定 */
  cursorShape?: 'windows' | 'msdos';
  rulerTextGap?: number;
  lineNumTextGap?: number;
  stopWordEnd?: boolean;
  noCursorMoveOnActivate?: boolean;
  stopParagraphEnd?: boolean;
  wordWrapByPunctuation?: boolean;
  enableBoxSelect?: boolean;
  enableDragAndDrop?: boolean;
  dropCopyWithoutCtrl?: boolean;
  useCompletion?: boolean;
  compFromCurrentDoc?: boolean;
  compFromKeyword?: boolean;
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
  /** 共通設定: 1コマンド複数キー割り当て (衝突時のグローバル委譲用) */
  customMultiKeyBindings?: Record<string, string[]>;
  /** 共通設定: 明示解除（0）キー一覧 (既定ショートカットの復活抑止用) */
  customUnboundKeys?: string[];
  /** マクロ用: アクティブペインのビューポート行数・列数・先頭表示行番号通知 */
  onViewMetricsChange?: (metrics: { viewLines: number; viewColumns: number; viewTop: number }) => void;
  /** マクロ用: スクロール要求（CurLineTop/Center/Bottom, SetViewTop, SetViewLeft, Wheel/WndScroll） */
  macroScrollRequest?: {
    seq: number;
    mode: 'top' | 'center' | 'bottom' | 'setTop' | 'setLeft' | 'delta';
    line?: number;
    col?: number;
    deltaLines?: number;
    deltaCols?: number;
  } | null;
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
function getSakuraWordCharClass(ch: string, wordWrapByPunctuation = false): string {
  if (!ch) return 'none';
  if (ch === ' ' || ch === '\t' || ch === '\u3000') return 'space';
  if (wordWrapByPunctuation && '、。，．！？'.includes(ch)) return 'punct';
  const code = ch.charCodeAt(0);
  if (
    (code >= 0x30 && code <= 0x39) ||
    (code >= 0x41 && code <= 0x5a) ||
    (code >= 0x61 && code <= 0x7a) ||
    code === 0x5f
  ) {
    return 'ascii';
  }
  if (
    (code >= 0xff10 && code <= 0xff19) ||
    (code >= 0xff21 && code <= 0xff3a) ||
    (code >= 0xff41 && code <= 0xff5a)
  ) {
    return 'fullAlnum';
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

export const EditorView: React.FC<EditorViewProps> = React.memo(({
  buffer,
  settings,
  cursor,
  selection,
  onCursorChange,
  onSelectionChange: onSelectionChangeProp,
  onContentChange,
  onUndo,
  onRedo,
  inputBridgeRef,
  bookmarkManager,
  searchHighlight,
  sharedSyntaxRule,
  sharedSyntaxTracker,
  enableUnselectedLineCopy = true,
  copyUnselectedVisualLine = true,
  preservePastedLineEndings = false,
  addCrlfOnWrapCopy = false,
  unselectAfterCopy = false,
  enableLineModePaste = true,
  clickableUrl = true,
  overWriteBoxDelete = false,
  compDecideKeys,
  onBookmarksEdited,
  onPaneFocus,
  isActivePane,
  cursorShape = 'windows',
  rulerTextGap = 0,
  lineNumTextGap = 0,
  stopWordEnd = false,
  noCursorMoveOnActivate = false,
  stopParagraphEnd = false,
  wordWrapByPunctuation = false,
  enableBoxSelect = true,
  enableDragAndDrop = false,
  dropCopyWithoutCtrl = false,
  onViewMetricsChange,
  macroScrollRequest,
  useCompletion = true,
  compFromCurrentDoc = true,
  compFromKeyword = true,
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
  customMultiKeyBindings,
  customUnboundKeys,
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

  // §5.4.3: useTypeFont === true 時はタイプ別フォント typeFontFaceName を優先
  const effectiveFontFamily =
    settings.useTypeFont && settings.typeFontFaceName?.trim()
      ? settings.typeFontFaceName.trim()
      : settings.fontFamily;
  const effectiveFontSize = Math.max(8, Math.round(settings.fontSize * (zoomPercent / 100)));

  const metrics: FontMetricsInfo = useMemo(
    () => FontMetrics.getMetrics(effectiveFontFamily, effectiveFontSize),
    [effectiveFontFamily, effectiveFontSize]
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
      enableKinsokuRet: Boolean(s.kinsokuRetFlag),
      enableKinsokuHide: Boolean(s.kinsokuHideFlag),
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
  const textDragRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    clickPos: Position;
    sourceSelection: SelectionRange;
    copyMode: boolean;
  } | null>(null);
  const [contextMenu, setContextMenu] = useState<{ isOpen: boolean; x: number; y: number }>({
    isOpen: false,
    x: 0,
    y: 0,
  });

  // スクロールバーのドラッグ状態
  const [isDraggingVThumb, setIsDraggingVThumb] = useState(false);
  const [isDraggingHThumb, setIsDraggingHThumb] = useState(false);
  const dragStartPosRef = useRef({ mouse: 0, scroll: 0 });

  // オートスクロール状態 (F_AUTOSCROLL: 中クリックまたはコマンド起点、タブ切替時は buffer 不一致で自動無効化)
  const [autoScrollState, setAutoScrollState] = useState<{
    active: boolean;
    anchorX: number;
    anchorY: number;
    buffer: TextBuffer | null;
  }>({ active: false, anchorX: 0, anchorY: 0, buffer: null });
  const autoScrollCursorRef = useRef({ x: 0, y: 0 });
  const maxScrollXRef = useRef(0);
  const maxScrollYRef = useRef(0);
  const isAutoScrolling = autoScrollState.active && autoScrollState.buffer === buffer;

  // キャレット点滅状態 (ref 管理 + フォーカス中ペインのみ直接 Canvas 再描画し、待機時の React 再レンダーを 0 に抑える)
  // C39副作用解消: 折り返し行末で End を押したときのみ、キャレットを前行末表示として扱う
  const caretAtWrapEndRef = useRef(false);
  const caretVisibleRef = useRef(true);
  const isPaneFocusedRef = useRef(isActivePane !== false);
  const isActivePaneRef = useRef(isActivePane);
  const requestRenderRef = useRef<() => void>(() => {});

  useEffect(() => {
    isActivePaneRef.current = isActivePane;
    if (isActivePane !== undefined) {
      isPaneFocusedRef.current = isActivePane;
    }
  }, [isActivePane]);

  // 対括弧探索キャッシュ (buffer / version / cursor が同一なら全行スキャンしない)
  const bracketCacheRef = useRef<{
    buffer: TextBuffer | null;
    version: number;
    line: number;
    column: number;
    result: Position | null;
  }>({ buffer: null, version: -1, line: -1, column: -1, result: null });

  // シンタックスルール（P19: 親から共有提供された場合は再構築・重複localStorage読込を回避）
  const localSyntaxRule = useMemo<SyntaxRule | undefined>(() => {
    if (sharedSyntaxRule !== undefined) return sharedSyntaxRule;
    return SyntaxHighlighter.buildRuleForType(settings, commonKeywordSets);
  }, [sharedSyntaxRule, settings, commonKeywordSets]);
  const syntaxRule = sharedSyntaxRule !== undefined ? sharedSyntaxRule : localSyntaxRule;

  // 再描画トリガー
  const requestRender = useCallback(() => {
    if (!rendererRef.current || !canvasRef.current) return;
    // bookmarkVersion を依存に含めることで外部ブックマーク操作でも確実に再描画
    void bookmarkVersion;
    const curBufVer = buffer.getVersion();
    let matchingBracket: Position | null;
    if (settings.colorSettings?.bracket?.show === false) {
      matchingBracket = null;
    } else {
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
        caretAtWrapEnd: caretAtWrapEndRef.current,
        cursorShape,
        rulerTextGap,
        lineNumTextGap,
        tabViewString: settings.tabViewString,
        charSpacing: settings.charSpacing,
      },
      diffMarks,
      settings.colorSettings,
      sharedSyntaxTracker
    );
  }, [buffer, lineMap, metrics, viewport, cursor, selection, settings, bookmarkManager, bookmarkVersion, rulerHeight, searchHighlight, diffMarks, showModifiedGutter, isOverstrike, syntaxRule, imeText, sharedSyntaxTracker, cursorShape, rulerTextGap, lineNumTextGap]);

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

  const effectiveCharWidth = metrics.charWidth + Math.max(0, settings.charSpacing || 0);
  const effectiveRulerTextGap = Math.max(0, Math.round(rulerTextGap || 0));

  // §5.5.5: ウィンドウ右端折り返し時に実際のガター幅（行番号非表示・多桁・任意区切り考慮）から桁数を計算
  const getWindowWrapColumns = useCallback(
    (charW: number) => {
      const effCharW = charW + Math.max(0, settings.charSpacing || 0);
      const gutterW = rendererRef.current
        ? rendererRef.current.getGutterWidth(
            settings.showLineNumbers,
            buffer.getLineCount(),
            charW,
            settings.lineNumWidth ?? 2,
            settings.lineTermType === 2,
            lineNumTextGap
          )
        : settings.showLineNumbers
        ? 48
        : 0;
      return Math.max(10, Math.floor((viewport.width - gutterW - 8) / Math.max(1, effCharW)));
    },
    [viewport.width, settings.showLineNumbers, settings.lineNumWidth, settings.lineTermType, settings.charSpacing, lineNumTextGap, buffer]
  );

  // 行マップの差分同期 (P01: 改行挿入・削除・他ペイン編集時も全行再構築せず差分更新)
  const lastBuiltVersionRef = useRef(-1);
  const rebuildLayout = useCallback(() => {
    lineMap.syncBufferVersion(getWindowWrapColumns(metrics.charWidth));
    lastBuiltVersionRef.current = buffer.getVersion();
  }, [lineMap, getWindowWrapColumns, metrics.charWidth, buffer]);

  // 設定・ビューポート幅・ズーム変更時のみテーマ・折り返し設定および行マップ再構築
  // (requestRender を依存に含めないことで、カーソル移動・スクロール時の毎フレーム全行再レイアウトを完全に根絶)
  useEffect(() => {
    if (rendererRef.current && settings.theme) {
      rendererRef.current.setTheme(settings.theme);
    }
    layoutEngine.setConfig(buildEffectiveWrapConfig(settings));
    lineMap.rebuildAll(getWindowWrapColumns(metrics.charWidth));
    lastBuiltVersionRef.current = buffer.getVersion();
  }, [settings, effectiveFontFamily, viewport.width, zoomPercent, metrics.charWidth, layoutEngine, lineMap, buffer, buildEffectiveWrapConfig, getWindowWrapColumns]);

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

  // S21: カーソル／選択の最新値を React コミット前でも同期参照できるよう即時保持 (連続 DOM イベントでの陳腐化防止)
  const cursorRef = useRef(cursor);
  const selectionRef = useRef(selection);
  const lastObservedCursorRef = useRef<Position>({ line: -1, column: -1 });
  const onSelectionChange = useCallback(
    (sel: SelectionRange | null) => {
      selectionRef.current = sel;
      onSelectionChangeProp(sel);
    },
    [onSelectionChangeProp]
  );

  // カーソル位置情報（ステータスバー用）の算出 & 自動スクロール & IME位置同期
  const updateCursorDetails = useCallback(
    (pos: Position, preferEndOfPrevLine?: boolean) => {
      caretAtWrapEndRef.current = Boolean(preferEndOfPrevLine);
      const vPos = lineMap.logicalToVisual(pos, caretAtWrapEndRef.current);
      const lineText = buffer.getLine(pos.line);
      // §5.5.4: サロゲートペア（絵文字等）を codePointAt で正しく U+1F338 のように表示
      const cp = pos.column < lineText.length ? lineText.codePointAt(pos.column) : undefined;
      const charDisplay = cp !== undefined ? String.fromCodePoint(cp) : '';
      const charCode =
        cp !== undefined
          ? `U+${cp.toString(16).toUpperCase().padStart(4, '0')} ('${charDisplay}')`
          : '';
      onCursorChange(pos, vPos.visualColumn, charCode, vPos.visualLine);
      cursorRef.current = pos;
      lastObservedCursorRef.current = { line: pos.line, column: pos.column };

      const curLineHeight = metrics.lineHeight + (settings.lineSpacing || 0);
      const gutterW = rendererRef.current
        ? rendererRef.current.getGutterWidth(
            settings.showLineNumbers,
            buffer.getLineCount(),
            metrics.charWidth,
            settings.lineNumWidth ?? 2,
            settings.lineTermType === 2,
            lineNumTextGap
          )
        : 32;
      const rulerH = rendererRef.current ? rendererRef.current.getRulerHeight(settings.showRuler) : 20;
      const effectiveTextTop = rulerH + effectiveRulerTextGap;

      // ビューポート外への移動時に自動スクロール
      setViewport((prev) => {
        const curX = gutterW + vPos.visualColumn * effectiveCharWidth;
        const curY = effectiveTextTop + vPos.visualLine * curLineHeight;

        let newScrollTop = prev.scrollTop;
        let newScrollLeft = prev.scrollLeft;

        if (curY < prev.scrollTop + effectiveTextTop) {
          newScrollTop = Math.max(0, curY - effectiveTextTop);
        } else if (curY + curLineHeight > prev.scrollTop + prev.height) {
          newScrollTop = curY + curLineHeight - prev.height;
        }

        if (curX < prev.scrollLeft + gutterW) {
          newScrollLeft = Math.max(0, curX - gutterW);
        } else if (curX + effectiveCharWidth > prev.scrollLeft + prev.width) {
          newScrollLeft = curX + effectiveCharWidth - prev.width;
        }

        if (newScrollTop !== prev.scrollTop || newScrollLeft !== prev.scrollLeft) {
          return { ...prev, scrollTop: newScrollTop, scrollLeft: newScrollLeft };
        }
        return prev;
      });

      // IME 入力位置の更新
      if (inputBridgeRef.current && rendererRef.current) {
        const x = gutterW + vPos.visualColumn * effectiveCharWidth - viewport.scrollLeft;
        const y = effectiveTextTop + vPos.visualLine * curLineHeight - viewport.scrollTop;
        inputBridgeRef.current.updateCursorPosition(x, y);
      }
    },
    [buffer, lineMap, metrics, effectiveCharWidth, effectiveRulerTextGap, lineNumTextGap, viewport.scrollLeft, viewport.scrollTop, onCursorChange, inputBridgeRef, settings]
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
  const contentWidthPx = Math.max(viewport.width, (maxDocumentVisualCols + 12) * effectiveCharWidth + 64);
  const maxScrollX = Math.max(0, contentWidthPx - viewport.width);

  useEffect(() => {
    maxScrollXRef.current = maxScrollX;
    maxScrollYRef.current = maxScrollY;
  }, [maxScrollX, maxScrollY]);

  const stopAutoScroll = useCallback(() => {
    setAutoScrollState((prev) =>
      prev.active ? { active: false, anchorX: 0, anchorY: 0, buffer: null } : prev
    );
  }, []);

  const startAutoScrollAt = useCallback(
    (clientX: number, clientY: number) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const anchorX = Math.max(12, Math.min(rect.width - 12, clientX - rect.left));
      const anchorY = Math.max(12, Math.min(rect.height - 12, clientY - rect.top));
      autoScrollCursorRef.current = { x: rect.left + anchorX, y: rect.top + anchorY };
      setAutoScrollState({ active: true, anchorX, anchorY, buffer });
    },
    [buffer]
  );

  useEffect(() => {
    if (!isAutoScrolling) return;
    const stop = () => {
      setAutoScrollState({ active: false, anchorX: 0, anchorY: 0, buffer: null });
    };
    const onMove = (ev: MouseEvent) => {
      autoScrollCursorRef.current = { x: ev.clientX, y: ev.clientY };
    };
    const onDown = () => {
      stop();
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopPropagation();
      }
      stop();
    };
    const onBlur = () => stop();

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('blur', onBlur);

    const timerId = window.setInterval(() => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) {
        stop();
        return;
      }
      const anchorScreenX = rect.left + autoScrollState.anchorX;
      const anchorScreenY = rect.top + autoScrollState.anchorY;
      const { vx, vy } = computeAutoScrollVelocity(
        anchorScreenX,
        anchorScreenY,
        autoScrollCursorRef.current.x,
        autoScrollCursorRef.current.y
      );
      if (vx === 0 && vy === 0) return;
      setViewport((prev) => {
        const nextTop = Math.max(0, Math.min(maxScrollYRef.current, prev.scrollTop + vy));
        const nextLeft = Math.max(0, Math.min(maxScrollXRef.current, prev.scrollLeft + vx));
        if (Math.abs(nextTop - prev.scrollTop) < 0.5 && Math.abs(nextLeft - prev.scrollLeft) < 0.5) {
          return prev;
        }
        return { ...prev, scrollTop: nextTop, scrollLeft: nextLeft };
      });
    }, 50);

    return () => {
      window.clearInterval(timerId);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('blur', onBlur);
    };
  }, [isAutoScrolling, autoScrollState.anchorX, autoScrollState.anchorY]);

  const toggleAutoScrollAtCenterRef = useRef<() => void>(() => {});
  useEffect(() => {
    toggleAutoScrollAtCenterRef.current = () => {
      if (isAutoScrolling) {
        stopAutoScroll();
        return;
      }
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;
      startAutoScrollAt(rect.left + rect.width / 2, rect.top + rect.height / 2);
    };
  }, [isAutoScrolling, startAutoScrollAt, stopAutoScroll]);

  useEffect(() => {
    const onGlobalAutoScroll = () => {
      if (isPaneFocusedRef.current) {
        toggleAutoScrollAtCenterRef.current();
      }
    };
    window.addEventListener('sakura-trigger-autoscroll', onGlobalAutoScroll);
    return () => window.removeEventListener('sakura-trigger-autoscroll', onGlobalAutoScroll);
  }, []);

  // 分割ペイン間のスクロール同期（ループ防止付き）
  const onScrollViewportRef = useRef(onScrollViewport);
  const lastEmittedScrollRef = useRef({ top: 0, left: 0 });
  useEffect(() => {
    onScrollViewportRef.current = onScrollViewport;
  }, [onScrollViewport]);

  const [prevSyncedScrollTop, setPrevSyncedScrollTop] = useState(syncedScrollTop);
  if (syncedScrollTop !== prevSyncedScrollTop) {
    setPrevSyncedScrollTop(syncedScrollTop);
    if (syncedScrollTop !== undefined) {
      const clamped = Math.max(0, Math.min(maxScrollY, syncedScrollTop));
      setViewport((prev) => (Math.abs(prev.scrollTop - clamped) < 0.5 ? prev : { ...prev, scrollTop: clamped }));
    }
  }

  const [prevSyncedScrollLeft, setPrevSyncedScrollLeft] = useState(syncedScrollLeft);
  if (syncedScrollLeft !== prevSyncedScrollLeft) {
    setPrevSyncedScrollLeft(syncedScrollLeft);
    if (syncedScrollLeft !== undefined) {
      const clamped = Math.max(0, Math.min(maxScrollX, syncedScrollLeft));
      setViewport((prev) => (Math.abs(prev.scrollLeft - clamped) < 0.5 ? prev : { ...prev, scrollLeft: clamped }));
    }
  }

  const lastSyncedScrollRef = useRef<{ top: number | undefined; left: number | undefined }>({
    top: syncedScrollTop,
    left: syncedScrollLeft,
  });
  useEffect(() => {
    if (syncedScrollTop !== undefined && syncedScrollTop !== lastSyncedScrollRef.current.top) {
      lastSyncedScrollRef.current.top = syncedScrollTop;
      lastEmittedScrollRef.current.top = Math.max(0, Math.min(maxScrollY, syncedScrollTop));
    }
    if (syncedScrollLeft !== undefined && syncedScrollLeft !== lastSyncedScrollRef.current.left) {
      lastSyncedScrollRef.current.left = syncedScrollLeft;
      lastEmittedScrollRef.current.left = Math.max(0, Math.min(maxScrollX, syncedScrollLeft));
    }
    const prev = lastEmittedScrollRef.current;
    if (Math.abs(prev.top - viewport.scrollTop) >= 0.5 || Math.abs(prev.left - viewport.scrollLeft) >= 0.5) {
      lastEmittedScrollRef.current = { top: viewport.scrollTop, left: viewport.scrollLeft };
      onScrollViewportRef.current?.(viewport.scrollTop, viewport.scrollLeft);
    }
  }, [syncedScrollTop, syncedScrollLeft, maxScrollY, maxScrollX, viewport.scrollTop, viewport.scrollLeft]);

  // マクロ用: アクティブペインのビューポート行数・列数・先頭表示行番号を通知
  useEffect(() => {
    if (!onViewMetricsChange || isActivePane === false) return;
    const viewLines = Math.max(1, Math.floor(viewport.height / Math.max(1, effectiveLineHeight)));
    const viewColumns = getWindowWrapColumns(metrics.charWidth);
    const viewTop = Math.max(1, Math.floor(viewport.scrollTop / Math.max(1, effectiveLineHeight)) + 1);
    onViewMetricsChange({ viewLines, viewColumns, viewTop });
  }, [
    onViewMetricsChange,
    isActivePane,
    getWindowWrapColumns,
    metrics.charWidth,
    effectiveLineHeight,
    viewport.height,
    viewport.scrollTop,
  ]);

  // マクロ用: CurLineTop / CurLineCenter / CurLineBottom（カーソル位置は変更せず表示領域のみスクロール）
  const [prevMacroScrollSeq, setPrevMacroScrollSeq] = useState<number>(0);
  if (
    macroScrollRequest &&
    isActivePane !== false &&
    macroScrollRequest.seq !== prevMacroScrollSeq
  ) {
    setPrevMacroScrollSeq(macroScrollRequest.seq);
    if (macroScrollRequest.mode === 'setTop') {
      const targetLine = Math.max(0, macroScrollRequest.line ?? 0);
      const clampedTop = Math.max(0, Math.min(maxScrollY, targetLine * effectiveLineHeight));
      setViewport((prev) => (Math.abs(prev.scrollTop - clampedTop) < 0.5 ? prev : { ...prev, scrollTop: clampedTop }));
    } else if (macroScrollRequest.mode === 'setLeft') {
      const targetCol = Math.max(0, macroScrollRequest.col ?? 0);
      const nextLeft = targetCol * metrics.charWidth;
      setViewport((prev) => (Math.abs(prev.scrollLeft - nextLeft) < 0.5 ? prev : { ...prev, scrollLeft: nextLeft }));
    } else if (macroScrollRequest.mode === 'delta') {
      const dy = (macroScrollRequest.deltaLines ?? 0) * effectiveLineHeight;
      const dx = (macroScrollRequest.deltaCols ?? 0) * metrics.charWidth;
      setViewport((prev) => ({
        ...prev,
        scrollTop: Math.max(0, Math.min(maxScrollY, prev.scrollTop + dy)),
        scrollLeft: Math.max(0, prev.scrollLeft + dx),
      }));
    } else {
      const vPos = lineMap.logicalToVisual(cursor);
      const targetY = vPos.visualLine * effectiveLineHeight;
      let nextTop = targetY;
      if (macroScrollRequest.mode === 'center') {
        nextTop = targetY - Math.max(0, viewport.height - effectiveLineHeight) / 2;
      } else if (macroScrollRequest.mode === 'bottom') {
        nextTop = targetY - Math.max(0, viewport.height - effectiveLineHeight);
      }
      const clampedTop = Math.max(0, Math.min(maxScrollY, nextTop));
      setViewport((prev) => (Math.abs(prev.scrollTop - clampedTop) < 0.5 ? prev : { ...prev, scrollTop: clampedTop }));
    }
  }

  // 単語補完用のバッファ単語キャッシュ（buffer.getVersion() が変わらない限り全文再走査しない）
  const wordCompletionCacheRef = useRef<{ buffer: TextBuffer | null; version: number; words: string[] }>({
    buffer: null,
    version: -1,
    words: [],
  });

  // 単語補完のトリガー (§5.3: helper.useCompletion / compFromCurrentDoc / compFromKeyword + 強調キーワードセット参照)
  const handleTriggerWordCompletion = useCallback(() => {
    if (!useCompletion) return;
    const lineText = buffer.getLine(cursor.line);
    let startCol = cursor.column;
    while (startCol > 0 && /[a-zA-Z0-9_]/.test(lineText[startCol - 1])) {
      startCol--;
    }
    const prefix = lineText.slice(startCol, cursor.column);

    const lowerPrefix = prefix.toLowerCase();
    const candList: CompletionCandidate[] = [];
    const seenWords = new Set<string>();
    const MAX_CANDIDATES = 80;

    // 強調キーワード（タイプ紐付けキーワードセット + フォールバック予約語）から先頭一致
    if (compFromKeyword) {
      const kwSources: string[][] = [];
      const linkedSetNames = [settings.keywordSet1, ...(settings.keywordSets2to10 || [])]
        .filter((n): n is string => Boolean(n && n.trim()))
        .map((n) => n.trim().toLowerCase());
      if (commonKeywordSets && commonKeywordSets.length > 0 && linkedSetNames.length > 0) {
        const activeSetNames = new Set(linkedSetNames);
        for (const ks of commonKeywordSets) {
          if (activeSetNames.has(ks.name.trim().toLowerCase())) {
            kwSources.push(ks.keywords);
          }
        }
      }
      if (kwSources.length === 0) {
        kwSources.push(SYNTAX_KEYWORDS[settings.syntaxName] || SYNTAX_KEYWORDS['JavaScript/TypeScript'] || []);
      }
      for (const kwList of kwSources) {
        for (const kw of kwList) {
          if (candList.length >= MAX_CANDIDATES) break;
          if ((!prefix || kw.toLowerCase().startsWith(lowerPrefix)) && !seenWords.has(kw)) {
            seenWords.add(kw);
            candList.push({ word: kw, isKeyword: true });
          }
        }
        if (candList.length >= MAX_CANDIDATES) break;
      }
    }

    // 本文単語から先頭一致 (版数キャッシュ利用・Set 重複判定＋上限80件で早期打ち切り)
    if (compFromCurrentDoc && candList.length < MAX_CANDIDATES) {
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
      for (const w of uniqueWords) {
        if (candList.length >= MAX_CANDIDATES) break;
        if ((!prefix || w.toLowerCase().startsWith(lowerPrefix)) && !seenWords.has(w)) {
          seenWords.add(w);
          candList.push({ word: w, isKeyword: false });
        }
      }
    }

    if (candList.length === 0) return;

    // キャレットの画面座標計算
    const vPos = lineMap.logicalToVisual(cursor);
    const gutterW = rendererRef.current
      ? rendererRef.current.getGutterWidth(
          settings.showLineNumbers,
          buffer.getLineCount(),
          metrics.charWidth,
          settings.lineNumWidth ?? 2,
          settings.lineTermType === 2,
          lineNumTextGap
        )
      : 56;
    const rulerH = rendererRef.current ? rendererRef.current.getRulerHeight(settings.showRuler) : 18;
    const effectiveTextTop = rulerH + effectiveRulerTextGap;
    const curX = gutterW + vPos.visualColumn * effectiveCharWidth - viewport.scrollLeft;
    const curY = effectiveTextTop + (vPos.visualLine + 1) * effectiveLineHeight - viewport.scrollTop;

    const rect = containerRef.current?.getBoundingClientRect();
    const screenX = (rect?.left || 0) + curX;
    const screenY = (rect?.top || 0) + curY;

    setCompletionPrefix(prefix);
    setCompletionCandidates(candList);
    setCompletionAnchor({ x: screenX, y: screenY });
    setIsCompletionOpen(true);
  }, [buffer, cursor, lineMap, useCompletion, compFromKeyword, compFromCurrentDoc, commonKeywordSets, settings.keywordSet1, settings.keywordSets2to10, settings.showLineNumbers, settings.showRuler, settings.syntaxName, settings.lineNumWidth, settings.lineTermType, metrics.charWidth, effectiveCharWidth, effectiveRulerTextGap, lineNumTextGap, effectiveLineHeight, viewport.scrollLeft, viewport.scrollTop]);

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

  // キーボード／マクロ（F_MENU_RBUTTON / RMenu）起点の右クリックメニュー表示
  const openContextMenuAtCaretRef = useRef<() => void>(() => {});
  useEffect(() => {
    openContextMenuAtCaretRef.current = () => {
      const vPos = lineMap.logicalToVisual(cursor);
      const gutterW = rendererRef.current
        ? rendererRef.current.getGutterWidth(
            settings.showLineNumbers,
            buffer.getLineCount(),
            metrics.charWidth,
            settings.lineNumWidth ?? 2,
            settings.lineTermType === 2,
            lineNumTextGap
          )
        : 56;
      const rulerH = rendererRef.current ? rendererRef.current.getRulerHeight(settings.showRuler) : 18;
      const effectiveTextTop = rulerH + effectiveRulerTextGap;
      const curX = gutterW + vPos.visualColumn * effectiveCharWidth - viewport.scrollLeft;
      const curY = effectiveTextTop + (vPos.visualLine + 1) * effectiveLineHeight - viewport.scrollTop;
      const rect = containerRef.current?.getBoundingClientRect();
      const rawX = rect ? rect.left + Math.max(8, Math.min(rect.width - 20, curX)) : Math.max(24, curX);
      const rawY = rect ? rect.top + Math.max(8, Math.min(rect.height - 20, curY)) : Math.max(40, curY);
      setContextMenu({ isOpen: true, x: Math.round(rawX), y: Math.round(rawY) });
    };
  }, [
    buffer,
    cursor,
    lineMap,
    settings.showLineNumbers,
    settings.showRuler,
    settings.lineNumWidth,
    settings.lineTermType,
    metrics.charWidth,
    effectiveCharWidth,
    effectiveRulerTextGap,
    lineNumTextGap,
    effectiveLineHeight,
    viewport.scrollLeft,
    viewport.scrollTop,
  ]);
  useEffect(() => {
    const onGlobalContextMenu = () => {
      if (isPaneFocusedRef.current) {
        openContextMenuAtCaretRef.current();
      }
    };
    window.addEventListener('sakura-trigger-context-menu', onGlobalContextMenu);
    return () => window.removeEventListener('sakura-trigger-context-menu', onGlobalContextMenu);
  }, []);

  const handleSelectCompletion = useCallback((chosenWord: string) => {
    setIsCompletionOpen(false);
    if (readOnly) return; // S18: ビューモード保護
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
    // P20: 単一行補完は対象行のみ部分レイアウト更新（全行 rebuildAll を回避）
    if (!chosenWord.includes('\n') && !chosenWord.includes('\r')) {
      lineMap.updateLogicalLine(cursor.line, getWindowWrapColumns(metrics.charWidth));
      lastBuiltVersionRef.current = buffer.getVersion();
    } else {
      rebuildLayout();
    }
    updateCursorDetails(newPos);
    onContentChange();
    inputBridgeRef.current?.focus();
  }, [buffer, cursor, lineMap, readOnly, getWindowWrapColumns, metrics.charWidth, rebuildLayout, updateCursorDetails, onContentChange, inputBridgeRef, onBeforeChange]);

  // Props の最新参照を保持して InputBridge の再生成・フォーカス喪失を完全に防止
  const bufferRef = useRef(buffer);
  const settingsRef = useRef(settings);
  const readOnlyRef = useRef(readOnly);
  const isOverstrikeRef = useRef(isOverstrike);
  const freeCursorRef = useRef(freeCursor);
  const preferredVisualColRef = useRef<number | null>(null);
  // 連続入力・連続削除を 1 回の Undo にまとめるための状態 (P30)
  const lastTypingRef = useRef<{ kind: 'typing' | 'backspace' | 'delete'; time: number; line: number; column: number } | null>(null);
  const beginEdit = (typing?: { line: number; column: number; kind?: 'typing' | 'backspace' | 'delete' }) => {
    const now = Date.now();
    const last = lastTypingRef.current;
    if (typing && last) {
      const kind = typing.kind ?? 'typing';
      const windowMs = kind === 'typing' ? 1000 : 500;
      if (last.kind === kind && now - last.time < windowMs && last.line === typing.line && last.column === typing.column) {
        lastTypingRef.current = { kind, time: now, line: typing.line, column: typing.column };
        return; // 直前の連続入力/連続削除と同一操作
      }
    }
    lastTypingRef.current = null;
    onBeforeChange?.();
  };

  // S23: フリーカーソル時は行末表示桁からの超過分だけ論理列を延長する
  const resolveFreeCursorPos = useCallback(
    (pos: Position, vCol: number): Position => {
      const lineText = bufferRef.current.getLine(pos.line);
      const lineEndVCol = lineMap.logicalToVisual({ line: pos.line, column: lineText.length }).visualColumn;
      if (vCol > lineEndVCol) {
        return { line: pos.line, column: lineText.length + (vCol - lineEndVCol) };
      }
      return pos;
    },
    [lineMap]
  );

  // props 最新参照 (イベント・ハンドラ内で stale 参照を防ぐ)
  const enableUnselectedLineCopyRef = useRef(enableUnselectedLineCopy);
  const copyUnselectedVisualLineRef = useRef(copyUnselectedVisualLine);
  const preservePastedLineEndingsRef = useRef(preservePastedLineEndings);
  const addCrlfOnWrapCopyRef = useRef(addCrlfOnWrapCopy);
  const unselectAfterCopyRef = useRef(unselectAfterCopy);
  const enableLineModePasteRef = useRef(enableLineModePaste);
  const clickableUrlRef = useRef(clickableUrl);
  const overWriteBoxDeleteRef = useRef(overWriteBoxDelete);
  const onBookmarksEditedRef = useRef(onBookmarksEdited);

  useEffect(() => {
    enableUnselectedLineCopyRef.current = enableUnselectedLineCopy;
    copyUnselectedVisualLineRef.current = copyUnselectedVisualLine;
    preservePastedLineEndingsRef.current = preservePastedLineEndings;
    addCrlfOnWrapCopyRef.current = addCrlfOnWrapCopy;
    unselectAfterCopyRef.current = unselectAfterCopy;
    enableLineModePasteRef.current = enableLineModePaste;
    clickableUrlRef.current = clickableUrl;
    overWriteBoxDeleteRef.current = overWriteBoxDelete;
    onBookmarksEditedRef.current = onBookmarksEdited;
  }, [
    enableUnselectedLineCopy,
    copyUnselectedVisualLine,
    preservePastedLineEndings,
    addCrlfOnWrapCopy,
    unselectAfterCopy,
    enableLineModePaste,
    clickableUrl,
    overWriteBoxDelete,
    onBookmarksEdited,
  ]);

  // C03: アクティブペインの LineMap を使った折り返し付きコピー / C05: アクティブペイン矩形貼り付け
  useEffect(() => {
    const onCopyWrapped = () => {
      if (!isPaneFocusedRef.current) return;
      const curBuffer = bufferRef.current;
      const curSel = selectionRef.current;
      const curPos = cursorRef.current;
      const eolType = curBuffer.getLineEnding(curPos.line);
      const defaultEol = lineEndingToString(eolType);
      const eolOfLine = (l: number) => {
        const t = curBuffer.getLineEnding(l);
        return lineEndingToString(t);
      };

      const totalV = lineMap.getVisualLineCount();
      if (!curSel) {
        const vPos = lineMap.logicalToVisual(curPos);
        const span = lineMap.getSpan(vPos.visualLine);
        if (!span) return;
        const lineText = curBuffer.getLine(span.logicalLine);
        const chunk = lineText.slice(span.startCharIndex, span.endCharIndex) + eolOfLine(span.logicalLine);
        navigator.clipboard.writeText(chunk).catch(() => {});
        return;
      }

      if (curSel.isBoxSelect) {
        const tabSize = settingsRef.current.wrapConfig?.tabSize || 4;
        navigator.clipboard.writeText(curBuffer.getTextInRange(curSel, tabSize)).catch(() => {});
        return;
      }

      const isRev =
        curSel.start.line > curSel.end.line ||
        (curSel.start.line === curSel.end.line && curSel.start.column > curSel.end.column);
      const normStart = isRev ? curSel.end : curSel.start;
      const normEnd = isRev ? curSel.start : curSel.end;
      const sVis = lineMap.logicalToVisual(normStart);
      const eVis = lineMap.logicalToVisual(normEnd);
      const parts: string[] = [];
      for (let r = Math.max(0, sVis.visualLine); r <= Math.min(totalV - 1, eVis.visualLine); r++) {
        const span = lineMap.getSpan(r);
        if (!span) continue;
        const lineText = curBuffer.getLine(span.logicalLine);
        const segStart = r === sVis.visualLine ? Math.max(span.startCharIndex, normStart.column) : span.startCharIndex;
        const segEnd = r === eVis.visualLine ? Math.min(span.endCharIndex, normEnd.column) : span.endCharIndex;
        parts.push(lineText.slice(segStart, segEnd));
        if (r < eVis.visualLine) {
          parts.push(span.endCharIndex < lineText.length ? defaultEol : eolOfLine(span.logicalLine));
        }
      }
      navigator.clipboard.writeText(parts.join('')).catch(() => {});
    };

    const onPasteBox = async () => {
      if (!isPaneFocusedRef.current || readOnlyRef.current) return;
      try {
        const clip = await navigator.clipboard.readText();
        if (!clip) return;
        const curBuffer = bufferRef.current;
        const curCursor = cursorRef.current;
        const tabSize = settingsRef.current.wrapConfig?.tabSize || 4;
        const pasteLines = clip.split(/\r\n|\r|\n/);
        const startVCol = lineMap.logicalToVisual(curCursor).visualColumn;
        onBeforeChange?.();
        for (let i = 0; i < pasteLines.length; i++) {
          const targetLine = curCursor.line + i;
          while (targetLine >= curBuffer.getLineCount()) {
            const lastIdx = curBuffer.getLineCount() - 1;
            curBuffer.insert({ line: lastIdx, column: curBuffer.getLine(lastIdx).length }, '\n');
          }
          const lineText = curBuffer.getLine(targetLine);
          const { index, padSpaces } = TextBuffer.visualColToInsertIndex(lineText, startVCol, tabSize);
          curBuffer.insert({ line: targetLine, column: index }, ' '.repeat(padSpaces) + pasteLines[i]);
        }
        onSelectionChange(null);
        rebuildLayout();
        updateCursorDetails({ line: curCursor.line, column: curCursor.column });
        onContentChange();
      } catch {
        // クリップボード読み取り不可時は無変更
      }
    };

    window.addEventListener('sakura-copy-wrapped', onCopyWrapped);
    window.addEventListener('sakura-paste-box', onPasteBox);
    return () => {
      window.removeEventListener('sakura-copy-wrapped', onCopyWrapped);
      window.removeEventListener('sakura-paste-box', onPasteBox);
    };
  }, [lineMap, onBeforeChange, onSelectionChange, rebuildLayout, updateCursorDetails, onContentChange]);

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
      const beforeLines = curBuffer.getLineCount();
      const deletedMultiLine = Boolean(curSelection && curSelection.start.line !== curSelection.end.line);
      const isPlainTyping = !curSelection && !text.includes('\n') && !text.includes('\r');
      beginEdit(isPlainTyping ? { line: curCursor.line, column: curCursor.column, kind: 'typing' } : undefined);
      let insertPos = curCursor;
      if (curSelection) {
        if (curSelection.isBoxSelect && curSelection.boxStartCol !== undefined && curSelection.boxEndCol !== undefined) {
          const tabSize = settingsRef.current.wrapConfig?.tabSize || 4;
          const sLine = Math.min(curSelection.start.line, curSelection.end.line);
          const sVCol = Math.min(curSelection.boxStartCol, curSelection.boxEndCol);
          if (!isOverstrikeRef.current || overWriteBoxDeleteRef.current) {
            curBuffer.deleteBox(curSelection.start.line, curSelection.end.line, curSelection.boxStartCol, curSelection.boxEndCol, tabSize);
          }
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
        // S14: 上書きモードはコードポイント単位かつサロゲートペア境界を保って上書き削除する
        const curLine = curBuffer.getLine(curCursor.line);
        let startCol = Math.max(0, Math.min(curLine.length, curCursor.column));
        if (
          startCol > 0 &&
          startCol < curLine.length &&
          curLine.charCodeAt(startCol - 1) >= 0xd800 &&
          curLine.charCodeAt(startCol - 1) <= 0xdbff &&
          curLine.charCodeAt(startCol) >= 0xdc00 &&
          curLine.charCodeAt(startCol) <= 0xdfff
        ) {
          startCol--;
        }
        const codePointsToOverwrite = Array.from(text).length;
        let delEnd = startCol;
        let consumed = 0;
        while (delEnd < curLine.length && consumed < codePointsToOverwrite) {
          const hi = curLine.charCodeAt(delEnd);
          const step =
            hi >= 0xd800 &&
            hi <= 0xdbff &&
            delEnd + 1 < curLine.length &&
            curLine.charCodeAt(delEnd + 1) >= 0xdc00 &&
            curLine.charCodeAt(delEnd + 1) <= 0xdfff
              ? 2
              : 1;
          delEnd += step;
          consumed++;
        }
        if (delEnd > startCol) {
          curBuffer.deleteRange({
            start: { line: curCursor.line, column: startCol },
            end: { line: curCursor.line, column: delEnd },
            isBoxSelect: false,
          });
          insertPos = { line: curCursor.line, column: startCol };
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

      // 自動インデント・改行時末尾空白削除・C/C++ スマートインデント処理 (C42)
      let textToInsert = text;
      const curSettings = settingsRef.current;
      if (text === '\n') {
        const curLineText = curBuffer.getLine(insertPos.line);
        const beforeBreakOrig = curLineText.slice(0, insertPos.column);
        // nextIndent は rtrimPrevLine より前にカーソル左側の文字列から抽出する
        let nextIndent = '';
        if (curSettings.autoIndent) {
          const indentRegex = curSettings.autoIndentZenSpace !== false ? /^([ \t\u3000]+)/ : /^([ \t]+)/;
          const indentMatch = beforeBreakOrig.match(indentRegex);
          nextIndent = indentMatch ? indentMatch[1] : '';
          // スマートインデント (C/C++: 行末が '{' なら1段字下げを追加)
          if (curSettings.smartIndent === 1) {
            const beforeCursorTrimmed = beforeBreakOrig.trimEnd();
            if (beforeCursorTrimmed.endsWith('{')) {
              const tabSize = curSettings.wrapConfig?.tabSize || 4;
              nextIndent += curSettings.insertSpacesForTab ? ' '.repeat(tabSize) : '\t';
            }
          }
        }
        // 改行時に前行の末尾空白を削除 (bRTrimPrevLine)
        if (curSettings.rtrimPrevLine) {
          const trimmedBefore = beforeBreakOrig.replace(/[ \t]+$/, '');
          const trimLen = beforeBreakOrig.length - trimmedBefore.length;
          if (trimLen > 0) {
            curBuffer.deleteRange({
              start: { line: insertPos.line, column: insertPos.column - trimLen },
              end: { line: insertPos.line, column: insertPos.column },
              isBoxSelect: false,
            });
            insertPos = { line: insertPos.line, column: insertPos.column - trimLen };
          }
        }
        if (nextIndent) {
          textToInsert = '\n' + nextIndent;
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
      const afterLines = curBuffer.getLineCount();
      if (afterLines !== beforeLines) {
        const removed = afterLines < beforeLines ? 1 + (beforeLines - afterLines) : 1;
        const inserted = afterLines > beforeLines ? 1 + (afterLines - beforeLines) : 1;
        bookmarkManager.adjustForLineEdit(insertPos.line, removed, inserted);
        onBookmarksEditedRef.current?.(insertPos.line, removed, inserted);
      }
      if (!deletedMultiLine && !textToInsert.includes('\n') && !textToInsert.includes('\r')) {
        lineMap.updateLogicalLine(insertPos.line, getWindowWrapColumns(metrics.charWidth));
        lastBuiltVersionRef.current = curBuffer.getVersion();
      } else {
        rebuildLayout();
      }
      if (isPlainTyping) lastTypingRef.current = { kind: 'typing', time: Date.now(), line: newPos.line, column: newPos.column };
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
      // S23: フリーカーソル時に行末より右側で Backspace した場合はバッファを変更せず左移動のみ
      if (!curSelection && direction === 'backspace' && freeCursorRef.current && curCursor.column > curBuffer.getLine(curCursor.line).length) {
        updateCursorDetails({ line: curCursor.line, column: curCursor.column - 1 });
        return;
      }
      const canDelete = curSelection
        ? true
        : direction === 'backspace'
          ? curCursor.column > 0 || curCursor.line > 0
          : curCursor.column < curBuffer.getLine(curCursor.line).length || curCursor.line < curBuffer.getLineCount() - 1;
      if (!canDelete) return;
      const beforeLines = curBuffer.getLineCount();
      const isSimpleDel = !curSelection;
      beginEdit(isSimpleDel ? { line: curCursor.line, column: curCursor.column, kind: direction } : undefined);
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
        const afterLines = curBuffer.getLineCount();
        if (afterLines !== beforeLines) {
          const sLine = Math.min(curSelection.start.line, curSelection.end.line);
          const removed = 1 + (beforeLines - afterLines);
          bookmarkManager.adjustForLineEdit(sLine, removed, 1);
          onBookmarksEditedRef.current?.(sLine, removed, 1);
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
          lastTypingRef.current = { kind: 'backspace', time: Date.now(), line: newPos.line, column: newPos.column };
          lineMap.updateLogicalLine(curCursor.line, getWindowWrapColumns(metrics.charWidth));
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
          const afterLines = curBuffer.getLineCount();
          if (afterLines !== beforeLines) {
            const removed = 1 + (beforeLines - afterLines);
            bookmarkManager.adjustForLineEdit(curCursor.line - 1, removed, 1);
            onBookmarksEditedRef.current?.(curCursor.line - 1, removed, 1);
          }
          lastTypingRef.current = { kind: 'backspace', time: Date.now(), line: newPos.line, column: newPos.column };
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
          lastTypingRef.current = { kind: 'delete', time: Date.now(), line: curCursor.line, column: curCursor.column };
          lineMap.updateLogicalLine(curCursor.line, getWindowWrapColumns(metrics.charWidth));
          lastBuiltVersionRef.current = curBuffer.getVersion();
          updateCursorDetails(curCursor);
          onContentChange();
        } else if (curCursor.line < curBuffer.getLineCount() - 1) {
          curBuffer.deleteRange({
            start: curCursor,
            end: { line: curCursor.line + 1, column: 0 },
            isBoxSelect: false,
          });
          const afterLines = curBuffer.getLineCount();
          if (afterLines !== beforeLines) {
            const removed = 1 + (beforeLines - afterLines);
            bookmarkManager.adjustForLineEdit(curCursor.line, removed, 1);
            onBookmarksEditedRef.current?.(curCursor.line, removed, 1);
          }
          lastTypingRef.current = { kind: 'delete', time: Date.now(), line: curCursor.line, column: curCursor.column };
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
          newPos = resolveFreeCursorPos(newPos, targetVCol);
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
        if (addCrlfOnWrapCopyRef.current && !curSelection.isBoxSelect && settingsRef.current.wrapConfig?.wrapMode === 'column' && settingsRef.current.wrapConfig.wrapColumn > 0) {
          const layoutEng = new LayoutEngine(settingsRef.current.wrapConfig);
          const startL = Math.min(curSelection.start.line, curSelection.end.line);
          const endL = Math.max(curSelection.start.line, curSelection.end.line);
          const normStart = curSelection.start.line < curSelection.end.line || (curSelection.start.line === curSelection.end.line && curSelection.start.column <= curSelection.end.column)
            ? curSelection.start
            : curSelection.end;
          const normEnd = normStart === curSelection.start ? curSelection.end : curSelection.start;
          const wrappedParts: string[] = [];
          for (let li = startL; li <= endL; li++) {
            const lineText = curBuffer.getLine(li);
            const eol = lineEndingToString(curBuffer.getLineEnding(li));
            const sCol = li === startL ? normStart.column : 0;
            const eCol = li === endL ? normEnd.column : lineText.length;
            const spans = layoutEng.layoutLogicalLine(li, lineText);
            if (spans.length <= 1) {
              wrappedParts.push(lineText.slice(sCol, eCol));
            } else {
              const subChunks: string[] = [];
              for (const sp of spans) {
                const cs = Math.max(sCol, sp.startCharIndex);
                const ce = Math.min(eCol, sp.endCharIndex);
                if (ce > cs) subChunks.push(lineText.slice(cs, ce));
              }
              wrappedParts.push(subChunks.join(eol));
            }
            if (li < endL) wrappedParts.push(eol);
          }
          textToCopy = wrappedParts.join('');
        } else {
          textToCopy = curBuffer.getTextInRange(curSelection, tabSize);
        }
      } else {
        // C04: 未選択時コピー（無効設定時はコピーしない。標準設定はカーソル位置の表示行／折り返しなし時は論理行）
        if (!enableUnselectedLineCopyRef.current) return;
        const curPos = cursorRef.current;
        const lineIdx = curPos.line;
        const eolType = curBuffer.getLineEnding(lineIdx);
        const eol = lineEndingToString(eolType);
        if (copyUnselectedVisualLineRef.current) {
          const vPos = lineMap.logicalToVisual(curPos);
          const span = lineMap.getSpan(vPos.visualLine);
          const fullLine = curBuffer.getLine(lineIdx);
          if (span && (span.startCharIndex > 0 || span.endCharIndex < fullLine.length)) {
            textToCopy = fullLine.slice(span.startCharIndex, span.endCharIndex) + eol;
          } else {
            textToCopy = fullLine + eol;
          }
        } else {
          textToCopy = curBuffer.getLine(lineIdx) + eol;
        }
      }
      navigator.clipboard.writeText(textToCopy).catch(() => {});
      if (curSelection && unselectAfterCopyRef.current) {
        onSelectionChange(null);
      }
      onRecordMacroCommandRef.current?.('S_Copy(0);');
    },
    onCut: () => {
      if (readOnlyRef.current) return;
      if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') return;
      const curSelection = selectionRef.current;
      const curBuffer = bufferRef.current;
      const expectedVersion = curBuffer.getVersion();
      const tabSize = settingsRef.current.wrapConfig?.tabSize || 4;
      const cutLineIdx = cursorRef.current.line;

      let textToCut: string;
      if (!curSelection) {
        const lineText = curBuffer.getLine(cutLineIdx);
        const eolType = curBuffer.getLineEnding(cutLineIdx);
        const eol = lineEndingToString(eolType);
        textToCut = lineText + eol;
      } else {
        textToCut = curBuffer.getTextInRange(curSelection, tabSize);
      }

      // S04: クリップボード書き込み成功を確認してから対象文書・版数一致時のみ削除する
      navigator.clipboard
        .writeText(textToCut)
        .then(() => {
          if (readOnlyRef.current) return;
          if (bufferRef.current !== curBuffer || curBuffer.getVersion() !== expectedVersion) return;

          if (!curSelection) {
            beginEdit();
            onRecordMacroCommandRef.current?.('S_Cut(0);');
            curBuffer.deleteLines([cutLineIdx]);
            const nextLine = Math.min(cutLineIdx, Math.max(0, curBuffer.getLineCount() - 1));
            rebuildLayout();
            updateCursorDetails({ line: nextLine, column: 0 });
            onContentChange();
            return;
          }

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
        })
        .catch(() => {
          // クリップボード書き込み失敗時は本文・選択・Undo を一切変更しない
        });
    },
    onPaste: (text) => {
      if (readOnlyRef.current) return;
      const curSelection = selectionRef.current;
      const curBuffer = bufferRef.current;
      const curCursor = cursorRef.current;
      const tabSize = settingsRef.current.wrapConfig?.tabSize || 4;
      const backupText = curSelection ? curBuffer.getText() : null;
      const beforeLines = curBuffer.getLineCount();
      let targetPos = curCursor;
      beginEdit();
      try {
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
        } else if (enableLineModePasteRef.current && /(?:\r\n|\n|\r)$/.test(text)) {
          targetPos = { line: curCursor.line, column: 0 };
        }
        const newPos = curBuffer.insert(targetPos, text, preservePastedLineEndingsRef.current);
        const afterLines = curBuffer.getLineCount();
        if (afterLines !== beforeLines) {
          const editStart = curSelection
            ? Math.min(curSelection.start.line, curSelection.end.line)
            : targetPos.line;
          const removed = afterLines < beforeLines ? 1 + (beforeLines - afterLines) : 1;
          const inserted = afterLines > beforeLines ? 1 + (afterLines - beforeLines) : 1;
          bookmarkManager.adjustForLineEdit(editStart, removed, inserted);
          onBookmarksEditedRef.current?.(editStart, removed, inserted);
        }
        if (curSelection) onSelectionChange(null);
        rebuildLayout();
        updateCursorDetails(newPos);
        onContentChange();
        onRecordMacroCommandRef.current?.('S_Paste(0);');
      } catch {
        // S06: 挿入失敗時は元の選択内容を復元してデータ欠損を防止
        if (backupText !== null) {
          curBuffer.setText(backupText);
          rebuildLayout();
        }
      }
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
    },
    onUndo: () => {
      onUndo?.();
    },
    onRedo: () => {
      onRedo?.();
    },
    onBookmarkToggle: () => {
      const curSel = selectionRef.current;
      if (curSel) {
        const sLine = Math.min(curSel.start.line, curSel.end.line);
        let eLine = Math.max(curSel.start.line, curSel.end.line);
        const endPos =
          curSel.start.line > curSel.end.line ||
          (curSel.start.line === curSel.end.line && curSel.start.column > curSel.end.column)
            ? curSel.start
            : curSel.end;
        if (!curSel.isBoxSelect && endPos.column === 0 && eLine > sLine) {
          eLine--;
        }
        for (let l = sLine; l <= eLine; l++) {
          bookmarkManager.toggle(l);
        }
      } else {
        bookmarkManager.toggle(cursorRef.current.line);
      }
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
        const curSelection = selectionRef.current;
        if (curSelection?.isBoxSelect) {
          const newVPos = lineMap.logicalToVisual(newPos);
          onSelectionChange({
            ...curSelection,
            end: newPos,
            isBoxSelect: true,
            boxStartCol: curSelection.boxStartCol ?? lineMap.logicalToVisual(curSelection.start).visualColumn,
            boxEndCol: newVPos.visualColumn,
          });
        } else {
          onSelectionChange({
            start: curSelection ? curSelection.start : curCursor,
            end: newPos,
            isBoxSelect: false,
          });
        }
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
        const vPos = lineMap.logicalToVisual(curCursor, caretAtWrapEndRef.current);
        const span = lineMap.getSpan(vPos.visualLine);
        if (span && span.endCharIndex < curLineLen && curCursor.column !== span.endCharIndex) {
          // 折り返し行では表示行末へ移動（C39副作用解消: 次回描画も現在表示行の末尾に表示）
          newPos = { line: curCursor.line, column: span.endCharIndex };
          caretAtWrapEndRef.current = true;
        } else {
          newPos = { line: curCursor.line, column: curLineLen };
          caretAtWrapEndRef.current = false;
        }
        onRecordMacroCommandRef.current?.(select ? 'S_GoLineEnd_Sel(0);' : 'S_GoLineEnd(0);');
      }
      if (select) {
        const curSelection = selectionRef.current;
        if (curSelection?.isBoxSelect) {
          const newVPos = lineMap.logicalToVisual(newPos, caretAtWrapEndRef.current);
          onSelectionChange({
            ...curSelection,
            end: newPos,
            isBoxSelect: true,
            boxStartCol: curSelection.boxStartCol ?? lineMap.logicalToVisual(curSelection.start).visualColumn,
            boxEndCol: newVPos.visualColumn,
          });
        } else {
          onSelectionChange({
            start: curSelection ? curSelection.start : curCursor,
            end: newPos,
            isBoxSelect: false,
          });
        }
      } else {
        onSelectionChange(null);
      }
      updateCursorDetails(newPos, caretAtWrapEndRef.current);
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
        const curSelection = selectionRef.current;
        if (curSelection?.isBoxSelect) {
          const newVPos = lineMap.logicalToVisual(newPos);
          onSelectionChange({
            ...curSelection,
            end: newPos,
            isBoxSelect: true,
            boxStartCol: curSelection.boxStartCol ?? lineMap.logicalToVisual(curSelection.start).visualColumn,
            boxEndCol: newVPos.visualColumn,
          });
        } else {
          onSelectionChange({
            start: curSelection ? curSelection.start : curCursor,
            end: newPos,
            isBoxSelect: false,
          });
        }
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
    onDeleteWord: (direction) => {
      // §5.5.6: Ctrl+Backspace (単語左端まで削除) / Ctrl+Delete (単語右端まで削除)
      if (readOnlyRef.current) return;
      preferredVisualColRef.current = null;
      const curCursor = cursorRef.current;
      const curBuffer = bufferRef.current;
      const curSelection = selectionRef.current;
      if (curSelection) {
        bridgeHandlersRef.current.onDeleteSelection?.();
        return;
      }
      const lineText = curBuffer.getLine(curCursor.line);
      if (direction === 'left') {
        let col = curCursor.column;
        if (col > 0) {
          col--;
          while (col > 0 && getSakuraWordCharClass(lineText[col]) === 'space') col--;
          const cls = getSakuraWordCharClass(lineText[col]);
          while (col > 0 && getSakuraWordCharClass(lineText[col - 1]) === cls) col--;
          beginEdit();
          curBuffer.deleteRange({
            start: { line: curCursor.line, column: col },
            end: curCursor,
            isBoxSelect: false,
          });
          lineMap.updateLogicalLine(curCursor.line, getWindowWrapColumns(metrics.charWidth));
          lastBuiltVersionRef.current = curBuffer.getVersion();
          updateCursorDetails({ line: curCursor.line, column: col });
          onContentChange();
          onRecordMacroCommandRef.current?.('S_WordDeleteToStart(0);');
        } else if (curCursor.line > 0) {
          bridgeHandlersRef.current.onDeleteChar('backspace');
        }
      } else {
        let col = curCursor.column;
        if (col < lineText.length) {
          const cls = getSakuraWordCharClass(lineText[col]);
          while (col < lineText.length && getSakuraWordCharClass(lineText[col]) === cls) col++;
          while (col < lineText.length && getSakuraWordCharClass(lineText[col]) === 'space') col++;
          beginEdit();
          curBuffer.deleteRange({
            start: curCursor,
            end: { line: curCursor.line, column: col },
            isBoxSelect: false,
          });
          lineMap.updateLogicalLine(curCursor.line, getWindowWrapColumns(metrics.charWidth));
          lastBuiltVersionRef.current = curBuffer.getVersion();
          updateCursorDetails(curCursor);
          onContentChange();
          onRecordMacroCommandRef.current?.('S_WordDeleteToEnd(0);');
        } else if (curCursor.line < curBuffer.getLineCount() - 1) {
          bridgeHandlersRef.current.onDeleteChar('delete');
        }
      }
    },
    onNavigateWord: (direction, select) => {
      preferredVisualColRef.current = null;
      const curCursor = cursorRef.current;
      const curBuffer = bufferRef.current;
      let line = curCursor.line;
      let col = curCursor.column;
      const lineText = curBuffer.getLine(line);
      const charClass = (ch: string) => getSakuraWordCharClass(ch, wordWrapByPunctuation);

      if (direction === 'left') {
        if (col > 0) {
          if (stopWordEnd) {
            // §5.3: 単語の末尾に止まる
            while (col > 0 && charClass(lineText[col - 1]) === 'space') col--;
            if (col > 0) {
              const cls = charClass(lineText[col - 1]);
              while (col > 0 && charClass(lineText[col - 1]) === cls) col--;
            }
            while (col > 0 && charClass(lineText[col - 1]) === 'space') col--;
          } else {
            col--;
            while (col > 0 && charClass(lineText[col]) === 'space') col--;
            const cls = charClass(lineText[col]);
            while (col > 0 && charClass(lineText[col - 1]) === cls) col--;
          }
        } else if (line > 0 && !(stopParagraphEnd && lineText.length > 0)) {
          line--;
          col = curBuffer.getLine(line).length;
        }
      } else {
        if (col < lineText.length) {
          if (stopWordEnd) {
            // §5.3: 単語の末尾に止まる
            while (col < lineText.length && charClass(lineText[col]) === 'space') col++;
            if (col < lineText.length) {
              const cls = charClass(lineText[col]);
              while (col < lineText.length && charClass(lineText[col]) === cls) col++;
            }
          } else {
            const cls = charClass(lineText[col]);
            while (col < lineText.length && charClass(lineText[col]) === cls) col++;
            while (col < lineText.length && charClass(lineText[col]) === 'space') col++;
          }
        } else if (line < curBuffer.getLineCount() - 1 && !(stopParagraphEnd && lineText.length > 0)) {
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
        updateCursorDetails(isReversed ? nextNormStart : nextNormEnd);
        onContentChange();
        onRecordMacroCommandRef.current?.('S_IndentTab(0);');
      } else {
        if (curSettings.insertSpacesForTab) {
          // ソフトタブ: 全角文字を考慮した表示桁 (visualColumn) 基準でタブストップへ揃える (C42)
          let refPos = cursorRef.current;
          if (curSelection) {
            const isRev =
              curSelection.start.line > curSelection.end.line ||
              (curSelection.start.line === curSelection.end.line && curSelection.start.column > curSelection.end.column);
            refPos = isRev ? curSelection.end : curSelection.start;
          }
          const curVCol = lineMap.logicalToVisual(refPos).visualColumn;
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
        updateCursorDetails(isReversed ? nextNormStart : nextNormEnd);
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
    getMultiKeyBindings: () => customMultiKeyBindings,
    getUnboundKeys: () => customUnboundKeys,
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
    bridge.setReadOnly(!!readOnlyRef.current);
    inputBridgeRef.current = bridge;

    // S25: アクティブペインのみマウント時に自動フォーカス
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (isActivePaneRef.current !== false) {
      bridge.focus();
      timer = setTimeout(() => {
        if (isActivePaneRef.current !== false) {
          bridge.focus();
        }
      }, 50);
    }

    return () => {
      if (timer !== undefined) clearTimeout(timer);
      bridge.destroy();
      inputBridgeRef.current = null;
    };
  }, [inputBridgeRef]);

  useEffect(() => {
    inputBridgeRef.current?.setReadOnly(!!readOnly);
  }, [readOnly, inputBridgeRef]);

  // マウスイベント (クリック & ドラッグによる選択 / Alt 矩形選択 / ガタークリック)
  const isMouseDownRef = useRef(false);
  const isGutterDragRef = useRef(false);
  const gutterStartLineRef = useRef<number>(0);
  const dragStartLogicalRef = useRef<Position>({ line: 0, column: 0 });
  const dragStartVisualColRef = useRef<number>(0);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button === 1) {
      e.preventDefault();
      e.stopPropagation();
      if (isAutoScrolling) {
        stopAutoScroll();
      } else {
        startAutoScrollAt(e.clientX, e.clientY);
      }
      return;
    }
    if (isAutoScrolling) {
      stopAutoScroll();
      return;
    }
    if (e.button === 2) return; // 右クリックはコンテキストメニューへ
    if (noCursorMoveOnActivate && !isPaneFocusedRef.current) {
      isPaneFocusedRef.current = true;
      caretVisibleRef.current = true;
      onPaneFocus?.();
      inputBridgeRef.current?.focus();
      requestRenderRef.current();
      return;
    }
    // クリック時に即座に不可視 textarea へフォーカス付与
    inputBridgeRef.current?.focus();
    lastTypingRef.current = null;

    if (!rendererRef.current) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;

    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    const gutterW = rendererRef.current.getGutterWidth(
      settings.showLineNumbers,
      buffer.getLineCount(),
      metrics.charWidth,
      settings.lineNumWidth ?? 2,
      settings.lineTermType === 2,
      lineNumTextGap
    );
    const rulerH = rendererRef.current.getRulerHeight(settings.showRuler);
    const effectiveTextTop = rulerH + effectiveRulerTextGap;

    if (mouseY < rulerH) return; // ルーラー領域

    const vRow = Math.max(0, Math.floor((mouseY - effectiveTextTop + viewport.scrollTop) / effectiveLineHeight));
    const vCol = Math.max(0, Math.round((mouseX - gutterW + viewport.scrollLeft) / effectiveCharWidth));
    const pos = lineMap.visualToLogical(vRow, vCol);
    const finalPos = freeCursor ? resolveFreeCursorPos(pos, vCol) : pos;

    // ガター（行番号・ブックマーク領域）クリック (C43: 次行頭まで選択)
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
      const endPos =
        finalPos.line < buffer.getLineCount() - 1
          ? { line: finalPos.line + 1, column: 0 }
          : { line: finalPos.line, column: buffer.getLine(finalPos.line).length };
      onSelectionChange({
        start: { line: finalPos.line, column: 0 },
        end: endPos,
        isBoxSelect: false,
      });
      updateCursorDetails(endPos);
      return;
    }

    // Ctrl + クリックで URL / メールアドレスを開く (C35: exec で同一行重複 URL の実インデックスを使用 + noopener)
    if (e.ctrlKey && clickableUrlRef.current) {
      const lineText = buffer.getLine(finalPos.line);
      const urlRegex = /(https?:\/\/[^\s"'<>\u3000\uff08\uff09()]+|mailto:[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g;
      let m: RegExpExecArray | null;
      while ((m = urlRegex.exec(lineText)) !== null) {
        const uStart = m.index;
        const uEnd = uStart + m[0].length;
        if (finalPos.column >= uStart && finalPos.column <= uEnd) {
          window.open(m[0], '_blank', 'noopener,noreferrer');
          return;
        }
      }
    }

    // トリプルクリックで現在論理行全体を選択 (C43: サクラエディタ標準・次行頭まで選択)
    if (e.detail === 3) {
      const endPos =
        finalPos.line < buffer.getLineCount() - 1
          ? { line: finalPos.line + 1, column: 0 }
          : { line: finalPos.line, column: buffer.getLine(finalPos.line).length };
      isMouseDownRef.current = false;
      onSelectionChange({
        start: { line: finalPos.line, column: 0 },
        end: endPos,
        isBoxSelect: false,
      });
      updateCursorDetails(endPos);
      return;
    }

    const isAlt = enableBoxSelect && e.altKey;

    // 選択範囲内ドラッグによるテキスト移動／コピー編集 (edit.enableDragAndDrop)
    if (enableDragAndDrop && !readOnly && !e.shiftKey && !e.altKey && selection) {
      let insideSelection = false;
      if (selection.isBoxSelect && selection.boxStartCol !== undefined && selection.boxEndCol !== undefined) {
        const sLine = Math.min(selection.start.line, selection.end.line);
        const eLine = Math.max(selection.start.line, selection.end.line);
        const sCol = Math.min(selection.boxStartCol, selection.boxEndCol);
        const eCol = Math.max(selection.boxStartCol, selection.boxEndCol);
        insideSelection = finalPos.line >= sLine && finalPos.line <= eLine && vCol >= sCol && vCol < eCol;
      } else {
        const isRev =
          selection.start.line > selection.end.line ||
          (selection.start.line === selection.end.line && selection.start.column > selection.end.column);
        const nStart = isRev ? selection.end : selection.start;
        const nEnd = isRev ? selection.start : selection.end;
        const afterStart =
          finalPos.line > nStart.line || (finalPos.line === nStart.line && finalPos.column >= nStart.column);
        const beforeEnd =
          finalPos.line < nEnd.line || (finalPos.line === nEnd.line && finalPos.column < nEnd.column);
        insideSelection = afterStart && beforeEnd;
      }
      if (insideSelection) {
        textDragRef.current = {
          active: true,
          moved: false,
          startX: e.clientX,
          startY: e.clientY,
          clickPos: finalPos,
          sourceSelection: selection,
          copyMode: dropCopyWithoutCtrl ? !e.ctrlKey : e.ctrlKey,
        };
        return;
      }
    }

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
    if (textDragRef.current?.active && rendererRef.current) {
      const drag = textDragRef.current;
      drag.copyMode = dropCopyWithoutCtrl ? !e.ctrlKey : e.ctrlKey;
      const dist = Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY);
      if (dist > 4) {
        drag.moved = true;
      }
      if (drag.moved) {
        const rect = canvasRef.current?.getBoundingClientRect();
        if (rect) {
          const mx = e.clientX - rect.left;
          const my = e.clientY - rect.top;
          const gw = rendererRef.current.getGutterWidth(
            settings.showLineNumbers,
            buffer.getLineCount(),
            metrics.charWidth,
            settings.lineNumWidth ?? 2,
            settings.lineTermType === 2,
            lineNumTextGap
          );
          const rh = rendererRef.current.getRulerHeight(settings.showRuler);
          const top = rh + effectiveRulerTextGap;
          const vr = Math.max(0, Math.floor((my - top + viewport.scrollTop) / effectiveLineHeight));
          const vc = Math.max(0, Math.round((mx - gw + viewport.scrollLeft) / effectiveCharWidth));
          const target = lineMap.visualToLogical(vr, vc);
          updateCursorDetails(target);
        }
      }
      return;
    }
    if (!isMouseDownRef.current || !rendererRef.current) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;

    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    const gutterW = rendererRef.current.getGutterWidth(
      settings.showLineNumbers,
      buffer.getLineCount(),
      metrics.charWidth,
      settings.lineNumWidth ?? 2,
      settings.lineTermType === 2,
      lineNumTextGap
    );
    const rulerH = rendererRef.current.getRulerHeight(settings.showRuler);
    const effectiveTextTop = rulerH + effectiveRulerTextGap;

    const vRow = Math.max(0, Math.floor((mouseY - effectiveTextTop + viewport.scrollTop) / effectiveLineHeight));
    const vCol = Math.max(0, Math.round((mouseX - gutterW + viewport.scrollLeft) / effectiveCharWidth));
    const pos = lineMap.visualToLogical(vRow, vCol);
    const finalPos = freeCursor ? resolveFreeCursorPos(pos, vCol) : pos;

    if (isGutterDragRef.current) {
      const sLine = Math.min(gutterStartLineRef.current, finalPos.line);
      const eLine = Math.max(gutterStartLineRef.current, finalPos.line);
      const endPos =
        eLine < buffer.getLineCount() - 1
          ? { line: eLine + 1, column: 0 }
          : { line: eLine, column: buffer.getLine(eLine).length };
      onSelectionChange({
        start: { line: sLine, column: 0 },
        end: endPos,
        isBoxSelect: false,
      });
      updateCursorDetails(endPos);
      return;
    }

    // ドラッグ中の画面端オートスクロール
    const scrollStep = effectiveLineHeight;
    let autoScrollY = 0;
    let autoScrollX = 0;
    if (mouseY < effectiveTextTop + 15) {
      autoScrollY = -scrollStep;
    } else if (mouseY > rect.height - 15) {
      autoScrollY = scrollStep;
    }
    if (mouseX < gutterW + 15) {
      autoScrollX = -effectiveCharWidth * 2;
    } else if (mouseX > rect.width - 15) {
      autoScrollX = effectiveCharWidth * 2;
    }

    if (autoScrollY !== 0 || autoScrollX !== 0) {
      setViewport((prev) => ({
        ...prev,
        scrollTop: Math.max(0, Math.min(prev.scrollTop + autoScrollY, maxScrollY)),
        scrollLeft: Math.max(0, Math.min(prev.scrollLeft + autoScrollX, maxScrollX)),
      }));
    }

    const isAlt = enableBoxSelect && e.altKey;
    onSelectionChange({
      start: dragStartLogicalRef.current,
      end: finalPos,
      isBoxSelect: isAlt,
      boxStartCol: dragStartVisualColRef.current,
      boxEndCol: vCol,
    });

    updateCursorDetails(finalPos);
  };

  const handleMouseUp = (e: React.MouseEvent) => {
    if (textDragRef.current?.active) {
      const drag = textDragRef.current;
      textDragRef.current = null;
      if (!drag.moved) {
        onSelectionChange(null);
        updateCursorDetails(drag.clickPos);
        return;
      }
      if (readOnly || !rendererRef.current) return;
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const gw = rendererRef.current.getGutterWidth(
        settings.showLineNumbers,
        buffer.getLineCount(),
        metrics.charWidth,
        settings.lineNumWidth ?? 2,
        settings.lineTermType === 2,
        lineNumTextGap
      );
      const rh = rendererRef.current.getRulerHeight(settings.showRuler);
      const top = rh + effectiveRulerTextGap;
      const vr = Math.max(0, Math.floor((my - top + viewport.scrollTop) / effectiveLineHeight));
      const vc = Math.max(0, Math.round((mx - gw + viewport.scrollLeft) / effectiveCharWidth));
      const dropPos = lineMap.visualToLogical(vr, vc);

      const sel = drag.sourceSelection;
      const isRev =
        sel.start.line > sel.end.line ||
        (sel.start.line === sel.end.line && sel.start.column > sel.end.column);
      const nStart = isRev ? sel.end : sel.start;
      const nEnd = isRev ? sel.start : sel.end;
      const cmp = (a: Position, b: Position) => (a.line !== b.line ? a.line - b.line : a.column - b.column);

      // 移動時に元選択範囲の内側へドロップした場合は何もしない
      if (!drag.copyMode && !sel.isBoxSelect && cmp(dropPos, nStart) >= 0 && cmp(dropPos, nEnd) <= 0) {
        return;
      }

      const tabSize = settings.wrapConfig?.tabSize || 4;
      const dragText = buffer.getTextInRange(sel, tabSize);
      if (!dragText) return;

      const beforeLines = buffer.getLineCount();
      onBeforeChange?.();

      let insertPos = dropPos;
      if (!drag.copyMode) {
        if (sel.isBoxSelect && sel.boxStartCol !== undefined && sel.boxEndCol !== undefined) {
          buffer.deleteBox(sel.start.line, sel.end.line, sel.boxStartCol, sel.boxEndCol, tabSize);
          const safeLine = Math.min(dropPos.line, Math.max(0, buffer.getLineCount() - 1));
          insertPos = { line: safeLine, column: Math.min(dropPos.column, buffer.getLine(safeLine).length) };
        } else if (cmp(dropPos, nEnd) >= 0) {
          const delRes = buffer.deleteRange(sel);
          if (dropPos.line > nEnd.line) {
            insertPos = { line: dropPos.line - (nEnd.line - nStart.line), column: dropPos.column };
          } else {
            insertPos = { line: delRes.newPos.line, column: delRes.newPos.column + (dropPos.column - nEnd.column) };
          }
        } else {
          buffer.deleteRange(sel);
        }
      }

      const endPos = buffer.insert(insertPos, dragText, preservePastedLineEndings);
      const afterLines = buffer.getLineCount();
      if (afterLines !== beforeLines) {
        const minLine = Math.min(nStart.line, insertPos.line);
        bookmarkManager.adjustForLineEdit(minLine, Math.max(1, beforeLines - minLine), Math.max(1, afterLines - minLine));
        onBookmarksEditedRef.current?.(minLine, Math.max(1, beforeLines - minLine), Math.max(1, afterLines - minLine));
      }
      onSelectionChange({ start: insertPos, end: endPos, isBoxSelect: false });
      rebuildLayout();
      updateCursorDetails(endPos);
      onContentChange();
      return;
    }
    isMouseDownRef.current = false;
    isGutterDragRef.current = false;
  };

  // C35: ペイン外でマウスボタンを離した・ウィンドウフォーカスを失った場合でもドラッグ選択を確実に解除
  useEffect(() => {
    const clearDrag = () => {
      isMouseDownRef.current = false;
      isGutterDragRef.current = false;
      textDragRef.current = null;
    };
    window.addEventListener('mouseup', clearDrag);
    window.addEventListener('blur', clearDrag);
    return () => {
      window.removeEventListener('mouseup', clearDrag);
      window.removeEventListener('blur', clearDrag);
    };
  }, []);

  // ダブルクリック（単語選択）
  const handleDoubleClick = (e: React.MouseEvent) => {
    inputBridgeRef.current?.focus();
    if (!rendererRef.current) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;

    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    const gutterW = rendererRef.current.getGutterWidth(
      settings.showLineNumbers,
      buffer.getLineCount(),
      metrics.charWidth,
      settings.lineNumWidth ?? 2,
      settings.lineTermType === 2,
      lineNumTextGap
    );
    const rulerH = rendererRef.current.getRulerHeight(settings.showRuler);
    const effectiveTextTop = rulerH + effectiveRulerTextGap;

    if (mouseY < effectiveTextTop || mouseX < gutterW) return;

    const vRow = Math.max(0, Math.floor((mouseY - effectiveTextTop + viewport.scrollTop) / effectiveLineHeight));
    const vCol = Math.max(0, Math.round((mouseX - gutterW + viewport.scrollLeft) / effectiveCharWidth));
    const pos = lineMap.visualToLogical(vRow, vCol);

    const lineText = buffer.getLine(pos.line);
    if (!lineText) return;

    const { start: startCol, end: endCol } = findSakuraWordBounds(lineText, pos.column);

    // URL またはメールアドレスをダブルクリックした場合はブラウザで開く (C35: exec で位置厳密判定 + noopener)
    const urlRegex = /(https?:\/\/[^\s"'<>\u3000\uff08\uff09()]+|mailto:[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g;
    let urlMatch: RegExpExecArray | null;
    while ((urlMatch = urlRegex.exec(lineText)) !== null) {
      const uStart = urlMatch.index;
      const uEnd = uStart + urlMatch[0].length;
      if (pos.column >= uStart && pos.column <= uEnd) {
        window.open(urlMatch[0], '_blank', 'noopener,noreferrer');
        return;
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

  // スクロールバーの幾何計算 (C35: 描画とドラッグで同一の (track - thumb) 可動域を使用)
  const vTrackHeight = Math.max(20, viewport.height - 32);
  const vThumbHeight = maxScrollY > 0 ? Math.max(20, (viewport.height / (totalVisualLines * effectiveLineHeight + 100)) * vTrackHeight) : vTrackHeight;
  const vMovableSpan = Math.max(1, vTrackHeight - vThumbHeight);
  const vThumbTop = maxScrollY > 0 ? (viewport.scrollTop / maxScrollY) * vMovableSpan : 0;

  const hTrackWidth = Math.max(20, viewport.width - 32);
  const hThumbWidth = maxScrollX > 0 ? Math.max(20, (viewport.width / contentWidthPx) * hTrackWidth) : hTrackWidth;
  const hMovableSpan = Math.max(1, hTrackWidth - hThumbWidth);
  const hThumbLeft = maxScrollX > 0 ? (viewport.scrollLeft / maxScrollX) * hMovableSpan : 0;

  // スクロールバードラッグ処理
  useEffect(() => {
    const handleWindowMouseMove = (e: MouseEvent) => {
      if (isDraggingVThumb) {
        const delta = e.clientY - dragStartPosRef.current.mouse;
        const scrollDelta = (delta / vMovableSpan) * maxScrollY;
        setViewport((prev) => ({
          ...prev,
          scrollTop: Math.max(0, Math.min(maxScrollY, dragStartPosRef.current.scroll + scrollDelta)),
        }));
      } else if (isDraggingHThumb) {
        const delta = e.clientX - dragStartPosRef.current.mouse;
        const scrollDelta = (delta / hMovableSpan) * maxScrollX;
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
  }, [isDraggingVThumb, isDraggingHThumb, maxScrollY, maxScrollX, vMovableSpan, hMovableSpan]);

  // コンテキストメニュー項目定義 (P21: 閉じている間は毎キー入力の JSX・クロージャ生成を完全回避)
  const tabSizeForCtx = settings.wrapConfig?.tabSize || 4;
  const ctxCut = useCallback(() => {
    if (readOnly) return;
    bridgeHandlersRef.current.onCut();
  }, [readOnly]);
  const ctxCopy = useCallback(() => {
    bridgeHandlersRef.current.onCopy();
  }, []);
  const ctxPaste = useCallback(async () => {
    if (readOnly) return;
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        bridgeHandlersRef.current.onPaste(text);
      }
    } catch {}
  }, [readOnly]);
  const ctxDelete = useCallback(() => {
    if (readOnly) return;
    if (selection) {
      bridgeHandlersRef.current.onDeleteSelection?.();
    } else {
      bridgeHandlersRef.current.onDeleteChar('delete');
    }
  }, [readOnly, selection]);
  const ctxBookmarkToggle = useCallback(() => {
    bridgeHandlersRef.current.onBookmarkToggle?.();
  }, []);
  const contextMenuItems: ContextMenuItem[] = useMemo(() => {
    if (!contextMenu.isOpen) return [];
    const cmUndo: ContextMenuItem = { id: 'cm-undo', label: '元に戻す(U)', shortcut: 'Ctrl+Z', icon: <UndoIcon size={14} />, disabled: readOnly, action: () => { if (!readOnly) onUndo(); } };
    const cmRedo: ContextMenuItem = { id: 'cm-redo', label: 'やり直し(R)', shortcut: 'Ctrl+Y', icon: <RedoIcon size={14} />, disabled: readOnly, action: () => { if (!readOnly) onRedo(); } };
    const cmCut: ContextMenuItem = {
      id: 'cm-cut',
      label: '切り取り(T)',
      shortcut: 'F7',
      icon: <CutIcon size={14} />,
      disabled: readOnly,
      action: ctxCut,
    };
    const cmCopy: ContextMenuItem = {
      id: 'cm-copy',
      label: 'コピー(C)',
      shortcut: 'F8',
      icon: <CopyIcon size={14} />,
      action: ctxCopy,
    };
    const cmPaste: ContextMenuItem = {
      id: 'cm-paste',
      label: '貼り付け(P)',
      shortcut: 'F9',
      icon: <PasteIcon size={14} />,
      disabled: readOnly,
      action: ctxPaste,
    };
    const cmDel: ContextMenuItem = {
      id: 'cm-del',
      label: '削除(D)',
      shortcut: 'Del',
      icon: <DeleteIcon size={14} />,
      disabled: readOnly,
      action: ctxDelete,
    };
    const cmSelAll: ContextMenuItem = {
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
    };
    const cmSelWord: ContextMenuItem = {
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
    };
    const cmSelLine: ContextMenuItem = {
      id: 'cm-sel-line',
      label: '行選択(L)',
      action: () => {
        const l = cursor.line;
        if (l < buffer.getLineCount() - 1) {
          onSelectionChange({ start: { line: l, column: 0 }, end: { line: l + 1, column: 0 }, isBoxSelect: false });
          updateCursorDetails({ line: l + 1, column: 0 });
        } else {
          const len = buffer.getLine(l).length;
          onSelectionChange({ start: { line: l, column: 0 }, end: { line: l, column: len }, isBoxSelect: false });
          updateCursorDetails({ line: l, column: len });
        }
      },
    };
    const cmReconvert: ContextMenuItem = {
      id: 'cm-reconvert',
      label: '再変換(R)',
      icon: <ReconvertIcon size={14} />,
      disabled: readOnly || !selection,
      action: () => {
        if (readOnly || !selection) return;
        const convertCase = (t: string) =>
          /[a-z]/.test(t) ? t.toUpperCase() : /[A-Z]/.test(t) ? t.toLowerCase() : t;
        // S18: 矩形選択時は矩形外文字と改行を破壊せず行ごとに対象列のみ変換
        if (selection.isBoxSelect && selection.boxStartCol !== undefined && selection.boxEndCol !== undefined) {
          const sLine = Math.max(0, Math.min(selection.start.line, selection.end.line));
          const eLine = Math.min(buffer.getLineCount() - 1, Math.max(selection.start.line, selection.end.line));
          const sCol = Math.min(selection.boxStartCol, selection.boxEndCol);
          const eCol = Math.max(selection.boxStartCol, selection.boxEndCol);
          onBeforeChange?.();
          let changed = false;
          for (let l = sLine; l <= eLine; l++) {
            const lineText = buffer.getLine(l);
            const { startIdx, endIdx } = TextBuffer.visualColsToCharRange(lineText, sCol, eCol, tabSizeForCtx);
            if (startIdx < endIdx) {
              const next = lineText.slice(0, startIdx) + convertCase(lineText.slice(startIdx, endIdx)) + lineText.slice(endIdx);
              if (next !== lineText) {
                buffer.replaceLine(l, next);
                changed = true;
              }
            }
          }
          if (changed) {
            rebuildLayout();
            onContentChange();
          }
          return;
        }
        const text = buffer.getTextInRange(selection, tabSizeForCtx);
        const reconverted = convertCase(text);
        onBeforeChange?.();
        const delRes = buffer.deleteRange(selection);
        const endPos = buffer.insert(delRes.newPos, reconverted);
        rebuildLayout();
        onSelectionChange({ start: delRes.newPos, end: endPos, isBoxSelect: false });
        updateCursorDetails(endPos);
        onContentChange();
      },
    };
    const cmWordComplete: ContextMenuItem = {
      id: 'cm-word-complete',
      label: '単語補完(W)',
      shortcut: 'Ctrl+Space',
      icon: <WordCompleteIcon size={14} />,
      action: handleTriggerWordCompletion,
    };
    const cmFind: ContextMenuItem = { id: 'cm-find', label: '検索(F)...', shortcut: 'Ctrl+F', icon: <FindIcon size={14} />, action: onOpenSearch };
    const cmFindNext: ContextMenuItem = { id: 'cm-find-next', label: '次を検索(N)', shortcut: 'F3', icon: <FindNextIcon size={14} />, action: onFindNext };
    const cmFindPrev: ContextMenuItem = { id: 'cm-find-prev', label: '前を検索(P)', shortcut: 'Shift+F3', icon: <FindPrevIcon size={14} />, action: onFindPrev };
    const cmReplace: ContextMenuItem = { id: 'cm-replace', label: '置換(R)...', shortcut: 'Ctrl+R', icon: <ReplaceIcon size={14} />, action: onOpenReplace };
    const cmBm: ContextMenuItem = {
      id: 'cm-bm',
      label: 'ブックマーク設定・解除(M)',
      shortcut: 'Ctrl+F2',
      icon: <BookmarkIcon size={14} />,
      action: ctxBookmarkToggle,
    };
    const cmProp: ContextMenuItem = { id: 'cm-prop', label: 'プロパティ(P)...', shortcut: 'Alt+Enter', icon: <PropertyIcon size={14} />, action: onOpenProperty };

    if (!customContextMenu || customContextMenu.length === 0) {
      return [
        cmUndo,
        cmRedo,
        { id: 'cm-sep1', label: '', separator: true },
        cmCut,
        cmCopy,
        cmPaste,
        cmDel,
        cmSelAll,
        { id: 'cm-sep2', label: '', separator: true },
        cmSelWord,
        cmSelLine,
        cmReconvert,
        { id: 'cm-sep3', label: '', separator: true },
        cmWordComplete,
        cmFind,
        cmFindNext,
        cmFindPrev,
        cmReplace,
        { id: 'cm-sep4', label: '', separator: true },
        cmBm,
        { id: 'cm-sep5', label: '', separator: true },
        cmProp,
      ];
    }

    const resolveBuiltinItem = (cmdId: string): ContextMenuItem | undefined => {
      switch (cmdId) {
        case 'undo': return cmUndo;
        case 'redo': return cmRedo;
        case 'cut': return cmCut;
        case 'copy': return cmCopy;
        case 'paste': return cmPaste;
        case 'del':
        case 'delete': return cmDel;
        case 'select-all': return cmSelAll;
        case 'select-word': return cmSelWord;
        case 'select-line': return cmSelLine;
        case 'reconvert': return cmReconvert;
        case 'word-complete': return cmWordComplete;
        case 'find': return cmFind;
        case 'find-next': return cmFindNext;
        case 'find-prev': return cmFindPrev;
        case 'replace': return cmReplace;
        case 'bm-toggle': return cmBm;
        case 'prop':
        case 'property': return cmProp;
        default: return undefined;
      }
    };

    // oxlint-disable-next-line react/refs -- bridgeHandlersRef.current はクリック時の action コールバック内でのみ参照される（レンダー中は未参照）
    return customContextMenu.map((item, idx) => {
      if (item.isSeparator || item.id === '---' || item.name === '---' || item.id.startsWith('sep')) {
        return { id: `cm-cust-sep-${idx}`, label: '', separator: true };
      }
      const builtin = resolveBuiltinItem(item.id);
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
    });
  }, [
    contextMenu.isOpen,
    readOnly,
    onUndo,
    onRedo,
    ctxCut,
    ctxCopy,
    ctxPaste,
    ctxDelete,
    ctxBookmarkToggle,
    selection,
    buffer,
    cursor.line,
    cursor.column,
    tabSizeForCtx,
    onBeforeChange,
    rebuildLayout,
    onSelectionChange,
    updateCursorDetails,
    onContentChange,
    handleTriggerWordCompletion,
    onOpenSearch,
    onFindNext,
    onFindPrev,
    onOpenReplace,
    onOpenProperty,
    customContextMenu,
    onExecuteContextCommand,
  ]);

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
        onPaneFocus?.();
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
        onPaneFocus?.();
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

      {/* オートスクロール基準点インジケーター (F_AUTOSCROLL) */}
      {isAutoScrolling && (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            left: `${autoScrollState.anchorX - 11}px`,
            top: `${autoScrollState.anchorY - 11}px`,
            width: '22px',
            height: '22px',
            borderRadius: '50%',
            backgroundColor: 'rgba(255, 255, 255, 0.9)',
            border: '1px solid #444444',
            boxShadow: '0 1px 3px rgba(0, 0, 0, 0.3)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '12px',
            lineHeight: 1,
            color: '#222222',
            pointerEvents: 'none',
            zIndex: 20,
          }}
        >
          ⇅
        </div>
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
        decideKeys={compDecideKeys}
      />
    </div>
  );
});
EditorView.displayName = 'EditorView';
