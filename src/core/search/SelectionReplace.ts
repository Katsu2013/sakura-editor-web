import { TextBuffer } from '../buffer/TextBuffer';
import { lineEndingToString, type LineEnding, type Position, type SelectionRange } from '../buffer/types';
import { replaceTextForGrep } from './GrepEngine';
import { SearchEngine, type SearchOptions } from './SearchEngine';

export type SelectionReplaceTarget = 'selected' | 'head' | 'tail' | 'delete';

export interface SelectionReplaceResult {
  status: 'no-selection' | 'invalid-regex' | 'no-match' | 'replaced' | 'deleted';
  count: number;
  error?: string;
  newCursor?: Position;
}

function eolToString(eol: LineEnding): string {
  return lineEndingToString(eol);
}

function replaceSegment(
  segmentText: string,
  options: SearchOptions,
  rawRepl: string,
  target: Exclude<SelectionReplaceTarget, 'delete'>,
  literalRegex: RegExp | null
): { text: string; count: number } {
  if (options.isRegex) {
    const wrapMode = target === 'head' || target === 'tail' ? target : undefined;
    const res = replaceTextForGrep(segmentText, options, rawRepl, 2000, wrapMode);
    return { text: res.newText, count: res.replacedCount };
  }

  if (!literalRegex) {
    return { text: segmentText, count: 0 };
  }

  let count = 0;
  literalRegex.lastIndex = 0;
  const text = segmentText.replace(literalRegex, (matched) => {
    count++;
    if (target === 'head') return rawRepl + matched;
    if (target === 'tail') return matched + rawRepl;
    return rawRepl;
  });
  return { text, count };
}

/**
 * 選択範囲内すべて置換（通常選択・矩形選択・未選択ガード・各行改行コード保持・単一 Undo 対応）
 *
 * - 未選択または空選択の場合はバッファを一切変更せず `status: 'no-selection'` を返す。
 * - 矩形選択 (`isBoxSelect`) では各行の選択列範囲のみを置換・判定し、矩形外の文字と全行の改行コードを保持する。
 * - `onBeforeMutate` は実変更が 1 件以上確定した直前に 1 回だけ呼ばれる（Undo 1 操作で全体復元可能）。
 */
