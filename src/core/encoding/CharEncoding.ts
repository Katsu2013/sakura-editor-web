import Encoding from 'encoding-japanese';
import type { CharacterEncoding, LineEnding } from '../buffer/types';

export interface DecodedResult {
  text: string;
  encoding: CharacterEncoding;
  lineEnding: LineEnding;
  hasBom: boolean;
}

export class CharEncoding {
  /**
   * 単一 charCodeAt ループで主要な改行コードを高速・正確に判定する
   * （先頭 '\n' や末尾 '\r' の見落とし・3回の正規表現全走査を排除）
   */
  private static detectLineEnding(text: string): LineEnding {
    let crlfCount = 0;
    let lfCount = 0;
    let crCount = 0;
    const len = text.length;
    for (let i = 0; i < len; i++) {
      const code = text.charCodeAt(i);
      if (code === 13) { // '\r'
        if (i + 1 < len && text.charCodeAt(i + 1) === 10) {
          crlfCount++;
          i++;
        } else {
          crCount++;
        }
      } else if (code === 10) { // '\n'
        lfCount++;
      }
    }
    if (lfCount > crlfCount && lfCount > crCount) return 'LF';
    if (crCount > crlfCount && crCount > lfCount) return 'CR';
    return 'CRLF';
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
      if (encoding === 'UTF-8-BOM' && buffer.length >= 3 && buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf) {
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
          return new TextDecoder('utf-8', { fatal: false }).decode(data);
        } catch {
          // fallback below
        }
      } else if (encoding === 'UTF-16LE') {
        try {
          return new TextDecoder('utf-16le', { fatal: false }).decode(data);
        } catch {
          // fallback below
        }
      } else if (encoding === 'UTF-16BE') {
        try {
          return new TextDecoder('utf-16be', { fatal: false }).decode(data);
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
   */
  public static decode(buffer: Uint8Array): DecodedResult {
    // 1. BOM チェック
    let hasBom = false;
    let detectedEncoding: CharacterEncoding = 'UTF-8';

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
        default:
          detectedEncoding = 'UTF-8';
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
      (encoding === 'UTF-8-BOM' && buffer.length >= 3 && buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf) ||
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

    const unicodeArray = Encoding.stringToCode(text);
    const converted = Encoding.convert(unicodeArray, {
      to: toEncoding,
      from: fromEncoding,
    });

    if (addBom) {
      if (targetEncoding === 'UTF-8-BOM' || targetEncoding === 'UTF-8') {
        const result = new Uint8Array(converted.length + 3);
        result[0] = 0xef;
        result[1] = 0xbb;
        result[2] = 0xbf;
        result.set(converted, 3);
        return result;
      }
      if (targetEncoding === 'UTF-16LE') {
        const result = new Uint8Array(converted.length + 2);
        result[0] = 0xff;
        result[1] = 0xfe;
        result.set(converted, 2);
        return result;
      }
      if (targetEncoding === 'UTF-16BE') {
        const result = new Uint8Array(converted.length + 2);
        result[0] = 0xfe;
        result[1] = 0xff;
        result.set(converted, 2);
        return result;
      }
    }

    return new Uint8Array(converted);
  }

  /**
   * 指定エンコーディングでテキストを文字化け・欠損なく往復エンコードできるかを検証する
   * (Shift_JIS / EUC-JP / ISO-2022-JP で変換不能文字による破壊を防ぐ)
   */
  public static canEncodeLosslessly(text: string, targetEncoding: CharacterEncoding): boolean {
    if (
      targetEncoding === 'UTF-8' ||
      targetEncoding === 'UTF-8-BOM' ||
      targetEncoding === 'UTF-16LE' ||
      targetEncoding === 'UTF-16BE'
    ) {
      return true;
    }
    try {
      const encoded = this.encode(text, targetEncoding);
      const decoded = this.decodeWithEncoding(encoded, targetEncoding);
      return decoded.text === text;
    } catch {
      return false;
    }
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
    for (let i = 0; i < sampleLen; i++) {
      if (buffer[i] === 0x00) {
        // UTF-16 特有の 1 バイト置きの NULL か判定
        const isLikelyUtf16 =
          (i % 2 === 1 && buffer[i] === 0 && buffer[i - 1] !== 0) ||
          (i % 2 === 0 && buffer[i] === 0 && i + 1 < sampleLen && buffer[i + 1] !== 0);
        if (!isLikelyUtf16) {
          return true;
        }
      }
    }
    return false;
  }
}
