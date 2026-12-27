export interface VisualLineSpan {
  logicalLine: number;
  startCharIndex: number;
  endCharIndex: number;
  visualColumnStart: number;
  visualColumns: number[]; // 各文字の開始visualColumn（半角単位）。非折り返し時は遅延生成のため空配列の場合あり
  /** P31: visualColumns が遅延生成（空配列）の場合の表示末尾桁 */
  endVisualColumn?: number;
  isWrappedLine: boolean; // 2行目以降の折り返し行かどうか
}

export interface KinsokuConfig {
  enableKinsoku?: boolean;
  enableWordWrap?: boolean;
  enableHeadKinsoku?: boolean;
  enableTailKinsoku?: boolean;
  enableHanging?: boolean;
  enableKinsokuRet?: boolean;
  enableKinsokuHide?: boolean;
  headKinsoku?: string;
  tailKinsoku?: string;
  hangingPunctuation?: string;
}

export interface WrapConfig {
  wrapMode: 'none' | 'column' | 'window';
  wrapColumn: number; // 例: 80, 120
  tabSize: number;    // 例: 4, 8
  kinsoku?: KinsokuConfig;
}

const DEFAULT_HEAD_KINSOKU = '、。，．)）]｝」』】〕’”）ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶー・：；？！';
const DEFAULT_TAIL_KINSOKU = '(（[｛「『【〔‘“';
const HANGING_PUNCTUATION = '、。，．';

/**
 * East Asian Width 計算
 * 半角=1, 全角=2
 */
export function getCharWidth(char: string, currentVisualCol: number, tabSize: number): number {
  if (char === '\t') {
    // タブ文字: 次のタブストップまでの桁数
    return tabSize - (currentVisualCol % tabSize);
  }

  const code = char.codePointAt(0) || 0;

  // ゼロ幅結合文字・異体字セレクタ・ゼロ幅スペース等 (幅=0)
  if (
    (code >= 0x0300 && code <= 0x036f) ||
    (code >= 0x1ab0 && code <= 0x1aff) ||
    (code >= 0x1dc0 && code <= 0x1dff) ||
    (code >= 0x20d0 && code <= 0x20ff) ||
    (code >= 0xfe00 && code <= 0xfe0f) ||
    (code >= 0xfe20 && code <= 0xfe2f) ||
    (code >= 0x200b && code <= 0x200d) ||
    code === 0xfeff ||
    (code >= 0xe0100 && code <= 0xe01ef)
  ) {
    return 0;
  }

  // サロゲートペア（絵文字、異体字、JIS第3/第4水準漢字などの補助多言語面 U+10000以上）
  if (code > 0xffff) {
    return 2;
  }

  // 半角カナ (U+FF61 - U+FF9F)
  if (code >= 0xff61 && code <= 0xff9f) {
    return 1;
  }

  // ASCII
  if (code >= 0x20 && code <= 0x7e) {
    return 1;
  }

  // 制御文字
  if (code < 0x20) {
    return 1;
  }

  // 全角文字 (CJK Unified Ideographs, Hiragana, Katakana, Fullwidth Forms, etc.)
  return 2;
}

export class LayoutEngine {
  private wrapConfig: WrapConfig;

  constructor(wrapConfig: WrapConfig = { wrapMode: 'column', wrapColumn: 80, tabSize: 4 }) {
    this.wrapConfig = wrapConfig;
  }

  public setConfig(config: Partial<WrapConfig>): void {
    this.wrapConfig = { ...this.wrapConfig, ...config };
  }

  public getConfig(): WrapConfig {
    return this.wrapConfig;
  }

  /**
   * P31: 配列確保なしで 1 行の合計表示桁幅（半角換算）を高速計測する
   */
  public measureLineWidth(text: string, tabSize: number = this.wrapConfig.tabSize): number {
    let col = 0;
    const len = text.length;
    for (let i = 0; i < len; ) {
      const code = text.charCodeAt(i);
      const isSurr =
        code >= 0xd800 &&
        code <= 0xdbff &&
        i + 1 < len &&
        text.charCodeAt(i + 1) >= 0xdc00 &&
        text.charCodeAt(i + 1) <= 0xdfff;
      const step = isSurr ? 2 : 1;
      const ch = isSurr ? text.slice(i, i + 2) : text[i];
      col += getCharWidth(ch, col, tabSize);
      i += step;
    }
    return col;
  }

