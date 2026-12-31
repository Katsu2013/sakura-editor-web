# マクロ API 対応一覧（本家 Ver. 2.4.3 比較）

- 一次情報: `sakura-editor/sakura` タグ `v2.4.3` / `sakura_core/macro/CSMacroMgr.cpp`（`//` コメントアウトされた無効 4 名：`PrintDialog` L70 / `OpenHHpp` L74 / `OpenCCpp` L75 / `WordReference` L109 を除外）
- 再集計コマンド: `node scripts/gen_macro_doc.js <path/to/CSMacroMgr.cpp>`（または `SAKURA_MACRO_MGR_CPP` 環境変数）
- 抽出定義数（英字・`_` 始まり）: **379** 名（同名実装: **343** 名 / **90.5%**、未実装: **36** 名）
- 分母注記: 数字始まりの旧名称 **6** 名（`1PageUp`, `1PageDown`, `1PageUp_Sel`, `1PageDown_Sel`, `1PageUp_BoxSel`, `1PageDown_BoxSel`）を含めた場合は **385** 名（同名実装 **343/385 = 89.1%**）。
- 残件内訳: A/B 候補 **9** 名（従来 A/B **9** + C2 移行 **0**）、C1 本当に不可能 **24** 名、C3 方針判断必要 **3** 名
- 到達可能上限（C1 を除いた最大同名数）: **355 / 379 名（93.7%）**（C3 も見送り維持時は **352 / 379**）
- セキュリティ方針: マクロは隔離 iframe + CSP + Web Worker 内で実行。累積文字数増加上限（1,000,000 文字）および操作回数上限（10,000 回）を適用。
- タブ・ウィンドウ／ファイル／検索系 API の実行モデル: Worker 内ではマクロ実行開始時点のアクティブ文書スナップショットに対してスクリプトを評価し、記録された `onTabWindowAction` / `onFileAction` / `onSearchAction` 命令をホスト側（`App.tsx`）で順番にリプレイする。ダイアログやファイル操作を伴うものはホスト側で非同期に起動されるため、後続マクロ命令を待たせず既存安全装置（`SaveConfirmDialog` / `confirm` / `SaveAsDialog` / ReDoS ガード）を必ず経由する。
  - **閉じる系 7 API / `FileCloseOpen`**: 未保存内容を無確認で破棄しない。キャンセル時は処理を中断して元文書を保持する。
  - **`FileSave` / `FileSaveAll` / `FileSaveAsDialog`**: `fileHandle` がない文書では既存の保存ダイアログ／ダウンロード保存にフォールバックし、`FileSaveAll` は途中キャンセル・未完了で即中断してステータス通知する。`FileSaveAsDialog` はダイアログ表示までが対象（任意パス指定の `FileSaveAs` は C3 未実装維持）。
  - **`FileReopen*`（10 API）**: `readSourceBytesForDoc` で元ファイルまたは保存済み原バイト列（`rawBytes`）のみを再デコードし、現在テキストの再エンコードによる見せかけ開き直しは行わない（`FileReopenUTF7` を含む。UTF-7 は自動判別非対象）。元データが無い場合は本文を保持しステータス通知する。
  - **`Print` / `PrintDialog`**: `PrintDialog` は本家 `v2.4.3` `CSMacroMgr.cpp` L70 コメントアウトのため**集計外の互換別名**として保持。ブラウザ制約によりサイレント直接印刷は不可のため、いずれも `window.print()`（ブラウザ印刷ダイアログ）を起動する。
  - **`Browse`**: ブラウザの関連付けアプリ起動や `file://` 相対パス参照は不可のため、アプリ内隔離 `<iframe sandbox>` プレビュー（`HtmlPreviewDialog`）による代替。非 HTML（`.txt` 等）は完全エスケープ＋スクリプト禁止 CSP でプレーンテキスト表示する。
  - **`ViewMode` / `ReadOnly`**: 本家 `CSMacroMgr.cpp` L79–80 のとおり双方とも `F_VIEWMODE` のトグル動作。ビューモード中は編集コマンド・マクロ編集を停止する。
  - **`Grep` / `GrepReplace` / `Diff`**: ブラウザ制約によりユーザー選択なしの任意パス直接走査／直接比較は不可のため、いずれも既存ダイアログを開く（`Grep` / `GrepReplace` は `pattern` 引数があれば検索欄に初期入力。`GrepReplace` は既存の確認ガードを通過）。
  - **`TagJump` / `DirectTagJump` / `KeywordTagJump` / `TagJumpBack`**: 既存の `tags` タブ横断ジャンプ・履歴スタックを使用。履歴空・未ヒット時は本文やカーソルを変えず通知する。
  - **`SearchStartPos` / `BookmarkView` / `BookmarkPattern` / `FuncListNext` / `FuncListPrev`**: 直前の検索開始位置 (`searchOriginPos`)、ブックマーク行抽出・パターン登録（本家どおり既存ブックマークへの**追加**動作、`SearchEngine.findAllInLine` 経由・ReDoS 対策適用。置換え時は先に `BookmarkReset()` を呼ぶ）、アウトライン前後ジャンプ（本家どおり先頭/末尾で**循環せず境界停止＋通知**）に配線。
  - **Cookie 系（5 API）**: `sakura_macro_cookies_v1` に名前空間分離して永続化（上限: スコープあたり 100 件・値 4,096 文字・合計 65,536 文字）。キーは `[0-9A-Za-z_]+`、`GetCookieNames` はカンマ区切り。同一マクロ内で `SetCookie` / `DeleteCookie` した結果は即座に `GetCookie` へ反映される。
  - **取得・状態系（7 API）**: `LayoutToLogicLineNum` / `LogicToLayoutLineNum`（折り返し桁ベース・1 始まり・範囲外 `0`）、`GetLineAttribute`（`attrType=0/1`: 変更行 `0/1`、`attrType=2`: ブックマーク `0/1`、未対応ビットは推測せず `0`）、`IsShownStatus`、`SetDrawSwitch` / `GetDrawSwitch`（終了・異常終了時に `finally` で描画復帰）、`ChangeInsertSpace`（`insertSpacesForTab` を実更新）。`IsTextSelectingLock` は選択ロック機能自体が未実装のため固定値 `0` を返さず見送り。
  - **B 群第1弾（`CtrlCodeDialog` / `WindowList` / `RMenu` / `SelectCountMode` 実装済み）**: `CtrlCodeDialog()` は本家 `CDlgCtrlCode` 準拠（`0x00..0x1F`, `0x7F` の 33 種）の遅延ロードダイアログを起動、`WindowList()` は遅延ロード `WindowListDialog` を起動（本家ポップアップではなくダイアログ代替）、`RMenu()` はアクティブペイン（全 6 ペイン）のキャレット位置に既存コンテキストメニューを表示、`SelectCountMode(nMode)` は本家どおり `0`=トグル / `1`=文字数 / `2`=バイト数でステータスバー表示を切り替え永続化（既定 `char`）。
  - **ダイアログ入力・メニュー系（`YesNoBox` / `OkCancelBox` / `InputBox` / `CreateMenu` / `FileOpenDialog` / `FileSaveDialog` / `FolderDialog` 実装済み、`GetSaveFilename` は保存時自動実行マクロ専用）**: `SharedArrayBuffer`（12B ヘッダ + 16KB UTF-8 バッファ）+ `Atomics.wait` による同期往復を実装（ダイアログ待ち中は 5 秒実行タイマーを一時停止、2 分待ち上限、1 マクロ最大 20 回上限）。`YesNoBox`（`IDYES=6` / `IDNO=7`）、`OkCancelBox`（`IDOK=1` / `IDCANCEL=2`）、`InputBox`（OK 時は UTF-8 文字列・文字境界切り詰め最大 4,096 文字/16KB、キャンセル時は `""`、IME 変換中 Enter 誤確定防止）、`CreateMenu`（カンマ区切り・`-`/空文字はセパレータ、1 始まり選択番号／キャンセル時 `0`、`<ContextMenu />` テキスト表示で XSS 防止）。**`GetSaveFilename` は本家仕様（HLP000268）に合わせ、ダイアログを開かず保存時自動実行マクロの実行コンテキスト（`saveFileName`）が設定されている場合のみ保存先ファイル名を返し、通常時は常に `""` を返す（`SharedArrayBuffer` 不要・非対応環境でも例外なし）**。**`FileOpenDialog` / `FileSaveDialog` / `FolderDialog` はブラウザ制約により OS フルパスではなくファイル名／フォルダ名のみを返す Web 版代替**（**`FileSaveDialog` は `showSaveFilePicker()` が戻る前に既存ファイルを 0 バイト化する仕様のため絶対に使用せず、IME 対応 `InputBox` モーダルでファイル名文字列のみ入力させるため実ファイルに一切アクセスしない**。キャンセル時は `""`、フィルタ・初期フォルダ引数は無視、`showDirectoryPicker` 非対応環境では通知して `""`）。本番配信では `public/sw.js`（`sakura-editor-web-v8`）の COOP/COEP ヘッダー付与により動作（自動リロードなし・次回訪問/再読込から有効。非対応環境では固定値を返さず明示エラー）。既知の制限: `COEP: require-corp` 下では `HtmlPreviewDialog` 内の CORP 非対応外部リソースがブロックされる場合あり。
  - **モード切替・設定・UI 系（16 API 実装 / 4 API 見送り）**: `ChgmodINS` / `ChgCharSet`（本文無変換で文字コード・BOM 更新） / `ChgmodEOL`（本家 `v2.4.3` 準拠: `0=変更なし, 1=CRLF, 3=LF, 4=CR, 5=NEL, 6=LS, 7=PS`［`2=廃止LFCR` は無操作］。`GetLineCode` も本家どおり `0=CRLF, 1=CR, 3=LF, 5=NEL, 6=LS, 7=PS` を返却） / `TypeList` / `ChangeType`（本家 `CSMacroMgr.cpp` L316 `VT_I4` どおり 1 始まりインデックス指定、範囲外は無操作通知） / `OptionType` / `OptionCommon` / `OptionFavorite`（履歴管理ダイアログ） / `SelectFont` / `SetFontSize`（本家どおり `int1` は `1/10pt` 単位で `80..720`［`8..72`pt］へクランプ・直接指定時は段階ステップへ丸めない、`int1=0` 時は `int2` で段階ステップ `[8,9,10,11,12,14,16,18,20,22,24,26,28,36,48,72]` を相対移動） / `WrapWindowWidth` / `TextWrapMethod`（`0=none, 1=column, 2=window`） / `SetMsgQuoteStr`（`commonSettings.format.quoteString` 更新） / `ToggleKeyHelpSearch` / `CommandList` / `About` を配線。`SelectCountMode`（切替機能未実装）・`RMenu` / `Complete`（状態が `EditorView` 内部閉じ込め）・`CascadeWin`（単一ブラウザウィンドウで再現不可）は見送り。
  - **文字コード変換・デコード・クリップボード形式・矩形貼り付け系（18 API 実装 / 2 API 見送り）**: `*toSJIS` / `SJISto*` 9 API は既存 `CharEncoding` を再利用して**選択範囲のみ**を Latin1 バイト列経由で再解釈（**未選択時は誤変換防止のため無操作＋ステータス通知**、`SJIStoUTF8` ↔ `UTF8toSJIS` 等で往復復元可能）。`Base64Decode` / `Uudecode` は本家のファイル保存ではなく選択範囲のインプレース置換（未選択時・不正入力時は本文不変更＋通知・累積増加上限対象）。`CtrlCode`（`1..31`, `127` 挿入）、`CopyColorHtml` / `CopyColorHtmlWithLineNumber`（HTML エスケープ必須）、`CopyKeyBindList`、`PasteBox`（クリップボード読込確認ガード対象・累積上限対象）、`InsBoxText`（累積上限対象）、`InsertFileUsedRecently`（Web 版では `recentFiles` ファイル名履歴の挿入として代替。本家 C++ 実装本文は未照合のため留意）を実装。`CopyTag`（OS フルパス非公開のため見送り）・`CtrlCodeDialog`（専用ダイアログ未実装のため見送り）。
  - **移動履歴・変更行移動・ホイールスクロール・表示位置系（20 API 実装）**: `MoveHistSet` / `MoveHistPrev` / `MoveHistNext`（マクロ実行をまたいで最大 100 件保持）、`GoModifyLineNext` / `GoModifyLinePrev` / `*_Sel`（`buffer.isLineModified` 準拠・循環探索）、`F_WndScrollDown` / `F_WndScrollUp`（1 行スクロール）、`WheelUp/Down/Left/Right`（`count * 3` 行/桁）、`WheelPageUp/Down/Left/Right`（`count * viewLines / viewColumns`）、`SetViewTop`（1 始まり表示先頭行）、`MoveCursorLayout`（1 始まり座標移動・`sel=1/2` 選択対応）、`GoLogicalLineTop_BoxSel`（矩形選択で論理行頭/インデント先頭へ移動）。スクロール要求は既存 `macroScrollRequest` 経由で全 6 ペインに配線済み。
  - **カスタムメニュー系（`CustMenu1`〜`CustMenu20` 実装）**: 既存 `commonSettings.custMenu.menus[N]`（1 始まり）をそのまま `<ContextMenu />` 経由で表示し、選択項目は `handleExecuteCommand`（全安全装置経由）で実行。未定義・空のメニューはポップアップを出さずステータス通知。マクロからカスタムメニュー経由の再帰実行は最大 5 階層に制限。
  - **追加バッチ（7 API 実装 / 13 API 見送り）**: `CustMenu21`〜`CustMenu24`（`CustMenu1..20` と共通実装・再帰上限 5）、`PropertyFile`（既存 `FilePropertyDialog` を表示。OS プロパティシートはブラウザ不可のため Web 版取得可能項目を表示）、`SetViewLeft`（1 始まり横スクロール位置・全 6 ペイン配線）、`CommitUndoBuffer`（`pushUndoState()` による Undo 区切り）を実装。`TileWinV` / `TileWinH`（単一ブラウザウィンドウ）、`WindowList`（専用一覧 UI 未実装）、`NextGroup` / `PrevGroup`（単一タブグループ）、`AddRefUndoBuffer` / `SetUndoBuffer` / `AppendUndoBufferCursor`（`COpeBuf` 内部構造非対応）、`IsIncludeClipboardFormat` / `GetClipboardByFormat` / `SetClipboardByFormat`（Win32 `CF_*` 同期 API 非対応）、`InsertFolderUsedRecently`（フォルダ履歴未保持・OS フルパス非公開）、`CreateMenu`（選択結果の同期返却不可）は見送り。
  - **C3 任意パス I/O 安全代替（`FileOpen` / `FileSaveAs` / `OpenHfromtoC` / `PutFile` / `InsFile` 実装済み）**: いずれも引数の OS パスでは一切ファイルを開かず・書き込まず（パスは通知表示用の参考情報のみ）、ユーザー操作起点のピッカー選択または開いているタブに限定。`FileOpen` はピッカーで開く（キャンセル無操作）、`FileSaveAs` は既存の別名保存経路（`SaveAsDialog`→事前バックアップ警告→保存時マクロ→EditorConfig整形→欠落検知）を再利用し `showSaveFilePicker()` 呼び出し箇所を増やさない、`OpenHfromtoC` は開いているタブ内のみで同名（拡張子違い）の C/C++ ヘッダー／ソースを検索・切替（未検出時は通知のみ）、`PutFile` は事前確認後に既存保存経路（`exportOnly`）で選択範囲／本文を書き出し（`showSaveFilePicker()` 増設なし・現在タブ不変更）、`InsFile` はピッカー選択ファイルを指定文字コード（省略/99=自動判別）でデコードしカーソル位置へ挿入（読み取り専用・版数変化・サイズ上限・累積 100 万文字上限・矩形選択置換に対応）。ピッカー起動 4 API は 1 マクロ最大 20 回上限の対象。
  - **外部実行系 3 名（見送り確定）**: `ExecExternalMacro` / `ExecCommand` / `ExecCommandDialog` はブラウザ制約とセキュリティのため見送り確定（実装なし・コマンド文字列コピー提示等の代替も行わない）。
  - **残り A/B 候補 18 名の精査（5 API 実装 / 13 API 見送り確定 → のち UTF-7 系 3 名・`PutFile`/`InsFile` 2 名を実装）**: `Complete`（アクティブペインで実 `WordCompletionPopup` を表示、全 6 ペイン配線）、`TileWinV` / `TileWinH`（単一ウィンドウ SPA の上下／左右分割 `splitMode` 代替）、`CopyTag`（本家書式 `<パス>(<行>,<桁>)` に合わせ、OS フルパスは捏造せず `<ファイル名>(<行>,<桁>)` をクリップボードへコピー）、`TagMake`（ファイル書込・外部 `ctags` 起動なしのメモリ内 `tags` タブ生成代替）、UTF-7 系 3 名（`UTF7toSJIS` / `SJIStoUTF7` / `FileReopenUTF7`）、および安全代替 2 名（`PutFile` / `InsFile`）を実装。**見送り確定 9 名**: `InsertFolderUsedRecently`（OS フォルダ履歴非保持）、`CascadeWin`（単一ウィンドウ SPA で重なり表示不可）、`AddRefUndoBuffer` / `SetUndoBuffer` / `AppendUndoBufferCursor`（`COpeBuf` 参照カウンタ構造非対応）、`IsIncludeClipboardFormat` / `GetClipboardByFormat` / `SetClipboardByFormat`（Win32 任意クリップボード形式の同期操作不可）、`IsTextSelectingLock`（選択ロック機能未実装のため固定値 `0` 返却を回避）。
  - **仕様照合メモ（本家 `v2.4.3` 一次情報確認）**: `WheelUp`/`WheelDown` コマンドは共通設定 `general.scrollLines`（既定 `3` 行）を参照し、横スクロール `WheelLeft`/`WheelRight` はブラウザから OS 設定 `SPI_GETWHEELSCROLLCHARS` を取得できないため `3` 桁固定。`bEnableExtEol` は本家でも編集中切替が Undo 不整合を招くため非推奨とされており、Web 版では常時有効（トグル UI 未実装）で安全に Unicode 改行を保持する差異を維持。`InsertFileUsedRecently` は本家 C++ 実装本文未確認のため注記付き代替を維持。タブグループ細部（最大数・`TabJointNext/Prev` 端挙動・空グループ・アクティブ選択規則）は `CTabWnd.cpp` 直接未照合のため差異明記を維持。

