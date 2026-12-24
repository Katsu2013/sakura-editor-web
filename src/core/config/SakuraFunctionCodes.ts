/**
 * 本家サクラエディタ 32bit Ver. 2.4.3.7173 の EFunctionCode (機能番号・マクロ名・F_* 識別子) および
 * Win32 仮想キーコード (VK_*) の双方向マッピングテーブル
 */

export interface SakuraFunctionEntry {
  webId: string;
  code: number;       // 本家 EFunctionCode 数値 (例: 30101 = F_FILENEW)
  enumName: string;   // 例: 'F_FILENEW'
  macroName: string;  // 例: 'FileNew' (.key ファイル Ver2 の機能名)
  defaultLabel: string;
}

export const SAKURA_FUNCTION_TABLE: ReadonlyArray<SakuraFunctionEntry> = [
  // ファイル操作系 (301xx)
  { webId: 'new', code: 30101, enumName: 'F_FILENEW', macroName: 'FileNew', defaultLabel: '新規作成(N)' },
  { webId: 'new-win', code: 30110, enumName: 'F_FILENEW_NEWWINDOW', macroName: 'FileNewNewWindow', defaultLabel: '新規ウインドウを開く(M)' },
  { webId: 'open', code: 30102, enumName: 'F_FILEOPEN', macroName: 'FileOpen', defaultLabel: '開く(O)...' },
  { webId: 'save', code: 30103, enumName: 'F_FILESAVE', macroName: 'FileSave', defaultLabel: '上書き保存(S)' },
  { webId: 'save-as', code: 30104, enumName: 'F_FILESAVEAS_DIALOG', macroName: 'FileSaveAsDialog', defaultLabel: '名前を付けて保存(A)...' },
  { webId: 'save-all', code: 30117, enumName: 'F_FILESAVEALL', macroName: 'FileSaveAll', defaultLabel: 'すべて上書き保存(Z)' },
  { webId: 'close', code: 30105, enumName: 'F_FILECLOSE', macroName: 'FileClose', defaultLabel: '閉じる(C)' },
  { webId: 'print', code: 30107, enumName: 'F_PRINT', macroName: 'Print', defaultLabel: '印刷(P)...' },
  { webId: 'print-prev', code: 30108, enumName: 'F_PRINT_PREVIEW', macroName: 'PrintPreview', defaultLabel: '印刷プレビュー(V)' },
  { webId: 'print-setup', code: 30109, enumName: 'F_PRINT_PAGESETUP', macroName: 'PrintPageSetup', defaultLabel: '印刷ページ設定(U)...' },
  { webId: 'prop', code: 30112, enumName: 'F_PROPERTY_FILE', macroName: 'PropertyFile', defaultLabel: 'ファイルのプロパティ(T)' },
  { webId: 'browse', code: 30116, enumName: 'F_BROWSE', macroName: 'Browse', defaultLabel: 'ブラウズ(B)' },
  { webId: 'exit-app', code: 30113, enumName: 'F_EXITALL', macroName: 'ExitAll', defaultLabel: 'サクラエディタの全終了(X)' },

  // 編集操作系 (302xx)
  { webId: 'undo', code: 30201, enumName: 'F_UNDO', macroName: 'Undo', defaultLabel: '元に戻す(U)' },
  { webId: 'redo', code: 30202, enumName: 'F_REDO', macroName: 'Redo', defaultLabel: 'やり直し(R)' },
  { webId: 'del', code: 30204, enumName: 'F_DELETE', macroName: 'Delete', defaultLabel: '削除(D)' },
  { webId: 'cut', code: 30211, enumName: 'F_CUT', macroName: 'Cut', defaultLabel: '切り取り(T)' },
  { webId: 'copy', code: 30212, enumName: 'F_COPY', macroName: 'Copy', defaultLabel: 'コピー(C)' },
  { webId: 'paste', code: 30213, enumName: 'F_PASTE', macroName: 'Paste', defaultLabel: '貼り付け(P)' },
  { webId: 'select-all', code: 30216, enumName: 'F_SELECTALL', macroName: 'SelectAll', defaultLabel: 'すべて選択(A)' },
  { webId: 'dup-line', code: 30256, enumName: 'F_DUPLICATELINE', macroName: 'DuplicateLine', defaultLabel: '行の二重化' },
  { webId: 'sort-asc', code: 30260, enumName: 'F_SORT_ASC', macroName: 'SortAsc', defaultLabel: '行の昇順ソート' },
  { webId: 'sort-desc', code: 30261, enumName: 'F_SORT_DESC', macroName: 'SortDesc', defaultLabel: '行の降順ソート' },
  { webId: 'ins-datetime', code: 30270, enumName: 'F_INS_DATE', macroName: 'InsertDate', defaultLabel: '現在日時を挿入' },
  { webId: 'ins-num', code: 30272, enumName: 'F_INS_SEQNUM', macroName: 'InsertSeqNum', defaultLabel: '連番挿入' },
  { webId: 'ins-quote', code: 30273, enumName: 'F_ADDTAIL_W', macroName: 'AddQuote', defaultLabel: '引用符を付加' },

  // 変換系 (306xx)
  { webId: 'to-lower', code: 30601, enumName: 'F_TOLOWER', macroName: 'ToLower', defaultLabel: '小文字に変換(L)' },
  { webId: 'to-upper', code: 30602, enumName: 'F_TOUPPER', macroName: 'ToUpper', defaultLabel: '大文字に変換(U)' },
  { webId: 'to-half', code: 30603, enumName: 'F_TOHANKAKU', macroName: 'ToHankaku', defaultLabel: '全角→半角(F)' },
  { webId: 'to-hira', code: 30606, enumName: 'F_TOZENHIRA', macroName: 'ToZenkakuHira', defaultLabel: '半角カタカナ→全角ひらがな(H)' },
  { webId: 'to-kana', code: 30607, enumName: 'F_TOZENKATA', macroName: 'ToZenkakuKata', defaultLabel: '半角カタカナ→全角カタカナ(K)' },
  { webId: 'tab-to-space', code: 30610, enumName: 'F_TABTOSPACE', macroName: 'TABToSPACE', defaultLabel: 'TAB→空白(S)' },
  { webId: 'space-to-tab', code: 30611, enumName: 'F_SPACETOTAB', macroName: 'SPACEToTAB', defaultLabel: '空白→TAB(T)' },

  // 検索・移動系 (307xx)
  { webId: 'find', code: 30701, enumName: 'F_SEARCH_DIALOG', macroName: 'SearchDialog', defaultLabel: '検索(F)...' },
  { webId: 'find-next', code: 30702, enumName: 'F_SEARCH_NEXT', macroName: 'SearchNext', defaultLabel: '次を検索(N)' },
  { webId: 'find-prev', code: 30703, enumName: 'F_SEARCH_PREV', macroName: 'SearchPrev', defaultLabel: '前を検索(P)' },
  { webId: 'replace', code: 30704, enumName: 'F_REPLACE_DIALOG', macroName: 'ReplaceDialog', defaultLabel: '置換(R)...' },
  { webId: 'search-clear', code: 30705, enumName: 'F_SEARCH_CLEARMARK', macroName: 'SearchClearMark', defaultLabel: '検索マークの切替え(C)' },
  { webId: 'grep', code: 30706, enumName: 'F_GREP_DIALOG', macroName: 'GrepDialog', defaultLabel: 'Grep(G)...' },
  { webId: 'jump', code: 30707, enumName: 'F_JUMP_DIALOG', macroName: 'JumpDialog', defaultLabel: '指定行へジャンプ(J)...' },
  { webId: 'outline', code: 30708, enumName: 'F_OUTLINE', macroName: 'Outline', defaultLabel: 'アウトライン解析(L)...' },
  { webId: 'diff', code: 30709, enumName: 'F_DIFF_DIALOG', macroName: 'DiffDialog', defaultLabel: 'DIFF差分表示(D)...' },
  { webId: 'bookmark-toggle', code: 30710, enumName: 'F_BOOKMARK_SET', macroName: 'BookmarkSet', defaultLabel: 'ブックマーク設定・解除(M)' },
  { webId: 'bookmark-next', code: 30711, enumName: 'F_BOOKMARK_NEXT', macroName: 'BookmarkNext', defaultLabel: '次のブックマーク(A)' },
  { webId: 'bookmark-prev', code: 30712, enumName: 'F_BOOKMARK_PREV', macroName: 'BookmarkPrev', defaultLabel: '前のブックマーク(Z)' },
  { webId: 'bookmark-clear', code: 30713, enumName: 'F_BOOKMARK_RESET', macroName: 'BookmarkReset', defaultLabel: 'ブックマークの全解除(X)' },
  { webId: 'bracket-pair', code: 30715, enumName: 'F_BRACKETPAIR', macroName: 'BracketPair', defaultLabel: '対括弧の検索(B)' },

  // 設定・ウィンドウ系 (308xx / 309xx / 310xx)
  { webId: 'type-list', code: 30801, enumName: 'F_TYPE_LIST', macroName: 'TypeList', defaultLabel: 'タイプ別設定一覧(L)...' },
  { webId: 'type-setting', code: 30802, enumName: 'F_OPTION_TYPE', macroName: 'OptionType', defaultLabel: 'タイプ別設定(Y)...' },
  { webId: 'common-setting', code: 30803, enumName: 'F_OPTION', macroName: 'OptionCommon', defaultLabel: '共通設定(C)...' },
  { webId: 'font-setting', code: 30804, enumName: 'F_FONT', macroName: 'SelectFont', defaultLabel: 'フォント設定(F)...' },
  { webId: 'wrap-toggle', code: 30805, enumName: 'F_WRAPWINDOWWIDTH', macroName: 'WrapWindowWidth', defaultLabel: '現在のウィンドウ幅で折り返し(W)' },
  { webId: 'macro-rec', code: 30901, enumName: 'F_RECKEYMACRO', macroName: 'RecKeyMacro', defaultLabel: 'キーマクロの記録開始/終了(R)' },
  { webId: 'macro-exec', code: 30903, enumName: 'F_EXECKEYMACRO', macroName: 'ExecKeyMacro', defaultLabel: 'キーマクロの実行(E)' },
  { webId: 'macro-dialog', code: 30904, enumName: 'F_LOADKEYMACRO', macroName: 'LoadKeyMacro', defaultLabel: 'キーマクロの読み込み(L)...' },
  { webId: 'split-v', code: 31004, enumName: 'F_SPLIT_V', macroName: 'SplitWinV', defaultLabel: '上下に分割(H)' },
  { webId: 'split-h', code: 31005, enumName: 'F_SPLIT_H', macroName: 'SplitWinH', defaultLabel: '左右に分割(V)' },
  { webId: 'split-vh', code: 31006, enumName: 'F_SPLIT_VH', macroName: 'SplitWinVH', defaultLabel: '縦横に分割(T)' },
  { webId: 'next-tab', code: 31002, enumName: 'F_NEXTWINDOW', macroName: 'NextWindow', defaultLabel: '次のウィンドウ(N)' },
  { webId: 'prev-tab', code: 31003, enumName: 'F_PREVWINDOW', macroName: 'PrevWindow', defaultLabel: '前のウィンドウ(P)' },
];

