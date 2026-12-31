/**
 * src/core/config/CommandList.ts、src/App.tsx の handleExecuteCommand、
 * src/core/config/SakuraFunctionCodes.ts、および本家 v2.4.3 Funccode_x.hsrc を突合し、
 * docs/command-compatibility.md を機械生成するスクリプト。
 *
 * 使い方:
 *   node scripts/gen_command_doc.js <path/to/Funccode_x.hsrc>
 * または環境変数:
 *   SAKURA_FUNCCODE_HSRC=<path/to/Funccode_x.hsrc> node scripts/gen_command_doc.js
 */
import fs from 'node:fs';
import path from 'node:path';

const hsrcPath = process.argv[2] || process.env.SAKURA_FUNCCODE_HSRC;
if (!hsrcPath || !fs.existsSync(hsrcPath)) {
  console.error('Usage: node scripts/gen_command_doc.js <path/to/Funccode_x.hsrc>');
  console.error('Or set SAKURA_FUNCCODE_HSRC environment variable.');
  process.exit(1);
}

const repoRoot = process.cwd();
const cmdListSrc = fs.readFileSync(path.join(repoRoot, 'src/core/config/CommandList.ts'), 'utf8');
const appSrc = fs.readFileSync(path.join(repoRoot, 'src/App.tsx'), 'utf8');
const sfcSrc = fs.readFileSync(path.join(repoRoot, 'src/core/config/SakuraFunctionCodes.ts'), 'utf8');
const hsrc = fs.readFileSync(hsrcPath, 'utf8');

// 1. ALL_COMMANDS の抽出
const commandItems = [];
const itemRe = /\{\s*id:\s*'([^']+)'\s*,\s*category:\s*'([^']+)'\s*,\s*name:\s*'([^']+)'/g;
let m;
while ((m = itemRe.exec(cmdListSrc)) !== null) {
  commandItems.push({ id: m[1], category: m[2], name: m[3] });
}
const allCmdSet = new Set(commandItems.map((c) => c.id));

// 2. handleExecuteCommand の case グループ抽出（別名統合）
const startIdx = appSrc.indexOf('const handleExecuteCommand = (cmdId: string) => {');
const endIdx = appSrc.indexOf('default:', startIdx);
const bodyLines = appSrc.slice(startIdx, endIdx).split(/\r?\n/);
const groups = [];
let curAliases = [];
for (const line of bodyLines) {
  const cm = line.match(/^\s*case\s+'([^']+)':\s*(.*)$/);
  if (cm) {
    curAliases.push(cm[1]);
    if (cm[2].trim()) {
      groups.push(curAliases);
      curAliases = [];
    }
  } else if (curAliases.length > 0 && /break;|return;/.test(line)) {
    groups.push(curAliases);
    curAliases = [];
  }
}
const totalLabels = groups.reduce((acc, g) => acc + g.length, 0);
const aliasSet = new Set(groups.flat());

// 3. Funccode_x.hsrc (30000..32767) の正確な機能コード集計
const RANGE_MARKERS = new Set([
  'F_MENU_FIRST',
  'F_WHEEL_FIRST',
  'F_WHEEL_LAST',
  'F_USERMACRO_0',
  'F_CUSTMENU_BASE',
]);

const officialAllDefs = []; // 非コメントの 30000..32767 全定義（マーカー含む）
const commentedOutDefs = []; // //F_* = 3xxxx (30000..32767)
const over32767Defs = []; // 32768..32999（旧正規表現で混入していた間接呼び出し域）

for (const line of hsrc.split(/\r?\n/)) {
  const cm = line.match(/^\s*\/\/\s*(F_[A-Za-z0-9_]+)\s*=\s*(3\d{4})\b/);
  if (cm) {
    const code = Number(cm[2]);
    if (code >= 30000 && code <= 32767) commentedOutDefs.push({ name: cm[1], code });
    continue;
  }
  const mm = line.match(/^\s*(F_[A-Za-z0-9_]+)\s*=\s*(3\d{4})\b([^/]*)(?:\/\/\s*(.*))?$/);
  if (!mm) continue;
  const name = mm[1];
  const code = Number(mm[2]);
  const desc = (mm[4] || '').trim().split(/\t+/)[0].trim();
  if (code >= 30000 && code <= 32767) {
    officialAllDefs.push({ name, code, desc, isMarker: RANGE_MARKERS.has(name) });
  } else if (code >= 32768 && code <= 32999) {
    over32767Defs.push({ name, code, desc });
  }
}

const officialCommands = officialAllDefs.filter((d) => !d.isMarker);
const officialUniqueCodes = new Set(officialAllDefs.map((d) => d.code));
const officialCmdUniqueCodes = new Set(officialCommands.map((d) => d.code));