## 凡例
- `実装済み`: `src/core/macro/MacroEngine.ts` に同名ハンドラが存在
- `未実装`: 優先度 A/B 候補
- `未実装(C2移行: ...)`: ホスト側配線・アプリ内 UI・隔離ストア等で本家と同等動作に代替可能な候補
- `C1(本当に不可能)`: ブラウザ仕様・OS 制約により再現不可能なもの
- `C3(方針判断が必要)`: セキュリティ方針・UX 判断を要するもの（未実装維持）

| 本家 API 名 | 機能コード (`F_*`) | 状態 |
| :--- | :--- | :--- |
| `FileNew` | `F_FILENEW` | 実装済み |
| `FileOpen` | `F_FILEOPEN2` | 実装済み |
| `FileSave` | `F_FILESAVE` | 実装済み |
| `FileSaveAll` | `F_FILESAVEALL` | 実装済み |
| `FileSaveAsDialog` | `F_FILESAVEAS_DIALOG` | 実装済み |
| `FileSaveAs` | `F_FILESAVEAS` | 実装済み |
| `FileClose` | `F_FILECLOSE` | 実装済み |
| `FileCloseOpen` | `F_FILECLOSE_OPEN` | 実装済み |
| `FileReopen` | `F_FILE_REOPEN` | 実装済み |
| `FileReopenSJIS` | `F_FILE_REOPEN_SJIS` | 実装済み |
| `FileReopenJIS` | `F_FILE_REOPEN_JIS` | 実装済み |
| `FileReopenEUC` | `F_FILE_REOPEN_EUC` | 実装済み |
| `FileReopenLatin1` | `F_FILE_REOPEN_LATIN1` | 実装済み |
| `FileReopenUNICODE` | `F_FILE_REOPEN_UNICODE` | 実装済み |
| `FileReopenUNICODEBE` | `F_FILE_REOPEN_UNICODEBE` | 実装済み |
| `FileReopenUTF8` | `F_FILE_REOPEN_UTF8` | 実装済み |
| `FileReopenCESU8` | `F_FILE_REOPEN_CESU8` | 実装済み |
| `FileReopenUTF7` | `F_FILE_REOPEN_UTF7` | 実装済み |
| `Print` | `F_PRINT` | 実装済み |
| `PrintPreview` | `F_PRINT_PREVIEW` | 実装済み |
| `PrintPageSetup` | `F_PRINT_PAGESETUP` | 実装済み |
| `OpenHfromtoC` | `F_OPEN_HfromtoC` | 実装済み |
| `ActivateSQLPLUS` | `F_ACTIVATE_SQLPLUS` | C1(本当に不可能): 外部プロセス(SQL*Plus)起動・制御はブラウザ仕様上不可 |
| `ExecSQLPLUS` | `F_PLSQL_COMPILE_ON_SQLPLUS` | C1(本当に不可能): 外部プロセス(SQL*Plus)実行はブラウザ仕様上不可 |
| `Browse` | `F_BROWSE` | 実装済み |
| `ViewMode` | `F_VIEWMODE` | 実装済み |
| `ReadOnly` | `F_VIEWMODE` | 実装済み |
| `PropertyFile` | `F_PROPERTY_FILE` | 実装済み |
| `ExitAllEditors` | `F_EXITALLEDITORS` | C1(本当に不可能): 他タブ・ブラウザプロセスの強制終了は不可 |
| `ExitAll` | `F_EXITALL` | C1(本当に不可能): アプリプロセス終了はブラウザ仕様上不可 |
| `PutFile` | `F_PUTFILE` | 実装済み |
| `InsFile` | `F_INSFILE` | 実装済み |
| `Char` | `F_WCHAR` | 実装済み |
| `CharIme` | `F_IME_CHAR` | 実装済み |
| `Undo` | `F_UNDO` | 実装済み |
| `Redo` | `F_REDO` | 実装済み |
| `Delete` | `F_DELETE` | 実装済み |
| `DeleteBack` | `F_DELETE_BACK` | 実装済み |
| `WordDeleteToStart` | `F_WordDeleteToStart` | 実装済み |
| `WordDeleteToEnd` | `F_WordDeleteToEnd` | 実装済み |
| `WordCut` | `F_WordCut` | 実装済み |
| `WordDelete` | `F_WordDelete` | 実装済み |
| `LineCutToStart` | `F_LineCutToStart` | 実装済み |
| `LineCutToEnd` | `F_LineCutToEnd` | 実装済み |
| `LineDeleteToStart` | `F_LineDeleteToStart` | 実装済み |
| `LineDeleteToEnd` | `F_LineDeleteToEnd` | 実装済み |
| `CutLine` | `F_CUT_LINE` | 実装済み |
| `DeleteLine` | `F_DELETE_LINE` | 実装済み |
| `DuplicateLine` | `F_DUPLICATELINE` | 実装済み |
| `IndentTab` | `F_INDENT_TAB` | 実装済み |
| `UnindentTab` | `F_UNINDENT_TAB` | 実装済み |
| `IndentSpace` | `F_INDENT_SPACE` | 実装済み |
| `UnindentSpace` | `F_UNINDENT_SPACE` | 実装済み |
| `LTrim` | `F_LTRIM` | 実装済み |
| `RTrim` | `F_RTRIM` | 実装済み |
| `SortAsc` | `F_SORT_ASC` | 実装済み |
| `SortDesc` | `F_SORT_DESC` | 実装済み |
| `Merge` | `F_MERGE` | 実装済み |
| `Up` | `F_UP` | 実装済み |
| `Down` | `F_DOWN` | 実装済み |
| `Left` | `F_LEFT` | 実装済み |
| `Right` | `F_RIGHT` | 実装済み |
| `Up2` | `F_UP2` | 実装済み |
| `Down2` | `F_DOWN2` | 実装済み |
| `WordLeft` | `F_WORDLEFT` | 実装済み |
| `WordRight` | `F_WORDRIGHT` | 実装済み |
| `GoLineTop` | `F_GOLINETOP` | 実装済み |
| `GoLineEnd` | `F_GOLINEEND` | 実装済み |
| `HalfPageUp` | `F_HalfPageUp` | 実装済み |
| `HalfPageDown` | `F_HalfPageDown` | 実装済み |
| `PageUp` | `F_1PageUp` | 実装済み |
| `PageDown` | `F_1PageDown` | 実装済み |
| `GoFileTop` | `F_GOFILETOP` | 実装済み |
| `GoFileEnd` | `F_GOFILEEND` | 実装済み |
| `CurLineCenter` | `F_CURLINECENTER` | 実装済み |
| `CurLineTop` | `F_CURLINETOP` | 実装済み |
| `CurLineBottom` | `F_CURLINEBOTTOM` | 実装済み |
| `MoveHistPrev` | `F_JUMPHIST_PREV` | 実装済み |
| `MoveHistNext` | `F_JUMPHIST_NEXT` | 実装済み |
| `MoveHistSet` | `F_JUMPHIST_SET` | 実装済み |
| `F_WndScrollDown` | `F_WndScrollDown` | 実装済み |
| `F_WndScrollUp` | `F_WndScrollUp` | 実装済み |
| `GoNextParagraph` | `F_GONEXTPARAGRAPH` | 実装済み |
| `GoPrevParagraph` | `F_GOPREVPARAGRAPH` | 実装済み |
| `GoModifyLineNext` | `F_MODIFYLINE_NEXT` | 実装済み |
| `GoModifyLinePrev` | `F_MODIFYLINE_PREV` | 実装済み |
| `MoveCursor` | `F_MOVECURSOR` | 実装済み |
| `MoveCursorLayout` | `F_MOVECURSORLAYOUT` | 実装済み |
| `WheelUp` | `F_WHEELUP` | 実装済み |
| `WheelDown` | `F_WHEELDOWN` | 実装済み |
| `WheelLeft` | `F_WHEELLEFT` | 実装済み |
| `WheelRight` | `F_WHEELRIGHT` | 実装済み |
| `WheelPageUp` | `F_WHEELPAGEUP` | 実装済み |
| `WheelPageDown` | `F_WHEELPAGEDOWN` | 実装済み |
| `WheelPageLeft` | `F_WHEELPAGELEFT` | 実装済み |
| `WheelPageRight` | `F_WHEELPAGERIGHT` | 実装済み |
| `SelectWord` | `F_SELECTWORD` | 実装済み |
| `SelectAll` | `F_SELECTALL` | 実装済み |
| `SelectLine` | `F_SELECTLINE` | 実装済み |
| `BeginSelect` | `F_BEGIN_SEL` | 実装済み |
| `Up_Sel` | `F_UP_SEL` | 実装済み |
| `Down_Sel` | `F_DOWN_SEL` | 実装済み |
| `Left_Sel` | `F_LEFT_SEL` | 実装済み |
| `Right_Sel` | `F_RIGHT_SEL` | 実装済み |
| `Up2_Sel` | `F_UP2_SEL` | 実装済み |
| `Down2_Sel` | `F_DOWN2_SEL` | 実装済み |
| `WordLeft_Sel` | `F_WORDLEFT_SEL` | 実装済み |
| `WordRight_Sel` | `F_WORDRIGHT_SEL` | 実装済み |
| `GoLineTop_Sel` | `F_GOLINETOP_SEL` | 実装済み |
| `GoLineEnd_Sel` | `F_GOLINEEND_SEL` | 実装済み |
| `HalfPageUp_Sel` | `F_HalfPageUp_Sel` | 実装済み |
| `HalfPageDown_Sel` | `F_HalfPageDown_Sel` | 実装済み |
| `PageUp_Sel` | `F_1PageUp_Sel` | 実装済み |
| `PageDown_Sel` | `F_1PageDown_Sel` | 実装済み |
| `GoFileTop_Sel` | `F_GOFILETOP_SEL` | 実装済み |
| `GoFileEnd_Sel` | `F_GOFILEEND_SEL` | 実装済み |
| `GoNextParagraph_Sel` | `F_GONEXTPARAGRAPH_SEL` | 実装済み |
| `GoPrevParagraph_Sel` | `F_GOPREVPARAGRAPH_SEL` | 実装済み |
| `GoModifyLineNext_Sel` | `F_MODIFYLINE_NEXT_SEL` | 実装済み |
| `GoModifyLinePrev_Sel` | `F_MODIFYLINE_PREV_SEL` | 実装済み |
| `BeginBoxSelect` | `F_BEGIN_BOX` | 実装済み |
| `Up_BoxSel` | `F_UP_BOX` | 実装済み |
| `Down_BoxSel` | `F_DOWN_BOX` | 実装済み |
| `Left_BoxSel` | `F_LEFT_BOX` | 実装済み |
| `Right_BoxSel` | `F_RIGHT_BOX` | 実装済み |
| `Up2_BoxSel` | `F_UP2_BOX` | 実装済み |
| `Down2_BoxSel` | `F_DOWN2_BOX` | 実装済み |
| `WordLeft_BoxSel` | `F_WORDLEFT_BOX` | 実装済み |
| `WordRight_BoxSel` | `F_WORDRIGHT_BOX` | 実装済み |
| `GoLogicalLineTop_BoxSel` | `F_GOLOGICALLINETOP_BOX` | 実装済み |
| `GoLineTop_BoxSel` | `F_GOLINETOP_BOX` | 実装済み |
| `GoLineEnd_BoxSel` | `F_GOLINEEND_BOX` | 実装済み |
| `HalfPageUp_BoxSel` | `F_HalfPageUp_BOX` | 実装済み |
| `HalfPageDown_BoxSel` | `F_HalfPageDown_BOX` | 実装済み |
| `PageUp_BoxSel` | `F_1PageUp_BOX` | 実装済み |
| `PageDown_BoxSel` | `F_1PageDown_BOX` | 実装済み |
| `GoFileTop_BoxSel` | `F_GOFILETOP_BOX` | 実装済み |
| `GoFileEnd_BoxSel` | `F_GOFILEEND_BOX` | 実装済み |
| `Cut` | `F_CUT` | 実装済み |
| `Copy` | `F_COPY` | 実装済み |
| `Paste` | `F_PASTE` | 実装済み |
| `CopyAddCRLF` | `F_COPY_ADDCRLF` | 実装済み |
| `CopyCRLF` | `F_COPY_CRLF` | 実装済み |
| `PasteBox` | `F_PASTEBOX` | 実装済み |
| `InsBoxText` | `F_INSBOXTEXT` | 実装済み |
| `InsText` | `F_INSTEXT_W` | 実装済み |
| `AddTail` | `F_ADDTAIL_W` | 実装済み |
| `CopyLines` | `F_COPYLINES` | 実装済み |
| `CopyLinesAsPassage` | `F_COPYLINESASPASSAGE` | 実装済み |
| `CopyLinesWithLineNumber` | `F_COPYLINESWITHLINENUMBER` | 実装済み |
| `CopyColorHtml` | `F_COPY_COLOR_HTML` | 実装済み |
| `CopyColorHtmlWithLineNumber` | `F_COPY_COLOR_HTML_LINENUMBER` | 実装済み |
| `CopyPath` | `F_COPYPATH` | C1(本当に不可能): ブラウザ/File System Access APIではOSフルパス非公開 |
| `CopyDirPath` | `F_COPYDIRPATH` | C1(本当に不可能): ブラウザ/File System Access APIではOS親ディレクトリパス非公開 |
| `CopyFilename` | `F_COPYFNAME` | 実装済み |
| `CopyTag` | `F_COPYTAG` | 実装済み |
| `CopyKeyBindList` | `F_CREATEKEYBINDLIST` | 実装済み |
| `InsertDate` | `F_INS_DATE` | 実装済み |
| `InsertTime` | `F_INS_TIME` | 実装済み |
| `CtrlCodeDialog` | `F_CTRL_CODE_DIALOG` | 実装済み |
| `CtrlCode` | `F_CTRL_CODE` | 実装済み |
| `InsertFileUsedRecently` | `F_INS_FILE_USED_RECENTLY` | 実装済み |
| `InsertFolderUsedRecently` | `F_INS_FOLDER_USED_RECENTLY` | 未実装 |
| `ToLower` | `F_TOLOWER` | 実装済み |
| `ToUpper` | `F_TOUPPER` | 実装済み |
| `ToHankaku` | `F_TOHANKAKU` | 実装済み |
| `ToHankata` | `F_TOHANKATA` | 実装済み |
| `ToZenEi` | `F_TOZENEI` | 実装済み |
| `ToHanEi` | `F_TOHANEI` | 実装済み |
| `ToZenKata` | `F_TOZENKAKUKATA` | 実装済み |
| `ToZenHira` | `F_TOZENKAKUHIRA` | 実装済み |
| `HanKataToZenKata` | `F_HANKATATOZENKATA` | 実装済み |
| `HanKataToZenHira` | `F_HANKATATOZENHIRA` | 実装済み |
| `TABToSPACE` | `F_TABTOSPACE` | 実装済み |
| `SPACEToTAB` | `F_SPACETOTAB` | 実装済み |
| `AutoToSJIS` | `F_CODECNV_AUTO2SJIS` | 実装済み |
| `JIStoSJIS` | `F_CODECNV_EMAIL` | 実装済み |
| `EUCtoSJIS` | `F_CODECNV_EUC2SJIS` | 実装済み |
| `CodeCnvUNICODEtoSJIS` | `F_CODECNV_UNICODE2SJIS` | 実装済み |
| `CodeCnvUNICODEBEtoSJIS` | `F_CODECNV_UNICODEBE2SJIS` | 実装済み |
| `UTF8toSJIS` | `F_CODECNV_UTF82SJIS` | 実装済み |
| `UTF7toSJIS` | `F_CODECNV_UTF72SJIS` | 実装済み |
| `SJIStoJIS` | `F_CODECNV_SJIS2JIS` | 実装済み |
| `SJIStoEUC` | `F_CODECNV_SJIS2EUC` | 実装済み |
| `SJIStoUTF8` | `F_CODECNV_SJIS2UTF8` | 実装済み |
| `SJIStoUTF7` | `F_CODECNV_SJIS2UTF7` | 実装済み |
| `Base64Decode` | `F_BASE64DECODE` | 実装済み |
| `Uudecode` | `F_UUDECODE` | 実装済み |
| `SearchDialog` | `F_SEARCH_DIALOG` | 実装済み |
| `SearchNext` | `F_SEARCH_NEXT` | 実装済み |
| `SearchPrev` | `F_SEARCH_PREV` | 実装済み |
| `ReplaceDialog` | `F_REPLACE_DIALOG` | 実装済み |
| `Replace` | `F_REPLACE` | 実装済み |
| `ReplaceAll` | `F_REPLACE_ALL` | 実装済み |
| `SearchClearMark` | `F_SEARCH_CLEARMARK` | 実装済み |
| `SearchStartPos` | `F_JUMP_SRCHSTARTPOS` | 実装済み |
| `Grep` | `F_GREP` | 実装済み |
| `GrepReplace` | `F_GREP_REPLACE` | 実装済み |
| `Jump` | `F_JUMP` | 実装済み |
| `Outline` | `F_OUTLINE` | 実装済み |
| `TagJump` | `F_TAGJUMP` | 実装済み |
| `TagJumpBack` | `F_TAGJUMPBACK` | 実装済み |
| `TagMake` | `F_TAGS_MAKE` | 実装済み |
| `DirectTagJump` | `F_DIRECT_TAGJUMP` | 実装済み |
| `KeywordTagJump` | `F_TAGJUMP_KEYWORD` | 実装済み |
| `Compare` | `F_COMPARE` | 実装済み |
| `DiffDialog` | `F_DIFF_DIALOG` | 実装済み |
| `Diff` | `F_DIFF` | 実装済み |
| `DiffNext` | `F_DIFF_NEXT` | 実装済み |
| `DiffPrev` | `F_DIFF_PREV` | 実装済み |
| `DiffReset` | `F_DIFF_RESET` | 実装済み |
| `BracketPair` | `F_BRACKETPAIR` | 実装済み |
| `BookmarkSet` | `F_BOOKMARK_SET` | 実装済み |
| `BookmarkNext` | `F_BOOKMARK_NEXT` | 実装済み |
| `BookmarkPrev` | `F_BOOKMARK_PREV` | 実装済み |
| `BookmarkReset` | `F_BOOKMARK_RESET` | 実装済み |
| `BookmarkView` | `F_BOOKMARK_VIEW` | 実装済み |
| `BookmarkPattern` | `F_BOOKMARK_PATTERN` | 実装済み |
| `FuncListNext` | `F_FUNCLIST_NEXT` | 実装済み |
| `FuncListPrev` | `F_FUNCLIST_PREV` | 実装済み |
| `ChgmodINS` | `F_CHGMOD_INS` | 実装済み |
| `ChgCharSet` | `F_CHG_CHARSET` | 実装済み |
| `ChgmodEOL` | `F_CHGMOD_EOL` | 実装済み |
| `CancelMode` | `F_CANCEL_MODE` | 実装済み |
| `ExecExternalMacro` | `F_EXECEXTMACRO` | C3(見送り確定): 外部マクロの読込・実行はブラウザ制約とセキュリティ方針のため見送り確定 |
| `ShowToolbar` | `F_SHOWTOOLBAR` | 実装済み |
| `ShowFunckey` | `F_SHOWFUNCKEY` | 実装済み |
| `ShowTab` | `F_SHOWTAB` | 実装済み |
| `ShowStatusbar` | `F_SHOWSTATUSBAR` | 実装済み |
| `ShowMiniMap` | `F_SHOWMINIMAP` | 実装済み |
| `TypeList` | `F_TYPE_LIST` | 実装済み |
| `ChangeType` | `F_CHANGETYPE` | 実装済み |
| `OptionType` | `F_OPTION_TYPE` | 実装済み |
| `OptionCommon` | `F_OPTION` | 実装済み |
| `SelectFont` | `F_FONT` | 実装済み |
| `SetFontSize` | `F_SETFONTSIZE` | 実装済み |
| `WrapWindowWidth` | `F_WRAPWINDOWWIDTH` | 実装済み |
| `OptionFavorite` | `F_FAVORITE` | 実装済み |
| `SetMsgQuoteStr` | `F_SET_QUOTESTRING` | 実装済み |
| `TextWrapMethod` | `F_TEXTWRAPMETHOD` | 実装済み |
| `SelectCountMode` | `F_SELECT_COUNT_MODE` | 実装済み |
| `ExecCommand` | `F_EXECMD` | C3(見送り確定): 外部コマンド実行はブラウザ制約とセキュリティ方針のため見送り確定 |
| `ExecCommandDialog` | `F_EXECMD_DIALOG` | C3(見送り確定): 外部コマンドダイアログ起動はブラウザ制約とセキュリティ方針のため見送り確定 |
| `RMenu` | `F_MENU_RBUTTON` | 実装済み |
| `CustMenu1` | `F_CUSTMENU_1` | 実装済み |
| `CustMenu2` | `F_CUSTMENU_2` | 実装済み |
| `CustMenu3` | `F_CUSTMENU_3` | 実装済み |
| `CustMenu4` | `F_CUSTMENU_4` | 実装済み |
| `CustMenu5` | `F_CUSTMENU_5` | 実装済み |
| `CustMenu6` | `F_CUSTMENU_6` | 実装済み |
| `CustMenu7` | `F_CUSTMENU_7` | 実装済み |
| `CustMenu8` | `F_CUSTMENU_8` | 実装済み |
| `CustMenu9` | `F_CUSTMENU_9` | 実装済み |
| `CustMenu10` | `F_CUSTMENU_10` | 実装済み |
| `CustMenu11` | `F_CUSTMENU_11` | 実装済み |
| `CustMenu12` | `F_CUSTMENU_12` | 実装済み |
| `CustMenu13` | `F_CUSTMENU_13` | 実装済み |
| `CustMenu14` | `F_CUSTMENU_14` | 実装済み |
| `CustMenu15` | `F_CUSTMENU_15` | 実装済み |
| `CustMenu16` | `F_CUSTMENU_16` | 実装済み |
| `CustMenu17` | `F_CUSTMENU_17` | 実装済み |
| `CustMenu18` | `F_CUSTMENU_18` | 実装済み |
| `CustMenu19` | `F_CUSTMENU_19` | 実装済み |
| `CustMenu20` | `F_CUSTMENU_20` | 実装済み |
| `CustMenu21` | `F_CUSTMENU_21` | 実装済み |
| `CustMenu22` | `F_CUSTMENU_22` | 実装済み |
| `CustMenu23` | `F_CUSTMENU_23` | 実装済み |
| `CustMenu24` | `F_CUSTMENU_24` | 実装済み |
| `SplitWinV` | `F_SPLIT_V` | 実装済み |
| `SplitWinH` | `F_SPLIT_H` | 実装済み |
| `SplitWinVH` | `F_SPLIT_VH` | 実装済み |
| `WinMaximize` | `F_WINMAXIMIZE` | C1(本当に不可能): OSウィンドウ最大化制御はブラウザ仕様上不可 |
| `WinMinimize` | `F_WINMINIMIZE` | C1(本当に不可能): OSウィンドウ最小化制御はブラウザ仕様上不可 |
| `WinRestore` | `F_WINRESTORE` | C1(本当に不可能): OSウィンドウ復元制御はブラウザ仕様上不可 |
| `WinClose` | `F_WINCLOSE` | 実装済み |
| `WinCloseAll` | `F_WIN_CLOSEALL` | 実装済み |
| `CascadeWin` | `F_CASCADE` | 未実装 |
| `TileWinV` | `F_TILE_V` | 実装済み |
| `TileWinH` | `F_TILE_H` | 実装済み |
| `NextWindow` | `F_NEXTWINDOW` | 実装済み |
| `PrevWindow` | `F_PREVWINDOW` | 実装済み |
| `WindowList` | `F_WINLIST` | 実装済み |
| `MaximizeV` | `F_MAXIMIZE_V` | C1(本当に不可能): OSウィンドウ縦最大化はブラウザ仕様上不可 |
| `MaximizeH` | `F_MAXIMIZE_H` | C1(本当に不可能): OSウィンドウ横最大化はブラウザ仕様上不可 |
| `MinimizeAll` | `F_MINIMIZE_ALL` | C1(本当に不可能): 全OSウィンドウ最小化はブラウザ仕様上不可 |
| `ReDraw` | `F_REDRAW` | 実装済み |
| `ActivateWinOutput` | `F_WIN_OUTPUT` | C1(本当に不可能): 外部アウトプットウィンドウ切替は不可 |
| `TraceOut` | `F_TRACEOUT` | 実装済み |
| `WindowTopMost` | `F_TOPMOST` | C1(本当に不可能): 最前面固定はブラウザ仕様上不可 |
| `GroupClose` | `F_GROUPCLOSE` | 実装済み |
| `NextGroup` | `F_NEXTGROUP` | 実装済み |
| `PrevGroup` | `F_PREVGROUP` | 実装済み |
| `TabMoveRight` | `F_TAB_MOVERIGHT` | 実装済み |
| `TabMoveLeft` | `F_TAB_MOVELEFT` | 実装済み |
| `TabSeparate` | `F_TAB_SEPARATE` | C1(本当に不可能): タブの別OSプロセス分離は不可 |
| `TabJointNext` | `F_TAB_JOINTNEXT` | C1(本当に不可能): 別OSウィンドウとのタブ結合は不可 |
| `TabJointPrev` | `F_TAB_JOINTPREV` | C1(本当に不可能): 別OSウィンドウとのタブ結合は不可 |
| `TabCloseOther` | `F_TAB_CLOSEOTHER` | 実装済み |
| `TabCloseLeft` | `F_TAB_CLOSELEFT` | 実装済み |
| `TabCloseRight` | `F_TAB_CLOSERIGHT` | 実装済み |
| `Complete` | `F_HOKAN` | 実装済み |
| `ToggleKeyHelpSearch` | `F_TOGGLE_KEY_SEARCH` | 実装済み |
| `HelpContents` | `F_HELP_CONTENTS` | C1(本当に不可能): Win32 .chm ヘルプ表示はブラウザ仕様上不可 |
| `HelpSearch` | `F_HELP_SEARCH` | C1(本当に不可能): Win32 .chm ヘルプ検索はブラウザ仕様上不可 |
| `CommandList` | `F_MENU_ALLFUNC` | 実装済み |
| `ExtHelp1` | `F_EXTHELP1` | C1(本当に不可能): 外部ヘルプ実行ファイル起動は不可 |
| `ExtHtmlHelp` | `F_EXTHTMLHELP` | C1(本当に不可能): Win32 HTML Help API (.chm) は不可 |
| `About` | `F_ABOUT` | 実装済み |
| `StatusMsg` | `F_STATUSMSG` | 実装済み |
| `MsgBeep` | `F_MSGBEEP` | C1(本当に不可能): 自動再生ポリシー・隔離iframe制約でWin32ビープ再現保証不可 |
| `CommitUndoBuffer` | `F_COMMITUNDOBUFFER` | 実装済み |
| `AddRefUndoBuffer` | `F_ADDREFUNDOBUFFER` | 未実装 |
| `SetUndoBuffer` | `F_SETUNDOBUFFER` | 未実装 |
| `AppendUndoBufferCursor` | `F_APPENDUNDOBUFFERCURSOR` | 未実装 |
| `ClipboardEmpty` | `F_CLIPBOARDEMPTY` | C1(本当に不可能): 権限のない環境からOSクリップボード消去を確実に保証不可 |
| `SetViewTop` | `F_SETVIEWTOP` | 実装済み |
| `SetViewLeft` | `F_SETVIEWLEFT` | 実装済み |
| `GetFilename` | `F_GETFILENAME` | 実装済み |
| `GetSaveFilename` | `F_GETSAVEFILENAME` | 実装済み |
| `GetSelectedString` | `F_GETSELECTED` | 実装済み |
| `ExpandParameter` | `F_EXPANDPARAMETER` | 実装済み |
| `GetLineStr` | `F_GETLINESTR` | 実装済み |
| `GetLineCount` | `F_GETLINECOUNT` | 実装済み |
| `ChangeTabWidth` | `F_CHGTABWIDTH` | 実装済み |
| `IsTextSelected` | `F_ISTEXTSELECTED` | 実装済み |
| `GetSelectLineFrom` | `F_GETSELLINEFROM` | 実装済み |
| `GetSelectColmFrom` | `F_GETSELCOLUMNFROM` | 実装済み |
| `GetSelectColumnFrom` | `F_GETSELCOLUMNFROM` | 実装済み |
| `GetSelectLineTo` | `F_GETSELLINETO` | 実装済み |
| `GetSelectColmTo` | `F_GETSELCOLUMNTO` | 実装済み |
| `GetSelectColumnTo` | `F_GETSELCOLUMNTO` | 実装済み |
| `IsInsMode` | `F_ISINSMODE` | 実装済み |
| `GetCharCode` | `F_GETCHARCODE` | 実装済み |
| `GetLineCode` | `F_GETLINECODE` | 実装済み |
| `IsPossibleUndo` | `F_ISPOSSIBLEUNDO` | 実装済み |
| `IsPossibleRedo` | `F_ISPOSSIBLEREDO` | 実装済み |
| `ChangeWrapColm` | `F_CHGWRAPCOLUMN` | 実装済み |
| `ChangeWrapColumn` | `F_CHGWRAPCOLUMN` | 実装済み |
| `IsCurTypeExt` | `F_ISCURTYPEEXT` | 実装済み |
| `IsSameTypeExt` | `F_ISSAMETYPEEXT` | 実装済み |
| `InputBox` | `F_INPUTBOX` | 実装済み |
| `MessageBox` | `F_MESSAGEBOX` | 実装済み |
| `ErrorMsg` | `F_ERRORMSG` | 実装済み |
| `WarnMsg` | `F_WARNMSG` | 実装済み |
| `InfoMsg` | `F_INFOMSG` | 実装済み |
| `OkCancelBox` | `F_OKCANCELBOX` | 実装済み |
| `YesNoBox` | `F_YESNOBOX` | 実装済み |
| `CompareVersion` | `F_COMPAREVERSION` | 実装済み |
| `Sleep` | `F_MACROSLEEP` | C1(本当に不可能): Worker同期待機はCPU消費・5秒タイムアウトと競合 |
| `FileOpenDialog` | `F_FILEOPENDIALOG` | 実装済み |
| `FileSaveDialog` | `F_FILESAVEDIALOG` | 実装済み |
| `FolderDialog` | `F_FOLDERDIALOG` | 実装済み |
| `GetClipboard` | `F_GETCLIPBOARD` | 実装済み |
| `SetClipboard` | `F_SETCLIPBOARD` | 実装済み |
| `LayoutToLogicLineNum` | `F_LAYOUTTOLOGICLINENUM` | 実装済み |
| `LogicToLayoutLineNum` | `F_LOGICTOLAYOUTLINENUM` | 実装済み |
| `LineColumnToIndex` | `F_LINECOLUMNTOINDEX` | 実装済み |
| `LineIndexToColumn` | `F_LINEINDEXTOCOLUMN` | 実装済み |
| `GetCookie` | `F_GETCOOKIE` | 実装済み |
| `GetCookieDefault` | `F_GETCOOKIEDEFAULT` | 実装済み |
| `SetCookie` | `F_SETCOOKIE` | 実装済み |
| `DeleteCookie` | `F_DELETECOOKIE` | 実装済み |
| `GetCookieNames` | `F_GETCOOKIENAMES` | 実装済み |
| `SetDrawSwitch` | `F_SETDRAWSWITCH` | 実装済み |
| `GetDrawSwitch` | `F_GETDRAWSWITCH` | 実装済み |
| `IsShownStatus` | `F_ISSHOWNSTATUS` | 実装済み |
| `GetStrWidth` | `F_GETSTRWIDTH` | 実装済み |
| `GetStrLayoutLength` | `F_GETSTRLAYOUTLENGTH` | 実装済み |
| `GetDefaultCharLength` | `F_GETDEFAULTCHARLENGTH` | 実装済み |
| `IsIncludeClipboardFormat` | `F_ISINCLUDECLIPBOARDFORMAT` | 未実装 |
| `GetClipboardByFormat` | `F_GETCLIPBOARDBYFORMAT` | 未実装 |
| `SetClipboardByFormat` | `F_SETCLIPBOARDBYFORMAT` | 未実装 |
| `GetLineAttribute` | `F_GETLINEATTRIBUTE` | 実装済み |
| `IsTextSelectingLock` | `F_ISTEXTSELECTINGLOCK` | 未実装 |
| `GetViewLines` | `F_GETVIEWLINES` | 実装済み |
| `GetViewColumns` | `F_GETVIEWCOLUMNS` | 実装済み |
| `CreateMenu` | `F_CREATEMENU` | 実装済み |
| `GetViewTop` | `F_GETVIEWTOP` | 実装済み |
| `ChangeInsertSpace` | `F_CHGINSSPACE` | 実装済み |
