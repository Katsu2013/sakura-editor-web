/**
 * サクラエディタ互換 文字種変換・テキスト整形エンジン
 */
import { getCharWidth } from '../layout/LayoutEngine';
import type { TextBuffer } from '../buffer/TextBuffer';
import type { SelectionRange } from '../buffer/types';

export interface LineTransformOptions {
  /** true の場合、未選択（または空選択）時は何も変更しない */
  requireSelection?: boolean;
}

export interface LineTransformResult {
  changed: boolean;
  startLine: number;
  endLine: number;
  removedLineCount: number;
  insertedLineCount: number;
  newSelection: SelectionRange | null;
}

const ZEN_TO_HAN_KANA_MAP: Record<string, string> = {
  'ア': 'ｱ', 'イ': 'ｲ', 'ウ': 'ｳ', 'エ': 'ｴ', 'オ': 'ｵ',
  'カ': 'ｶ', 'キ': 'ｷ', 'ク': 'ｸ', 'ケ': 'ｹ', 'コ': 'ｺ',
  'サ': 'ｻ', 'シ': 'ｼ', 'ス': 'ｽ', 'セ': 'ｾ', 'ソ': 'ｿ',
  'タ': 'ﾀ', 'チ': 'ﾁ', 'ツ': 'ﾂ', 'テ': 'ﾃ', 'ト': 'ﾄ',
  'ナ': 'ﾅ', 'ニ': 'ﾆ', 'ヌ': 'ﾇ', 'ネ': 'ﾈ', 'ノ': 'ﾉ',
  'ハ': 'ﾊ', 'ヒ': 'ﾋ', 'フ': 'ﾌ', 'ヘ': 'ﾍ', 'ホ': 'ﾎ',
  'マ': 'ﾏ', 'ミ': 'ﾐ', 'ム': 'ﾑ', 'メ': 'ﾒ', 'モ': 'ﾓ',
  'ヤ': 'ﾔ', 'ユ': 'ﾕ', 'ヨ': 'ﾖ',
  'ラ': 'ﾗ', 'リ': 'ﾘ', 'ル': 'ﾙ', 'レ': 'ﾚ', 'ロ': 'ﾛ',
  'ワ': 'ﾜ', 'ヲ': 'ｦ', 'ン': 'ﾝ',
  'ァ': 'ｧ', 'ィ': 'ｨ', 'ゥ': 'ｩ', 'ェ': 'ｪ', 'ォ': 'ｫ',
  'ッ': 'ｯ', 'ャ': 'ｬ', 'ュ': 'ｭ', 'ョ': 'ｮ',
  'ガ': 'ｶﾞ', 'ギ': 'ｷﾞ', 'グ': 'ｸﾞ', 'ゲ': 'ｹﾞ', 'ゴ': 'ｺﾞ',
  'ザ': 'ｻﾞ', 'ジ': 'ｼﾞ', 'ズ': 'ｽﾞ', 'ゼ': 'ｾﾞ', 'ゾ': 'ｿﾞ',
  'ダ': 'ﾀﾞ', 'ヂ': 'ﾁﾞ', 'ヅ': 'ﾂﾞ', 'デ': 'ﾃﾞ', 'ド': 'ﾄﾞ',
  'バ': 'ﾊﾞ', 'ビ': 'ﾋﾞ', 'ブ': 'ﾌﾞ', 'ベ': 'ﾍﾞ', 'ボ': 'ﾎﾞ',
  'パ': 'ﾊﾟ', 'ピ': 'ﾋﾟ', 'プ': 'ﾌﾟ', 'ペ': 'ﾍﾟ', 'ポ': 'ﾎﾟ',
  'ヴ': 'ｳﾞ', 'ー': 'ｰ', '・': '･', '「': '｢', '」': '｣',
  '。': '｡', '、': '､', '゛': 'ﾞ', '゜': 'ﾟ',
};

const HAN_DAKUTEN_MAP: Record<string, string> = {
  'ｶ': 'ガ', 'ｷ': 'ギ', 'ｸ': 'グ', 'ｹ': 'ゲ', 'ｺ': 'ゴ',
  'ｻ': 'ザ', 'ｼ': 'ジ', 'ｽ': 'ズ', 'ｾ': 'ゼ', 'ｿ': 'ゾ',
  'ﾀ': 'ダ', 'ﾁ': 'ヂ', 'ﾂ': 'ヅ', 'ﾃ': 'デ', 'ﾄ': 'ド',
  'ﾊ': 'バ', 'ﾋ': 'ビ', 'ﾌ': 'ブ', 'ﾍ': 'ベ', 'ﾎ': 'ボ',
  'ｳ': 'ヴ',
};

