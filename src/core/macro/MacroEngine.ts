import { TextBuffer } from '../buffer/TextBuffer';
import type { CharacterEncoding, LineEnding, Position, SelectionRange } from '../buffer/types';
import { BracketMatcher, type BookmarkManager } from '../navigation/BookmarkManager';
import { replaceTextForGrep } from '../search/GrepEngine';
import { SearchEngine } from '../search/SearchEngine';
import { TextTransform } from '../transform/TextTransform';

function isInsideSurrogatePair(lineText: string, col: number): boolean {
  if (col <= 0 || col >= lineText.length) return false;
  const high = lineText.charCodeAt(col - 1);
  const low = lineText.charCodeAt(col);
  return high >= 0xd800 && high <= 0xdbff && low >= 0xdc00 && low <= 0xdfff;
}

function clampUtf16Col(lineText: string, col: number): number {
  const clamped = Math.max(0, Math.min(lineText.length, col));
  return isInsideSurrogatePair(lineText, clamped) ? clamped - 1 : clamped;
}

function nextUtf16CharStep(lineText: string, col: number): number {
  if (col < 0 || col >= lineText.length) return 0;
  const high = lineText.charCodeAt(col);
  if (high >= 0xd800 && high <= 0xdbff && col + 1 < lineText.length) {
    const low = lineText.charCodeAt(col + 1);
    if (low >= 0xdc00 && low <= 0xdfff) return 2;
  }
  return 1;
}

function prevUtf16CharStep(lineText: string, col: number): number {
  if (col <= 0) return 0;
  const low = lineText.charCodeAt(col - 1);
  if (low >= 0xdc00 && low <= 0xdfff && col - 2 >= 0) {
    const high = lineText.charCodeAt(col - 2);
    if (high >= 0xd800 && high <= 0xdbff) return 2;
  }
  return 1;
}

export type MacroTabWindowAction =
  | 'FileNew'
  | 'FileClose'
  | 'WinClose'
  | 'WinCloseAll'
  | 'GroupClose'
  | 'TabMoveRight'
  | 'TabMoveLeft'
  | 'TabCloseOther'
  | 'TabCloseLeft'
  | 'TabCloseRight'
  | 'NextWindow'
  | 'PrevWindow'
  | 'SplitWinV'
  | 'SplitWinH'
  | 'SplitWinVH'
  | 'ShowToolbar'
  | 'ShowFunckey'
  | 'ShowTab'
  | 'ShowStatusbar'
  | 'ShowMiniMap';

export type MacroFileAction =
  | 'FileSave'
  | 'FileSaveAll'
  | 'FileSaveAsDialog'
  | 'FileCloseOpen'
  | 'FileReopen'
  | 'FileReopenSJIS'
  | 'FileReopenJIS'
  | 'FileReopenEUC'
  | 'FileReopenLatin1'
  | 'FileReopenUNICODE'
  | 'FileReopenUNICODEBE'
  | 'FileReopenUTF8'
  | 'FileReopenUTF7'
  | 'FileReopenCESU8'
  | 'Print'
  | 'PrintDialog'
  | 'PrintPreview'
  | 'PrintPageSetup'
  | 'Browse'
  | 'ViewMode'
  | 'ReadOnly';

export type MacroPathIoAction =
  | { type: 'FileOpen'; pathHint?: string; charCode?: number; viewMode?: number }
  | { type: 'FileSaveAs'; pathHint?: string; charCode?: number; eol?: number }
  | { type: 'OpenHfromtoC' }
  | { type: 'PutFile'; pathHint?: string; charCode?: number; option?: number }
  | { type: 'InsFile'; pathHint?: string; charCode?: number; reserved?: number };

export type MacroSearchAction =
  | { type: 'SearchDialog' }
  | { type: 'ReplaceDialog' }
  | { type: 'SearchStartPos' }
  | { type: 'Grep'; pattern?: string; file?: string; folder?: string; option?: number }
  | { type: 'GrepReplace'; pattern?: string; replace?: string; file?: string; folder?: string }
  | { type: 'Outline'; mode?: number }
  | { type: 'TagJump' }
  | { type: 'TagJumpBack' }
  | { type: 'DirectTagJump' }
  | { type: 'KeywordTagJump'; keyword?: string }
  | { type: 'Compare' }
  | { type: 'DiffDialog' }
  | { type: 'Diff'; path?: string; option?: number }
  | { type: 'DiffNext' }
  | { type: 'DiffPrev' }
  | { type: 'DiffReset' }
  | { type: 'BookmarkView' }
  | { type: 'BookmarkPattern'; pattern?: string; option?: number }
  | { type: 'FuncListNext' }
  | { type: 'FuncListPrev' };

export type MacroModeAction =
  | { type: 'ChgmodINS' }
  | { type: 'ChgCharSet'; code: number; bom?: number }
  | { type: 'ChgmodEOL'; eol: number }
  | { type: 'TypeList' }
  | { type: 'ChangeType'; index: number }
  | { type: 'OptionType' }
  | { type: 'OptionCommon' }
  | { type: 'OptionFavorite' }
  | { type: 'SelectFont' }
  | { type: 'SetFontSize'; size: number; shift?: number; mode?: number }
  | { type: 'WrapWindowWidth' }
  | { type: 'TextWrapMethod'; method: number }
  | { type: 'SetMsgQuoteStr'; quote: string }
  | { type: 'ToggleKeyHelpSearch'; mode?: number }
  | { type: 'CommandList' }
  | { type: 'About' }
  | { type: 'CtrlCodeDialog' }
  | { type: 'WindowList' }
  | { type: 'RMenu' }
  | { type: 'SelectCountMode'; mode: number }
  | { type: 'NextGroup' }
  | { type: 'PrevGroup' }
  | { type: 'Complete' }
  | { type: 'TileWinV' }
  | { type: 'TileWinH' }
  | { type: 'CopyTag' }
  | { type: 'TagMake' };

export type MacroCodeCnvType =
  | 'AutoToSJIS'
  | 'JIStoSJIS'
  | 'EUCtoSJIS'
  | 'CodeCnvUNICODEtoSJIS'
  | 'CodeCnvUNICODEBEtoSJIS'
  | 'UTF8toSJIS'
  | 'UTF7toSJIS'
  | 'SJIStoJIS'
  | 'SJIStoEUC'
  | 'SJIStoUTF8'
  | 'SJIStoUTF7';

function escapeHtmlSimple(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

import { decodeBase64ToText, decodeUuencodeToText } from '../buffer/EditCommands';
export { decodeBase64ToText, decodeUuencodeToText };

// 本家サクラエディタ v2.4.3 のフォントサイズ段階ステップ（pt）と範囲（1/10pt では 80..720）
export const SAKURA_FONT_SIZE_STEPS_PT = [8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72] as const;

/**
 * 本家 v2.4.3 SetFontSize(int1, int2, int3) に従って適用フォントサイズ(pt)を算出する。
 * - int1 > 0: 1/10pt 単位の絶対指定（80..720 へクランプ、段階ステップへは丸めない）。例: 100 -> 10, 105 -> 10.5
 * - int1 === 0 かつ int2 !== 0: 段階ステップ上の相対増減（例: +1 で次のステップ、-1 で前のステップ）
 * - いずれも 8..72pt の範囲外にならないようクランプする
 */
export function resolveMacroFontSizePt(currentPt: number, sizeTenthPt: number, shiftStep: number = 0): number {
  const clampPt = (pt: number) => Math.max(8, Math.min(72, pt));
  if (Number.isFinite(sizeTenthPt) && sizeTenthPt > 0) {
    return clampPt(Math.round(sizeTenthPt) / 10);
  }
  const cur = clampPt(Number.isFinite(currentPt) && currentPt > 0 ? currentPt : 10);
  if (!Number.isFinite(shiftStep) || shiftStep === 0) {
    return cur;
  }
  const steps = SAKURA_FONT_SIZE_STEPS_PT;
  let idx = 0;
  for (let i = 0; i < steps.length; i++) {
    if (steps[i] <= cur) idx = i;
  }
  if (steps[idx] < cur && shiftStep > 0 && idx < steps.length - 1) {
    // ステップ間の値（例: 10.5pt）から拡大する際は次のステップ（11pt）を基準にする
    const targetIdx = Math.min(steps.length - 1, idx + Math.trunc(shiftStep));
    return steps[targetIdx];
  }
  const nextIdx = Math.max(0, Math.min(steps.length - 1, idx + Math.trunc(shiftStep)));
  return steps[nextIdx];
}

export const MACRO_COOKIE_STORAGE_KEY = 'sakura_macro_cookies_v1';
export const MAX_MACRO_COOKIES_PER_SCOPE = 100;
export const MAX_MACRO_COOKIE_VALUE_LENGTH = 4096;
export const MAX_MACRO_COOKIE_TOTAL_LENGTH = 65536;
export type MacroCookieScope = 'window' | 'document';
export interface MacroCookieStore {
  window: Record<string, string>;
  document: Record<string, string>;
}

const VALID_COOKIE_KEY_RE = /^[0-9A-Za-z_]+$/;

export function isValidMacroCookieKey(key: string): boolean {
  return key.length > 0 && key.length <= 128 && VALID_COOKIE_KEY_RE.test(key);
}

export function loadMacroCookies(): MacroCookieStore {
  const empty: MacroCookieStore = { window: {}, document: {} };
  try {
    if (typeof localStorage === 'undefined') return empty;
    const raw = localStorage.getItem(MACRO_COOKIE_STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<MacroCookieStore>;
    const sanitize = (obj: unknown): Record<string, string> => {
      const out: Record<string, string> = {};
      if (!obj || typeof obj !== 'object') return out;
      let count = 0;
      for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
        if (count >= MAX_MACRO_COOKIES_PER_SCOPE) break;
        if (isValidMacroCookieKey(k) && typeof v === 'string' && v.length <= MAX_MACRO_COOKIE_VALUE_LENGTH) {
          out[k] = v;
          count++;
        }
      }
      return out;
    };
    return { window: sanitize(parsed.window), document: sanitize(parsed.document) };
  } catch {
    return empty;
  }
}

export function saveMacroCookies(store: MacroCookieStore): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(MACRO_COOKIE_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ストレージ上限・無効環境では例外で落とさない
  }
}

export interface MacroContext {
  buffer: TextBuffer;
  cursor: Position;
  selection: SelectionRange | null;
  bookmarkManager: BookmarkManager;
  setCursor: (pos: Position) => void;
  setSelection: (sel: SelectionRange | null) => void;
  triggerChange: () => void;
  undo?: () => void;
  redo?: () => void;
  fileName?: string;
  /** 自動実行マクロ「ファイル保存時」の保存先ファイル名（未設定時は GetSaveFilename() が空文字列を返す） */
  saveFileName?: string;
  encoding?: CharacterEncoding;
  lineEnding?: LineEnding;
  tabSize?: number;
  clipboardText?: string;
  setClipboardText?: (text: string) => void;
  onSearchMark?: (query: string, isRegex: boolean, matchCase: boolean) => void;
  onClearSearchMark?: () => void;
  onMessage?: (msg: string) => void;
  onTraceOut?: (msg: string) => void;
  viewLines?: number;
  viewColumns?: number;
  viewTop?: number;
  wrapColumn?: number;
  typeExtensions?: string;
  onScrollCursorLine?: (mode: 'top' | 'center' | 'bottom') => void;
  onScrollDelta?: (deltaLines: number, deltaCols: number) => void;
  onSetViewTop?: (topLine1Based: number) => void;
  onSetViewLeft?: (leftCol1Based: number) => void;
  onPropertyFile?: () => void;
  onCommitUndoBuffer?: () => void;
  onMoveHistAction?: (action: 'prev' | 'next' | 'set') => void;
  onOpenCustMenu?: (menuIndex: number) => void;
  onYesNoBox?: (message: string) => Promise<boolean> | boolean;
  onOkCancelBox?: (message: string) => Promise<boolean> | boolean;
  onInputBox?: (message: string, defaultValue: string, maxLen: number) => Promise<string | null> | string | null;
  onCreateMenu?: (posFlag: number, items: Array<{ label: string; isSeparator: boolean; index1Based: number }>) => Promise<number> | number;
  onPathDialog?: (
    kind: 'save' | 'open' | 'folder',
    defaultVal: string,
    filter: string
  ) => Promise<string | null> | string | null;
  onStatusMessage?: (msg: string, flag?: number) => void;
  onChangeWrapColumn?: (col: number) => void;
  onTabWindowAction?: (action: MacroTabWindowAction) => void;
  onFileAction?: (action: MacroFileAction) => void;
  onPathIoAction?: (action: MacroPathIoAction) => void;
  onSearchAction?: (action: MacroSearchAction) => void;
  isShownStatus?: boolean;
  insertSpacesForTab?: boolean;
  onChangeInsertSpace?: (insertSpace: boolean) => void;
  onModeAction?: (action: MacroModeAction) => void;
  onCodeCnvAction?: (mode: MacroCodeCnvType) => void;
  onCopyKeyBindList?: () => void;
  onInsertRecentFiles?: () => void;
  macroCookies?: MacroCookieStore;
  onSetCookie?: (scope: MacroCookieScope, key: string, value: string) => void;
  onDeleteCookie?: (scope: MacroCookieScope, key: string) => void;
  onSetDrawSwitch?: (enabled: boolean) => void;
}

export interface MacroExecutionOptions {
  timeoutMs?: number;
  maxOps?: number;
  maxTextPerOp?: number;
  maxTotalInsertedChars?: number;
}

export type MacroOp =
  | { type: 'InsText'; text: string }
  | { type: 'Char'; code: number }
  | { type: 'Delete' }
  | { type: 'DeleteBack' }
  | { type: 'DeleteLine' }
  | { type: 'CutLine' }
  | { type: 'LineDeleteToStart' }
  | { type: 'LineCutToStart' }
  | { type: 'LineDeleteToEnd' }
  | { type: 'LineCutToEnd' }
  | { type: 'WordDelete' }
  | { type: 'WordCut' }
  | { type: 'WordDeleteToStart' }
  | { type: 'WordDeleteToEnd' }
  | { type: 'DuplicateLine' }
  | { type: 'IndentTab' }
  | { type: 'UnindentTab' }
  | { type: 'IndentSpace' }
  | { type: 'UnindentSpace' }
  | { type: 'Down' }
  | { type: 'Up' }
  | { type: 'Down2' }
  | { type: 'Up2' }
  | { type: 'Left' }
  | { type: 'Right' }
  | { type: 'Down_Sel' }
  | { type: 'Up_Sel' }
  | { type: 'Down2_Sel' }
  | { type: 'Up2_Sel' }
  | { type: 'GoNextParagraph' }
  | { type: 'GoPrevParagraph' }
  | { type: 'GoNextParagraph_Sel' }
  | { type: 'GoPrevParagraph_Sel' }
  | { type: 'Up_BoxSel' }
  | { type: 'Down_BoxSel' }
  | { type: 'Left_BoxSel' }
  | { type: 'Right_BoxSel' }
  | { type: 'Up2_BoxSel' }
  | { type: 'Down2_BoxSel' }
  | { type: 'WordLeft_BoxSel' }
  | { type: 'WordRight_BoxSel' }
  | { type: 'GoLineTop_BoxSel' }
  | { type: 'GoLineEnd_BoxSel' }
  | { type: 'GoFileTop_BoxSel' }
  | { type: 'GoFileEnd_BoxSel' }
  | { type: 'PageUp_BoxSel' }
  | { type: 'PageDown_BoxSel' }
  | { type: 'HalfPageUp_BoxSel' }
  | { type: 'HalfPageDown_BoxSel' }
  | { type: 'Left_Sel' }
  | { type: 'Right_Sel' }
  | { type: 'PageUp' }
  | { type: 'PageDown' }
  | { type: 'PageUp_Sel' }
  | { type: 'PageDown_Sel' }
  | { type: 'HalfPageUp' }
  | { type: 'HalfPageDown' }
  | { type: 'HalfPageUp_Sel' }
  | { type: 'HalfPageDown_Sel' }
  | { type: 'BracketPair' }
  | { type: 'WordLeft' }
  | { type: 'WordRight' }
  | { type: 'WordLeft_Sel' }
  | { type: 'WordRight_Sel' }
  | { type: 'GoLineTop'; opt?: number }
  | { type: 'GoLineTop_Sel'; opt?: number }
  | { type: 'GoLineEnd' }
  | { type: 'GoLineEnd_Sel' }
  | { type: 'GoFileTop' }
  | { type: 'GoFileTop_Sel' }
  | { type: 'GoFileEnd' }
  | { type: 'GoFileEnd_Sel' }
  | { type: 'BookmarkSet' }
  | { type: 'BookmarkNext' }
  | { type: 'BookmarkPrev' }
  | { type: 'BookmarkReset' }
  | { type: 'SelectAll' }
  | { type: 'SelectLine' }
  | { type: 'SelectWord' }
  | { type: 'BeginSelect' }
  | { type: 'BeginBoxSelect' }
  | { type: 'CancelMode' }
  | { type: 'ChangeTabWidth'; width: number }
  | { type: 'ChangeWrapColumn'; col: number }
  | { type: 'CurLineTop' }
  | { type: 'CurLineCenter' }
  | { type: 'CurLineBottom' }
  | { type: 'StatusMsg'; text: string; flag?: number }
  | { type: 'FileNew' }
  | { type: 'FileClose' }
  | { type: 'WinClose' }
  | { type: 'WinCloseAll' }
  | { type: 'GroupClose' }
  | { type: 'TabMoveRight' }
  | { type: 'TabMoveLeft' }
  | { type: 'TabCloseOther' }
  | { type: 'TabCloseLeft' }
  | { type: 'TabCloseRight' }
  | { type: 'NextWindow' }
  | { type: 'PrevWindow' }
  | { type: 'SplitWinV' }
  | { type: 'SplitWinH' }
  | { type: 'SplitWinVH' }
  | { type: 'ShowToolbar' }
  | { type: 'ShowFunckey' }
  | { type: 'ShowTab' }
  | { type: 'ShowStatusbar' }
  | { type: 'ShowMiniMap' }
  | { type: 'FileSave' }
  | { type: 'FileSaveAll' }
  | { type: 'FileSaveAsDialog' }
  | { type: 'FileOpen'; pathHint?: string; charCode?: number; viewMode?: number }
  | { type: 'FileSaveAs'; pathHint?: string; charCode?: number; eol?: number }
  | { type: 'OpenHfromtoC' }
  | { type: 'PutFile'; pathHint?: string; charCode?: number; option?: number }
  | { type: 'InsFile'; pathHint?: string; charCode?: number; reserved?: number }
  | { type: 'FileCloseOpen' }
  | { type: 'FileReopen' }
  | { type: 'FileReopenSJIS' }
  | { type: 'FileReopenJIS' }
  | { type: 'FileReopenEUC' }
  | { type: 'FileReopenLatin1' }
  | { type: 'FileReopenUNICODE' }
  | { type: 'FileReopenUNICODEBE' }
  | { type: 'FileReopenUTF8' }
  | { type: 'FileReopenUTF7' }
  | { type: 'FileReopenCESU8' }
  | { type: 'Print' }
  | { type: 'PrintDialog' }
  | { type: 'PrintPreview' }
  | { type: 'PrintPageSetup' }
  | { type: 'Browse' }
  | { type: 'ViewMode' }
  | { type: 'ReadOnly' }
  | { type: 'SearchDialog' }
  | { type: 'ReplaceDialog' }
  | { type: 'SearchStartPos' }
  | { type: 'Grep'; pattern?: string; file?: string; folder?: string; option?: number }
  | { type: 'GrepReplace'; pattern?: string; replace?: string; file?: string; folder?: string }
  | { type: 'Outline'; mode?: number }
  | { type: 'TagJump' }
  | { type: 'TagJumpBack' }
  | { type: 'DirectTagJump' }
  | { type: 'KeywordTagJump'; keyword?: string }
  | { type: 'Compare' }
  | { type: 'DiffDialog' }
  | { type: 'Diff'; path?: string; option?: number }
  | { type: 'DiffNext' }
  | { type: 'DiffPrev' }
  | { type: 'DiffReset' }
  | { type: 'BookmarkView' }
  | { type: 'BookmarkPattern'; pattern?: string; option?: number }
  | { type: 'FuncListNext' }
  | { type: 'FuncListPrev' }
  | { type: 'SetCookie'; scope: MacroCookieScope; key: string; value: string }
  | { type: 'DeleteCookie'; scope: MacroCookieScope; key: string }
  | { type: 'SetDrawSwitch'; flag: number }
  | { type: 'ChangeInsertSpace'; mode: number }
  | { type: 'ChgmodINS' }
  | { type: 'ChgCharSet'; code: number; bom?: number }
  | { type: 'ChgmodEOL'; eol: number }
  | { type: 'TypeList' }
  | { type: 'ChangeType'; index: number }
  | { type: 'OptionType' }
  | { type: 'OptionCommon' }
  | { type: 'OptionFavorite' }
  | { type: 'SelectFont' }
  | { type: 'SetFontSize'; size: number; shift?: number; mode?: number }
  | { type: 'WrapWindowWidth' }
  | { type: 'TextWrapMethod'; method: number }
  | { type: 'SetMsgQuoteStr'; quote: string }
  | { type: 'ToggleKeyHelpSearch'; mode?: number }
  | { type: 'CommandList' }
  | { type: 'About' }
  | { type: 'CtrlCodeDialog' }
  | { type: 'WindowList' }
  | { type: 'RMenu' }
  | { type: 'SelectCountMode'; mode: number }
  | { type: 'NextGroup' }
  | { type: 'PrevGroup' }
  | { type: 'Complete' }
  | { type: 'TileWinV' }
  | { type: 'TileWinH' }
  | { type: 'CopyTag' }
  | { type: 'TagMake' }
  | { type: 'AutoToSJIS' }
  | { type: 'JIStoSJIS' }
  | { type: 'EUCtoSJIS' }
  | { type: 'CodeCnvUNICODEtoSJIS' }
  | { type: 'CodeCnvUNICODEBEtoSJIS' }
  | { type: 'UTF8toSJIS' }
  | { type: 'UTF7toSJIS' }
  | { type: 'SJIStoJIS' }
  | { type: 'SJIStoEUC' }
  | { type: 'SJIStoUTF8' }
  | { type: 'SJIStoUTF7' }
  | { type: 'Base64Decode' }
  | { type: 'Uudecode' }
  | { type: 'CtrlCode'; code: number }
  | { type: 'CopyColorHtml' }
  | { type: 'CopyColorHtmlWithLineNumber' }
  | { type: 'CopyKeyBindList' }
  | { type: 'PasteBox'; opt?: number }
  | { type: 'InsBoxText'; text: string }
  | { type: 'InsertFileUsedRecently' }
  | { type: 'MoveHistPrev' }
  | { type: 'MoveHistNext' }
  | { type: 'MoveHistSet' }
  | { type: 'GoModifyLineNext' }
  | { type: 'GoModifyLinePrev' }
  | { type: 'GoModifyLineNext_Sel' }
  | { type: 'GoModifyLinePrev_Sel' }
  | { type: 'F_WndScrollDown' }
  | { type: 'F_WndScrollUp' }
  | { type: 'MoveCursorLayout'; row: number; col: number; sel?: number }
  | { type: 'SetViewTop'; line: number }
  | { type: 'WheelUp'; count?: number }
  | { type: 'WheelDown'; count?: number }
  | { type: 'WheelLeft'; count?: number }
  | { type: 'WheelRight'; count?: number }
  | { type: 'WheelPageUp'; count?: number }
  | { type: 'WheelPageDown'; count?: number }
  | { type: 'WheelPageLeft'; count?: number }
  | { type: 'WheelPageRight'; count?: number }
  | { type: 'GoLogicalLineTop_BoxSel'; opt1?: number; opt2?: number }
  | { type: 'CustMenu1' }
  | { type: 'CustMenu2' }
  | { type: 'CustMenu3' }
  | { type: 'CustMenu4' }
  | { type: 'CustMenu5' }
  | { type: 'CustMenu6' }
  | { type: 'CustMenu7' }
  | { type: 'CustMenu8' }
  | { type: 'CustMenu9' }
  | { type: 'CustMenu10' }
  | { type: 'CustMenu11' }
  | { type: 'CustMenu12' }
  | { type: 'CustMenu13' }
  | { type: 'CustMenu14' }
  | { type: 'CustMenu15' }
  | { type: 'CustMenu16' }
  | { type: 'CustMenu17' }
  | { type: 'CustMenu18' }
  | { type: 'CustMenu19' }
  | { type: 'CustMenu20' }
  | { type: 'CustMenu21' }
  | { type: 'CustMenu22' }
  | { type: 'CustMenu23' }
  | { type: 'CustMenu24' }
  | { type: 'PropertyFile' }
  | { type: 'SetViewLeft'; col: number }
  | { type: 'CommitUndoBuffer' }
  | { type: 'Copy' }
  | { type: 'CopyCRLF' }
  | { type: 'CopyAddCRLF' }
  | { type: 'CopyLines' }
  | { type: 'CopyLinesAsPassage' }
  | { type: 'CopyLinesWithLineNumber' }
  | { type: 'CopyFilename' }
  | { type: 'AddTail'; text: string }
  | { type: 'InsertDate' }
  | { type: 'InsertTime' }
  | { type: 'CopyLine' }
  | { type: 'Cut' }
  | { type: 'Paste' }
  | { type: 'SetClipboard'; text: string }
  | { type: 'SearchNext'; pattern: string; opt: number }
  | { type: 'SearchPrev'; pattern: string; opt: number }
  | { type: 'Replace'; from: string; to: string; opt: number }
  | { type: 'ReplaceAll'; from: string; to: string; opt: number }
  | { type: 'SearchClearMark' }
  | { type: 'ToLower' }
  | { type: 'ToUpper' }
  | { type: 'ToHankaku' }
  | { type: 'ToZenkaku' }
  | { type: 'ToZenKata' }
  | { type: 'ToZenHira' }
  | { type: 'ToHanKata' }
  | { type: 'ToHankata' }
  | { type: 'HanKataToZenKata' }
  | { type: 'HanKataToZenHira' }
  | { type: 'ToHanEi' }
  | { type: 'ToZenEi' }
  | { type: 'TABToSPACE' }
  | { type: 'SPACEToTAB' }
  | { type: 'LTrim' }
  | { type: 'RTrim' }
  | { type: 'SortAsc' }
  | { type: 'SortDesc' }
  | { type: 'Merge' }
  | { type: 'Jump'; line: number; col: number }
  | { type: 'MoveCursor'; row: number; col: number; sel: number }
  | { type: 'Undo' }
  | { type: 'Redo' }
  | { type: 'ReDraw' }
  | { type: 'MessageBox'; text: string }
  | { type: 'TraceOut'; text: string };

export const DEFAULT_MACRO_TIMEOUT_MS = 5000;
export const DEFAULT_MACRO_DIALOG_WAIT_MS = 120_000;
export const MAX_MACRO_DIALOGS_PER_RUN = 20;
export const MACRO_DIALOG_YES = 6; // Win32 IDYES
export const MACRO_DIALOG_NO = 7;  // Win32 IDNO
export const MACRO_DIALOG_OK = 1;  // Win32 IDOK
export const MACRO_DIALOG_CANCEL = 2; // Win32 IDCANCEL
export const MAX_MACRO_INPUT_UTF8_BYTES = 16_384;
export const MACRO_DIALOG_SAB_BYTES = 12 + MAX_MACRO_INPUT_UTF8_BYTES;
export const MAX_MACRO_RECURSION_DEPTH = 5;
export const DEFAULT_MAX_MACRO_OPS = 10000;
export const MAX_MACRO_SCRIPT_LENGTH = 200_000;
export const MAX_MACRO_TEXT_PER_OP = 100_000;
export const MAX_MACRO_TOTAL_INSERTED_CHARS = 1_000_000;
const MAX_MACRO_MESSAGES_PER_RUN = 10;

// 本家サクラエディタ .mac では引数省略またはダミー数値引数 (0) が付与されるコマンド群
const ZERO_OR_OPT_ARG_COMMANDS = new Set<string>([
  'Delete',
  'DeleteBack',
  'DeleteLine',
  'CutLine',
  'LineDeleteToStart',
  'LineCutToStart',
  'LineDeleteToEnd',
  'LineCutToEnd',
  'WordDelete',
  'WordCut',
  'WordDeleteToStart',
  'WordDeleteToEnd',
  'DuplicateLine',
  'IndentTab',
  'UnindentTab',
  'IndentSpace',
  'UnindentSpace',
  'Down',
  'Up',
  'Down2',
  'Up2',
  'Left',
  'Right',
  'Down_Sel',
  'Up_Sel',
  'Down2_Sel',
  'Up2_Sel',
  'GoNextParagraph',
  'GoPrevParagraph',
  'GoNextParagraph_Sel',
  'GoPrevParagraph_Sel',
  'Up_BoxSel',
  'Down_BoxSel',
  'Left_BoxSel',
  'Right_BoxSel',
  'Up2_BoxSel',
  'Down2_BoxSel',
  'WordLeft_BoxSel',
  'WordRight_BoxSel',
  'GoLineTop_BoxSel',
  'GoLineEnd_BoxSel',
  'GoFileTop_BoxSel',
  'GoFileEnd_BoxSel',
  'PageUp_BoxSel',
  'PageDown_BoxSel',
  'HalfPageUp_BoxSel',
  'HalfPageDown_BoxSel',
  'Left_Sel',
  'Right_Sel',
  'PageUp',
  'PageDown',
  'PageUp_Sel',
  'PageDown_Sel',
  'HalfPageUp',
  'HalfPageDown',
  'HalfPageUp_Sel',
  'HalfPageDown_Sel',
  'BracketPair',
  'WordLeft',
  'WordRight',
  'WordLeft_Sel',
  'WordRight_Sel',
  'GoLineEnd',
  'GoLineEnd_Sel',
  'GoFileTop',
  'GoFileTop_Sel',
  'GoFileEnd',
  'GoFileEnd_Sel',
  'BookmarkSet',
  'BookmarkNext',
  'BookmarkPrev',
  'BookmarkReset',
  'SelectAll',
  'SelectLine',
  'SelectWord',
  'BeginSelect',
  'BeginBoxSelect',
  'CancelMode',
  'CurLineTop',
  'CurLineCenter',
  'CurLineBottom',
  'FileNew',
  'FileClose',
  'WinClose',
  'WinCloseAll',
  'GroupClose',
  'TabMoveRight',
  'TabMoveLeft',
  'TabCloseOther',
  'TabCloseLeft',
  'TabCloseRight',
  'NextWindow',
  'PrevWindow',
  'SplitWinV',
  'SplitWinH',
  'SplitWinVH',
  'ShowToolbar',
  'ShowFunckey',
  'ShowTab',
  'ShowStatusbar',
  'ShowMiniMap',
  'FileSave',
  'FileSaveAll',
  'FileSaveAsDialog',
  'OpenHfromtoC',
  'FileCloseOpen',
  'FileReopen',
  'FileReopenSJIS',
  'FileReopenJIS',
  'FileReopenEUC',
  'FileReopenLatin1',
  'FileReopenUNICODE',
  'FileReopenUNICODEBE',
  'FileReopenUTF8',
  'FileReopenUTF7',
  'FileReopenCESU8',
  'Print',
  'PrintDialog',
  'PrintPreview',
  'PrintPageSetup',
  'Browse',
  'ViewMode',
  'ReadOnly',
  'SearchDialog',
  'ReplaceDialog',
  'SearchStartPos',
  'TagJump',
  'TagJumpBack',
  'DirectTagJump',
  'Compare',
  'DiffDialog',
  'DiffNext',
  'DiffPrev',
  'DiffReset',
  'BookmarkView',
  'FuncListNext',
  'FuncListPrev',
  'ChgmodINS',
  'TypeList',
  'OptionType',
  'OptionCommon',
  'OptionFavorite',
  'SelectFont',
  'WrapWindowWidth',
  'CommandList',
  'About',
  'CtrlCodeDialog',
  'WindowList',
  'RMenu',
  'NextGroup',
  'PrevGroup',
  'Complete',
  'TileWinV',
  'TileWinH',
  'CopyTag',
  'TagMake',
  'AutoToSJIS',
  'JIStoSJIS',
  'EUCtoSJIS',
  'CodeCnvUNICODEtoSJIS',
  'CodeCnvUNICODEBEtoSJIS',
  'UTF8toSJIS',
  'UTF7toSJIS',
  'SJIStoJIS',
  'SJIStoEUC',
  'SJIStoUTF8',
  'SJIStoUTF7',
  'Base64Decode',
  'Uudecode',
  'CopyColorHtml',
  'CopyColorHtmlWithLineNumber',
  'CopyKeyBindList',
  'PasteBox',
  'InsertFileUsedRecently',
  'MoveHistPrev',
  'MoveHistNext',
  'MoveHistSet',
  'GoModifyLineNext',
  'GoModifyLinePrev',
  'GoModifyLineNext_Sel',
  'GoModifyLinePrev_Sel',
  'F_WndScrollDown',
  'F_WndScrollUp',
  'CustMenu1',
  'CustMenu2',
  'CustMenu3',
  'CustMenu4',
  'CustMenu5',
  'CustMenu6',
  'CustMenu7',
  'CustMenu8',
  'CustMenu9',
  'CustMenu10',
  'CustMenu11',
  'CustMenu12',
  'CustMenu13',
  'CustMenu14',
  'CustMenu15',
  'CustMenu16',
  'CustMenu17',
  'CustMenu18',
  'CustMenu19',
  'CustMenu20',
  'CustMenu21',
  'CustMenu22',
  'CustMenu23',
  'CustMenu24',
  'PropertyFile',
  'CommitUndoBuffer',
  'Copy',
  'CopyCRLF',
  'CopyAddCRLF',
  'CopyLines',
  'CopyLinesAsPassage',
  'CopyLinesWithLineNumber',
  'CopyFilename',
  'InsertDate',
  'InsertTime',
  'CopyLine',
  'Cut',
  'Paste',
  'SearchClearMark',
  'ToLower',
  'ToUpper',
  'ToHankaku',
  'ToZenkaku',
  'ToZenKata',
  'ToZenHira',
  'ToHanKata',
  'ToHankata',
  'HanKataToZenKata',
  'HanKataToZenHira',
  'ToHanEi',
  'ToZenEi',
  'TABToSPACE',
  'SPACEToTAB',
  'LTrim',
  'RTrim',
  'SortAsc',
  'SortDesc',
  'Merge',
  'Undo',
  'Redo',
  'ReDraw',
]);

