import { describe, it, expect } from 'vitest';
import {
  extractAccessKeyFromText,
  getEventAccessKey,
} from '../AccessKeyManager';

describe('AccessKeyManager', () => {
  it('extracts single alphanumeric Win32 mnemonic access keys in parentheses', () => {
    expect(extractAccessKeyFromText('追加(A)...')).toBe('A');
    expect(extractAccessKeyFromText('セット名(N):')).toBe('N');
    expect(extractAccessKeyFromText('英大文字小文字区別(C)')).toBe('C');
    expect(extractAccessKeyFromText('(1)...')).toBe('1');
    expect(extractAccessKeyFromText('印刷(p)...')).toBe('P');
    expect(extractAccessKeyFromText('(最大 100 文字)')).toBeNull();
    expect(extractAccessKeyFromText('OK')).toBeNull();
    expect(extractAccessKeyFromText('')).toBeNull();
  });

  it('resolves access key from KeyboardEvent.key and falls back to KeyboardEvent.code under IME/Alt symbols', () => {
    expect(getEventAccessKey({ key: 'a', code: 'KeyA' })).toBe('A');
    expect(getEventAccessKey({ key: 'N', code: 'KeyN' })).toBe('N');
    expect(getEventAccessKey({ key: '1', code: 'Digit1' })).toBe('1');
    // IME オン (Process) や macOS Alt 記号入力 (å 等) でも code から正しく復元
    expect(getEventAccessKey({ key: 'Process', code: 'KeyF' })).toBe('F');
    expect(getEventAccessKey({ key: 'å', code: 'KeyA' })).toBe('A');
    expect(getEventAccessKey({ key: 'Enter', code: 'Enter' })).toBeNull();
  });
});
