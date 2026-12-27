import Encoding from 'encoding-japanese';
import type { CharacterEncoding, LineEnding } from '../buffer/types';

export interface DecodedResult {
  text: string;
  encoding: CharacterEncoding;
  lineEnding: LineEnding;
  hasBom: boolean;
}

export interface LosslessEncodingCheckResult {
  lossless: boolean;
  firstLossyChar?: string;
  firstLossyIndex?: number;
  lossyCount: number;
}

/**
 * CP932 / JIS 間で同一バイト列に写像され意味的に欠落しない標準等価文字マッピング
 * (例: 波ダッシュ U+301C -> 全角チルダ U+FF5E, マイナス記号 U+2212 -> 全角ハイフンマイナス U+FF0D 等)
 */
const CP932_CANONICAL_EQUIVALENTS: ReadonlyMap<number, number> = new Map<number, number>([
  [0x301c, 0xff5e], // 〜 (WAVE DASH) <-> ～ (FULLWIDTH TILDE)
  [0x2212, 0xff0d], // − (MINUS SIGN) <-> － (FULLWIDTH HYPHEN-MINUS)
  [0x2016, 0x2225], // ‖ (DOUBLE VERTICAL LINE) <-> ∥ (PARALLEL TO)
  [0x00a2, 0xffe0], // ¢ <-> ￠
  [0x00a3, 0xffe1], // £ <-> ￡
  [0x00ac, 0xffe2], // ¬ <-> ￢
]);

const SINGLE_CHAR_REPRESENTABLE_CACHE: Record<'SJIS' | 'EUCJP' | 'JIS', Map<number, boolean>> = {
  SJIS: new Map<number, boolean>(),
  EUCJP: new Map<number, boolean>(),
  JIS: new Map<number, boolean>(),
};

export class CharEncoding {
  /**
   * 本家サクラエディタ Ver. 2.4.3.7173 (HLP000285) 準拠:
   * テキスト内で最初に出現した改行コードを採用し、改行がない場合は既定の CRLF とする
   */
  private static detectLineEnding(text: string): LineEnding {
    const len = text.length;
    for (let i = 0; i < len; i++) {
      const code = text.charCodeAt(i);
      if (code === 13) { // '\r'
        return i + 1 < len && text.charCodeAt(i + 1) === 10 ? 'CRLF' : 'CR';
      }
      if (code === 10) { // '\n'
        return 'LF';
      }
    }
    return 'CRLF';
  }

  /**
   * 本家サクラエディタ Ver. 2.4.3.7173 の ECodeType 数値を CharacterEncoding へ変換する。
   * 0=SJIS, 1=JIS, 2=EUC, 3=UTF-16LE, 4=UTF-8, 5=UTF-7(未サポート: null), 6=UTF-16BE
   */
  public static sakuraCodeTypeToEncoding(
    codeType: number,
    bom: boolean = false
  ): CharacterEncoding | null {
    switch (codeType) {
      case 0:
        return 'Shift_JIS';
      case 1:
        return 'ISO-2022-JP';
      case 2:
        return 'EUC-JP';
      case 3:
        return 'UTF-16LE';
      case 4:
        return bom ? 'UTF-8-BOM' : 'UTF-8';
      case 5:
        // ECodeType::CODE_UTF7 はブラウザ版未サポート
        return null;
      case 6:
        return 'UTF-16BE';
      default:
        return null;
    }
  }

  /**
   * CharacterEncoding を本家サクラエディタ Ver. 2.4.3.7173 の ECodeType 数値へ変換する。
   */
  public static encodingToSakuraCodeType(encoding: CharacterEncoding): number {
    switch (encoding) {
      case 'Shift_JIS':
        return 0;
      case 'ISO-2022-JP':
        return 1;
      case 'EUC-JP':
        return 2;
      case 'UTF-16LE':
        return 3;
      case 'UTF-8':
      case 'UTF-8-BOM':
        return 4;
      case 'UTF-16BE':
        return 6;
      default:
        return 0;
    }
  }