import { formatSakuraMacroString, MacroRecorder } from './MacroRecorder';
export { formatSakuraMacroString, MacroRecorder };

/**
 * 単純な JS / .mac 文字列リテラル ("..." または '...') を安全にパースする
 */
function parseStringLiteral(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed.length < 2) return null;
  const quote = trimmed[0];
  if ((quote !== '"' && quote !== "'") || trimmed[trimmed.length - 1] !== quote) {
    return null;
  }

  let result = '';
  for (let i = 1; i < trimmed.length - 1; i++) {
    const ch = trimmed[i];
    if (ch === '\\') {
      i++;
      if (i >= trimmed.length - 1) return null;
      const esc = trimmed[i];
      switch (esc) {
        case 'n':
          result += '\n';
          break;
        case 'r':
          result += '\r';
          break;
        case 't':
          result += '\t';
          break;
        case '\\':
          result += '\\';
          break;
        case '"':
          result += '"';
          break;
        case "'":
          result += "'";
          break;
        case 'u': {
          const hex = trimmed.slice(i + 1, i + 5);
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) return null;
          result += String.fromCharCode(parseInt(hex, 16));
          i += 4;
          break;
        }
        default:
          result += esc;
          break;
      }
    } else if (ch === quote) {
      return null;
    } else {
      result += ch;
    }
  }
  return result;
}

/**
 * カンマ区切り引数リストを文字列リテラル内のカンマを考慮して分割する
 */
function splitMacroArgs(argsRaw: string): string[] | null {
  const trimmed = argsRaw.trim();
  if (!trimmed) return [];
  const args: string[] = [];
  let current = '';
  let inQuote: string | null = null;
  let escape = false;

  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (escape) {
      current += ch;
      escape = false;
      continue;
    }
    if (inQuote) {
      current += ch;
      if (ch === '\\') {
        escape = true;
      } else if (ch === inQuote) {
        inQuote = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      inQuote = ch;
      current += ch;
    } else if (ch === ',') {
      args.push(current.trim());
      current = '';
    } else if (ch === '(' || ch === ')' || ch === '{' || ch === '}' || ch === ';') {
      // 関数呼び出しや複文が混入している場合は JS 実行へ回す
      return null;
    } else {
      current += ch;
    }
  }
  if (inQuote) return null;
  args.push(current.trim());
  return args;
}

function parseIntLiteral(raw: string): number | null {
  const t = raw.trim();
  if (/^-?\d+$/.test(t)) return parseInt(t, 10);
  if (/^0x[0-9a-fA-F]+$/.test(t)) return parseInt(t, 16);
  return null;
}

function eolStringFor(lineEnding?: LineEnding): string {
  if (lineEnding === 'LF') return '\n';
  if (lineEnding === 'CR') return '\r';
  if (lineEnding === 'NEL') return '\u0085';
  if (lineEnding === 'PS') return '\u2029';
  if (lineEnding === 'LS') return '\u2028';
  return '\r\n';
}

function charCodeToText(code: number): string {
  if (code === 13 || code === 10) return '\n';
  if (code === 9) return '\t';
  if (Number.isFinite(code) && code >= 32 && code <= 0x10ffff) {
    return String.fromCodePoint(Math.floor(code));
  }
  return '';
}

function isWordChar(ch: string): boolean {
  return /[a-zA-Z0-9_\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FAF]/.test(ch);
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function unescapeReplacementText(to: string, isRegex: boolean): string {
  if (!isRegex) return to;
  return to
    .replace(/\\r\\n/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/\\t/g, '\t')
    .replace(/\\\\/g, '\\');
}

function buildSearchRegex(pattern: string, opt: number, global: boolean): RegExp | null {
  if (!pattern) return null;
  const wholeWord = (opt & 0x01) !== 0;
  const matchCase = (opt & 0x02) !== 0;
  const isRegex = (opt & 0x04) !== 0;
  if (isRegex) {
    const safety = SearchEngine.validateRegexSafety(pattern);
    if (!safety.safe) {
      throw new Error(safety.reason || '安全でない正規表現のため実行を中止しました。');
    }
  }
  let source = isRegex ? pattern : escapeRegExp(pattern);
  if (wholeWord) {
    source = `\\b${source}\\b`;
  }
  const flags = `${global ? 'g' : ''}${matchCase ? '' : 'i'}m`;
  try {
    return new RegExp(source, flags);
  } catch {
    return null;
  }
}

function normalizeSel(sel: SelectionRange): { start: Position; end: Position } {
  const s = sel.start;
  const e = sel.end;
  if (s.line > e.line || (s.line === e.line && s.column > e.column)) {
    return { start: e, end: s };
  }
  return { start: s, end: e };
}

/**
 * 制御構文や任意式を含まない純粋なコマンド列 (.mac / Editor.xxx() 列) かどうかを解析する。
 * コマンド列のみであれば eval / Function を一切使わず安全に実行できる。
 */
export function parseSafeCommandMacro(script: string): MacroOp[] | null {
  const lines = script.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/);
  const ops: MacroOp[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('//')) {
      continue;
    }

    // Editor.Cmd(...) / S_Cmd(...) / Cmd(...)
    const callMatch = line.match(/^(?:Editor\.|S_)?([A-Za-z_][A-Za-z0-9_]*)\((.*)\);?$/);
    if (!callMatch) {
      return null;
    }

    const cmd = callMatch[1];
    const argsRaw = callMatch[2].trim();
    const args = splitMacroArgs(argsRaw);
    if (args === null) return null;

    if (cmd === 'Char' || cmd === 'CharIme') {
      if (args.length !== 1) return null;
      const code = parseIntLiteral(args[0]);
      if (code === null || code < 0 || code > 0x10ffff) return null;
      ops.push({ type: 'Char', code });
      continue;
    }

    if (ZERO_OR_OPT_ARG_COMMANDS.has(cmd)) {
      if (args.length === 0) {
        ops.push({ type: cmd } as MacroOp);
        continue;
      }
      if (args.length === 1 && parseIntLiteral(args[0]) !== null) {
        ops.push({ type: cmd } as MacroOp);
        continue;
      }
      return null;
    }

    if (cmd === 'GoLineTop' || cmd === 'GoLineTop_Sel') {
      if (args.length === 0) {
        ops.push({ type: cmd });
        continue;
      }
      if (args.length === 1) {
        const opt = parseIntLiteral(args[0]);
        if (opt === null) return null;
        ops.push({ type: cmd, opt });
        continue;
      }
      return null;
    }

    if (cmd === 'InsText') {
      if (args.length !== 1) return null;
      const parsed = parseStringLiteral(args[0]);
      if (parsed === null) return null;
      ops.push({ type: 'InsText', text: parsed });
      continue;
    }

    if (cmd === 'MessageBox' || cmd === 'InfoMsg' || cmd === 'TraceOut') {
      if (args.length < 1 || args.length > 2) return null;
      const parsed = parseStringLiteral(args[0]);
      if (parsed === null) return null;
      ops.push({ type: cmd === 'TraceOut' ? 'TraceOut' : 'MessageBox', text: parsed });
      continue;
    }

    if (cmd === 'SetClipboard') {
      if (args.length === 1) {
        const parsed = parseStringLiteral(args[0]);
        if (parsed === null) return null;
        ops.push({ type: 'SetClipboard', text: parsed });
        continue;
      }
      if (args.length === 2 && parseIntLiteral(args[0]) !== null) {
        const parsed = parseStringLiteral(args[1]);
        if (parsed === null) return null;
        ops.push({ type: 'SetClipboard', text: parsed });
        continue;
      }
      return null;
    }

    if (cmd === 'SearchNext' || cmd === 'SearchPrev') {
      if (args.length < 1 || args.length > 2) return null;
      const pattern = parseStringLiteral(args[0]);
      if (pattern === null) return null;
      const opt = args.length === 2 ? parseIntLiteral(args[1]) : 0;
      if (opt === null) return null;
      ops.push({ type: cmd, pattern, opt });
      continue;
    }

    if (cmd === 'Replace' || cmd === 'ReplaceAll') {
      if (args.length < 2 || args.length > 3) return null;
      const from = parseStringLiteral(args[0]);
      const to = parseStringLiteral(args[1]);
      if (from === null || to === null) return null;
      const opt = args.length === 3 ? parseIntLiteral(args[2]) : 0;
      if (opt === null) return null;
      ops.push({ type: cmd, from, to, opt });
      continue;
    }

    if (cmd === 'Jump') {
      if (args.length < 1 || args.length > 2) return null;
      const lineNum = parseIntLiteral(args[0]);
      const colNum = args.length === 2 ? parseIntLiteral(args[1]) : 1;
      if (lineNum === null || colNum === null) return null;
      ops.push({ type: 'Jump', line: lineNum, col: colNum });
      continue;
    }

    if (cmd === 'MoveCursor') {
      if (args.length < 2 || args.length > 3) return null;
      const row = parseIntLiteral(args[0]);
      const col = parseIntLiteral(args[1]);
      const sel = args.length === 3 ? parseIntLiteral(args[2]) : 0;
      if (row === null || col === null || sel === null) return null;
      ops.push({ type: 'MoveCursor', row, col, sel });
      continue;
    }

    // 未対応のコマンドや GetLineStr 等の戻り値利用を含む場合は JS 隔離実行へフォールバック
    return null;
  }

  return ops;
}

/**
 * サンドボックスから返却された操作ログを厳格に検証する（操作数・単一挿入文字数・総挿入文字数上限を含む）
 */
export function validateMacroOps(
  rawOps: unknown,
  maxOps: number = DEFAULT_MAX_MACRO_OPS,
  maxTextPerOp: number = MAX_MACRO_TEXT_PER_OP,
  maxTotalInsertedChars: number = MAX_MACRO_TOTAL_INSERTED_CHARS
): MacroOp[] {
  if (!Array.isArray(rawOps)) {
    throw new Error('マクロ実行結果が不正です。');
  }
  if (rawOps.length > maxOps) {
    throw new Error(`マクロの操作回数が上限（${maxOps}回）を超えました。`);
  }

  let totalInsertedChars = 0;
  const validated: MacroOp[] = [];
  for (const item of rawOps) {
    if (!item || typeof item !== 'object') {
      throw new Error('不正なマクロ操作が含まれています。');
    }
    const op = item as Record<string, unknown>;
    const type = op.type;
    if (typeof type !== 'string') {
      throw new Error('不正なマクロ操作タイプです。');
    }

    if (ZERO_OR_OPT_ARG_COMMANDS.has(type)) {
      validated.push({ type } as MacroOp);
    } else if (type === 'Grep') {
      const pattern = typeof op.pattern === 'string' ? op.pattern.slice(0, 1000) : undefined;
      const file = typeof op.file === 'string' ? op.file.slice(0, 1000) : undefined;
      const folder = typeof op.folder === 'string' ? op.folder.slice(0, 1000) : undefined;
      const option = typeof op.option === 'number' && Number.isFinite(op.option) ? Math.floor(op.option) : undefined;
      validated.push({ type: 'Grep', pattern, file, folder, option });
    } else if (type === 'GrepReplace') {
      const pattern = typeof op.pattern === 'string' ? op.pattern.slice(0, 1000) : undefined;
      const replace = typeof op.replace === 'string' ? op.replace.slice(0, 1000) : undefined;
      const file = typeof op.file === 'string' ? op.file.slice(0, 1000) : undefined;
      const folder = typeof op.folder === 'string' ? op.folder.slice(0, 1000) : undefined;
      validated.push({ type: 'GrepReplace', pattern, replace, file, folder });
    } else if (type === 'Outline') {
      const mode = typeof op.mode === 'number' && Number.isFinite(op.mode) ? Math.floor(op.mode) : undefined;
      validated.push({ type: 'Outline', mode });
    } else if (type === 'KeywordTagJump') {
      const keyword = typeof op.keyword === 'string' ? op.keyword.slice(0, 1000) : undefined;
      validated.push({ type: 'KeywordTagJump', keyword });
    } else if (type === 'Diff') {
      const path = typeof op.path === 'string' ? op.path.slice(0, 1000) : undefined;
      const option = typeof op.option === 'number' && Number.isFinite(op.option) ? Math.floor(op.option) : undefined;
      validated.push({ type: 'Diff', path, option });
    } else if (type === 'BookmarkPattern') {
      const pattern = typeof op.pattern === 'string' ? op.pattern.slice(0, 1000) : undefined;
      const option = typeof op.option === 'number' && Number.isFinite(op.option) ? Math.floor(op.option) : undefined;
      validated.push({ type: 'BookmarkPattern', pattern, option });
    } else if (type === 'SetCookie') {
      const scope = op.scope === 'window' || op.scope === 'document' ? op.scope : null;
      const key = typeof op.key === 'string' ? op.key : '';
      const value = typeof op.value === 'string' ? op.value : '';
      if (scope && isValidMacroCookieKey(key) && value.length <= MAX_MACRO_COOKIE_VALUE_LENGTH) {
        validated.push({ type: 'SetCookie', scope, key, value });
      }
    } else if (type === 'DeleteCookie') {
      const scope = op.scope === 'window' || op.scope === 'document' ? op.scope : null;
      const key = typeof op.key === 'string' ? op.key : '';
      if (scope && isValidMacroCookieKey(key)) {
        validated.push({ type: 'DeleteCookie', scope, key });
      }
    } else if (type === 'SetDrawSwitch') {
      const flag = typeof op.flag === 'number' && Number.isFinite(op.flag) ? (op.flag ? 1 : 0) : 1;
      validated.push({ type: 'SetDrawSwitch', flag });
    } else if (type === 'ChangeInsertSpace') {
      const mode = typeof op.mode === 'number' && Number.isFinite(op.mode) ? Math.floor(op.mode) : -1;
      validated.push({ type: 'ChangeInsertSpace', mode });
    } else if (type === 'ChgCharSet') {
      const code = typeof op.code === 'number' && Number.isFinite(op.code) ? Math.floor(op.code) : -1;
      const bom = typeof op.bom === 'number' && Number.isFinite(op.bom) ? Math.floor(op.bom) : undefined;
      validated.push({ type: 'ChgCharSet', code, bom });
    } else if (type === 'ChgmodEOL') {
      const eol = typeof op.eol === 'number' && Number.isFinite(op.eol) ? Math.floor(op.eol) : 0;
      validated.push({ type: 'ChgmodEOL', eol });
    } else if (type === 'ChangeType') {
      const index = typeof op.index === 'number' && Number.isFinite(op.index) ? Math.floor(op.index) : 0;
      validated.push({ type: 'ChangeType', index });
    } else if (type === 'SetFontSize') {
      const size = typeof op.size === 'number' && Number.isFinite(op.size) ? Math.floor(op.size) : 0;
      const shift = typeof op.shift === 'number' && Number.isFinite(op.shift) ? Math.floor(op.shift) : undefined;
      const mode = typeof op.mode === 'number' && Number.isFinite(op.mode) ? Math.floor(op.mode) : undefined;
      validated.push({ type: 'SetFontSize', size, shift, mode });
    } else if (type === 'TextWrapMethod') {
      const method = typeof op.method === 'number' && Number.isFinite(op.method) ? Math.floor(op.method) : -1;
      validated.push({ type: 'TextWrapMethod', method });
    } else if (type === 'SetMsgQuoteStr') {
      const quote = typeof op.quote === 'string' ? op.quote.slice(0, 32) : '';
      validated.push({ type: 'SetMsgQuoteStr', quote });
    } else if (type === 'ToggleKeyHelpSearch') {
      const mode = typeof op.mode === 'number' && Number.isFinite(op.mode) ? Math.floor(op.mode) : undefined;
      validated.push({ type: 'ToggleKeyHelpSearch', mode });
    } else if (type === 'SelectCountMode') {
      const mode = typeof op.mode === 'number' && Number.isFinite(op.mode) ? Math.floor(op.mode) : 0;
      validated.push({ type: 'SelectCountMode', mode });
    } else if (type === 'CtrlCode') {
      const code = typeof op.code === 'number' && Number.isFinite(op.code) ? Math.floor(op.code) : -1;
      validated.push({ type: 'CtrlCode', code });
    } else if (type === 'InsBoxText') {
      if (typeof op.text !== 'string') {
        throw new Error('InsBoxText の引数が文字列ではありません。');
      }
      if (op.text.length > maxTextPerOp) {
        throw new Error(`InsBoxText の1回あたり挿入文字数が上限（${maxTextPerOp.toLocaleString()}文字）を超えました。`);
      }
      totalInsertedChars += op.text.length;
      if (totalInsertedChars > maxTotalInsertedChars) {
        throw new Error(`マクロの累積挿入文字数が上限（${maxTotalInsertedChars.toLocaleString()}文字）を超えました。`);
      }
      validated.push({ type: 'InsBoxText', text: op.text });
    } else if (type === 'MoveCursorLayout') {
      const row = typeof op.row === 'number' && Number.isFinite(op.row) ? Math.floor(op.row) : 1;
      const col = typeof op.col === 'number' && Number.isFinite(op.col) ? Math.floor(op.col) : 1;
      const sel = typeof op.sel === 'number' && Number.isFinite(op.sel) ? Math.floor(op.sel) : 0;
      validated.push({ type: 'MoveCursorLayout', row, col, sel });
    } else if (type === 'FileOpen') {
      const pathHint = typeof op.pathHint === 'string' ? op.pathHint.slice(0, 1024) : undefined;
      const charCode = typeof op.charCode === 'number' && Number.isFinite(op.charCode) ? Math.floor(op.charCode) : undefined;
      const viewMode = typeof op.viewMode === 'number' && Number.isFinite(op.viewMode) ? Math.floor(op.viewMode) : undefined;
      validated.push({ type: 'FileOpen', pathHint, charCode, viewMode });
    } else if (type === 'FileSaveAs') {
      const pathHint = typeof op.pathHint === 'string' ? op.pathHint.slice(0, 1024) : undefined;
      const charCode = typeof op.charCode === 'number' && Number.isFinite(op.charCode) ? Math.floor(op.charCode) : undefined;
      const eol = typeof op.eol === 'number' && Number.isFinite(op.eol) ? Math.floor(op.eol) : undefined;
      validated.push({ type: 'FileSaveAs', pathHint, charCode, eol });
    } else if (type === 'PutFile') {
      const pathHint = typeof op.pathHint === 'string' ? op.pathHint.slice(0, 1024) : undefined;
      const charCode = typeof op.charCode === 'number' && Number.isFinite(op.charCode) ? Math.floor(op.charCode) : undefined;
      const option = typeof op.option === 'number' && Number.isFinite(op.option) ? Math.floor(op.option) : undefined;
      validated.push({ type: 'PutFile', pathHint, charCode, option });
    } else if (type === 'InsFile') {
      const pathHint = typeof op.pathHint === 'string' ? op.pathHint.slice(0, 1024) : undefined;
      const charCode = typeof op.charCode === 'number' && Number.isFinite(op.charCode) ? Math.floor(op.charCode) : undefined;
      const reserved = typeof op.reserved === 'number' && Number.isFinite(op.reserved) ? Math.floor(op.reserved) : undefined;
      validated.push({ type: 'InsFile', pathHint, charCode, reserved });
    } else if (type === 'SetViewTop') {
      const line = typeof op.line === 'number' && Number.isFinite(op.line) ? Math.floor(op.line) : 1;
      validated.push({ type: 'SetViewTop', line });
    } else if (type === 'SetViewLeft') {
      const col = typeof op.col === 'number' && Number.isFinite(op.col) ? Math.floor(op.col) : 1;
      validated.push({ type: 'SetViewLeft', col });
    } else if (
      type === 'WheelUp' ||
      type === 'WheelDown' ||
      type === 'WheelLeft' ||
      type === 'WheelRight' ||
      type === 'WheelPageUp' ||
      type === 'WheelPageDown' ||
      type === 'WheelPageLeft' ||
      type === 'WheelPageRight'
    ) {
      const raw = typeof op.count === 'number' && Number.isFinite(op.count) ? Math.floor(op.count) : 1;
      const count = Math.max(1, Math.min(1000, raw));
      validated.push({ type, count });
    } else if (type === 'GoLogicalLineTop_BoxSel') {
      const opt1 = typeof op.opt1 === 'number' && Number.isFinite(op.opt1) ? Math.floor(op.opt1) : undefined;
      const opt2 = typeof op.opt2 === 'number' && Number.isFinite(op.opt2) ? Math.floor(op.opt2) : undefined;
      validated.push({ type: 'GoLogicalLineTop_BoxSel', opt1, opt2 });
    } else if (type === 'GoLineTop' || type === 'GoLineTop_Sel') {
      const opt = typeof op.opt === 'number' && Number.isFinite(op.opt) ? Math.floor(op.opt) : undefined;
      validated.push({ type, opt });
    } else if (type === 'InsText') {
      if (typeof op.text !== 'string') {
        throw new Error('InsText の引数が文字列ではありません。');
      }
      if (op.text.length > maxTextPerOp) {
        throw new Error(`InsText の1回あたり挿入文字数が上限（${maxTextPerOp.toLocaleString()}文字）を超えました。`);
      }
      totalInsertedChars += op.text.length;
      if (totalInsertedChars > maxTotalInsertedChars) {
        throw new Error(`マクロの総挿入文字数が上限（${maxTotalInsertedChars.toLocaleString()}文字）を超えました。`);
      }
      validated.push({ type: 'InsText', text: op.text });
    } else if (type === 'Char') {
      const code = typeof op.code === 'number' && Number.isFinite(op.code) ? Math.floor(op.code) : -1;
      if (code < 0 || code > 0x10ffff) {
        throw new Error('Char の文字コードが不正です。');
      }
      totalInsertedChars += 1;
      if (totalInsertedChars > maxTotalInsertedChars) {
        throw new Error(`マクロの総挿入文字数が上限（${maxTotalInsertedChars.toLocaleString()}文字）を超えました。`);
      }
      validated.push({ type: 'Char', code });
    } else if (type === 'ChangeTabWidth') {
      const width = typeof op.width === 'number' && Number.isFinite(op.width) ? Math.floor(op.width) : -1;
      if (width < 1 || width > 64) {
        throw new Error('ChangeTabWidth のタブ幅が不正です（1〜64）。');
      }
      validated.push({ type: 'ChangeTabWidth', width });
    } else if (type === 'ChangeWrapColumn') {
      const col = typeof op.col === 'number' && Number.isFinite(op.col) ? Math.floor(op.col) : -1;
      if (col < 10 || col > 10240) {
        throw new Error('ChangeWrapColumn の折り返し桁が不正です（10〜10240）。');
      }
      validated.push({ type: 'ChangeWrapColumn', col });
    } else if (type === 'StatusMsg') {
      if (typeof op.text !== 'string' || op.text.length > maxTextPerOp) {
        throw new Error('StatusMsg の引数が不正です。');
      }
      const flag = typeof op.flag === 'number' && Number.isFinite(op.flag) ? Math.floor(op.flag) : undefined;
      validated.push({ type: 'StatusMsg', text: op.text, flag });
    } else if (type === 'SetClipboard' || type === 'MessageBox' || type === 'TraceOut' || type === 'AddTail') {
      if (typeof op.text !== 'string' || op.text.length > maxTextPerOp) {
        throw new Error(`${type} の引数が不正です。`);
      }
      validated.push({ type, text: op.text });
    } else if (type === 'SearchNext' || type === 'SearchPrev') {
      if (typeof op.pattern !== 'string' || op.pattern.length > 2000) {
        throw new Error(`${type} の検索文字列が不正です。`);
      }
      const opt = typeof op.opt === 'number' && Number.isFinite(op.opt) ? Math.floor(op.opt) : 0;
      validated.push({ type, pattern: op.pattern, opt });
    } else if (type === 'Replace' || type === 'ReplaceAll') {
      if (
        typeof op.from !== 'string' ||
        typeof op.to !== 'string' ||
        op.from.length > 2000 ||
        op.to.length > maxTextPerOp
      ) {
        throw new Error(`${type} の引数が不正です。`);
      }
      const opt = typeof op.opt === 'number' && Number.isFinite(op.opt) ? Math.floor(op.opt) : 0;
      validated.push({ type, from: op.from, to: op.to, opt });
    } else if (type === 'Jump') {
      const line = typeof op.line === 'number' && Number.isFinite(op.line) ? Math.floor(op.line) : 1;
      const col = typeof op.col === 'number' && Number.isFinite(op.col) ? Math.floor(op.col) : 1;
      validated.push({ type: 'Jump', line, col });
    } else if (type === 'MoveCursor') {
      const row = typeof op.row === 'number' && Number.isFinite(op.row) ? Math.floor(op.row) : 1;
      const col = typeof op.col === 'number' && Number.isFinite(op.col) ? Math.floor(op.col) : 1;
      const sel = typeof op.sel === 'number' && Number.isFinite(op.sel) ? Math.floor(op.sel) : 0;
      validated.push({ type: 'MoveCursor', row, col, sel });
    } else {
      throw new Error(`許可されていないマクロ操作です: ${type}`);
    }
  }
  return validated;
}

/**
 * 検証済みの MacroOp 列をホスト側の MacroContext へ適用する。
 * 大量操作時の再描画嵐を防ぐため、UIコールバック (setCursor / setSelection / triggerChange) はバッチ化して末尾で反映する。
 */
