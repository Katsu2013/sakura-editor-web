import { beforeAll, describe, it, expect } from 'vitest';
import { CharEncoding } from '../CharEncoding';

describe('CharEncoding', () => {
  beforeAll(async () => {
    await CharEncoding.ensureLoaded();
  });
  const testText = 'サクラエディタ Web版 (CRLF)\r\n日本語 Shift_JIS & UTF-8';

  it('correctly encodes and decodes Shift_JIS', () => {
    const encoded = CharEncoding.encode(testText, 'Shift_JIS');
    expect(encoded).toBeInstanceOf(Uint8Array);
    expect(encoded.length).toBeGreaterThan(0);

    const decoded = CharEncoding.decode(encoded);
    expect(decoded.encoding).toBe('Shift_JIS');
    expect(decoded.text).toBe(testText);
    expect(decoded.lineEnding).toBe('CRLF');
  });

  it('correctly encodes and decodes UTF-8 with BOM', () => {
    const encoded = CharEncoding.encode(testText, 'UTF-8-BOM');
    // First 3 bytes must be UTF-8 BOM: EF BB BF
    expect(encoded[0]).toBe(0xef);
    expect(encoded[1]).toBe(0xbb);
    expect(encoded[2]).toBe(0xbf);

    const decoded = CharEncoding.decode(encoded);
    expect(decoded.hasBom).toBe(true);
    expect(decoded.encoding).toBe('UTF-8-BOM');
    expect(decoded.text).toBe(testText);
  });

  it('correctly encodes and decodes UTF-16LE with BOM', () => {
    const encoded = CharEncoding.encode(testText, 'UTF-16LE');
    // First 2 bytes must be UTF-16LE BOM: FF FE
    expect(encoded[0]).toBe(0xff);
    expect(encoded[1]).toBe(0xfe);

    const decoded = CharEncoding.decode(encoded);
    expect(decoded.hasBom).toBe(true);
    expect(decoded.encoding).toBe('UTF-16LE');
    expect(decoded.text).toBe(testText);
  });

  it('correctly encodes and decodes EUC-JP', () => {
    const encoded = CharEncoding.encode(testText, 'EUC-JP');
    const decoded = CharEncoding.decode(encoded);
    expect(decoded.encoding).toBe('EUC-JP');
    expect(decoded.text).toBe(testText);
  });

  it('detects LF and CR line endings accurately', () => {
    const lfText = '行1\n行2\n行3';
    const lfBytes = CharEncoding.encode(lfText, 'UTF-8');
    const lfDecoded = CharEncoding.decode(lfBytes);
    expect(lfDecoded.lineEnding).toBe('LF');

    const crText = '行1\r行2\r行3';
    const crBytes = CharEncoding.encode(crText, 'UTF-8');
    const crDecoded = CharEncoding.decode(crBytes);
    expect(crDecoded.lineEnding).toBe('CR');
  });

  it('detects lossless vs lossy encoding accurately for Shift_JIS and UTF-8', () => {
    expect(CharEncoding.canEncodeLosslessly('こんにちは世界', 'Shift_JIS')).toBe(true);
    expect(CharEncoding.canEncodeLosslessly('🌸絵文字テスト', 'Shift_JIS')).toBe(false);
    expect(CharEncoding.canEncodeLosslessly('🌸絵文字テスト', 'UTF-8')).toBe(true);
  });

  it('detects leading LF and trailing CR line endings accurately', () => {
    expect(CharEncoding.decode(CharEncoding.encode('\nleading', 'UTF-8')).lineEnding).toBe('LF');
    expect(CharEncoding.decode(CharEncoding.encode('trailing\r', 'UTF-8')).lineEnding).toBe('CR');
    expect(CharEncoding.decode(CharEncoding.encode('a\r\nb', 'UTF-8')).lineEnding).toBe('CRLF');
  });

  it('supports encoding UTF-16LE and UTF-16BE without BOM when bom: false is passed', () => {
    const leNoBom = CharEncoding.encode('AB', 'UTF-16LE', { bom: false });
    expect(Array.from(leNoBom)).toEqual([0x41, 0x00, 0x42, 0x00]);

    const beNoBom = CharEncoding.encode('AB', 'UTF-16BE', { bom: false });
    expect(Array.from(beNoBom)).toEqual([0x00, 0x41, 0x00, 0x42]);

    const leWithBom = CharEncoding.encode('AB', 'UTF-16LE', { bom: true });
    expect(Array.from(leWithBom.slice(0, 2))).toEqual([0xff, 0xfe]);
  });

  it('detects the first line break on mixed-EOL inputs per Sakura Editor spec (C15)', () => {
    expect(CharEncoding.decode(CharEncoding.encode('A\r\nB\nC\n', 'UTF-8')).lineEnding).toBe('CRLF');
    expect(CharEncoding.decode(CharEncoding.encode('A\rB\nC', 'UTF-8')).lineEnding).toBe('CR');
    expect(CharEncoding.decode(CharEncoding.encode('A\nB\r\nC\r\n', 'UTF-8')).lineEnding).toBe('LF');
    expect(CharEncoding.decode(CharEncoding.encode('no-newline', 'UTF-8')).lineEnding).toBe('CRLF');
  });

  it('maps authentic Sakura Editor ECodeType values (6=UTF-16BE, 5=UTF-7 RFC 2152)', () => {
    expect(CharEncoding.sakuraCodeTypeToEncoding(0)).toBe('Shift_JIS');
    expect(CharEncoding.sakuraCodeTypeToEncoding(1)).toBe('ISO-2022-JP');
    expect(CharEncoding.sakuraCodeTypeToEncoding(2)).toBe('EUC-JP');
    expect(CharEncoding.sakuraCodeTypeToEncoding(3)).toBe('UTF-16LE');
    expect(CharEncoding.sakuraCodeTypeToEncoding(4, false)).toBe('UTF-8');
    expect(CharEncoding.sakuraCodeTypeToEncoding(4, true)).toBe('UTF-8-BOM');
    expect(CharEncoding.sakuraCodeTypeToEncoding(5)).toBe('UTF-7');
    expect(CharEncoding.encodingToSakuraCodeType('UTF-7')).toBe(5);
    expect(CharEncoding.sakuraCodeTypeToEncoding(6)).toBe('UTF-16BE');
    expect(CharEncoding.encodingToSakuraCodeType('UTF-16BE')).toBe(6);
  });

  it('checkLosslessEncoding detects unrepresentable chars without false warnings on CP932 & wave dash (S08)', () => {
    // Unicode encodings are always lossless
    for (const enc of ['UTF-8', 'UTF-8-BOM', 'UTF-16LE', 'UTF-16BE'] as const) {
      expect(CharEncoding.checkLosslessEncoding('A😀B①㈱髙～〜', enc)).toEqual({
        lossless: true,
        lossyCount: 0,
      });
    }

    // Valid CP932 extended characters and wave dash / fullwidth tilde should NOT trigger false warnings
    const cp932Valid = '日本語①②㈱髙～〜－―?ABC123';
    for (const enc of ['Shift_JIS', 'EUC-JP', 'ISO-2022-JP'] as const) {
      expect(CharEncoding.checkLosslessEncoding(cp932Valid, enc)).toEqual({
        lossless: true,
        lossyCount: 0,
      });
      expect(CharEncoding.canEncodeLosslessly(cp932Valid, enc)).toBe(true);
    }

    // Unrepresentable emoji and astral characters must be caught with exact position and count
    for (const enc of ['Shift_JIS', 'EUC-JP', 'ISO-2022-JP'] as const) {
      const res = CharEncoding.checkLosslessEncoding('A😀B', enc);
      expect(res).toEqual({
        lossless: false,
        firstLossyChar: '😀',
        firstLossyIndex: 1,
        lossyCount: 1,
      });
      expect(CharEncoding.canEncodeLosslessly('A😀B', enc)).toBe(false);

      const multi = CharEncoding.checkLosslessEncoding('あ😀い🌸€', enc);
      expect(multi.lossless).toBe(false);
      expect(multi.firstLossyChar).toBe('😀');
      expect(multi.firstLossyIndex).toBe(1);
      expect(multi.lossyCount).toBe(3);
    }
  });

  it('uses fallbackEncoding for pure ASCII buffers without BOM and preserves BOM in decodeWithEncoding(UTF-8) (C29)', () => {
    const asciiBytes = new Uint8Array([0x48, 0x65, 0x6c, 0x6c, 0x6f]); // "Hello"

    // Default fallback remains UTF-8 for backward compatibility
    const defaultDecoded = CharEncoding.decode(asciiBytes);
    expect(defaultDecoded.encoding).toBe('UTF-8');
    expect(defaultDecoded.text).toBe('Hello');
    expect(defaultDecoded.hasBom).toBe(false);

    // Explicit fallbackEncoding applies to ASCII-only and empty buffers
    const sjisFallback = CharEncoding.decode(asciiBytes, 'Shift_JIS');
    expect(sjisFallback.encoding).toBe('Shift_JIS');
    expect(sjisFallback.text).toBe('Hello');
    expect(sjisFallback.hasBom).toBe(false);

    const emptyFallback = CharEncoding.decode(new Uint8Array(0), 'EUC-JP');
    expect(emptyFallback.encoding).toBe('EUC-JP');
    expect(emptyFallback.text).toBe('');

    // Explicit BOM still overrides fallbackEncoding
    const utf8BomBytes = new Uint8Array([0xef, 0xbb, 0xbf, 0x41]);
    const bomAuto = CharEncoding.decode(utf8BomBytes, 'Shift_JIS');
    expect(bomAuto.encoding).toBe('UTF-8-BOM');
    expect(bomAuto.hasBom).toBe(true);
    expect(bomAuto.text).toBe('A');

    // decodeWithEncoding(..., 'UTF-8') strips leading EF BB BF and reports hasBom: true (S27)
    const forcedUtf8 = CharEncoding.decodeWithEncoding(utf8BomBytes, 'UTF-8');
    expect(forcedUtf8.hasBom).toBe(true);
    expect(forcedUtf8.text).toBe('A');

    // decodeWithEncoding(..., 'UTF-8-BOM') strips BOM and reports hasBom: true
    const forcedUtf8Bom = CharEncoding.decodeWithEncoding(utf8BomBytes, 'UTF-8-BOM');
    expect(forcedUtf8Bom.hasBom).toBe(true);
    expect(forcedUtf8Bom.text).toBe('A');
  });

  it('encodes UTF-16LE and UTF-16BE natively with exact bytes for surrogate pairs and BOM on/off (P17 + S10)', () => {
    const sample = 'Aあ😀'; // 'A' (0x0041), 'あ' (0x3042), '😀' (0xD83D 0xDE00)

    const leNoBom = CharEncoding.encode(sample, 'UTF-16LE', { bom: false });
    expect(Array.from(leNoBom)).toEqual([
      0x41, 0x00,
      0x42, 0x30,
      0x3d, 0xd8,
      0x00, 0xde,
    ]);
    expect(CharEncoding.decodeWithEncoding(leNoBom, 'UTF-16LE').text).toBe(sample);
    expect(CharEncoding.decodeWithEncoding(leNoBom, 'UTF-16LE').hasBom).toBe(false);

    const leBom = CharEncoding.encode(sample, 'UTF-16LE', { bom: true });
    expect(Array.from(leBom)).toEqual([
      0xff, 0xfe,
      0x41, 0x00,
      0x42, 0x30,
      0x3d, 0xd8,
      0x00, 0xde,
    ]);
    expect(CharEncoding.decode(leBom).text).toBe(sample);
    expect(CharEncoding.decode(leBom).hasBom).toBe(true);

    const beNoBom = CharEncoding.encode(sample, 'UTF-16BE', { bom: false });
    expect(Array.from(beNoBom)).toEqual([
      0x00, 0x41,
      0x30, 0x42,
      0xd8, 0x3d,
      0xde, 0x00,
    ]);
    expect(CharEncoding.decodeWithEncoding(beNoBom, 'UTF-16BE').text).toBe(sample);
    expect(CharEncoding.decodeWithEncoding(beNoBom, 'UTF-16BE').hasBom).toBe(false);

    const beBom = CharEncoding.encode(sample, 'UTF-16BE', { bom: true });
    expect(Array.from(beBom)).toEqual([
      0xfe, 0xff,
      0x00, 0x41,
      0x30, 0x42,
      0xd8, 0x3d,
      0xde, 0x00,
    ]);
    expect(CharEncoding.decode(beBom).text).toBe(sample);
    expect(CharEncoding.decode(beBom).hasBom).toBe(true);
  });

  it('detects isolated null bytes in checkHasNullBytes while allowing BOM-less UTF-16 (S27) and decodes SJIS/EUC/JIS natively (P29)', () => {
    const withNull = new TextEncoder().encode('hello\0world');
    expect(CharEncoding.checkHasNullBytes(withNull)).toBe(true);

    // Even-length binary with a single null byte is still binary
    const evenNull = new Uint8Array([0x61, 0x62, 0x63, 0x64, 0x00, 0x65, 0x66, 0x67]);
    expect(CharEncoding.checkHasNullBytes(evenNull)).toBe(true);

    // BOM-less UTF-16LE / BE ASCII text should not be flagged as binary
    const utf16LeNoBom = CharEncoding.encode('hello world', 'UTF-16LE', { bom: false });
    expect(CharEncoding.checkHasNullBytes(utf16LeNoBom)).toBe(false);
    const utf16BeNoBom = CharEncoding.encode('hello world', 'UTF-16BE', { bom: false });
    expect(CharEncoding.checkHasNullBytes(utf16BeNoBom)).toBe(false);

    // Round-trip Shift_JIS / EUC-JP / ISO-2022-JP via native TextDecoder fast path
    for (const enc of ['Shift_JIS', 'EUC-JP', 'ISO-2022-JP'] as const) {
      const encoded = CharEncoding.encode('こんにちは世界', enc);
      const decoded = CharEncoding.decodeWithEncoding(encoded, enc);
      expect(decoded.text).toBe('こんにちは世界');
    }
  });

  it('supports Latin1 (CODE_LATIN1=8) and CESU-8 (CODE_CESU8=7) round-trip and lossy checks (Phase 5)', () => {
    expect(CharEncoding.sakuraCodeTypeToEncoding(7)).toBe('CESU-8');
    expect(CharEncoding.sakuraCodeTypeToEncoding(8)).toBe('Latin1');
    expect(CharEncoding.encodingToSakuraCodeType('CESU-8')).toBe(7);
    expect(CharEncoding.encodingToSakuraCodeType('Latin1')).toBe(8);

    // Latin1: 0x00..0xFF 1:1 round-trip and lossy detection for >0xFF
    const latinSample = 'Café résumé £100 ©';
    const latinBytes = CharEncoding.encode(latinSample, 'Latin1');
    expect(CharEncoding.decodeWithEncoding(latinBytes, 'Latin1').text).toBe(latinSample);
    expect(CharEncoding.checkLosslessEncoding(latinSample, 'Latin1')).toEqual({ lossless: true, lossyCount: 0 });
    expect(CharEncoding.checkLosslessEncoding('abcあ', 'Latin1').lossless).toBe(false);

    // CESU-8: emoji U+1F600 (D83D DE00) encodes as two 3-byte UTF-8 sequences
    const cesuSample = 'Aあ😀';
    const cesuBytes = CharEncoding.encode(cesuSample, 'CESU-8');
    expect(Array.from(cesuBytes)).toEqual([
      0x41,
      0xe3, 0x81, 0x82,
      0xed, 0xa0, 0xbd,
      0xed, 0xb8, 0x80,
    ]);
    expect(CharEncoding.decodeWithEncoding(cesuBytes, 'CESU-8').text).toBe(cesuSample);
    expect(CharEncoding.checkLosslessEncoding(cesuSample, 'CESU-8')).toEqual({ lossless: true, lossyCount: 0 });
  });

  it('round-trips Japanese text through convertCodeText (SJISto* <-> *toSJIS)', () => {
    const sample = '日本語テスト123';
    expect(CharEncoding.convertCodeText(CharEncoding.convertCodeText(sample, 'SJIStoUTF8'), 'UTF8toSJIS')).toBe(sample);
    expect(CharEncoding.convertCodeText(CharEncoding.convertCodeText(sample, 'SJIStoEUC'), 'EUCtoSJIS')).toBe(sample);
    expect(CharEncoding.convertCodeText(CharEncoding.convertCodeText(sample, 'SJIStoJIS'), 'JIStoSJIS')).toBe(sample);
    expect(CharEncoding.convertCodeText(CharEncoding.convertCodeText(sample, 'SJIStoUTF8'), 'AutoToSJIS')).toBe(sample);
  });

  it('round-trips NEL/PS/LS byte-exactly on Unicode encodings and flags lossy non-Unicode encodings', () => {
    const cases: Array<{ eol: 'NEL' | 'PS' | 'LS'; ch: string; utf8: number[]; utf16le: number[]; utf16be: number[] }> = [
      { eol: 'NEL', ch: '\u0085', utf8: [0xc2, 0x85], utf16le: [0x85, 0x00], utf16be: [0x00, 0x85] },
      { eol: 'PS', ch: '\u2029', utf8: [0xe2, 0x80, 0xa9], utf16le: [0x29, 0x20], utf16be: [0x20, 0x29] },
      { eol: 'LS', ch: '\u2028', utf8: [0xe2, 0x80, 0xa8], utf16le: [0x28, 0x20], utf16be: [0x20, 0x28] },
    ];

    for (const c of cases) {
      const text = `A${c.ch}B`;

      const u8 = CharEncoding.encode(text, 'UTF-8');
      expect(Array.from(u8)).toEqual([0x41, ...c.utf8, 0x42]);
      const decU8 = CharEncoding.decodeWithEncoding(u8, 'UTF-8');
      expect(decU8.text).toBe(text);
      expect(decU8.lineEnding).toBe(c.eol);

      const u8b = CharEncoding.encode(text, 'UTF-8-BOM');
      expect(Array.from(u8b)).toEqual([0xef, 0xbb, 0xbf, 0x41, ...c.utf8, 0x42]);
      const decU8b = CharEncoding.decodeWithEncoding(u8b, 'UTF-8-BOM');
      expect(decU8b.text).toBe(text);
      expect(decU8b.lineEnding).toBe(c.eol);

      const u16le = CharEncoding.encode(text, 'UTF-16LE', { bom: true });
      expect(Array.from(u16le)).toEqual([0xff, 0xfe, 0x41, 0x00, ...c.utf16le, 0x42, 0x00]);
      const decLe = CharEncoding.decodeWithEncoding(u16le, 'UTF-16LE');
      expect(decLe.text).toBe(text);
      expect(decLe.lineEnding).toBe(c.eol);

      const u16be = CharEncoding.encode(text, 'UTF-16BE', { bom: true });
      expect(Array.from(u16be)).toEqual([0xfe, 0xff, 0x00, 0x41, ...c.utf16be, 0x00, 0x42]);
      const decBe = CharEncoding.decodeWithEncoding(u16be, 'UTF-16BE');
      expect(decBe.text).toBe(text);
      expect(decBe.lineEnding).toBe(c.eol);

      const cesu = CharEncoding.encode(text, 'CESU-8');
      expect(Array.from(cesu)).toEqual([0x41, ...c.utf8, 0x42]);
      const decCesu = CharEncoding.decodeWithEncoding(cesu, 'CESU-8');
      expect(decCesu.text).toBe(text);
      expect(decCesu.lineEnding).toBe(c.eol);

      // Japanese non-Unicode encodings cannot represent NEL/PS/LS and MUST be flagged lossy
      expect(CharEncoding.checkLosslessEncoding(text, 'Shift_JIS').lossless).toBe(false);
      expect(CharEncoding.checkLosslessEncoding(text, 'EUC-JP').lossless).toBe(false);
      expect(CharEncoding.checkLosslessEncoding(text, 'ISO-2022-JP').lossless).toBe(false);
    }

    // Latin1: NEL (U+0085) is 0x85 lossless, whereas PS/LS (>0xFF) must be flagged lossy
    const nelLatin = CharEncoding.encode('A\u0085B', 'Latin1');
    expect(Array.from(nelLatin)).toEqual([0x41, 0x85, 0x42]);
    expect(CharEncoding.decodeWithEncoding(nelLatin, 'Latin1').lineEnding).toBe('NEL');
    expect(CharEncoding.checkLosslessEncoding('A\u0085B', 'Latin1').lossless).toBe(true);
    expect(CharEncoding.checkLosslessEncoding('A\u2029B', 'Latin1').lossless).toBe(false);
    expect(CharEncoding.checkLosslessEncoding('A\u2028B', 'Latin1').lossless).toBe(false);

    // Regression: standard CRLF/LF/CR detection unchanged
    expect(CharEncoding.decodeWithEncoding(CharEncoding.encode('a\r\nb', 'UTF-8'), 'UTF-8').lineEnding).toBe('CRLF');
    expect(CharEncoding.decodeWithEncoding(CharEncoding.encode('a\nb', 'UTF-8'), 'UTF-8').lineEnding).toBe('LF');
    expect(CharEncoding.decodeWithEncoding(CharEncoding.encode('a\rb', 'UTF-8'), 'UTF-8').lineEnding).toBe('CR');
  });
});
