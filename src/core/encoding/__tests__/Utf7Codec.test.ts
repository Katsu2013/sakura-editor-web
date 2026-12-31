import { describe, it, expect } from 'vitest';
import { decodeUtf7, encodeUtf7 } from '../Utf7Codec';
import { CharEncoding } from '../CharEncoding';
import { computeSelectedByteLength } from '../../buffer/EditCommands';
import { editorConfigCharsetToEncoding, parseEditorConfig } from '../../config/EditorConfig';

const toAscii = (bytes: Uint8Array): string => Array.from(bytes, (b) => String.fromCharCode(b)).join('');
const fromAscii = (s: string): Uint8Array => Uint8Array.from(s, (ch) => ch.charCodeAt(0));

describe('Utf7Codec (RFC 2152)', () => {
  it('encodes and decodes RFC 2152 examples and Japanese text accurately', () => {
    // RFC 2152 canonical example: "A\u2262\u0391." -> "A+ImIDkQ-."
    const canon = 'A\u2262\u0391.';
    expect(toAscii(encodeUtf7(canon))).toBe('A+ImIDkQ-.');
    expect(decodeUtf7(fromAscii('A+ImIDkQ-.'))).toBe(canon);

    // Literal '+' escapes as '+-'
    expect(toAscii(encodeUtf7('+'))).toBe('+-');
    expect(toAscii(encodeUtf7('1+2=3'))).toBe('1+-2+AD0-3');
    expect(decodeUtf7(fromAscii('1+-2+AD0-3'))).toBe('1+2=3');
    expect(decodeUtf7(fromAscii('1+-2=3'))).toBe('1+2=3'); // Set O accepted directly on decode

    // Japanese + ASCII + CRLF/LF round-trip
    const jp = 'こんにちは世界!\r\nHello (World) / 2026\n日本語テスト';
    expect(decodeUtf7(encodeUtf7(jp))).toBe(jp);

    // NEL / PS / LS survive UTF-7 round-trip
    const extEol = 'A\u0085B\u2028C\u2029D';
    expect(decodeUtf7(encodeUtf7(extEol))).toBe(extEol);

    // RFC 2152 Set D characters remain direct ASCII
    const setD = "AZaz09'(),-./:? \t\r\n";
    expect(toAscii(encodeUtf7(setD))).toBe(setD);
  });

  it('shifts Set O HTML-sensitive characters on encode to prevent tag confusion', () => {
    const html = '<script>alert("x&y")</script>';
    const encoded = toAscii(encodeUtf7(html));
    expect(encoded).not.toContain('<');
    expect(encoded).not.toContain('>');
    expect(encoded).not.toContain('"');
    expect(encoded).not.toContain('&');
    expect(decodeUtf7(fromAscii(encoded))).toBe(html);
  });

  it('handles surrogate pairs and replaces lone surrogates / malformed shifts with U+FFFD without throwing', () => {
    const emoji = 'A\u{1F600}B';
    expect(decodeUtf7(encodeUtf7(emoji))).toBe(emoji);

    // '+' at EOF, incomplete single b64 char, non-zero trailing bits, invalid non-ASCII byte inside shift
    expect(decodeUtf7(fromAscii('+'))).toBe('\uFFFD');
    expect(decodeUtf7(fromAscii('+A-'))).toBe('\uFFFD');
    expect(decodeUtf7(fromAscii('+ADw-'))).toBe('<'); // valid: 0x003C, trailing bits 00
    expect(decodeUtf7(fromAscii('+AD0-'))).toBe('='); // valid: 0x003D, trailing bits 00
    expect(decodeUtf7(fromAscii('+ADx-'))).toBe('<\uFFFD'); // non-zero trailing pad bit (01) -> U+FFFD
    expect(decodeUtf7(fromAscii('+ADz-'))).toBe('<\uFFFD'); // non-zero trailing pad bits (11) -> U+FFFD
    expect(decodeUtf7(fromAscii('+ADx' + '\xFF'))).toContain('\uFFFD');
    expect(decodeUtf7(fromAscii('A+2D0-B'))).toBe('A\uFFFD' + 'B'); // lone high surrogate 0xD83D
  });

  it('integrates with CharEncoding (never auto-detected), lossless check, convertCodeText, byte length, and EditorConfig', async () => {
    await CharEncoding.ensureLoaded();
    const xss = '+ADw-script+AD4-alert(1)+ADw-/script+AD4-';
    // CRITICAL: CharEncoding.decode must NEVER auto-detect UTF-7
    const auto = CharEncoding.decode(fromAscii(xss), 'Shift_JIS');
    expect(auto.encoding).not.toBe('UTF-7');
    expect(auto.text).toBe(xss);

    // Explicit UTF-7 decode & encode
    const explicit = CharEncoding.decodeWithEncoding(fromAscii(xss), 'UTF-7');
    expect(explicit.encoding).toBe('UTF-7');
    expect(explicit.text).toBe('<script>alert(1)</script>');

    expect(CharEncoding.checkLosslessEncoding('日本語😀<>&', 'UTF-7')).toEqual({
      lossless: true,
      lossyCount: 0,
    });
    expect(CharEncoding.getEncodingLabel('UTF-7')).toBe('UTF-7');

    // convertCodeText round-trip (SJIStoUTF7 <-> UTF7toSJIS)
    const sample = '日本語テスト<>&+';
    const asUtf7 = CharEncoding.convertCodeText(sample, 'SJIStoUTF7');
    expect(asUtf7).not.toContain('<');
    expect(CharEncoding.convertCodeText(asUtf7, 'UTF7toSJIS')).toBe(sample);

    // Status bar byte length uses actual UTF-7 length
    expect(computeSelectedByteLength('A\u2262\u0391.', 'UTF-7')).toBe('A+ImIDkQ-.'.length);

    // EditorConfig extension charset mapping
    const parsed = parseEditorConfig('[*.u7]\ncharset = utf-7\n');
    expect(parsed.sections[0].properties.charset).toBe('utf-7');
    expect(editorConfigCharsetToEncoding('utf-7')).toBe('UTF-7');
  });
});