  /**
   * UTF-8 / UTF-16LE / UTF-16BE はブラウザ組み込み TextDecoder で高速・省メモリデコード
   */
  private static decodeBytes(
    buffer: Uint8Array,
    encoding: CharacterEncoding,
    stripBom: boolean
  ): string {
    let data = buffer;
    if (stripBom) {
      if ((encoding === 'UTF-8' || encoding === 'UTF-8-BOM') && buffer.length >= 3 && buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf) {
        data = buffer.subarray(3);
      } else if (encoding === 'UTF-16LE' && buffer.length >= 2 && buffer[0] === 0xff && buffer[1] === 0xfe) {
        data = buffer.subarray(2);
      } else if (encoding === 'UTF-16BE' && buffer.length >= 2 && buffer[0] === 0xfe && buffer[1] === 0xff) {
        data = buffer.subarray(2);
      }
    }

    if (typeof TextDecoder !== 'undefined') {
      if (encoding === 'UTF-8' || encoding === 'UTF-8-BOM') {
        try {
          return new TextDecoder('utf-8', { fatal: false, ignoreBOM: true }).decode(data);
        } catch {
          // fallback below
        }
      } else if (encoding === 'UTF-16LE') {
        try {
          return new TextDecoder('utf-16le', { fatal: false, ignoreBOM: true }).decode(data);
        } catch {
          // fallback below
        }
      } else if (encoding === 'UTF-16BE') {
        try {
          return new TextDecoder('utf-16be', { fatal: false, ignoreBOM: true }).decode(data);
        } catch {
          // fallback below
        }
      } else if (encoding === 'Shift_JIS') {
        try {
          return new TextDecoder('shift_jis', { fatal: false }).decode(data);
        } catch {
          // fallback below
        }
      } else if (encoding === 'EUC-JP') {
        try {
          return new TextDecoder('euc-jp', { fatal: false }).decode(data);
        } catch {
          // fallback below
        }
      } else if (encoding === 'ISO-2022-JP') {
        try {
          return new TextDecoder('iso-2022-jp', { fatal: false }).decode(data);
        } catch {
          // fallback below
        }
      }
    }

    let fromEnc: Encoding.Encoding = 'UTF8';
    switch (encoding) {
      case 'UTF-8-BOM':
      case 'UTF-8':
        fromEnc = 'UTF8';
        break;
      case 'Shift_JIS':
        fromEnc = 'SJIS';
        break;
      case 'EUC-JP':
        fromEnc = 'EUCJP';
        break;
      case 'ISO-2022-JP':
        fromEnc = 'JIS';
        break;
      case 'UTF-16LE':
        fromEnc = 'UTF16LE';
        break;
      case 'UTF-16BE':
        fromEnc = 'UTF16BE';
        break;
    }

    const unicodeArray = Encoding.convert(data, {
      to: 'UNICODE',
      from: fromEnc,
    });
    return Encoding.codeToString(unicodeArray);
  }

