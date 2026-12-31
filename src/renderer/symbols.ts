import type { LineEnding } from '../core/buffer/types';

export interface SymbolColorConfig {
  fullSpaceColor: string; // 全角空白の色 (本家標準: #c0c0c0)
  halfSpaceColor: string; // 半角空白の色 (本家標準: #c0c0c0)
  tabColor: string;       // タブ記号の色 (本家標準: #808080)
  lineEndColor: string;   // 改行記号の色 (本家標準: #0080ff)
  wrapMarkerColor: string;// 折り返し記号の色 (本家標準: #ff00ff)
  eofColor: string;       // EOF文字色 (本家標準: #00ffff)
  eofBgColor: string;     // EOF背景色 (本家標準: #000000)
}

export const defaultSymbolColors: SymbolColorConfig = {
  fullSpaceColor: '#c0c0c0',
  halfSpaceColor: '#c0c0c0',
  tabColor: '#808080',
  lineEndColor: '#0080ff',
  wrapMarkerColor: '#ff00ff',
  eofColor: '#00ffff',
  eofBgColor: '#000000',
};

export class SymbolRenderer {
  /**
   * 全角空白の「四角記号 (□)」を描画
   */
  public static drawFullWidthSpace(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    fullCharWidth: number,
    lineHeight: number,
    color: string = defaultSymbolColors.fullSpaceColor
  ): void {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;

    const padX = fullCharWidth * 0.15;
    const padY = lineHeight * 0.22;
    const w = fullCharWidth - padX * 2;
    const h = lineHeight - padY * 2;

    ctx.strokeRect(Math.floor(x + padX) + 0.5, Math.floor(y + padY) + 0.5, Math.floor(w), Math.floor(h));
    ctx.restore();
  }

  /**
   * 半角空白の記号を描画 (薄い中黒または下線)
   */
  public static drawHalfWidthSpace(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    charWidth: number,
    lineHeight: number,
    color: string = defaultSymbolColors.halfSpaceColor
  ): void {
    ctx.save();
    ctx.fillStyle = color;
    // 小さな中黒
    const cx = x + charWidth / 2;
    const cy = y + lineHeight / 2;
    ctx.fillRect(Math.floor(cx) - 0.5, Math.floor(cy) - 0.5, 1.5, 1.5);
    ctx.restore();
  }

