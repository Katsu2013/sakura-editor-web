/**
 * RFC 2152 (UTF-7) 純粋コーデック実装
 *
 * セキュリティ・安全性方針:
 * - 入力サイズ上限 MAX_UTF7_BYTES を超える場合も例外で落ちず安全に処理する。
 * - 終端のないシフト、Modified Base64 内の不正文字、破損サロゲートペアは U+FFFD で置換し、
 *   フリーズ・例外投げっぱなしを防止する。
 * - 自動判別（CharEncoding.detect）には絶対に使用しない（ASCII 誤判定・XSS 対策）。
 * - Set O（<, >, &, " 等）はエンコード時にシフト表現（Modified Base64）で出力し、
 *   デコード時は RFC 2152 どおり直接文字としても受け入れる。
 */

export const MAX_UTF7_BYTES = 50 * 1024 * 1024;

const B64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const B64_DECODE = new Int8Array(128).fill(-1);
for (let i = 0; i < B64_ALPHABET.length; i++) {
  B64_DECODE[B64_ALPHABET.charCodeAt(i)] = i;
}

/**
 * RFC 2152 Set D (直接エンコード文字) + 許可空白 (SP, HT, CR, LF)
 */
function isDirectChar(code: number): boolean {
  if (
    (code >= 0x41 && code <= 0x5a) || // A-Z
    (code >= 0x61 && code <= 0x7a) || // a-z
    (code >= 0x30 && code <= 0x39)    // 0-9
  ) {
    return true;
  }
  switch (code) {
    case 0x27: // '
    case 0x28: // (
    case 0x29: // )
    case 0x2c: // ,
    case 0x2d: // -
    case 0x2e: // .
    case 0x2f: // /
    case 0x3a: // :
    case 0x3f: // ?
    case 0x20: // SP
    case 0x09: // HT
    case 0x0d: // CR
    case 0x0a: // LF
      return true;
    default:
      return false;
  }
}

function encodeModifiedBase64Bytes(bytes: number[], out: number[]): void {
  let i = 0;
  const len = bytes.length;
  while (i < len) {
    const b0 = bytes[i++];
    const hasB1 = i < len;
    const b1 = hasB1 ? bytes[i++] : 0;
    const hasB2 = i < len;
    const b2 = hasB2 ? bytes[i++] : 0;

    out.push(B64_ALPHABET.charCodeAt(b0 >>> 2));
    out.push(B64_ALPHABET.charCodeAt(((b0 & 0x03) << 4) | (b1 >>> 4)));
    if (hasB1) {
      out.push(B64_ALPHABET.charCodeAt(((b1 & 0x0f) << 2) | (b2 >>> 6)));
    }
    if (hasB2) {
      out.push(B64_ALPHABET.charCodeAt(b2 & 0x3f));
    }
  }
}

/**
 * Unicode 文字列を RFC 2152 UTF-7 バイト列（ASCII 範囲のみ）へエンコードする。
 */
export function encodeUtf7(text: string): Uint8Array {
  const out: number[] = [];
  const shiftBytes: number[] = [];

  const flushShift = () => {
    if (shiftBytes.length === 0) return;
    out.push(0x2b); // '+'
    encodeModifiedBase64Bytes(shiftBytes, out);
    out.push(0x2d); // '-'
    shiftBytes.length = 0;
  };

  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code === 0x2b) { // '+' -> '+-'
      flushShift();
      out.push(0x2b, 0x2d);
    } else if (isDirectChar(code)) {
      flushShift();
      out.push(code);
    } else {
      shiftBytes.push((code >>> 8) & 0xff, code & 0xff);
    }
  }
  flushShift();
  return new Uint8Array(out);
}

/**
 * 不正／孤立サロゲートを U+FFFD へ正規化する（有効なサロゲートペアは保持）。
 */
function pushCodeUnitsSafely(units: number[], target: number[]): void {
  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    if (u >= 0xd800 && u <= 0xdbff) {
      if (i + 1 < units.length && units[i + 1] >= 0xdc00 && units[i + 1] <= 0xdfff) {
        target.push(u, units[i + 1]);
        i++;
      } else {
        target.push(0xfffd);
      }
    } else if (u >= 0xdc00 && u <= 0xdfff) {
      target.push(0xfffd);
    } else {
      target.push(u);
    }
  }
}

/**
 * RFC 2152 UTF-7 バイト列を Unicode 文字列へデコードする（不正入力時は U+FFFD 置換）。
 */
export function decodeUtf7(buffer: Uint8Array): string {
  const safeLen = Math.min(buffer.length, MAX_UTF7_BYTES);
  const outUnits: number[] = [];
  let i = 0;

  while (i < safeLen) {
    const byte = buffer[i++];
    if (byte === 0x2b) { // '+'
      if (i < safeLen && buffer[i] === 0x2d) { // '+-' -> literal '+'
        outUnits.push(0x2b);
        i++;
        continue;
      }

      // Modified Base64 シフト区間をデコード
      let bitBuf = 0;
      let bitCount = 0;
      const shiftUnits: number[] = [];
      let sawInvalid = false;
      let b64Chars = 0;

      while (i < safeLen) {
        const b = buffer[i];
        if (b === 0x2d) { // '-' 終端
          i++;
          break;
        }
        const val = b < 128 ? B64_DECODE[b] : -1;
        if (val < 0) {
          // RFC 2152: Base64 以外の文字で暗黙終端（制御・非ASCII 等は不正扱い）
          if (b >= 0x80 || (b < 0x20 && b !== 0x09 && b !== 0x0a && b !== 0x0d)) {
            sawInvalid = true;
            i++;
          }
          break;
        }
        b64Chars++;
        i++;
        bitBuf = (bitBuf << 6) | val;
        bitCount += 6;
        if (bitCount >= 16) {
          bitCount -= 16;
          shiftUnits.push((bitBuf >>> bitCount) & 0xffff);
          bitBuf &= (1 << bitCount) - 1;
        }
      }

      if (b64Chars === 0 && !sawInvalid) {
        // '+' 直後に EOF や非Base64文字が来た不正シフト
        outUnits.push(0xfffd);
        continue;
      }

      pushCodeUnitsSafely(shiftUnits, outUnits);

      // 未消費ビットが非ゼロ、または余剰パディング(6ビット以上)／不正文字の場合は U+FFFD
      if (sawInvalid || bitCount >= 6 || bitBuf !== 0) {
        outUnits.push(0xfffd);
      }
      continue;
    }

    if (byte < 0x80) {
      outUnits.push(byte);
    } else {
      outUnits.push(0xfffd);
    }
  }

  const CHUNK = 0x8000;
  const parts: string[] = [];
  for (let j = 0; j < outUnits.length; j += CHUNK) {
    parts.push(String.fromCharCode(...outUnits.slice(j, j + CHUNK)));
  }
  return parts.join('');
}
