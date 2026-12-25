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
  private rulerHeight: number = 20; // 桁ルーラーの高さ
  private syntaxTracker: DocumentSyntaxStateTracker = new DocumentSyntaxStateTracker();
  private lastBuffer: TextBuffer | null = null;
  private lastBufferVersion: number = -1;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('Cannot get canvas 2d context');
    this.ctx = context;
  }

  public setTheme(theme: Partial<EditorTheme>): void {
    this.theme = { ...this.theme, ...theme };
  }

  public calculateGutterWidth(lineCount: number, charWidth: number): number {
    const digits = Math.max(3, String(Math.max(1, lineCount)).length);
    return Math.max(32, Math.round((digits + 1.5) * charWidth + 14));
  }

  public getGutterWidth(showLineNumbers: boolean = true, lineCount?: number, charWidth?: number): number {
    if (!showLineNumbers) return 0;
    if (lineCount !== undefined && charWidth !== undefined) {
      this.gutterWidth = this.calculateGutterWidth(lineCount, charWidth);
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
    searchHighlight?: { query: string; isRegex: boolean; matchCase: boolean } | null,
    windowSettings: {
      showRuler: boolean;
      rulerHeight?: number;
      showLineNumbers: boolean;
      lineNumberType: 'logical' | 'visual';
      lineSpacing: number;
      showModifiedGutter?: boolean;
    } = {
      showRuler: true,
      rulerHeight: 20,
      showLineNumbers: true,
      lineNumberType: 'logical',
      lineSpacing: 2,
      showModifiedGutter: true,
    },
    diffMarks?: Map<number, 'add' | 'del' | 'mod'>,
    colorSettings?: Record<string, ColorItemSetting>
  ): void {
    const { ctx, theme } = this;
    const { width, height, scrollTop, scrollLeft } = viewport;
    const { charWidth, fullCharWidth, baseline, fontFamily, fontSize } = metrics;
    const lineHeight = metrics.lineHeight + (windowSettings.lineSpacing || 0);

    if (windowSettings.rulerHeight !== undefined) {
      this.setRulerHeight(windowSettings.rulerHeight);
    }

    // 行数に応じた可変ガター幅を動的算出
    this.gutterWidth = this.calculateGutterWidth(buffer.getLineCount(), charWidth);
    const gutterWidth = windowSettings.showLineNumbers ? this.gutterWidth : 0;
    const rulerHeight = windowSettings.showRuler ? this.rulerHeight : 0;

    // Retina / 高DPI対応
    const dpr = window.devicePixelRatio || 1;
    if (this.canvas.width !== width * dpr || this.canvas.height !== height * dpr) {
      this.canvas.width = width * dpr;
      this.canvas.height = height * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // バッファ変更検知・構文状態キャッシュ無効化
    if (buffer !== this.lastBuffer || buffer.getVersion() !== this.lastBufferVersion) {
      this.syntaxTracker.reset();
      this.lastBuffer = buffer;
      this.lastBufferVersion = buffer.getVersion();
    }

    // 1. エディタ全体背景クリア
    ctx.fillStyle = theme.background;
    ctx.fillRect(0, 0, width, height);

    // 可視表示行の計算
    const firstVisualRow = Math.max(0, Math.floor(scrollTop / lineHeight));
    const visibleRowCount = Math.ceil((height - rulerHeight) / lineHeight) + 1;
    const lastVisualRow = Math.min(lineMap.getVisualLineCount() - 1, firstVisualRow + visibleRowCount);

    // テキスト領域のクリッピング
    const textAreaX = gutterWidth;
    const textAreaY = rulerHeight;
    const textAreaWidth = width - gutterWidth;
    const textAreaHeight = height - rulerHeight;

    // 2. 現在行ハイライト（本家 CBK=カーソル行背景色 / UND=カーソル行アンダーライン）
    const cursorVisual = lineMap.logicalToVisual(cursor);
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

    // 3. 選択範囲ハイライト描画
    if (selection) {
      ctx.save();
      ctx.fillStyle = theme.selectionColor;
      ctx.globalAlpha = 0.35;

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

          if (r === sVisual.visualLine) {
            startXCol = sVisual.visualColumn;
          }
          if (r === eVisual.visualLine) {
            endXCol = eVisual.visualColumn;
          }

          const rx = textAreaX + (startXCol * charWidth - scrollLeft);
          const rw = Math.max(4, (endXCol - startXCol) * charWidth);
          ctx.fillRect(rx, rowY, rw, lineHeight);
        }
      }
      ctx.restore();
    }

    // 3.5 検索マッチの常時ハイライト (サクラエディタの検索マーク)
    if (searchHighlight && searchHighlight.query) {
      ctx.save();
      ctx.fillStyle = '#ffff55';
      ctx.globalAlpha = 0.55;
      for (let r = firstVisualRow; r <= lastVisualRow; r++) {
        const span = lineMap.getSpan(r);
        if (!span) continue;
        const lineText = buffer.getLine(span.logicalLine);
        const sub = lineText.substring(span.startCharIndex, span.endCharIndex);
        const matches = SearchEngine.findAllInLine(sub, {
          query: searchHighlight.query,
          isRegex: searchHighlight.isRegex,
          matchCase: searchHighlight.matchCase,
          matchWholeWord: false,
        });
        const rowY = textAreaY + (r * lineHeight - scrollTop);
        for (const m of matches) {
          const vColStart = span.visualColumns[m.startCol] || 0;
          const vColEnd = span.visualColumns[m.endCol] || (vColStart + (m.endCol - m.startCol));
          const sx = textAreaX + (vColStart * charWidth - scrollLeft);
          const sw = Math.max(4, (vColEnd - vColStart) * charWidth);
          ctx.fillRect(sx, rowY, sw, lineHeight);
        }
      }
      ctx.restore();
    }

    // 4. テキスト & 構文ハイライト & 特殊記号描画
    ctx.save();
    ctx.beginPath();
    ctx.rect(textAreaX, textAreaY, textAreaWidth, textAreaHeight);
    ctx.clip(); // テキスト領域内のみ描画

    ctx.font = `${fontSize}px ${fontFamily}`;
    ctx.textBaseline = 'alphabetic';

    // 可視範囲内の論理行解析キャッシュ (折り返し行での重複解析を防ぎ、一貫したトークンを維持)
    const logicalTokensMap = new Map<number, Token[]>();

    for (let r = firstVisualRow; r <= lastVisualRow; r++) {
      const span = lineMap.getSpan(r);
      if (!span) continue;

      const rowY = textAreaY + (r * lineHeight - scrollTop);
      const logicalLine = span.logicalLine;
      const lineText = buffer.getLine(logicalLine);

      let logicalTokens = logicalTokensMap.get(logicalLine);
      if (!logicalTokens) {
        const inState = this.syntaxTracker.getInState(
          logicalLine,
          (idx) => buffer.getLine(idx),
          buffer.getLineCount(),
          syntaxRule
        );
        const res = SyntaxHighlighter.tokenizeLine(lineText, syntaxRule, inState);
        logicalTokens = res.tokens;
        logicalTokensMap.set(logicalLine, logicalTokens);
      }

      // この表示行スパン (span.startCharIndex 〜 span.endCharIndex) と交差するトークンを順次描画
      for (const token of logicalTokens) {
        if (token.end <= span.startCharIndex) continue;
        if (token.start >= span.endCharIndex) break;

        const overlapStart = Math.max(token.start, span.startCharIndex);
        const overlapEnd = Math.min(token.end, span.endCharIndex);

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

        // トークン専用背景色 (設定されている場合)
        if (
          tokenBg &&
          tokenBg.toLowerCase() !== theme.background.toLowerCase() &&
          tokenBg.toLowerCase() !== '#ffffef' &&
          tokenBg.toLowerCase() !== '#fffbf0'
        ) {
          const startLocal = overlapStart - span.startCharIndex;
          const endLocal = overlapEnd - span.startCharIndex;
          const tStartVCol = span.visualColumns[startLocal] || 0;
          const tEndVCol = span.visualColumns[endLocal] || (tStartVCol + (overlapEnd - overlapStart));
          const tx1 = textAreaX + (tStartVCol * charWidth - scrollLeft);
          const tx2 = textAreaX + (tEndVCol * charWidth - scrollLeft);
          ctx.fillStyle = tokenBg;
          ctx.fillRect(tx1, rowY, Math.max(1, tx2 - tx1), lineHeight);
        }

        ctx.font = `${isBold ? 'bold ' : ''}${fontSize}px ${fontFamily}`;
        ctx.fillStyle = tokenColor;
        const canBatchAscii = !isBold && !!metrics.isAsciiMonospace;

        for (let ci = overlapStart; ci < overlapEnd; ) {
          const code = lineText.charCodeAt(ci);
          const localIdx = ci - span.startCharIndex;
          const vCol = span.visualColumns[localIdx] || 0;
          const charX = textAreaX + (vCol * charWidth - scrollLeft);

          // 等幅フォントの連続ASCIIランを一括描画（1フレームあたりのfillText呼び出しを大幅に削減）
          if (
            canBatchAscii &&
            ((code >= 0x21 && code <= 0x7e) || (code === 0x20 && !showSymbols.halfSpace))
          ) {
            let runEnd = ci + 1;
            while (runEnd < overlapEnd) {
              const c2 = lineText.charCodeAt(runEnd);
              if ((c2 >= 0x21 && c2 <= 0x7e) || (c2 === 0x20 && !showSymbols.halfSpace)) {
                runEnd++;
              } else {
                break;
              }
            }
            ctx.fillStyle = tokenColor;
            ctx.fillText(lineText.slice(ci, runEnd), charX, rowY + baseline);
            ci = runEnd;
            continue;
          }

          const isSurrogate = (code >= 0xd800 && code <= 0xdbff) && (ci + 1 < lineText.length);
          const char = isSurrogate ? lineText.slice(ci, ci + 2) : lineText[ci];
          const charStep = isSurrogate ? 2 : 1;
          const nextVCol = span.visualColumns[localIdx + charStep] || (vCol + (isSurrogate ? 2 : 1));

          // 全角空白記号
          if (char === '\u3000' && showSymbols.fullSpace) {
            SymbolRenderer.drawFullWidthSpace(ctx, charX, rowY, fullCharWidth, lineHeight);
          }
          // 半角空白記号
          else if (char === ' ' && showSymbols.halfSpace) {
            SymbolRenderer.drawHalfWidthSpace(ctx, charX, rowY, charWidth, lineHeight);
          }
          // タブ記号
          else if (char === '\t' && showSymbols.tab) {
            const nextX = textAreaX + (nextVCol * charWidth - scrollLeft);
            SymbolRenderer.drawTab(ctx, charX, nextX, rowY, lineHeight);
          }
          // 通常文字（全角文字・太字トークン・サロゲートペア含む）
          else if (char !== ' ' && char !== '\t' && char !== '\u3000') {
            ctx.fillStyle = tokenColor;
            ctx.fillText(char, charX, rowY + baseline);
          }

          ci += charStep;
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

      // 改行記号 (論理行の最後の表示行の場合)
      if (span.endCharIndex >= lineText.length && showSymbols.lineEnd) {
        const lastVCol = span.visualColumns[span.visualColumns.length - 1] || 0;
        const lineEndX = textAreaX + (lastVCol * charWidth - scrollLeft);
        const ending = buffer.getLineEnding(span.logicalLine);
        SymbolRenderer.drawLineEnding(ctx, ending, lineEndX, rowY, charWidth, lineHeight);
      }
    }

    // 5. [EOF] マーク描画
    if (showSymbols.eof) {
      const totalVisualRows = lineMap.getVisualLineCount();
      const eofRow = totalVisualRows;
      const eofY = textAreaY + (eofRow * lineHeight - scrollTop);
      if (eofY < height) {
        SymbolRenderer.drawEof(ctx, textAreaX - scrollLeft, eofY, fontSize, lineHeight, width);
      }
    }

    // 6. IME未確定文字列（インライン変換）の描画
    if (imeComposition && imeComposition.text) {
      const cVisual = lineMap.logicalToVisual(cursor);
      const imeX = textAreaX + (cVisual.visualColumn * charWidth - scrollLeft);
      const imeY = textAreaY + (cVisual.visualLine * lineHeight - scrollTop);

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

    // 6.5 対括弧ハイライト描画 (Bracket Matching)
    if (matchingBracket) {
      const mbVisual = lineMap.logicalToVisual(matchingBracket);
      if (mbVisual.visualLine >= firstVisualRow && mbVisual.visualLine <= lastVisualRow) {
        const mbX = textAreaX + (mbVisual.visualColumn * charWidth - scrollLeft);
        const mbY = textAreaY + (mbVisual.visualLine * lineHeight - scrollTop);
        ctx.save();
        ctx.strokeStyle = '#3399ff';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(mbX - 0.5, mbY + 1.5, charWidth + 1, lineHeight - 3);
        ctx.restore();
      }
    }
    const curVisual = lineMap.logicalToVisual(cursor);
    const curX = textAreaX + (curVisual.visualColumn * charWidth - scrollLeft);
    const curY = textAreaY + (curVisual.visualLine * lineHeight - scrollTop);

    if (curY >= textAreaY - lineHeight && curY <= height) {
      ctx.fillStyle = theme.cursorColor;
      // 縦線キャレット（サクラエディタ標準）
      ctx.fillRect(Math.floor(curX), curY, 2, lineHeight);
    }

    ctx.restore(); // クリップ解除

    // 8. 左側 行番号エリア (Gutter) 描画
    if (windowSettings.showLineNumbers && gutterWidth > 0) {
      // サクラエディタ標準: 本文と同一のアイボリー背景（不自然な灰色の余白を完全解消）
      ctx.fillStyle = theme.gutterBackground || theme.background;
      ctx.fillRect(0, rulerHeight, gutterWidth, height - rulerHeight);

      // Gutter 右端の繊細なガイド境界線
      ctx.strokeStyle = '#e0dcd0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(gutterWidth - 0.5, rulerHeight);
      ctx.lineTo(gutterWidth - 0.5, height);
      ctx.stroke();

      ctx.font = `${fontSize * 0.9}px ${fontFamily}`;
      ctx.textAlign = 'right';

      for (let r = firstVisualRow; r <= lastVisualRow; r++) {
        const span = lineMap.getSpan(r);
        if (!span) continue;

        const rowY = textAreaY + (r * lineHeight - scrollTop);

        // 未保存変更マーク (サクラエディタ特有の緑縦ライン)
        if ((windowSettings.showModifiedGutter ?? true) && buffer.isLineModified(span.logicalLine)) {
          ctx.fillStyle = theme.gutterModifiedColor;
          ctx.fillRect(gutterWidth - 3, rowY, 2, lineHeight);
        }

        // DIFF 差分マーク (+:追加, -:削除, ~:変更)
        if (!span.isWrappedLine && diffMarks && diffMarks.has(span.logicalLine)) {
          const markType = diffMarks.get(span.logicalLine);
          ctx.save();
          if (markType === 'add') {
            ctx.fillStyle = '#16a34a';
            ctx.fillRect(2, rowY + 2, 9, lineHeight - 4);
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 9px monospace';
            ctx.fillText('+', 4, rowY + baseline);
          } else if (markType === 'del') {
            ctx.fillStyle = '#dc2626';
            ctx.fillRect(2, rowY + 2, 9, lineHeight - 4);
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 9px monospace';
            ctx.fillText('-', 5, rowY + baseline);
          } else {
            ctx.fillStyle = '#ca8a04';
            ctx.fillRect(2, rowY + 2, 9, lineHeight - 4);
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 9px monospace';
            ctx.fillText('~', 4, rowY + baseline);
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

        // 行番号 (サクラエディタ標準カラー)
        const lineNumToDisplay = windowSettings.lineNumberType === 'visual'
          ? (r + 1)
          : (span.logicalLine + 1);

        if (windowSettings.lineNumberType === 'visual' || !span.isWrappedLine) {
          ctx.fillStyle = theme.gutterTextColor;
          ctx.fillText(String(lineNumToDisplay), gutterWidth - 5, rowY + baseline);
        } else {
          ctx.fillStyle = '#a0a0a0';
          ctx.fillText('·', gutterWidth - 6, rowY + baseline);
        }
      }
      ctx.textAlign = 'left';
    }

    // 9. 上部 桁ルーラー (Ruler) 描画
    if (windowSettings.showRuler && rulerHeight > 0) {
      this.renderRuler(metrics, viewport, wrapColumn);
    }
  }

  /**
   * サクラエディタ特有の桁ルーラー描画 (青線・ドット目盛り・0..1..2..3再現)
   */
  private renderRuler(metrics: FontMetricsInfo, viewport: ViewportState, wrapColumn: number): void {
    const { ctx, theme, gutterWidth, rulerHeight } = this;
    const { width, scrollLeft } = viewport;
    const { charWidth } = metrics;

    // ルーラー背景 (本文と同一のアイボリー背景)
    ctx.fillStyle = theme.rulerBackground || theme.background;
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

    ctx.font = '9px "MS UI Gothic", monospace, sans-serif';
    ctx.fillStyle = theme.rulerTextColor;
    ctx.strokeStyle = '#606060';
    ctx.lineWidth = 1;

    const startCol = Math.max(1, Math.floor(scrollLeft / charWidth));
    const endCol = startCol + Math.ceil((width - gutterWidth) / charWidth) + 5;

    for (let c = startCol; c <= endCol; c++) {
      const colX = gutterWidth + (c * charWidth - scrollLeft);

      if (c % 10 === 0) {
        // 10桁ごとの目盛り線と数字 (1, 2, 3, ... 9, 10, 11, 12) ※ 0桁目は表示しない
        ctx.beginPath();
        ctx.moveTo(colX - charWidth / 2 + 0.5, rulerHeight - 5);
        ctx.lineTo(colX - charWidth / 2 + 0.5, rulerHeight - 1);
        ctx.stroke();

        const numText = String(c / 10);
        ctx.fillText(numText, colX - charWidth / 2 - (numText.length > 1 ? 4 : 2), rulerHeight - 8);
      } else if (c % 2 === 0) {
        // 2文字ごとのドット目盛り (1..2..3.. の間の4つのドット)
        ctx.fillStyle = '#606060';
        ctx.fillRect(colX - charWidth / 2, rulerHeight - 5, 1.2, 1.2);
      }
    }

    // 折り返し桁の赤い下三角マーカー (▼)
    if (wrapColumn > 0) {
      const wrapX = gutterWidth + (wrapColumn * charWidth - scrollLeft);
      ctx.fillStyle = theme.rulerMarkerColor;
      ctx.beginPath();
      ctx.moveTo(wrapX - 4, 1);
      ctx.lineTo(wrapX + 4, 1);
      ctx.lineTo(wrapX, 7);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }
}