  /**
   * P31: 単一スパンの visualColumns 配列をオンデマンドで算出する
   */
  public computeSpanVisualColumns(
    text: string,
    startCharIndex: number,
    endCharIndex: number,
    tabSize: number = this.wrapConfig.tabSize
  ): number[] {
    const end = Math.min(text.length, endCharIndex);
    const start = Math.max(0, Math.min(startCharIndex, end));
    const spanLen = end - start;
    const cols = new Array<number>(spanLen + 1);
    let col = 0;
    let i = start;
    while (i < end) {
      const code = text.charCodeAt(i);
      const isSurr =
        code >= 0xd800 &&
        code <= 0xdbff &&
        i + 1 < end &&
        text.charCodeAt(i + 1) >= 0xdc00 &&
        text.charCodeAt(i + 1) <= 0xdfff;
      const step = isSurr ? 2 : 1;
      const ch = isSurr ? text.slice(i, i + 2) : text[i];
      const w = getCharWidth(ch, col, tabSize);
      cols[i - start] = col;
      if (isSurr) {
        // layoutLogicalLine と同様にサロゲートペア2つ目のコードユニットは col + w を記録
        cols[i - start + 1] = col + w;
      }
      col += w;
      i += step;
    }
    cols[spanLen] = col;
    return cols;
  }

