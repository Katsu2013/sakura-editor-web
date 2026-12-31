/**
 * 本家サクラエディタ v2.4.3 の CSMacroMgr.cpp と src/core/macro/MacroEngine.ts を突合し、
 * docs/macro-api-compatibility.md を機械生成・再集計するスクリプト。
 *
 * 使い方:
 *   node scripts/gen_macro_doc.js <path/to/CSMacroMgr.cpp>
 * または環境変数:
 *   SAKURA_MACRO_MGR_CPP=<path/to/CSMacroMgr.cpp> node scripts/gen_macro_doc.js
 *
 * 仕様:
 *   - // でコメントアウトされた無効行（PrintDialog L70 / OpenHHpp L74 / OpenCCpp L75 / WordReference L109）は除外する。
 *   - 英字・_ 始まりを有効定義数として集計し、数字始まり旧名称 6 名を含めた件数も併記する。
 */
import fs from 'node:fs';
import path from 'node:path';

const cppPath = process.argv[2] || process.env.SAKURA_MACRO_MGR_CPP;
if (!cppPath || !fs.existsSync(cppPath)) {
  console.error('Usage: node scripts/gen_macro_doc.js <path/to/CSMacroMgr.cpp>');
  console.error('Or set SAKURA_MACRO_MGR_CPP environment variable.');
  process.exit(1);
}