export function replaceInSelection(
  buffer: TextBuffer,
  selection: SelectionRange | null,
  options: SearchOptions,
  replaceText: string,
  target: SelectionReplaceTarget = 'selected',
  tabSize: number = 4,
  onBeforeMutate?: () => void
): SelectionReplaceResult {
  if (!selection) {
    return { status: 'no-selection', count: 0 };
  }

  const regexRes = SearchEngine.buildRegexWithError(options, 'g');
  if (!regexRes.regex) {
    return { status: 'invalid-regex', count: 0, error: regexRes.error };
  }

  const rawRepl = replaceText;
  const processedRepl = options.isRegex
    ? SearchEngine.processRegexReplaceText(replaceText)
    : replaceText;

  // 1. 矩形選択 (BoxSelect)
  if (
    selection.isBoxSelect &&
    selection.boxStartCol !== undefined &&
    selection.boxEndCol !== undefined
  ) {
    const lineCount = buffer.getLineCount();
    const sLine = Math.max(0, Math.min(selection.start.line, selection.end.line, lineCount - 1));
    const eLine = Math.max(0, Math.min(Math.max(selection.start.line, selection.end.line), lineCount - 1));
    const sCol = Math.min(selection.boxStartCol, selection.boxEndCol);
    const eCol = Math.max(selection.boxStartCol, selection.boxEndCol);

    if (sCol === eCol) {
      return { status: 'no-selection', count: 0 };
    }

    if (target === 'delete') {
      const matchedLines: number[] = [];
      for (let l = sLine; l <= eLine; l++) {
        const lineText = buffer.getLine(l);
        const { startIdx, endIdx } = TextBuffer.visualColsToCharRange(lineText, sCol, eCol, tabSize);
        if (startIdx >= endIdx) continue;
        const mid = lineText.slice(startIdx, endIdx);
        regexRes.regex.lastIndex = 0;
        if (regexRes.regex.test(mid)) {
          matchedLines.push(l);
        }
      }
      if (matchedLines.length === 0) {
        return { status: 'no-match', count: 0 };
      }
      onBeforeMutate?.();
      buffer.deleteLines(matchedLines);
      const nextLine = Math.min(sLine, Math.max(0, buffer.getLineCount() - 1));
      return { status: 'deleted', count: matchedLines.length, newCursor: { line: nextLine, column: 0 } };
    }

    const literalRegex = options.isRegex ? null : SearchEngine.buildRegex(options, 'g');
    const updates: Array<{
      line: number;
      startIdx: number;
      endIdx: number;
      left: string;
      replaced: string;
      right: string;
    }> = [];
    let totalCount = 0;

    for (let l = sLine; l <= eLine; l++) {
      const lineText = buffer.getLine(l);
      const { startIdx, endIdx } = TextBuffer.visualColsToCharRange(lineText, sCol, eCol, tabSize);
      if (startIdx >= endIdx) continue;
      const left = lineText.slice(0, startIdx);
      const mid = lineText.slice(startIdx, endIdx);
      const right = lineText.slice(endIdx);
      const res = replaceSegment(mid, options, rawRepl, target, literalRegex);
      if (res.count > 0) {
        totalCount += res.count;
        updates.push({ line: l, startIdx, endIdx, left, replaced: res.text, right });
      }
    }

    if (totalCount === 0) {
      return { status: 'no-match', count: 0 };
    }

    onBeforeMutate?.();
    const hasNewlineInsert = updates.some((u) => u.replaced.includes('\n') || u.replaced.includes('\r'));
    let finalCursor: Position = { line: sLine, column: 0 };

    if (!hasNewlineInsert) {
      for (const u of updates) {
        buffer.replaceLine(u.line, u.left + u.replaced + u.right);
        finalCursor = { line: u.line, column: u.left.length + u.replaced.length };
      }
    } else {
      // 置換結果に改行が含まれる場合は下位行から適用し、上位行番号のずれと行バッファ不変条件を守る
      for (let idx = updates.length - 1; idx >= 0; idx--) {
        const u = updates[idx];
        buffer.deleteRange({
          start: { line: u.line, column: u.startIdx },
          end: { line: u.line, column: u.endIdx },
          isBoxSelect: false,
        });
        const insertedEnd = buffer.insert({ line: u.line, column: u.startIdx }, u.replaced);
        if (idx === updates.length - 1) {
          finalCursor = insertedEnd;
        }
      }
    }

    return { status: 'replaced', count: totalCount, newCursor: finalCursor };
  }

  // 2. 通常のストリーム選択
  const isReversed =
    selection.start.line > selection.end.line ||
    (selection.start.line === selection.end.line && selection.start.column > selection.end.column);
  const normStart = isReversed ? selection.end : selection.start;
  const normEnd = isReversed ? selection.start : selection.end;

  if (normStart.line === normEnd.line && normStart.column === normEnd.column) {
    return { status: 'no-selection', count: 0 };
  }

  if (target === 'delete') {
    const sLine = normStart.line;
    const eLine = normEnd.column === 0 && normEnd.line > sLine ? normEnd.line - 1 : normEnd.line;
    const matchedLines: number[] = [];
    for (let l = sLine; l <= eLine; l++) {
      const lineText = buffer.getLine(l);
      const segStart = l === normStart.line ? normStart.column : 0;
      const segEnd = l === normEnd.line ? normEnd.column : lineText.length;
      const seg = lineText.slice(segStart, segEnd);
      regexRes.regex.lastIndex = 0;
      if (regexRes.regex.test(seg)) {
        matchedLines.push(l);
      }
    }
    if (matchedLines.length === 0) {
      return { status: 'no-match', count: 0 };
    }
    onBeforeMutate?.();
    buffer.deleteLines(matchedLines);
    const nextLine = Math.min(sLine, Math.max(0, buffer.getLineCount() - 1));
    return { status: 'deleted', count: matchedLines.length, newCursor: { line: nextLine, column: 0 } };
  }

  const isMultiLineQuery =
    options.query.includes('\n') ||
    options.query.includes('\r') ||
    (options.isRegex && (options.query.includes('\\n') || options.query.includes('\\r') || options.query.includes('\\R')));
  const hasNewlineInRepl = processedRepl.includes('\n') || processedRepl.includes('\r');

  // 単一行検索かつ改行を挿入しない置換は行単位で適用し、混在改行コードを含めて完全保持する
  if (!isMultiLineQuery && !hasNewlineInRepl) {
    const literalRegex = options.isRegex ? null : SearchEngine.buildRegex(options, 'g');
    const updates: Array<{ line: number; text: string; endCol: number }> = [];
    let totalCount = 0;

    for (let l = normStart.line; l <= normEnd.line; l++) {
      const lineText = buffer.getLine(l);
      const segStart = l === normStart.line ? Math.min(normStart.column, lineText.length) : 0;
      const segEnd = l === normEnd.line ? Math.min(normEnd.column, lineText.length) : lineText.length;
      if (l === normEnd.line && segEnd === 0 && normEnd.line > normStart.line) {
        continue;
      }
      const left = lineText.slice(0, segStart);
      const mid = lineText.slice(segStart, segEnd);
      const right = lineText.slice(segEnd);
      const res = replaceSegment(mid, options, rawRepl, target, literalRegex);
      if (res.count > 0) {
        totalCount += res.count;
        updates.push({
          line: l,
          text: left + res.text + right,
          endCol: left.length + res.text.length,
        });
      }
    }

    if (totalCount === 0) {
      return { status: 'no-match', count: 0 };
    }

    onBeforeMutate?.();
    for (const u of updates) {
      buffer.replaceLine(u.line, u.text);
    }
    const last = updates[updates.length - 1];
    return {
      status: 'replaced',
      count: totalCount,
      newCursor: { line: last.line, column: last.endCol },
    };
  }

  // 複数行にまたがる検索・改行挿入を含む置換: 各行の実際の改行コードを維持して連結
  let selText = '';
  for (let l = normStart.line; l <= normEnd.line; l++) {
    const lineText = buffer.getLine(l);
    const segStart = l === normStart.line ? Math.min(normStart.column, lineText.length) : 0;
    const segEnd = l === normEnd.line ? Math.min(normEnd.column, lineText.length) : lineText.length;
    selText += lineText.slice(segStart, segEnd);
    if (l < normEnd.line) {
      selText += eolToString(buffer.getLineEnding(l));
    }
  }

  const lineRegex = options.isRegex ? null : SearchEngine.buildRegex(options, 'gm');
  const res = replaceSegment(selText, options, rawRepl, target, lineRegex);
  if (res.count === 0) {
    return { status: 'no-match', count: 0 };
  }

  // 置換結果内の各改行種別を抽出してバッファへ反映
  const insertedEndings: LineEnding[] = [];
  for (let i = 0; i < res.text.length; i++) {
    const code = res.text.charCodeAt(i);
    if (code === 13) {
      if (i + 1 < res.text.length && res.text.charCodeAt(i + 1) === 10) {
        insertedEndings.push('CRLF');
        i++;
      } else {
        insertedEndings.push('CR');
      }
    } else if (code === 10) {
      insertedEndings.push('LF');
    } else if (code === 0x0085) {
      insertedEndings.push('NEL');
    } else if (code === 0x2028) {
      insertedEndings.push('LS');
    } else if (code === 0x2029) {
      insertedEndings.push('PS');
    }
  }

  onBeforeMutate?.();
  const delRes = buffer.deleteRange({ start: normStart, end: normEnd, isBoxSelect: false });
  const newPos = buffer.insert(delRes.newPos, res.text);
  for (let idx = 0; idx < insertedEndings.length; idx++) {
    buffer.setLineEnding(delRes.newPos.line + idx, insertedEndings[idx]);
  }
  return { status: 'replaced', count: res.count, newCursor: newPos };
}
