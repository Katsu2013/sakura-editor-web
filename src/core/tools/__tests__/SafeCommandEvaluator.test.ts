import { describe, it, expect } from 'vitest';
import { evaluateSafeCommand } from '../SafeCommandEvaluator';

describe('SafeCommandEvaluator', () => {
  it('evaluates built-in utility commands safely', () => {
    const fixedDate = new Date('2026-12-16T09:00:00.000Z');
    expect(evaluateSafeCommand('echo Hello World', fixedDate)).toBe('Hello World');
    expect(evaluateSafeCommand('iso', fixedDate)).toBe('2026-12-16T09:00:00.000Z');
    expect(evaluateSafeCommand('timestamp', fixedDate)).toBe(String(fixedDate.getTime()));
    expect(evaluateSafeCommand('json {"a":1,"b":[2,3]}', fixedDate)).toBe('{\n  "a": 1,\n  "b": [\n    2,\n    3\n  ]\n}');
    expect(evaluateSafeCommand('urlencode a b&c=1', fixedDate)).toBe('a%20b%26c%3D1');
    expect(evaluateSafeCommand('urldecode a%20b%26c%3D1', fixedDate)).toBe('a b&c=1');

    const b64 = evaluateSafeCommand('base64 サクラ', fixedDate);
    expect(evaluateSafeCommand(`unbase64 ${b64}`, fixedDate)).toBe('サクラ');
  });

  it('evaluates arithmetic expressions and safe Math functions', () => {
    expect(evaluateSafeCommand('256 * 1024')).toBe('262144');
    expect(evaluateSafeCommand('(2 + 3) ** 2 - 5')).toBe('20');
    expect(evaluateSafeCommand('-10 + Math.sqrt(16)')).toBe('-6');
    expect(evaluateSafeCommand('max(3, 10, 7)')).toBe('10');
    expect(evaluateSafeCommand('hex(255)')).toBe('0xff');
    expect(evaluateSafeCommand('bin(10)')).toBe('0b1010');
    expect(evaluateSafeCommand('0xff + 1')).toBe('256');
  });

  it('rejects arbitrary JavaScript code and global access attempts', () => {
    expect(() => evaluateSafeCommand('localStorage.getItem("sakura_common_settings")')).toThrow();
    expect(() => evaluateSafeCommand('window.location.href')).toThrow();
    expect(() => evaluateSafeCommand('fetch("https://evil.example")')).toThrow();
    expect(() => evaluateSafeCommand('(function(){ return 1; })()')).toThrow();
    expect(() => evaluateSafeCommand('alert(1)')).toThrow();
    expect(() => evaluateSafeCommand('new Date().toISOString()')).toThrow();
  });
});