  /**
   * バイナリデータ（Uint8Array / ArrayBuffer）から文字コードと改行コードを自動判定してデコード
   * ASCII のみ（BOM なし）の場合は fallbackEncoding（未指定時は 'UTF-8'）を採用する
   */
  public static decode(buffer: Uint8Array, fallbackEncoding?: CharacterEncoding): DecodedResult {
    // 1. BOM チェック
    let hasBom = false;
    let detectedEncoding: CharacterEncoding = fallbackEncoding ?? 'UTF-8';

    if (buffer.length >= 3 && buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf) {
      hasBom = true;
      detectedEncoding = 'UTF-8-BOM';
    } else if (buffer.length >= 2 && buffer[0] === 0xff && buffer[1] === 0xfe) {
      hasBom = true;
      detectedEncoding = 'UTF-16LE';
    } else if (buffer.length >= 2 && buffer[0] === 0xfe && buffer[1] === 0xff) {
      hasBom = true;
      detectedEncoding = 'UTF-16BE';
    } else {
      // 2. encoding-japanese で自動判別
      const enc = Encoding.detect(buffer);
      switch (enc) {
        case 'SJIS':
          detectedEncoding = 'Shift_JIS';
          break;
        case 'EUCJP':
          detectedEncoding = 'EUC-JP';
          break;
        case 'JIS':
          detectedEncoding = 'ISO-2022-JP';
          break;
        case 'UTF16':
        case 'UTF16LE':
          detectedEncoding = 'UTF-16LE';
          break;
        case 'UTF16BE':
          detectedEncoding = 'UTF-16BE';
          break;
        case 'UTF8':
          detectedEncoding = 'UTF-8';
          break;
        case 'ASCII':
        default:
          detectedEncoding = fallbackEncoding ?? 'UTF-8';
          break;
      }
    }

    const text = CharEncoding.decodeBytes(buffer, detectedEncoding, hasBom);
    const lineEnding = CharEncoding.detectLineEnding(text);

    return {
      text,
      encoding: detectedEncoding,
      lineEnding,
      hasBom,
    };
  }

  /**
   * 指定した文字コードで強制デコード
   */
  public static decodeWithEncoding(buffer: Uint8Array, encoding: CharacterEncoding): DecodedResult {
    const hasBom =
      ((encoding === 'UTF-8' || encoding === 'UTF-8-BOM') && buffer.length >= 3 && buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf) ||
      (encoding === 'UTF-16LE' && buffer.length >= 2 && buffer[0] === 0xff && buffer[1] === 0xfe) ||
      (encoding === 'UTF-16BE' && buffer.length >= 2 && buffer[0] === 0xfe && buffer[1] === 0xff);

    const text = CharEncoding.decodeBytes(buffer, encoding, hasBom);
    const lineEnding = CharEncoding.detectLineEnding(text);

    return {
      text,
      encoding,
      lineEnding,
      hasBom: hasBom || encoding === 'UTF-8-BOM',
    };
  }

  /**
   * テキストを指定文字コードのバイナリ（Uint8Array）にエンコード
   * options.bom を明示指定すれば UTF-16LE / UTF-16BE でも BOM 有無を切り替え可能
   */
  public static encode(
    text: string,
    targetEncoding: CharacterEncoding,
    options?: { bom?: boolean }
  ): Uint8Array {
    const fromEncoding: Encoding.Encoding = 'UNICODE';
    let toEncoding: Encoding.Encoding = 'UTF8';
    let addBom = false;

    switch (targetEncoding) {
      case 'UTF-8-BOM':
        toEncoding = 'UTF8';
        addBom = options?.bom ?? true;
        break;
      case 'UTF-8':
        toEncoding = 'UTF8';
        addBom = options?.bom ?? false;
        break;
      case 'Shift_JIS':
        toEncoding = 'SJIS';
        break;
      case 'EUC-JP':
        toEncoding = 'EUCJP';
        break;
      case 'ISO-2022-JP':
        toEncoding = 'JIS';
        break;
      case 'UTF-16LE':
        toEncoding = 'UTF16LE';
        addBom = options?.bom ?? true;
        break;
      case 'UTF-16BE':
        toEncoding = 'UTF16BE';
        addBom = options?.bom ?? true;
        break;
    }

    // UTF-8 はブラウザ組み込み TextEncoder で高速エンコード
    if ((targetEncoding === 'UTF-8' || targetEncoding === 'UTF-8-BOM') && typeof TextEncoder !== 'undefined') {
      const encoded = new TextEncoder().encode(text);
      if (addBom) {
        const result = new Uint8Array(encoded.length + 3);
        result[0] = 0xef;
        result[1] = 0xbb;
        result[2] = 0xbf;
        result.set(encoded, 3);
        return result;
      }
      return encoded;
    }

    // UTF-16LE / UTF-16BE は JS 内部表現から Uint8Array へ直接書き込み（中間 JS 配列確保ゼロ）
    if (targetEncoding === 'UTF-16LE' || targetEncoding === 'UTF-16BE') {
      const len = text.length;
      const offset = addBom ? 2 : 0;
      const result = new Uint8Array(len * 2 + offset);
      if (targetEncoding === 'UTF-16LE') {
        if (addBom) {
          result[0] = 0xff;
          result[1] = 0xfe;
        }
        for (let i = 0; i < len; i++) {
          const code = text.charCodeAt(i);
          const pos = offset + i * 2;
          result[pos] = code & 0xff;
          result[pos + 1] = code >>> 8;
        }
      } else {
        if (addBom) {
          result[0] = 0xfe;
          result[1] = 0xff;
        }
        for (let i = 0; i < len; i++) {
          const code = text.charCodeAt(i);
          const pos = offset + i * 2;
          result[pos] = code >>> 8;
          result[pos + 1] = code & 0xff;
        }
      }
      return result;
    }

    const unicodeArray = Encoding.stringToCode(text);
    const converted = Encoding.convert(unicodeArray, {
      to: toEncoding,
      from: fromEncoding,
    });

    if (addBom && (targetEncoding === 'UTF-8-BOM' || targetEncoding === 'UTF-8')) {
      const result = new Uint8Array(converted.length + 3);
      result[0] = 0xef;
      result[1] = 0xbb;
      result[2] = 0xbf;
      result.set(converted, 3);
      return result;
    }

    return new Uint8Array(converted);
  }