const BY_WEB_ID = new Map<string, SakuraFunctionEntry>();
const BY_CODE = new Map<number, SakuraFunctionEntry>();
const BY_ENUM_UPPER = new Map<string, SakuraFunctionEntry>();
const BY_MACRO_LOWER = new Map<string, SakuraFunctionEntry>();

for (const entry of SAKURA_FUNCTION_TABLE) {
  BY_WEB_ID.set(entry.webId.toLowerCase(), entry);
  BY_CODE.set(entry.code, entry);
  BY_ENUM_UPPER.set(entry.enumName.toUpperCase(), entry);
  BY_MACRO_LOWER.set(entry.macroName.toLowerCase(), entry);
}

export function webIdToSakuraEntry(webId: string): SakuraFunctionEntry | undefined {
  return BY_WEB_ID.get((webId || '').trim().toLowerCase());
}

export function sakuraTokenToWebEntry(token: string | number): SakuraFunctionEntry | undefined {
  if (typeof token === 'number') {
    return BY_CODE.get(token);
  }
  const trimmed = (token || '').trim();
  if (!trimmed || trimmed === '0') return undefined;
  if (/^\d+$/.test(trimmed)) {
    return BY_CODE.get(parseInt(trimmed, 10));
  }
  const byEnum = BY_ENUM_UPPER.get(trimmed.toUpperCase());
  if (byEnum) return byEnum;
  const byMacro = BY_MACRO_LOWER.get(trimmed.toLowerCase());
  if (byMacro) return byMacro;
  return BY_WEB_ID.get(trimmed.toLowerCase());
}