  /**
   * タブ文字記号（右矢印 ───> またはカスタム表示文字列）を描画
   */
  public static drawTab(
    ctx: CanvasRenderingContext2D,
    startX: number,
    endX: number,
    y: number,
    lineHeight: number,
    color: string = defaultSymbolColors.tabColor,
    tabViewString?: string
  ): void {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 1;

    const trimmedCustom = tabViewString ? tabViewString.trimEnd() : '';
    const trimmedBoth = trimmedCustom.trim();
    if (trimmedBoth.length > 0 && trimmedBoth !== '→') {
      const clipWidth = Math.max(1, endX - startX);
      ctx.beginPath();
      ctx.rect(Math.floor(startX), Math.floor(y), Math.ceil(clipWidth), Math.ceil(lineHeight));
      ctx.clip();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(trimmedCustom, Math.floor(startX + 1), Math.floor(y + lineHeight * 0.78));
      ctx.restore();
      return;
    }

    const midY = Math.floor(y + lineHeight / 2) + 0.5;
    const fromX = Math.floor(startX + 2);
    const toX = Math.floor(endX - 3);

    if (toX > fromX) {
      // 水平線
      ctx.beginPath();
      ctx.moveTo(fromX, midY);
      ctx.lineTo(toX, midY);
      ctx.stroke();

      // 矢印の先端 (>)
      const arrowSize = 3;
      ctx.beginPath();
      ctx.moveTo(toX - arrowSize, midY - arrowSize);
      ctx.lineTo(toX, midY);
      ctx.lineTo(toX - arrowSize, midY + arrowSize);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * 制御文字 (0x00..0x1F (\t 除く), 0x7F) の可視記号を描画
   */
  public static drawControlChar(
    ctx: CanvasRenderingContext2D,
    code: number,
    x: number,
    y: number,
    charWidth: number,
    lineHeight: number,
    color: string = '#ff8000'
  ): void {
    ctx.save();
    const boxX = Math.floor(x + 0.5) + 0.5;
    const boxY = Math.floor(y + Math.max(1, lineHeight * 0.14)) + 0.5;
    const boxW = Math.max(4, Math.floor(charWidth - 2));
    const boxH = Math.max(6, Math.floor(lineHeight * 0.72));

    // 枠線 (控えめなボックス)
    ctx.strokeStyle = color;
    ctx.lineWidth = 0.8;
    ctx.globalAlpha = 0.65;
    ctx.strokeRect(boxX, boxY, boxW, boxH);

    // 内部グリフ (0x00..0x1F -> '@'..'_' / 0x7F -> '?'、極小幅時は中黒 '·')
    ctx.globalAlpha = 1;
    ctx.fillStyle = color;
    const label =
      charWidth < 6
        ? '·'
        : code === 0x7f
          ? '?'
          : code >= 0x00 && code <= 0x1f
            ? String.fromCharCode(code + 0x40)
            : '·';
    const glyphSize = Math.max(7, Math.floor(Math.min(charWidth * 0.9, lineHeight * 0.56)));
    ctx.font = `${glyphSize}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + charWidth / 2, y + lineHeight / 2 + 0.5);
    ctx.restore();
  }

  /**
   * 改行コード記号（CRLF, LF, CR）を描画
   * サクラエディタ特有のアイコニックな矢印
   */
  public static drawLineEnding(
    ctx: CanvasRenderingContext2D,
    ending: LineEnding,
    x: number,
    y: number,
    charWidth: number,
    lineHeight: number,
    color: string = defaultSymbolColors.lineEndColor
  ): void {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 1.2;

    const topY = Math.floor(y + lineHeight * 0.25) + 0.5;
    const botY = Math.floor(y + lineHeight * 0.75) + 0.5;
    const midY = Math.floor(y + lineHeight * 0.5) + 0.5;
    const startX = Math.floor(x + charWidth * 0.8) + 0.5;
    const endX = Math.floor(x + charWidth * 0.15) + 0.5;

    ctx.beginPath();

    if (ending === 'CRLF') {
      // 下に降りて左へ曲がる矢印 (↵)
      ctx.moveTo(startX, topY);
      ctx.lineTo(startX, botY);
      ctx.lineTo(endX, botY);
      ctx.stroke();

      // 先端
      ctx.beginPath();
      ctx.moveTo(endX + 3, botY - 3);
      ctx.lineTo(endX, botY);
      ctx.lineTo(endX + 3, botY + 3);
      ctx.stroke();
    } else if (ending === 'LF') {
      // 真下向き矢印 (↓)
      const midX = Math.floor(x + charWidth * 0.5) + 0.5;
      ctx.moveTo(midX, topY);
      ctx.lineTo(midX, botY);
      ctx.stroke();

      // 先端
      ctx.beginPath();
      ctx.moveTo(midX - 3, botY - 3);
      ctx.lineTo(midX, botY);
      ctx.lineTo(midX + 3, botY - 3);
      ctx.stroke();
    } else if (ending === 'NEL' || ending === 'PS' || ending === 'LS') {
      // Unicode 拡張改行コード記号 (NEL / PS / LS)
      const label = ending;
      const badgeSize = Math.max(7, Math.floor(Math.min(charWidth * 1.1, lineHeight * 0.56)));
      ctx.font = `bold ${badgeSize}px monospace`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, Math.floor(x + 1), Math.floor(y + lineHeight * 0.52));
    } else {
      // CR: 左向き矢印 (←)
      ctx.moveTo(startX, midY);
      ctx.lineTo(endX, midY);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(endX + 3, midY - 3);
      ctx.lineTo(endX, midY);
      ctx.lineTo(endX + 3, midY + 3);
      ctx.stroke();
    }

    ctx.restore();
  }

  /**
   * 折り返し記号 (RAP: 本家標準マゼンタ色下折れ矢印) を描画
   */
  public static drawWrapMarker(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    charWidth: number,
    lineHeight: number,
    color: string = defaultSymbolColors.wrapMarkerColor
  ): void {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.1;

    const topY = Math.floor(y + lineHeight * 0.28) + 0.5;
    const botY = Math.floor(y + lineHeight * 0.72) + 0.5;
    const rightX = Math.floor(x + charWidth * 0.75) + 0.5;
    const leftX = Math.floor(x + charWidth * 0.18) + 0.5;

    ctx.beginPath();
    ctx.moveTo(rightX, topY);
    ctx.lineTo(rightX, botY);
    ctx.lineTo(leftX, botY);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(leftX + 2.5, botY - 2.5);
    ctx.lineTo(leftX, botY);
    ctx.lineTo(leftX + 2.5, botY + 2.5);
    ctx.stroke();

    ctx.restore();
  }

  /**
   * [EOF] 記号を描画 (本家サクラエディタ Ver. 2.4.3.7173 準拠: C[EOF] 文字色 #00ffff / 背景色 #000000)
   * 最終行テキスト末尾の直後にコンパクトに描画し、本家に存在しない右端までの青実線は描かない
   */
  public static drawEof(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    fontSize: number,
    lineHeight: number,
    fgColor: string = defaultSymbolColors.eofColor,
    bgColor: string = defaultSymbolColors.eofBgColor,
    bold: boolean = false
  ): void {
    ctx.save();
    const text = '[EOF]';
    const eofFontSize = Math.max(9, Math.floor(fontSize * 0.85));
    ctx.font = `${bold ? 'bold ' : ''}${eofFontSize}px "ＭＳ ゴシック", "MS Gothic", monospace`;
    const metricsWidth = ctx.measureText(text).width;
    const boxWidth = Math.ceil(metricsWidth) + 4;
    const boxHeight = Math.max(11, lineHeight - 2);
    const boxY = Math.floor(y + 1);

    // 1. 背景ボックス (本家標準: 黒 #000000)
    ctx.fillStyle = bgColor;
    ctx.fillRect(Math.floor(x), boxY, boxWidth, boxHeight);

    // 2. [EOF] 文字 (本家標準: シアン #00ffff)
    ctx.fillStyle = fgColor;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(text, Math.floor(x + 2), Math.floor(y + lineHeight * 0.76));

    ctx.restore();
  }
}