  private static isBmpCodeRepresentable(code: number, toEnc: 'SJIS' | 'EUCJP' | 'JIS'): boolean {
    if (code >= 0xd800 && code <= 0xdfff) return false;
    if (code === 0x1b && toEnc === 'JIS') return false;
    if (code < 0x80) return true;

    const cache = SINGLE_CHAR_REPRESENTABLE_CACHE[toEnc];
    const cached = cache.get(code);
    if (cached !== undefined) return cached;

    let ok = false;
    try {
      const encoded = Encoding.convert([code], { to: toEnc, from: 'UNICODE' });
      if (encoded.length > 0 && !(encoded.length === 1 && encoded[0] === 0x3f)) {
        const roundTrip = Encoding.convert(encoded, { to: 'UNICODE', from: toEnc });
        if (roundTrip.length === 1) {
          ok = roundTrip[0] === code || CP932_CANONICAL_EQUIVALENTS.get(code) === roundTrip[0];
        }
      }
    } catch {
      ok = false;
    }

    cache.set(code, ok);
    return ok;
  }

  /**
   * 指定エンコーディングで文字欠落が発生しないかを詳細に検査する。
   * UTF-8 / UTF-8-BOM / UTF-16LE / UTF-16BE は常に lossless。
   * Shift_JIS / EUC-JP / ISO-2022-JP は CP932 拡張文字・波ダッシュ等へ誤警告を出さず、
   * 絵文字等の変換不能文字を確実に検出する。
   */
  public static checkLosslessEncoding(
    text: string,
    encoding: CharacterEncoding
  ): LosslessEncodingCheckResult {
    if (
      encoding === 'UTF-8' ||
      encoding === 'UTF-8-BOM' ||
      encoding === 'UTF-16LE' ||
      encoding === 'UTF-16BE'
    ) {
      return { lossless: true, lossyCount: 0 };
    }

    const toEnc: 'SJIS' | 'EUCJP' | 'JIS' =
      encoding === 'EUC-JP' ? 'EUCJP' : encoding === 'ISO-2022-JP' ? 'JIS' : 'SJIS';

    let lossyCount = 0;
    let firstLossyChar: string | undefined;
    let firstLossyIndex: number | undefined;
    const len = text.length;

    for (let i = 0; i < len; ) {
      const code = text.charCodeAt(i);
      // ASCII 高速スキップ (ISO-2022-JP の ESC=0x1B は除外)
      if (code < 0x80 && (toEnc !== 'JIS' || code !== 0x1b)) {
        i++;
        continue;
      }

      const isSurrogatePair =
        code >= 0xd800 &&
        code <= 0xdbff &&
        i + 1 < len &&
        text.charCodeAt(i + 1) >= 0xdc00 &&
        text.charCodeAt(i + 1) <= 0xdfff;
      const step = isSurrogatePair ? 2 : 1;

      const representable = !isSurrogatePair && CharEncoding.isBmpCodeRepresentable(code, toEnc);
      if (!representable) {
        if (lossyCount === 0) {
          firstLossyChar = isSurrogatePair ? text.slice(i, i + 2) : text[i];
          firstLossyIndex = i;
        }
        lossyCount++;
      }
      i += step;
    }

    if (lossyCount === 0) {
      return { lossless: true, lossyCount: 0 };
    }
    return {
      lossless: false,
      firstLossyChar,
      firstLossyIndex,
      lossyCount,
    };
  }