/**
 * メニューラベルからアクセスキー1文字を抽出 (例: "ファイル(F)" -> "F", "&File" -> "F")
 */
export function extractMenuAccessKey(label: string): string {
  const paren = label.match(/\(([A-Za-z0-9])\)/);
  if (paren) return paren[1].toUpperCase();
  const amp = label.match(/&([A-Za-z0-9])/);
  if (amp) return amp[1].toUpperCase();
  return '';
}

/**
 * Win32 仮想キーコード <-> キー名称マッピング (.key ファイル Ver2 用)
 */
const VK_NAME_TO_CODE: Record<string, number> = {
  BACKSPACE: 0x0008,
  BKSP: 0x0008,
  TAB: 0x0009,
  ENTER: 0x000d,
  RETURN: 0x000d,
  ESC: 0x001b,
  ESCAPE: 0x001b,
  SPACE: 0x0020,
  PAGEUP: 0x0021,
  PGUP: 0x0021,
  PAGEDOWN: 0x0022,
  PGDN: 0x0022,
  END: 0x0023,
  HOME: 0x0024,
  LEFT: 0x0025,
  UP: 0x0026,
  RIGHT: 0x0027,
  DOWN: 0x0028,
  INSERT: 0x002d,
  INS: 0x002d,
  DELETE: 0x002e,
  DEL: 0x002e,
  F1: 0x0070, F2: 0x0071, F3: 0x0072, F4: 0x0073,
  F5: 0x0074, F6: 0x0075, F7: 0x0076, F8: 0x0077,
  F9: 0x0078, F10: 0x0079, F11: 0x007a, F12: 0x007b,
  ';': 0x00bb, '=': 0x00bd, ',': 0x00bc, '-': 0x00bd, '.': 0x00be, '/': 0x00bf,
  '[': 0x00db, '\\': 0x00dc, ']': 0x00dd,
};

