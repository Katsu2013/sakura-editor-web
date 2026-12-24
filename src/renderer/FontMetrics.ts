export interface FontMetricsInfo {
  fontFamily: string;
  fontSize: number;
  charWidth: number;      // 半角1文字あたりの横幅 (px)
  fullCharWidth: number;  // 全角1文字あたりの横幅 (px) = charWidth * 2
  lineHeight: number;     // 1行の高さ (px)
  baseline: number;       // ベースライン位置 (px)
}

export class FontMetrics {
  /**
   * 単一フォント名 (例: 'ＭＳ ゴシック', 'BIZ UDGothic', 'Consolas') を
   * Canvas 描画用の安全な CSS font-family へ変換する
   */
  public static toCssFontFamily(fontFamily: string = 'ＭＳ ゴシック'): string {
    const trimmed = (fontFamily || '').trim();
    if (!trimmed) return '"ＭＳ ゴシック", monospace';
    if (trimmed.includes(',')) return trimmed;
    const unquoted = trimmed.replace(/^["']|["']$/g, '');
    if (/^(monospace|sans-serif|serif)$/i.test(unquoted)) return unquoted;
    return `"${unquoted.replace(/"/g, '')}", monospace`;
  }

  public static getMetrics(fontFamily: string = 'ＭＳ ゴシック', fontSize: number = 14): FontMetricsInfo {
    const cssFontFamily = FontMetrics.toCssFontFamily(fontFamily);
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return {
        fontFamily: cssFontFamily,
        fontSize,
        charWidth: fontSize * 0.6,
        fullCharWidth: fontSize * 1.2,
        lineHeight: Math.round(fontSize * 1.4),
        baseline: Math.round(fontSize * 1.1),
      };
    }

    ctx.font = `${fontSize}px ${cssFontFamily}`;
    // 半角 'M' の幅を基準に測定
    const halfMeasure = ctx.measureText('M');
    // 全角 'あ' の幅を基準に測定
    const fullMeasure = ctx.measureText('あ');

    // ピクセル単位で綺麗にグリッドが揃うよう丸める（必要に応じてMath.roundまたはMath.floor）
    const charWidth = halfMeasure.width;
    const fullCharWidth = fullMeasure.width > charWidth * 1.8 ? fullMeasure.width : charWidth * 2;
    const lineHeight = Math.round(fontSize * 1.45);
    const baseline = Math.round(fontSize * 1.1);

    const metrics: FontMetricsInfo = {
      fontFamily: cssFontFamily,
      fontSize,
      charWidth,
      fullCharWidth,
      lineHeight,
      baseline,
    };

    return metrics;
  }
}