  /**
   * 指定エンコーディングでテキストを文字化け・欠損なく往復エンコードできるかを検証する
   * (Shift_JIS / EUC-JP / ISO-2022-JP で変換不能文字による破壊を防ぐ)
   */
  public static canEncodeLosslessly(text: string, targetEncoding: CharacterEncoding): boolean {
    return CharEncoding.checkLosslessEncoding(text, targetEncoding).lossless;
  }

  /**
   * 文字コードのラベル（サクラエディタのステータスバー・ダイアログ表示用）
   */
  public static getEncodingLabel(enc: CharacterEncoding): string {
    switch (enc) {
      case 'Shift_JIS': return 'SJIS';
      case 'UTF-8': return 'UTF-8';
      case 'UTF-8-BOM': return 'UTF-8 (BOM)';
      case 'EUC-JP': return 'EUC';
      case 'ISO-2022-JP': return 'JIS';
      case 'UTF-16LE': return 'Unicode (LE)';
      case 'UTF-16BE': return 'Unicode (BE)';
    }
  }

  /**
   * バッファ内に NULL(0x00) 文字が含まれているかチェック (サクラエディタ標準バイナリ警告ガード)
   */
  public static checkHasNullBytes(buffer: Uint8Array): boolean {
    // UTF-16LE / BE は BOM または 2 バイト単位で 0x00 が正常に出現するため除外判定
    if (buffer.length >= 2) {
      if ((buffer[0] === 0xff && buffer[1] === 0xfe) || (buffer[0] === 0xfe && buffer[1] === 0xff)) {
        return false;
      }
    }
    const sampleLen = Math.min(buffer.length, 8192);
    let evenNulls = 0;
    let oddNulls = 0;
    for (let i = 0; i < sampleLen; i++) {
      if (buffer[i] === 0x00) {
        if ((i & 1) === 0) evenNulls++;
        else oddNulls++;
      }
    }
    const totalNulls = evenNulls + oddNulls;
    if (totalNulls === 0) return false;

    // UTF-16LE / BE (BOMなし) 判定: 偶バイト長かつ偶数/奇数インデックスに強く偏っている場合
    if (buffer.length % 2 === 0 && sampleLen >= 4) {
      const halfPairs = Math.floor(sampleLen / 2);
      const dominant = Math.max(evenNulls, oddNulls);
      const minority = Math.min(evenNulls, oddNulls);
      if (minority === 0 && dominant >= 2 && dominant >= halfPairs * 0.4) {
        return false;
      }
      if (dominant >= 4 && minority <= dominant * 0.1 && dominant >= halfPairs * 0.3) {
        return false;
      }
    }
    return true;
  }
}