const VK_CODE_TO_LABEL: Record<number, string> = {
  0x0008: 'BkSp',
  0x0009: 'Tab',
  0x000d: 'Enter',
  0x001b: 'Esc',
  0x0020: 'Space',
  0x0021: 'PgUp',
  0x0022: 'PgDn',
  0x0023: 'End',
  0x0024: 'Home',
  0x0025: 'Left',
  0x0026: 'Up',
  0x0027: 'Right',
  0x0028: 'Down',
  0x002d: 'Ins',
  0x002e: 'Del',
  0x0070: 'F1', 0x0071: 'F2', 0x0072: 'F3', 0x0073: 'F4',
  0x0074: 'F5', 0x0075: 'F6', 0x0076: 'F7', 0x0077: 'F8',
  0x0078: 'F9', 0x0079: 'F10', 0x007a: 'F11', 0x007b: 'F12',
};

export interface ParsedShortcut {
  vkCode: number;
  keyLabel: string;
  /** 本家 Ver2 の 8 修飾スロット index: bit0=Shift(1), bit1=Ctrl(2), bit2=Alt(4) -> 0..7 */
  modIndex: number;
}

export function parseShortcutToSakuraVk(shortcut: string): ParsedShortcut | null {
  const parts = (shortcut || '')
    .split('+')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return null;

  let shift = false;
  let ctrl = false;
  let alt = false;
  let keyToken = '';

  for (const part of parts) {
    const up = part.toUpperCase();
    if (up === 'SHIFT') shift = true;
    else if (up === 'CTRL' || up === 'CONTROL') ctrl = true;
    else if (up === 'ALT') alt = true;
    else keyToken = part;
  }

  if (!keyToken) return null;
  const upKey = keyToken.toUpperCase();

  let vkCode: number | undefined;
  let keyLabel = keyToken;

  if (upKey.length === 1 && /^[A-Z0-9]$/.test(upKey)) {
    vkCode = upKey.charCodeAt(0);
    keyLabel = upKey;
  } else if (VK_NAME_TO_CODE[upKey] !== undefined) {
    vkCode = VK_NAME_TO_CODE[upKey];
    keyLabel = VK_CODE_TO_LABEL[vkCode] || keyToken;
  }

  if (vkCode === undefined) return null;
  const modIndex = (shift ? 1 : 0) | (ctrl ? 2 : 0) | (alt ? 4 : 0);
  return { vkCode, keyLabel, modIndex };
}

export function sakuraVkToShortcutString(vkCode: number, modIndex: number, fallbackLabel?: string): string | null {
  let keyName: string | undefined;
  if ((vkCode >= 0x30 && vkCode <= 0x39) || (vkCode >= 0x41 && vkCode <= 0x5a)) {
    keyName = String.fromCharCode(vkCode);
  } else {
    keyName = VK_CODE_TO_LABEL[vkCode] || (fallbackLabel && fallbackLabel.trim() ? fallbackLabel.trim() : undefined);
  }
  if (!keyName) return null;

  const mods: string[] = [];
  if (modIndex & 1) mods.push('Shift');
  if (modIndex & 2) mods.push('Ctrl');
  if (modIndex & 4) mods.push('Alt');
  mods.push(keyName);
  return mods.join('+');
}
