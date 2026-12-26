import { describe, it, expect } from 'vitest';
import { TextTransform } from '../TextTransform';

describe('TextTransform', () => {
  it('converts fullwidth katakana (including ョ and punctuation) to halfwidth accurately', () => {
    expect(TextTransform.zenKataToHan('ショコラ・コーヒー「テスト」')).toBe('ｼｮｺﾗ･ｺｰﾋｰ｢ﾃｽﾄ｣');
    expect(TextTransform.zenKataToHan('ガギグゲゴパピプペポヴ')).toBe('ｶﾞｷﾞｸﾞｹﾞｺﾞﾊﾟﾋﾟﾌﾟﾍﾟﾎﾟｳﾞ');
  });

  it('converts halfwidth katakana (including ｧ-ｮ, ﾔ-ﾖ, ﾗ-ﾛ, dakuten) to fullwidth accurately', () => {
    expect(TextTransform.hanKataToZen('ｼｮｺﾗ･ｺｰﾋｰ｢ﾃｽﾄ｣')).toBe('ショコラ・コーヒー「テスト」');
    expect(TextTransform.hanKataToZen('ｧｨｩｪｫｬｭｮﾔﾕﾖﾗﾘﾙﾚﾛ')).toBe('ァィゥェォャュョヤユヨラリルレロ');
    expect(TextTransform.hanKataToZen('ｶﾞﾊﾟｳﾞ')).toBe('ガパヴ');
  });

  it('converts fullwidth alphanumerics, katakana, and punctuation in toHalfWidth / toFullWidth', () => {
    expect(TextTransform.toHalfWidth('ＡＢＣ１２３　ショコラ・コーヒー「」')).toBe(
      'ABC123 ｼｮｺﾗ･ｺｰﾋｰ｢｣'
    );
    expect(TextTransform.toFullWidth('ABC123 ｼｮｺﾗ･ｺｰﾋｰ｢｣')).toBe(
      'ＡＢＣ１２３　ショコラ・コーヒー「」'
    );
  });

  it('round-trips every single fullwidth katakana character via zenKataToHan and hanKataToZen', () => {
    const allZen =
      'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲンァィゥェォッャュョガギグゲゴザジズゼゾダヂヅデドバビブベボパピプペポヴー・「」';
    const han = TextTransform.zenKataToHan(allZen);
    expect(TextTransform.hanKataToZen(han)).toBe(allZen);
  });
});