  /**
   * 1つの論理行を折り返し計算し、表示行（VisualLineSpan）のリストを生成する
   */
  public layoutLogicalLine(logicalLineIdx: number, text: string, windowColumns: number = 80): VisualLineSpan[] {
    const { wrapMode, wrapColumn, tabSize, kinsoku } = this.wrapConfig;
    const maxCols = wrapMode === 'none'
      ? Infinity
      : wrapMode === 'window'
        ? Math.max(10, windowColumns)
        : Math.max(10, wrapColumn);

    const enableKinsoku = kinsoku?.enableKinsoku !== false;
    const enableWordWrap = kinsoku?.enableWordWrap === true;
    const enableHeadKinsoku = kinsoku?.enableHeadKinsoku !== undefined ? kinsoku.enableHeadKinsoku : enableKinsoku;
    const enableTailKinsoku = kinsoku?.enableTailKinsoku !== undefined ? kinsoku.enableTailKinsoku : enableKinsoku;
    const enableHanging = kinsoku?.enableHanging !== undefined ? kinsoku.enableHanging : enableKinsoku;
    const headKinsoku = kinsoku?.headKinsoku ?? DEFAULT_HEAD_KINSOKU;
    const tailKinsoku = kinsoku?.tailKinsoku ?? DEFAULT_TAIL_KINSOKU;
    const hangingPunct = kinsoku?.hangingPunctuation ?? HANGING_PUNCTUATION;

    if (text.length === 0) {
      return [{
        logicalLine: logicalLineIdx,
        startCharIndex: 0,
        endCharIndex: 0,
        visualColumnStart: 0,
        visualColumns: [0],
        isWrappedLine: false,
      }];
    }

    const spans: VisualLineSpan[] = [];
    let currentSpanStart = 0;
    let currentVisualCol = 0;
    let visualColsForSpan: number[] = [];
    let isWrapped = false;

    const getPrevStep = (idx: number): number => {
      if (idx >= 2) {
        const hi = text.charCodeAt(idx - 2);
        const lo = text.charCodeAt(idx - 1);
        if (hi >= 0xd800 && hi <= 0xdbff && lo >= 0xdc00 && lo <= 0xdfff) {
          return 2;
        }
      }
      return 1;
    };

    let charIdx = 0;
    while (charIdx < text.length) {
      const code = text.charCodeAt(charIdx);
      const isSurrogate =
        code >= 0xd800 &&
        code <= 0xdbff &&
        charIdx + 1 < text.length &&
        text.charCodeAt(charIdx + 1) >= 0xdc00 &&
        text.charCodeAt(charIdx + 1) <= 0xdfff;
      const charStep = isSurrogate ? 2 : 1;
      const ch = isSurrogate ? text.slice(charIdx, charIdx + 2) : text[charIdx];
      const w = getCharWidth(ch, currentVisualCol, tabSize);

      // 折り返し判定: 現在の桁 + 文字幅 > 最大桁数 の場合
      if (currentVisualCol + w > maxCols && visualColsForSpan.length > 0) {
        let wrapIdx = charIdx;

        // 英文ワードラップ (Word Wrap): 英数字単語の途中で折り返す場合、単語先頭で改行
        if (enableWordWrap && maxCols !== Infinity && /[A-Za-z0-9_']/.test(ch)) {
          let wordStart = wrapIdx;
          while (wordStart > currentSpanStart && /[A-Za-z0-9_']/.test(text[wordStart - 1])) {
            wordStart--;
          }
          if (wordStart > currentSpanStart) {
            const backSteps = wrapIdx - wordStart;
            wrapIdx = wordStart;
            let poppedCol = currentVisualCol;
            for (let k = 0; k < backSteps; k++) {
              const v = visualColsForSpan.pop();
              if (v !== undefined) poppedCol = v;
            }
            currentVisualCol = poppedCol;
            charIdx = wordStart;
          }
        }

        // 禁則処理 (Kinsoku Shori)
        if ((enableHeadKinsoku || enableTailKinsoku || enableHanging) && maxCols !== Infinity && wrapIdx === charIdx) {
          // 1. 句読点ぶら下げ: 句読点自体が行末直後であれば現在の行末に含める
          if (enableHanging && hangingPunct.includes(ch) && currentVisualCol <= maxCols) {
            visualColsForSpan.push(currentVisualCol);
            if (isSurrogate) {
              visualColsForSpan.push(currentVisualCol + w);
            }
            currentVisualCol += w;
            wrapIdx = charIdx + charStep;
            charIdx += charStep; // 句読点を消費
          }
          // 2. 行頭禁則: 次行の先頭文字 ch が行頭禁則文字の場合、1文字前で折り返す
          else if (enableHeadKinsoku && wrapIdx > currentSpanStart + 1 && headKinsoku.includes(ch)) {
            const stepBack = getPrevStep(wrapIdx);
            wrapIdx = wrapIdx - stepBack;
            let poppedCol = currentVisualCol;
            for (let k = 0; k < stepBack; k++) {
              const v = visualColsForSpan.pop();
              if (v !== undefined) poppedCol = v;
            }
            currentVisualCol = poppedCol;
            charIdx -= stepBack;
          }
          // 3. 行末禁則: 行末となる直前文字が開き括弧等の場合、連続する開き括弧を含めて手前で折り返す
          else if (enableTailKinsoku && wrapIdx > currentSpanStart + 1) {
            let nextWrapIdx = wrapIdx;
            while (nextWrapIdx > currentSpanStart + 1) {
              const stepBack = getPrevStep(nextWrapIdx);
              const prevChar =
                stepBack === 2
                  ? text.slice(nextWrapIdx - 2, nextWrapIdx)
                  : text[nextWrapIdx - 1];
              if (!tailKinsoku.includes(prevChar)) break;
              if (nextWrapIdx - stepBack < currentSpanStart + 1) break;
              nextWrapIdx -= stepBack;
              let poppedCol = currentVisualCol;
              for (let k = 0; k < stepBack; k++) {
                const v = visualColsForSpan.pop();
                if (v !== undefined) poppedCol = v;
              }
              currentVisualCol = poppedCol;
            }
            wrapIdx = nextWrapIdx;
            charIdx = nextWrapIdx;
          }
        }

        // 折り返し確定
        visualColsForSpan.push(currentVisualCol); // 終端位置
        spans.push({
          logicalLine: logicalLineIdx,
          startCharIndex: currentSpanStart,
          endCharIndex: wrapIdx,
          visualColumnStart: 0,
          visualColumns: visualColsForSpan,
          isWrappedLine: isWrapped,
        });

        currentSpanStart = wrapIdx;
        currentVisualCol = 0;
        visualColsForSpan = [];
        isWrapped = true;
        continue;
      }

      visualColsForSpan.push(currentVisualCol);
      if (isSurrogate) {
        // サロゲートペアの2つ目のコードユニットにも整合するカラム位置を記録
        visualColsForSpan.push(currentVisualCol + w);
      }
      currentVisualCol += w;
      charIdx += charStep;
    }

    // 残りのスパン
    visualColsForSpan.push(currentVisualCol);
    spans.push({
      logicalLine: logicalLineIdx,
      startCharIndex: currentSpanStart,
      endCharIndex: text.length,
      visualColumnStart: 0,
      visualColumns: visualColsForSpan,
      isWrappedLine: isWrapped,
    });

    return spans;
  }
}
