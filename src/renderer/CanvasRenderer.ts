import type { TextBuffer } from '../core/buffer/TextBuffer';
import type { LineMap } from '../core/layout/LineMap';
import type { Position, SelectionRange } from '../core/buffer/types';
import type { FontMetricsInfo } from './FontMetrics';
import type { BookmarkManager } from '../core/navigation/BookmarkManager';
import { SymbolRenderer } from './symbols';
import { SyntaxHighlighter, type SyntaxRule, type Token, DocumentSyntaxStateTracker } from '../core/syntax/SyntaxHighlighter';
import { SearchEngine, type SearchOptions } from '../core/search/SearchEngine';
import type { ColorItemSetting } from '../core/config/TypeSettingsModel';

export interface ViewportState {
  scrollTop: number;
  scrollLeft: number;
  width: number;
  height: number;
}

export interface EditorTheme {
  background: string;
  textColor: string;
  gutterBackground: string;
  gutterTextColor: string;
  gutterModifiedColor: string;
  selectionColor: string;
  cursorColor: string;
  currentLineColor: string;
  rulerBackground: string;
  rulerTextColor: string;
  rulerMarkerColor: string;
  keywordColor: string;
  commentColor: string;
  stringColor: string;
  numberColor: string;
  urlColor: string;
}

export const classicSakuraTheme: EditorTheme = {
  background: '#fffbf0',        // 本家サクラエディタ Ver. 2.4.3.7173 標準背景色 (f0fbff)
  textColor: '#000000',
  gutterBackground: '#efefef',  // 本家標準: 行番号背景色 (efefef)
  gutterTextColor: '#0000ff',   // 本家標準: 行番号文字色 (ff0000 -> #0000ff)
  gutterModifiedColor: '#0000ff', // 本家標準: 変更行番号 (ff0000 + bold)
  selectionColor: '#316ac5',    // 本家標準: 選択範囲 (c56a31 -> #316ac5)
  cursorColor: '#000000',
  currentLineColor: '#ffff80',  // 本家標準: カーソル行背景 (80ffff -> #ffff80)
  rulerBackground: '#efefef',   // 本家標準: ルーラー背景 (efefef)
  rulerTextColor: '#000000',
  rulerMarkerColor: '#ff00ff',  // 本家標準: 折り返し記号 (ff00ff)
  keywordColor: '#0000ff',      // 青
  commentColor: '#008000',      // 緑
  stringColor: '#408080',       // 本家標準: シングルクォート文字列 (808040 -> #408080)
  numberColor: '#eb0000',       // 本家標準: 半角数値 (0000eb -> #eb0000)
  urlColor: '#0000ff',          // 本家標準: URL (ff0000 -> #0000ff)
};

