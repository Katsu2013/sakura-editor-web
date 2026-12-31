import type EncodingType from 'encoding-japanese';
import type { CharacterEncoding, LineEnding } from '../buffer/types';
import { decodeUtf7, encodeUtf7 } from './Utf7Codec';

let loadedEncoding: typeof EncodingType | null = null;
let encodingLoadPromise: Promise<typeof EncodingType> | null = null;

function getEncodingLib(): typeof EncodingType {
  if (!loadedEncoding) {
    throw new Error('encoding-japanese が未ロードです。先に CharEncoding.ensureLoaded() を await してください。');
  }
  return loadedEncoding;
}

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
   * encoding-japanese をオンデマンドで動的ロードする（多重呼び出しは同一 Promise を共有し、失敗時は次回再試行可能にする）
   */
  public static async ensureLoaded(): Promise<void> {
    if (loadedEncoding) return;
    if (!encodingLoadPromise) {
      encodingLoadPromise = import('encoding-japanese')
        .then((mod) => {
          loadedEncoding = (mod.default ?? mod) as typeof EncodingType;
          return loadedEncoding;
        })
        .catch((err) => {
          encodingLoadPromise = null;
          throw err;
        });
    }
    await encodingLoadPromise;
  }

  public static isLoaded(): boolean {
    return loadedEncoding !== null;
  }

  /**
   * 初回表示完了後のアイドル時間に先読みする（失敗しても本体に影響させない）
   */
  public static prefetch(): void {
    CharEncoding.ensureLoaded().catch(() => {
      // 先読み失敗時は実利用時の ensureLoaded() に委ねる
    });
  }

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
      if (code === 0x0085) { // NEL
        return 'NEL';
      }
      if (code === 0x2028) { // LS
        return 'LS';
      }
      if (code === 0x2029) { // PS
        return 'PS';
      }
    }
    return 'CRLF';
  }

  /**
   * 本家サクラエディタ Ver. 2.4.3.7173 の ECodeType 数値を CharacterEncoding へ変換する。
   * 0=SJIS, 1=JIS, 2=EUC, 3=UTF-16LE, 4=UTF-8, 5=UTF-7(RFC 2152、自動判別非対象), 6=UTF-16BE, 7=CESU-8, 8=Latin1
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
        return 'UTF-7';
      case 6:
        return 'UTF-16BE';
      case 7:
        return 'CESU-8';
      case 8:
        return 'Latin1';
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
      case 'UTF-7':
        return 5;
      case 'UTF-16BE':
        return 6;
      case 'CESU-8':
        return 7;
      case 'Latin1':
        return 8;
      default:
        return 0;
    }
  }

  private static decodeLatin1(buffer: Uint8Array): string {
    const CHUNK = 0x8000;
    const parts: string[] = [];
    for (let i = 0; i < buffer.length; i += CHUNK) {
      const end = Math.min(i + CHUNK, buffer.length);
      const codes: number[] = [];
      for (let j = i; j < end; j++) codes.push(buffer[j]);
      parts.push(String.fromCharCode(...codes));
    }
    return parts.join('');
  }

  private static decodeCesu8(buffer: Uint8Array): string {
    const units: number[] = [];
    let i = 0;
    while (i < buffer.length) {
      const b0 = buffer[i];
      if (b0 < 0x80) {
        units.push(b0);
        i += 1;
      } else if ((b0 & 0xe0) === 0xc0 && i + 1 < buffer.length) {
        const b1 = buffer[i + 1];
        if ((b1 & 0xc0) === 0x80) {
          units.push(((b0 & 0x1f) << 6) | (b1 & 0x3f));
          i += 2;
        } else {
          units.push(0xfffd);
          i += 1;
        }
      } else if ((b0 & 0xf0) === 0xe0 && i + 2 < buffer.length) {
        const b1 = buffer[i + 1];
        const b2 = buffer[i + 2];
        if ((b1 & 0xc0) === 0x80 && (b2 & 0xc0) === 0x80) {
          // CESU-8 ではサロゲートペアの前後コード単位がそれぞれ 3 バイトで格納される
          units.push(((b0 & 0x0f) << 12) | ((b1 & 0x3f) << 6) | (b2 & 0x3f));
          i += 3;
        } else {
          units.push(0xfffd);
          i += 1;
        }
      } else if ((b0 & 0xf8) === 0xf0 && i + 3 < buffer.length) {
        const b1 = buffer[i + 1];
        const b2 = buffer[i + 2];
        const b3 = buffer[i + 3];
        if ((b1 & 0xc0) === 0x80 && (b2 & 0xc0) === 0x80 && (b3 & 0xc0) === 0x80) {
          const cp = ((b0 & 0x07) << 18) | ((b1 & 0x3f) << 12) | ((b2 & 0x3f) << 6) | (b3 & 0x3f);
          if (cp >= 0x10000 && cp <= 0x10ffff) {
            const adj = cp - 0x10000;
            units.push(0xd800 + (adj >>> 10), 0xdc00 + (adj & 0x3ff));
          } else {
            units.push(0xfffd);
          }
          i += 4;
        } else {
          units.push(0xfffd);
          i += 1;
        }
      } else {
        units.push(0xfffd);
        i += 1;
      }
    }
    const CHUNK = 0x8000;
    const parts: string[] = [];
    for (let j = 0; j < units.length; j += CHUNK) {
      parts.push(String.fromCharCode(...units.slice(j, j + CHUNK)));
    }
    return parts.join('');
  }

  /**
   * UTF-8 / UTF-16LE / UTF-16BE はブラウザ組み込み TextDecoder で高速・省メモリデコード
   */
  private static decodeBytes(
    buffer: Uint8Array,
    encoding: CharacterEncoding,
    stripBom: boolean
  ): string {
    if (encoding === 'Latin1') {
      return CharEncoding.decodeLatin1(buffer);
    }
    if (encoding === 'UTF-7') {
      return decodeUtf7(buffer);
    }
    if (encoding === 'CESU-8') {
      const data =
        stripBom && buffer.length >= 3 && buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf
          ? buffer.subarray(3)
          : buffer;
      return CharEncoding.decodeCesu8(data);
    }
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

    const Encoding = getEncodingLib();
    let fromEnc: EncodingType.Encoding = 'UTF8';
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
      // 2. encoding-japanese で自動判別（未ロード時は UTF-8 として TextDecoder フォールバックしないよう ensureLoaded() 前提）
      const enc = getEncodingLib().detect(buffer);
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
    const fromEncoding: EncodingType.Encoding = 'UNICODE';
    let toEncoding: EncodingType.Encoding = 'UTF8';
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

    // Latin1 (ISO-8859-1): 1バイト <-> U+0000..U+00FF
    if (targetEncoding === 'Latin1') {
      const result = new Uint8Array(text.length);
      for (let i = 0; i < text.length; i++) {
        const code = text.charCodeAt(i);
        result[i] = code <= 0xff ? code : 0x3f;
      }
      return result;
    }

    // UTF-7 (RFC 2152): 自前コーデックで ASCII + Modified Base64 エンコード
    if (targetEncoding === 'UTF-7') {
      return encodeUtf7(text);
    }

    // CESU-8: UTF-16 各コード単位を個別に 1..3 バイト UTF-8 化（サロゲートペアは 3+3 バイト）
    if (targetEncoding === 'CESU-8') {
      const bytes: number[] = [];
      if (options?.bom) {
        bytes.push(0xef, 0xbb, 0xbf);
      }
      for (let i = 0; i < text.length; i++) {
        const code = text.charCodeAt(i);
        if (code < 0x80) {
          bytes.push(code);
        } else if (code < 0x800) {
          bytes.push(0xc0 | (code >>> 6), 0x80 | (code & 0x3f));
        } else {
          bytes.push(
            0xe0 | (code >>> 12),
            0x80 | ((code >>> 6) & 0x3f),
            0x80 | (code & 0x3f)
          );
        }
      }
      return new Uint8Array(bytes);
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

    const Encoding = getEncodingLib();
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
      const Encoding = getEncodingLib();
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
      encoding === 'UTF-16BE' ||
      encoding === 'UTF-7' ||
      encoding === 'CESU-8'
    ) {
      return { lossless: true, lossyCount: 0 };
    }

    if (encoding === 'Latin1') {
      let lossyCount = 0;
      let firstLossyChar: string | undefined;
      let firstLossyIndex: number | undefined;
      for (let i = 0; i < text.length; i++) {
        if (text.charCodeAt(i) > 0xff) {
          if (lossyCount === 0) {
            firstLossyChar = text[i];
            firstLossyIndex = i;
          }
          lossyCount++;
        }
      }
      return lossyCount === 0
        ? { lossless: true, lossyCount: 0 }
        : { lossless: false, firstLossyChar, firstLossyIndex, lossyCount };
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
      case 'UTF-7': return 'UTF-7';
      case 'CESU-8': return 'CESU-8';
      case 'Latin1': return 'Latin1';
    }
  }

  /**
   * 選択テキストの文字化け復旧・文字コード再解釈変換（マクロの *to* 系 9 API 用）。
   * - *toSJIS 系: 入力文字列の各文字コードをバイト列（Latin1）として再解釈し、指定エンコーディングでデコードする。
   * - SJISto* 系: Unicode 文字列を指定エンコーディングのバイト列へエンコードし、Latin1 文字列として表現する
   *   （対応する *toSJIS で再デコードすると往復復元可能）。
   */
  public static convertCodeText(
    text: string,
    mode:
      | 'AutoToSJIS'
      | 'JIStoSJIS'
      | 'EUCtoSJIS'
      | 'CodeCnvUNICODEtoSJIS'
      | 'CodeCnvUNICODEBEtoSJIS'
      | 'UTF8toSJIS'
      | 'UTF7toSJIS'
      | 'SJIStoJIS'
      | 'SJIStoEUC'
      | 'SJIStoUTF8'
      | 'SJIStoUTF7'
  ): string {
    if (!text) return text;
    if (mode === 'SJIStoJIS') {
      const bytes = CharEncoding.encode(text, 'ISO-2022-JP', { bom: false });
      return CharEncoding.decodeWithEncoding(bytes, 'Latin1').text;
    }
    if (mode === 'SJIStoEUC') {
      const bytes = CharEncoding.encode(text, 'EUC-JP', { bom: false });
      return CharEncoding.decodeWithEncoding(bytes, 'Latin1').text;
    }
    if (mode === 'SJIStoUTF8') {
      const bytes = CharEncoding.encode(text, 'UTF-8', { bom: false });
      return CharEncoding.decodeWithEncoding(bytes, 'Latin1').text;
    }
    if (mode === 'SJIStoUTF7') {
      const bytes = CharEncoding.encode(text, 'UTF-7', { bom: false });
      return CharEncoding.decodeWithEncoding(bytes, 'Latin1').text;
    }
    const rawBytes = CharEncoding.encode(text, 'Latin1', { bom: false });
    if (mode === 'AutoToSJIS') {
      return CharEncoding.decode(rawBytes, 'Shift_JIS').text;
    }
    const srcMap: Record<string, CharacterEncoding> = {
      JIStoSJIS: 'ISO-2022-JP',
      EUCtoSJIS: 'EUC-JP',
      CodeCnvUNICODEtoSJIS: 'UTF-16LE',
      CodeCnvUNICODEBEtoSJIS: 'UTF-16BE',
      UTF8toSJIS: 'UTF-8',
      UTF7toSJIS: 'UTF-7',
    };
    return CharEncoding.decodeWithEncoding(rawBytes, srcMap[mode]).text;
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
