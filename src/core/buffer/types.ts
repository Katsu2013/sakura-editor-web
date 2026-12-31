export type LineEnding = 'CRLF' | 'LF' | 'CR' | 'NEL' | 'PS' | 'LS';

export const VALID_LINE_ENDINGS: readonly LineEnding[] = ['CRLF', 'LF', 'CR', 'NEL', 'PS', 'LS'];

export function lineEndingToString(ending: LineEnding): string {
  switch (ending) {
    case 'CRLF': return '\r\n';
    case 'LF': return '\n';
    case 'CR': return '\r';
    case 'NEL': return '\u0085';
    case 'PS': return '\u2029';
    case 'LS': return '\u2028';
  }
}

export function lineEndingLength(ending: LineEnding): number {
  return ending === 'CRLF' ? 2 : 1;
}

export type CharacterEncoding =
  | 'UTF-8'
  | 'UTF-8-BOM'
  | 'Shift_JIS'
  | 'EUC-JP'
  | 'ISO-2022-JP'
  | 'UTF-16LE'
  | 'UTF-16BE'
  | 'UTF-7'
  | 'CESU-8'
  | 'Latin1';

export interface Position {
  line: number; // 0-based logical line
  column: number; // 0-based logical column (character index in line)
}

export interface VisualPosition {
  visualLine: number; // 0-based display row (after wrapping)
  visualColumn: number; // 0-based visual column (half-width units: 1 for ASCII, 2 for full-width)
}

export interface SelectionRange {
  start: Position;
  end: Position;
  isBoxSelect: boolean; // Alt + Drag 矩形選択フラグ
  boxStartCol?: number; // 矩形選択開始桁
  boxEndCol?: number;   // 矩形選択終了桁
}

export interface EditOperation {
  range: SelectionRange;
  text: string;
}