export class CanvasRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private theme: EditorTheme = classicSakuraTheme;
  private gutterWidth: number = 32; // 行番号エリアの幅 (サクラエディタ準拠)
  private lastMinDigits: number = 2;
  private lastExtraSeparator: boolean = false;
  private lastLineNumTextGap: number = 0;
  private rulerHeight: number = 20; // 桁ルーラーの高さ
  private syntaxTracker: DocumentSyntaxStateTracker = new DocumentSyntaxStateTracker();
  private lastBuffer: TextBuffer | null = null;
  private lastBufferVersion: number = -1;
  private lastSyntaxRule: SyntaxRule | undefined = undefined;
  private lineTokenCache: Map<number, Token[]> = new Map();
  private cachedSearchKey: string = '';
  private cachedSearchRegex: RegExp | null = null;
  private logicalMatchCache: Map<number, Array<{ startCol: number; endCol: number }>> = new Map();
  private logicalMatchCacheBuffer: TextBuffer | null = null;
  private logicalMatchCacheVersion: number = -1;
  private logicalMatchCacheSearchKey: string = '';

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('Cannot get canvas 2d context');
    this.ctx = context;
  }

  public setTheme(theme: Partial<EditorTheme>): void {
    this.theme = { ...this.theme, ...theme };
  }

  public calculateGutterWidth(
    lineCount: number,
    charWidth: number,
    minDigits: number = 2,
    extraSeparator: boolean = false,
    lineNumTextGap: number = 0
  ): number {
    const digits = Math.max(Math.max(2, minDigits), String(Math.max(1, lineCount)).length);
    const gap = Math.max(0, Math.round(lineNumTextGap || 0));
    return Math.max(32, Math.round((digits + (extraSeparator ? 2.2 : 1.5)) * charWidth + 14)) + gap;
  }

  public getGutterWidth(
    showLineNumbers: boolean = true,
    lineCount?: number,
    charWidth?: number,
    minDigits?: number,
    extraSeparator?: boolean,
    lineNumTextGap?: number
  ): number {
    if (!showLineNumbers) return 0;
    if (lineCount !== undefined && charWidth !== undefined) {
      const effectiveDigits = minDigits ?? this.lastMinDigits;
      const effectiveExtra = extraSeparator ?? this.lastExtraSeparator;
      const effectiveGap = lineNumTextGap ?? this.lastLineNumTextGap;
      this.gutterWidth = this.calculateGutterWidth(lineCount, charWidth, effectiveDigits, effectiveExtra, effectiveGap);
    }
    return this.gutterWidth;
  }

  public getRulerHeight(showRuler: boolean = true): number {
    return showRuler ? this.rulerHeight : 0;
  }

  public setRulerHeight(height: number): void {
    this.rulerHeight = Math.max(10, Math.min(60, Math.round(height || 20)));
  }

  /**
   * 画面全体を描画（仮想スクロール最適化）
   */
  public render(
    buffer: TextBuffer,
    lineMap: LineMap,
    metrics: FontMetricsInfo,
    viewport: ViewportState,
    cursor: Position,
    selection: SelectionRange | null,
    syntaxRule?: SyntaxRule,
    _searchOptions?: SearchOptions,
    wrapColumn: number = 80,
    imeComposition?: { text: string; cursor: number } | null,
    showSymbols: { fullSpace: boolean; halfSpace: boolean; tab: boolean; lineEnd: boolean; eof: boolean } = {
      fullSpace: true,
      halfSpace: false,
      tab: true,
      lineEnd: true,
      eof: true,
    },
    bookmarkManager?: BookmarkManager,
    matchingBracket?: Position | null,
    searchHighlight?: { query: string; isRegex: boolean; matchCase: boolean; matchWholeWord?: boolean } | null,
    windowSettings: {
      showRuler: boolean;
      rulerHeight?: number;
      showLineNumbers: boolean;
      lineNumberType: 'logical' | 'visual';
      lineSpacing: number;
      showModifiedGutter?: boolean;
      lineTermType?: number;
      lineTermChar?: string;
      lineNumWidth?: number;
      isOverstrike?: boolean;
      caretVisible?: boolean;
      cursorShape?: 'windows' | 'msdos';
      caretAtWrapEnd?: boolean;
      rulerTextGap?: number;
      lineNumTextGap?: number;
      tabViewString?: string;
      charSpacing?: number;
      vertLineCols?: number[];
    } = {
      showRuler: true,
      rulerHeight: 20,
      showLineNumbers: true,
      lineNumberType: 'logical',
      lineSpacing: 2,
      showModifiedGutter: true,
      lineTermType: 1,
      lineTermChar: ':',
      lineNumWidth: 2,
      isOverstrike: false,
      caretVisible: true,
    },
    diffMarks?: Map<number, 'add' | 'del' | 'mod'>,
    colorSettings?: Record<string, ColorItemSetting>,
    sharedSyntaxTracker?: DocumentSyntaxStateTracker
  ): void {
    const { ctx, theme } = this;
    const { width, height, scrollTop, scrollLeft } = viewport;
    const { baseline, fontFamily, fontSize } = metrics;
    const charSpacing = Math.max(0, windowSettings.charSpacing || 0);
    const charWidth = metrics.charWidth + charSpacing;
    const fullCharWidth = metrics.fullCharWidth + charSpacing * 2;
    const lineHeight = metrics.lineHeight + (windowSettings.lineSpacing || 0);
    const lineTermType = windowSettings.lineTermType ?? 1;
    const lineTermChar = (windowSettings.lineTermChar ?? ':').slice(0, 1) || ':';
    const rulerTextGap = Math.max(0, Math.round(windowSettings.rulerTextGap || 0));
    const lineNumTextGap = Math.max(0, Math.round(windowSettings.lineNumTextGap || 0));

    if (windowSettings.rulerHeight !== undefined) {
      this.setRulerHeight(windowSettings.rulerHeight);
    }

    // 行数・最小桁数・任意区切り文字・行番号とテキストの隙間に応じた可変ガター幅を動的算出 (C31)
    this.lastMinDigits = windowSettings.lineNumWidth ?? 2;
    this.lastExtraSeparator = lineTermType === 2;
    this.lastLineNumTextGap = lineNumTextGap;
    this.gutterWidth = this.calculateGutterWidth(
      buffer.getLineCount(),
      metrics.charWidth,
      this.lastMinDigits,
      this.lastExtraSeparator,
      this.lastLineNumTextGap
    );
    const gutterWidth = windowSettings.showLineNumbers ? this.gutterWidth : 0;
    const rulerHeight = windowSettings.showRuler ? this.rulerHeight : 0;

    // Retina / 高DPI対応 (P15: 125%/150% DPI の端数比較による毎フレーム再確保を防止)
    const dpr = window.devicePixelRatio || 1;
    const targetW = Math.max(1, Math.round(width * dpr));
    const targetH = Math.max(1, Math.round(height * dpr));
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
    const scaleX = width > 0 ? targetW / width : dpr;
    const scaleY = height > 0 ? targetH / height : dpr;
    ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);

    // バッファ変更検知・構文状態キャッシュおよびトークンキャッシュ差分無効化 (P04 / P19)
    const activeTracker = sharedSyntaxTracker ?? this.syntaxTracker;
    if (buffer !== this.lastBuffer || syntaxRule !== this.lastSyntaxRule) {
      if (!sharedSyntaxTracker) {
        activeTracker.reset();
      }
      this.lineTokenCache.clear();
      this.lastBuffer = buffer;
      this.lastBufferVersion = buffer.getVersion();
      this.lastSyntaxRule = syntaxRule;
    } else if (buffer.getVersion() !== this.lastBufferVersion) {
      const dirtyRange =
        typeof (buffer as { getDirtyRangeSince?: (v: number) => { minLine: number; maxLine: number } | null }).getDirtyRangeSince === 'function'
          ? (buffer as { getDirtyRangeSince: (v: number) => { minLine: number; maxLine: number } | null }).getDirtyRangeSince(this.lastBufferVersion)
          : null;
      if (dirtyRange) {
        if (sharedSyntaxTracker) {
          sharedSyntaxTracker.invalidateFrom(dirtyRange.minLine, dirtyRange.maxLine);
        } else if (dirtyRange.minLine === 0 && dirtyRange.maxLine >= buffer.getLineCount() - 1) {
          activeTracker.reset();
        } else {
          activeTracker.invalidateFrom(dirtyRange.minLine, dirtyRange.maxLine);
        }
        if (dirtyRange.minLine === 0) {
          this.lineTokenCache.clear();
        } else {
          for (const cachedLine of this.lineTokenCache.keys()) {
            if (cachedLine >= dirtyRange.minLine) {
              this.lineTokenCache.delete(cachedLine);
            }
          }
        }
      } else {
        const dirtyLine = buffer.getMinDirtyLineSince(this.lastBufferVersion);
        if (dirtyLine === 0) {
          if (!sharedSyntaxTracker) activeTracker.reset();
          this.lineTokenCache.clear();
        } else if (dirtyLine > 0) {
          if (!sharedSyntaxTracker) activeTracker.invalidateFrom(dirtyLine);
          for (const cachedLine of this.lineTokenCache.keys()) {
            if (cachedLine >= dirtyLine) {
              this.lineTokenCache.delete(cachedLine);
            }
          }
        }
      }
      this.lastBufferVersion = buffer.getVersion();
    }

    // 1. エディタ全体背景クリア (colorSettings.text.bg を優先)
    const editorBg = colorSettings?.text?.bg || theme.background;
    ctx.fillStyle = editorBg;
    ctx.fillRect(0, 0, width, height);

    // テキスト領域のクリッピング (ルーラーとテキストの隙間を反映)
    const textAreaX = gutterWidth;
    const textAreaY = rulerHeight + rulerTextGap;
    const textAreaWidth = width - gutterWidth;
    const textAreaHeight = Math.max(0, height - textAreaY);

    // 可視表示行の計算
    const firstVisualRow = Math.max(0, Math.floor(scrollTop / lineHeight));
    const visibleRowCount = Math.ceil(textAreaHeight / lineHeight) + 1;
    const lastVisualRow = Math.min(lineMap.getVisualLineCount() - 1, firstVisualRow + visibleRowCount);

    // P31: 非折り返し行で遅延化された visualColumns を可視行分のみ展開する
    for (let r = firstVisualRow; r <= lastVisualRow; r++) {
      const sp = lineMap.getSpan(r);
      if (sp) lineMap.ensureSpanVisualColumns(sp);
    }

    // 1.2 偶数行の背景色 (本家 C[EBK] 準拠)
    if (colorSettings?.evenLine?.show && colorSettings.evenLine.bg) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(textAreaX, textAreaY, textAreaWidth, textAreaHeight);
      ctx.clip();
      ctx.fillStyle = colorSettings.evenLine.bg;
      for (let r = firstVisualRow; r <= lastVisualRow; r++) {
        const span = lineMap.getSpan(r);
        if (!span) continue;
        const lineNum1Based = windowSettings.lineNumberType === 'visual' ? (r + 1) : (span.logicalLine + 1);
        if (lineNum1Based % 2 === 0) {
          const rowY = textAreaY + (r * lineHeight - scrollTop);
          ctx.fillRect(textAreaX, rowY, textAreaWidth, lineHeight);
        }
      }
      ctx.restore();
    }

    // 1.3 指定桁縦線 (本家 C[VER] 準拠)
    const vertLineEnabled = colorSettings?.vertLine
      ? colorSettings.vertLine.show !== false
      : !!(windowSettings.vertLineCols && windowSettings.vertLineCols.length > 0);
    if (vertLineEnabled) {
      const explicitCols = windowSettings.vertLineCols?.filter((c) => c > 0) || [];
      const guideCols =
        explicitCols.length > 0
          ? explicitCols
          : colorSettings?.vertLine?.show && wrapColumn > 0 && wrapColumn < 10000
            ? [wrapColumn]
            : [];
      if (guideCols.length > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(textAreaX, textAreaY, textAreaWidth, textAreaHeight);
        ctx.clip();
        ctx.strokeStyle = colorSettings?.vertLine?.fg || '#c0c0c0';
        ctx.lineWidth = 1;
        for (const col of guideCols) {
          const vx = Math.floor(textAreaX + col * charWidth - scrollLeft) + 0.5;
          if (vx >= textAreaX && vx <= width) {
            ctx.beginPath();
            ctx.moveTo(vx, textAreaY);
            ctx.lineTo(vx, height);
            ctx.stroke();
          }
        }
        ctx.restore();
      }
    }

    // 1.5 ブックマーク行・現在行・選択範囲・検索マッチのハイライト描画をテキスト領域でクリップ (C40)
    ctx.save();
    ctx.beginPath();
    ctx.rect(textAreaX, textAreaY, textAreaWidth, textAreaHeight);
    ctx.clip();

    // 1.5 ブックマーク行の背景強調 (本家 C[MRK] 準拠)
    const showBookmarkColor = colorSettings?.bookmark ? colorSettings.bookmark.show !== false : true;
    const bookmarkBg = colorSettings?.bookmark?.bg || '#0080c0';
    const bookmarkFg = colorSettings?.bookmark?.fg || '#fffbf0';
    if (bookmarkManager && showBookmarkColor) {
      ctx.save();
      ctx.fillStyle = bookmarkBg;
      for (let r = firstVisualRow; r <= lastVisualRow; r++) {
        const span = lineMap.getSpan(r);
        if (!span || !bookmarkManager.isBookmarked(span.logicalLine)) continue;
        const rowY = textAreaY + (r * lineHeight - scrollTop);
        ctx.fillRect(textAreaX, rowY, textAreaWidth, lineHeight);
      }
      ctx.restore();
    }

    // 2. 現在行ハイライト（本家 CBK=カーソル行背景色 / UND=カーソル行アンダーライン）
    const cursorVisual = lineMap.logicalToVisual(cursor, windowSettings.caretAtWrapEnd);
    if (cursorVisual.visualLine >= firstVisualRow && cursorVisual.visualLine <= lastVisualRow) {
      const curY = textAreaY + (cursorVisual.visualLine * lineHeight - scrollTop);
      if (colorSettings?.currentLine?.show) {
        ctx.fillStyle = colorSettings.currentLine.bg || theme.currentLineColor;
        ctx.fillRect(textAreaX, curY, textAreaWidth, lineHeight);
      } else {
        // 本家デフォルト: CBK は OFF、UND（カーソル行アンダーライン #0000ff）を描画
        ctx.strokeStyle = '#0000ff';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(textAreaX, curY + lineHeight - 0.5);
        ctx.lineTo(textAreaX + textAreaWidth, curY + lineHeight - 0.5);
        ctx.stroke();
      }
    }

    // 3. 選択範囲ハイライト描画 (本家 C[SEL] 設定反映 + 選択文字コントラスト色算出)
    const showSelection = colorSettings?.selection ? colorSettings.selection.show !== false : true;
    const selectionBg = colorSettings?.selection?.bg || theme.selectionColor || '#316ac5';
    const rawSelFg = colorSettings?.selection?.fg;
    const computeContrastFg = (hex: string): string => {
      const m = hex.match(/^#?([0-9a-f]{6})$/i);
      if (!m) return '#ffffff';
      const n = parseInt(m[1], 16);
      const r = (n >> 16) & 255;
      const g = (n >> 8) & 255;
      const b = n & 255;
      return r * 0.299 + g * 0.587 + b * 0.114 < 145 ? '#ffffff' : '#000000';
    };
    const selectionTextFg =
      rawSelFg && rawSelFg.toLowerCase() !== selectionBg.toLowerCase()
        ? rawSelFg
        : computeContrastFg(selectionBg);

    // 可視表示行ごとの選択文字範囲キャッシュ（選択文字のコントラスト色適用用）
    const rowSelectionRanges = new Map<number, { start: number; end: number }>();

    if (selection && showSelection) {
      ctx.save();
      ctx.fillStyle = selectionBg;

      if (selection.isBoxSelect && selection.boxStartCol !== undefined && selection.boxEndCol !== undefined) {
        // 矩形選択 (Alt + Drag)
        const sLine = Math.min(selection.start.line, selection.end.line);
        const eLine = Math.max(selection.start.line, selection.end.line);
        const sCol = Math.min(selection.boxStartCol, selection.boxEndCol);
        const eCol = Math.max(selection.boxStartCol, selection.boxEndCol);

        for (let row = firstVisualRow; row <= lastVisualRow; row++) {
          const span = lineMap.getSpan(row);
          if (!span || span.logicalLine < sLine || span.logicalLine > eLine) continue;

          const rowY = textAreaY + (row * lineHeight - scrollTop);
          const boxX1 = textAreaX + (sCol * charWidth - scrollLeft);
          const boxX2 = textAreaX + (eCol * charWidth - scrollLeft);
          ctx.fillRect(boxX1, rowY, Math.max(2, boxX2 - boxX1), lineHeight);

          // この表示スパン内で矩形表示桁に重なる文字範囲を特定
          const spanLen = span.endCharIndex - span.startCharIndex;
          let selStartChar = -1;
          let selEndChar = -1;
          for (let k = 0; k < spanLen; k++) {
            const vStart = span.visualColumns[k] ?? 0;
            const vEnd = span.visualColumns[k + 1] ?? (vStart + 1);
            if (vEnd > sCol && vStart < eCol) {
              if (selStartChar === -1) selStartChar = span.startCharIndex + k;
              selEndChar = span.startCharIndex + k + 1;
            }
          }
          if (selStartChar !== -1 && selEndChar > selStartChar) {
            rowSelectionRanges.set(row, { start: selStartChar, end: selEndChar });
          }
        }
      } else {
        // 通常の連続選択
        let sPos = selection.start;
        let ePos = selection.end;
        if (sPos.line > ePos.line || (sPos.line === ePos.line && sPos.column > ePos.column)) {
          const t = sPos; sPos = ePos; ePos = t;
        }

        const sVisual = lineMap.logicalToVisual(sPos);
        const eVisual = lineMap.logicalToVisual(ePos);

        for (let r = Math.max(firstVisualRow, sVisual.visualLine); r <= Math.min(lastVisualRow, eVisual.visualLine); r++) {
          const rowY = textAreaY + (r * lineHeight - scrollTop);
          const span = lineMap.getSpan(r);
          if (!span) continue;

          let startXCol = 0;
          let endXCol = span.visualColumns[span.visualColumns.length - 1] || 0;
          let selCharStart = span.startCharIndex;
          let selCharEnd = span.endCharIndex;

          if (r === sVisual.visualLine) {
            startXCol = sVisual.visualColumn;
            selCharStart = Math.max(span.startCharIndex, sPos.column);
          }
          if (r === eVisual.visualLine) {
            endXCol = eVisual.visualColumn;
            selCharEnd = Math.min(span.endCharIndex, ePos.column);
          }

          if (r === eVisual.visualLine && endXCol <= startXCol) {
            continue;
          }
          const rx = textAreaX + (startXCol * charWidth - scrollLeft);
          const rw = Math.max(4, (endXCol - startXCol) * charWidth);
          ctx.fillRect(rx, rowY, rw, lineHeight);
          if (selCharEnd > selCharStart) {
            rowSelectionRanges.set(r, { start: selCharStart, end: selCharEnd });
          }
        }
      }
      ctx.restore();
    }

    // 3.5 検索マッチの常時ハイライト (P18: 正規表現キャッシュ + C24: 単語単位一致反映 + 折り返し跨ぎ対応)
    const showSearchMark = colorSettings?.searchMark ? colorSettings.searchMark.show !== false : true;
    if (searchHighlight && searchHighlight.query && showSearchMark) {
      const searchCacheKey = `${searchHighlight.isRegex ? 1 : 0}|${searchHighlight.matchCase ? 1 : 0}|${searchHighlight.matchWholeWord ? 1 : 0}|${searchHighlight.query}`;
      if (this.cachedSearchKey !== searchCacheKey) {
        this.cachedSearchKey = searchCacheKey;
        this.cachedSearchRegex = SearchEngine.buildRegex(
          {
            query: searchHighlight.query,
            isRegex: searchHighlight.isRegex,
            matchCase: searchHighlight.matchCase,
            matchWholeWord: !!searchHighlight.matchWholeWord,
          },
          'g'
        );
      }
      const searchRegex = this.cachedSearchRegex;
      if (searchRegex) {
        ctx.save();
        ctx.fillStyle = colorSettings?.searchMark?.bg || '#ffff00';
        ctx.globalAlpha = 0.6;
        const curVersion = buffer.getVersion();
        if (
          this.logicalMatchCacheBuffer !== buffer ||
          this.logicalMatchCacheVersion !== curVersion ||
          this.logicalMatchCacheSearchKey !== searchCacheKey
        ) {
          this.logicalMatchCache.clear();
          this.logicalMatchCacheBuffer = buffer;
          this.logicalMatchCacheVersion = curVersion;
          this.logicalMatchCacheSearchKey = searchCacheKey;
        }
        const logicalMatchCache = this.logicalMatchCache;

        for (let r = firstVisualRow; r <= lastVisualRow; r++) {
          const span = lineMap.getSpan(r);
          if (!span) continue;

          let lineMatches = logicalMatchCache.get(span.logicalLine);
          if (!lineMatches) {
            lineMatches = [];
            const fullLine = buffer.getLine(span.logicalLine);
            searchRegex.lastIndex = 0;
            let m: RegExpExecArray | null;
            let guard = 0;
            while ((m = searchRegex.exec(fullLine)) !== null && guard < 1000) {
              guard++;
              if (m[0].length === 0) {
                if (searchRegex.lastIndex >= fullLine.length) break;
                searchRegex.lastIndex++;
                continue;
              }
              lineMatches.push({ startCol: m.index, endCol: m.index + m[0].length });
            }
            logicalMatchCache.set(span.logicalLine, lineMatches);
          }

          if (lineMatches.length === 0) continue;
          const rowY = textAreaY + (r * lineHeight - scrollTop);
          for (const m of lineMatches) {
            if (m.endCol <= span.startCharIndex) continue;
            if (m.startCol >= span.endCharIndex) break;
            const localStart = Math.max(m.startCol, span.startCharIndex) - span.startCharIndex;
            const localEnd = Math.min(m.endCol, span.endCharIndex) - span.startCharIndex;
            const vColStart = span.visualColumns[localStart] || 0;
            const vColEnd = span.visualColumns[localEnd] || (vColStart + (localEnd - localStart));
            const sx = textAreaX + (vColStart * charWidth - scrollLeft);
            const sw = Math.max(4, (vColEnd - vColStart) * charWidth);
            ctx.fillRect(sx, rowY, sw, lineHeight);
          }
        }
        ctx.restore();
      }
    }

    ctx.restore(); // ハイライト領域クリップ解除

    // 4. テキスト & 構文ハイライト & 特殊記号描画
    ctx.save();
    ctx.beginPath();
    ctx.rect(textAreaX, textAreaY, textAreaWidth, textAreaHeight);
    ctx.clip(); // テキスト領域内のみ描画

    const normalFont = `${fontSize}px ${fontFamily}`;
    const boldFont = `bold ${fontSize}px ${fontFamily}`;
    let lastFont = normalFont;
    ctx.font = normalFont;
    ctx.textBaseline = 'alphabetic';

    // 水平可視桁範囲 (P04: 長大な単一行でも画面外の文字走査をスキップ)
    const visibleMinVCol = Math.max(0, Math.floor(scrollLeft / Math.max(1, charWidth)) - 2);
    const visibleMaxVCol = Math.ceil((scrollLeft + textAreaWidth) / Math.max(1, charWidth)) + 2;

    // 特殊記号の有効判定とカラー設定解決 (タイプ別設定 → カラー を確実に反映)
    const showFullSpace = colorSettings?.fullSpace ? colorSettings.fullSpace.show !== false : showSymbols.fullSpace;
    const showHalfSpace = colorSettings?.halfSpace ? colorSettings.halfSpace.show !== false : showSymbols.halfSpace;
    const showTab = colorSettings?.tab ? colorSettings.tab.show !== false : showSymbols.tab;
    const showLineEnd = colorSettings?.lineEnd ? colorSettings.lineEnd.show !== false : showSymbols.lineEnd;
    const showWrapMarker = colorSettings?.wrapMarker ? colorSettings.wrapMarker.show !== false : true;
    const showEof = colorSettings?.eof ? colorSettings.eof.show !== false : showSymbols.eof;
    const showControlChar = colorSettings?.controlChar ? colorSettings.controlChar.show !== false : true;

    const fullSpaceColor = colorSettings?.fullSpace?.fg || '#c0c0c0';
    const halfSpaceColor = colorSettings?.halfSpace?.fg || '#c0c0c0';
    const tabColor = colorSettings?.tab?.fg || '#808080';
    const lineEndColor = colorSettings?.lineEnd?.fg || '#0080ff';
    const wrapMarkerColor = colorSettings?.wrapMarker?.fg || theme.rulerMarkerColor || '#ff00ff';
    const eofFgColor = colorSettings?.eof?.fg || '#00ffff';
    const eofBgColor = colorSettings?.eof?.bg || '#000000';
    const eofBold = !!colorSettings?.eof?.bold;
    const controlCharColor = colorSettings?.controlChar?.fg || '#ff8000';

    const totalLogicalLines = buffer.getLineCount();

    for (let r = firstVisualRow; r <= lastVisualRow; r++) {
      const span = lineMap.getSpan(r);
      if (!span) continue;

      const rowY = textAreaY + (r * lineHeight - scrollTop);
      const logicalLine = span.logicalLine;
      const lineText = buffer.getLine(logicalLine);
      const isBookmarkedRow = !!(bookmarkManager && showBookmarkColor && bookmarkManager.isBookmarked(logicalLine));

      let logicalTokens = this.lineTokenCache.get(logicalLine);
      if (!logicalTokens) {
        const inState = activeTracker.getInState(
          logicalLine,
          (idx) => buffer.getLine(idx),
          totalLogicalLines,
          syntaxRule
        );
        const res = SyntaxHighlighter.tokenizeLine(lineText, syntaxRule, inState);
        logicalTokens = res.tokens;
        if (this.lineTokenCache.size > 512) {
          this.lineTokenCache.clear();
        }
        this.lineTokenCache.set(logicalLine, logicalTokens);
      }

      // 水平可視範囲の文字インデックス [visStartChar, visEndChar) を二分探索で絞り込む (P04)
      const spanCharLen = span.endCharIndex - span.startCharIndex;
      let visLocalStart = 0;
      let visLocalEnd = spanCharLen;
      if (spanCharLen > 128 && span.visualColumns.length > spanCharLen) {
        let lo = 0;
        let hi = spanCharLen;
        while (lo < hi) {
          const mid = (lo + hi) >>> 1;
          if ((span.visualColumns[mid + 1] ?? span.visualColumns[mid]) < visibleMinVCol) {
            lo = mid + 1;
          } else {
            hi = mid;
          }
        }
        visLocalStart = lo;
        // サロゲートペア下位側を起点にしないよう補正
        if (visLocalStart > 0) {
          const absIdx = span.startCharIndex + visLocalStart;
          const prevCode = lineText.charCodeAt(absIdx - 1);
          if (prevCode >= 0xd800 && prevCode <= 0xdbff) {
            visLocalStart--;
          }
        }

        lo = visLocalStart;
        hi = spanCharLen;
        while (lo < hi) {
          const mid = (lo + hi) >>> 1;
          if ((span.visualColumns[mid] ?? 0) <= visibleMaxVCol) {
            lo = mid + 1;
          } else {
            hi = mid;
          }
        }
        visLocalEnd = Math.min(spanCharLen, lo);
        if (visLocalEnd > visLocalStart && visLocalEnd < spanCharLen) {
          const absEnd = span.startCharIndex + visLocalEnd;
          const prevCode = lineText.charCodeAt(absEnd - 1);
          if (prevCode >= 0xd800 && prevCode <= 0xdbff) {
            visLocalEnd++;
          }
        }
      }
      const visStartChar = span.startCharIndex + visLocalStart;
      const visEndChar = span.startCharIndex + visLocalEnd;

      // この表示行スパンの可視範囲 [visStartChar, visEndChar) と交差するトークンを順次描画
      for (const token of logicalTokens) {
        if (token.end <= visStartChar) continue;
        if (token.start >= visEndChar) break;

        const overlapStart = Math.max(token.start, visStartChar);
        const overlapEnd = Math.min(token.end, visEndChar);

        let tokenColor = theme.textColor;
        let tokenBg: string | undefined = undefined;
        let isBold = false;
        let isUnderline = false;

        const colorItem = colorSettings ? colorSettings[token.type] : undefined;
        if (colorItem && colorItem.show === false) {
          // 色分け/表示が OFF の場合は通常本文色で描画
          tokenColor = colorSettings?.text?.fg || theme.textColor;
        } else if (colorItem) {
          tokenColor = colorItem.fg || theme.textColor;
          tokenBg = colorItem.bg;
          isBold = !!colorItem.bold;
          isUnderline = !!colorItem.underline;
        } else {
          switch (token.type) {
            case 'keyword': tokenColor = theme.keywordColor; break;
            case 'comment': tokenColor = theme.commentColor; break;
            case 'string': tokenColor = theme.stringColor; break;
            case 'doubleString': tokenColor = '#800040'; break;
            case 'number': tokenColor = theme.numberColor; break;
            case 'url': tokenColor = theme.urlColor || '#0000ff'; isUnderline = true; break;
            default:
              if (token.type.startsWith('keyword') || token.type.startsWith('regex')) {
                tokenColor = theme.keywordColor;
              }
              break;
          }
        }

        // ブックマーク行背景時は本家準拠でコントラスト文字色を適用
        if (isBookmarkedRow && token.type === 'text') {
          tokenColor = bookmarkFg;
        }

        // トークン専用背景色 (エディタ標準背景色と異なる場合のみ描画)
        if (tokenBg && tokenBg.toLowerCase() !== editorBg.toLowerCase()) {
          const startLocal = overlapStart - span.startCharIndex;
          const endLocal = overlapEnd - span.startCharIndex;
          const tStartVCol = span.visualColumns[startLocal] || 0;
          const tEndVCol = span.visualColumns[endLocal] || (tStartVCol + (overlapEnd - overlapStart));
          const tx1 = textAreaX + (tStartVCol * charWidth - scrollLeft);
          const tx2 = textAreaX + (tEndVCol * charWidth - scrollLeft);
          ctx.fillStyle = tokenBg;
          ctx.fillRect(tx1, rowY, Math.max(1, tx2 - tx1), lineHeight);
        }

        const nextFont = isBold ? boldFont : normalFont;
        if (nextFont !== lastFont) {
          ctx.font = nextFont;
          lastFont = nextFont;
        }
        const canBatchAscii = !!metrics.isAsciiMonospace && charSpacing === 0;
        const canBatchFullWidth = Math.abs(fullCharWidth - charWidth * 2) < 0.25 && charSpacing === 0;
        const rowSel = rowSelectionRanges.get(r);

        // 選択範囲と交差する場合は最大3区間（非選択・選択・非選択）に分割してコントラスト文字色を適用
        const segments: Array<{ segStart: number; segEnd: number; fg: string }> = [];
        if (rowSel && rowSel.end > overlapStart && rowSel.start < overlapEnd) {
          if (overlapStart < rowSel.start) {
            segments.push({ segStart: overlapStart, segEnd: rowSel.start, fg: tokenColor });
          }
          segments.push({
            segStart: Math.max(overlapStart, rowSel.start),
            segEnd: Math.min(overlapEnd, rowSel.end),
            fg: selectionTextFg,
          });
          if (rowSel.end < overlapEnd) {
            segments.push({ segStart: rowSel.end, segEnd: overlapEnd, fg: tokenColor });
          }
        } else {
          segments.push({ segStart: overlapStart, segEnd: overlapEnd, fg: tokenColor });
        }

        for (const seg of segments) {
          const segFg = seg.fg;
          ctx.fillStyle = segFg;
          for (let ci = seg.segStart; ci < seg.segEnd; ) {
            const code = lineText.charCodeAt(ci);
            const localIdx = ci - span.startCharIndex;
            const vCol = span.visualColumns[localIdx] || 0;
            const charX = textAreaX + (vCol * charWidth - scrollLeft);

            // 等幅フォントの連続ASCIIランを一括描画（1フレームあたりのfillText呼び出しを大幅に削減）
            if (
              canBatchAscii &&
              ((code >= 0x21 && code <= 0x7e) || (code === 0x20 && !showHalfSpace))
            ) {
              let runEnd = ci + 1;
              while (runEnd < seg.segEnd) {
                const c2 = lineText.charCodeAt(runEnd);
                if ((c2 >= 0x21 && c2 <= 0x7e) || (c2 === 0x20 && !showHalfSpace)) {
                  runEnd++;
                } else {
                  break;
                }
              }
              ctx.fillStyle = segFg;
              ctx.fillText(lineText.slice(ci, runEnd), charX, rowY + baseline);
              ci = runEnd;
              continue;
            }

            // 等幅全角文字ランを一括描画 (P27)
            const isBatchableFullWidth = (c: number): boolean =>
              (c >= 0x3001 && c <= 0x303f) ||
              (c >= 0x3040 && c <= 0x30ff) ||
              (c >= 0x4e00 && c <= 0x9fff) ||
              (c >= 0xff01 && c <= 0xff60);
            if (canBatchFullWidth && isBatchableFullWidth(code)) {
              const curWCols = (span.visualColumns[localIdx + 1] ?? vCol) - vCol;
              if (curWCols === 2) {
                let runEnd = ci + 1;
                while (runEnd < seg.segEnd) {
                  const c2 = lineText.charCodeAt(runEnd);
                  if (!isBatchableFullWidth(c2)) break;
                  const li2 = runEnd - span.startCharIndex;
                  const w2 = (span.visualColumns[li2 + 1] ?? 0) - (span.visualColumns[li2] ?? 0);
                  if (w2 !== 2) break;
                  runEnd++;
                }
                ctx.fillStyle = segFg;
                ctx.fillText(lineText.slice(ci, runEnd), charX, rowY + baseline);
                ci = runEnd;
                continue;
              }
            }

            const isSurrogate = (code >= 0xd800 && code <= 0xdbff) && (ci + 1 < lineText.length);
            const char = isSurrogate ? lineText.slice(ci, ci + 2) : lineText[ci];
            const charStep = isSurrogate ? 2 : 1;
            const nextVCol = span.visualColumns[localIdx + charStep] || (vCol + (isSurrogate ? 2 : 1));

            // 全角空白記号
            if (char === '\u3000' && showFullSpace) {
              SymbolRenderer.drawFullWidthSpace(ctx, charX, rowY, fullCharWidth, lineHeight, fullSpaceColor);
            }
            // 半角空白記号
            else if (char === ' ' && showHalfSpace) {
              SymbolRenderer.drawHalfWidthSpace(ctx, charX, rowY, charWidth, lineHeight, halfSpaceColor);
            }
            // タブ記号
            else if (char === '\t' && showTab) {
              const nextX = textAreaX + (nextVCol * charWidth - scrollLeft);
              SymbolRenderer.drawTab(ctx, charX, nextX, rowY, lineHeight, tabColor, windowSettings.tabViewString);
            }
            // 制御文字 (0x00..0x1F (\t 除く) または 0x7F)
            else if ((code < 0x20 && code !== 9) || code === 0x7f) {
              if (showControlChar) {
                SymbolRenderer.drawControlChar(ctx, code, charX, rowY, charWidth, lineHeight, controlCharColor);
              }
            }
            // 通常文字（全角文字・太字トークン・サロゲートペア含む）
            else if (char !== ' ' && char !== '\t' && char !== '\u3000') {
              ctx.fillStyle = segFg;
              ctx.fillText(char, charX, rowY + baseline);
            }

            ci += charStep;
          }
        }

        // 下線描画 (カラー設定で下線指定されている場合。show: false の URL には描画しない)
        if (isUnderline) {
          const startLocal = overlapStart - span.startCharIndex;
          const endLocal = overlapEnd - span.startCharIndex;
          const uStartVCol = span.visualColumns[startLocal] || 0;
          const uEndVCol = span.visualColumns[endLocal] || (uStartVCol + (overlapEnd - overlapStart));
          const ux1 = textAreaX + (uStartVCol * charWidth - scrollLeft);
          const ux2 = textAreaX + (uEndVCol * charWidth - scrollLeft);
          ctx.strokeStyle = tokenColor;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(ux1, rowY + baseline + 1.5);
          ctx.lineTo(ux2, rowY + baseline + 1.5);
          ctx.stroke();
        }
      }

      // 折り返し記号 (RAP: 同一論理行が次表示行へ折り返している場合)
      if (span.endCharIndex < lineText.length && showWrapMarker) {
        const lastVCol = span.visualColumns[span.visualColumns.length - 1] || 0;
        const wrapX = textAreaX + (lastVCol * charWidth - scrollLeft);
        SymbolRenderer.drawWrapMarker(ctx, wrapX, rowY, charWidth, lineHeight, wrapMarkerColor);
      }

      // 改行記号 (論理行の最後の表示行、かつ最終行より前の改行コードを持つ行のみ描画)
      if (span.endCharIndex >= lineText.length && span.logicalLine < totalLogicalLines - 1 && showLineEnd) {
        const lastVCol = span.visualColumns[span.visualColumns.length - 1] || 0;
        const lineEndX = textAreaX + (lastVCol * charWidth - scrollLeft);
        const ending = buffer.getLineEnding(span.logicalLine);
        SymbolRenderer.drawLineEnding(ctx, ending, lineEndX, rowY, charWidth, lineHeight, lineEndColor);
      }
    }

    // 5. [EOF] マーク描画 (本家 Ver. 2.4.3.7173 準拠: 最終表示行のテキスト末尾直後に描画)
    if (showEof) {
      const totalVisualRows = lineMap.getVisualLineCount();
      if (totalVisualRows > 0) {
        const lastRowIdx = totalVisualRows - 1;
        const lastSpan = lineMap.getSpan(lastRowIdx);
        const eofY = textAreaY + (lastRowIdx * lineHeight - scrollTop);
        if (lastSpan && eofY >= textAreaY - lineHeight && eofY < height) {
          const lastCols = lineMap.ensureSpanVisualColumns(lastSpan);
          const lastVCol = lastSpan.endVisualColumn ?? lastCols[lastCols.length - 1] ?? 0;
          const eofX = textAreaX + (lastVCol * charWidth - scrollLeft);
          SymbolRenderer.drawEof(ctx, eofX, eofY, fontSize, lineHeight, eofFgColor, eofBgColor, eofBold);
        }
      }
    }

    // 6. IME未確定文字列（インライン変換）の描画
    if (imeComposition && imeComposition.text) {
      const cVisual = lineMap.logicalToVisual(cursor, windowSettings.caretAtWrapEnd);
      const imeX = textAreaX + (cVisual.visualColumn * charWidth - scrollLeft);
      const imeY = textAreaY + (cVisual.visualLine * lineHeight - scrollTop);

      ctx.font = normalFont;
      ctx.fillStyle = '#ffffcc'; // 薄い黄色背景
      const imeWidth = Math.max(charWidth, ctx.measureText(imeComposition.text).width);
      ctx.fillRect(imeX, imeY, imeWidth, lineHeight);

      // 下線
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(imeX, imeY + lineHeight - 2);
      ctx.lineTo(imeX + imeWidth, imeY + lineHeight - 2);
      ctx.stroke();

      // 未確定テキスト
      ctx.fillStyle = '#000000';
      ctx.fillText(imeComposition.text, imeX, imeY + baseline);
    }

    // 6.5 対括弧ハイライト描画 (colorSettings.bracket の show / fg / bg / bold を反映)
    const showBracket = colorSettings?.bracket ? colorSettings.bracket.show !== false : true;
    if (matchingBracket && showBracket) {
      const mbVisual = lineMap.logicalToVisual(matchingBracket);
      if (mbVisual.visualLine >= firstVisualRow && mbVisual.visualLine <= lastVisualRow) {
        const mbLineText = buffer.getLine(matchingBracket.line);
        const mbChar = mbLineText[matchingBracket.column] || '';
        const isFullBracket =
          mbChar.length > 0 &&
          mbChar.charCodeAt(0) > 0x7e &&
          !(mbChar.charCodeAt(0) >= 0xff61 && mbChar.charCodeAt(0) <= 0xff9f);
        const mbW = isFullBracket ? fullCharWidth : charWidth;
        const mbX = textAreaX + (mbVisual.visualColumn * charWidth - scrollLeft);
        const mbY = textAreaY + (mbVisual.visualLine * lineHeight - scrollTop);
        const bracketFg = colorSettings?.bracket?.fg || '#800000';
        const bracketBg = colorSettings?.bracket?.bg;
        const bracketBold = colorSettings?.bracket?.bold ?? true;
        ctx.save();
        if (bracketBg && bracketBg.toLowerCase() !== editorBg.toLowerCase()) {
          ctx.fillStyle = bracketBg;
          ctx.fillRect(mbX, mbY, mbW, lineHeight);
        }
        ctx.strokeStyle = bracketFg;
        ctx.lineWidth = bracketBold ? 1.5 : 1;
        ctx.strokeRect(mbX - 0.5, mbY + 1.5, mbW + 1, lineHeight - 3);
        if (mbChar) {
          ctx.font = `${bracketBold ? 'bold ' : ''}${fontSize}px ${fontFamily}`;
          ctx.fillStyle = bracketFg;
          ctx.fillText(mbChar, mbX, mbY + baseline);
        }
        ctx.restore();
      }
    }
    // 7. キャレット（カーソル）描画 (点滅・上書きモード・colorSettings.caret 反映)
    const curVisual = lineMap.logicalToVisual(cursor, windowSettings.caretAtWrapEnd);
    const curX = textAreaX + (curVisual.visualColumn * charWidth - scrollLeft);
    const curY = textAreaY + (curVisual.visualLine * lineHeight - scrollTop);
    const showCaret = (colorSettings?.caret ? colorSettings.caret.show !== false : true) && windowSettings.caretVisible !== false;

    if (showCaret && curY >= textAreaY - lineHeight && curY <= height) {
      const caretColor = colorSettings?.caret?.fg || theme.cursorColor;
      const curLineText = buffer.getLine(cursor.line);
      const curChar = curLineText[cursor.column] || ' ';
      const isFull = curChar.charCodeAt(0) > 0x7e && !(curChar.charCodeAt(0) >= 0xff61 && curChar.charCodeAt(0) <= 0xff9f);
      const caretW = Math.max(4, Math.ceil(isFull ? fullCharWidth : charWidth));

      if (windowSettings.cursorShape === 'msdos') {
        // MS-DOS 風キャレット: 挿入時は全高ブロック、上書き時は半高ブロック
        ctx.save();
        ctx.fillStyle = caretColor;
        if (windowSettings.isOverstrike) {
          ctx.globalAlpha = 0.6;
          const halfH = Math.max(3, Math.ceil(lineHeight / 2));
          ctx.fillRect(Math.floor(curX), curY + lineHeight - halfH, caretW, halfH);
        } else {
          ctx.globalAlpha = 0.45;
          ctx.fillRect(Math.floor(curX), curY, caretW, lineHeight);
        }
        ctx.restore();
      } else if (windowSettings.isOverstrike) {
        // 本家 Windows 風上書きモード: 文字幅の太下線
        ctx.fillStyle = caretColor;
        ctx.fillRect(Math.floor(curX), curY + lineHeight - 3, caretW, 3);
      } else {
        // 縦線キャレット（サクラエディタ標準）
        ctx.fillStyle = caretColor;
        ctx.fillRect(Math.floor(curX), curY, 2, lineHeight);
      }
    }

    ctx.restore(); // クリップ解除

    // 8. 左側 行番号エリア (Gutter) 描画 (colorSettings.lineNumber / modifiedLine / lineTermType / lineNumTextGap 反映)
    if (windowSettings.showLineNumbers && gutterWidth > 0) {
      const gutterBg = colorSettings?.lineNumber?.bg || theme.gutterBackground || editorBg;
      const lineNumFg = colorSettings?.lineNumber?.fg || theme.gutterTextColor;
      const modLineFg = colorSettings?.modifiedLine?.fg || theme.gutterModifiedColor;
      const modLineBold = colorSettings?.modifiedLine?.bold ?? true;
      const gutterInnerWidth = Math.max(0, gutterWidth - lineNumTextGap);

      ctx.fillStyle = gutterBg;
      ctx.fillRect(0, rulerHeight, gutterInnerWidth, height - rulerHeight);

      // 行番号区切り: 1 = 縦線 (0=なし, 2=任意文字は各行に描画)
      if (lineTermType === 1) {
        ctx.strokeStyle = '#c8c4b8';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(gutterInnerWidth - 0.5, rulerHeight);
        ctx.lineTo(gutterInnerWidth - 0.5, height);
        ctx.stroke();
      }

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, textAreaY, gutterInnerWidth, Math.max(0, height - textAreaY));
      ctx.clip();

      ctx.textAlign = 'right';

      for (let r = firstVisualRow; r <= lastVisualRow; r++) {
        const span = lineMap.getSpan(r);
        if (!span) continue;

        const rowY = textAreaY + (r * lineHeight - scrollTop);
        const isModLine = (windowSettings.showModifiedGutter ?? true) && buffer.isLineModified(span.logicalLine);

        // 未保存変更マーク
        if (isModLine) {
          ctx.fillStyle = modLineFg;
          ctx.fillRect(gutterInnerWidth - 3, rowY, 2, lineHeight);
        }

        // DIFF 差分マーク (+:追加, -:削除, ~:変更) (C31: textAlign='center' でバッジ中央描画)
        if (!span.isWrappedLine && diffMarks && diffMarks.has(span.logicalLine)) {
          const markType = diffMarks.get(span.logicalLine);
          ctx.save();
          ctx.textAlign = 'center';
          ctx.font = 'bold 9px monospace';
          if (markType === 'add') {
            ctx.fillStyle = '#16a34a';
            ctx.fillRect(2, rowY + 2, 9, lineHeight - 4);
            ctx.fillStyle = '#ffffff';
            ctx.fillText('+', 6.5, rowY + baseline);
          } else if (markType === 'del') {
            ctx.fillStyle = '#dc2626';
            ctx.fillRect(2, rowY + 2, 9, lineHeight - 4);
            ctx.fillStyle = '#ffffff';
            ctx.fillText('-', 6.5, rowY + baseline);
          } else {
            ctx.fillStyle = '#ca8a04';
            ctx.fillRect(2, rowY + 2, 9, lineHeight - 4);
            ctx.fillStyle = '#ffffff';
            ctx.fillText('~', 6.5, rowY + baseline);
          }
          ctx.restore();
        }

        // ブックマーク青丸記号 (サクラエディタ標準)
        if (!span.isWrappedLine && bookmarkManager?.isBookmarked(span.logicalLine)) {
          ctx.save();
          ctx.fillStyle = '#0066cc';
          ctx.beginPath();
          ctx.arc(6, rowY + lineHeight / 2, 3.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // 行番号 (本家: 変更行は colorSettings.modifiedLine の色・太字を適用)
        const lineNumToDisplay = windowSettings.lineNumberType === 'visual'
          ? (r + 1)
          : (span.logicalLine + 1);
        const suffix = lineTermType === 2 ? lineTermChar : '';

        if (windowSettings.lineNumberType === 'visual' || !span.isWrappedLine) {
          ctx.font = `${isModLine && modLineBold ? 'bold ' : ''}${fontSize * 0.9}px ${fontFamily}`;
          ctx.fillStyle = isModLine ? modLineFg : lineNumFg;
          ctx.fillText(`${lineNumToDisplay}${suffix}`, gutterInnerWidth - 5, rowY + baseline);
        } else {
          ctx.font = `${fontSize * 0.9}px ${fontFamily}`;
          ctx.fillStyle = '#a0a0a0';
          ctx.fillText(`·${suffix}`, gutterInnerWidth - 6, rowY + baseline);
        }
      }
      ctx.textAlign = 'left';
      ctx.restore();
    }

    // 9. 上部 桁ルーラー (Ruler) 描画
    if (windowSettings.showRuler && rulerHeight > 0) {
      this.renderRuler(metrics, viewport, wrapColumn, gutterWidth, colorSettings, cursorVisual.visualColumn, charSpacing);
    }
  }

  /**
   * サクラエディタ特有の桁ルーラー描画 (colorSettings.ruler / wrapMarker 反映・5桁中目盛り・現在桁反転ブロック対応)
   */
  private renderRuler(
    metrics: FontMetricsInfo,
    viewport: ViewportState,
    wrapColumn: number,
    gutterWidth: number,
    colorSettings?: Record<string, ColorItemSetting>,
    caretVisualColumn?: number,
    charSpacing: number = 0
  ): void {
    const { ctx, theme, rulerHeight } = this;
    const { width, scrollLeft } = viewport;
    const charWidth = metrics.charWidth + Math.max(0, charSpacing || 0);

    const rulerBg = colorSettings?.ruler?.bg || theme.rulerBackground || theme.background;
    const rulerFg = colorSettings?.ruler?.fg || theme.rulerTextColor;
    const markerFg = colorSettings?.wrapMarker?.fg || theme.rulerMarkerColor;

    // ルーラー背景
    ctx.fillStyle = rulerBg;
    ctx.fillRect(0, 0, width, rulerHeight);

    // ルーラー下境界線 (サクラエディタ特有の鮮明な青ライン)
    ctx.strokeStyle = '#0000cc';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, rulerHeight - 0.5);
    ctx.lineTo(width, rulerHeight - 0.5);
    ctx.stroke();

    // 桁目盛り
    ctx.save();
    ctx.beginPath();
    ctx.rect(gutterWidth, 0, width - gutterWidth, rulerHeight);
    ctx.clip();

    const rulerFontPx = Math.max(8, Math.min(10, rulerHeight - 3));
    const numBaselineY = Math.max(rulerFontPx, rulerHeight - 3);
    const majorTickTopY = Math.max(1, rulerHeight - 6);
    const midTickTopY = Math.max(2, rulerHeight - 4);
    ctx.font = `${rulerFontPx}px "MS UI Gothic", monospace, sans-serif`;
    ctx.strokeStyle = '#606060';
    ctx.lineWidth = 1;

    const startCol = Math.max(1, Math.floor(scrollLeft / charWidth));
    const endCol = startCol + Math.ceil((width - gutterWidth) / charWidth) + 5;

    for (let c = startCol; c <= endCol; c++) {
      const colX = gutterWidth + (c * charWidth - scrollLeft);

      if (c % 10 === 0) {
        // 10桁ごとの長目盛り線と数字 (1, 2, 3, ... 9, 10, 11, 12)
        ctx.beginPath();
        ctx.moveTo(colX - charWidth / 2 + 0.5, majorTickTopY);
        ctx.lineTo(colX - charWidth / 2 + 0.5, rulerHeight - 1);
        ctx.stroke();

        ctx.fillStyle = rulerFg;
        const numText = String(c / 10);
        ctx.fillText(numText, colX - charWidth / 2 - (numText.length > 1 ? 4 : 2), numBaselineY);
      } else if (c % 5 === 0) {
        // 5桁ごとの中目盛り線
        ctx.beginPath();
        ctx.moveTo(colX - charWidth / 2 + 0.5, midTickTopY);
        ctx.lineTo(colX - charWidth / 2 + 0.5, rulerHeight - 1);
        ctx.stroke();
      } else if (c % 2 === 0) {
        // 2文字ごとのドット目盛り
        ctx.fillStyle = '#606060';
        ctx.fillRect(colX - charWidth / 2, rulerHeight - 3, 1.2, 1.2);
      }
    }

    // 折り返し桁の下三角マーカー (▼)
    if (wrapColumn > 0) {
      const wrapX = gutterWidth + (wrapColumn * charWidth - scrollLeft);
      ctx.fillStyle = markerFg;
      ctx.beginPath();
      ctx.moveTo(wrapX - 4, 1);
      ctx.lineTo(wrapX + 4, 1);
      ctx.lineTo(wrapX, Math.min(7, rulerHeight - 2));
      ctx.closePath();
      ctx.fill();
    }

    // 現在キャレット桁の反転ハイライトブロック (本家サクラエディタ準拠)
    if (caretVisualColumn !== undefined && caretVisualColumn >= 0) {
      const caretColX = gutterWidth + (caretVisualColumn * charWidth - scrollLeft);
      if (caretColX + charWidth >= gutterWidth && caretColX <= width) {
        ctx.save();
        ctx.globalCompositeOperation = 'difference';
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(Math.floor(caretColX), 0, Math.max(2, Math.ceil(charWidth)), Math.max(1, rulerHeight - 1));
        ctx.restore();
      }
    }

    ctx.restore();
  }
}