export function replayMacroOps(ops: MacroOp[], context: MacroContext): void {
  const { buffer, bookmarkManager, setCursor, setSelection, triggerChange } = context;
  let tabSize = context.tabSize || 4;
  const eol = eolStringFor(context.lineEnding);
  let clipboard = context.clipboardText ?? '';
  let messageCount = 0;
  let pathIoDialogCount = 0;

  // 低1: ホスト適用側の累積文書増加文字数上限 (DuplicateLine / Paste / ReplaceAll の肥大化攻撃・フリーズ防止)
  const MAX_HOST_GROWTH_CHARS = 1_000_000;
  let totalGrowthChars = 0;
  const assertGrowthWithinLimit = (addedChars: number, opName: string) => {
    if (addedChars <= 0) return;
    totalGrowthChars += addedChars;
    if (totalGrowthChars > MAX_HOST_GROWTH_CHARS) {
      throw new Error(
        `マクロの適用による累積文字数増加が上限（${MAX_HOST_GROWTH_CHARS.toLocaleString()}文字）を超えました（${opName}）。`
      );
    }
  };

  let cursorDirty = false;
  let selectionDirty = false;
  let contentDirty = false;

  const flushUiState = () => {
    if (selectionDirty) {
      setSelection(context.selection);
      selectionDirty = false;
    }
    if (cursorDirty) {
      setCursor(context.cursor);
      cursorDirty = false;
    }
    if (contentDirty) {
      triggerChange();
      contentDirty = false;
    }
  };

  const clampPosToCharBoundary = (pos: Position): Position => {
    const line = Math.max(0, Math.min(buffer.getLineCount() - 1, pos.line));
    const column = clampUtf16Col(buffer.getLine(line), pos.column);
    return { line, column };
  };

  const updateCursorAndSel = (newPos: Position, extendSel: boolean) => {
    const safePos = clampPosToCharBoundary(newPos);
    if (extendSel) {
      context.selection = {
        start: context.selection ? context.selection.start : clampPosToCharBoundary(context.cursor),
        end: safePos,
        isBoxSelect: false,
      };
      selectionDirty = true;
    } else if (context.selection) {
      context.selection = null;
      selectionDirty = true;
    }
    context.cursor = safePos;
    cursorDirty = true;
  };

  const deleteCurrentSelection = (): Position => {
    const sel = context.selection!;
    let newPos: Position;
    if (sel.isBoxSelect && sel.boxStartCol !== undefined && sel.boxEndCol !== undefined) {
      const targetLine = Math.min(sel.start.line, sel.end.line);
      const startVCol = Math.min(sel.boxStartCol, sel.boxEndCol);
      buffer.deleteBox(sel.start.line, sel.end.line, sel.boxStartCol, sel.boxEndCol, tabSize);
      const lineText = buffer.getLine(targetLine);
      const mappedCol = TextBuffer.visualColToInsertIndex(lineText, startVCol, tabSize).index;
      newPos = {
        line: targetLine,
        column: mappedCol,
      };
    } else {
      const norm = normalizeSel(sel);
      const sLine = Math.max(0, Math.min(buffer.getLineCount() - 1, norm.start.line));
      const eLine = Math.max(0, Math.min(buffer.getLineCount() - 1, norm.end.line));
      const sText = buffer.getLine(sLine);
      const eText = buffer.getLine(eLine);
      let sCol = Math.max(0, Math.min(sText.length, norm.start.column));
      let eCol = Math.max(0, Math.min(eText.length, norm.end.column));
      if (isInsideSurrogatePair(sText, sCol)) sCol -= 1;
      if (isInsideSurrogatePair(eText, eCol)) eCol += 1;
      newPos = buffer.deleteRange({
        start: { line: sLine, column: sCol },
        end: { line: eLine, column: eCol },
        isBoxSelect: false,
      }).newPos;
    }
    context.selection = null;
    context.cursor = newPos;
    selectionDirty = true;
    cursorDirty = true;
    contentDirty = true;
    return newPos;
  };

  const applySelectionOrAllTransform = (fn: (text: string) => string, opName: string) => {
    if (context.selection) {
      const norm = normalizeSel(context.selection);
      const selected = buffer.getTextInRange(context.selection, tabSize);
      const transformed = fn(selected);
      assertGrowthWithinLimit(transformed.length - selected.length, opName);
      const delPos = deleteCurrentSelection();
      const endPos = buffer.insert(delPos, transformed);
      context.selection = { start: norm.start, end: endPos, isBoxSelect: false };
      context.cursor = endPos;
      selectionDirty = true;
      cursorDirty = true;
      contentDirty = true;
    } else {
      const full = buffer.getText();
      const transformed = fn(full);
      assertGrowthWithinLimit(transformed.length - full.length, opName);
      buffer.setText(transformed);
      contentDirty = true;
    }
  };

  const applyTabSpaceTransform = (fn: (text: string, startVisualCol: number) => string, opName: string) => {
    if (context.selection) {
      if (
        context.selection.isBoxSelect &&
        context.selection.boxStartCol !== undefined &&
        context.selection.boxEndCol !== undefined
      ) {
        const sLine = Math.max(0, Math.min(context.selection.start.line, context.selection.end.line));
        const eLine = Math.min(buffer.getLineCount() - 1, Math.max(context.selection.start.line, context.selection.end.line));
        const sCol = Math.min(context.selection.boxStartCol, context.selection.boxEndCol);
        const eCol = Math.max(context.selection.boxStartCol, context.selection.boxEndCol);
        let changed = false;
        for (let l = sLine; l <= eLine; l++) {
          const lineText = buffer.getLine(l);
          const { startIdx, endIdx, startVCol } = TextBuffer.visualColsToCharRange(lineText, sCol, eCol, tabSize);
          if (startIdx < endIdx) {
            const left = lineText.slice(0, startIdx);
            const mid = lineText.slice(startIdx, endIdx);
            const right = lineText.slice(endIdx);
            const transformed = fn(mid, startVCol);
            const nextLineText = left + transformed + right;
            if (nextLineText !== lineText) {
              assertGrowthWithinLimit(nextLineText.length - lineText.length, opName);
              buffer.replaceLine(l, nextLineText);
              changed = true;
            }
          }
        }
        if (changed) {
          contentDirty = true;
        }
        return;
      }

      const norm = normalizeSel(context.selection);
      const lineCount = buffer.getLineCount();
      const startLine = Math.max(0, Math.min(norm.start.line, lineCount - 1));
      const endLine = Math.max(startLine, Math.min(norm.end.line, lineCount - 1));
      const startLineText = buffer.getLine(startLine);
      const endLineText = buffer.getLine(endLine);
      let startCol = Math.max(0, Math.min(norm.start.column, startLineText.length));
      let endCol = Math.max(0, Math.min(norm.end.column, endLineText.length));
      if (isInsideSurrogatePair(startLineText, startCol)) startCol -= 1;
      if (isInsideSurrogatePair(endLineText, endCol)) endCol += 1;
      if (startLine === endLine && endCol < startCol) endCol = startCol;
      const normStart: Position = { line: startLine, column: startCol };

      let lastEndCol = startCol;
      let changed = false;
      for (let l = startLine; l <= endLine; l++) {
        const lineText = buffer.getLine(l);
        const segStart = l === startLine ? startCol : 0;
        const segEnd = l === endLine ? endCol : lineText.length;
        const left = lineText.slice(0, segStart);
        const mid = lineText.slice(segStart, segEnd);
        const right = lineText.slice(segEnd);
        const lineStartVCol =
          l === startLine
            ? TextBuffer.visualColsToCharRange(left, 0, Number.MAX_SAFE_INTEGER, tabSize).endVCol
            : 0;
        const transformed = segStart < segEnd ? fn(mid, lineStartVCol) : '';
        const nextLineText = left + transformed + right;
        if (nextLineText !== lineText) {
          assertGrowthWithinLimit(nextLineText.length - lineText.length, opName);
          buffer.replaceLine(l, nextLineText);
          changed = true;
        }
        if (l === endLine) {
          lastEndCol = left.length + transformed.length;
        }
      }
      const newEnd: Position = { line: endLine, column: lastEndCol };
      context.selection = { start: normStart, end: newEnd, isBoxSelect: false };
      context.cursor = newEnd;
      selectionDirty = true;
      cursorDirty = true;
      if (changed) {
        contentDirty = true;
      }
    } else {
      const lineCount = buffer.getLineCount();
      let changed = false;
      for (let l = 0; l < lineCount; l++) {
        const lineText = buffer.getLine(l);
        const nextLineText = fn(lineText, 0);
        if (nextLineText !== lineText) {
          assertGrowthWithinLimit(nextLineText.length - lineText.length, opName);
          buffer.replaceLine(l, nextLineText);
          changed = true;
        }
      }
      const clampedCursor = clampPosToCharBoundary(context.cursor);
      if (clampedCursor.line !== context.cursor.line || clampedCursor.column !== context.cursor.column) {
        context.cursor = clampedCursor;
        cursorDirty = true;
      }
      if (changed) {
        contentDirty = true;
      }
    }
  };

  const applyLineTransform = (fn: (lines: string[]) => string[]) => {
    const lineCount = buffer.getLineCount();
    const range = TextTransform.resolveTargetLineRange(lineCount, context.selection);
    if (!range) return;
    const { startLine, endLine, isScopedSelection } = range;
    const targetLines: string[] = [];
    for (let i = startLine; i <= endLine; i++) targetLines.push(buffer.getLine(i));
    const transformed = fn(targetLines);
    buffer.replaceLineRange(startLine, endLine, transformed);
    if (isScopedSelection) {
      context.selection = null;
      context.cursor = { line: Math.min(startLine, Math.max(0, buffer.getLineCount() - 1)), column: 0 };
      selectionDirty = true;
    } else {
      context.cursor = { line: Math.min(context.cursor.line, Math.max(0, buffer.getLineCount() - 1)), column: 0 };
    }
    cursorDirty = true;
    contentDirty = true;
  };

  const getOffsetFromPos = (pos: Position): number => {
    let offset = 0;
    for (let i = 0; i < pos.line; i++) {
      offset += buffer.getLine(i).length + 1; // normalized '\n'
    }
    return offset + Math.min(pos.column, buffer.getLine(pos.line).length);
  };

  const getPosFromOffset = (offset: number): Position => {
    let remaining = Math.max(0, offset);
    const total = buffer.getLineCount();
    for (let i = 0; i < total; i++) {
      const len = buffer.getLine(i).length;
      if (remaining <= len) {
        return { line: i, column: remaining };
      }
      remaining -= len + 1;
    }
    const last = Math.max(0, total - 1);
    return { line: last, column: buffer.getLine(last).length };
  };

  const findMatch = (pattern: string, opt: number, backward: boolean): { start: Position; end: Position } | null => {
    const regex = buildSearchRegex(pattern, opt, true);
    if (!regex) return null;
    const text = buffer.getText('LF');
    const wrap = (opt & 0x20) !== 0;

    const startOffset = context.selection
      ? getOffsetFromPos(backward ? normalizeSel(context.selection).start : normalizeSel(context.selection).end)
      : getOffsetFromPos(context.cursor);

    if (!backward) {
      // C20 整合: RegExp.lastIndex を検索起点に設定して元テキスト全体を exec し重なる候補・後読み・アンカーを保持
      const searchStart = Math.max(0, Math.min(startOffset, text.length));
      regex.lastIndex = searchStart;
      let m: RegExpExecArray | null;
      while ((m = regex.exec(text)) !== null) {
        if (m[0].length === 0) {
          if (regex.lastIndex >= text.length) break;
          regex.lastIndex++;
          continue;
        }
        return { start: getPosFromOffset(m.index), end: getPosFromOffset(m.index + m[0].length) };
      }

      if (!wrap || searchStart === 0) return null;

      regex.lastIndex = 0;
      while ((m = regex.exec(text)) !== null) {
        if (m.index >= searchStart) break;
        if (m[0].length === 0) {
          if (regex.lastIndex >= text.length) break;
          regex.lastIndex++;
          continue;
        }
        return { start: getPosFromOffset(m.index), end: getPosFromOffset(m.index + m[0].length) };
      }
      return null;
    }

    let lastBefore: { start: number; end: number } | null = null;
    let lastOverall: { start: number; end: number } | null = null;
    regex.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(text)) !== null) {
      if (m[0].length === 0) {
        if (regex.lastIndex >= text.length) break;
        regex.lastIndex++;
        continue;
      }
      const hit = { start: m.index, end: m.index + m[0].length };
      lastOverall = hit;
      if (hit.end <= startOffset) {
        lastBefore = hit;
      } else if (!wrap) {
        break;
      }
    }

    if (lastBefore) {
      return { start: getPosFromOffset(lastBefore.start), end: getPosFromOffset(lastBefore.end) };
    }
    if (!wrap) return null;

    let lastAfter: { start: number; end: number } | null = null;
    const clampedStart = Math.max(0, Math.min(startOffset, text.length));
    regex.lastIndex = clampedStart;
    while ((m = regex.exec(text)) !== null) {
      if (m[0].length === 0) {
        if (regex.lastIndex >= text.length) break;
        regex.lastIndex++;
        continue;
      }
      lastAfter = { start: m.index, end: m.index + m[0].length };
    }
    const chosen = lastAfter ?? lastOverall;
    if (!chosen) return null;
    return { start: getPosFromOffset(chosen.start), end: getPosFromOffset(chosen.end) };
  };

  for (const op of ops) {
    switch (op.type) {
      case 'InsText': {
        let insertPos = clampPosToCharBoundary(context.cursor);
        if (context.selection) {
          insertPos = deleteCurrentSelection();
        }
        const newPos = buffer.insert(insertPos, op.text);
        context.cursor = newPos;
        cursorDirty = true;
        contentDirty = true;
        break;
      }
      case 'Char': {
        const text = charCodeToText(op.code);
        if (text) {
          let insertPos = clampPosToCharBoundary(context.cursor);
          if (context.selection) {
            insertPos = deleteCurrentSelection();
          }
          const newPos = buffer.insert(insertPos, text);
          context.cursor = newPos;
          cursorDirty = true;
          contentDirty = true;
        }
        break;
      }
      case 'Delete': {
        if (context.selection) {
          deleteCurrentSelection();
          break;
        }
        const curLine = buffer.getLine(context.cursor.line);
        const startCol = clampUtf16Col(curLine, context.cursor.column);
        if (startCol < curLine.length) {
          const step = nextUtf16CharStep(curLine, startCol);
          buffer.deleteRange({
            start: { line: context.cursor.line, column: startCol },
            end: { line: context.cursor.line, column: startCol + step },
            isBoxSelect: false,
          });
          if (startCol !== context.cursor.column) {
            context.cursor = { line: context.cursor.line, column: startCol };
            cursorDirty = true;
          }
          contentDirty = true;
        } else if (context.cursor.line < buffer.getLineCount() - 1) {
          buffer.deleteRange({
            start: { line: context.cursor.line, column: startCol },
            end: { line: context.cursor.line + 1, column: 0 },
            isBoxSelect: false,
          });
          if (startCol !== context.cursor.column) {
            context.cursor = { line: context.cursor.line, column: startCol };
            cursorDirty = true;
          }
          contentDirty = true;
        }
        break;
      }
      case 'DeleteBack': {
        if (context.selection) {
          deleteCurrentSelection();
          break;
        }
        const curLine = buffer.getLine(context.cursor.line);
        const curCol = Math.max(0, Math.min(curLine.length, context.cursor.column));
        if (isInsideSurrogatePair(curLine, curCol)) {
          const nextCol = curCol - 1;
          buffer.deleteRange({
            start: { line: context.cursor.line, column: nextCol },
            end: { line: context.cursor.line, column: curCol + 1 },
            isBoxSelect: false,
          });
          context.cursor = { line: context.cursor.line, column: nextCol };
          cursorDirty = true;
          contentDirty = true;
        } else if (curCol > 0) {
          const step = prevUtf16CharStep(curLine, curCol);
          const nextCol = curCol - step;
          buffer.deleteRange({
            start: { line: context.cursor.line, column: nextCol },
            end: { line: context.cursor.line, column: curCol },
            isBoxSelect: false,
          });
          context.cursor = { line: context.cursor.line, column: nextCol };
          cursorDirty = true;
          contentDirty = true;
        } else if (context.cursor.line > 0) {
          const prevLineLen = buffer.getLine(context.cursor.line - 1).length;
          buffer.deleteRange({
            start: { line: context.cursor.line - 1, column: prevLineLen },
            end: { line: context.cursor.line, column: 0 },
            isBoxSelect: false,
          });
          context.cursor = { line: context.cursor.line - 1, column: prevLineLen };
          cursorDirty = true;
          contentDirty = true;
        }
        break;
      }
      case 'DeleteLine':
      case 'CutLine': {
        const l = context.cursor.line;
        const lineText = buffer.getLine(l);
        if (op.type === 'CutLine') {
          clipboard = lineText + eol;
          context.setClipboardText?.(clipboard);
        }
        const total = buffer.getLineCount();
        if (l < total - 1) {
          buffer.deleteRange({ start: { line: l, column: 0 }, end: { line: l + 1, column: 0 }, isBoxSelect: false });
        } else {
          buffer.deleteRange({ start: { line: l, column: 0 }, end: { line: l, column: lineText.length }, isBoxSelect: false });
        }
        context.selection = null;
        context.cursor = { line: Math.min(l, buffer.getLineCount() - 1), column: 0 };
        selectionDirty = true;
        cursorDirty = true;
        contentDirty = true;
        break;
      }
      case 'LineDeleteToStart':
      case 'LineCutToStart': {
        const l = context.cursor.line;
        const lineText = buffer.getLine(l);
        const endCol = clampUtf16Col(lineText, context.cursor.column);
        if (endCol > 0) {
          if (op.type === 'LineCutToStart') {
            clipboard = lineText.slice(0, endCol);
            context.setClipboardText?.(clipboard);
          }
          buffer.deleteRange({
            start: { line: l, column: 0 },
            end: { line: l, column: endCol },
            isBoxSelect: false,
          });
          context.cursor = { line: l, column: 0 };
          context.selection = null;
          selectionDirty = true;
          cursorDirty = true;
          contentDirty = true;
        }
        break;
      }
      case 'LineDeleteToEnd':
      case 'LineCutToEnd': {
        const l = context.cursor.line;
        const lineText = buffer.getLine(l);
        const startCol = clampUtf16Col(lineText, context.cursor.column);
        if (startCol < lineText.length) {
          if (op.type === 'LineCutToEnd') {
            clipboard = lineText.slice(startCol);
            context.setClipboardText?.(clipboard);
          }
          buffer.deleteRange({
            start: { line: l, column: startCol },
            end: { line: l, column: lineText.length },
            isBoxSelect: false,
          });
          if (startCol !== context.cursor.column) {
            context.cursor = { line: l, column: startCol };
            cursorDirty = true;
          }
          context.selection = null;
          selectionDirty = true;
          contentDirty = true;
        }
        break;
      }
      case 'WordDelete':
      case 'WordCut': {
        const l = context.cursor.line;
        const lineText = buffer.getLine(l);
        let s = context.cursor.column;
        let e = context.cursor.column;
        while (s > 0 && isWordChar(lineText[s - 1])) s--;
        while (e < lineText.length && isWordChar(lineText[e])) e++;
        if (s < e) {
          if (op.type === 'WordCut') {
            clipboard = lineText.slice(s, e);
            context.setClipboardText?.(clipboard);
          }
          buffer.deleteRange({ start: { line: l, column: s }, end: { line: l, column: e }, isBoxSelect: false });
          context.cursor = { line: l, column: s };
          context.selection = null;
          selectionDirty = true;
          cursorDirty = true;
          contentDirty = true;
        }
        break;
      }
      case 'WordDeleteToStart': {
        const l = context.cursor.line;
        const lineText = buffer.getLine(l);
        let s = context.cursor.column;
        if (s > 0) {
          s--;
          while (s > 0 && !isWordChar(lineText[s])) s--;
          while (s > 0 && isWordChar(lineText[s - 1])) s--;
          buffer.deleteRange({ start: { line: l, column: s }, end: context.cursor, isBoxSelect: false });
          context.cursor = { line: l, column: s };
          context.selection = null;
          selectionDirty = true;
          cursorDirty = true;
          contentDirty = true;
        }
        break;
      }
      case 'WordDeleteToEnd': {
        const l = context.cursor.line;
        const lineText = buffer.getLine(l);
        let e = context.cursor.column;
        if (e < lineText.length) {
          e++;
          while (e < lineText.length && isWordChar(lineText[e])) e++;
          while (e < lineText.length && !isWordChar(lineText[e])) e++;
          buffer.deleteRange({ start: context.cursor, end: { line: l, column: e }, isBoxSelect: false });
          context.selection = null;
          selectionDirty = true;
          contentDirty = true;
        }
        break;
      }
      case 'PageUp':
      case 'PageUp_Sel':
      case 'PageDown':
      case 'PageDown_Sel':
      case 'HalfPageUp':
      case 'HalfPageUp_Sel':
      case 'HalfPageDown':
      case 'HalfPageDown_Sel': {
        const step = op.type.startsWith('Half') ? 12 : 25;
        const delta = op.type.includes('Up') ? -step : step;
        const targetLine = Math.max(0, Math.min(buffer.getLineCount() - 1, context.cursor.line + delta));
        const clampedCol = Math.min(context.cursor.column, buffer.getLine(targetLine).length);
        updateCursorAndSel({ line: targetLine, column: clampedCol }, op.type.endsWith('_Sel'));
        break;
      }
      case 'BracketPair': {
        const match = BracketMatcher.findMatchingBracket(buffer, context.cursor);
        if (match) {
          updateCursorAndSel(match, false);
        }
        break;
      }
      case 'DuplicateLine': {
        const l = context.cursor.line;
        const lineText = buffer.getLine(l);
        assertGrowthWithinLimit(lineText.length + eol.length, 'DuplicateLine');
        const lineEndingToPreserve =
          l < buffer.getLineCount() - 1
            ? buffer.getLineEnding(l)
            : l > 0
            ? buffer.getLineEnding(l - 1)
            : context.lineEnding || buffer.getDefaultLineEnding();
        const savedNextEnding = buffer.getLineEnding(l);
        buffer.insert({ line: l, column: lineText.length }, '\n' + lineText);
        buffer.setLineEnding(l, lineEndingToPreserve);
        if (l + 1 < buffer.getLineCount() - 1) {
          buffer.setLineEnding(l + 1, savedNextEnding);
        }
        context.cursor = { line: l + 1, column: clampUtf16Col(lineText, context.cursor.column) };
        cursorDirty = true;
        contentDirty = true;
        break;
      }
      case 'IndentTab': {
        const sLine = context.selection ? normalizeSel(context.selection).start.line : context.cursor.line;
        const eLine = context.selection ? normalizeSel(context.selection).end.line : context.cursor.line;
        assertGrowthWithinLimit(Math.max(0, eLine - sLine + 1), 'IndentTab');
        for (let i = sLine; i <= eLine; i++) {
          buffer.insert({ line: i, column: 0 }, '\t');
        }
        contentDirty = true;
        break;
      }
      case 'UnindentTab': {
        const sLine = context.selection ? normalizeSel(context.selection).start.line : context.cursor.line;
        const eLine = context.selection ? normalizeSel(context.selection).end.line : context.cursor.line;
        for (let i = sLine; i <= eLine; i++) {
          const line = buffer.getLine(i);
          if (line.startsWith('\t')) {
            buffer.deleteRange({ start: { line: i, column: 0 }, end: { line: i, column: 1 }, isBoxSelect: false });
          } else {
            const lead = line.match(/^ +/)?.[0].length || 0;
            const rem = Math.min(tabSize, lead);
            if (rem > 0) {
              buffer.deleteRange({ start: { line: i, column: 0 }, end: { line: i, column: rem }, isBoxSelect: false });
            }
          }
        }
        contentDirty = true;
        break;
      }
      case 'IndentSpace': {
        const sLine = context.selection ? normalizeSel(context.selection).start.line : context.cursor.line;
        const eLine = context.selection ? normalizeSel(context.selection).end.line : context.cursor.line;
        const spaces = ' '.repeat(tabSize);
        assertGrowthWithinLimit(Math.max(0, eLine - sLine + 1) * spaces.length, 'IndentSpace');
        for (let i = sLine; i <= eLine; i++) {
          buffer.insert({ line: i, column: 0 }, spaces);
        }
        contentDirty = true;
        break;
      }
      case 'UnindentSpace': {
        const sLine = context.selection ? normalizeSel(context.selection).start.line : context.cursor.line;
        const eLine = context.selection ? normalizeSel(context.selection).end.line : context.cursor.line;
        for (let i = sLine; i <= eLine; i++) {
          const line = buffer.getLine(i);
          const lead = line.match(/^ +/)?.[0].length || 0;
          const rem = Math.min(tabSize, lead);
          if (rem > 0) {
            buffer.deleteRange({ start: { line: i, column: 0 }, end: { line: i, column: rem }, isBoxSelect: false });
          }
        }
        contentDirty = true;
        break;
      }
      case 'Down2':
      case 'Down2_Sel': {
        const nextLine = Math.min(buffer.getLineCount() - 1, context.cursor.line + 2);
        const clampedCol = Math.min(context.cursor.column, buffer.getLine(nextLine).length);
        updateCursorAndSel({ line: nextLine, column: clampedCol }, op.type === 'Down2_Sel');
        break;
      }
      case 'Up2':
      case 'Up2_Sel': {
        const prevLine = Math.max(0, context.cursor.line - 2);
        const clampedCol = Math.min(context.cursor.column, buffer.getLine(prevLine).length);
        updateCursorAndSel({ line: prevLine, column: clampedCol }, op.type === 'Up2_Sel');
        break;
      }
      case 'GoNextParagraph':
      case 'GoNextParagraph_Sel': {
        const maxLine = buffer.getLineCount() - 1;
        let l = context.cursor.line;
        while (l < maxLine && buffer.getLine(l).trim() !== '') l++;
        while (l < maxLine && buffer.getLine(l).trim() === '') l++;
        updateCursorAndSel({ line: l, column: 0 }, op.type === 'GoNextParagraph_Sel');
        break;
      }
      case 'GoPrevParagraph':
      case 'GoPrevParagraph_Sel': {
        let l = context.cursor.line;
        while (l > 0 && buffer.getLine(l).trim() !== '') l--;
        while (l > 0 && buffer.getLine(l).trim() === '') l--;
        while (l > 0 && buffer.getLine(l - 1).trim() !== '') l--;
        updateCursorAndSel({ line: l, column: 0 }, op.type === 'GoPrevParagraph_Sel');
        break;
      }
      case 'Up_BoxSel':
      case 'Down_BoxSel':
      case 'Left_BoxSel':
      case 'Right_BoxSel':
      case 'Up2_BoxSel':
      case 'Down2_BoxSel':
      case 'WordLeft_BoxSel':
      case 'WordRight_BoxSel':
      case 'GoLineTop_BoxSel':
      case 'GoLineEnd_BoxSel':
      case 'GoFileTop_BoxSel':
      case 'GoFileEnd_BoxSel':
      case 'PageUp_BoxSel':
      case 'PageDown_BoxSel':
      case 'HalfPageUp_BoxSel':
      case 'HalfPageDown_BoxSel': {
        const curPos = clampPosToCharBoundary(context.cursor);
        const startAnchor = context.selection ? context.selection.start : curPos;
        const startBoxCol =
          context.selection && context.selection.isBoxSelect && context.selection.boxStartCol !== undefined
            ? context.selection.boxStartCol
            : TextBuffer.visualColsToCharRange(buffer.getLine(startAnchor.line).slice(0, startAnchor.column), 0, Number.MAX_SAFE_INTEGER, tabSize).endVCol;
        const maxLine = buffer.getLineCount() - 1;
        let nextPos: Position = { ...curPos };
        if (op.type === 'Up_BoxSel') {
          const l = Math.max(0, curPos.line - 1);
          nextPos = { line: l, column: Math.min(curPos.column, buffer.getLine(l).length) };
        } else if (op.type === 'Down_BoxSel') {
          const l = Math.min(maxLine, curPos.line + 1);
          nextPos = { line: l, column: Math.min(curPos.column, buffer.getLine(l).length) };
        } else if (op.type === 'Up2_BoxSel') {
          const l = Math.max(0, curPos.line - 2);
          nextPos = { line: l, column: Math.min(curPos.column, buffer.getLine(l).length) };
        } else if (op.type === 'Down2_BoxSel') {
          const l = Math.min(maxLine, curPos.line + 2);
          nextPos = { line: l, column: Math.min(curPos.column, buffer.getLine(l).length) };
        } else if (op.type === 'Left_BoxSel') {
          nextPos = curPos.column > 0
            ? { line: curPos.line, column: curPos.column - prevUtf16CharStep(buffer.getLine(curPos.line), curPos.column) }
            : curPos.line > 0
            ? { line: curPos.line - 1, column: buffer.getLine(curPos.line - 1).length }
            : curPos;
        } else if (op.type === 'Right_BoxSel') {
          const lineLen = buffer.getLine(curPos.line).length;
          nextPos = curPos.column < lineLen
            ? { line: curPos.line, column: curPos.column + nextUtf16CharStep(buffer.getLine(curPos.line), curPos.column) }
            : curPos.line < maxLine
            ? { line: curPos.line + 1, column: 0 }
            : curPos;
        } else if (op.type === 'WordLeft_BoxSel') {
          const lt = buffer.getLine(curPos.line);
          let col = curPos.column;
          if (col > 0) {
            col--;
            while (col > 0 && !isWordChar(lt[col])) col--;
            while (col > 0 && isWordChar(lt[col - 1])) col--;
          }
          nextPos = { line: curPos.line, column: col };
        } else if (op.type === 'WordRight_BoxSel') {
          const lt = buffer.getLine(curPos.line);
          let col = curPos.column;
          if (col < lt.length) {
            col++;
            while (col < lt.length && isWordChar(lt[col])) col++;
            while (col < lt.length && !isWordChar(lt[col])) col++;
          }
          nextPos = { line: curPos.line, column: col };
        } else if (op.type === 'GoLineTop_BoxSel') {
          nextPos = { line: curPos.line, column: 0 };
        } else if (op.type === 'GoLineEnd_BoxSel') {
          nextPos = { line: curPos.line, column: buffer.getLine(curPos.line).length };
        } else if (op.type === 'GoFileTop_BoxSel') {
          nextPos = { line: 0, column: 0 };
        } else if (op.type === 'GoFileEnd_BoxSel') {
          nextPos = { line: maxLine, column: buffer.getLine(maxLine).length };
        } else if (op.type === 'PageUp_BoxSel' || op.type === 'HalfPageUp_BoxSel') {
          const delta = op.type === 'PageUp_BoxSel' ? 25 : 12;
          const l = Math.max(0, curPos.line - delta);
          nextPos = { line: l, column: Math.min(curPos.column, buffer.getLine(l).length) };
        } else if (op.type === 'PageDown_BoxSel' || op.type === 'HalfPageDown_BoxSel') {
          const delta = op.type === 'PageDown_BoxSel' ? 25 : 12;
          const l = Math.min(maxLine, curPos.line + delta);
          nextPos = { line: l, column: Math.min(curPos.column, buffer.getLine(l).length) };
        }
        const safeNext = clampPosToCharBoundary(nextPos);
        const endBoxCol = TextBuffer.visualColsToCharRange(buffer.getLine(safeNext.line).slice(0, safeNext.column), 0, Number.MAX_SAFE_INTEGER, tabSize).endVCol;
        context.selection = {
          start: startAnchor,
          end: safeNext,
          isBoxSelect: true,
          boxStartCol: startBoxCol,
          boxEndCol: endBoxCol,
        };
        context.cursor = safeNext;
        selectionDirty = true;
        cursorDirty = true;
        break;
      }
      case 'Down':
      case 'Down_Sel': {
        const nextLine = Math.min(buffer.getLineCount() - 1, context.cursor.line + 1);
        const clampedCol = Math.min(context.cursor.column, buffer.getLine(nextLine).length);
        updateCursorAndSel({ line: nextLine, column: clampedCol }, op.type === 'Down_Sel');
        break;
      }
      case 'Up':
      case 'Up_Sel': {
        const prevLine = Math.max(0, context.cursor.line - 1);
        const clampedCol = Math.min(context.cursor.column, buffer.getLine(prevLine).length);
        updateCursorAndSel({ line: prevLine, column: clampedCol }, op.type === 'Up_Sel');
        break;
      }
      case 'Left':
      case 'Left_Sel': {
        let newPos: Position;
        if (context.cursor.column > 0) {
          const curLine = buffer.getLine(context.cursor.line);
          const step = prevUtf16CharStep(curLine, context.cursor.column);
          newPos = { line: context.cursor.line, column: context.cursor.column - step };
        } else if (context.cursor.line > 0) {
          const prevLen = buffer.getLine(context.cursor.line - 1).length;
          newPos = { line: context.cursor.line - 1, column: prevLen };
        } else {
          newPos = { ...context.cursor };
        }
        updateCursorAndSel(newPos, op.type === 'Left_Sel');
        break;
      }
      case 'Right':
      case 'Right_Sel': {
        const curLine = buffer.getLine(context.cursor.line);
        const lineLen = curLine.length;
        let newPos: Position;
        if (context.cursor.column < lineLen) {
          const step = nextUtf16CharStep(curLine, context.cursor.column);
          newPos = { line: context.cursor.line, column: context.cursor.column + step };
        } else if (context.cursor.line < buffer.getLineCount() - 1) {
          newPos = { line: context.cursor.line + 1, column: 0 };
        } else {
          newPos = { ...context.cursor };
        }
        updateCursorAndSel(newPos, op.type === 'Right_Sel');
        break;
      }
      case 'WordLeft':
      case 'WordLeft_Sel': {
        const lineText = buffer.getLine(context.cursor.line);
        let col = context.cursor.column;
        if (col > 0) {
          col--;
          while (col > 0 && !isWordChar(lineText[col])) col--;
          while (col > 0 && isWordChar(lineText[col - 1])) col--;
        }
        updateCursorAndSel({ line: context.cursor.line, column: col }, op.type === 'WordLeft_Sel');
        break;
      }
      case 'WordRight':
      case 'WordRight_Sel': {
        const lineText = buffer.getLine(context.cursor.line);
        let col = context.cursor.column;
        if (col < lineText.length) {
          col++;
          while (col < lineText.length && isWordChar(lineText[col])) col++;
          while (col < lineText.length && !isWordChar(lineText[col])) col++;
        }
        updateCursorAndSel({ line: context.cursor.line, column: col }, op.type === 'WordRight_Sel');
        break;
      }
      case 'GoLineTop':
      case 'GoLineTop_Sel': {
        const curLineText = buffer.getLine(context.cursor.line);
        let targetCol = 0;
        // 本家 GoLineTop(opt): bit0(1)=先頭空白を無視(スマートHome)
        if (op.opt !== undefined && (op.opt & 1) !== 0) {
          const firstNonWs = curLineText.search(/\S/);
          targetCol = context.cursor.column === firstNonWs ? 0 : firstNonWs !== -1 ? firstNonWs : 0;
        }
        updateCursorAndSel({ line: context.cursor.line, column: targetCol }, op.type === 'GoLineTop_Sel');
        break;
      }
      case 'GoLineEnd':
      case 'GoLineEnd_Sel': {
        const lineLen = buffer.getLine(context.cursor.line).length;
        updateCursorAndSel({ line: context.cursor.line, column: lineLen }, op.type === 'GoLineEnd_Sel');
        break;
      }
      case 'GoFileTop':
      case 'GoFileTop_Sel': {
        updateCursorAndSel({ line: 0, column: 0 }, op.type === 'GoFileTop_Sel');
        break;
      }
      case 'GoFileEnd':
      case 'GoFileEnd_Sel': {
        const total = buffer.getLineCount();
        const lastLineLen = buffer.getLine(total - 1).length;
        updateCursorAndSel({ line: total - 1, column: lastLineLen }, op.type === 'GoFileEnd_Sel');
        break;
      }
      case 'BookmarkSet': {
        bookmarkManager.toggle(context.cursor.line);
        contentDirty = true;
        break;
      }
      case 'BookmarkNext': {
        const next = bookmarkManager.getNext(context.cursor.line, buffer.getLineCount());
        if (next !== null) {
          context.cursor = { line: next, column: 0 };
          cursorDirty = true;
        }
        break;
      }
      case 'BookmarkPrev': {
        const prev = bookmarkManager.getPrev(context.cursor.line);
        if (prev !== null) {
          context.cursor = { line: prev, column: 0 };
          cursorDirty = true;
        }
        break;
      }
      case 'BookmarkReset': {
        bookmarkManager.clearAll();
        contentDirty = true;
        break;
      }
      case 'SelectAll': {
        const total = buffer.getLineCount();
        const lastLen = buffer.getLine(total - 1).length;
        context.selection = {
          start: { line: 0, column: 0 },
          end: { line: total - 1, column: lastLen },
          isBoxSelect: false,
        };
        context.cursor = { line: total - 1, column: lastLen };
        selectionDirty = true;
        cursorDirty = true;
        break;
      }
      case 'SelectLine': {
        const l = context.cursor.line;
        const nextLine = l < buffer.getLineCount() - 1 ? l + 1 : l;
        const endCol = l < buffer.getLineCount() - 1 ? 0 : buffer.getLine(l).length;
        context.selection = {
          start: { line: l, column: 0 },
          end: { line: nextLine, column: endCol },
          isBoxSelect: false,
        };
        context.cursor = { line: nextLine, column: endCol };
        selectionDirty = true;
        cursorDirty = true;
        break;
      }
      case 'SelectWord': {
        const lineText = buffer.getLine(context.cursor.line);
        let s = context.cursor.column;
        let e = context.cursor.column;
        while (s > 0 && isWordChar(lineText[s - 1])) s--;
        while (e < lineText.length && isWordChar(lineText[e])) e++;
        if (s < e) {
          context.selection = {
            start: { line: context.cursor.line, column: s },
            end: { line: context.cursor.line, column: e },
            isBoxSelect: false,
          };
          context.cursor = { line: context.cursor.line, column: e };
          selectionDirty = true;
          cursorDirty = true;
        }
        break;
      }
      case 'BeginSelect': {
        const pos = clampPosToCharBoundary(context.cursor);
        context.selection = { start: pos, end: pos, isBoxSelect: false };
        selectionDirty = true;
        break;
      }
      case 'BeginBoxSelect': {
        const pos = clampPosToCharBoundary(context.cursor);
        const vCol = TextBuffer.visualColsToCharRange(
          buffer.getLine(pos.line),
          0,
          Number.MAX_SAFE_INTEGER,
          tabSize
        ).endVCol;
        const curVCol = TextBuffer.visualColsToCharRange(
          buffer.getLine(pos.line).slice(0, pos.column),
          0,
          Number.MAX_SAFE_INTEGER,
          tabSize
        ).endVCol;
        const boxCol = Math.min(curVCol, vCol);
        context.selection = {
          start: pos,
          end: pos,
          isBoxSelect: true,
          boxStartCol: boxCol,
          boxEndCol: boxCol,
        };
        selectionDirty = true;
        break;
      }
      case 'ChangeTabWidth': {
        if (Number.isInteger(op.width) && op.width >= 1 && op.width <= 64) {
          tabSize = op.width;
        }
        break;
      }
      case 'ChangeWrapColumn': {
        if (Number.isInteger(op.col) && op.col >= 10 && op.col <= 10240) {
          context.onChangeWrapColumn?.(op.col);
        }
        break;
      }
      case 'CurLineTop': {
        context.onScrollCursorLine?.('top');
        break;
      }
      case 'CurLineCenter': {
        context.onScrollCursorLine?.('center');
        break;
      }
      case 'CurLineBottom': {
        context.onScrollCursorLine?.('bottom');
        break;
      }
      case 'StatusMsg': {
        context.onStatusMessage?.(op.text, op.flag);
        break;
      }
      case 'FileNew':
      case 'FileClose':
      case 'WinClose':
      case 'WinCloseAll':
      case 'GroupClose':
      case 'TabMoveRight':
      case 'TabMoveLeft':
      case 'TabCloseOther':
      case 'TabCloseLeft':
      case 'TabCloseRight':
      case 'NextWindow':
      case 'PrevWindow':
      case 'SplitWinV':
      case 'SplitWinH':
      case 'SplitWinVH':
      case 'ShowToolbar':
      case 'ShowFunckey':
      case 'ShowTab':
      case 'ShowStatusbar':
      case 'ShowMiniMap': {
        context.onTabWindowAction?.(op.type);
        break;
      }
      case 'FileSave':
      case 'FileSaveAll':
      case 'FileSaveAsDialog':
      case 'FileCloseOpen':
      case 'FileReopen':
      case 'FileReopenSJIS':
      case 'FileReopenJIS':
      case 'FileReopenEUC':
      case 'FileReopenLatin1':
      case 'FileReopenUNICODE':
      case 'FileReopenUNICODEBE':
      case 'FileReopenUTF8':
      case 'FileReopenUTF7':
      case 'FileReopenCESU8':
      case 'Print':
      case 'PrintDialog':
      case 'PrintPreview':
      case 'PrintPageSetup':
      case 'Browse':
      case 'ViewMode':
      case 'ReadOnly': {
        context.onFileAction?.(op.type);
        break;
      }
      case 'OpenHfromtoC': {
        context.onPathIoAction?.(op);
        break;
      }
      case 'FileOpen':
      case 'FileSaveAs':
      case 'PutFile':
      case 'InsFile': {
        pathIoDialogCount += 1;
        if (pathIoDialogCount > MAX_MACRO_DIALOGS_PER_RUN) {
          context.onStatusMessage?.(
            `マクロ内のダイアログ表示回数が上限（${MAX_MACRO_DIALOGS_PER_RUN}回）を超えたため ${op.type} を中止しました。`
          );
          break;
        }
        context.onPathIoAction?.(op);
        break;
      }
      case 'SearchDialog':
      case 'ReplaceDialog':
      case 'SearchStartPos':
      case 'Grep':
      case 'GrepReplace':
      case 'Outline':
      case 'TagJump':
      case 'TagJumpBack':
      case 'DirectTagJump':
      case 'KeywordTagJump':
      case 'Compare':
      case 'DiffDialog':
      case 'Diff':
      case 'DiffNext':
      case 'DiffPrev':
      case 'DiffReset':
      case 'BookmarkView':
      case 'BookmarkPattern':
      case 'FuncListNext':
      case 'FuncListPrev': {
        context.onSearchAction?.(op);
        break;
      }
      case 'SetCookie': {
        context.onSetCookie?.(op.scope, op.key, op.value);
        break;
      }
      case 'DeleteCookie': {
        context.onDeleteCookie?.(op.scope, op.key);
        break;
      }
      case 'SetDrawSwitch': {
        context.onSetDrawSwitch?.(op.flag !== 0);
        break;
      }
      case 'ChangeInsertSpace': {
        if (op.mode === 0 || op.mode === 1) {
          context.onChangeInsertSpace?.(op.mode === 1);
        }
        break;
      }
      case 'ChgmodINS':
      case 'ChgCharSet':
      case 'ChgmodEOL':
      case 'TypeList':
      case 'ChangeType':
      case 'OptionType':
      case 'OptionCommon':
      case 'OptionFavorite':
      case 'SelectFont':
      case 'SetFontSize':
      case 'WrapWindowWidth':
      case 'TextWrapMethod':
      case 'SetMsgQuoteStr':
      case 'ToggleKeyHelpSearch':
      case 'CommandList':
      case 'About':
      case 'CtrlCodeDialog':
      case 'WindowList':
      case 'RMenu':
      case 'NextGroup':
      case 'PrevGroup':
      case 'Complete':
      case 'TileWinV':
      case 'TileWinH':
      case 'CopyTag':
      case 'TagMake':
      case 'SelectCountMode': {
        context.onModeAction?.(op);
        break;
      }
      case 'AutoToSJIS':
      case 'JIStoSJIS':
      case 'EUCtoSJIS':
      case 'CodeCnvUNICODEtoSJIS':
      case 'CodeCnvUNICODEBEtoSJIS':
      case 'UTF8toSJIS':
      case 'UTF7toSJIS':
      case 'SJIStoJIS':
      case 'SJIStoEUC':
      case 'SJIStoUTF8':
      case 'SJIStoUTF7': {
        context.onCodeCnvAction?.(op.type);
        break;
      }
      case 'Base64Decode':
      case 'Uudecode': {
        if (!context.selection) {
          context.onStatusMessage?.(`${op.type}: 変換対象のテキストが選択されていません。`);
          break;
        }
        const range = normalizeSel(context.selection);
        const src = buffer.getTextInRange({ start: range.start, end: range.end, isBoxSelect: false });
        const res = op.type === 'Base64Decode' ? decodeBase64ToText(src) : decodeUuencodeToText(src);
        if (!res.ok) {
          context.onStatusMessage?.(`${op.type}: デコードに失敗したため本文を変更しませんでした。`);
          break;
        }
        assertGrowthWithinLimit(res.text.length - src.length, op.type);
        const { newPos } = buffer.deleteRange({ start: range.start, end: range.end, isBoxSelect: false });
        buffer.insert(newPos, res.text);
        context.selection = null;
        context.cursor = { ...range.start };
        cursorDirty = true;
        selectionDirty = true;
        contentDirty = true;
        break;
      }
      case 'CtrlCode': {
        if ((op.code >= 1 && op.code <= 31) || op.code === 127) {
          const ch = String.fromCharCode(op.code);
          assertGrowthWithinLimit(ch.length, op.type);
          const pos = context.cursor;
          buffer.insert(pos, ch);
          context.cursor = { line: pos.line, column: pos.column + 1 };
          cursorDirty = true;
          contentDirty = true;
        }
        break;
      }
      case 'CopyColorHtml':
      case 'CopyColorHtmlWithLineNumber': {
        const range = context.selection ? normalizeSel(context.selection) : null;
        const raw = range ? buffer.getTextInRange({ start: range.start, end: range.end, isBoxSelect: false }) : buffer.getText();
        const withLn = op.type === 'CopyColorHtmlWithLineNumber';
        const startLine = range ? range.start.line : 0;
        const htmlLines = raw.split(/\r\n|\n|\r/).map((ln, idx) => {
          const esc = escapeHtmlSimple(ln);
          if (!withLn) return esc;
          const num = String(startLine + idx + 1).padStart(4, ' ');
          return `<span style="color:#888">${num}:</span> ${esc}`;
        });
        const html = `<pre style="font-family:monospace;white-space:pre">${htmlLines.join('\n')}</pre>`;
        context.setClipboardText?.(html);
        break;
      }
      case 'CopyKeyBindList': {
        context.onCopyKeyBindList?.();
        break;
      }
      case 'PasteBox': {
        const clip = context.clipboardText || '';
        if (!clip) break;
        const clipLines = clip.split(/\r\n|\n|\r/);
        assertGrowthWithinLimit(clip.length, op.type);
        const start = context.selection ? normalizeSel(context.selection).start : context.cursor;
        for (let i = 0; i < clipLines.length; i++) {
          const targetLine = start.line + i;
          if (targetLine >= buffer.getLineCount()) {
            buffer.insert({ line: buffer.getLineCount() - 1, column: buffer.getLine(buffer.getLineCount() - 1).length }, `${eol}${clipLines[i]}`);
          } else {
            const curLine = buffer.getLine(targetLine);
            const col = Math.min(start.column, curLine.length);
            const pad = start.column > curLine.length ? ' '.repeat(start.column - curLine.length) : '';
            buffer.insert({ line: targetLine, column: col }, pad + clipLines[i]);
          }
        }
        contentDirty = true;
        break;
      }
      case 'InsBoxText': {
        if (!op.text) break;
        const boxLines = op.text.split(/\r\n|\n|\r/);
        assertGrowthWithinLimit(op.text.length, op.type);
        const start = context.selection ? normalizeSel(context.selection).start : context.cursor;
        for (let i = 0; i < boxLines.length; i++) {
          const targetLine = start.line + i;
          if (targetLine >= buffer.getLineCount()) {
            buffer.insert({ line: buffer.getLineCount() - 1, column: buffer.getLine(buffer.getLineCount() - 1).length }, `${eol}${boxLines[i]}`);
          } else {
            const curLine = buffer.getLine(targetLine);
            const col = Math.min(start.column, curLine.length);
            const pad = start.column > curLine.length ? ' '.repeat(start.column - curLine.length) : '';
            buffer.insert({ line: targetLine, column: col }, pad + boxLines[i]);
          }
        }
        contentDirty = true;
        break;
      }
      case 'InsertFileUsedRecently': {
        context.onInsertRecentFiles?.();
        break;
      }
      case 'CustMenu1':
      case 'CustMenu2':
      case 'CustMenu3':
      case 'CustMenu4':
      case 'CustMenu5':
      case 'CustMenu6':
      case 'CustMenu7':
      case 'CustMenu8':
      case 'CustMenu9':
      case 'CustMenu10':
      case 'CustMenu11':
      case 'CustMenu12':
      case 'CustMenu13':
      case 'CustMenu14':
      case 'CustMenu15':
      case 'CustMenu16':
      case 'CustMenu17':
      case 'CustMenu18':
      case 'CustMenu19':
      case 'CustMenu20':
      case 'CustMenu21':
      case 'CustMenu22':
      case 'CustMenu23':
      case 'CustMenu24': {
        const idx = parseInt(op.type.slice('CustMenu'.length), 10);
        context.onOpenCustMenu?.(idx);
        break;
      }
      case 'MoveHistPrev':
        context.onMoveHistAction?.('prev');
        break;
      case 'MoveHistNext':
        context.onMoveHistAction?.('next');
        break;
      case 'MoveHistSet':
        context.onMoveHistAction?.('set');
        break;
      case 'GoModifyLineNext':
      case 'GoModifyLinePrev':
      case 'GoModifyLineNext_Sel':
      case 'GoModifyLinePrev_Sel': {
        const isNext = op.type === 'GoModifyLineNext' || op.type === 'GoModifyLineNext_Sel';
        const isSel = op.type.endsWith('_Sel');
        const total = buffer.getLineCount();
        let target = -1;
        if (isNext) {
          for (let i = context.cursor.line + 1; i < total; i++) {
            if (buffer.isLineModified(i)) { target = i; break; }
          }
          if (target < 0) {
            for (let i = 0; i <= context.cursor.line; i++) {
              if (buffer.isLineModified(i)) { target = i; break; }
            }
          }
        } else {
          for (let i = context.cursor.line - 1; i >= 0; i--) {
            if (buffer.isLineModified(i)) { target = i; break; }
          }
          if (target < 0) {
            for (let i = total - 1; i >= context.cursor.line; i--) {
              if (buffer.isLineModified(i)) { target = i; break; }
            }
          }
        }
        if (target < 0) {
          context.onStatusMessage?.('変更行が見つかりませんでした。');
          break;
        }
        const anchor = isSel ? (context.selection ? context.selection.start : { ...context.cursor }) : null;
        context.cursor = { line: target, column: 0 };
        cursorDirty = true;
        if (anchor) {
          context.selection = { start: anchor, end: { ...context.cursor }, isBoxSelect: false };
          selectionDirty = true;
        } else if (context.selection) {
          context.selection = null;
          selectionDirty = true;
        }
        break;
      }
      case 'F_WndScrollDown':
        context.onScrollDelta?.(1, 0);
        break;
      case 'F_WndScrollUp':
        context.onScrollDelta?.(-1, 0);
        break;
      case 'WheelUp':
        context.onScrollDelta?.(-3 * (op.count ?? 1), 0);
        break;
      case 'WheelDown':
        context.onScrollDelta?.(3 * (op.count ?? 1), 0);
        break;
      case 'WheelLeft':
        context.onScrollDelta?.(0, -3 * (op.count ?? 1));
        break;
      case 'WheelRight':
        context.onScrollDelta?.(0, 3 * (op.count ?? 1));
        break;
      case 'WheelPageUp':
        context.onScrollDelta?.(-(Math.max(1, context.viewLines ?? 20) * (op.count ?? 1)), 0);
        break;
      case 'WheelPageDown':
        context.onScrollDelta?.(Math.max(1, context.viewLines ?? 20) * (op.count ?? 1), 0);
        break;
      case 'WheelPageLeft':
        context.onScrollDelta?.(0, -(Math.max(1, context.viewColumns ?? 40) * (op.count ?? 1)));
        break;
      case 'WheelPageRight':
        context.onScrollDelta?.(0, Math.max(1, context.viewColumns ?? 40) * (op.count ?? 1));
        break;
      case 'SetViewTop':
        context.onSetViewTop?.(Math.max(1, op.line));
        break;
      case 'SetViewLeft':
        context.onSetViewLeft?.(Math.max(1, op.col));
        break;
      case 'PropertyFile':
        context.onPropertyFile?.();
        break;
      case 'CommitUndoBuffer':
        context.onCommitUndoBuffer?.();
        break;
      case 'MoveCursorLayout': {
        const lineIdx = Math.max(0, Math.min(buffer.getLineCount() - 1, op.row - 1));
        const lineText = buffer.getLine(lineIdx);
        const colIdx = Math.max(0, Math.min(lineText.length, op.col - 1));
        const anchor = op.sel ? (context.selection ? context.selection.start : { ...context.cursor }) : null;
        context.cursor = { line: lineIdx, column: colIdx };
        cursorDirty = true;
        if (op.sel && anchor) {
          context.selection = {
            start: anchor,
            end: { ...context.cursor },
            isBoxSelect: op.sel === 2,
          };
          selectionDirty = true;
        } else if (context.selection) {
          context.selection = null;
          selectionDirty = true;
        }
        break;
      }
      case 'GoLogicalLineTop_BoxSel': {
        const anchor = context.selection ? context.selection.start : { ...context.cursor };
        const lineText = buffer.getLine(context.cursor.line);
        let targetCol = 0;
        if (op.opt1 && (op.opt1 & 1)) {
          const m = lineText.match(/^[ \t]*/);
          const ws = m ? m[0].length : 0;
          if (ws < lineText.length && context.cursor.column !== ws) {
            targetCol = ws;
          }
        }
        context.cursor = { line: context.cursor.line, column: targetCol };
        context.selection = {
          start: anchor,
          end: { ...context.cursor },
          isBoxSelect: true,
          boxStartCol: Math.min(anchor.column, targetCol),
          boxEndCol: Math.max(anchor.column, targetCol),
        };
        cursorDirty = true;
        selectionDirty = true;
        break;
      }
      case 'CancelMode': {
        if (context.selection) {
          context.selection = null;
          selectionDirty = true;
        }
        context.onClearSearchMark?.();
        break;
      }
      case 'Copy': {
        if (context.selection) {
          clipboard = buffer.getTextInRange(context.selection, tabSize);
        } else {
          clipboard = buffer.getLine(context.cursor.line) + eol;
        }
        context.setClipboardText?.(clipboard);
        break;
      }
      case 'CopyCRLF': {
        const raw = context.selection
          ? buffer.getTextInRange(context.selection, tabSize)
          : buffer.getLine(context.cursor.line) + '\r\n';
        clipboard = raw.replace(/\r\n|\r|\n/g, '\r\n');
        context.setClipboardText?.(clipboard);
        break;
      }
      case 'CopyAddCRLF': {
        const raw = context.selection
          ? buffer.getTextInRange(context.selection, tabSize)
          : buffer.getLine(context.cursor.line) + eol;
        clipboard = raw.replace(/\r\n|\r|\n/g, eol);
        context.setClipboardText?.(clipboard);
        break;
      }
      case 'CopyLines':
      case 'CopyLinesAsPassage':
      case 'CopyLinesWithLineNumber': {
        const sLine = context.selection ? normalizeSel(context.selection).start.line : context.cursor.line;
        const eLine = context.selection ? normalizeSel(context.selection).end.line : context.cursor.line;
        const outLines: string[] = [];
        for (let l = sLine; l <= eLine; l++) {
          const text = buffer.getLine(l);
          outLines.push(
            op.type === 'CopyLinesWithLineNumber'
              ? `${l + 1}: ${text}`
              : op.type === 'CopyLinesAsPassage'
              ? `> ${text}`
              : text
          );
        }
        clipboard = outLines.join(eol) + eol;
        context.setClipboardText?.(clipboard);
        break;
      }
      case 'AddTail': {
        if (op.text) {
          assertGrowthWithinLimit(op.text.length, 'AddTail');
          const lastLine = buffer.getLineCount() - 1;
          const lastCol = buffer.getLine(lastLine).length;
          const newPos = buffer.insert({ line: lastLine, column: lastCol }, op.text);
          context.cursor = newPos;
          context.selection = null;
          selectionDirty = true;
          cursorDirty = true;
          contentDirty = true;
        }
        break;
      }
      case 'InsertDate': {
        const now = new Date();
        const pad = (n: number) => String(n).padStart(2, '0');
        const str = `${now.getFullYear()}/${pad(now.getMonth() + 1)}/${pad(now.getDate())}`;
        assertGrowthWithinLimit(str.length, 'InsertDate');
        let pos = clampPosToCharBoundary(context.cursor);
        if (context.selection) pos = deleteCurrentSelection();
        context.cursor = buffer.insert(pos, str);
        cursorDirty = true;
        contentDirty = true;
        break;
      }
      case 'InsertTime': {
        const now = new Date();
        const pad = (n: number) => String(n).padStart(2, '0');
        const str = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
        assertGrowthWithinLimit(str.length, 'InsertTime');
        let pos = clampPosToCharBoundary(context.cursor);
        if (context.selection) pos = deleteCurrentSelection();
        context.cursor = buffer.insert(pos, str);
        cursorDirty = true;
        contentDirty = true;
        break;
      }
      case 'CopyFilename': {
        clipboard = context.fileName || '';
        context.setClipboardText?.(clipboard);
        break;
      }
      case 'CopyLine': {
        clipboard = buffer.getLine(context.cursor.line) + eol;
        context.setClipboardText?.(clipboard);
        break;
      }
      case 'Cut': {
        if (context.selection) {
          clipboard = buffer.getTextInRange(context.selection, tabSize);
          context.setClipboardText?.(clipboard);
          deleteCurrentSelection();
        } else {
          const l = context.cursor.line;
          const lineText = buffer.getLine(l);
          clipboard = lineText + eol;
          context.setClipboardText?.(clipboard);
          if (l < buffer.getLineCount() - 1) {
            buffer.deleteRange({ start: { line: l, column: 0 }, end: { line: l + 1, column: 0 }, isBoxSelect: false });
          } else {
            buffer.deleteRange({ start: { line: l, column: 0 }, end: { line: l, column: lineText.length }, isBoxSelect: false });
          }
          context.cursor = { line: Math.min(l, buffer.getLineCount() - 1), column: 0 };
          cursorDirty = true;
          contentDirty = true;
        }
        break;
      }
      case 'Paste': {
        if (clipboard) {
          assertGrowthWithinLimit(clipboard.length, 'Paste');
          let pos = clampPosToCharBoundary(context.cursor);
          if (context.selection) pos = deleteCurrentSelection();
          const newPos = buffer.insert(pos, clipboard);
          context.cursor = newPos;
          cursorDirty = true;
          contentDirty = true;
        }
        break;
      }
      case 'SetClipboard': {
        clipboard = op.text;
        context.setClipboardText?.(clipboard);
        break;
      }
      case 'SearchNext':
      case 'SearchPrev': {
        const found = findMatch(op.pattern, op.opt, op.type === 'SearchPrev');
        context.onSearchMark?.(op.pattern, (op.opt & 0x04) !== 0, (op.opt & 0x02) !== 0);
        if (found) {
          context.selection = { start: found.start, end: found.end, isBoxSelect: false };
          context.cursor = found.end;
          selectionDirty = true;
          cursorDirty = true;
        }
        break;
      }
      case 'Replace': {
        const isRegex = (op.opt & 0x04) !== 0;
        const useClipboard = (op.opt & 0x40) !== 0;
        const repText = useClipboard ? clipboard : unescapeReplacementText(op.to, isRegex);
        const regex = buildSearchRegex(op.from, op.opt, false);
        if (regex) {
          // 既に選択中のテキストが一致すれば置換、そうでなければ次を検索して置換
          let target = context.selection ? normalizeSel(context.selection) : null;
          if (target) {
            const curSelText = buffer.getTextInRange(context.selection!, tabSize);
            if (!regex.test(curSelText)) {
              target = findMatch(op.from, op.opt, false);
            }
          } else {
            target = findMatch(op.from, op.opt, false);
          }
          if (target) {
            const matchedText = buffer.getTextInRange(
              { start: target.start, end: target.end, isBoxSelect: false },
              tabSize
            );
            const replaced = useClipboard || !isRegex ? repText : matchedText.replace(regex, repText);
            assertGrowthWithinLimit(replaced.length - matchedText.length, 'Replace');
            buffer.deleteRange({ start: target.start, end: target.end, isBoxSelect: false });
            const endPos = buffer.insert(target.start, replaced);
            context.selection = null;
            context.cursor = endPos;
            selectionDirty = true;
            cursorDirty = true;
            contentDirty = true;
          }
        }
        break;
      }
      case 'ReplaceAll': {
        const isRegex = (op.opt & 0x04) !== 0;
        const useClipboard = (op.opt & 0x40) !== 0;
        const inSelection = (op.opt & 0x80) !== 0 && !!context.selection;
        const targetMode = op.opt & 0x300; // 0x000: selected, 0x100: head, 0x200: tail, 0x300: delete matching lines
        const regex = buildSearchRegex(op.from, op.opt, true);
        if (regex) {
          const repText = useClipboard ? clipboard : unescapeReplacementText(op.to, isRegex);
          const wrapMode = targetMode === 0x100 ? 'head' : targetMode === 0x200 ? 'tail' : undefined;
          const doReplace = (src: string) => {
            if (targetMode === 0x300) {
              const srcLines = src.split('\n');
              const kept = srcLines.filter((l) => {
                regex.lastIndex = 0;
                return !regex.test(l);
              });
              return kept.length === 0 ? '' : kept.join('\n');
            }
            if (useClipboard || !isRegex) {
              let growth = 0;
              return src.replace(regex, (m) => {
                const nextPart =
                  wrapMode === 'head'
                    ? repText + m
                    : wrapMode === 'tail'
                    ? m + repText
                    : repText;
                const delta = nextPart.length - m.length;
                if (delta > 0) {
                  growth += delta;
                  if (totalGrowthChars + growth > MAX_HOST_GROWTH_CHARS) {
                    throw new Error(
                      `マクロの適用による累積文字数増加が上限（${MAX_HOST_GROWTH_CHARS.toLocaleString()}文字）を超えました（ReplaceAll）。`
                    );
                  }
                }
                return nextPart;
              });
            }
            return replaceTextForGrep(
              src,
              {
                query: op.from,
                isRegex: true,
                matchCase: (op.opt & 0x02) !== 0,
                matchWholeWord: (op.opt & 0x01) !== 0,
              },
              op.to,
              1_000_000,
              wrapMode
            ).newText;
          };
          if (inSelection && context.selection) {
            const norm = normalizeSel(context.selection);
            const selText = buffer.getTextInRange(context.selection, tabSize);
            const replaced = doReplace(selText);
            if (replaced !== selText) {
              assertGrowthWithinLimit(replaced.length - selText.length, 'ReplaceAll');
              const delPos = deleteCurrentSelection();
              const endPos = buffer.insert(delPos, replaced);
              context.selection = { start: norm.start, end: endPos, isBoxSelect: false };
              context.cursor = endPos;
              selectionDirty = true;
              cursorDirty = true;
              contentDirty = true;
            }
          } else if (targetMode === 0x300) {
            const toDelete: number[] = [];
            const lineCount = buffer.getLineCount();
            for (let l = 0; l < lineCount; l++) {
              regex.lastIndex = 0;
              if (regex.test(buffer.getLine(l))) {
                toDelete.push(l);
              }
            }
            if (toDelete.length > 0) {
              buffer.deleteLines(toDelete);
              context.selection = null;
              context.cursor = { line: Math.min(context.cursor.line, Math.max(0, buffer.getLineCount() - 1)), column: 0 };
              selectionDirty = true;
              cursorDirty = true;
              contentDirty = true;
            }
          } else {
            const full = buffer.getText('LF');
            const replaced = doReplace(full);
            if (replaced !== full) {
              assertGrowthWithinLimit(replaced.length - full.length, 'ReplaceAll');
              buffer.setText(replaced.replace(/\n/g, eol));
              context.selection = null;
              context.cursor = { line: Math.min(context.cursor.line, buffer.getLineCount() - 1), column: 0 };
              selectionDirty = true;
              cursorDirty = true;
              contentDirty = true;
            }
          }
        }
        break;
      }
      case 'SearchClearMark': {
        context.onClearSearchMark?.();
        break;
      }
      case 'ToLower': applySelectionOrAllTransform(TextTransform.toLowerCase, 'ToLower'); break;
      case 'ToUpper': applySelectionOrAllTransform(TextTransform.toUpperCase, 'ToUpper'); break;
      case 'ToHankaku': applySelectionOrAllTransform(TextTransform.toHalfWidth, 'ToHankaku'); break;
      case 'ToZenkaku': applySelectionOrAllTransform(TextTransform.toFullWidth, 'ToZenkaku'); break;
      case 'ToZenKata': applySelectionOrAllTransform(TextTransform.hanPlusZenHiraToZenKata, 'ToZenKata'); break;
      case 'ToZenHira': applySelectionOrAllTransform(TextTransform.hanPlusZenKataToZenHira, 'ToZenHira'); break;
      case 'ToHanKata':
      case 'ToHankata':
        applySelectionOrAllTransform(TextTransform.zenKataToHan, op.type);
        break;
      case 'HanKataToZenKata':
        applySelectionOrAllTransform(TextTransform.hanPlusZenHiraToZenKata, 'HanKataToZenKata');
        break;
      case 'HanKataToZenHira':
        applySelectionOrAllTransform(TextTransform.hanPlusZenKataToZenHira, 'HanKataToZenHira');
        break;
      case 'ToHanEi': applySelectionOrAllTransform(TextTransform.zenAlnumToHan, 'ToHanEi'); break;
      case 'ToZenEi': applySelectionOrAllTransform(TextTransform.hanAlnumToZen, 'ToZenEi'); break;
      case 'TABToSPACE':
        applyTabSpaceTransform((t, startVCol) => TextTransform.tabToSpaces(t, tabSize, startVCol), 'TABToSPACE');
        break;
      case 'SPACEToTAB':
        applyTabSpaceTransform((t, startVCol) => TextTransform.spacesToTab(t, tabSize, startVCol), 'SPACEToTAB');
        break;
      case 'LTrim': applyLineTransform(TextTransform.trimLineStart); break;
      case 'RTrim': applyLineTransform(TextTransform.trimLineEnd); break;
      case 'SortAsc': applyLineTransform(TextTransform.sortLinesAsc); break;
      case 'SortDesc': applyLineTransform(TextTransform.sortLinesDesc); break;
      case 'Merge': applyLineTransform(TextTransform.mergeAdjacentDuplicateLines); break;
      case 'Jump': {
        const targetLine = Math.max(0, Math.min(buffer.getLineCount() - 1, op.line - 1));
        const targetCol = clampUtf16Col(buffer.getLine(targetLine), op.col - 1);
        updateCursorAndSel({ line: targetLine, column: targetCol }, false);
        break;
      }
      case 'MoveCursor': {
        const targetLine = Math.max(0, Math.min(buffer.getLineCount() - 1, op.row - 1));
        const targetCol = clampUtf16Col(buffer.getLine(targetLine), op.col - 1);
        updateCursorAndSel({ line: targetLine, column: targetCol }, op.sel === 1);
        break;
      }
      case 'Undo': {
        flushUiState();
        context.undo?.();
        break;
      }
      case 'Redo': {
        flushUiState();
        context.redo?.();
        break;
      }
      case 'ReDraw': {
        break;
      }
      case 'MessageBox': {
        if (messageCount < MAX_MACRO_MESSAGES_PER_RUN) {
          messageCount++;
          context.onMessage?.(op.text);
        }
        break;
      }
      case 'TraceOut': {
        if (context.onTraceOut) {
          context.onTraceOut(op.text);
        } else if (messageCount < MAX_MACRO_MESSAGES_PER_RUN) {
          messageCount++;
          context.onMessage?.(op.text);
        }
        break;
      }
    }
  }

  flushUiState();
}