// 4. SakuraFunctionCodes.ts の正確な機能コード登録数（code が enumName より前にある構造に対応）
const sfcOfficial = new Set();
const sfcWebOnly = new Set();
const sfcRe = /\{\s*webId:\s*'([^']+)'[^}]*code:\s*(\d+)[^}]*enumName:\s*'([^']+)'/g;
while ((m = sfcRe.exec(sfcSrc)) !== null) {
  const code = Number(m[2]);
  const enumName = m[3];
  if (code >= 60000) sfcWebOnly.add(enumName);
  else if (code >= 30000 && code <= 32767) sfcOfficial.add(enumName);
}

// 5. 未実装の本家コマンド（A / B / C1 / C3）分類定義
/** @type {Record<string, { cat: 'A'|'B'|'C1'|'C3', reason: string }>} */
const CLASSIFY = {
  // === ファイル操作系 ===
  F_FILESAVEAS: { cat: 'A', reason: '既存の保存ダイアログ／マクロ保存処理への配線で対応可能' },
  F_FILEOPEN_DROPDOWN: { cat: 'A', reason: '既存の最近使ったファイル一覧 UI と開く処理の配線で対応可能' },
  F_FILE_REOPEN_SJIS: { cat: 'A', reason: '既存の reopen 処理（Shift_JIS 指定）への配線で対応可能' },
  F_FILE_REOPEN_JIS: { cat: 'A', reason: '既存の reopen 処理（ISO-2022-JP 指定）への配線で対応可能' },
  F_FILE_REOPEN_EUC: { cat: 'A', reason: '既存の reopen 処理（EUC-JP 指定）への配線で対応可能' },
  F_FILE_REOPEN_UNICODE: { cat: 'A', reason: '既存の reopen 処理（UTF-16LE 指定）への配線で対応可能' },
  F_FILE_REOPEN_UTF8: { cat: 'A', reason: '既存の reopen 処理（UTF-8 指定）への配線で対応可能' },
  F_FILE_REOPEN_UTF7: { cat: 'C1', reason: 'UTF-7 はブラウザ標準 API / encoding-japanese 非対応（セキュリティ制約）' },
  F_FILE_REOPEN_UNICODEBE: { cat: 'A', reason: '既存の reopen 処理（UTF-16BE 指定）への配線で対応可能' },
  F_FILE_REOPEN_CESU8: { cat: 'A', reason: '既存の reopen 処理（CESU-8 指定）への配線で対応可能' },
  F_FILE_REOPEN_LATIN1: { cat: 'A', reason: '既存の reopen 処理（Latin1 指定）への配線で対応可能' },
  F_FILESAVE_QUIET: { cat: 'C3', reason: '無確認・限定動作の上書き保存は既存のデータ保全方針との整理が必要' },
  F_ACTIVATE_SQLPLUS: { cat: 'C1', reason: '外部デスクトップアプリ（Oracle SQL*Plus）の起動・制御はブラウザ不可' },
  F_PLSQL_COMPILE_ON_SQLPLUS: { cat: 'C1', reason: '外部デスクトップアプリ（Oracle SQL*Plus）連携はブラウザ不可' },
  F_PROFILEMGR: { cat: 'C1', reason: 'Win32 の複数プロファイル管理・プロセス切替はブラウザ SPA では対象外' },
  F_EXITALLEDITORS: { cat: 'A', reason: '既存の全タブ終了処理（exit-all-edit）と重複する別コードのため配線可能' },
  F_OPEN_FOLDER_IN_EXPLORER: { cat: 'C1', reason: 'OS のエクスプローラー起動はブラウザセキュリティ上不可能' },
  F_OPEN_COMMAND_PROMPT: { cat: 'C1', reason: 'OS のコマンドプロンプト起動はブラウザセキュリティ上不可能' },
  F_OPEN_COMMAND_PROMPT_AS_ADMIN: { cat: 'C1', reason: '管理者権限コマンドプロンプト起動はブラウザセキュリティ上不可能' },
  F_OPEN_POWERSHELL: { cat: 'C1', reason: 'OS の PowerShell 起動はブラウザセキュリティ上不可能' },
  F_OPEN_POWERSHELL_AS_ADMIN: { cat: 'C1', reason: '管理者権限 PowerShell 起動はブラウザセキュリティ上不可能' },

  // === 編集系 ===
  F_WCHAR: { cat: 'A', reason: '引数（WCHAR c）必須のため引数なし単体コマンドとしては見送り（マクロ Char で対応済み）' },
  F_IME_CHAR: { cat: 'A', reason: '引数（WORD c）必須のため引数なし単体コマンドとしては見送り（IME 入力経路で処理）' },
  F_WordCut: { cat: 'A', reason: '既存の単語範囲取得と切り取り処理の組合せ配線で対応可能' },
  F_LineCutToStart: { cat: 'A', reason: '既存の行頭までの削除＋コピー処理への配線で対応可能' },
  F_LineDeleteToStart: { cat: 'A', reason: '既存の行頭までの削除処理への配線で対応可能' },
  F_CUT_LINE: { cat: 'A', reason: '既存の行削除＋コピー処理への配線で対応可能' },
  F_INDENT_SPACE: { cat: 'A', reason: '既存のソフトタブ／スペースインデント処理への配線で対応可能' },
  F_UNINDENT_SPACE: { cat: 'A', reason: '既存の逆インデント処理（空白幅基準）への配線で対応可能' },

  // === カーソル移動・スクロール系（MacroEngine / EditorView には既存） ===
  F_UP: { cat: 'A', reason: 'EditorView / MacroEngine に既存のカーソル移動を機能コード表へ配線可能' },
  F_DOWN: { cat: 'A', reason: 'EditorView / MacroEngine に既存のカーソル移動を機能コード表へ配線可能' },
  F_LEFT: { cat: 'A', reason: 'EditorView / MacroEngine に既存のカーソル移動を機能コード表へ配線可能' },
  F_RIGHT: { cat: 'A', reason: 'EditorView / MacroEngine に既存のカーソル移動を機能コード表へ配線可能' },
  F_UP2: { cat: 'A', reason: '既存のカーソル上移動（2行単位）への配線で対応可能' },
  F_DOWN2: { cat: 'A', reason: '既存のカーソル下移動（2行単位）への配線で対応可能' },
  F_WORDLEFT: { cat: 'A', reason: 'EditorView / MacroEngine に既存の単語左移動を配線可能' },
  F_WORDRIGHT: { cat: 'A', reason: 'EditorView / MacroEngine に既存の単語右移動を配線可能' },
  F_HalfPageUp: { cat: 'A', reason: '既存のページ移動処理（半ページ分）への配線で対応可能' },
  F_HalfPageDown: { cat: 'A', reason: '既存のページ移動処理（半ページ分）への配線で対応可能' },
  F_1PageUp: { cat: 'A', reason: 'EditorView / MacroEngine に既存の1ページ移動を配線可能' },
  F_1PageDown: { cat: 'A', reason: 'EditorView / MacroEngine に既存の1ページ移動を配線可能' },
  F_CURLINECENTER: { cat: 'A', reason: 'MacroEngine / EditorView のスクロール要求に既存のため配線可能' },
  F_CURLINETOP: { cat: 'A', reason: 'MacroEngine / EditorView のスクロール要求に既存のため配線可能' },
  F_CURLINEBOTTOM: { cat: 'A', reason: 'MacroEngine / EditorView のスクロール要求に既存のため配線可能' },
  F_JUMPHIST_PREV: { cat: 'A', reason: 'MacroEngine の移動履歴（MoveHistPrev）と既存のため配線可能' },
  F_JUMPHIST_NEXT: { cat: 'A', reason: 'MacroEngine の移動履歴（MoveHistNext）と既存のため配線可能' },
  F_JUMPHIST_SET: { cat: 'A', reason: 'MacroEngine の移動履歴（MoveHistSet）と既存のため配線可能' },
  F_WndScrollDown: { cat: 'A', reason: 'MacroEngine / EditorView のスクロール要求に既存のため配線可能' },
  F_WndScrollUp: { cat: 'A', reason: 'MacroEngine / EditorView のスクロール要求に既存のため配線可能' },
  F_GONEXTPARAGRAPH: { cat: 'A', reason: 'MacroEngine に既存の段落移動（GoNextPara）を配線可能' },
  F_GOPREVPARAGRAPH: { cat: 'A', reason: 'MacroEngine に既存の段落移動（GoPrevPara）を配線可能' },
  F_AUTOSCROLL: { cat: 'B', reason: '中クリック／オートスクロールモードの UI・タイマー制御の実装が必要' },
  F_WHEELUP: { cat: 'A', reason: 'MacroEngine / EditorView のホイールスクロール処理に既存のため配線可能' },
  F_WHEELDOWN: { cat: 'A', reason: 'MacroEngine / EditorView のホイールスクロール処理に既存のため配線可能' },
  F_WHEELLEFT: { cat: 'A', reason: 'MacroEngine / EditorView のホイールスクロール処理に既存のため配線可能' },
  F_WHEELRIGHT: { cat: 'A', reason: 'MacroEngine / EditorView のホイールスクロール処理に既存のため配線可能' },
  F_WHEELPAGEUP: { cat: 'A', reason: 'MacroEngine / EditorView のホイールページ移動に既存のため配線可能' },
  F_WHEELPAGEDOWN: { cat: 'A', reason: 'MacroEngine / EditorView のホイールページ移動に既存のため配線可能' },
  F_WHEELPAGELEFT: { cat: 'A', reason: 'MacroEngine / EditorView のホイールページ移動に既存のため配線可能' },
  F_WHEELPAGERIGHT: { cat: 'A', reason: 'MacroEngine / EditorView のホイールページ移動に既存のため配線可能' },
  F_MODIFYLINE_NEXT: { cat: 'A', reason: 'MacroEngine の変更行移動（GoModifyLineNext）に既存のため配線可能' },
  F_MODIFYLINE_PREV: { cat: 'A', reason: 'MacroEngine の変更行移動（GoModifyLinePrev）に既存のため配線可能' },

  // === 選択系・矩形選択系 ===
  F_BEGIN_SEL: { cat: 'A', reason: 'MacroEngine / EditorView の範囲選択開始処理に既存のため配線可能' },
  F_UP_SEL: { cat: 'A', reason: '既存の選択移動処理（EditorView / MacroEngine）を配線可能' },
  F_DOWN_SEL: { cat: 'A', reason: '既存の選択移動処理（EditorView / MacroEngine）を配線可能' },
  F_LEFT_SEL: { cat: 'A', reason: '既存の選択移動処理（EditorView / MacroEngine）を配線可能' },
  F_RIGHT_SEL: { cat: 'A', reason: '既存の選択移動処理（EditorView / MacroEngine）を配線可能' },
  F_UP2_SEL: { cat: 'A', reason: '既存の選択移動（2行単位）への配線で対応可能' },
  F_DOWN2_SEL: { cat: 'A', reason: '既存の選択移動（2行単位）への配線で対応可能' },
  F_WORDLEFT_SEL: { cat: 'A', reason: '既存の単語左選択移動を機能コード表へ配線可能' },
  F_WORDRIGHT_SEL: { cat: 'A', reason: '既存の単語右選択移動を機能コード表へ配線可能' },
  F_GOLINETOP_SEL: { cat: 'A', reason: '既存の行頭選択移動を機能コード表へ配線可能' },
  F_GOLINEEND_SEL: { cat: 'A', reason: '既存の行末選択移動を機能コード表へ配線可能' },
  F_HalfPageUp_Sel: { cat: 'A', reason: '既存のページ選択移動（半ページ）への配線で対応可能' },
  F_HalfPageDown_Sel: { cat: 'A', reason: '既存のページ選択移動（半ページ）への配線で対応可能' },
  F_1PageUp_Sel: { cat: 'A', reason: '既存の1ページ選択移動を機能コード表へ配線可能' },
  F_1PageDown_Sel: { cat: 'A', reason: '既存の1ページ選択移動を機能コード表へ配線可能' },
  F_GOFILETOP_SEL: { cat: 'A', reason: '既存の先頭選択移動を機能コード表へ配線可能' },
  F_GOFILEEND_SEL: { cat: 'A', reason: '既存の末尾選択移動を機能コード表へ配線可能' },
  F_GONEXTPARAGRAPH_SEL: { cat: 'A', reason: 'MacroEngine の段落選択移動に既存のため配線可能' },
  F_GOPREVPARAGRAPH_SEL: { cat: 'A', reason: 'MacroEngine の段落選択移動に既存のため配線可能' },
  F_MODIFYLINE_NEXT_SEL: { cat: 'A', reason: 'MacroEngine の変更行選択移動に既存のため配線可能' },
  F_MODIFYLINE_PREV_SEL: { cat: 'A', reason: 'MacroEngine の変更行選択移動に既存のため配線可能' },
  F_BEGIN_BOX: { cat: 'A', reason: 'MacroEngine / EditorView の矩形選択開始に既存のため配線可能' },
  F_UP_BOX: { cat: 'A', reason: '既存の矩形選択移動処理を機能コード表へ配線可能' },
  F_DOWN_BOX: { cat: 'A', reason: '既存の矩形選択移動処理を機能コード表へ配線可能' },
  F_LEFT_BOX: { cat: 'A', reason: '既存の矩形選択移動処理を機能コード表へ配線可能' },
  F_RIGHT_BOX: { cat: 'A', reason: '既存の矩形選択移動処理を機能コード表へ配線可能' },
  F_UP2_BOX: { cat: 'A', reason: '既存の矩形選択移動（2行単位）への配線で対応可能' },
  F_DOWN2_BOX: { cat: 'A', reason: '既存の矩形選択移動（2行単位）への配線で対応可能' },
  F_WORDLEFT_BOX: { cat: 'A', reason: '既存の矩形単語左移動への配線で対応可能' },
  F_WORDRIGHT_BOX: { cat: 'A', reason: '既存の矩形単語右移動への配線で対応可能' },
  F_GOLOGICALLINETOP_BOX: { cat: 'A', reason: 'MacroEngine の論理行頭矩形選択移動に既存のため配線可能' },
  F_GOLINETOP_BOX: { cat: 'A', reason: '既存の行頭矩形選択移動への配線で対応可能' },
  F_GOLINEEND_BOX: { cat: 'A', reason: '既存の行末矩形選択移動への配線で対応可能' },
  F_HalfPageUp_BOX: { cat: 'A', reason: '既存の矩形半ページ移動への配線で対応可能' },
  F_HalfPageDown_BOX: { cat: 'A', reason: '既存の矩形半ページ移動への配線で対応可能' },
  F_1PageUp_BOX: { cat: 'A', reason: '既存の矩形1ページ移動への配線で対応可能' },
  F_1PageDown_BOX: { cat: 'A', reason: '既存の矩形1ページ移動への配線で対応可能' },
  F_GOFILETOP_BOX: { cat: 'A', reason: '既存の矩形ファイル先頭移動への配線で対応可能' },
  F_GOFILEEND_BOX: { cat: 'A', reason: '既存の矩形ファイル末尾移動への配線で対応可能' },

  // === クリップボード・挿入系 ===
  F_INSTEXT_W: { cat: 'A', reason: '引数（const WCHAR* text）必須のため引数なし単体コマンドとしては見送り（マクロ InsText で対応済み）' },
  F_COPYLINES: { cat: 'A', reason: 'MacroEngine の CopyLines と既存のため配線可能' },
  F_COPYLINESASPASSAGE: { cat: 'A', reason: 'MacroEngine の CopyLinesAsPassage と既存のため配線可能' },
  F_COPYLINESWITHLINENUMBER: { cat: 'A', reason: 'MacroEngine の CopyLinesWithLineNumber と既存のため配線可能' },
  F_COPY_COLOR_HTML: { cat: 'A', reason: 'MacroEngine の CopyColorHtml と既存のため配線可能' },
  F_COPY_COLOR_HTML_LINENUMBER: { cat: 'A', reason: 'MacroEngine の CopyColorHtmlWithLineNumber と既存のため配線可能' },
  F_COPYPATH: { cat: 'C1', reason: 'ブラウザ仕様上、OS のフルパス文字列を取得できない' },
  F_COPYTAG: { cat: 'C1', reason: 'OS フルパスを取得できないため本家形式のタグ文字列を生成不可' },
  F_COPYFNAME: { cat: 'A', reason: 'MacroEngine の CopyFilename と既存のため配線可能' },
  F_CREATEKEYBINDLIST: { cat: 'A', reason: 'MacroEngine の CopyKeyBindList と既存のため配線可能' },
  F_COPYDIRPATH: { cat: 'C1', reason: 'ブラウザ仕様上、OS の親フォルダパス文字列を取得できない' },
  F_INS_TIME: { cat: 'A', reason: '既存の日時挿入処理（時刻のみ書式）への配線で対応可能' },
  F_CTRL_CODE_DIALOG: { cat: 'B', reason: '制御コード一覧選択ダイアログ UI の新規実装が必要' },
  F_CTRL_CODE: { cat: 'A', reason: '引数（wchar_t code）必須のため引数なし単体コマンドとしては見送り（マクロ CtrlCode で対応済み）' },
  F_INS_FILE_USED_RECENTLY: { cat: 'A', reason: 'MacroEngine 実装済みの履歴挿入処理への配線で対応可能（注記付き代替）' },
  F_INS_FOLDER_USED_RECENTLY: { cat: 'C1', reason: 'ブラウザ仕様上、最近使ったフォルダの OS フルパスを保持・挿入不可' },

  // === 変換系 ===
  F_TOZENKAKUKATA: { cat: 'A', reason: '既存の全角変換ロジック（半角＋ひらがな→全角カタカナ）を配線可能' },
  F_TOZENKAKUHIRA: { cat: 'A', reason: '既存の全角変換ロジック（半角＋カタカナ→全角ひらがな）を配線可能' },
  F_CODECNV_AUTO2SJIS: { cat: 'A', reason: 'MacroEngine の AutoToSJIS（選択範囲限定）と既存のため配線可能' },
  F_CODECNV_EMAIL: { cat: 'A', reason: 'MacroEngine の JIStoSJIS（選択範囲限定）と既存のため配線可能' },
  F_CODECNV_EUC2SJIS: { cat: 'A', reason: 'MacroEngine の EUCtoSJIS（選択範囲限定）と既存のため配線可能' },
  F_CODECNV_UNICODE2SJIS: { cat: 'A', reason: 'MacroEngine の CodeCnvUNICODEtoSJIS と既存のため配線可能' },
  F_CODECNV_UNICODEBE2SJIS: { cat: 'A', reason: 'MacroEngine の CodeCnvUNICODEBEtoSJIS と既存のため配線可能' },
  F_CODECNV_UTF82SJIS: { cat: 'A', reason: 'MacroEngine の UTF8toSJIS（選択範囲限定）と既存のため配線可能' },
  F_CODECNV_UTF72SJIS: { cat: 'C1', reason: 'UTF-7 はブラウザ標準 API / encoding-japanese 非対応（セキュリティ制約）' },
  F_CODECNV_SJIS2JIS: { cat: 'A', reason: 'MacroEngine の SJIStoJIS（選択範囲限定）と既存のため配線可能' },
  F_CODECNV_SJIS2EUC: { cat: 'A', reason: 'MacroEngine の SJIStoEUC（選択範囲限定）と既存のため配線可能' },
  F_CODECNV_SJIS2UTF8: { cat: 'A', reason: 'MacroEngine の SJIStoUTF8（選択範囲限定）と既存のため配線可能' },
  F_CODECNV_SJIS2UTF7: { cat: 'C1', reason: 'UTF-7 はブラウザ標準 API / encoding-japanese 非対応（セキュリティ制約）' },
  F_BASE64DECODE: { cat: 'A', reason: 'MacroEngine の Base64Decode と既存のため配線可能' },
  F_UUDECODE: { cat: 'A', reason: 'MacroEngine の Uudecode と既存のため配線可能' },

  // === 検索・解析・DIFF系 ===
  F_REPLACE: { cat: 'A', reason: '置換文字列状態をダイアログ外に保持していないため単体実行は F_REPLACE_DIALOG と重複し見送り' },
  F_REPLACE_ALL: { cat: 'A', reason: '置換文字列状態をダイアログ外に保持していないため単体実行は F_REPLACE_DIALOG と重複し見送り' },
  F_SEARCH_BOX: { cat: 'B', reason: 'ツールバー検索ボックス UI とフォーカス制御の新規実装が必要' },
  F_GREP: { cat: 'A', reason: '条件引数なし単体実行は F_GREP_DIALOG と重複するため見送り' },
  F_GREP_REPLACE_DLG: { cat: 'A', reason: '既存の GrepDialog（置換モード）への配線で対応可能' },
  F_GREP_REPLACE: { cat: 'A', reason: '条件引数なし単体実行は F_GREP_REPLACE_DLG と重複（無確認複数ファイル置換は不可）し見送り' },
  F_JUMP: { cat: 'A', reason: '行番号引数なし単体実行は F_JUMP_DIALOG と重複するため見送り' },
  F_OUTLINE_TOGGLE: { cat: 'A', reason: '既存のアウトライン表示トグル処理への配線で対応可能' },
  F_TAGJUMP_LIST: { cat: 'B', reason: 'タグファイル候補一覧ダイアログ UI の新規実装が必要' },
  F_DIRECT_TAGJUMP: { cat: 'A', reason: 'MacroEngine の DirectTagJump 処理をコマンド配線可能' },
  F_TAGJUMP_CLOSE: { cat: 'A', reason: 'handleTagJump が成否を返さないため、失敗時に元タブを閉じるリスクを避けて見送り' },
  F_TAGJUMP_KEYWORD: { cat: 'A', reason: 'キーワード引数必須（単体では prompt 代用になる）ため見送り' },
  F_COMPARE: { cat: 'A', reason: '既存の F_DIFF_DIALOG と同じ DiffDialog 起動で重複するため見送り' },
  F_BOOKMARK_VIEW: { cat: 'A', reason: '既存のブックマーク一覧ダイアログへの配線で対応可能' },
  F_DIFF: { cat: 'A', reason: '比較対象ファイル引数必須（単体では F_DIFF_DIALOG と重複）のため見送り' },
  F_ISEARCH_PREV: { cat: 'A', reason: '既存のインクリメンタルサーチ（後方指定）への配線で対応可能' },
  F_ISEARCH_REGEXP_NEXT: { cat: 'B', reason: '正規表現インクリメンタルサーチのモード・UI 実装が必要' },
  F_ISEARCH_REGEXP_PREV: { cat: 'B', reason: '正規表現インクリメンタルサーチ（後方）の実装が必要' },
  F_ISEARCH_MIGEMO_NEXT: { cat: 'C1', reason: 'C/Migemo ネイティブ辞書・DLL はブラウザ単体で再現不可' },
  F_ISEARCH_MIGEMO_PREV: { cat: 'C1', reason: 'C/Migemo ネイティブ辞書・DLL はブラウザ単体で再現不可' },
  F_FUNCLIST_NEXT: { cat: 'A', reason: 'MacroEngine の FuncListNext 処理をコマンド配線可能' },
  F_FUNCLIST_PREV: { cat: 'A', reason: 'MacroEngine の FuncListPrev 処理をコマンド配線可能' },

  // === モード・設定・タブ指定系 ===
  F_CHG_CHARSET: { cat: 'A', reason: '文字コード引数必須（単体では EncodingDialog と重複）のため見送り' },
  F_CHGMOD_EOL_NEL: { cat: 'B', reason: 'NEL（U+0085）改行コードのバッファ・保存・描画対応が必要' },
  F_CHGMOD_EOL_PS: { cat: 'B', reason: 'PS（U+2029）改行コードのバッファ・保存・描画対応が必要' },
  F_CHGMOD_EOL_LS: { cat: 'B', reason: 'LS（U+2028）改行コードのバッファ・保存・描画対応が必要' },
  F_SETFONTSIZE: { cat: 'A', reason: 'サイズ／シフト引数必須のため単体コマンドとしては見送り（マクロ SetFontSize で対応済み）' },
  F_SETFONTSIZEUP: { cat: 'A', reason: '既存のフォントサイズ拡大処理への配線で対応可能' },
  F_SETFONTSIZEDOWN: { cat: 'A', reason: '既存のフォントサイズ縮小処理への配線で対応可能' },
  F_SELECT_COUNT_MODE: { cat: 'B', reason: '選択文字カウント方式（文字数／バイト数等）の切替・ステータス反映が必要' },
  F_TYPE_WINDOW: { cat: 'A', reason: '既存の TypeSettingDialog の該当タブ初期表示配線で対応可能' },
  F_TYPE_SCREEN: { cat: 'A', reason: '既存の TypeSettingDialog の該当タブ初期表示配線で対応可能' },
  F_TYPE_HELPER: { cat: 'A', reason: '既存の TypeSettingDialog の該当タブ初期表示配線で対応可能' },
  F_TYPE_REGEX_KEYWORD: { cat: 'A', reason: '既存の TypeSettingDialog の該当タブ初期表示配線で対応可能' },
  F_TYPE_KEYHELP: { cat: 'A', reason: '既存の TypeSettingDialog の該当タブ初期表示配線で対応可能' },
  F_OPTION_GENERAL: { cat: 'A', reason: '既存の CommonSettingDialog の該当タブ初期表示配線で対応可能' },
  F_OPTION_WINDOW: { cat: 'A', reason: '既存の CommonSettingDialog の該当タブ初期表示配線で対応可能' },
  F_OPTION_EDIT: { cat: 'A', reason: '既存の CommonSettingDialog の該当タブ初期表示配線で対応可能' },
  F_OPTION_FILE: { cat: 'A', reason: '既存の CommonSettingDialog の該当タブ初期表示配線で対応可能' },
  F_OPTION_BACKUP: { cat: 'A', reason: '既存の CommonSettingDialog の該当タブ初期表示配線で対応可能' },
  F_OPTION_FORMAT: { cat: 'A', reason: '既存の CommonSettingDialog の該当タブ初期表示配線で対応可能' },
  F_OPTION_GREP: { cat: 'A', reason: '既存の CommonSettingDialog の該当タブ初期表示配線で対応可能' },
  F_OPTION_KEYBIND: { cat: 'A', reason: '既存の CommonSettingDialog の該当タブ初期表示配線で対応可能' },
  F_OPTION_CUSTMENU: { cat: 'A', reason: '既存の CommonSettingDialog の該当タブ初期表示配線で対応可能' },
  F_OPTION_TOOLBAR: { cat: 'A', reason: '既存の CommonSettingDialog の該当タブ初期表示配線で対応可能' },
  F_OPTION_KEYWORD: { cat: 'A', reason: '既存の CommonSettingDialog の該当タブ初期表示配線で対応可能' },
  F_OPTION_HELPER: { cat: 'A', reason: '既存の CommonSettingDialog の該当タブ初期表示配線で対応可能' },
  F_OPTION_FNAME: { cat: 'A', reason: '既存の CommonSettingDialog の該当タブ初期表示配線で対応可能' },
  F_OPTION_TAB: { cat: 'A', reason: '既存の CommonSettingDialog の該当タブ初期表示配線で対応可能' },
  F_OPTION_STATUSBAR: { cat: 'A', reason: '既存の CommonSettingDialog の該当タブ初期表示配線で対応可能' },
  F_OPTION_PLUGIN: { cat: 'C3', reason: 'ネイティブ DLL プラグイン非対応のためタブ／コマンドの扱い判断が必要' },
  F_OPTION_MAINMENU: { cat: 'A', reason: '既存の CommonSettingDialog の該当タブ初期表示配線で対応可能' },

  // === マクロ・外部コマンド系 ===
  F_EXECMD: { cat: 'C3', reason: '見送り確定: 外部実行（任意 OS シェルコマンド実行）はブラウザ制約とセキュリティのため実装しない' },

  // === ウィンドウ・グループ・タブ系 ===
  F_WINCLOSE: { cat: 'A', reason: '既存のタブを閉じる処理（close）と重複・配線可能' },
  F_CASCADE: { cat: 'C1', reason: '複数 OS ウィンドウの重ねて表示はブラウザ単一タブ SPA では不可' },
  F_TILE_V: { cat: 'C3', reason: 'OS ウィンドウの上下並べ表示は不可（分割表示への読替可否の判断が必要）' },
  F_TILE_H: { cat: 'C3', reason: 'OS ウィンドウの左右並べ表示は不可（分割表示への読替可否の判断が必要）' },
  F_BIND_WINDOW: { cat: 'C1', reason: '複数 OS ウィンドウのグループ化はブラウザ SPA では対象外' },
  F_TOPMOST: { cat: 'C1', reason: 'ウィンドウの常に手前表示（HWND_TOPMOST）はブラウザ権限で不可' },
  F_WINLIST: { cat: 'A', reason: 'タブバーのドロップダウン開閉 ref 配線が未整備のため見送り' },
  F_DLGWINLIST: { cat: 'B', reason: 'ウィンドウ／タブ一覧ダイアログ UI の新規実装が必要' },
  F_MAXIMIZE_V: { cat: 'C1', reason: 'OS ウィンドウの縦方向最大化はブラウザ仕様上不可' },
  F_MINIMIZE_ALL: { cat: 'C1', reason: '全 OS ウィンドウの最小化はブラウザ仕様上不可' },
  F_MAXIMIZE_H: { cat: 'C1', reason: 'OS ウィンドウの横方向最大化はブラウザ仕様上不可' },
  F_WIN_OUTPUT: { cat: 'B', reason: 'マクロ TraceOut 用のアウトプットウィンドウ／ペイン UI の実装が必要' },
  F_GROUPCLOSE: { cat: 'A', reason: 'MacroEngine / App.tsx のグループ終了処理と配線可能' },
  F_NEXTGROUP: { cat: 'C3', reason: 'タブグループ概念の導入要否・次タブ切替への読替判断が必要' },
  F_PREVGROUP: { cat: 'C3', reason: 'タブグループ概念の導入要否・前タブ切替への読替判断が必要' },
  F_TAB_MOVERIGHT: { cat: 'A', reason: '既存のタブ並び替え処理への配線で対応可能' },
  F_TAB_MOVELEFT: { cat: 'A', reason: '既存のタブ並び替え処理への配線で対応可能' },
  F_TAB_SEPARATE: { cat: 'B', reason: '新規タブグループ分離機能のデータモデル・UI 実装が必要' },
  F_TAB_JOINTNEXT: { cat: 'B', reason: 'タブグループ間移動機能のデータモデル・UI 実装が必要' },
  F_TAB_JOINTPREV: { cat: 'B', reason: 'タブグループ間移動機能のデータモデル・UI 実装が必要' },
  F_TAB_CLOSEOTHER: { cat: 'A', reason: '既存の「他を閉じる」処理への配線で対応可能' },
  F_TAB_CLOSELEFT: { cat: 'A', reason: '既存の「左を閉じる」処理への配線で対応可能' },
  F_TAB_CLOSERIGHT: { cat: 'A', reason: '既存の「右を閉じる」処理への配線で対応可能' },

  // === 支援・ヘルプ・カスタムメニュー系 ===
  F_TOGGLE_KEY_SEARCH: { cat: 'A', reason: '既存のキーワードヘルプ表示トグル処理への配線で対応可能' },
  F_HELP_CONTENTS: { cat: 'C1', reason: 'Win32 .chm ヘルプファイルの起動はブラウザ環境では不可' },
  F_HELP_SEARCH: { cat: 'C1', reason: 'Win32 .chm ヘルプキーワード検索はブラウザ環境では不可' },
  F_MENU_ALLFUNC: { cat: 'A', reason: '既存の command-list コマンド（60012）を本家コード 31445 に統合配線可能' },
  F_EXTHELP1: { cat: 'C1', reason: 'ローカル外部ヘルプ（.chm/.hlp）起動はブラウザ環境では不可' },
  F_EXTHTMLHELP: { cat: 'C1', reason: 'ローカル外部 HTML ヘルプファイル指定起動はブラウザ環境では不可' },
  F_MENU_RBUTTON: { cat: 'B', reason: 'キーボード起点の右クリックメニュー表示コマンドの実装が必要' },
};

for (let i = 1; i <= 24; i++) {
  CLASSIFY[`F_CUSTMENU_${i}`] = {
    cat: 'A',
    reason: `MacroEngine 実装済みの CustMenu${i}（共通定義UI）をコマンド表へ配線可能`,
  };
}

const unimplemented = officialCommands.filter((d) => !sfcOfficial.has(d.name));
const unclassified = unimplemented.filter((d) => !CLASSIFY[d.name]);
if (unclassified.length > 0) {
  console.error('Unclassified official commands:', unclassified.map((u) => u.name));
  process.exit(1);
}

const buckets = { A: [], B: [], C1: [], C3: [] };
for (const d of unimplemented) {
  buckets[CLASSIFY[d.name].cat].push({ ...d, reason: CLASSIFY[d.name].reason });
}

const missingInList = groups.filter((g) => !g.some((a) => allCmdSet.has(a)));
const deadInList = commandItems.filter((c) => !aliasSet.has(c.id));

const byCategory = new Map();
for (const item of commandItems) {
  byCategory.set(item.category, (byCategory.get(item.category) || 0) + 1);
}

const officialAllNameSet = new Set(officialAllDefs.map((d) => d.name));
const commentedOutUniqueOnly = commentedOutDefs.filter((d) => !officialAllNameSet.has(d.name));
const commentedOutDupCount = commentedOutDefs.length - commentedOutUniqueOnly.length;

const lines = [
  '# コマンド一覧 棚卸し・互換表（本家 Ver. 2.4.3 比較）',
  '',
  '- 一次情報: `sakura-editor/sakura` タグ `v2.4.3` / `sakura_core/Funccode_x.hsrc`（メニュー・キー割当域 `30000..32767`）',
  '- 再集計コマンド: `node scripts/gen_command_doc.js <path/to/Funccode_x.hsrc>`（または `SAKURA_FUNCCODE_HSRC` 環境変数）',
  '',
  '## 集計サマリー',
  `- \`src/core/config/CommandList.ts\`（\`ALL_COMMANDS\`）登録数: **${commandItems.length}** 件（重複なし）`,
  `- \`src/App.tsx\`（\`handleExecuteCommand\`）実コマンドグループ数: **${groups.length}** 件（case ラベル総数 **${totalLabels}**、別名統合済み）`,
  `- 双方向差分: \`CommandList\` にあり未実装 = **${deadInList.length}** 件 / \`handleExecuteCommand\` にあり一覧未掲載 = **${missingInList.length}** 件`,
  `- 本家 \`Funccode_x.hsrc\`（\`30000..32767\`）非コメント定義: **${officialAllDefs.length}** 件（ユニークコード **${officialUniqueCodes.size}**、範囲マーカー **${officialAllDefs.length - officialCommands.length}** 件を除く実コマンド **${officialCommands.length}** 件 / ユニーク **${officialCmdUniqueCodes.size}**）`,
  `- \`SakuraFunctionCodes.ts\` 登録: 合計 **${sfcOfficial.size + sfcWebOnly.size}** 件（本家域 \`30000..32767\` 一致 **${sfcOfficial.size}** 件 / Web 版独自 \`60000+\` **${sfcWebOnly.size}** 件）`,
  `- 本家実コマンド **${officialCommands.length}** 件に対する機能コード表未登録: **${unimplemented.length}** 件（A: **${buckets.A.length}** / B: **${buckets.B.length}** / C1: **${buckets.C1.length}** / C3: **${buckets.C3.length}**）`,
  '',
  '## 分母・集計差分の説明',
  '',
  '### 1. 本家コマンド分母（`408` / `366` / `361` / `313` の関係）',
  `- **旧 \`gen_command_doc.js\` の抽出 \`408\` 件の内訳**: 旧正規表現 \`/\\\\b(F_[A-Za-z0-9_]+)\\\\b[^\\\\n]*\\\\b(3[0-2]\\\\d{3})\\\\b/g\` が以下の 3 種類を \`Set\` で合算していたためです。`,
  `  - 非コメントの \`30000..32767\` 定義: **${officialAllDefs.length}** 件`,
  `  - コメントアウト済みの \`//F_* = 3xxxx\` 定義: **${commentedOutDefs.length}** 件（うち **${commentedOutDupCount}** 件は有効定義と同名重複のため、新規追加分は **${commentedOutUniqueOnly.length}** 件）`,
  `  - メニュー非使用・間接呼び出し域（\`32768..32999\`）の定義: **${over32767Defs.length}** 件`,
  `  - 合計（ユニーク名）: \`${officialAllDefs.length} + ${commentedOutUniqueOnly.length} + ${over32767Defs.length} = ${officialAllDefs.length + commentedOutUniqueOnly.length + over32767Defs.length}\` 件`,
  `- **本ドキュメントの新しい再現可能な分母**: \`Funccode_x.hsrc\` の非コメントかつ \`30000..32767\` 定義 **${officialAllDefs.length}** 件から、範囲マーカー定数 **${officialAllDefs.length - officialCommands.length}** 件（\`${[...RANGE_MARKERS].filter((k) => officialAllDefs.some((d) => d.name === k)).join('`, `')}\`）を除いた実コマンド **${officialCommands.length}** 件を分母とします。`,
  `- **従来記載 \`313\` 件との関係**: \`313\` 件は本家 UI コマンド一覧（\`Funccode.cpp\`）ベースの数であり、\`Funccode_x.hsrc\` 単体からは同じ除外ルールを再現できません（カーソル移動・選択・矩形選択・タブ指定・カスタムメニュー等の内部／詳細コマンドを含むため）。そのため再集計スクリプトで毎回検証可能な **${officialCommands.length}** 件（マーカー込み ${officialAllDefs.length} 件）を正式基準として採用します。`,
  '',
  '### 2. `SakuraFunctionCodes.ts` の本家域一致（`115` → `122`、差 7 件）の理由',
  `- 旧 \`gen_command_doc.js\` は \`/\\\\b(F_[A-Za-z0-9_]+)\\\\b[^0-9]*(\\\\d{5})/g\` と「\`enumName\` の後に \`code\` がある」前提で抽出していました。`,
  `- 実際の \`SakuraFunctionCodes.ts\` は \`{ webId: '...', code: 30101, enumName: 'F_FILENEW', ... }\` のように **\`code\` が \`enumName\` より前** に並ぶため、各行の \`enumName\` を **次の行の \`code\`** と誤ってペアリングしていました。`,
  `- その 1 行ずれにより、Web 版独自（\`60001..60012\`）エントリ直前や末尾にあった本家域エントリ **12 件** が漏れ／誤分類され、逆に本家域エントリ直前にあった Web 版独自エントリ **5 件** が本家域に誤計上された結果、\`122 - 12 + 5 = 115\` 件と表示されていました（構造を正しく読む正規表現へ修正済み、実測 **${sfcOfficial.size}** 件＋独自 **${sfcWebOnly.size}** 件＝合計 **${sfcOfficial.size + sfcWebOnly.size}** 件）。`,
  '',
  '## 未実装の本家コマンド分類（A / B / C1 / C3）',
  '| 分類 | 意味 | 件数 |',
  '| :--- | :--- | ---: |',
  `| **A** | 配線・UI 追加で可能（既存処理／MacroEngine／ダイアログあり） | **${buckets.A.length}** |`,
  `| **B** | 機能自体の新規実装が必要 | **${buckets.B.length}** |`,
  `| **C1** | ブラウザ制約で本当に不可能 | **${buckets.C1.length}** |`,
  `| **C3** | セキュリティ・UX の方針判断が必要 | **${buckets.C3.length}** |`,
  `| 合計 | 未登録の本家実コマンド | **${unimplemented.length}** |`,
  '',
];

const sectionMeta = [
  ['A', '### A（配線・UI追加で可能）'],
  ['B', '### B（機能自体の実装が必要）'],
  ['C1', '### C1（ブラウザ制約で本当に不可能）'],
  ['C3', '### C3（方針判断が必要）'],
];

for (const [key, title] of sectionMeta) {
  lines.push(`${title} — ${buckets[key].length} 件`);
  lines.push('| 機能コード | 数値 | 本家説明 | 理由 |');
  lines.push('| :--- | ---: | :--- | :--- |');
  for (const item of buckets[key]) {
    lines.push(`| \`${item.name}\` | ${item.code} | ${item.desc || '-'} | ${item.reason} |`);
  }
  lines.push('');
}

lines.push('## カテゴリ別内訳（`ALL_COMMANDS`）');
lines.push('| カテゴリ | 件数 |');
lines.push('| :--- | ---: |');
for (const [cat, count] of byCategory.entries()) {
  lines.push(`| ${cat} | ${count} |`);
}
lines.push('');
lines.push('## 実行可能コマンド一覧（`ALL_COMMANDS`）');
lines.push('| ID | カテゴリ | コマンド名 |');
lines.push('| :--- | :--- | :--- |');
for (const c of commandItems) {
  lines.push(`| \`${c.id}\` | ${c.category} | ${c.name} |`);
}

fs.writeFileSync(path.join(repoRoot, 'docs/command-compatibility.md'), lines.join('\n') + '\n', 'utf8');
console.log({
  allCommands: commandItems.length,
  execGroups: groups.length,
  caseLabels: totalLabels,
  deadInList: deadInList.length,
  missingInList: missingInList.length,
  officialAllDefs: officialAllDefs.length,
  officialCommands: officialCommands.length,
  commentedOutDefs: commentedOutDefs.length,
  over32767Defs: over32767Defs.length,
  sfcOfficial: sfcOfficial.size,
  sfcWebOnly: sfcWebOnly.size,
  unimplemented: unimplemented.length,
  buckets: {
    A: buckets.A.length,
    B: buckets.B.length,
    C1: buckets.C1.length,
    C3: buckets.C3.length,
  },
});
