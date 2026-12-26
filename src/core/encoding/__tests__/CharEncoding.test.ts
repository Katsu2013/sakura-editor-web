import { describe, it, expect } from 'vitest';
import { CharEncoding } from '../CharEncoding';

describe('CharEncoding', () => {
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
});