const HAN_HANDAKUTEN_MAP: Record<string, string> = {
  'ﾊ': 'パ', 'ﾋ': 'ピ', 'ﾌ': 'プ', 'ﾍ': 'ペ', 'ﾎ': 'ポ',
};

const HAN_TO_ZEN_KANA_MAP: Record<string, string> = {
  'ｱ': 'ア', 'ｲ': 'イ', 'ｳ': 'ウ', 'ｴ': 'エ', 'ｵ': 'オ',
  'ｶ': 'カ', 'ｷ': 'キ', 'ｸ': 'ク', 'ｹ': 'ケ', 'ｺ': 'コ',
  'ｻ': 'サ', 'ｼ': 'シ', 'ｽ': 'ス', 'ｾ': 'セ', 'ｿ': 'ソ',
  'ﾀ': 'タ', 'ﾁ': 'チ', 'ﾂ': 'ツ', 'ﾃ': 'テ', 'ﾄ': 'ト',
  'ﾅ': 'ナ', 'ﾆ': 'ニ', 'ﾇ': 'ヌ', 'ﾈ': 'ネ', 'ﾉ': 'ノ',
  'ﾊ': 'ハ', 'ﾋ': 'ヒ', 'ﾌ': 'フ', 'ﾍ': 'ヘ', 'ﾎ': 'ホ',
  'ﾏ': 'マ', 'ﾐ': 'ミ', 'ﾑ': 'ム', 'ﾒ': 'メ', 'ﾓ': 'モ',
  'ﾔ': 'ヤ', 'ﾕ': 'ユ', 'ﾖ': 'ヨ',
  'ﾗ': 'ラ', 'ﾘ': 'リ', 'ﾙ': 'ル', 'ﾚ': 'レ', 'ﾛ': 'ロ',
  'ﾜ': 'ワ', 'ｦ': 'ヲ', 'ﾝ': 'ン',
  'ｧ': 'ァ', 'ｨ': 'ィ', 'ｩ': 'ゥ', 'ｪ': 'ェ', 'ｫ': 'ォ',
  'ｯ': 'ッ', 'ｬ': 'ャ', 'ｭ': 'ュ', 'ｮ': 'ョ',
  'ｰ': 'ー', '･': '・', '｢': '「', '｣': '」',
  '｡': '。', '､': '、', 'ﾞ': '゛', 'ﾟ': '゜',
};