const repoRoot = process.cwd();
const cppRaw = fs.readFileSync(cppPath, 'utf8');
// 本家 v2.4.3 CSMacroMgr.cpp でコメントアウトされた無効行 (// ...) を除外する
const cpp = cppRaw
  .split(/\r?\n/)
  .filter((line) => !/^\s*\/\//.test(line))
  .join('\n');
const me = fs.readFileSync(path.join(repoRoot, 'src/core/macro/MacroEngine.ts'), 'utf8');

const entryRe = /\{\s*(F_\w+)\s*,\s*L"([A-Za-z_][A-Za-z0-9_]*)"/g;
const anyRe = /\{\s*(F_\w+)\s*,\s*L"([A-Za-z0-9_]+)"/g;
const official = [];
const seen = new Set();
let m;
while ((m = entryRe.exec(cpp)) !== null) {
  if (!seen.has(m[2])) {
    seen.add(m[2]);
    official.push({ enumName: m[1], name: m[2] });
  }
}
const allWithDigits = new Set();
while ((m = anyRe.exec(cpp)) !== null) allWithDigits.add(m[2]);
const digitStartCount = allWithDigits.size - official.length;

const c1Reasons = {
  ActivateSQLPLUS: 'C1(本当に不可能): 外部プロセス(SQL*Plus)起動・制御はブラウザ仕様上不可',
  ExecSQLPLUS: 'C1(本当に不可能): 外部プロセス(SQL*Plus)実行はブラウザ仕様上不可',
  ExitAllEditors: 'C1(本当に不可能): 他タブ・ブラウザプロセスの強制終了は不可',
  ExitAll: 'C1(本当に不可能): アプリプロセス終了はブラウザ仕様上不可',
  WinMaximize: 'C1(本当に不可能): OSウィンドウ最大化制御はブラウザ仕様上不可',
  WinMinimize: 'C1(本当に不可能): OSウィンドウ最小化制御はブラウザ仕様上不可',
  WinRestore: 'C1(本当に不可能): OSウィンドウ復元制御はブラウザ仕様上不可',
  MaximizeV: 'C1(本当に不可能): OSウィンドウ縦最大化はブラウザ仕様上不可',
  MaximizeH: 'C1(本当に不可能): OSウィンドウ横最大化はブラウザ仕様上不可',
  MinimizeAll: 'C1(本当に不可能): 全OSウィンドウ最小化はブラウザ仕様上不可',
  WindowTopMost: 'C1(本当に不可能): 最前面固定はブラウザ仕様上不可',
  TabSeparate: 'C1(本当に不可能): タブの別OSプロセス分離は不可',
  TabJointNext: 'C1(本当に不可能): 別OSウィンドウとのタブ結合は不可',
  TabJointPrev: 'C1(本当に不可能): 別OSウィンドウとのタブ結合は不可',
  ActivateWinOutput: 'C1(本当に不可能): 外部アウトプットウィンドウ切替は不可',
  HelpContents: 'C1(本当に不可能): Win32 .chm ヘルプ表示はブラウザ仕様上不可',
  HelpSearch: 'C1(本当に不可能): Win32 .chm ヘルプ検索はブラウザ仕様上不可',
  ExtHelp1: 'C1(本当に不可能): 外部ヘルプ実行ファイル起動は不可',
  ExtHtmlHelp: 'C1(本当に不可能): Win32 HTML Help API (.chm) は不可',
  CopyPath: 'C1(本当に不可能): ブラウザ/File System Access APIではOSフルパス非公開',
  CopyDirPath: 'C1(本当に不可能): ブラウザ/File System Access APIではOS親ディレクトリパス非公開',
  MsgBeep: 'C1(本当に不可能): 自動再生ポリシー・隔離iframe制約でWin32ビープ再現保証不可',
  ClipboardEmpty: 'C1(本当に不可能): 権限のない環境からOSクリップボード消去を確実に保証不可',
  Sleep: 'C1(本当に不可能): Worker同期待機はCPU消費・5秒タイムアウトと競合',
};

const c3Reasons = {
  ExecExternalMacro: 'C3(見送り確定): 外部マクロの読込・実行はブラウザ制約とセキュリティ方針のため見送り確定',
  ExecCommand: 'C3(見送り確定): 外部コマンド実行はブラウザ制約とセキュリティ方針のため見送り確定',
  ExecCommandDialog: 'C3(見送り確定): 外部コマンドダイアログ起動はブラウザ制約とセキュリティ方針のため見送り確定',
};

const c2Names = new Set([
  'FileNew','FileClose','WinClose','WinCloseAll','GroupClose',
  'TabMoveRight','TabMoveLeft','TabCloseOther','TabCloseLeft','TabCloseRight','WindowList',
  'Print','PrintPreview','PrintPageSetup','Browse','Grep','GrepReplace',
  'Compare','DiffDialog','Diff','DiffNext','DiffPrev','DiffReset',
  'TypeList','OptionType','OptionCommon','SelectFont','OptionFavorite','CommandList',
  'Complete','CommitUndoBuffer','SetMsgQuoteStr',
  'FileReopen','FileReopenSJIS','FileReopenJIS','FileReopenEUC','FileReopenLatin1',
  'FileReopenUNICODE','FileReopenUNICODEBE','FileReopenUTF8','FileReopenUTF7','FileReopenCESU8',
  ...Array.from({ length: 24 }, (_, i) => `CustMenu${i + 1}`),
  'CreateMenu',
  'GetCookie','GetCookieDefault','DeleteCookie','GetCookieNames',
  'FileSave','FileSaveAll','FileSaveAsDialog','FileCloseOpen','FileOpenDialog','FileSaveDialog','InputBox',
]);

let implemented = 0;
let abCount = 0;
let c1Count = 0;
let c2CandidateCount = 0;
let c3Count = 0;
const rows = [];

for (const entry of official) {
  const re = new RegExp(`['"]${entry.name}['"]|\\bcase\\s+'${entry.name}'|\\b${entry.name}\\s*[:(]`);
  let status;
  if (re.test(me)) {
    status = '実装済み';
    implemented++;
  } else if (c1Reasons[entry.name]) {
    status = c1Reasons[entry.name];
    c1Count++;
  } else if (c3Reasons[entry.name]) {
    status = c3Reasons[entry.name];
    c3Count++;
  } else if (c2Names.has(entry.name)) {
    status = '未実装(C2移行: ホスト配線/アプリ内代替可能)';
    c2CandidateCount++;
  } else {
    status = '未実装';
    abCount++;
  }
  rows.push(`| \`${entry.name}\` | \`${entry.enumName}\` | ${status} |`);
}

const pctMain = ((implemented / official.length) * 100).toFixed(1);
const pctWithDigits = ((implemented / allWithDigits.size) * 100).toFixed(1);
const reachableMax = official.length - c1Count;

const lines = [
  '# マクロ API 対応一覧（本家 Ver. 2.4.3 比較）',
  '',
  '- 一次情報: `sakura-editor/sakura` タグ `v2.4.3` / `sakura_core/macro/CSMacroMgr.cpp`（`//` コメントアウトされた無効 4 名：`PrintDialog` L70 / `OpenHHpp` L74 / `OpenCCpp` L75 / `WordReference` L109 を除外）',
  '- 再集計コマンド: `node scripts/gen_macro_doc.js <path/to/CSMacroMgr.cpp>`（または `SAKURA_MACRO_MGR_CPP` 環境変数）',
  `- 抽出定義数（英字・\`_\` 始まり）: **${official.length}** 名（同名実装: **${implemented}** 名 / **${pctMain}%**、未実装: **${abCount + c2CandidateCount + c1Count + c3Count}** 名）`,
  `- 分母注記: 数字始まりの旧名称 **${digitStartCount}** 名（\`1PageUp\`, \`1PageDown\`, \`1PageUp_Sel\`, \`1PageDown_Sel\`, \`1PageUp_BoxSel\`, \`1PageDown_BoxSel\`）を含めた場合は **${allWithDigits.size}** 名（同名実装 **${implemented}/${allWithDigits.size} = ${pctWithDigits}%**）。`,
  `- 残件内訳: A/B 候補 **${abCount + c2CandidateCount}** 名（従来 A/B **${abCount}** + C2 移行 **${c2CandidateCount}**）、C1 本当に不可能 **${c1Count}** 名、C3 方針判断必要 **${c3Count}** 名`,
  `- 到達可能上限（C1 を除いた最大同名数）: **${reachableMax} / ${official.length} 名（${((reachableMax / official.length) * 100).toFixed(1)}%）**（C3 も見送り維持時は **${reachableMax - c3Count} / ${official.length}**）`,
  '- セキュリティ方針: マクロは隔離 iframe + CSP + Web Worker 内で実行。累積文字数増加上限（1,000,000 文字）および操作回数上限（10,000 回）を適用。',
  '- タブ・ウィンドウ／ファイル／検索系 API の実行モデル: Worker 内ではマクロ実行開始時点のアクティブ文書スナップショットに対してスクリプトを評価し、記録された `onTabWindowAction` / `onFileAction` / `onSearchAction` 命令をホスト側（`App.tsx`）で順番にリプレイする。ダイアログやファイル操作を伴うものはホスト側で非同期に起動されるため、後続マクロ命令を待たせず既存安全装置（`SaveConfirmDialog` / `confirm` / `SaveAsDialog` / ReDoS ガード）を必ず経由する。',
  '  - **閉じる系 7 API / `FileCloseOpen`**: 未保存内容を無確認で破棄しない。キャンセル時は処理を中断して元文書を保持する。',
  '  - **`FileSave` / `FileSaveAll` / `FileSaveAsDialog`**: `fileHandle` がない文書では既存の保存ダイアログ／ダウンロード保存にフォールバックし、`FileSaveAll` は途中キャンセル・未完了で即中断してステータス通知する。`FileSaveAsDialog` はダイアログ表示までが対象（任意パス指定の `FileSaveAs` は C3 未実装維持）。',
  '  - **`FileReopen*`（10 API）**: `readSourceBytesForDoc` で元ファイルまたは保存済み原バイト列（`rawBytes`）のみを再デコードし、現在テキストの再エンコードによる見せかけ開き直しは行わない（`FileReopenUTF7` を含む。UTF-7 は自動判別非対象）。元データが無い場合は本文を保持しステータス通知する。',
  '  - **`Print` / `PrintDialog`**: `PrintDialog` は本家 `v2.4.3` `CSMacroMgr.cpp` L70 コメントアウトのため**集計外の互換別名**として保持。ブラウザ制約によりサイレント直接印刷は不可のため、いずれも `window.print()`（ブラウザ印刷ダイアログ）を起動する。',
  '  - **`Browse`**: ブラウザの関連付けアプリ起動や `file://` 相対パス参照は不可のため、アプリ内隔離 `<iframe sandbox>` プレビュー（`HtmlPreviewDialog`）による代替。非 HTML（`.txt` 等）は完全エスケープ＋スクリプト禁止 CSP でプレーンテキスト表示する。',
  '  - **`ViewMode` / `ReadOnly`**: 本家 `CSMacroMgr.cpp` L79–80 のとおり双方とも `F_VIEWMODE` のトグル動作。ビューモード中は編集コマンド・マクロ編集を停止する。',
  '  - **`Grep` / `GrepReplace` / `Diff`**: ブラウザ制約によりユーザー選択なしの任意パス直接走査／直接比較は不可のため、いずれも既存ダイアログを開く（`Grep` / `GrepReplace` は `pattern` 引数があれば検索欄に初期入力。`GrepReplace` は既存の確認ガードを通過）。',
  '  - **`TagJump` / `DirectTagJump` / `KeywordTagJump` / `TagJumpBack`**: 既存の `tags` タブ横断ジャンプ・履歴スタックを使用。履歴空・未ヒット時は本文やカーソルを変えず通知する。',
  '  - **`SearchStartPos` / `BookmarkView` / `BookmarkPattern` / `FuncListNext` / `FuncListPrev`**: 直前の検索開始位置 (`searchOriginPos`)、ブックマーク行抽出・パターン登録（本家どおり既存ブックマークへの**追加**動作、`SearchEngine.findAllInLine` 経由・ReDoS 対策適用。置換え時は先に `BookmarkReset()` を呼ぶ）、アウトライン前後ジャンプ（本家どおり先頭/末尾で**循環せず境界停止＋通知**）に配線。',
  '  - **Cookie 系（5 API）**: `sakura_macro_cookies_v1` に名前空間分離して永続化（上限: スコープあたり 100 件・値 4,096 文字・合計 65,536 文字）。キーは `[0-9A-Za-z_]+`、`GetCookieNames` はカンマ区切り。同一マクロ内で `SetCookie` / `DeleteCookie` した結果は即座に `GetCookie` へ反映される。',
  '  - **取得・状態系（7 API）**: `LayoutToLogicLineNum` / `LogicToLayoutLineNum`（折り返し桁ベース・1 始まり・範囲外 `0`）、`GetLineAttribute`（`attrType=0/1`: 変更行 `0/1`、`attrType=2`: ブックマーク `0/1`、未対応ビットは推測せず `0`）、`IsShownStatus`、`SetDrawSwitch` / `GetDrawSwitch`（終了・異常終了時に `finally` で描画復帰）、`ChangeInsertSpace`（`insertSpacesForTab` を実更新）。`IsTextSelectingLock` は選択ロック機能自体が未実装のため固定値 `0` を返さず見送り。',
  '  - **B 群第1弾（`CtrlCodeDialog` / `WindowList` / `RMenu` / `SelectCountMode` 実装済み）**: `CtrlCodeDialog()` は本家 `CDlgCtrlCode` 準拠（`0x00..0x1F`, `0x7F` の 33 種）の遅延ロードダイアログを起動、`WindowList()` は遅延ロード `WindowListDialog` を起動（本家ポップアップではなくダイアログ代替）、`RMenu()` はアクティブペイン（全 6 ペイン）のキャレット位置に既存コンテキストメニューを表示、`SelectCountMode(nMode)` は本家どおり `0`=トグル / `1`=文字数 / `2`=バイト数でステータスバー表示を切り替え永続化（既定 `char`）。',
  '  - **ダイアログ入力・メニュー系（`YesNoBox` / `OkCancelBox` / `InputBox` / `CreateMenu` / `FileOpenDialog` / `FileSaveDialog` / `FolderDialog` 実装済み、`GetSaveFilename` は保存時自動実行マクロ専用）**: `SharedArrayBuffer`（12B ヘッダ + 16KB UTF-8 バッファ）+ `Atomics.wait` による同期往復を実装（ダイアログ待ち中は 5 秒実行タイマーを一時停止、2 分待ち上限、1 マクロ最大 20 回上限）。`YesNoBox`（`IDYES=6` / `IDNO=7`）、`OkCancelBox`（`IDOK=1` / `IDCANCEL=2`）、`InputBox`（OK 時は UTF-8 文字列・文字境界切り詰め最大 4,096 文字/16KB、キャンセル時は `""`、IME 変換中 Enter 誤確定防止）、`CreateMenu`（カンマ区切り・`-`/空文字はセパレータ、1 始まり選択番号／キャンセル時 `0`、`<ContextMenu />` テキスト表示で XSS 防止）。**`GetSaveFilename` は本家仕様（HLP000268）に合わせ、ダイアログを開かず保存時自動実行マクロの実行コンテキスト（`saveFileName`）が設定されている場合のみ保存先ファイル名を返し、通常時は常に `""` を返す（`SharedArrayBuffer` 不要・非対応環境でも例外なし）**。**`FileOpenDialog` / `FileSaveDialog` / `FolderDialog` はブラウザ制約により OS フルパスではなくファイル名／フォルダ名のみを返す Web 版代替**（**`FileSaveDialog` は `showSaveFilePicker()` が戻る前に既存ファイルを 0 バイト化する仕様のため絶対に使用せず、IME 対応 `InputBox` モーダルでファイル名文字列のみ入力させるため実ファイルに一切アクセスしない**。キャンセル時は `""`、フィルタ・初期フォルダ引数は無視、`showDirectoryPicker` 非対応環境では通知して `""`）。本番配信では `public/sw.js`（`sakura-editor-web-v8`）の COOP/COEP ヘッダー付与により動作（自動リロードなし・次回訪問/再読込から有効。非対応環境では固定値を返さず明示エラー）。既知の制限: `COEP: require-corp` 下では `HtmlPreviewDialog` 内の CORP 非対応外部リソースがブロックされる場合あり。',
  '  - **モード切替・設定・UI 系（16 API 実装 / 4 API 見送り）**: `ChgmodINS` / `ChgCharSet`（本文無変換で文字コード・BOM 更新） / `ChgmodEOL`（本家 `v2.4.3` 準拠: `0=変更なし, 1=CRLF, 3=LF, 4=CR, 5=NEL, 6=LS, 7=PS`［`2=廃止LFCR` は無操作］。`GetLineCode` も本家どおり `0=CRLF, 1=CR, 3=LF, 5=NEL, 6=LS, 7=PS` を返却） / `TypeList` / `ChangeType`（本家 `CSMacroMgr.cpp` L316 `VT_I4` どおり 1 始まりインデックス指定、範囲外は無操作通知） / `OptionType` / `OptionCommon` / `OptionFavorite`（履歴管理ダイアログ） / `SelectFont` / `SetFontSize`（本家どおり `int1` は `1/10pt` 単位で `80..720`［`8..72`pt］へクランプ・直接指定時は段階ステップへ丸めない、`int1=0` 時は `int2` で段階ステップ `[8,9,10,11,12,14,16,18,20,22,24,26,28,36,48,72]` を相対移動） / `WrapWindowWidth` / `TextWrapMethod`（`0=none, 1=column, 2=window`） / `SetMsgQuoteStr`（`commonSettings.format.quoteString` 更新） / `ToggleKeyHelpSearch` / `CommandList` / `About` を配線。`SelectCountMode`（切替機能未実装）・`RMenu` / `Complete`（状態が `EditorView` 内部閉じ込め）・`CascadeWin`（単一ブラウザウィンドウで再現不可）は見送り。',
  '  - **文字コード変換・デコード・クリップボード形式・矩形貼り付け系（18 API 実装 / 2 API 見送り）**: `*toSJIS` / `SJISto*` 9 API は既存 `CharEncoding` を再利用して**選択範囲のみ**を Latin1 バイト列経由で再解釈（**未選択時は誤変換防止のため無操作＋ステータス通知**、`SJIStoUTF8` ↔ `UTF8toSJIS` 等で往復復元可能）。`Base64Decode` / `Uudecode` は本家のファイル保存ではなく選択範囲のインプレース置換（未選択時・不正入力時は本文不変更＋通知・累積増加上限対象）。`CtrlCode`（`1..31`, `127` 挿入）、`CopyColorHtml` / `CopyColorHtmlWithLineNumber`（HTML エスケープ必須）、`CopyKeyBindList`、`PasteBox`（クリップボード読込確認ガード対象・累積上限対象）、`InsBoxText`（累積上限対象）、`InsertFileUsedRecently`（Web 版では `recentFiles` ファイル名履歴の挿入として代替。本家 C++ 実装本文は未照合のため留意）を実装。`CopyTag`（OS フルパス非公開のため見送り）・`CtrlCodeDialog`（専用ダイアログ未実装のため見送り）。',
  '  - **移動履歴・変更行移動・ホイールスクロール・表示位置系（20 API 実装）**: `MoveHistSet` / `MoveHistPrev` / `MoveHistNext`（マクロ実行をまたいで最大 100 件保持）、`GoModifyLineNext` / `GoModifyLinePrev` / `*_Sel`（`buffer.isLineModified` 準拠・循環探索）、`F_WndScrollDown` / `F_WndScrollUp`（1 行スクロール）、`WheelUp/Down/Left/Right`（`count * 3` 行/桁）、`WheelPageUp/Down/Left/Right`（`count * viewLines / viewColumns`）、`SetViewTop`（1 始まり表示先頭行）、`MoveCursorLayout`（1 始まり座標移動・`sel=1/2` 選択対応）、`GoLogicalLineTop_BoxSel`（矩形選択で論理行頭/インデント先頭へ移動）。スクロール要求は既存 `macroScrollRequest` 経由で全 6 ペインに配線済み。',
  '  - **カスタムメニュー系（`CustMenu1`〜`CustMenu20` 実装）**: 既存 `commonSettings.custMenu.menus[N]`（1 始まり）をそのまま `<ContextMenu />` 経由で表示し、選択項目は `handleExecuteCommand`（全安全装置経由）で実行。未定義・空のメニューはポップアップを出さずステータス通知。マクロからカスタムメニュー経由の再帰実行は最大 5 階層に制限。',
  '  - **追加バッチ（7 API 実装 / 13 API 見送り）**: `CustMenu21`〜`CustMenu24`（`CustMenu1..20` と共通実装・再帰上限 5）、`PropertyFile`（既存 `FilePropertyDialog` を表示。OS プロパティシートはブラウザ不可のため Web 版取得可能項目を表示）、`SetViewLeft`（1 始まり横スクロール位置・全 6 ペイン配線）、`CommitUndoBuffer`（`pushUndoState()` による Undo 区切り）を実装。`TileWinV` / `TileWinH`（単一ブラウザウィンドウ）、`WindowList`（専用一覧 UI 未実装）、`NextGroup` / `PrevGroup`（単一タブグループ）、`AddRefUndoBuffer` / `SetUndoBuffer` / `AppendUndoBufferCursor`（`COpeBuf` 内部構造非対応）、`IsIncludeClipboardFormat` / `GetClipboardByFormat` / `SetClipboardByFormat`（Win32 `CF_*` 同期 API 非対応）、`InsertFolderUsedRecently`（フォルダ履歴未保持・OS フルパス非公開）、`CreateMenu`（選択結果の同期返却不可）は見送り。',
  '  - **C3 任意パス I/O 安全代替（`FileOpen` / `FileSaveAs` / `OpenHfromtoC` / `PutFile` / `InsFile` 実装済み）**: いずれも引数の OS パスでは一切ファイルを開かず・書き込まず（パスは通知表示用の参考情報のみ）、ユーザー操作起点のピッカー選択または開いているタブに限定。`FileOpen` はピッカーで開く（キャンセル無操作）、`FileSaveAs` は既存の別名保存経路（`SaveAsDialog`→事前バックアップ警告→保存時マクロ→EditorConfig整形→欠落検知）を再利用し `showSaveFilePicker()` 呼び出し箇所を増やさない、`OpenHfromtoC` は開いているタブ内のみで同名（拡張子違い）の C/C++ ヘッダー／ソースを検索・切替（未検出時は通知のみ）、`PutFile` は事前確認後に既存保存経路（`exportOnly`）で選択範囲／本文を書き出し（`showSaveFilePicker()` 増設なし・現在タブ不変更）、`InsFile` はピッカー選択ファイルを指定文字コード（省略/99=自動判別）でデコードしカーソル位置へ挿入（読み取り専用・版数変化・サイズ上限・累積 100 万文字上限・矩形選択置換に対応）。ピッカー起動 4 API は 1 マクロ最大 20 回上限の対象。',
  '  - **外部実行系 3 名（見送り確定）**: `ExecExternalMacro` / `ExecCommand` / `ExecCommandDialog` はブラウザ制約とセキュリティのため見送り確定（実装なし・コマンド文字列コピー提示等の代替も行わない）。',
  '  - **残り A/B 候補 18 名の精査（5 API 実装 / 13 API 見送り確定 → のち UTF-7 系 3 名・`PutFile`/`InsFile` 2 名を実装）**: `Complete`（アクティブペインで実 `WordCompletionPopup` を表示、全 6 ペイン配線）、`TileWinV` / `TileWinH`（単一ウィンドウ SPA の上下／左右分割 `splitMode` 代替）、`CopyTag`（本家書式 `<パス>(<行>,<桁>)` に合わせ、OS フルパスは捏造せず `<ファイル名>(<行>,<桁>)` をクリップボードへコピー）、`TagMake`（ファイル書込・外部 `ctags` 起動なしのメモリ内 `tags` タブ生成代替）、UTF-7 系 3 名（`UTF7toSJIS` / `SJIStoUTF7` / `FileReopenUTF7`）、および安全代替 2 名（`PutFile` / `InsFile`）を実装。**見送り確定 9 名**: `InsertFolderUsedRecently`（OS フォルダ履歴非保持）、`CascadeWin`（単一ウィンドウ SPA で重なり表示不可）、`AddRefUndoBuffer` / `SetUndoBuffer` / `AppendUndoBufferCursor`（`COpeBuf` 参照カウンタ構造非対応）、`IsIncludeClipboardFormat` / `GetClipboardByFormat` / `SetClipboardByFormat`（Win32 任意クリップボード形式の同期操作不可）、`IsTextSelectingLock`（選択ロック機能未実装のため固定値 `0` 返却を回避）。',
  '  - **仕様照合メモ（本家 `v2.4.3` 一次情報確認）**: `WheelUp`/`WheelDown` コマンドは共通設定 `general.scrollLines`（既定 `3` 行）を参照し、横スクロール `WheelLeft`/`WheelRight` はブラウザから OS 設定 `SPI_GETWHEELSCROLLCHARS` を取得できないため `3` 桁固定。`bEnableExtEol` は本家でも編集中切替が Undo 不整合を招くため非推奨とされており、Web 版では常時有効（トグル UI 未実装）で安全に Unicode 改行を保持する差異を維持。`InsertFileUsedRecently` は本家 C++ 実装本文未確認のため注記付き代替を維持。タブグループ細部（最大数・`TabJointNext/Prev` 端挙動・空グループ・アクティブ選択規則）は `CTabWnd.cpp` 直接未照合のため差異明記を維持。',
  '',
  '## 凡例',
  '- `実装済み`: `src/core/macro/MacroEngine.ts` に同名ハンドラが存在',
  '- `未実装`: 優先度 A/B 候補',
  '- `未実装(C2移行: ...)`: ホスト側配線・アプリ内 UI・隔離ストア等で本家と同等動作に代替可能な候補',
  '- `C1(本当に不可能)`: ブラウザ仕様・OS 制約により再現不可能なもの',
  '- `C3(方針判断が必要)`: セキュリティ方針・UX 判断を要するもの（未実装維持）',
  '',
  '| 本家 API 名 | 機能コード (`F_*`) | 状態 |',
  '| :--- | :--- | :--- |',
  ...rows,
];

fs.writeFileSync(path.join(repoRoot, 'docs/macro-api-compatibility.md'), lines.join('\n') + '\n', 'utf8');
console.log({
  totalActive: official.length,
  totalWithDigits: allWithDigits.size,
  implemented,
  pctMain,
  pctWithDigits,
  abTraditional: abCount,
  c2Migrated: c2CandidateCount,
  abTotal: abCount + c2CandidateCount,
  c1: c1Count,
  c3: c3Count,
  reachableMax,
});