/**
 * サンドボックス Worker 内で実行するスクリプト本体を生成する。
 * - Worker は opaque (null) origin の sandbox="allow-scripts" iframe 内から起動され、
 *   localStorage / document / window へは物理的にアクセスできない。
 * - 加えて CSP (default-src 'none'; connect-src 'none') により外部通信も遮断される。
 * - さらに Worker 内のネットワーク・ストレージ系グローバルも削除する（多層防御）。
 */
export function buildMacroWorkerSource(): string {
  return `
"use strict";
(function () {
  var globalsToDisable = [
    'fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'importScripts',
    'indexedDB', 'caches', 'BroadcastChannel', 'Worker', 'SharedWorker',
    'MessageChannel', 'localStorage', 'sessionStorage'
  ];
  var targets = [self];
  var proto = Object.getPrototypeOf(self);
  while (proto && proto !== Object.prototype) {
    targets.push(proto);
    proto = Object.getPrototypeOf(proto);
  }
  for (var t = 0; t < targets.length; t++) {
    for (var g = 0; g < globalsToDisable.length; g++) {
      try {
        delete targets[t][globalsToDisable[g]];
      } catch (_e) {
        try {
          Object.defineProperty(targets[t], globalsToDisable[g], {
            value: undefined,
            writable: false,
            configurable: false
          });
        } catch (_e2) {}
      }
    }
  }

  function createVirtualEditor(snapshot, maxOps, maxTextPerOp, maxTotalInsertedChars, dialogSab, dialogWaitMs) {
    var dialogView = (dialogSab && typeof Int32Array !== 'undefined' && typeof Atomics !== 'undefined')
      ? new Int32Array(dialogSab, 0, 3)
      : null;
    var dialogBytes = (dialogSab && typeof Uint8Array !== 'undefined')
      ? new Uint8Array(dialogSab, 12)
      : null;
    var lines = Array.isArray(snapshot.lines) && snapshot.lines.length > 0 ? snapshot.lines.slice() : [''];
    var cursor = { line: snapshot.cursor.line || 0, column: snapshot.cursor.column || 0 };
    var selection = snapshot.selection ? {
      start: { line: snapshot.selection.start.line, column: snapshot.selection.start.column },
      end: { line: snapshot.selection.end.line, column: snapshot.selection.end.column },
      isBoxSelect: Boolean(snapshot.selection.isBoxSelect),
      boxStartCol: typeof snapshot.selection.boxStartCol === 'number' ? snapshot.selection.boxStartCol : undefined,
      boxEndCol: typeof snapshot.selection.boxEndCol === 'number' ? snapshot.selection.boxEndCol : undefined
    } : null;
    var bookmarks = new Set(Array.isArray(snapshot.bookmarks) ? snapshot.bookmarks : []);
    var fileName = typeof snapshot.fileName === 'string' ? snapshot.fileName : '';
    var lineEnding = snapshot.lineEnding || 'CRLF';
    var lineEndings = [];
    for (var leIdx = 0; leIdx < lines.length - 1; leIdx++) {
      var rawLe = Array.isArray(snapshot.lineEndings) ? snapshot.lineEndings[leIdx] : undefined;
      lineEndings.push(rawLe === 'LF' || rawLe === 'CR' || rawLe === 'CRLF' || rawLe === 'NEL' || rawLe === 'PS' || rawLe === 'LS' ? rawLe : lineEnding);
    }
    var encoding = snapshot.encoding || 'Shift_JIS';
    var tabSize = Number(snapshot.tabSize) > 0 ? Math.floor(Number(snapshot.tabSize)) : 4;
    var wrapColumn = Number(snapshot.wrapColumn) > 0 ? Math.floor(Number(snapshot.wrapColumn)) : 0;
    var viewLines = Number(snapshot.viewLines) > 0 ? Math.floor(Number(snapshot.viewLines)) : 0;
    var viewColumns = Number(snapshot.viewColumns) > 0 ? Math.floor(Number(snapshot.viewColumns)) : 0;
    var viewTop = Number(snapshot.viewTop) > 0 ? Math.floor(Number(snapshot.viewTop)) : 0;
    var typeExtensions = typeof snapshot.typeExtensions === 'string' ? snapshot.typeExtensions : '';
    var isShownStatus = Boolean(snapshot.isShownStatus);
    var insertSpacesForTab = Boolean(snapshot.insertSpacesForTab);
    var drawSwitch = 1;
    var modifiedLines = new Set(Array.isArray(snapshot.modifiedLines) ? snapshot.modifiedLines : []);
    var cookies = {
      window: Object.assign({}, (snapshot.macroCookies && snapshot.macroCookies.window) || {}),
      document: Object.assign({}, (snapshot.macroCookies && snapshot.macroCookies.document) || {})
    };
    var cookieKeyRe = /^[0-9A-Za-z_]+$/;
    function isValidCookieScopeLocal(s) { return s === 'window' || s === 'document'; }
    function isValidCookieKeyLocal(k) { return typeof k === 'string' && k.length > 0 && k.length <= 128 && cookieKeyRe.test(k); }
    function totalCookieLenLocal() {
      var total = 0;
      ['window', 'document'].forEach(function (sc) {
        var bucket = cookies[sc];
        Object.keys(bucket).forEach(function (k) { total += k.length + bucket[k].length; });
      });
      return total;
    }
    function wrappedRowCountLocal(text) {
      if (wrapColumn <= 0) return 1;
      var col = 0;
      var rows = 1;
      for (var i = 0; i < text.length; i++) {
        var code = text.charCodeAt(i);
        var w = code === 9 ? (tabSize - (col % tabSize)) : ((code >= 0x80) ? 2 : 1);
        if (col > 0 && col + w > wrapColumn) {
          rows++;
          col = 0;
        }
        col += w;
      }
      return rows;
    }
    function layoutRowOffsetForColLocal(text, targetCol0) {
      if (wrapColumn <= 0 || targetCol0 <= 0) return 0;
      var col = 0;
      var row = 0;
      var limit = Math.min(targetCol0, text.length);
      for (var i = 0; i < limit; i++) {
        var code = text.charCodeAt(i);
        var w = code === 9 ? (tabSize - (col % tabSize)) : ((code >= 0x80) ? 2 : 1);
        if (col > 0 && col + w > wrapColumn) {
          row++;
          col = 0;
        }
        col += w;
      }
      return row;
    }
    var eol = lineEnding === 'LF' ? '\\n' : lineEnding === 'CR' ? '\\r' : lineEnding === 'NEL' ? '\\u0085' : lineEnding === 'PS' ? '\\u2029' : lineEnding === 'LS' ? '\\u2028' : '\\r\\n';
    var clipboard = typeof snapshot.clipboardText === 'string' ? snapshot.clipboardText : '';
    var ops = [];
    var totalInsertedChars = 0;

    function eolForCodeLocal(code) {
      return code === 'LF' ? '\\n' : code === 'CR' ? '\\r' : code === 'NEL' ? '\\u0085' : code === 'PS' ? '\\u2029' : code === 'LS' ? '\\u2028' : '\\r\\n';
    }

    function lineEndingAtLocal(idx) {
      if (idx >= 0 && idx < lineEndings.length) return lineEndings[idx];
      return lineEnding;
    }

    function resetLineEndingsLocal() {
      lineEndings = [];
      for (var i = 0; i < lines.length - 1; i++) {
        lineEndings.push(lineEnding);
      }
    }

    function pushOp(op) {
      if (ops.length >= maxOps) {
        throw new Error('マクロの操作回数が上限（' + maxOps + '回）を超えました。');
      }
      ops.push(op);
    }

    function normalizeRange(sel) {
      var s = sel.start;
      var e = sel.end;
      if (s.line > e.line || (s.line === e.line && s.column > e.column)) {
        return { start: e, end: s };
      }
      return { start: s, end: e };
    }

    function getSelectedTextLocal(sep) {
      if (!selection) return '';
      var r = normalizeRange(selection);
      var sLine = Math.max(0, Math.min(lines.length - 1, r.start.line));
      var eLine = Math.max(0, Math.min(lines.length - 1, r.end.line));
      if (sLine === eLine) {
        return (lines[sLine] || '').slice(r.start.column, r.end.column);
      }
      var res = [(lines[sLine] || '').slice(r.start.column)];
      for (var l = sLine + 1; l < eLine; l++) {
        res.push(lines[l] || '');
      }
      res.push((lines[eLine] || '').slice(0, r.end.column));
      return res.join(sep !== undefined ? sep : eol);
    }

    function escapeReLocal(s) {
      return String(s).replace(/[.*+?^$()|[\\]\\\\{}]/g, '\\\\$&');
    }

    function unescapeRepLocal(to, isRegex) {
      if (!isRegex) return to;
      return String(to)
        .replace(/\\\\r\\\\n/g, '\\n')
        .replace(/\\\\n/g, '\\n')
        .replace(/\\\\t/g, '\\t')
        .replace(/\\\\\\\\/g, '\\\\');
    }

    function buildRegexLocal(pattern, opt, globalFlag) {
      if (!pattern) return null;
      var wholeWord = (opt & 0x01) !== 0;
      var matchCase = (opt & 0x02) !== 0;
      var isRegex = (opt & 0x04) !== 0;
      var src = isRegex ? pattern : escapeReLocal(pattern);
      if (wholeWord) src = '\\\\b' + src + '\\\\b';
      var flags = (globalFlag ? 'g' : '') + (matchCase ? '' : 'i') + 'm';
      try {
        return new RegExp(src, flags);
      } catch (_e) {
        return null;
      }
    }

    function offsetFromPosLocal(pos) {
      var off = 0;
      for (var i = 0; i < pos.line && i < lines.length; i++) {
        off += (lines[i] || '').length + 1;
      }
      return off + Math.min(pos.column, (lines[pos.line] || '').length);
    }

    function posFromOffsetLocal(offset) {
      var rem = Math.max(0, offset);
      for (var i = 0; i < lines.length; i++) {
        var len = (lines[i] || '').length;
        if (rem <= len) return { line: i, column: rem };
        rem -= len + 1;
      }
      var last = Math.max(0, lines.length - 1);
      return { line: last, column: (lines[last] || '').length };
    }

    function findMatchLocal(pattern, opt, backward) {
      var re = buildRegexLocal(pattern, opt, true);
      if (!re) return null;
      var full = lines.join('\\n');
      var wrap = (opt & 0x20) !== 0;
      var startOff = selection
        ? offsetFromPosLocal(backward ? normalizeRange(selection).start : normalizeRange(selection).end)
        : offsetFromPosLocal(cursor);
      var m;
      if (!backward) {
        var searchStart = Math.max(0, Math.min(startOff, full.length));
        re.lastIndex = searchStart;
        while ((m = re.exec(full)) !== null) {
          if (m[0].length === 0) {
            if (re.lastIndex >= full.length) break;
            re.lastIndex++;
            continue;
          }
          return { start: posFromOffsetLocal(m.index), end: posFromOffsetLocal(m.index + m[0].length) };
        }
        if (!wrap || searchStart === 0) return null;
        re.lastIndex = 0;
        while ((m = re.exec(full)) !== null) {
          if (m.index >= searchStart) break;
          if (m[0].length === 0) {
            if (re.lastIndex >= full.length) break;
            re.lastIndex++;
            continue;
          }
          return { start: posFromOffsetLocal(m.index), end: posFromOffsetLocal(m.index + m[0].length) };
        }
        return null;
      }

      var lastBefore = null;
      var lastOverall = null;
      re.lastIndex = 0;
      while ((m = re.exec(full)) !== null) {
        if (m[0].length === 0) {
          if (re.lastIndex >= full.length) break;
          re.lastIndex++;
          continue;
        }
        var hit = { start: m.index, end: m.index + m[0].length };
        lastOverall = hit;
        if (hit.end <= startOff) {
          lastBefore = hit;
        } else if (!wrap) {
          break;
        }
      }
      if (lastBefore) {
        return { start: posFromOffsetLocal(lastBefore.start), end: posFromOffsetLocal(lastBefore.end) };
      }
      if (!wrap) return null;
      var lastAfter = null;
      re.lastIndex = Math.max(0, Math.min(startOff, full.length));
      while ((m = re.exec(full)) !== null) {
        if (m[0].length === 0) {
          if (re.lastIndex >= full.length) break;
          re.lastIndex++;
          continue;
        }
        lastAfter = { start: m.index, end: m.index + m[0].length };
      }
      var chosen = lastAfter || lastOverall;
      if (!chosen) return null;
      return { start: posFromOffsetLocal(chosen.start), end: posFromOffsetLocal(chosen.end) };
    }

    function applySelOrAllLocal(fn) {
      if (selection) {
        var norm = normalizeRange(selection);
        var selTxt = getSelectedTextLocal('\\n');
        var tr = fn(selTxt);
        deleteSelectionLocal();
        insertTextLocal(tr);
        selection = { start: norm.start, end: { line: cursor.line, column: cursor.column }, isBoxSelect: false };
      } else {
        var full = lines.join('\\n');
        lines = fn(full).split(/\\r\\n|\\r|\\n/);
        if (lines.length === 0) lines = [''];
        resetLineEndingsLocal();
      }
    }

    function applyLinesLocal(fn) {
      if (selection) {
        var norm = normalizeRange(selection);
        var sL = Math.max(0, Math.min(lines.length - 1, norm.start.line));
        var eL = Math.max(sL, Math.min(lines.length - 1, norm.end.line));
        if (!selection.isBoxSelect && eL > sL && norm.end.column === 0) {
          eL = Math.max(sL, eL - 1);
        }
        var slice = lines.slice(sL, eL + 1);
        var tr = fn(slice);
        lines = lines.slice(0, sL).concat(tr, lines.slice(eL + 1));
        if (lines.length === 0) lines = [''];
        resetLineEndingsLocal();
        selection = null;
        cursor = { line: Math.min(sL, lines.length - 1), column: 0 };
      } else {
        lines = fn(lines.slice());
        if (lines.length === 0) lines = [''];
        resetLineEndingsLocal();
        cursor = { line: Math.min(cursor.line, lines.length - 1), column: 0 };
      }
    }

    function toHalfLocal(t) {
      return t
        .replace(/[！-～]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xfee0); })
        .replace(/　/g, ' ');
    }
    function toFullLocal(t) {
      return t
        .replace(/[!-~]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) + 0xfee0); })
        .replace(/ /g, '　');
    }
    function toKataLocal(t) {
      return t.replace(/[\\u3041-\\u3096]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) + 0x60); });
    }
    function toHiraLocal(t) {
      return t.replace(/[\\u30a1-\\u30f6]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0x60); });
    }
    function toHanKataLocal(t) {
      var m = { 'ア':'ｱ','イ':'ｲ','ウ':'ｳ','エ':'ｴ','オ':'ｵ','カ':'ｶ','キ':'ｷ','ク':'ｸ','ケ':'ｹ','コ':'ｺ','サ':'ｻ','シ':'ｼ','ス':'ｽ','セ':'ｾ','ソ':'ｿ','タ':'ﾀ','チ':'ﾁ','ツ':'ﾂ','テ':'ﾃ','ト':'ﾄ','ナ':'ﾅ','ニ':'ﾆ','ヌ':'ﾇ','ネ':'ﾈ','ノ':'ﾉ','ハ':'ﾊ','ヒ':'ﾋ','フ':'ﾌ','ヘ':'ﾍ','ホ':'ﾎ','マ':'ﾏ','ミ':'ﾐ','ム':'ﾑ','メ':'ﾒ','モ':'ﾓ','ヤ':'ﾔ','ユ':'ﾕ','ヨ':'ﾖ','ラ':'ﾗ','リ':'ﾘ','ル':'ﾙ','レ':'ﾚ','ロ':'ﾛ','ワ':'ﾜ','ヲ':'ｦ','ン':'ﾝ','ァ':'ｧ','ィ':'ｨ','ゥ':'ｩ','ェ':'ｪ','ォ':'ｫ','ッ':'ｯ','ャ':'ｬ','ュ':'ｭ','ョ':'ｮ','ガ':'ｶﾞ','ギ':'ｷﾞ','グ':'ｸﾞ','ゲ':'ｹﾞ','ゴ':'ｺﾞ','ザ':'ｻﾞ','ジ':'ｼﾞ','ズ':'ｽﾞ','ゼ':'ｾﾞ','ゾ':'ｿﾞ','ダ':'ﾀﾞ','ヂ':'ﾁﾞ','ヅ':'ﾂﾞ','デ':'ﾃﾞ','ド':'ﾄﾞ','バ':'ﾊﾞ','ビ':'ﾋﾞ','ブ':'ﾌﾞ','ベ':'ﾍﾞ','ボ':'ﾎﾞ','パ':'ﾊﾟ','ピ':'ﾋﾟ','プ':'ﾌﾟ','ペ':'ﾍﾟ','ポ':'ﾎﾟ','ヴ':'ｳﾞ','ー':'ｰ','・':'･','「':'｢','」':'｣' };
      return t.replace(/[\\u30a1-\\u30f6ー・「」]/g, function (c) { return m[c] || c; });
    }
    function findBracketLocal() {
      var pairs = { '(':')', ')':'(', '[':']', ']':'[', '{':'}', '}':'{', '「':'」', '」':'「', '『':'』', '』':'『', '【':'】', '】':'【', '<':'>', '>':'<', '（':'）', '）':'（' };
      var opens = { '(':1, '[':1, '{':1, '「':1, '『':1, '【':1, '<':1, '（':1 };
      var ch = (lines[cursor.line] || '')[cursor.column];
      if (!ch || !pairs[ch]) return null;
      var target = pairs[ch];
      var depth = 0;
      if (opens[ch]) {
        for (var l = cursor.line; l < lines.length; l++) {
          var s = lines[l] || '';
          for (var c = (l === cursor.line ? cursor.column : 0); c < s.length; c++) {
            if (s[c] === ch) depth++;
            else if (s[c] === target && --depth === 0) return { line: l, column: c };
          }
        }
      } else {
        for (var l2 = cursor.line; l2 >= 0; l2--) {
          var s2 = lines[l2] || '';
          for (var c2 = (l2 === cursor.line ? cursor.column : s2.length - 1); c2 >= 0; c2--) {
            if (s2[c2] === ch) depth++;
            else if (s2[c2] === target && --depth === 0) return { line: l2, column: c2 };
          }
        }
      }
      return null;
    }

    function isInsideSurrogatePairLocal(str, col) {
      if (col <= 0 || col >= str.length) return false;
      var hi = str.charCodeAt(col - 1);
      var lo = str.charCodeAt(col);
      return hi >= 0xd800 && hi <= 0xdbff && lo >= 0xdc00 && lo <= 0xdfff;
    }

    function clampColLocal(str, col) {
      var clamped = Math.max(0, Math.min(str.length, col));
      return isInsideSurrogatePairLocal(str, clamped) ? clamped - 1 : clamped;
    }

    function TextWidthLocal(str, startVCol) {
      var col = startVCol || 0;
      for (var i = 0; i < str.length; i++) {
        var code = str.charCodeAt(i);
        if (code === 9) {
          col += tabSize - (col % tabSize);
        } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
          var next = str.charCodeAt(i + 1);
          if (next >= 0xdc00 && next <= 0xdfff) {
            col += 2;
            i++;
          } else {
            col += 1;
          }
        } else if (
          (code >= 0x1100 && code <= 0x115f) ||
          (code >= 0x2e80 && code <= 0xa4cf) ||
          (code >= 0xac00 && code <= 0xd7a3) ||
          (code >= 0xf900 && code <= 0xfaff) ||
          (code >= 0xfe10 && code <= 0xfe6f) ||
          (code >= 0xff00 && code <= 0xff60) ||
          (code >= 0xffe0 && code <= 0xffe6)
        ) {
          col += 2;
        } else {
          col += 1;
        }
      }
      return col - (startVCol || 0);
    }

    function clampPosLocal(pos) {
      var line = Math.max(0, Math.min(lines.length - 1, pos.line));
      var column = clampColLocal(lines[line] || '', pos.column);
      return { line: line, column: column };
    }

    function deleteSelectionLocal() {
      if (!selection) return;
      var r = normalizeRange(selection);
      var sLine = Math.max(0, Math.min(lines.length - 1, r.start.line));
      var eLine = Math.max(0, Math.min(lines.length - 1, r.end.line));
      var sText = lines[sLine] || '';
      var eText = lines[eLine] || '';
      var sCol = Math.max(0, Math.min(sText.length, r.start.column));
      var eCol = Math.max(0, Math.min(eText.length, r.end.column));
      if (isInsideSurrogatePairLocal(sText, sCol)) sCol -= 1;
      if (isInsideSurrogatePairLocal(eText, eCol)) eCol += 1;
      var prefix = sText.slice(0, sCol);
      var suffix = eText.slice(eCol);
      lines.splice(sLine, eLine - sLine + 1, prefix + suffix);
      if (eLine > sLine) {
        lineEndings.splice(sLine, eLine - sLine);
      }
      cursor = { line: sLine, column: prefix.length };
      selection = null;
    }

    function insertTextLocal(text) {
      var str = String(text);
      var parts = str.split(/\\r\\n|\\r|\\n/);
      var curLine = lines[cursor.line] || '';
      var safeCol = clampColLocal(curLine, cursor.column);
      var before = curLine.slice(0, safeCol);
      var after = curLine.slice(safeCol);
      if (parts.length === 1) {
        lines[cursor.line] = before + parts[0] + after;
        cursor = { line: cursor.line, column: before.length + parts[0].length };
      } else {
        var newLines = [before + parts[0]];
        for (var i = 1; i < parts.length - 1; i++) {
          newLines.push(parts[i]);
        }
        var lastPart = parts[parts.length - 1];
        newLines.push(lastPart + after);
        lines.splice(cursor.line, 1, ...newLines);
        var addedEndings = [];
        for (var k = 0; k < parts.length - 1; k++) {
          addedEndings.push(lineEnding);
        }
        lineEndings.splice(cursor.line, 0, ...addedEndings);
        cursor = { line: cursor.line + parts.length - 1, column: lastPart.length };
      }
    }

    function moveLocal(newPos, extendSel) {
      var safePos = clampPosLocal(newPos);
      if (extendSel) {
        selection = {
          start: selection ? selection.start : clampPosLocal(cursor),
          end: safePos,
          isBoxSelect: false
        };
      } else {
        selection = null;
      }
      cursor = safePos;
    }

    function isWordCh(ch) {
      return /[a-zA-Z0-9_\\u3040-\\u309F\\u30A0-\\u30FF\\u4E00-\\u9FAF]/.test(ch);
    }

    function nextCharStepLocal(str, col) {
      if (col < 0 || col >= str.length) return 0;
      var hi = str.charCodeAt(col);
      if (hi >= 0xd800 && hi <= 0xdbff && col + 1 < str.length) {
        var lo = str.charCodeAt(col + 1);
        if (lo >= 0xdc00 && lo <= 0xdfff) return 2;
      }
      return 1;
    }

    function prevCharStepLocal(str, col) {
      if (col <= 0) return 0;
      var lo = str.charCodeAt(col - 1);
      if (lo >= 0xdc00 && lo <= 0xdfff && col - 2 >= 0) {
        var hi = str.charCodeAt(col - 2);
        if (hi >= 0xd800 && hi <= 0xdbff) return 2;
      }
      return 1;
    }

    function charVisualWidthLocal(ch, vCol, tSize) {
      if (ch === '\\t') return tSize - (vCol % tSize);
      var cp = ch.codePointAt(0);
      if (cp === undefined) return 1;
      if (cp > 0xffff) return 2;
      if (cp >= 0xff61 && cp <= 0xff9f) return 1;
      if (cp >= 0x20 && cp <= 0x7e) return 1;
      if (cp < 0x20) return 1;
      return 2;
    }

    function calcVisualColLocal(prefix) {
      var vc = 0;
      for (var i = 0; i < prefix.length; ) {
        var st = nextCharStepLocal(prefix, i) || 1;
        vc += charVisualWidthLocal(prefix.slice(i, i + st), vc, tabSize);
        i += st;
      }
      return vc;
    }

    function visualColsToCharRangeLocal(lineText, startVisualCol, endVisualCol, tSize) {
      var sCol = Math.max(0, Math.min(startVisualCol, endVisualCol));
      var eCol = Math.max(0, Math.max(startVisualCol, endVisualCol));
      var vCol = 0;
      var startIdx = -1;
      var endIdx = -1;
      var resolvedStartVCol = 0;
      var resolvedEndVCol = 0;
      for (var i = 0; i < lineText.length; ) {
        if (sCol < eCol && vCol >= eCol) break;
        var st = nextCharStepLocal(lineText, i) || 1;
        var ch = lineText.slice(i, i + st);
        var w = charVisualWidthLocal(ch, vCol, tSize);
        var nextVCol = vCol + w;
        if (sCol === eCol) {
          if (vCol >= sCol && startIdx === -1) {
            startIdx = i;
            endIdx = i;
            resolvedStartVCol = vCol;
            resolvedEndVCol = vCol;
            break;
          }
        } else if (nextVCol > sCol && vCol < eCol) {
          if (startIdx === -1) {
            startIdx = i;
            resolvedStartVCol = vCol;
          }
          endIdx = i + st;
          resolvedEndVCol = nextVCol;
        }
        vCol = nextVCol;
        i += st;
      }
      if (startIdx === -1) {
        startIdx = lineText.length;
        endIdx = lineText.length;
        resolvedStartVCol = vCol;
        resolvedEndVCol = vCol;
      }
      return { startIdx: startIdx, endIdx: endIdx, startVCol: resolvedStartVCol, endVCol: resolvedEndVCol };
    }

    function applyTabSpaceLocal(fn) {
      if (selection) {
        if (
          selection.isBoxSelect &&
          typeof selection.boxStartCol === 'number' &&
          typeof selection.boxEndCol === 'number'
        ) {
          var sLine = Math.max(0, Math.min(selection.start.line, selection.end.line));
          var eLine = Math.min(lines.length - 1, Math.max(selection.start.line, selection.end.line));
          var sCol = Math.min(selection.boxStartCol, selection.boxEndCol);
          var eCol = Math.max(selection.boxStartCol, selection.boxEndCol);
          for (var bl = sLine; bl <= eLine; bl++) {
            var bLineText = lines[bl] || '';
            var rng = visualColsToCharRangeLocal(bLineText, sCol, eCol, tabSize);
            if (rng.startIdx < rng.endIdx) {
              lines[bl] =
                bLineText.slice(0, rng.startIdx) +
                fn(bLineText.slice(rng.startIdx, rng.endIdx), rng.startVCol) +
                bLineText.slice(rng.endIdx);
            }
          }
          return;
        }

        var norm = normalizeRange(selection);
        var startLine = Math.max(0, Math.min(norm.start.line, lines.length - 1));
        var endLine = Math.max(startLine, Math.min(norm.end.line, lines.length - 1));
        var startLineText = lines[startLine] || '';
        var endLineText = lines[endLine] || '';
        var startCol = Math.max(0, Math.min(norm.start.column, startLineText.length));
        var endCol = Math.max(0, Math.min(norm.end.column, endLineText.length));
        if (isInsideSurrogatePairLocal(startLineText, startCol)) startCol -= 1;
        if (isInsideSurrogatePairLocal(endLineText, endCol)) endCol += 1;
        if (startLine === endLine && endCol < startCol) endCol = startCol;

        var lastEndCol = startCol;
        for (var l = startLine; l <= endLine; l++) {
          var lineText = lines[l] || '';
          var segStart = l === startLine ? startCol : 0;
          var segEnd = l === endLine ? endCol : lineText.length;
          var left = lineText.slice(0, segStart);
          var mid = lineText.slice(segStart, segEnd);
          var right = lineText.slice(segEnd);
          var lineStartVCol = l === startLine ? calcVisualColLocal(left) : 0;
          var transformed = segStart < segEnd ? fn(mid, lineStartVCol) : '';
          lines[l] = left + transformed + right;
          if (l === endLine) {
            lastEndCol = left.length + transformed.length;
          }
        }
        selection = {
          start: { line: startLine, column: startCol },
          end: { line: endLine, column: lastEndCol },
          isBoxSelect: false
        };
        cursor = { line: endLine, column: lastEndCol };
      } else {
        for (var ul = 0; ul < lines.length; ul++) {
          lines[ul] = fn(lines[ul] || '', 0);
        }
        cursor = clampPosLocal(cursor);
      }
    }

    function tabToSpacesLocal(text, tSize, startVCol) {
      var safeT = Math.max(1, Math.floor(tSize));
      var out = '';
      var vc = Math.max(0, startVCol || 0);
      for (var i = 0; i < text.length; ) {
        var c = text.charCodeAt(i);
        if (c === 13) {
          if (i + 1 < text.length && text.charCodeAt(i + 1) === 10) { out += '\\r\\n'; i += 2; }
          else { out += '\\r'; i += 1; }
          vc = 0; continue;
        }
        if (c === 10) { out += '\\n'; i += 1; vc = 0; continue; }
        if (c === 9) { var pad = safeT - (vc % safeT); out += ' '.repeat(pad); vc += pad; i += 1; continue; }
        var st = nextCharStepLocal(text, i) || 1;
        var ch = text.slice(i, i + st);
        out += ch; vc += charVisualWidthLocal(ch, vc, safeT); i += st;
      }
      return out;
    }

    function spacesToTabLocal(text, tSize, startVCol) {
      var safeT = Math.max(1, Math.floor(tSize));
      var out = '';
      var vc = Math.max(0, startVCol || 0);
      for (var i = 0; i < text.length; ) {
        var c = text.charCodeAt(i);
        if (c === 13) {
          if (i + 1 < text.length && text.charCodeAt(i + 1) === 10) { out += '\\r\\n'; i += 2; }
          else { out += '\\r'; i += 1; }
          vc = 0; continue;
        }
        if (c === 10) { out += '\\n'; i += 1; vc = 0; continue; }
        if (c === 9) { out += '\\t'; vc += safeT - (vc % safeT); i += 1; continue; }
        if (c === 32) {
          var runEnd = i + 1;
          while (runEnd < text.length && text.charCodeAt(runEnd) === 32) runEnd++;
          var runLen = runEnd - i;
          if (runLen === 1) { out += ' '; vc += 1; i = runEnd; continue; }
          var curV = vc, endV = vc + runLen;
          while (curV < endV) {
            var stepToStop = safeT - (curV % safeT);
            var nextStop = curV + stepToStop;
            if (nextStop <= endV) {
              out += (stepToStop >= 2 ? '\\t' : ' ');
              curV = nextStop;
            } else {
              out += ' '.repeat(endV - curV);
              curV = endV;
            }
          }
          vc = endV; i = runEnd; continue;
        }
        var st = nextCharStepLocal(text, i) || 1;
        var ch = text.slice(i, i + st);
        out += ch; vc += charVisualWidthLocal(ch, vc, safeT); i += st;
      }
      return out;
    }

    function checkInsertBudget(str) {
      if (str.length > maxTextPerOp) {
        throw new Error('InsText の1回あたり挿入文字数が上限（' + maxTextPerOp + '文字）を超えました。');
      }
      totalInsertedChars += str.length;
      if (totalInsertedChars > maxTotalInsertedChars) {
        throw new Error('マクロの総挿入文字数が上限（' + maxTotalInsertedChars + '文字）を超えました。');
      }
    }

    var Editor = Object.freeze({
      InsText: function (text) {
        var str = String(text === undefined || text === null ? '' : text);
        checkInsertBudget(str);
        if (selection) deleteSelectionLocal();
        insertTextLocal(str);
        pushOp({ type: 'InsText', text: str });
      },
      Char: function (code) {
        var c = Math.floor(Number(code));
        if (!Number.isFinite(c) || c < 0 || c > 0x10ffff) return;
        var str = (c === 13 || c === 10) ? '\\n' : (c === 9 ? '\\t' : (c >= 32 ? String.fromCodePoint(c) : ''));
        if (str) {
          checkInsertBudget(str);
          if (selection) deleteSelectionLocal();
          insertTextLocal(str);
        }
        pushOp({ type: 'Char', code: c });
      },
      CharIme: function (code) {
        Editor.Char(code);
      },
      Delete: function () {
        if (selection) {
          deleteSelectionLocal();
        } else {
          var cur = lines[cursor.line] || '';
          var startCol = clampColLocal(cur, cursor.column);
          if (startCol < cur.length) {
            var step = nextCharStepLocal(cur, startCol);
            lines[cursor.line] = cur.slice(0, startCol) + cur.slice(startCol + step);
            if (startCol !== cursor.column) {
              cursor = { line: cursor.line, column: startCol };
            }
          } else if (cursor.line < lines.length - 1) {
            lines.splice(cursor.line, 2, cur + (lines[cursor.line + 1] || ''));
            lineEndings.splice(cursor.line, 1);
            if (startCol !== cursor.column) {
              cursor = { line: cursor.line, column: startCol };
            }
          }
        }
        pushOp({ type: 'Delete' });
      },
      DeleteBack: function () {
        if (selection) {
          deleteSelectionLocal();
        } else {
          var cur = lines[cursor.line] || '';
          var curCol = Math.max(0, Math.min(cur.length, cursor.column));
          if (isInsideSurrogatePairLocal(cur, curCol)) {
            var pairStart = curCol - 1;
            lines[cursor.line] = cur.slice(0, pairStart) + cur.slice(curCol + 1);
            cursor = { line: cursor.line, column: pairStart };
          } else if (curCol > 0) {
            var step = prevCharStepLocal(cur, curCol);
            var nextCol = curCol - step;
            lines[cursor.line] = cur.slice(0, nextCol) + cur.slice(curCol);
            cursor = { line: cursor.line, column: nextCol };
          } else if (cursor.line > 0) {
            var prev = lines[cursor.line - 1] || '';
            lines.splice(cursor.line - 1, 2, prev + cur);
            lineEndings.splice(cursor.line - 1, 1);
            cursor = { line: cursor.line - 1, column: prev.length };
          }
        }
        pushOp({ type: 'DeleteBack' });
      },
      DeleteLine: function () {
        if (lines.length > 1) {
          lines.splice(cursor.line, 1);
          if (cursor.line < lineEndings.length) lineEndings.splice(cursor.line, 1);
          else if (lineEndings.length > 0) lineEndings.pop();
          cursor = { line: Math.min(cursor.line, lines.length - 1), column: 0 };
        } else {
          lines[0] = '';
          cursor = { line: 0, column: 0 };
        }
        selection = null;
        pushOp({ type: 'DeleteLine' });
      },
      CutLine: function () {
        clipboard = (lines[cursor.line] || '') + eol;
        if (lines.length > 1) {
          lines.splice(cursor.line, 1);
          if (cursor.line < lineEndings.length) lineEndings.splice(cursor.line, 1);
          else if (lineEndings.length > 0) lineEndings.pop();
          cursor = { line: Math.min(cursor.line, lines.length - 1), column: 0 };
        } else {
          lines[0] = '';
          cursor = { line: 0, column: 0 };
        }
        selection = null;
        pushOp({ type: 'CutLine' });
      },
      LineDeleteToStart: function () {
        var cur = lines[cursor.line] || '';
        var endCol = clampColLocal(cur, cursor.column);
        lines[cursor.line] = cur.slice(endCol);
        cursor = { line: cursor.line, column: 0 };
        selection = null;
        pushOp({ type: 'LineDeleteToStart' });
      },
      LineCutToStart: function () {
        var cur = lines[cursor.line] || '';
        var endCol = clampColLocal(cur, cursor.column);
        clipboard = cur.slice(0, endCol);
        lines[cursor.line] = cur.slice(endCol);
        cursor = { line: cursor.line, column: 0 };
        selection = null;
        pushOp({ type: 'LineCutToStart' });
      },
      LineDeleteToEnd: function () {
        var cur = lines[cursor.line] || '';
        var startCol = clampColLocal(cur, cursor.column);
        lines[cursor.line] = cur.slice(0, startCol);
        if (startCol !== cursor.column) {
          cursor = { line: cursor.line, column: startCol };
        }
        selection = null;
        pushOp({ type: 'LineDeleteToEnd' });
      },
      LineCutToEnd: function () {
        var cur = lines[cursor.line] || '';
        var startCol = clampColLocal(cur, cursor.column);
        clipboard = cur.slice(startCol);
        lines[cursor.line] = cur.slice(0, startCol);
        if (startCol !== cursor.column) {
          cursor = { line: cursor.line, column: startCol };
        }
        selection = null;
        pushOp({ type: 'LineCutToEnd' });
      },
      WordDelete: function () {
        var lt = lines[cursor.line] || '';
        var s = cursor.column, e = cursor.column;
        while (s > 0 && isWordCh(lt[s - 1])) s--;
        while (e < lt.length && isWordCh(lt[e])) e++;
        if (s < e) {
          lines[cursor.line] = lt.slice(0, s) + lt.slice(e);
          cursor = { line: cursor.line, column: s };
          selection = null;
        }
        pushOp({ type: 'WordDelete' });
      },
      WordCut: function () {
        var lt = lines[cursor.line] || '';
        var s = cursor.column, e = cursor.column;
        while (s > 0 && isWordCh(lt[s - 1])) s--;
        while (e < lt.length && isWordCh(lt[e])) e++;
        if (s < e) {
          clipboard = lt.slice(s, e);
          lines[cursor.line] = lt.slice(0, s) + lt.slice(e);
          cursor = { line: cursor.line, column: s };
          selection = null;
        }
        pushOp({ type: 'WordCut' });
      },
      WordDeleteToStart: function () {
        var lt = lines[cursor.line] || '';
        var s = cursor.column;
        if (s > 0) {
          s--;
          while (s > 0 && !isWordCh(lt[s])) s--;
          while (s > 0 && isWordCh(lt[s - 1])) s--;
          lines[cursor.line] = lt.slice(0, s) + lt.slice(cursor.column);
          cursor = { line: cursor.line, column: s };
          selection = null;
        }
        pushOp({ type: 'WordDeleteToStart' });
      },
      WordDeleteToEnd: function () {
        var lt = lines[cursor.line] || '';
        var e = cursor.column;
        if (e < lt.length) {
          e++;
          while (e < lt.length && isWordCh(lt[e])) e++;
          while (e < lt.length && !isWordCh(lt[e])) e++;
          lines[cursor.line] = lt.slice(0, cursor.column) + lt.slice(e);
          selection = null;
        }
        pushOp({ type: 'WordDeleteToEnd' });
      },
      DuplicateLine: function () {
        var cur = lines[cursor.line] || '';
        var dupEol =
          cursor.line < lines.length - 1
            ? lineEndingAtLocal(cursor.line)
            : cursor.line > 0
            ? lineEndingAtLocal(cursor.line - 1)
            : lineEnding;
        lines.splice(cursor.line + 1, 0, cur);
        lineEndings.splice(cursor.line, 0, dupEol);
        cursor = { line: cursor.line + 1, column: clampColLocal(cur, cursor.column) };
        pushOp({ type: 'DuplicateLine' });
      },
      IndentTab: function () {
        var sL = selection ? normalizeRange(selection).start.line : cursor.line;
        var eL = selection ? normalizeRange(selection).end.line : cursor.line;
        for (var i = sL; i <= eL; i++) lines[i] = '\\t' + (lines[i] || '');
        pushOp({ type: 'IndentTab' });
      },
      UnindentTab: function () {
        var sL = selection ? normalizeRange(selection).start.line : cursor.line;
        var eL = selection ? normalizeRange(selection).end.line : cursor.line;
        for (var i = sL; i <= eL; i++) {
          var l = lines[i] || '';
          if (l.startsWith('\\t')) lines[i] = l.slice(1);
          else {
            var m = l.match(/^ +/);
            if (m) lines[i] = l.slice(Math.min(tabSize, m[0].length));
          }
        }
        pushOp({ type: 'UnindentTab' });
      },
      IndentSpace: function () {
        var sL = selection ? normalizeRange(selection).start.line : cursor.line;
        var eL = selection ? normalizeRange(selection).end.line : cursor.line;
        var sp = ' '.repeat(tabSize);
        for (var i = sL; i <= eL; i++) lines[i] = sp + (lines[i] || '');
        pushOp({ type: 'IndentSpace' });
      },
      UnindentSpace: function () {
        var sL = selection ? normalizeRange(selection).start.line : cursor.line;
        var eL = selection ? normalizeRange(selection).end.line : cursor.line;
        for (var i = sL; i <= eL; i++) {
          var l = lines[i] || '';
          var m = l.match(/^ +/);
          if (m) lines[i] = l.slice(Math.min(tabSize, m[0].length));
        }
        pushOp({ type: 'UnindentSpace' });
      },
      Up2: function () {
        var tl = Math.max(0, cursor.line - 2);
        moveLocal({ line: tl, column: Math.min(cursor.column, (lines[tl] || '').length) }, false);
        pushOp({ type: 'Up2' });
      },
      Up2_Sel: function () {
        var tl = Math.max(0, cursor.line - 2);
        moveLocal({ line: tl, column: Math.min(cursor.column, (lines[tl] || '').length) }, true);
        pushOp({ type: 'Up2_Sel' });
      },
      Down2: function () {
        var tl = Math.min(lines.length - 1, cursor.line + 2);
        moveLocal({ line: tl, column: Math.min(cursor.column, (lines[tl] || '').length) }, false);
        pushOp({ type: 'Down2' });
      },
      Down2_Sel: function () {
        var tl = Math.min(lines.length - 1, cursor.line + 2);
        moveLocal({ line: tl, column: Math.min(cursor.column, (lines[tl] || '').length) }, true);
        pushOp({ type: 'Down2_Sel' });
      },
      GoNextParagraph: function () {
        var maxL = lines.length - 1, l = cursor.line;
        while (l < maxL && (lines[l] || '').trim() !== '') l++;
        while (l < maxL && (lines[l] || '').trim() === '') l++;
        moveLocal({ line: l, column: 0 }, false);
        pushOp({ type: 'GoNextParagraph' });
      },
      GoNextParagraph_Sel: function () {
        var maxL = lines.length - 1, l = cursor.line;
        while (l < maxL && (lines[l] || '').trim() !== '') l++;
        while (l < maxL && (lines[l] || '').trim() === '') l++;
        moveLocal({ line: l, column: 0 }, true);
        pushOp({ type: 'GoNextParagraph_Sel' });
      },
      GoPrevParagraph: function () {
        var l = cursor.line;
        while (l > 0 && (lines[l] || '').trim() !== '') l--;
        while (l > 0 && (lines[l] || '').trim() === '') l--;
        while (l > 0 && (lines[l - 1] || '').trim() !== '') l--;
        moveLocal({ line: l, column: 0 }, false);
        pushOp({ type: 'GoPrevParagraph' });
      },
      GoPrevParagraph_Sel: function () {
        var l = cursor.line;
        while (l > 0 && (lines[l] || '').trim() !== '') l--;
        while (l > 0 && (lines[l] || '').trim() === '') l--;
        while (l > 0 && (lines[l - 1] || '').trim() !== '') l--;
        moveLocal({ line: l, column: 0 }, true);
        pushOp({ type: 'GoPrevParagraph_Sel' });
      },
      PageUp: function () {
        var tl = Math.max(0, cursor.line - 25);
        moveLocal({ line: tl, column: Math.min(cursor.column, (lines[tl] || '').length) }, false);
        pushOp({ type: 'PageUp' });
      },
      PageUp_Sel: function () {
        var tl = Math.max(0, cursor.line - 25);
        moveLocal({ line: tl, column: Math.min(cursor.column, (lines[tl] || '').length) }, true);
        pushOp({ type: 'PageUp_Sel' });
      },
      PageDown: function () {
        var tl = Math.min(lines.length - 1, cursor.line + 25);
        moveLocal({ line: tl, column: Math.min(cursor.column, (lines[tl] || '').length) }, false);
        pushOp({ type: 'PageDown' });
      },
      PageDown_Sel: function () {
        var tl = Math.min(lines.length - 1, cursor.line + 25);
        moveLocal({ line: tl, column: Math.min(cursor.column, (lines[tl] || '').length) }, true);
        pushOp({ type: 'PageDown_Sel' });
      },
      HalfPageUp: function () {
        var tl = Math.max(0, cursor.line - 12);
        moveLocal({ line: tl, column: Math.min(cursor.column, (lines[tl] || '').length) }, false);
        pushOp({ type: 'HalfPageUp' });
      },
      HalfPageUp_Sel: function () {
        var tl = Math.max(0, cursor.line - 12);
        moveLocal({ line: tl, column: Math.min(cursor.column, (lines[tl] || '').length) }, true);
        pushOp({ type: 'HalfPageUp_Sel' });
      },
      HalfPageDown: function () {
        var tl = Math.min(lines.length - 1, cursor.line + 12);
        moveLocal({ line: tl, column: Math.min(cursor.column, (lines[tl] || '').length) }, false);
        pushOp({ type: 'HalfPageDown' });
      },
      HalfPageDown_Sel: function () {
        var tl = Math.min(lines.length - 1, cursor.line + 12);
        moveLocal({ line: tl, column: Math.min(cursor.column, (lines[tl] || '').length) }, true);
        pushOp({ type: 'HalfPageDown_Sel' });
      },
      BracketPair: function () {
        var bm = findBracketLocal();
        if (bm) moveLocal(bm, false);
        pushOp({ type: 'BracketPair' });
      },
      Down: function () {
        var nl = Math.min(lines.length - 1, cursor.line + 1);
        moveLocal({ line: nl, column: Math.min(cursor.column, (lines[nl] || '').length) }, false);
        pushOp({ type: 'Down' });
      },
      Down_Sel: function () {
        var nl = Math.min(lines.length - 1, cursor.line + 1);
        moveLocal({ line: nl, column: Math.min(cursor.column, (lines[nl] || '').length) }, true);
        pushOp({ type: 'Down_Sel' });
      },
      Up: function () {
        var pl = Math.max(0, cursor.line - 1);
        moveLocal({ line: pl, column: Math.min(cursor.column, (lines[pl] || '').length) }, false);
        pushOp({ type: 'Up' });
      },
      Up_Sel: function () {
        var pl = Math.max(0, cursor.line - 1);
        moveLocal({ line: pl, column: Math.min(cursor.column, (lines[pl] || '').length) }, true);
        pushOp({ type: 'Up_Sel' });
      },
      Left: function () {
        var cur = lines[cursor.line] || '';
        var np = cursor.column > 0
          ? { line: cursor.line, column: cursor.column - prevCharStepLocal(cur, cursor.column) }
          : (cursor.line > 0 ? { line: cursor.line - 1, column: (lines[cursor.line - 1] || '').length } : { line: cursor.line, column: cursor.column });
        moveLocal(np, false);
        pushOp({ type: 'Left' });
      },
      Left_Sel: function () {
        var cur = lines[cursor.line] || '';
        var np = cursor.column > 0
          ? { line: cursor.line, column: cursor.column - prevCharStepLocal(cur, cursor.column) }
          : (cursor.line > 0 ? { line: cursor.line - 1, column: (lines[cursor.line - 1] || '').length } : { line: cursor.line, column: cursor.column });
        moveLocal(np, true);
        pushOp({ type: 'Left_Sel' });
      },
      Right: function () {
        var cur = lines[cursor.line] || '';
        var len = cur.length;
        var np = cursor.column < len
          ? { line: cursor.line, column: cursor.column + nextCharStepLocal(cur, cursor.column) }
          : (cursor.line < lines.length - 1 ? { line: cursor.line + 1, column: 0 } : { line: cursor.line, column: cursor.column });
        moveLocal(np, false);
        pushOp({ type: 'Right' });
      },
      Right_Sel: function () {
        var cur = lines[cursor.line] || '';
        var len = cur.length;
        var np = cursor.column < len
          ? { line: cursor.line, column: cursor.column + nextCharStepLocal(cur, cursor.column) }
          : (cursor.line < lines.length - 1 ? { line: cursor.line + 1, column: 0 } : { line: cursor.line, column: cursor.column });
        moveLocal(np, true);
        pushOp({ type: 'Right_Sel' });
      },
      WordLeft: function () {
        var lt = lines[cursor.line] || '';
        var col = cursor.column;
        if (col > 0) { col--; while (col > 0 && !isWordCh(lt[col])) col--; while (col > 0 && isWordCh(lt[col - 1])) col--; }
        moveLocal({ line: cursor.line, column: col }, false);
        pushOp({ type: 'WordLeft' });
      },
      WordLeft_Sel: function () {
        var lt = lines[cursor.line] || '';
        var col = cursor.column;
        if (col > 0) { col--; while (col > 0 && !isWordCh(lt[col])) col--; while (col > 0 && isWordCh(lt[col - 1])) col--; }
        moveLocal({ line: cursor.line, column: col }, true);
        pushOp({ type: 'WordLeft_Sel' });
      },
      WordRight: function () {
        var lt = lines[cursor.line] || '';
        var col = cursor.column;
        if (col < lt.length) { col++; while (col < lt.length && isWordCh(lt[col])) col++; while (col < lt.length && !isWordCh(lt[col])) col++; }
        moveLocal({ line: cursor.line, column: col }, false);
        pushOp({ type: 'WordRight' });
      },
      WordRight_Sel: function () {
        var lt = lines[cursor.line] || '';
        var col = cursor.column;
        if (col < lt.length) { col++; while (col < lt.length && isWordCh(lt[col])) col++; while (col < lt.length && !isWordCh(lt[col])) col++; }
        moveLocal({ line: cursor.line, column: col }, true);
        pushOp({ type: 'WordRight_Sel' });
      },
      GoLineTop: function (opt) {
        var o = typeof opt === 'number' && Number.isFinite(opt) ? Math.floor(opt) : undefined;
        var col = 0;
        if (o !== undefined && (o & 1) !== 0) {
          var lt = lines[cursor.line] || '';
          var fnw = lt.search(/\\S/);
          col = cursor.column === fnw ? 0 : (fnw !== -1 ? fnw : 0);
        }
        moveLocal({ line: cursor.line, column: col }, false);
        pushOp({ type: 'GoLineTop', opt: o });
      },
      GoLineTop_Sel: function (opt) {
        var o = typeof opt === 'number' && Number.isFinite(opt) ? Math.floor(opt) : undefined;
        var col = 0;
        if (o !== undefined && (o & 1) !== 0) {
          var lt = lines[cursor.line] || '';
          var fnw = lt.search(/\\S/);
          col = cursor.column === fnw ? 0 : (fnw !== -1 ? fnw : 0);
        }
        moveLocal({ line: cursor.line, column: col }, true);
        pushOp({ type: 'GoLineTop_Sel', opt: o });
      },
      GoLineEnd: function () {
        moveLocal({ line: cursor.line, column: (lines[cursor.line] || '').length }, false);
        pushOp({ type: 'GoLineEnd' });
      },
      GoLineEnd_Sel: function () {
        moveLocal({ line: cursor.line, column: (lines[cursor.line] || '').length }, true);
        pushOp({ type: 'GoLineEnd_Sel' });
      },
      GoFileTop: function () {
        moveLocal({ line: 0, column: 0 }, false);
        pushOp({ type: 'GoFileTop' });
      },
      GoFileTop_Sel: function () {
        moveLocal({ line: 0, column: 0 }, true);
        pushOp({ type: 'GoFileTop_Sel' });
      },
      GoFileEnd: function () {
        var lastIdx = lines.length - 1;
        moveLocal({ line: lastIdx, column: (lines[lastIdx] || '').length }, false);
        pushOp({ type: 'GoFileEnd' });
      },
      GoFileEnd_Sel: function () {
        var lastIdx = lines.length - 1;
        moveLocal({ line: lastIdx, column: (lines[lastIdx] || '').length }, true);
        pushOp({ type: 'GoFileEnd_Sel' });
      },
      BookmarkSet: function () {
        if (bookmarks.has(cursor.line)) bookmarks.delete(cursor.line);
        else bookmarks.add(cursor.line);
        pushOp({ type: 'BookmarkSet' });
      },
      BookmarkNext: function () {
        var sorted = Array.from(bookmarks).sort(function (a, b) { return a - b; });
        var next = sorted.find(function (l) { return l > cursor.line; });
        if (next === undefined && sorted.length > 0) next = sorted[0];
        if (next !== undefined) cursor = { line: next, column: 0 };
        pushOp({ type: 'BookmarkNext' });
      },
      BookmarkPrev: function () {
        var sorted = Array.from(bookmarks).sort(function (a, b) { return b - a; });
        var prev = sorted.find(function (l) { return l < cursor.line; });
        if (prev === undefined && sorted.length > 0) prev = sorted[0];
        if (prev !== undefined) cursor = { line: prev, column: 0 };
        pushOp({ type: 'BookmarkPrev' });
      },
      BookmarkReset: function () {
        bookmarks.clear();
        pushOp({ type: 'BookmarkReset' });
      },
      SelectAll: function () {
        var lastIdx = lines.length - 1;
        selection = {
          start: { line: 0, column: 0 },
          end: { line: lastIdx, column: (lines[lastIdx] || '').length },
          isBoxSelect: false
        };
        cursor = { line: lastIdx, column: (lines[lastIdx] || '').length };
        pushOp({ type: 'SelectAll' });
      },
      SelectLine: function () {
        var l = cursor.line;
        var nl = l < lines.length - 1 ? l + 1 : l;
        var ec = l < lines.length - 1 ? 0 : (lines[l] || '').length;
        selection = { start: { line: l, column: 0 }, end: { line: nl, column: ec }, isBoxSelect: false };
        cursor = { line: nl, column: ec };
        pushOp({ type: 'SelectLine' });
      },
      SelectWord: function () {
        var lt = lines[cursor.line] || '';
        var s = cursor.column, e = cursor.column;
        while (s > 0 && isWordCh(lt[s - 1])) s--;
        while (e < lt.length && isWordCh(lt[e])) e++;
        if (s < e) {
          selection = { start: { line: cursor.line, column: s }, end: { line: cursor.line, column: e }, isBoxSelect: false };
          cursor = { line: cursor.line, column: e };
        }
        pushOp({ type: 'SelectWord' });
      },
      BeginSelect: function () {
        selection = { start: { line: cursor.line, column: cursor.column }, end: { line: cursor.line, column: cursor.column }, isBoxSelect: false };
        pushOp({ type: 'BeginSelect' });
      },
      BeginBoxSelect: function () {
        var lineText = lines[cursor.line] || '';
        var boxCol = TextWidthLocal(lineText.slice(0, cursor.column), 0);
        selection = {
          start: { line: cursor.line, column: cursor.column },
          end: { line: cursor.line, column: cursor.column },
          isBoxSelect: true,
          boxStartCol: boxCol,
          boxEndCol: boxCol
        };
        pushOp({ type: 'BeginBoxSelect' });
      },
      ChangeTabWidth: function (w) {
        var prev = tabSize;
        var next = Math.floor(Number(w));
        if (Number.isFinite(next) && next >= 1 && next <= 64) {
          tabSize = next;
          pushOp({ type: 'ChangeTabWidth', width: next });
        }
        return prev;
      },
      GetStrWidth: function (str, startCol) {
        return TextWidthLocal(String(str === undefined ? '' : str), Math.max(0, Math.floor(Number(startCol) || 0)));
      },
      CompareVersion: function (a, b) {
        var pa = String(a === undefined ? '' : a).split('.').map(function (x) { return parseInt(x, 10) || 0; });
        var pb = String(b === undefined ? '' : b).split('.').map(function (x) { return parseInt(x, 10) || 0; });
        var n = Math.max(pa.length, pb.length);
        for (var i = 0; i < n; i++) {
          var va = pa[i] || 0, vb = pb[i] || 0;
          if (va !== vb) return va > vb ? 1 : -1;
        }
        return 0;
      },
      GetDefaultCharLength: function () {
        return 1;
      },
      IsCurTypeExt: function (ext) {
        var norm = String(ext === undefined ? '' : ext).trim().replace(/^\\./, '').toLowerCase();
        if (!norm) return 0;
        var list = typeExtensions
          ? typeExtensions.split(/[,;\\s]+/).map(function (x) { return x.trim().replace(/^\\./, '').toLowerCase(); }).filter(Boolean)
          : [];
        if (list.length > 0) return list.indexOf(norm) >= 0 ? 1 : 0;
        var dotIdx = fileName.lastIndexOf('.');
        var curExt = dotIdx >= 0 ? fileName.slice(dotIdx + 1).toLowerCase() : '';
        return curExt === norm ? 1 : 0;
      },
      IsSameTypeExt: function (ext1, ext2) {
        var n1 = String(ext1 === undefined ? '' : ext1).trim().replace(/^\\./, '').toLowerCase();
        var n2 = String(ext2 === undefined ? '' : ext2).trim().replace(/^\\./, '').toLowerCase();
        if (!n1 || !n2) return 0;
        if (n1 === n2) return 1;
        var list = typeExtensions
          ? typeExtensions.split(/[,;\\s]+/).map(function (x) { return x.trim().replace(/^\\./, '').toLowerCase(); }).filter(Boolean)
          : [];
        return list.length > 0 && list.indexOf(n1) >= 0 && list.indexOf(n2) >= 0 ? 1 : 0;
      },
      Up_BoxSel: function () { pushOp({ type: 'Up_BoxSel' }); },
      Down_BoxSel: function () { pushOp({ type: 'Down_BoxSel' }); },
      Left_BoxSel: function () { pushOp({ type: 'Left_BoxSel' }); },
      Right_BoxSel: function () { pushOp({ type: 'Right_BoxSel' }); },
      Up2_BoxSel: function () { pushOp({ type: 'Up2_BoxSel' }); },
      Down2_BoxSel: function () { pushOp({ type: 'Down2_BoxSel' }); },
      WordLeft_BoxSel: function () { pushOp({ type: 'WordLeft_BoxSel' }); },
      WordRight_BoxSel: function () { pushOp({ type: 'WordRight_BoxSel' }); },
      GoLineTop_BoxSel: function () { pushOp({ type: 'GoLineTop_BoxSel' }); },
      GoLineEnd_BoxSel: function () { pushOp({ type: 'GoLineEnd_BoxSel' }); },
      GoFileTop_BoxSel: function () { pushOp({ type: 'GoFileTop_BoxSel' }); },
      GoFileEnd_BoxSel: function () { pushOp({ type: 'GoFileEnd_BoxSel' }); },
      PageUp_BoxSel: function () { pushOp({ type: 'PageUp_BoxSel' }); },
      PageDown_BoxSel: function () { pushOp({ type: 'PageDown_BoxSel' }); },
      HalfPageUp_BoxSel: function () { pushOp({ type: 'HalfPageUp_BoxSel' }); },
      HalfPageDown_BoxSel: function () { pushOp({ type: 'HalfPageDown_BoxSel' }); },
      GetStrLayoutLength: function (str, startCol) {
        return TextWidthLocal(String(str === undefined ? '' : str), Math.max(0, Math.floor(Number(startCol) || 0)));
      },
      LineColumnToIndex: function (lineNum, colNum) {
        var idx = Math.floor(Number(lineNum)) - 1;
        var targetCol = Math.max(0, Math.floor(Number(colNum)) - 1);
        if (idx < 0 || idx >= lines.length) return 1;
        var s = lines[idx] || '';
        var vCol = 0;
        for (var i = 0; i < s.length; i++) {
          if (vCol >= targetCol) return i + 1;
          vCol += TextWidthLocal(s[i], vCol);
        }
        return s.length + 1;
      },
      LineIndexToColumn: function (lineNum, charIdx) {
        var idx = Math.floor(Number(lineNum)) - 1;
        var targetIdx = Math.max(0, Math.floor(Number(charIdx)) - 1);
        if (idx < 0 || idx >= lines.length) return 1;
        var s = lines[idx] || '';
        var clamped = Math.min(s.length, targetIdx);
        return TextWidthLocal(s.slice(0, clamped), 0) + 1;
      },
      GetViewLines: function () {
        return viewLines;
      },
      GetViewColumns: function () {
        return viewColumns;
      },
      GetViewTop: function () {
        return viewTop;
      },
      CurLineTop: function () {
        pushOp({ type: 'CurLineTop' });
      },
      CurLineCenter: function () {
        pushOp({ type: 'CurLineCenter' });
      },
      CurLineBottom: function () {
        pushOp({ type: 'CurLineBottom' });
      },
      FileNew: function () {
        pushOp({ type: 'FileNew' });
      },
      FileClose: function () {
        pushOp({ type: 'FileClose' });
      },
      WinClose: function () {
        pushOp({ type: 'WinClose' });
      },
      WinCloseAll: function () {
        pushOp({ type: 'WinCloseAll' });
      },
      GroupClose: function () {
        pushOp({ type: 'GroupClose' });
      },
      TabMoveRight: function () {
        pushOp({ type: 'TabMoveRight' });
      },
      TabMoveLeft: function () {
        pushOp({ type: 'TabMoveLeft' });
      },
      TabCloseOther: function () {
        pushOp({ type: 'TabCloseOther' });
      },
      TabCloseLeft: function () {
        pushOp({ type: 'TabCloseLeft' });
      },
      TabCloseRight: function () {
        pushOp({ type: 'TabCloseRight' });
      },
      NextWindow: function () {
        pushOp({ type: 'NextWindow' });
      },
      PrevWindow: function () {
        pushOp({ type: 'PrevWindow' });
      },
      SplitWinV: function () {
        pushOp({ type: 'SplitWinV' });
      },
      SplitWinH: function () {
        pushOp({ type: 'SplitWinH' });
      },
      SplitWinVH: function () {
        pushOp({ type: 'SplitWinVH' });
      },
      ShowToolbar: function () {
        pushOp({ type: 'ShowToolbar' });
      },
      ShowFunckey: function () {
        pushOp({ type: 'ShowFunckey' });
      },
      ShowTab: function () {
        pushOp({ type: 'ShowTab' });
      },
      ShowStatusbar: function () {
        pushOp({ type: 'ShowStatusbar' });
      },
      ShowMiniMap: function () {
        pushOp({ type: 'ShowMiniMap' });
      },
      FileSave: function () {
        pushOp({ type: 'FileSave' });
      },
      FileSaveAll: function () {
        pushOp({ type: 'FileSaveAll' });
      },
      FileSaveAsDialog: function () {
        pushOp({ type: 'FileSaveAsDialog' });
      },
      FileOpen: function (path, charCode, viewMode) {
        pushOp({
          type: 'FileOpen',
          pathHint: path !== undefined && path !== null ? String(path) : undefined,
          charCode: charCode !== undefined && charCode !== null ? Math.floor(Number(charCode)) : undefined,
          viewMode: viewMode !== undefined && viewMode !== null ? Math.floor(Number(viewMode)) : undefined,
        });
      },
      FileSaveAs: function (path, charCode, eol) {
        pushOp({
          type: 'FileSaveAs',
          pathHint: path !== undefined && path !== null ? String(path) : undefined,
          charCode: charCode !== undefined && charCode !== null ? Math.floor(Number(charCode)) : undefined,
          eol: eol !== undefined && eol !== null ? Math.floor(Number(eol)) : undefined,
        });
      },
      OpenHfromtoC: function () {
        pushOp({ type: 'OpenHfromtoC' });
      },
      PutFile: function (path, charCode, option) {
        pushOp({
          type: 'PutFile',
          pathHint: path !== undefined && path !== null ? String(path) : undefined,
          charCode: charCode !== undefined && charCode !== null ? Math.floor(Number(charCode)) : undefined,
          option: option !== undefined && option !== null ? Math.floor(Number(option)) : undefined,
        });
      },
      InsFile: function (path, charCode, reserved) {
        pushOp({
          type: 'InsFile',
          pathHint: path !== undefined && path !== null ? String(path) : undefined,
          charCode: charCode !== undefined && charCode !== null ? Math.floor(Number(charCode)) : undefined,
          reserved: reserved !== undefined && reserved !== null ? Math.floor(Number(reserved)) : undefined,
        });
      },
      FileCloseOpen: function () {
        pushOp({ type: 'FileCloseOpen' });
      },
      FileReopen: function () {
        pushOp({ type: 'FileReopen' });
      },
      FileReopenSJIS: function () {
        pushOp({ type: 'FileReopenSJIS' });
      },
      FileReopenJIS: function () {
        pushOp({ type: 'FileReopenJIS' });
      },
      FileReopenEUC: function () {
        pushOp({ type: 'FileReopenEUC' });
      },
      FileReopenLatin1: function () {
        pushOp({ type: 'FileReopenLatin1' });
      },
      FileReopenUNICODE: function () {
        pushOp({ type: 'FileReopenUNICODE' });
      },
      FileReopenUNICODEBE: function () {
        pushOp({ type: 'FileReopenUNICODEBE' });
      },
      FileReopenUTF8: function () {
        pushOp({ type: 'FileReopenUTF8' });
      },
      FileReopenUTF7: function () {
        pushOp({ type: 'FileReopenUTF7' });
      },
      FileReopenCESU8: function () {
        pushOp({ type: 'FileReopenCESU8' });
      },
      Print: function () {
        pushOp({ type: 'Print' });
      },
      PrintDialog: function () {
        pushOp({ type: 'PrintDialog' });
      },
      PrintPreview: function () {
        pushOp({ type: 'PrintPreview' });
      },
      PrintPageSetup: function () {
        pushOp({ type: 'PrintPageSetup' });
      },
      Browse: function () {
        pushOp({ type: 'Browse' });
      },
      ViewMode: function () {
        pushOp({ type: 'ViewMode' });
      },
      ReadOnly: function () {
        pushOp({ type: 'ReadOnly' });
      },
      SearchDialog: function () {
        pushOp({ type: 'SearchDialog' });
      },
      ReplaceDialog: function () {
        pushOp({ type: 'ReplaceDialog' });
      },
      SearchStartPos: function () {
        pushOp({ type: 'SearchStartPos' });
      },
      Grep: function (pattern, file, folder, option) {
        pushOp({
          type: 'Grep',
          pattern: pattern === undefined ? undefined : String(pattern),
          file: file === undefined ? undefined : String(file),
          folder: folder === undefined ? undefined : String(folder),
          option: typeof option === 'number' && Number.isFinite(option) ? Math.floor(option) : undefined
        });
      },
      GrepReplace: function (pattern, replace, file, folder) {
        pushOp({
          type: 'GrepReplace',
          pattern: pattern === undefined ? undefined : String(pattern),
          replace: replace === undefined ? undefined : String(replace),
          file: file === undefined ? undefined : String(file),
          folder: folder === undefined ? undefined : String(folder)
        });
      },
      Outline: function (mode) {
        pushOp({
          type: 'Outline',
          mode: typeof mode === 'number' && Number.isFinite(mode) ? Math.floor(mode) : undefined
        });
      },
      TagJump: function () {
        pushOp({ type: 'TagJump' });
      },
      TagJumpBack: function () {
        pushOp({ type: 'TagJumpBack' });
      },
      DirectTagJump: function () {
        pushOp({ type: 'DirectTagJump' });
      },
      KeywordTagJump: function (keyword) {
        pushOp({
          type: 'KeywordTagJump',
          keyword: keyword === undefined ? undefined : String(keyword)
        });
      },
      Compare: function () {
        pushOp({ type: 'Compare' });
      },
      DiffDialog: function () {
        pushOp({ type: 'DiffDialog' });
      },
      Diff: function (path, option) {
        pushOp({
          type: 'Diff',
          path: path === undefined ? undefined : String(path),
          option: typeof option === 'number' && Number.isFinite(option) ? Math.floor(option) : undefined
        });
      },
      DiffNext: function () {
        pushOp({ type: 'DiffNext' });
      },
      DiffPrev: function () {
        pushOp({ type: 'DiffPrev' });
      },
      DiffReset: function () {
        pushOp({ type: 'DiffReset' });
      },
      BookmarkView: function () {
        pushOp({ type: 'BookmarkView' });
      },
      BookmarkPattern: function (pattern, option) {
        pushOp({
          type: 'BookmarkPattern',
          pattern: pattern === undefined ? undefined : String(pattern),
          option: typeof option === 'number' && Number.isFinite(option) ? Math.floor(option) : undefined
        });
      },
      FuncListNext: function () {
        pushOp({ type: 'FuncListNext' });
      },
      FuncListPrev: function () {
        pushOp({ type: 'FuncListPrev' });
      },
      GetCookie: function (scope, key) {
        var sc = String(scope === undefined ? '' : scope);
        var k = String(key === undefined ? '' : key);
        if (!isValidCookieScopeLocal(sc) || !isValidCookieKeyLocal(k)) return '';
        return Object.prototype.hasOwnProperty.call(cookies[sc], k) ? cookies[sc][k] : '';
      },
      GetCookieDefault: function (scope, key, defaultVal) {
        var sc = String(scope === undefined ? '' : scope);
        var k = String(key === undefined ? '' : key);
        var def = defaultVal === undefined ? '' : String(defaultVal);
        if (!isValidCookieScopeLocal(sc) || !isValidCookieKeyLocal(k)) return def;
        return Object.prototype.hasOwnProperty.call(cookies[sc], k) ? cookies[sc][k] : def;
      },
      SetCookie: function (scope, key, value) {
        var sc = String(scope === undefined ? '' : scope);
        var k = String(key === undefined ? '' : key);
        var v = String(value === undefined ? '' : value);
        if (!isValidCookieScopeLocal(sc) || !isValidCookieKeyLocal(k)) return 0;
        if (v.length > ${MAX_MACRO_COOKIE_VALUE_LENGTH}) return 0;
        var bucket = cookies[sc];
        var exists = Object.prototype.hasOwnProperty.call(bucket, k);
        if (!exists && Object.keys(bucket).length >= ${MAX_MACRO_COOKIES_PER_SCOPE}) return 0;
        var oldLen = exists ? (k.length + bucket[k].length) : 0;
        if (totalCookieLenLocal() - oldLen + k.length + v.length > ${MAX_MACRO_COOKIE_TOTAL_LENGTH}) return 0;
        bucket[k] = v;
        pushOp({ type: 'SetCookie', scope: sc, key: k, value: v });
        return 1;
      },
      DeleteCookie: function (scope, key) {
        var sc = String(scope === undefined ? '' : scope);
        var k = String(key === undefined ? '' : key);
        if (!isValidCookieScopeLocal(sc) || !isValidCookieKeyLocal(k)) return 0;
        var bucket = cookies[sc];
        if (!Object.prototype.hasOwnProperty.call(bucket, k)) return 0;
        delete bucket[k];
        pushOp({ type: 'DeleteCookie', scope: sc, key: k });
        return 1;
      },
      GetCookieNames: function (scope) {
        var sc = String(scope === undefined ? '' : scope);
        if (!isValidCookieScopeLocal(sc)) return '';
        return Object.keys(cookies[sc]).join(',');
      },
      LayoutToLogicLineNum: function (layoutLine) {
        var target = Math.floor(Number(layoutLine));
        if (!Number.isFinite(target) || target < 1) return 0;
        var acc = 0;
        for (var i = 0; i < lines.length; i++) {
          var r = wrappedRowCountLocal(lines[i]);
          if (target <= acc + r) return i + 1;
          acc += r;
        }
        return 0;
      },
      LogicToLayoutLineNum: function (logicLine, logicCol) {
        var line1 = Math.floor(Number(logicLine));
        if (!Number.isFinite(line1) || line1 < 1 || line1 > lines.length) return 0;
        var acc = 1;
        for (var i = 0; i < line1 - 1; i++) {
          acc += wrappedRowCountLocal(lines[i]);
        }
        var col1 = logicCol === undefined ? 1 : Math.floor(Number(logicCol));
        if (Number.isFinite(col1) && col1 > 1) {
          acc += layoutRowOffsetForColLocal(lines[line1 - 1], col1 - 1);
        }
        return acc;
      },
      GetLineAttribute: function (lineNum, attrType) {
        var rawLine = Math.floor(Number(lineNum));
        var idx = !Number.isFinite(rawLine) || rawLine === 0 ? cursor.line : rawLine - 1;
        if (idx < 0 || idx >= lines.length) return 0;
        var attr = attrType === undefined ? 0 : Math.floor(Number(attrType));
        if (attr === 0 || attr === 1) return modifiedLines.has(idx) ? 1 : 0;
        if (attr === 2) return bookmarks.has(idx) ? 1 : 0;
        return 0;
      },
      IsShownStatus: function () {
        return isShownStatus ? 1 : 0;
      },
      SetDrawSwitch: function (flag) {
        var prev = drawSwitch;
        drawSwitch = flag ? 1 : 0;
        pushOp({ type: 'SetDrawSwitch', flag: drawSwitch });
        return prev;
      },
      GetDrawSwitch: function () {
        return drawSwitch;
      },
      ChangeInsertSpace: function (mode) {
        var prev = insertSpacesForTab ? 1 : 0;
        var m = Math.floor(Number(mode));
        if (m === 0 || m === 1) {
          insertSpacesForTab = m === 1;
          pushOp({ type: 'ChangeInsertSpace', mode: m });
        }
        return prev;
      },
      ChgmodINS: function () {
        pushOp({ type: 'ChgmodINS' });
      },
      ChgCharSet: function (code, bom) {
        pushOp({
          type: 'ChgCharSet',
          code: Math.floor(Number(code)),
          bom: bom === undefined ? undefined : Math.floor(Number(bom))
        });
      },
      ChgmodEOL: function (eol) {
        pushOp({ type: 'ChgmodEOL', eol: Math.floor(Number(eol)) });
      },
      TypeList: function () {
        pushOp({ type: 'TypeList' });
      },
      ChangeType: function (index) {
        pushOp({ type: 'ChangeType', index: Math.floor(Number(index)) });
      },
      OptionType: function () {
        pushOp({ type: 'OptionType' });
      },
      OptionCommon: function () {
        pushOp({ type: 'OptionCommon' });
      },
      OptionFavorite: function () {
        pushOp({ type: 'OptionFavorite' });
      },
      SelectFont: function () {
        pushOp({ type: 'SelectFont' });
      },
      SetFontSize: function (size, shift, mode) {
        pushOp({
          type: 'SetFontSize',
          size: Math.floor(Number(size)),
          shift: shift === undefined ? undefined : Math.floor(Number(shift)),
          mode: mode === undefined ? undefined : Math.floor(Number(mode))
        });
      },
      WrapWindowWidth: function () {
        pushOp({ type: 'WrapWindowWidth' });
      },
      TextWrapMethod: function (method) {
        pushOp({ type: 'TextWrapMethod', method: Math.floor(Number(method)) });
      },
      SetMsgQuoteStr: function (quote) {
        pushOp({ type: 'SetMsgQuoteStr', quote: quote === undefined ? '' : String(quote) });
      },
      ToggleKeyHelpSearch: function (mode) {
        pushOp({
          type: 'ToggleKeyHelpSearch',
          mode: mode === undefined ? undefined : Math.floor(Number(mode))
        });
      },
      CommandList: function () {
        pushOp({ type: 'CommandList' });
      },
      About: function () {
        pushOp({ type: 'About' });
      },
      CtrlCodeDialog: function () {
        pushOp({ type: 'CtrlCodeDialog' });
      },
      WindowList: function () {
        pushOp({ type: 'WindowList' });
      },
      RMenu: function () {
        pushOp({ type: 'RMenu' });
      },
      NextGroup: function () {
        pushOp({ type: 'NextGroup' });
      },
      PrevGroup: function () {
        pushOp({ type: 'PrevGroup' });
      },
      Complete: function () {
        pushOp({ type: 'Complete' });
      },
      TileWinV: function () {
        pushOp({ type: 'TileWinV' });
      },
      TileWinH: function () {
        pushOp({ type: 'TileWinH' });
      },
      CopyTag: function () {
        pushOp({ type: 'CopyTag' });
      },
      TagMake: function () {
        pushOp({ type: 'TagMake' });
      },
      SelectCountMode: function (mode) {
        pushOp({
          type: 'SelectCountMode',
          mode: mode === undefined ? 0 : Math.floor(Number(mode))
        });
      },
      AutoToSJIS: function () {
        pushOp({ type: 'AutoToSJIS' });
      },
      JIStoSJIS: function () {
        pushOp({ type: 'JIStoSJIS' });
      },
      EUCtoSJIS: function () {
        pushOp({ type: 'EUCtoSJIS' });
      },
      CodeCnvUNICODEtoSJIS: function () {
        pushOp({ type: 'CodeCnvUNICODEtoSJIS' });
      },
      CodeCnvUNICODEBEtoSJIS: function () {
        pushOp({ type: 'CodeCnvUNICODEBEtoSJIS' });
      },
      UTF8toSJIS: function () {
        pushOp({ type: 'UTF8toSJIS' });
      },
      UTF7toSJIS: function () {
        pushOp({ type: 'UTF7toSJIS' });
      },
      SJIStoJIS: function () {
        pushOp({ type: 'SJIStoJIS' });
      },
      SJIStoEUC: function () {
        pushOp({ type: 'SJIStoEUC' });
      },
      SJIStoUTF8: function () {
        pushOp({ type: 'SJIStoUTF8' });
      },
      SJIStoUTF7: function () {
        pushOp({ type: 'SJIStoUTF7' });
      },
      Base64Decode: function () {
        pushOp({ type: 'Base64Decode' });
      },
      Uudecode: function () {
        pushOp({ type: 'Uudecode' });
      },
      CtrlCode: function (code) {
        pushOp({ type: 'CtrlCode', code: Math.floor(Number(code)) });
      },
      CopyColorHtml: function () {
        pushOp({ type: 'CopyColorHtml' });
      },
      CopyColorHtmlWithLineNumber: function () {
        pushOp({ type: 'CopyColorHtmlWithLineNumber' });
      },
      CopyKeyBindList: function () {
        pushOp({ type: 'CopyKeyBindList' });
      },
      PasteBox: function (opt) {
        pushOp({ type: 'PasteBox', opt: opt === undefined ? undefined : Math.floor(Number(opt)) });
      },
      InsBoxText: function (text) {
        pushOp({ type: 'InsBoxText', text: text === undefined ? '' : String(text) });
      },
      InsertFileUsedRecently: function () {
        pushOp({ type: 'InsertFileUsedRecently' });
      },
      MoveHistPrev: function () {
        pushOp({ type: 'MoveHistPrev' });
      },
      MoveHistNext: function () {
        pushOp({ type: 'MoveHistNext' });
      },
      MoveHistSet: function () {
        pushOp({ type: 'MoveHistSet' });
      },
      GoModifyLineNext: function () {
        pushOp({ type: 'GoModifyLineNext' });
      },
      GoModifyLinePrev: function () {
        pushOp({ type: 'GoModifyLinePrev' });
      },
      GoModifyLineNext_Sel: function () {
        pushOp({ type: 'GoModifyLineNext_Sel' });
      },
      GoModifyLinePrev_Sel: function () {
        pushOp({ type: 'GoModifyLinePrev_Sel' });
      },
      F_WndScrollDown: function () {
        pushOp({ type: 'F_WndScrollDown' });
      },
      F_WndScrollUp: function () {
        pushOp({ type: 'F_WndScrollUp' });
      },
      MoveCursorLayout: function (row, col, sel) {
        pushOp({
          type: 'MoveCursorLayout',
          row: Math.floor(Number(row) || 1),
          col: Math.floor(Number(col) || 1),
          sel: sel === undefined ? 0 : Math.floor(Number(sel) || 0)
        });
      },
      SetViewTop: function (line) {
        pushOp({ type: 'SetViewTop', line: Math.floor(Number(line) || 1) });
      },
      WheelUp: function (count) {
        pushOp({ type: 'WheelUp', count: count === undefined ? 1 : Math.floor(Number(count) || 1) });
      },
      WheelDown: function (count) {
        pushOp({ type: 'WheelDown', count: count === undefined ? 1 : Math.floor(Number(count) || 1) });
      },
      WheelLeft: function (count) {
        pushOp({ type: 'WheelLeft', count: count === undefined ? 1 : Math.floor(Number(count) || 1) });
      },
      WheelRight: function (count) {
        pushOp({ type: 'WheelRight', count: count === undefined ? 1 : Math.floor(Number(count) || 1) });
      },
      WheelPageUp: function (count) {
        pushOp({ type: 'WheelPageUp', count: count === undefined ? 1 : Math.floor(Number(count) || 1) });
      },
      WheelPageDown: function (count) {
        pushOp({ type: 'WheelPageDown', count: count === undefined ? 1 : Math.floor(Number(count) || 1) });
      },
      WheelPageLeft: function (count) {
        pushOp({ type: 'WheelPageLeft', count: count === undefined ? 1 : Math.floor(Number(count) || 1) });
      },
      WheelPageRight: function (count) {
        pushOp({ type: 'WheelPageRight', count: count === undefined ? 1 : Math.floor(Number(count) || 1) });
      },
      GoLogicalLineTop_BoxSel: function (opt1, opt2) {
        pushOp({
          type: 'GoLogicalLineTop_BoxSel',
          opt1: opt1 === undefined ? undefined : Math.floor(Number(opt1) || 0),
          opt2: opt2 === undefined ? undefined : Math.floor(Number(opt2) || 0)
        });
      },
      CustMenu1: function () { pushOp({ type: 'CustMenu1' }); },
      CustMenu2: function () { pushOp({ type: 'CustMenu2' }); },
      CustMenu3: function () { pushOp({ type: 'CustMenu3' }); },
      CustMenu4: function () { pushOp({ type: 'CustMenu4' }); },
      CustMenu5: function () { pushOp({ type: 'CustMenu5' }); },
      CustMenu6: function () { pushOp({ type: 'CustMenu6' }); },
      CustMenu7: function () { pushOp({ type: 'CustMenu7' }); },
      CustMenu8: function () { pushOp({ type: 'CustMenu8' }); },
      CustMenu9: function () { pushOp({ type: 'CustMenu9' }); },
      CustMenu10: function () { pushOp({ type: 'CustMenu10' }); },
      CustMenu11: function () { pushOp({ type: 'CustMenu11' }); },
      CustMenu12: function () { pushOp({ type: 'CustMenu12' }); },
      CustMenu13: function () { pushOp({ type: 'CustMenu13' }); },
      CustMenu14: function () { pushOp({ type: 'CustMenu14' }); },
      CustMenu15: function () { pushOp({ type: 'CustMenu15' }); },
      CustMenu16: function () { pushOp({ type: 'CustMenu16' }); },
      CustMenu17: function () { pushOp({ type: 'CustMenu17' }); },
      CustMenu18: function () { pushOp({ type: 'CustMenu18' }); },
      CustMenu19: function () { pushOp({ type: 'CustMenu19' }); },
      CustMenu20: function () { pushOp({ type: 'CustMenu20' }); },
      CustMenu21: function () { pushOp({ type: 'CustMenu21' }); },
      CustMenu22: function () { pushOp({ type: 'CustMenu22' }); },
      CustMenu23: function () { pushOp({ type: 'CustMenu23' }); },
      CustMenu24: function () { pushOp({ type: 'CustMenu24' }); },
      PropertyFile: function () { pushOp({ type: 'PropertyFile' }); },
      SetViewLeft: function (col) { pushOp({ type: 'SetViewLeft', col: Math.floor(Number(col) || 1) }); },
      CommitUndoBuffer: function () { pushOp({ type: 'CommitUndoBuffer' }); },
      StatusMsg: function (msg, flag) {
        pushOp({
          type: 'StatusMsg',
          text: String(msg === undefined ? '' : msg),
          flag: typeof flag === 'number' && Number.isFinite(flag) ? Math.floor(flag) : undefined
        });
      },
      ChangeWrapColumn: function (col) {
        var prev = wrapColumn;
        var next = Math.floor(Number(col));
        if (Number.isFinite(next) && next >= 10 && next <= 10240) {
          wrapColumn = next;
          pushOp({ type: 'ChangeWrapColumn', col: next });
        }
        return prev;
      },
      ChangeWrapColm: function (col) {
        var prev = wrapColumn;
        var next = Math.floor(Number(col));
        if (Number.isFinite(next) && next >= 10 && next <= 10240) {
          wrapColumn = next;
          pushOp({ type: 'ChangeWrapColumn', col: next });
        }
        return prev;
      },
      CancelMode: function () {
        selection = null;
        pushOp({ type: 'CancelMode' });
      },
      Copy: function () {
        clipboard = selection ? getSelectedTextLocal() : ((lines[cursor.line] || '') + eol);
        pushOp({ type: 'Copy' });
      },
      CopyCRLF: function () {
        var raw = selection ? getSelectedTextLocal('\\r\\n') : ((lines[cursor.line] || '') + '\\r\\n');
        clipboard = raw.replace(/\\r\\n|\\r|\\n/g, '\\r\\n');
        pushOp({ type: 'CopyCRLF' });
      },
      CopyAddCRLF: function () {
        var raw = selection ? getSelectedTextLocal(eol) : ((lines[cursor.line] || '') + eol);
        clipboard = raw.replace(/\\r\\n|\\r|\\n/g, eol);
        pushOp({ type: 'CopyAddCRLF' });
      },
      CopyLines: function () {
        var r = selection ? normalizeRange(selection) : { start: cursor, end: cursor };
        var out = [];
        for (var l = r.start.line; l <= r.end.line; l++) out.push(lines[l] || '');
        clipboard = out.join(eol) + eol;
        pushOp({ type: 'CopyLines' });
      },
      CopyLinesWithLineNumber: function () {
        var r = selection ? normalizeRange(selection) : { start: cursor, end: cursor };
        var out = [];
        for (var l = r.start.line; l <= r.end.line; l++) out.push((l + 1) + ': ' + (lines[l] || ''));
        clipboard = out.join(eol) + eol;
        pushOp({ type: 'CopyLinesWithLineNumber' });
      },
      CopyLinesAsPassage: function () {
        var r = selection ? normalizeRange(selection) : { start: cursor, end: cursor };
        var out = [];
        for (var l = r.start.line; l <= r.end.line; l++) out.push('> ' + (lines[l] || ''));
        clipboard = out.join(eol) + eol;
        pushOp({ type: 'CopyLinesAsPassage' });
      },
      AddTail: function (text) {
        var s = String(text === undefined ? '' : text);
        var lastL = lines.length - 1;
        lines[lastL] = (lines[lastL] || '') + s;
        cursor = { line: lastL, column: lines[lastL].length };
        selection = null;
        pushOp({ type: 'AddTail', text: s });
      },
      InsertDate: function () {
        var now = new Date();
        var pad = function (n) { return (n < 10 ? '0' : '') + n; };
        var s = now.getFullYear() + '/' + pad(now.getMonth() + 1) + '/' + pad(now.getDate());
        insertTextLocal(s);
        pushOp({ type: 'InsertDate' });
      },
      InsertTime: function () {
        var now = new Date();
        var pad = function (n) { return (n < 10 ? '0' : '') + n; };
        var s = pad(now.getHours()) + ':' + pad(now.getMinutes()) + ':' + pad(now.getSeconds());
        insertTextLocal(s);
        pushOp({ type: 'InsertTime' });
      },
      CopyFilename: function () {
        clipboard = fileName;
        pushOp({ type: 'CopyFilename' });
      },
      CopyLine: function () {
        clipboard = (lines[cursor.line] || '') + eol;
        pushOp({ type: 'CopyLine' });
      },
      Cut: function () {
        if (selection) {
          clipboard = getSelectedTextLocal();
          deleteSelectionLocal();
        } else {
          clipboard = (lines[cursor.line] || '') + eol;
          if (lines.length > 1) {
            lines.splice(cursor.line, 1);
            if (cursor.line < lineEndings.length) lineEndings.splice(cursor.line, 1);
            else if (lineEndings.length > 0) lineEndings.pop();
            cursor = { line: Math.min(cursor.line, lines.length - 1), column: 0 };
          } else {
            lines[0] = '';
            cursor = { line: 0, column: 0 };
          }
        }
        pushOp({ type: 'Cut' });
      },
      Paste: function () {
        if (clipboard) {
          checkInsertBudget(clipboard);
          if (selection) deleteSelectionLocal();
          insertTextLocal(clipboard);
        }
        pushOp({ type: 'Paste' });
      },
      GetClipboard: function () {
        return clipboard;
      },
      SetClipboard: function (a, b) {
        var txt = b !== undefined ? String(b) : String(a === undefined ? '' : a);
        clipboard = txt;
        pushOp({ type: 'SetClipboard', text: txt });
      },
      SearchNext: function (pattern, opt) {
        var p = String(pattern || ''), o = Number(opt) || 0;
        var found = findMatchLocal(p, o, false);
        if (found) {
          selection = { start: found.start, end: found.end, isBoxSelect: false };
          cursor = { line: found.end.line, column: found.end.column };
        }
        pushOp({ type: 'SearchNext', pattern: p, opt: o });
      },
      SearchPrev: function (pattern, opt) {
        var p = String(pattern || ''), o = Number(opt) || 0;
        var found = findMatchLocal(p, o, true);
        if (found) {
          selection = { start: found.start, end: found.end, isBoxSelect: false };
          cursor = { line: found.end.line, column: found.end.column };
        }
        pushOp({ type: 'SearchPrev', pattern: p, opt: o });
      },
      Replace: function (from, to, opt) {
        var f = String(from || ''), t = String(to || ''), o = Number(opt) || 0;
        var isRe = (o & 0x04) !== 0;
        var useClip = (o & 0x40) !== 0;
        var re = buildRegexLocal(f, o, false);
        if (re) {
          var target = selection ? normalizeRange(selection) : null;
          if (target) {
            if (!re.test(getSelectedTextLocal('\\n'))) target = findMatchLocal(f, o, false);
          } else {
            target = findMatchLocal(f, o, false);
          }
          if (target) {
            selection = { start: target.start, end: target.end, isBoxSelect: false };
            var matched = getSelectedTextLocal('\\n');
            var repTxt = useClip ? clipboard : unescapeRepLocal(t, isRe);
            var replaced = (useClip || !isRe) ? repTxt : matched.replace(re, repTxt);
            deleteSelectionLocal();
            insertTextLocal(replaced);
          }
        }
        pushOp({ type: 'Replace', from: f, to: t, opt: o });
      },
      ReplaceAll: function (from, to, opt) {
        var f = String(from || ''), t = String(to || ''), o = Number(opt) || 0;
        var isRe = (o & 0x04) !== 0;
        var useClip = (o & 0x40) !== 0;
        var inSel = (o & 0x80) !== 0 && !!selection;
        var targetMode = o & 0x300;
        var re = buildRegexLocal(f, o, true);
        if (re) {
          var repTxt = useClip ? clipboard : unescapeRepLocal(t, isRe);
          var doRep = function (src) {
            if (targetMode === 0x300) {
              var kept = src.split('\\n').filter(function (l) { re.lastIndex = 0; return !re.test(l); });
              return kept.length === 0 ? '' : kept.join('\\n');
            }
            if (useClip || !isRe) {
              return src.replace(re, function (m) {
                if (targetMode === 0x100) return repTxt + m;
                if (targetMode === 0x200) return m + repTxt;
                return repTxt;
              });
            }
            if (targetMode === 0x100 || targetMode === 0x200) {
              return src.replace(re, function () {
                var args = Array.prototype.slice.call(arguments);
                var m = args[0];
                var single = buildRegexLocal(f, o, false);
                var exp = single ? m.replace(single, repTxt) : repTxt;
                return targetMode === 0x100 ? exp + m : m + exp;
              });
            }
            return src.replace(re, repTxt);
          };
          if (inSel && selection) {
            var norm = normalizeRange(selection);
            var selTxt = getSelectedTextLocal('\\n');
            var rSel = doRep(selTxt);
            if (rSel !== selTxt) {
              deleteSelectionLocal();
              insertTextLocal(rSel);
              selection = { start: norm.start, end: { line: cursor.line, column: cursor.column }, isBoxSelect: false };
            }
          } else {
            var full = lines.join('\\n');
            var rAll = doRep(full);
            if (rAll !== full) {
              lines = rAll.split(/\\r\\n|\\r|\\n/);
              if (lines.length === 0) lines = [''];
              resetLineEndingsLocal();
              selection = null;
              cursor = { line: Math.min(cursor.line, lines.length - 1), column: 0 };
            }
          }
        }
        pushOp({ type: 'ReplaceAll', from: f, to: t, opt: o });
      },
      SearchClearMark: function () { pushOp({ type: 'SearchClearMark' }); },
      ToLower: function () { applySelOrAllLocal(function (s) { return s.toLowerCase(); }); pushOp({ type: 'ToLower' }); },
      ToUpper: function () { applySelOrAllLocal(function (s) { return s.toUpperCase(); }); pushOp({ type: 'ToUpper' }); },
      ToHankaku: function () { applySelOrAllLocal(toHalfLocal); pushOp({ type: 'ToHankaku' }); },
      ToZenkaku: function () { applySelOrAllLocal(toFullLocal); pushOp({ type: 'ToZenkaku' }); },
      ToZenKata: function () { applySelOrAllLocal(toKataLocal); pushOp({ type: 'ToZenKata' }); },
      ToZenHira: function () { applySelOrAllLocal(toHiraLocal); pushOp({ type: 'ToZenHira' }); },
      ToHanKata: function () { applySelOrAllLocal(toHanKataLocal); pushOp({ type: 'ToHanKata' }); },
      ToHankata: function () { applySelOrAllLocal(toHanKataLocal); pushOp({ type: 'ToHankata' }); },
      HanKataToZenKata: function () { applySelOrAllLocal(toZenKataLocal); pushOp({ type: 'HanKataToZenKata' }); },
      HanKataToZenHira: function () { applySelOrAllLocal(toZenHiraLocal); pushOp({ type: 'HanKataToZenHira' }); },
      ToHanEi: function () { applySelOrAllLocal(function (s) { return s.replace(/[０-９Ａ-Ｚａ-ｚ]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xfee0); }); }); pushOp({ type: 'ToHanEi' }); },
      ToZenEi: function () { applySelOrAllLocal(function (s) { return s.replace(/[0-9A-Za-z]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) + 0xfee0); }); }); pushOp({ type: 'ToZenEi' }); },
      TABToSPACE: function () { applyTabSpaceLocal(function (s, svc) { return tabToSpacesLocal(s, tabSize, svc); }); pushOp({ type: 'TABToSPACE' }); },
      SPACEToTAB: function () { applyTabSpaceLocal(function (s, svc) { return spacesToTabLocal(s, tabSize, svc); }); pushOp({ type: 'SPACEToTAB' }); },
      LTrim: function () { applyLinesLocal(function (ls) { return ls.map(function (l) { return l.replace(/^[ \\t　]+/, ''); }); }); pushOp({ type: 'LTrim' }); },
      RTrim: function () { applyLinesLocal(function (ls) { return ls.map(function (l) { return l.replace(/[ \\t　]+$/, ''); }); }); pushOp({ type: 'RTrim' }); },
      SortAsc: function () { applyLinesLocal(function (ls) { return ls.slice().sort(function (a, b) { return a.localeCompare(b); }); }); pushOp({ type: 'SortAsc' }); },
      SortDesc: function () { applyLinesLocal(function (ls) { return ls.slice().sort(function (a, b) { return b.localeCompare(a); }); }); pushOp({ type: 'SortDesc' }); },
      Merge: function () { applyLinesLocal(function (ls) { if (ls.length <= 1) return ls.slice(); var res = [ls[0]]; for (var i = 1; i < ls.length; i++) { if (ls[i] !== ls[i - 1]) res.push(ls[i]); } return res; }); pushOp({ type: 'Merge' }); },
      GetSelectedString: function () {
        if (!selection) return '';
        var r = normalizeRange(selection);
        var sLine = Math.max(0, Math.min(lines.length - 1, r.start.line));
        var eLine = Math.max(0, Math.min(lines.length - 1, r.end.line));
        if (sLine === eLine) {
          return (lines[sLine] || '').slice(r.start.column, r.end.column);
        }
        var res = [(lines[sLine] || '').slice(r.start.column)];
        for (var l = sLine + 1; l < eLine; l++) {
          res.push(lines[l] || '');
        }
        res.push((lines[eLine] || '').slice(0, r.end.column));
        return res.join('\\n');
      },
      IsTextSelected: function () {
        if (!selection) return 0;
        return selection.isBoxSelect ? 2 : 1;
      },
      GetSelectLineFrom: function () {
        if (!selection) return 0;
        return normalizeRange(selection).start.line + 1;
      },
      GetSelectColmFrom: function () {
        if (!selection) return 0;
        return normalizeRange(selection).start.column + 1;
      },
      GetSelectColumnFrom: function () {
        if (!selection) return 0;
        return normalizeRange(selection).start.column + 1;
      },
      GetSelectLineTo: function () {
        if (!selection) return 0;
        return normalizeRange(selection).end.line + 1;
      },
      GetSelectColmTo: function () {
        if (!selection) return 0;
        return normalizeRange(selection).end.column + 1;
      },
      GetSelectColumnTo: function () {
        if (!selection) return 0;
        return normalizeRange(selection).end.column + 1;
      },
      IsInsMode: function () {
        return 1;
      },
      IsPossibleUndo: function () {
        return 0;
      },
      IsPossibleRedo: function () {
        return 0;
      },
      GetLineStr: function (line) {
        var n = Math.floor(Number(line));
        var idx = (!Number.isFinite(n) || n === 0) ? cursor.line : (n - 1);
        if (idx < 0 || idx >= lines.length) return '';
        var text = lines[idx] || '';
        return idx < lines.length - 1 ? text + eolForCodeLocal(lineEndingAtLocal(idx)) : text;
      },
      GetLineData: function (line) {
        var idx = Math.floor(Number(line)) - 1;
        if (idx < 0 || idx >= lines.length) return '';
        return lines[idx] || '';
      },
      GetLineCount: function () {
        // 本家サクラエディタ仕様 (HLP000268): EOF 表示のみの末尾空行は物理行数に含めない
        if (lines.length === 1 && lines[0] === '') return 0;
        if (lines.length > 1 && lines[lines.length - 1] === '') return lines.length - 1;
        return lines.length;
      },
      GetFilename: function () {
        return fileName;
      },
      GetLineCode: function () {
        if (lineEnding === 'CR') return 1;
        if (lineEnding === 'LF') return 3;
        if (lineEnding === 'NEL') return 5;
        if (lineEnding === 'LS') return 6;
        if (lineEnding === 'PS') return 7;
        return 0;
      },
      GetCharCode: function () {
        switch (encoding) {
          case 'Shift_JIS': return 0;
          case 'ISO-2022-JP': return 1;
          case 'EUC-JP': return 2;
          case 'UTF-16LE': return 3;
          case 'UTF-8':
          case 'UTF-8-BOM': return 4;
          case 'UTF-16BE': return 6;
          default: return 0;
        }
      },
      ExpandParameter: function (tpl) {
        var s = String(tpl === undefined || tpl === null ? '' : tpl);
        var now = new Date();
        var pad = function (n) { return String(n).padStart(2, '0'); };
        var dateStr = now.getFullYear() + '/' + pad(now.getMonth() + 1) + '/' + pad(now.getDate());
        var timeStr = pad(now.getHours()) + ':' + pad(now.getMinutes()) + ':' + pad(now.getSeconds());
        var baseNoExt = fileName.replace(/\\.[^.]+$/, '');
        var extOnly = fileName.includes('.') ? fileName.split('.').pop() : '';
        return s.replace(/\\$([$fFgxydeCbt])/g, function (_, k) {
          switch (k) {
            case '$': return '$';
            case 'f':
            case 'F': return fileName;
            case 'g': return baseNoExt;
            case 'b': return extOnly;
            case 'C': return getSelectedTextLocal('\\n');
            case 'x': return String(cursor.column + 1);
            case 'y': return String(cursor.line + 1);
            case 'd': return dateStr;
            case 't': return timeStr;
            case 'e': return encoding;
            default: return '$' + k;
          }
        });
      },
      Jump: function (line, col) {
        var l = Number.isFinite(Number(line)) ? Math.floor(Number(line)) : 1;
        var c = Number.isFinite(Number(col)) ? Math.floor(Number(col)) : 1;
        var targetLine = Math.max(0, Math.min(lines.length - 1, l - 1));
        var targetCol = clampColLocal(lines[targetLine] || '', c - 1);
        moveLocal({ line: targetLine, column: targetCol }, false);
        pushOp({ type: 'Jump', line: l, col: c });
      },
      MoveCursor: function (row, col, sel) {
        var r = Number.isFinite(Number(row)) ? Math.floor(Number(row)) : 1;
        var c = Number.isFinite(Number(col)) ? Math.floor(Number(col)) : 1;
        var s = Number.isFinite(Number(sel)) ? Math.floor(Number(sel)) : 0;
        var targetLine = Math.max(0, Math.min(lines.length - 1, r - 1));
        var targetCol = clampColLocal(lines[targetLine] || '', c - 1);
        moveLocal({ line: targetLine, column: targetCol }, s === 1);
        pushOp({ type: 'MoveCursor', row: r, col: c, sel: s });
      },
      Undo: function () { pushOp({ type: 'Undo' }); },
      Redo: function () { pushOp({ type: 'Redo' }); },
      ReDraw: function () { pushOp({ type: 'ReDraw' }); },
      MessageBox: function (msg) { pushOp({ type: 'MessageBox', text: String(msg === undefined ? '' : msg) }); },
      InfoMsg: function (msg) { pushOp({ type: 'MessageBox', text: String(msg === undefined ? '' : msg) }); },
      YesNoBox: function (msg) {
        if (!dialogView) {
          throw new Error('YesNoBox はこの環境では利用できません（SharedArrayBuffer / crossOriginIsolated が無効です）。');
        }
        Atomics.store(dialogView, 1, 7); // 既定/タイムアウト時は IDNO (7)
        Atomics.store(dialogView, 0, 0);
        self.postMessage({ kind: 'dialog_yesno', message: String(msg === undefined ? '' : msg) });
        var waitRes = Atomics.wait(dialogView, 0, 0, dialogWaitMs || 120000);
        if (waitRes === 'timed-out') {
          return 7; // IDNO
        }
        return Atomics.load(dialogView, 1) === 6 ? 6 : 7;
      },
      OkCancelBox: function (msg) {
        if (!dialogView) {
          throw new Error('OkCancelBox はこの環境では利用できません（SharedArrayBuffer / crossOriginIsolated が無効です）。');
        }
        Atomics.store(dialogView, 1, 2); // 既定/タイムアウト時は IDCANCEL (2)
        Atomics.store(dialogView, 0, 0);
        self.postMessage({ kind: 'dialog_okcancel', message: String(msg === undefined ? '' : msg) });
        var waitRes = Atomics.wait(dialogView, 0, 0, dialogWaitMs || 120000);
        if (waitRes === 'timed-out') {
          return 2; // IDCANCEL
        }
        return Atomics.load(dialogView, 1) === 1 ? 1 : 2;
      },
      InputBox: function (msg, defaultVal, maxLen) {
        if (!dialogView || !dialogBytes) {
          throw new Error('InputBox はこの環境では利用できません（SharedArrayBuffer / crossOriginIsolated が無効です）。');
        }
        var rawMax = maxLen === undefined ? 1024 : Math.floor(Number(maxLen));
        var limit = Number.isFinite(rawMax) && rawMax > 0 ? Math.min(4096, rawMax) : 1024;
        Atomics.store(dialogView, 1, 0); // 既定/キャンセル
        Atomics.store(dialogView, 2, 0);
        Atomics.store(dialogView, 0, 0);
        self.postMessage({
          kind: 'dialog_input',
          message: String(msg === undefined ? '' : msg),
          defaultValue: String(defaultVal === undefined ? '' : defaultVal),
          maxLen: limit
        });
        var waitRes = Atomics.wait(dialogView, 0, 0, dialogWaitMs || 120000);
        if (waitRes === 'timed-out' || Atomics.load(dialogView, 1) !== 1) {
          return '';
        }
        var byteLen = Math.max(0, Math.min(dialogBytes.length, Atomics.load(dialogView, 2)));
        if (byteLen === 0) return '';
        var copy = new Uint8Array(byteLen);
        copy.set(dialogBytes.subarray(0, byteLen));
        return new TextDecoder('utf-8', { fatal: false }).decode(copy);
      },
      CreateMenu: function (posFlag, itemsCsv) {
        if (!dialogView) {
          throw new Error('CreateMenu はこの環境では利用できません（SharedArrayBuffer / crossOriginIsolated が無効です）。');
        }
        var csv = String(itemsCsv === undefined ? '' : itemsCsv);
        if (!csv) return 0;
        Atomics.store(dialogView, 1, 0); // 既定/キャンセル時は 0
        Atomics.store(dialogView, 0, 0);
        self.postMessage({
          kind: 'dialog_menu',
          posFlag: Math.floor(Number(posFlag) || 0),
          itemsCsv: csv
        });
        var waitRes = Atomics.wait(dialogView, 0, 0, dialogWaitMs || 120000);
        if (waitRes === 'timed-out') {
          return 0;
        }
        var idx = Atomics.load(dialogView, 1);
        return idx > 0 ? idx : 0;
      },
      GetSaveFilename: function () {
        // 本家 v2.4.3 仕様 (HLP000268): ダイアログは開かず、保存時自動実行マクロ中のみ保存先名を返す
        return String(snapshot && snapshot.saveFileName ? snapshot.saveFileName : '');
      },
      FileOpenDialog: function (defaultVal, filter) {
        if (!dialogView || !dialogBytes) {
          throw new Error('FileOpenDialog はこの環境では利用できません（SharedArrayBuffer / crossOriginIsolated が無効です）。');
        }
        Atomics.store(dialogView, 1, 0);
        Atomics.store(dialogView, 2, 0);
        Atomics.store(dialogView, 0, 0);
        self.postMessage({
          kind: 'dialog_path',
          dialogKind: 'open',
          defaultValue: String(defaultVal === undefined ? '' : defaultVal),
          filter: String(filter === undefined ? '' : filter)
        });
        var waitRes = Atomics.wait(dialogView, 0, 0, dialogWaitMs || 120000);
        if (waitRes === 'timed-out' || Atomics.load(dialogView, 1) !== 1) return '';
        var byteLen = Math.max(0, Math.min(dialogBytes.length, Atomics.load(dialogView, 2)));
        if (byteLen === 0) return '';
        var copy = new Uint8Array(byteLen);
        copy.set(dialogBytes.subarray(0, byteLen));
        return new TextDecoder('utf-8', { fatal: false }).decode(copy);
      },
      FileSaveDialog: function (defaultVal, filter) {
        if (!dialogView || !dialogBytes) {
          throw new Error('FileSaveDialog はこの環境では利用できません（SharedArrayBuffer / crossOriginIsolated が無効です）。');
        }
        Atomics.store(dialogView, 1, 0);
        Atomics.store(dialogView, 2, 0);
        Atomics.store(dialogView, 0, 0);
        self.postMessage({
          kind: 'dialog_path',
          dialogKind: 'save',
          defaultValue: String(defaultVal === undefined ? '' : defaultVal),
          filter: String(filter === undefined ? '' : filter)
        });
        var waitRes = Atomics.wait(dialogView, 0, 0, dialogWaitMs || 120000);
        if (waitRes === 'timed-out' || Atomics.load(dialogView, 1) !== 1) return '';
        var byteLen = Math.max(0, Math.min(dialogBytes.length, Atomics.load(dialogView, 2)));
        if (byteLen === 0) return '';
        var copy = new Uint8Array(byteLen);
        copy.set(dialogBytes.subarray(0, byteLen));
        return new TextDecoder('utf-8', { fatal: false }).decode(copy);
      },
      FolderDialog: function (message, defaultVal) {
        if (!dialogView || !dialogBytes) {
          throw new Error('FolderDialog はこの環境では利用できません（SharedArrayBuffer / crossOriginIsolated が無効です）。');
        }
        Atomics.store(dialogView, 1, 0);
        Atomics.store(dialogView, 2, 0);
        Atomics.store(dialogView, 0, 0);
        self.postMessage({
          kind: 'dialog_path',
          dialogKind: 'folder',
          defaultValue: String(defaultVal === undefined ? '' : defaultVal),
          filter: String(message === undefined ? '' : message)
        });
        var waitRes = Atomics.wait(dialogView, 0, 0, dialogWaitMs || 120000);
        if (waitRes === 'timed-out' || Atomics.load(dialogView, 1) !== 1) return '';
        var byteLen = Math.max(0, Math.min(dialogBytes.length, Atomics.load(dialogView, 2)));
        if (byteLen === 0) return '';
        var copy = new Uint8Array(byteLen);
        copy.set(dialogBytes.subarray(0, byteLen));
        return new TextDecoder('utf-8', { fatal: false }).decode(copy);
      },
      ErrorMsg: function (msg) { pushOp({ type: 'MessageBox', text: String(msg === undefined ? '' : msg) }); return 1; },
      WarnMsg: function (msg) { pushOp({ type: 'MessageBox', text: String(msg === undefined ? '' : msg) }); return 1; },
      TraceOut: function (msg) { pushOp({ type: 'TraceOut', text: String(msg === undefined ? '' : msg) }); }
    });

    return { Editor: Editor, ops: ops };
  }

  var API_NAMES = [
    'InsText', 'Char', 'CharIme', 'Delete', 'DeleteBack', 'DeleteLine', 'CutLine',
    'LineDeleteToStart', 'LineCutToStart', 'LineDeleteToEnd', 'LineCutToEnd', 'WordDelete', 'WordCut', 'WordDeleteToStart', 'WordDeleteToEnd', 'DuplicateLine',
    'IndentTab', 'UnindentTab', 'IndentSpace', 'UnindentSpace',
    'Down', 'Up', 'Down2', 'Up2', 'Left', 'Right', 'Down_Sel', 'Up_Sel', 'Down2_Sel', 'Up2_Sel', 'Left_Sel', 'Right_Sel',
    'GoNextParagraph', 'GoPrevParagraph', 'GoNextParagraph_Sel', 'GoPrevParagraph_Sel',
    'Up_BoxSel', 'Down_BoxSel', 'Left_BoxSel', 'Right_BoxSel', 'Up2_BoxSel', 'Down2_BoxSel',
    'WordLeft_BoxSel', 'WordRight_BoxSel', 'GoLineTop_BoxSel', 'GoLineEnd_BoxSel',
    'GoFileTop_BoxSel', 'GoFileEnd_BoxSel', 'PageUp_BoxSel', 'PageDown_BoxSel',
    'HalfPageUp_BoxSel', 'HalfPageDown_BoxSel',
    'CompareVersion', 'GetDefaultCharLength', 'IsCurTypeExt', 'IsSameTypeExt',
    'PageUp', 'PageDown', 'PageUp_Sel', 'PageDown_Sel', 'HalfPageUp', 'HalfPageDown', 'HalfPageUp_Sel', 'HalfPageDown_Sel',
    'BracketPair',
    'WordLeft', 'WordRight', 'WordLeft_Sel', 'WordRight_Sel',
    'GoLineTop', 'GoLineTop_Sel', 'GoLineEnd', 'GoLineEnd_Sel',
    'GoFileTop', 'GoFileTop_Sel', 'GoFileEnd', 'GoFileEnd_Sel',
    'SelectAll', 'SelectLine', 'SelectWord', 'BeginSelect', 'BeginBoxSelect', 'CancelMode',
    'ChangeTabWidth', 'ChangeWrapColumn', 'ChangeWrapColm', 'GetStrWidth', 'GetStrLayoutLength',
    'LineColumnToIndex', 'LineIndexToColumn',
    'GetViewLines', 'GetViewColumns', 'GetViewTop',
    'CurLineTop', 'CurLineCenter', 'CurLineBottom', 'StatusMsg',
    'FileNew', 'FileClose', 'WinClose', 'WinCloseAll', 'GroupClose',
    'TabMoveRight', 'TabMoveLeft', 'TabCloseOther', 'TabCloseLeft', 'TabCloseRight',
    'NextWindow', 'PrevWindow', 'SplitWinV', 'SplitWinH', 'SplitWinVH',
    'ShowToolbar', 'ShowFunckey', 'ShowTab', 'ShowStatusbar', 'ShowMiniMap',
    'FileSave', 'FileSaveAll', 'FileSaveAsDialog', 'FileOpen', 'FileSaveAs', 'OpenHfromtoC', 'PutFile', 'InsFile', 'FileCloseOpen',
    'FileReopen', 'FileReopenSJIS', 'FileReopenJIS', 'FileReopenEUC', 'FileReopenLatin1',
    'FileReopenUNICODE', 'FileReopenUNICODEBE', 'FileReopenUTF8', 'FileReopenUTF7', 'FileReopenCESU8',
    'Print', 'PrintDialog', 'PrintPreview', 'PrintPageSetup', 'Browse', 'ViewMode', 'ReadOnly',
    'SearchDialog', 'ReplaceDialog', 'SearchStartPos', 'Grep', 'GrepReplace', 'Outline',
    'TagJump', 'TagJumpBack', 'DirectTagJump', 'KeywordTagJump',
    'Compare', 'DiffDialog', 'Diff', 'DiffNext', 'DiffPrev', 'DiffReset',
    'BookmarkView', 'BookmarkPattern', 'FuncListNext', 'FuncListPrev',
    'GetCookie', 'GetCookieDefault', 'SetCookie', 'DeleteCookie', 'GetCookieNames',
    'LayoutToLogicLineNum', 'LogicToLayoutLineNum', 'GetLineAttribute',
    'IsShownStatus', 'SetDrawSwitch', 'GetDrawSwitch', 'ChangeInsertSpace',
    'ChgmodINS', 'ChgCharSet', 'ChgmodEOL', 'TypeList', 'ChangeType',
    'OptionType', 'OptionCommon', 'OptionFavorite', 'SelectFont', 'SetFontSize',
    'WrapWindowWidth', 'TextWrapMethod', 'SetMsgQuoteStr', 'ToggleKeyHelpSearch',
    'CommandList', 'About', 'CtrlCodeDialog', 'WindowList', 'RMenu', 'SelectCountMode', 'NextGroup', 'PrevGroup', 'Complete', 'TileWinV', 'TileWinH', 'CopyTag', 'TagMake',
    'AutoToSJIS', 'JIStoSJIS', 'EUCtoSJIS', 'CodeCnvUNICODEtoSJIS', 'CodeCnvUNICODEBEtoSJIS',
    'UTF8toSJIS', 'UTF7toSJIS', 'SJIStoJIS', 'SJIStoEUC', 'SJIStoUTF8', 'SJIStoUTF7',
    'Base64Decode', 'Uudecode', 'CtrlCode',
    'CopyColorHtml', 'CopyColorHtmlWithLineNumber', 'CopyKeyBindList',
    'PasteBox', 'InsBoxText', 'InsertFileUsedRecently',
    'MoveHistPrev', 'MoveHistNext', 'MoveHistSet',
    'GoModifyLineNext', 'GoModifyLinePrev', 'GoModifyLineNext_Sel', 'GoModifyLinePrev_Sel',
    'F_WndScrollDown', 'F_WndScrollUp', 'MoveCursorLayout', 'SetViewTop',
    'WheelUp', 'WheelDown', 'WheelLeft', 'WheelRight',
    'WheelPageUp', 'WheelPageDown', 'WheelPageLeft', 'WheelPageRight',
    'GoLogicalLineTop_BoxSel',
    'CustMenu1', 'CustMenu2', 'CustMenu3', 'CustMenu4', 'CustMenu5',
    'CustMenu6', 'CustMenu7', 'CustMenu8', 'CustMenu9', 'CustMenu10',
    'CustMenu11', 'CustMenu12', 'CustMenu13', 'CustMenu14', 'CustMenu15',
    'CustMenu16', 'CustMenu17', 'CustMenu18', 'CustMenu19', 'CustMenu20',
    'CustMenu21', 'CustMenu22', 'CustMenu23', 'CustMenu24',
    'PropertyFile', 'SetViewLeft', 'CommitUndoBuffer',
    'Copy', 'CopyCRLF', 'CopyAddCRLF', 'CopyLines', 'CopyLinesAsPassage', 'CopyLinesWithLineNumber', 'CopyFilename', 'CopyLine', 'Cut', 'Paste', 'GetClipboard', 'SetClipboard',
    'AddTail', 'InsertDate', 'InsertTime',
    'SearchNext', 'SearchPrev', 'Replace', 'ReplaceAll', 'SearchClearMark',
    'ToLower', 'ToUpper', 'ToHankaku', 'ToZenkaku', 'ToZenKata', 'ToZenHira', 'ToHanKata', 'ToHankata', 'HanKataToZenKata', 'HanKataToZenHira',
    'ToHanEi', 'ToZenEi', 'TABToSPACE', 'SPACEToTAB', 'LTrim', 'RTrim', 'SortAsc', 'SortDesc', 'Merge',
    'BookmarkSet', 'BookmarkNext', 'BookmarkPrev', 'BookmarkReset',
    'GetSelectedString', 'IsTextSelected', 'GetSelectLineFrom', 'GetSelectColmFrom', 'GetSelectColumnFrom', 'GetSelectLineTo', 'GetSelectColmTo', 'GetSelectColumnTo', 'IsInsMode', 'IsPossibleUndo', 'IsPossibleRedo', 'GetLineStr', 'GetLineData', 'GetLineCount',
    'GetFilename', 'GetLineCode', 'GetCharCode', 'ExpandParameter',
    'Jump', 'MoveCursor', 'Undo', 'Redo', 'ReDraw', 'MessageBox', 'InfoMsg', 'YesNoBox', 'OkCancelBox', 'InputBox', 'CreateMenu', 'GetSaveFilename', 'FileOpenDialog', 'FileSaveDialog', 'FolderDialog', 'ErrorMsg', 'WarnMsg', 'TraceOut'
  ];

  self.onmessage = function (ev) {
    var payload = ev.data || {};
    try {
      var env = createVirtualEditor(
        payload.snapshot,
        payload.maxOps || 10000,
        payload.maxTextPerOp || 100000,
        payload.maxTotalInsertedChars || 1000000,
        payload.dialogSab || null,
        payload.dialogWaitMs || 120000
      );
      var Editor = env.Editor;
      var argNames = ['Editor'];
      var argValues = [Editor];
      for (var i = 0; i < API_NAMES.length; i++) {
        var name = API_NAMES[i];
        argNames.push('S_' + name, name);
        argValues.push(Editor[name], Editor[name]);
      }
      var runner = new Function(...argNames, '"use strict";\\n' + String(payload.script || ''));
      runner(...argValues);
      self.postMessage({ ok: true, ops: env.ops });
    } catch (err) {
      self.postMessage({ ok: false, error: err && err.message ? String(err.message) : String(err) });
    }
  };
})();
`;
}

