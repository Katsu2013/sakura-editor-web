export interface VisualLineSpan {
  logicalLine: number;
  startCharIndex: number;
  endCharIndex: number;
  visualColumnStart: number;
  visualColumns: number[]; // 各文字の開始visualColumn（半角単位）
  isWrappedLine: boolean; // 2行目以降の折り返し行かどうか
}

export interface KinsokuConfig {
  enableKinsoku?: boolean;
  enableWordWrap?: boolean;
  enableHeadKinsoku?: boolean;
  enableTailKinsoku?: boolean;
  enableHanging?: boolean;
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
    const headKinsoku = kinsoku?.headKinsoku || DEFAULT_HEAD_KINSOKU;
    const tailKinsoku = kinsoku?.tailKinsoku || DEFAULT_TAIL_KINSOKU;
    const hangingPunct = kinsoku?.hangingPunctuation || HANGING_PUNCTUATION;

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

    let charIdx = 0;
    while (charIdx < text.length) {
      const code = text.charCodeAt(charIdx);
      const isSurrogate = code >= 0xd800 && code <= 0xdbff && charIdx + 1 < text.length;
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
            currentVisualCol += w;
            wrapIdx = charIdx + charStep;
            charIdx += charStep; // 句読点を消費
          }
          // 2. 行頭禁則: 次行の先頭文字 ch が行頭禁則文字の場合、1文字前で折り返す
          else if (enableHeadKinsoku && wrapIdx > currentSpanStart + 1 && headKinsoku.includes(ch)) {
            const prevIsSurrogate =
              wrapIdx >= 2 &&
              text.charCodeAt(wrapIdx - 2) >= 0xd800 &&
              text.charCodeAt(wrapIdx - 2) <= 0xdbff;
            const stepBack = prevIsSurrogate ? 2 : 1;
            wrapIdx = wrapIdx - stepBack;
            let poppedCol = currentVisualCol;
            for (let k = 0; k < stepBack; k++) {
              const v = visualColsForSpan.pop();
              if (v !== undefined) poppedCol = v;
            }
            currentVisualCol = poppedCol;
            charIdx -= stepBack;
          }
          // 3. 行末禁則: 行末となる直前文字が開き括弧等の場合、さらに1文字前で折り返す
          else if (enableTailKinsoku && wrapIdx > currentSpanStart + 1) {
            const prevChar = text[wrapIdx - 1];
            if (tailKinsoku.includes(prevChar)) {
              const prevIsSurrogate =
                wrapIdx >= 2 &&
                text.charCodeAt(wrapIdx - 2) >= 0xd800 &&
                text.charCodeAt(wrapIdx - 2) <= 0xdbff;
              const stepBack = prevIsSurrogate ? 2 : 1;
              wrapIdx = wrapIdx - stepBack;
              let poppedCol = currentVisualCol;
              for (let k = 0; k < stepBack; k++) {
                const v = visualColsForSpan.pop();
                if (v !== undefined) poppedCol = v;
              }
              currentVisualCol = poppedCol;
              charIdx -= stepBack;
            }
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
