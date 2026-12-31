import { describe, it, expect } from 'vitest';
import {
  MAX_EDITORCONFIG_BYTES,
  applyEditorConfigOnSave,
  editorConfigCharsetToEncoding,
  editorConfigEolToLineEnding,
  matchEditorConfigGlob,
  parseEditorConfig,
  resolveEditorConfig,
} from '../EditorConfig';

describe('EditorConfig', () => {
  it('parses comments, root, sections, and normalizes keys/values', () => {
    const raw = `
# top comment
; semicolon comment
ROOT = TRUE

[*]
INDENT_STYLE = SPACE
Indent_Size = 2
End_Of_Line = LF
Charset = UTF-8-BOM
Trim_Trailing_Whitespace = true
Insert_Final_Newline = true
Max_Line_Length = 100

[unclosed
ignored = true

[*.py]
indent_size = 4
tab_width = 8
max_line_length = OFF
`;
    const parsed = parseEditorConfig(raw);
    expect(parsed.root).toBe(true);
    expect(parsed.truncated).toBe(false);
    expect(parsed.sections).toHaveLength(2);
    expect(parsed.sections[0].pattern).toBe('*');
    expect(parsed.sections[0].properties).toEqual({
      indent_style: 'space',
      indent_size: 2,
      end_of_line: 'lf',
      charset: 'utf-8-bom',
      trim_trailing_whitespace: true,
      insert_final_newline: true,
      max_line_length: 100,
    });
    expect(parsed.sections[1].properties).toEqual({
      indent_size: 4,
      tab_width: 8,
      max_line_length: 'off',
    });

    const huge = parseEditorConfig('a'.repeat(MAX_EDITORCONFIG_BYTES + 10));
    expect(huge.truncated).toBe(true);
  });

  it('matches globs (*, **, ?, {a,b}, {num1..num2}, [abc], [!abc]) safely without ReDoS', () => {
    expect(matchEditorConfigGlob('*.ts', 'app.ts')).toBe(true);
    expect(matchEditorConfigGlob('*.ts', 'src/app.ts')).toBe(true);
    expect(matchEditorConfigGlob('*.ts', 'app.js')).toBe(false);
    expect(matchEditorConfigGlob('src/*.ts', 'src/app.ts')).toBe(true);
    expect(matchEditorConfigGlob('src/*.ts', 'src/deep/app.ts')).toBe(false);
    expect(matchEditorConfigGlob('src/**/*.ts', 'src/deep/nested/app.ts')).toBe(true);
    expect(matchEditorConfigGlob('src/**/*.ts', 'src/app.ts')).toBe(false);
    expect(matchEditorConfigGlob('?.txt', 'a.txt')).toBe(true);
    expect(matchEditorConfigGlob('?.txt', 'ab.txt')).toBe(false);
    expect(matchEditorConfigGlob('*.{js,ts}', 'index.ts')).toBe(true);
    expect(matchEditorConfigGlob('*.{js,ts}', 'index.py')).toBe(false);
    expect(matchEditorConfigGlob('file[1-3].txt', 'file2.txt')).toBe(true);
    expect(matchEditorConfigGlob('file[1-3].txt', 'file4.txt')).toBe(false);
    expect(matchEditorConfigGlob('file[!1-3].txt', 'file4.txt')).toBe(true);
    expect(matchEditorConfigGlob('file[!1-3].txt', 'file2.txt')).toBe(false);
    expect(matchEditorConfigGlob('log-{1..5}.txt', 'log-3.txt')).toBe(true);
    expect(matchEditorConfigGlob('log-{1..5}.txt', 'log-6.txt')).toBe(false);
    // Case-sensitive section pattern
    expect(matchEditorConfigGlob('Makefile', 'makefile')).toBe(false);
    // Huge numeric range must return false quickly instead of expanding infinitely
    expect(matchEditorConfigGlob('x-{1..999999}.txt', 'x-1.txt')).toBe(false);
  });

  it('resolves matching sections with last-wins and official indent_size/tab_width rules', () => {
    const parsed = parseEditorConfig(`
[*]
indent_style = space
indent_size = 2
end_of_line = lf
charset = utf-8

[*.go]
indent_style = tab
indent_size = tab
tab_width = 4

[special.go]
indent_size = 8
`);
    expect(resolveEditorConfig(parsed, 'app.ts')).toEqual({
      indentStyle: 'space',
      indentSize: 2,
      tabWidth: 2,
      endOfLine: 'lf',
      charset: 'utf-8',
    });
    expect(resolveEditorConfig(parsed, 'main.go')).toEqual({
      indentStyle: 'tab',
      indentSize: 4,
      tabWidth: 4,
      endOfLine: 'lf',
      charset: 'utf-8',
    });
    expect(resolveEditorConfig(parsed, 'special.go')).toEqual({
      indentStyle: 'tab',
      indentSize: 8,
      tabWidth: 4,
      endOfLine: 'lf',
      charset: 'utf-8',
    });

    expect(editorConfigCharsetToEncoding('utf-8-bom')).toBe('UTF-8-BOM');
    expect(editorConfigCharsetToEncoding('utf-16le')).toBe('UTF-16LE');
    expect(editorConfigCharsetToEncoding('latin1')).toBe('Latin1');
    expect(editorConfigEolToLineEnding('crlf')).toBe('CRLF');
    expect(editorConfigEolToLineEnding('cr')).toBe('CR');
    expect(editorConfigEolToLineEnding('lf')).toBe('LF');
  });

  it('applies trim_trailing_whitespace and insert_final_newline on save while preserving mixed EOLs', () => {
    const input = 'a  \t\r\nb \nc\t\rd\u0085e  ';
    const trimmed = applyEditorConfigOnSave(input, { trimTrailingWhitespace: true }, 'LF');
    expect(trimmed).toBe('a\r\nb\nc\rd\u0085e');

    const withFinal = applyEditorConfigOnSave(
      input,
      { trimTrailingWhitespace: true, insertFinalNewline: true },
      'CRLF'
    );
    expect(withFinal).toBe('a\r\nb\nc\rd\u0085e\r\n');

    // Does not double-append final newline
    expect(applyEditorConfigOnSave('hello\n', { insertFinalNewline: true }, 'CRLF')).toBe('hello\n');
    // Does not add newline to empty document
    expect(applyEditorConfigOnSave('', { insertFinalNewline: true }, 'LF')).toBe('');
  });
});