/**
 * opaque (null) origin の sandbox="allow-scripts" iframe 用 HTML を生成する。
 * CSP で connect-src 'none' / default-src 'none' を強制し、内部で Web Worker を起動して実行する。
 */
export function buildMacroSandboxIframeHtml(token: string): string {
  const workerSrcJson = JSON.stringify(buildMacroWorkerSource()).replace(/<\/script/gi, '<\\/script');
  const tokenJson = JSON.stringify(token);

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; worker-src blob:; connect-src 'none'; img-src 'none'; style-src 'none'; font-src 'none'; media-src 'none'; frame-src 'none';">
</head>
<body>
<script>
"use strict";
(function () {
  var TOKEN = ${tokenJson};
  var WORKER_SRC = ${workerSrcJson};
  var activeWorker = null;
  var activeUrl = null;

  function terminateActiveWorker() {
    if (activeWorker) {
      try { activeWorker.terminate(); } catch (_e) {}
      activeWorker = null;
    }
    if (activeUrl) {
      try { URL.revokeObjectURL(activeUrl); } catch (_e2) {}
      activeUrl = null;
    }
  }

  window.addEventListener('message', function (ev) {
    var data = ev.data;
    if (!data || data.token !== TOKEN) return;
    if (data.kind === 'abort') {
      terminateActiveWorker();
      return;
    }
    if (data.kind !== 'run') return;

    terminateActiveWorker();
    try {
      var blob = new Blob([WORKER_SRC], { type: 'application/javascript' });
      var url = URL.createObjectURL(blob);
      var worker = new Worker(url);
      activeWorker = worker;
      activeUrl = url;

      worker.onmessage = function (wEv) {
        var k = wEv.data && wEv.data.kind;
        if (k === 'dialog_yesno' || k === 'dialog_okcancel') {
          parent.postMessage({ token: TOKEN, kind: k, message: String(wEv.data.message || '') }, '*');
          return;
        }
        if (k === 'dialog_input') {
          parent.postMessage({
            token: TOKEN,
            kind: 'dialog_input',
            message: String(wEv.data.message || ''),
            defaultValue: String(wEv.data.defaultValue || ''),
            maxLen: Number(wEv.data.maxLen) || 1024
          }, '*');
          return;
        }
        if (k === 'dialog_menu') {
          parent.postMessage({
            token: TOKEN,
            kind: 'dialog_menu',
            posFlag: Number(wEv.data.posFlag) || 0,
            itemsCsv: String(wEv.data.itemsCsv || '')
          }, '*');
          return;
        }
        if (k === 'dialog_path') {
          parent.postMessage({
            token: TOKEN,
            kind: 'dialog_path',
            dialogKind: String(wEv.data.dialogKind || 'open'),
            defaultValue: String(wEv.data.defaultValue || ''),
            filter: String(wEv.data.filter || '')
          }, '*');
          return;
        }
        terminateActiveWorker();
        parent.postMessage({ token: TOKEN, ok: Boolean(wEv.data && wEv.data.ok), ops: wEv.data && wEv.data.ops, error: wEv.data && wEv.data.error }, '*');
      };
      worker.onerror = function (wErr) {
        terminateActiveWorker();
        parent.postMessage({ token: TOKEN, ok: false, error: wErr && wErr.message ? String(wErr.message) : 'Worker execution error' }, '*');
      };

      worker.postMessage({
        script: data.script,
        snapshot: data.snapshot,
        maxOps: data.maxOps,
        maxTextPerOp: data.maxTextPerOp,
        maxTotalInsertedChars: data.maxTotalInsertedChars,
        dialogSab: data.dialogSab || null,
        dialogWaitMs: data.dialogWaitMs || 120000
      });
    } catch (err) {
      terminateActiveWorker();
      parent.postMessage({ token: TOKEN, ok: false, error: 'サンドボックスWorkerの起動に失敗しました: ' + (err && err.message ? err.message : String(err)) }, '*');
    }
  });

  parent.postMessage({ token: TOKEN, kind: 'ready' }, '*');
})();
</script>
</body>
</html>`;
}

export class MacroEngine {
  /**
   * 低2: コメント（//, /* *\/）および文字列リテラル（'...' / "..." / `...`）を除外した上で、
   * スクリプトがクリップボードを読み取る API（Paste / GetClipboard / Replace / ReplaceAll）を呼び出し得るか判定する。
   */
  public static scriptMayReadClipboard(scriptText: string): boolean {
    if (!scriptText) return false;
    let stripped = '';
    const len = scriptText.length;
    let i = 0;
    while (i < len) {
      const ch = scriptText[i];
      const next = scriptText[i + 1];
      // 単一行コメント
      if (ch === '/' && next === '/') {
        i += 2;
        while (i < len && scriptText[i] !== '\n' && scriptText[i] !== '\r') i++;
        stripped += ' ';
        continue;
      }
      // ブロックコメント
      if (ch === '/' && next === '*') {
        i += 2;
        while (i < len && !(scriptText[i] === '*' && scriptText[i + 1] === '/')) i++;
        i += 2;
        stripped += ' ';
        continue;
      }
      // 文字列リテラル ('...', "...", `...`)
      if (ch === '\'' || ch === '"' || ch === '`') {
        const quote = ch;
        i++;
        while (i < len) {
          if (scriptText[i] === '\\' && i + 1 < len) {
            i += 2;
            continue;
          }
          if (scriptText[i] === quote) {
            i++;
            break;
          }
          i++;
        }
        stripped += ' ';
        continue;
      }
      stripped += ch;
      i++;
    }
    return /\b(?:Paste|PasteBox|GetClipboard|S_Paste|S_PasteBox|S_GetClipboard|Replace|ReplaceAll|S_Replace|S_ReplaceAll)\b/i.test(stripped);
  }

  /**
   * サクラエディタのマクロ (.mac または .js) を安全に隔離実行する。
   * - 純粋なコマンド列 (.mac 等) は eval / Function を使わず直接解釈実行する。
   * - 任意の JavaScript 構文を含むマクロは、opaque (null) origin の sandbox iframe +
   *   CSP (connect-src 'none') + Web Worker 内でタイムアウト付き隔離実行し、
   *   検証済みの Editor 操作のみをホストへ反映する。
   */
  public static async executeMacro(
    scriptText: string,
    context: MacroContext,
    options: MacroExecutionOptions = {}
  ): Promise<void> {
    if (scriptText.length > MAX_MACRO_SCRIPT_LENGTH) {
      throw new Error(`マクロスクリプトのサイズが上限（${MAX_MACRO_SCRIPT_LENGTH.toLocaleString()}文字）を超えています。`);
    }

    const maxOps = options.maxOps ?? DEFAULT_MAX_MACRO_OPS;
    const timeoutMs = options.timeoutMs ?? DEFAULT_MACRO_TIMEOUT_MS;
    const maxTextPerOp = options.maxTextPerOp ?? MAX_MACRO_TEXT_PER_OP;
    const maxTotalInsertedChars = options.maxTotalInsertedChars ?? MAX_MACRO_TOTAL_INSERTED_CHARS;

    // 1. 純粋なコマンド列なら eval / Function なしで安全に実行
    const safeOps = parseSafeCommandMacro(scriptText);
    if (safeOps !== null) {
      const validated = validateMacroOps(safeOps, maxOps, maxTextPerOp, maxTotalInsertedChars);
      try {
        replayMacroOps(validated, context);
      } finally {
        context.onSetDrawSwitch?.(true);
      }
      return;
    }

    // 2. 任意 JS 構文を含む場合は隔離サンドボックス（opaque-origin iframe + CSP + Worker）で実行
    const normalizedScript = MacroEngine.normalizeMacroScript(scriptText);
    const ops = await MacroEngine.executeInIsolatedSandbox(
      normalizedScript,
      context,
      timeoutMs,
      maxOps,
      maxTextPerOp,
      maxTotalInsertedChars
    );
    const validated = validateMacroOps(ops, maxOps, maxTextPerOp, maxTotalInsertedChars);
    try {
      replayMacroOps(validated, context);
    } finally {
      context.onSetDrawSwitch?.(true);
    }
  }

  /**
   * スクリプトがコマンド列のみか、任意 JavaScript 構文を含むかを判定
   */
  public static isCommandOnlyMacro(scriptText: string): boolean {
    return parseSafeCommandMacro(scriptText) !== null;
  }

  private static createSnapshot(context: MacroContext) {
    const lineCount = context.buffer.getLineCount();
    const lines: string[] = [];
    const lineEndings: LineEnding[] = [];
    for (let i = 0; i < lineCount; i++) {
      lines.push(context.buffer.getLine(i));
      if (i < lineCount - 1) {
        lineEndings.push(context.buffer.getLineEnding(i));
      }
    }
    return {
      lines,
      lineEndings,
      cursor: { ...context.cursor },
      selection: context.selection
        ? {
            start: { ...context.selection.start },
            end: { ...context.selection.end },
            isBoxSelect: context.selection.isBoxSelect,
            ...(context.selection.boxStartCol !== undefined ? { boxStartCol: context.selection.boxStartCol } : {}),
            ...(context.selection.boxEndCol !== undefined ? { boxEndCol: context.selection.boxEndCol } : {}),
          }
        : null,
      bookmarks: context.bookmarkManager.getBookmarkedLines(),
      fileName: context.fileName || '',
      saveFileName: context.saveFileName || '',
      encoding: context.encoding || 'Shift_JIS',
      lineEnding: context.lineEnding || 'CRLF',
      tabSize: context.tabSize || 4,
      viewLines: context.viewLines ?? 0,
      viewColumns: context.viewColumns ?? 0,
      viewTop: context.viewTop ?? 0,
      wrapColumn: context.wrapColumn ?? 0,
      typeExtensions: context.typeExtensions ?? '',
      isShownStatus: Boolean(context.isShownStatus),
      insertSpacesForTab: Boolean(context.insertSpacesForTab),
      modifiedLines: (() => {
        const out: number[] = [];
        const cnt = context.buffer.getLineCount();
        for (let i = 0; i < cnt; i++) {
          if (context.buffer.isLineModified(i)) out.push(i);
        }
        return out;
      })(),
      macroCookies: context.macroCookies ?? { window: {}, document: {} },
      clipboardText: context.clipboardText || '',
    };
  }

  private static executeInIsolatedSandbox(
    normalizedScript: string,
    context: MacroContext,
    timeoutMs: number,
    maxOps: number,
    maxTextPerOp: number,
    maxTotalInsertedChars: number
  ): Promise<unknown> {
    if (typeof document === 'undefined' || typeof window === 'undefined') {
      throw new Error(
        'JavaScript 構文を含むマクロの実行にはブラウザの隔離サンドボックス環境（iframe + Web Worker）が必要です。'
      );
    }

    const snapshot = MacroEngine.createSnapshot(context);
    const token =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `macro-${Date.now()}-${Math.random().toString(36).slice(2)}`;

    return new Promise((resolve, reject) => {
      const sabSupported =
        typeof SharedArrayBuffer !== 'undefined' &&
        (globalThis as { crossOriginIsolated?: boolean }).crossOriginIsolated === true;
      const dialogSab = sabSupported ? new SharedArrayBuffer(MACRO_DIALOG_SAB_BYTES) : null;
      const dialogView = dialogSab ? new Int32Array(dialogSab, 0, 3) : null;
      const dialogBytes = dialogSab ? new Uint8Array(dialogSab, 12) : null;
      let dialogCount = 0;
      let timer: ReturnType<typeof setTimeout> | null = null;
      let dialogTimer: ReturnType<typeof setTimeout> | null = null;

      const iframe = document.createElement('iframe');
      // allow-same-origin を意図的に付与せず opaque (null) origin に隔離する
      iframe.setAttribute('sandbox', 'allow-scripts');
      iframe.style.display = 'none';
      iframe.setAttribute('aria-hidden', 'true');

      let settled = false;
      const cleanup = () => {
        window.removeEventListener('message', onMessage);
        if (timer !== null) {
          clearTimeout(timer);
          timer = null;
        }
        if (dialogTimer !== null) {
          clearTimeout(dialogTimer);
          dialogTimer = null;
        }
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
      };

      const finishResolve = (ops: unknown) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(ops);
      };

      const finishReject = (err: Error) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(err);
      };

      const armExecTimeout = () => {
        if (timer !== null) clearTimeout(timer);
        timer = setTimeout(() => {
          try {
            iframe.contentWindow?.postMessage({ token, kind: 'abort' }, '*');
          } catch {
            // ignore
          }
          finishReject(
            new Error(`マクロの実行がタイムアウトしました（${Math.round(timeoutMs / 1000)}秒）。無限ループ等の可能性があります。`)
          );
        }, timeoutMs);
      };
      armExecTimeout();

      const onMessage = (ev: MessageEvent) => {
        if (ev.source !== iframe.contentWindow) return;
        const data = ev.data;
        if (!data || data.token !== token) return;

        if (data.kind === 'ready') {
          iframe.contentWindow?.postMessage(
            {
              token,
              kind: 'run',
              script: normalizedScript,
              snapshot,
              maxOps,
              maxTextPerOp,
              maxTotalInsertedChars,
              dialogSab,
              dialogWaitMs: DEFAULT_MACRO_DIALOG_WAIT_MS,
            },
            '*'
          );
          return;
        }

        if (
          (data.kind === 'dialog_yesno' ||
            data.kind === 'dialog_okcancel' ||
            data.kind === 'dialog_input' ||
            data.kind === 'dialog_menu' ||
            data.kind === 'dialog_path') &&
          dialogView &&
          dialogBytes
        ) {
          dialogCount += 1;
          if (dialogCount > MAX_MACRO_DIALOGS_PER_RUN) {
            try {
              iframe.contentWindow?.postMessage({ token, kind: 'abort' }, '*');
            } catch {
              // ignore
            }
            finishReject(new Error(`マクロ内のダイアログ表示回数が上限（${MAX_MACRO_DIALOGS_PER_RUN}回）を超えました。`));
            return;
          }
          // ダイアログ待ちの間は 5 秒の実行タイムアウトを一時停止し、別途 2 分の待ち上限を設ける
          if (timer !== null) {
            clearTimeout(timer);
            timer = null;
          }
          let dialogDone = false;
          const wakeWorker = (code: number, byteLen: number = 0) => {
            if (dialogDone || settled) return;
            dialogDone = true;
            if (dialogTimer !== null) {
              clearTimeout(dialogTimer);
              dialogTimer = null;
            }
            Atomics.store(dialogView, 2, byteLen);
            Atomics.store(dialogView, 1, code);
            Atomics.store(dialogView, 0, 1);
            Atomics.notify(dialogView, 0, 1);
            armExecTimeout();
          };

          if (data.kind === 'dialog_yesno') {
            dialogTimer = setTimeout(() => wakeWorker(MACRO_DIALOG_NO), DEFAULT_MACRO_DIALOG_WAIT_MS);
            const askFn = context.onYesNoBox;
            Promise.resolve(
              askFn
                ? askFn(String(data.message ?? ''))
                : (typeof window.confirm === 'function' ? window.confirm(String(data.message ?? '')) : false)
            ).then(
              (yes) => wakeWorker(yes ? MACRO_DIALOG_YES : MACRO_DIALOG_NO),
              () => wakeWorker(MACRO_DIALOG_NO)
            );
            return;
          }

          if (data.kind === 'dialog_okcancel') {
            dialogTimer = setTimeout(() => wakeWorker(MACRO_DIALOG_CANCEL), DEFAULT_MACRO_DIALOG_WAIT_MS);
            const askFn = context.onOkCancelBox;
            Promise.resolve(
              askFn
                ? askFn(String(data.message ?? ''))
                : (typeof window.confirm === 'function' ? window.confirm(String(data.message ?? '')) : false)
            ).then(
              (ok) => wakeWorker(ok ? MACRO_DIALOG_OK : MACRO_DIALOG_CANCEL),
              () => wakeWorker(MACRO_DIALOG_CANCEL)
            );
            return;
          }

          if (data.kind === 'dialog_input') {
            dialogTimer = setTimeout(() => wakeWorker(0, 0), DEFAULT_MACRO_DIALOG_WAIT_MS);
            const msg = String(data.message ?? '');
            const def = String(data.defaultValue ?? '');
            const maxLen = Math.max(1, Math.min(4096, Number(data.maxLen) || 1024));
            const askFn = context.onInputBox;
            Promise.resolve(
              askFn
                ? askFn(msg, def, maxLen)
                : (typeof window.prompt === 'function' ? window.prompt(msg, def) : null)
            ).then(
              (val) => {
                if (val === null || val === undefined) {
                  wakeWorker(0, 0);
                  return;
                }
                const truncatedChars = Array.from(String(val)).slice(0, maxLen).join('');
                const encoder = new TextEncoder();
                let encoded = encoder.encode(truncatedChars);
                if (encoded.length > dialogBytes.length) {
                  // 文字境界を壊さず UTF-8 バッファ上限内へ切り詰め
                  const chars = Array.from(truncatedChars);
                  let lo = 0;
                  let hi = chars.length;
                  while (lo < hi) {
                    const mid = Math.ceil((lo + hi) / 2);
                    if (encoder.encode(chars.slice(0, mid).join('')).length <= dialogBytes.length) {
                      lo = mid;
                    } else {
                      hi = mid - 1;
                    }
                  }
                  encoded = encoder.encode(chars.slice(0, lo).join(''));
                }
                dialogBytes.set(encoded);
                wakeWorker(1, encoded.length);
              },
              () => wakeWorker(0, 0)
            );
            return;
          }

          if (data.kind === 'dialog_menu') {
            dialogTimer = setTimeout(() => wakeWorker(0), DEFAULT_MACRO_DIALOG_WAIT_MS);
            const rawParts = String(data.itemsCsv ?? '').split(',');
            let nextIdx = 1;
            const parsedItems = rawParts.map((part) => {
              const trimmed = part.trim();
              if (!trimmed || trimmed === '-') {
                return { label: '', isSeparator: true, index1Based: 0 };
              }
              return { label: trimmed, isSeparator: false, index1Based: nextIdx++ };
            });
            if (!parsedItems.some((it) => !it.isSeparator) || !context.onCreateMenu) {
              wakeWorker(0);
              return;
            }
            Promise.resolve(context.onCreateMenu(Number(data.posFlag) || 0, parsedItems)).then(
              (selIdx) => wakeWorker(Number.isInteger(selIdx) && selIdx > 0 ? selIdx : 0),
              () => wakeWorker(0)
            );
            return;
          }

          if (data.kind === 'dialog_path') {
            dialogTimer = setTimeout(() => wakeWorker(0, 0), DEFAULT_MACRO_DIALOG_WAIT_MS);
            const kind = data.dialogKind === 'save' ? 'save' : data.dialogKind === 'folder' ? 'folder' : 'open';
            const defVal = String(data.defaultValue ?? '');
            const filter = String(data.filter ?? '');
            if (!context.onPathDialog) {
              wakeWorker(0, 0);
              return;
            }
            Promise.resolve(context.onPathDialog(kind, defVal, filter)).then(
              (name) => {
                if (name === null || name === undefined || name === '') {
                  wakeWorker(0, 0);
                  return;
                }
                const encoder = new TextEncoder();
                let encoded = encoder.encode(String(name));
                if (encoded.length > dialogBytes.length) {
                  const chars = Array.from(String(name));
                  let lo = 0;
                  let hi = chars.length;
                  while (lo < hi) {
                    const mid = Math.ceil((lo + hi) / 2);
                    if (encoder.encode(chars.slice(0, mid).join('')).length <= dialogBytes.length) {
                      lo = mid;
                    } else {
                      hi = mid - 1;
                    }
                  }
                  encoded = encoder.encode(chars.slice(0, lo).join(''));
                }
                dialogBytes.set(encoded);
                wakeWorker(1, encoded.length);
              },
              () => wakeWorker(0, 0)
            );
            return;
          }
        }

        if (data.ok) {
          finishResolve(data.ops);
        } else {
          finishReject(new Error(data.error || 'マクロ実行中にエラーが発生しました。'));
        }
      };

      window.addEventListener('message', onMessage);
      iframe.srcdoc = buildMacroSandboxIframeHtml(token);
      document.body.appendChild(iframe);
    });
  }

  /**
   * サクラエディタの .mac 形式の記述を JavaScript 形式に変換
   */
  public static normalizeMacroScript(script: string): string {
    const clean = script.replace(/^\uFEFF/, '');
    const lines = clean.split(/\r\n|\r|\n/);
    const convertedLines: string[] = [];
    let inTemplateLiteral = false;

    for (const rawLine of lines) {
      if (!inTemplateLiteral) {
        const leadingMatch = rawLine.match(/^(\s*)S_([a-zA-Z0-9_]+)\((.*)\);?\s*$/);
        if (leadingMatch) {
          const indent = leadingMatch[1];
          const cmd = leadingMatch[2];
          const args = leadingMatch[3];
          convertedLines.push(`${indent}Editor.${cmd}(${args});`);
        } else {
          convertedLines.push(rawLine);
        }
      } else {
        convertedLines.push(rawLine);
      }

      // 簡易バッククォート追跡（複数行テンプレートリテラル内の行を誤変換しない）
      let escaped = false;
      for (let i = 0; i < rawLine.length; i++) {
        const ch = rawLine[i];
        if (escaped) {
          escaped = false;
          continue;
        }
        if (ch === '\\') {
          escaped = true;
          continue;
        }
        if (ch === '`') {
          inTemplateLiteral = !inTemplateLiteral;
        }
      }
    }

    return convertedLines.join('\n');
  }
}