export class TextTransform {
  // 全角英数・記号 ↔ 半角英数・記号
  public static toHalfWidth(text: string): string {
    return text
      // 全角英数字・記号
      .replace(/[！-～]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
      // 全角円記号 → 半角バックスラッシュ
      .replace(/￥/g, '\\')
      // 全角スペース
      .replace(/　/g, ' ')
      // 全角カタカナ・長音・中黒・鉤括弧・句読点・濁点/半濁点 → 半角カタカナ
      .replace(/[\u30a1-\u30f6ー・「」。、゛゜]/g, (ch) => ZEN_TO_HAN_KANA_MAP[ch] || ch);
  }

  // 半角 ↔ 全角
  public static toFullWidth(text: string): string {
    return text
      // 半角英数・記号（スペース除く）
      .replace(/[!-~]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) + 0xfee0))
      // 半角スペース
      .replace(/ /g, '　')
      // 半角濁点・半濁点付きカナ
      .replace(/([ｶ-ﾄﾊ-ﾎｳ])ﾞ/g, (_, ch) => HAN_DAKUTEN_MAP[ch] || ch + 'ﾞ')
      .replace(/([ﾊ-ﾎ])ﾟ/g, (_, ch) => HAN_HANDAKUTEN_MAP[ch] || ch + 'ﾟ')
      // 通常の半角カナ
      .replace(/[ｦ-ﾝｧ-ｮｰ･｢｣｡､ﾞﾟ]/g, (ch) => HAN_TO_ZEN_KANA_MAP[ch] || ch);
  }

  // ひらがな → カタカナ
  public static toKatakana(text: string): string {
    return text.replace(/[\u3041-\u3096]/g, (ch) =>
      String.fromCharCode(ch.charCodeAt(0) + 0x60)
    );
  }

  // カタカナ → ひらがな
  public static toHiragana(text: string): string {
    return text.replace(/[\u30a1-\u30f6]/g, (ch) =>
      String.fromCharCode(ch.charCodeAt(0) - 0x60)
    );
  }

  // 大文字小文字
  public static toUpperCase(text: string): string {
    return text.toUpperCase();
  }

  public static toLowerCase(text: string): string {
    return text.toLowerCase();
  }

  // 全角英数 → 半角英数
  public static zenAlnumToHan(text: string): string {
    return text.replace(/[０-９Ａ-Ｚａ-ｚ]/g, (ch) =>
      String.fromCharCode(ch.charCodeAt(0) - 0xfee0)
    );
  }

  // 半角英数 → 全角英数
  public static hanAlnumToZen(text: string): string {
    return text.replace(/[0-9A-Za-z]/g, (ch) =>
      String.fromCharCode(ch.charCodeAt(0) + 0xfee0)
    );
  }

  // 全角カタカナ → 半角カタカナ
  public static zenKataToHan(text: string): string {
    return text.replace(/[\u30a1-\u30f6ー・「」。、゛゜]/g, (ch) => ZEN_TO_HAN_KANA_MAP[ch] || ch);
  }

  // 半角カタカナ → 全角カタカナ
  public static hanKataToZen(text: string): string {
    return text
      .replace(/([ｶ-ﾄﾊ-ﾎｳ])ﾞ/g, (_, ch) => HAN_DAKUTEN_MAP[ch] || ch + 'ﾞ')
      .replace(/([ﾊ-ﾎ])ﾟ/g, (_, ch) => HAN_HANDAKUTEN_MAP[ch] || ch + 'ﾟ')
      .replace(/[ｦ-ﾝｧ-ｮｰ･｢｣｡､ﾞﾟ]/g, (ch) => HAN_TO_ZEN_KANA_MAP[ch] || ch);
  }

  // 半角カタカナ → 全角ひらがな
  public static hanKataToZenHira(text: string): string {
    const zen = TextTransform.hanKataToZen(text);
    return TextTransform.toHiragana(zen);
  }

  // 半角＋全ひら → 全角・カタカナ
  public static hanPlusZenHiraToZenKata(text: string): string {
    const zenKata = TextTransform.hanKataToZen(text);
    return TextTransform.toKatakana(zenKata);
  }

  // 半角＋全カタ → 全角・ひらがな
  public static hanPlusZenKataToZenHira(text: string): string {
    const zenKata = TextTransform.hanKataToZen(text);
    return TextTransform.toHiragana(zenKata);
  }

  // TAB → 空白（表示桁のタブストップ位置に合わせて展開・各行の改行コードを保持）
  public static tabToSpaces(
    text: string,
    tabSize: number = 4,
    startVisualCol: number = 0
  ): string {
    const safeTab = Math.max(1, Math.floor(tabSize));
    let out = '';
    let vCol = Math.max(0, startVisualCol);
    const len = text.length;

    for (let i = 0; i < len; ) {
      const code = text.charCodeAt(i);
      if (code === 13) {
        if (i + 1 < len && text.charCodeAt(i + 1) === 10) {
          out += '\r\n';
          i += 2;
        } else {
          out += '\r';
          i += 1;
        }
        vCol = 0;
        continue;
      }
      if (code === 10) {
        out += '\n';
        i += 1;
        vCol = 0;
        continue;
      }
      if (code === 9) {
        const pad = safeTab - (vCol % safeTab);
        out += ' '.repeat(pad);
        vCol += pad;
        i += 1;
        continue;
      }
      const isSurrogate =
        code >= 0xd800 &&
        code <= 0xdbff &&
        i + 1 < len &&
        text.charCodeAt(i + 1) >= 0xdc00 &&
        text.charCodeAt(i + 1) <= 0xdfff;
      const ch = isSurrogate ? text.slice(i, i + 2) : text[i];
      out += ch;
      vCol += getCharWidth(ch, vCol, safeTab);
      i += isSurrogate ? 2 : 1;
    }

    return out;
  }

  // 空白 → TAB（表示桁のタブストップ位置に合わせて変換・単一空白は TAB 化しない・改行コード保持）
  public static spacesToTab(
    text: string,
    tabSize: number = 4,
    startVisualCol: number = 0
  ): string {
    const safeTab = Math.max(1, Math.floor(tabSize));
    let out = '';
    let vCol = Math.max(0, startVisualCol);
    const len = text.length;

    for (let i = 0; i < len; ) {
      const code = text.charCodeAt(i);
      if (code === 13) {
        if (i + 1 < len && text.charCodeAt(i + 1) === 10) {
          out += '\r\n';
          i += 2;
        } else {
          out += '\r';
          i += 1;
        }
        vCol = 0;
        continue;
      }
      if (code === 10) {
        out += '\n';
        i += 1;
        vCol = 0;
        continue;
      }
      if (code === 9) {
        out += '\t';
        vCol += safeTab - (vCol % safeTab);
        i += 1;
        continue;
      }
      if (code === 32) {
        let runEnd = i + 1;
        while (runEnd < len && text.charCodeAt(runEnd) === 32) {
          runEnd++;
        }
        const runLen = runEnd - i;
        if (runLen === 1) {
          out += ' ';
          vCol += 1;
          i = runEnd;
          continue;
        }
        let curVCol = vCol;
        const endVCol = vCol + runLen;
        while (curVCol < endVCol) {
          const stepToStop = safeTab - (curVCol % safeTab);
          const nextStop = curVCol + stepToStop;
          if (nextStop <= endVCol) {
            if (stepToStop >= 2) {
              out += '\t';
            } else {
              out += ' ';
            }
            curVCol = nextStop;
          } else {
            out += ' '.repeat(endVCol - curVCol);
            curVCol = endVCol;
          }
        }
        vCol = endVCol;
        i = runEnd;
        continue;
      }
      const isSurrogate =
        code >= 0xd800 &&
        code <= 0xdbff &&
        i + 1 < len &&
        text.charCodeAt(i + 1) >= 0xdc00 &&
        text.charCodeAt(i + 1) <= 0xdfff;
      const ch = isSurrogate ? text.slice(i, i + 2) : text[i];
      out += ch;
      vCol += getCharWidth(ch, vCol, safeTab);
      i += isSurrogate ? 2 : 1;
    }

    return out;
  }

  // 行頭の空白削除
  public static trimLineStart(lines: string[]): string[] {
    return lines.map((l) => l.replace(/^[ \t　]+/, ''));
  }

  // 行末の空白削除
  public static trimLineEnd(lines: string[]): string[] {
    return lines.map((l) => l.replace(/[ \t　]+$/, ''));
  }

  // 空行削除
  public static removeEmptyLines(lines: string[]): string[] {
    return lines.filter((l) => l.trim().length > 0);
  }

  // 重複行の削除（グローバルユニーク化・既存互換用）
  public static removeDuplicateLines(lines: string[]): string[] {
    const seen = new Set<string>();
    const res: string[] = [];
    for (const l of lines) {
      if (!seen.has(l)) {
        seen.add(l);
        res.push(l);
      }
    }
    return res;
  }

  /**
   * 連続する重複行を 1 行にマージする（サクラエディタ本家「重複行のマージ (uniq / Merge)」互換・S07）
   * 例: ['A', 'B', 'A', 'A'] -> ['A', 'B', 'A']
   */
  public static mergeAdjacentDuplicateLines(lines: string[]): string[] {
    if (lines.length <= 1) return [...lines];
    const res: string[] = [lines[0]];
    for (let i = 1; i < lines.length; i++) {
      if (lines[i] !== lines[i - 1]) {
        res.push(lines[i]);
      }
    }
    return res;
  }

  /**
   * 選択範囲から行整形コマンドの対象行区間 [startLine, endLine]（両端含む）を解決する。
   * - 逆方向選択・矩形選択に対応
   * - 通常選択で終端が列 0（次行先頭）の場合はその行を対象外とする（サクラエディタ本家仕様）
   * - 未選択（または幅 0 選択）は requireSelection=false なら文書全体、true なら null を返す
   */
  public static resolveTargetLineRange(
    lineCount: number,
    selection: SelectionRange | null,
    options?: LineTransformOptions
  ): { startLine: number; endLine: number; isScopedSelection: boolean } | null {
    if (lineCount <= 0) return null;

    if (!selection) {
      if (options?.requireSelection) return null;
      return { startLine: 0, endLine: lineCount - 1, isScopedSelection: false };
    }

    if (selection.isBoxSelect) {
      const startLine = Math.max(0, Math.min(selection.start.line, selection.end.line, lineCount - 1));
      const endLine = Math.max(startLine, Math.min(Math.max(selection.start.line, selection.end.line), lineCount - 1));
      return { startLine, endLine, isScopedSelection: true };
    }

    let s = selection.start;
    let e = selection.end;
    if (s.line > e.line || (s.line === e.line && s.column > e.column)) {
      const tmp = s;
      s = e;
      e = tmp;
    }

    if (s.line === e.line && s.column === e.column) {
      if (options?.requireSelection) return null;
      return { startLine: 0, endLine: lineCount - 1, isScopedSelection: false };
    }

    const startLine = Math.max(0, Math.min(s.line, lineCount - 1));
    let endLine: number;
    if (e.line > s.line && e.column === 0) {
      endLine = Math.max(startLine, Math.min(e.line - 1, lineCount - 1));
    } else {
      endLine = Math.max(startLine, Math.min(e.line, lineCount - 1));
    }

    return { startLine, endLine, isScopedSelection: true };
  }

  /**
   * 選択行範囲のみに行整形関数（sortAsc / sortDesc / ltrim / rtrim / merge 等）を適用する（S07）。
   * 選択範囲外の行およびすべての行の元改行コード（CRLF/LF/CR）を完全に保持する。
   */
  public static transformLinesInSelection(
    buffer: TextBuffer,
    selection: SelectionRange | null,
    lineTransformFn: (lines: string[]) => string[],
    options?: LineTransformOptions
  ): LineTransformResult {
    const lineCount = buffer.getLineCount();
    const range = TextTransform.resolveTargetLineRange(lineCount, selection, options);
    if (!range) {
      return {
        changed: false,
        startLine: 0,
        endLine: 0,
        removedLineCount: 0,
        insertedLineCount: 0,
        newSelection: selection,
      };
    }

    const { startLine, endLine, isScopedSelection } = range;
    const originalSlice: string[] = [];
    for (let l = startLine; l <= endLine; l++) {
      originalSlice.push(buffer.getLine(l));
    }

    const transformedSlice = lineTransformFn(originalSlice);

    let isSame = originalSlice.length === transformedSlice.length;
    if (isSame) {
      for (let i = 0; i < originalSlice.length; i++) {
        if (originalSlice[i] !== transformedSlice[i]) {
          isSame = false;
          break;
        }
      }
    }

    if (isSame) {
      return {
        changed: false,
        startLine,
        endLine,
        removedLineCount: originalSlice.length,
        insertedLineCount: transformedSlice.length,
        newSelection: selection,
      };
    }

    const removedLineCount = endLine - startLine + 1;
    const isFullRange = startLine === 0 && endLine === lineCount - 1;
    const effectiveInsertedCount =
      transformedSlice.length === 0 && isFullRange ? 1 : transformedSlice.length;

    buffer.replaceLineRange(startLine, endLine, transformedSlice);

    let newSelection: SelectionRange | null = null;
    if (isScopedSelection && effectiveInsertedCount > 0) {
      const newEndLine = Math.min(
        startLine + effectiveInsertedCount - 1,
        buffer.getLineCount() - 1
      );
      newSelection = {
        start: { line: startLine, column: 0 },
        end: { line: newEndLine, column: buffer.getLine(newEndLine).length },
        isBoxSelect: false,
      };
    }

    return {
      changed: true,
      startLine,
      endLine,
      removedLineCount,
      insertedLineCount: effectiveInsertedCount,
      newSelection,
    };
  }

  // 行の昇順ソート（サクラエディタ互換のコードポイント / バイナリ比較）
  public static sortLinesAsc(lines: string[]): string[] {
    return [...lines].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  }

  // 行の降順ソート（サクラエディタ互換のコードポイント / バイナリ比較）
  public static sortLinesDesc(lines: string[]): string[] {
    return [...lines].sort((a, b) => (a > b ? -1 : a < b ? 1 : 0));
  }

  // 連番の生成
  public static generateSequence(
    count: number,
    start: number = 1,
    step: number = 1,
    zeroPadDigits: number = 0
  ): string[] {
    const result: string[] = [];
    let cur = start;
    for (let i = 0; i < count; i++) {
      let numStr = String(cur);
      if (zeroPadDigits > 0) {
        numStr = numStr.padStart(zeroPadDigits, '0');
      }
      result.push(numStr);
      cur += step;
    }
    return result;
  }
}
