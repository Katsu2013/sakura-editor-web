# WebApp01 (サクラエディタ Web SPA クローン) エージェント開発ガイド

本リポジトリは **サクラエディタ 32bit Ver. 2.4.3.7173** の動作・外観・仕様・入出力ファイル形式をブラウザ上で再現する Web SPA（React + TypeScript + Vite + Canvas 描画）である。

---

## 1. 仕様・設計の大原則（絶対規約）

- **ブラウザ動作上の制約を除き、本家サクラエディタ 32bit Ver. 2.4.3.7173 との互換性を目標とする（到達範囲は実測値で管理する）**
  - 一般的な Web エディタや VS Code の挙動・独自フォーマット（JSON 等）に妥協せず、本家サクラエディタ Ver. 2.4.3.7173 の実機仕様・ファイル形式（一次情報: `sakura-editor/sakura` `v2.4.3` タグ）に合わせることを目標とする。
  - **現状の到達範囲（実測値）**:
    - 機能コード表（`src/core/config/SakuraFunctionCodes.ts`）: 登録 334 件のうち、本家 `Funccode_x.hsrc` 一致 **322 件**（本家 `30000..32767` 非コメント全 **366 件**／範囲マーカー 5 件除外の実コマンド **361 件**中のサブセット、未登録 **39 件**［A: 14（見送り済みのみ） / B: 0 / C1: 24 / C3: 1（`F_EXECMD` 見送り確定）］）、Web版独自（非衝突域 `60001..60012`）**12 件**。コマンド一覧（`ALL_COMMANDS`）**333 件**・`handleExecuteCommand` **307 グループ**（case ラベル 367、双方向差分 0 件。詳細は `docs/command-compatibility.md`）。
    - アウトライン解析種別（`EOutlineType`）: `0..16`（`C/C++=1`、`C++=16` 含む）および `FILETREE=20` は本家 `CType.h` 一致（`17`=`OUTLINE_CODEMAX` は種別として扱わない）。
    - マクロ API: 本家 `CSMacroMgr.cpp`（`v2.4.3`）有効定義 **379 名**（英字・`_` 始まり、`//` コメントアウト 4 名除外）中 同名実装 **343 名（90.5%）**・未実装 **36 名**（A/B 候補 9［見送り確定のみ］・C1 不可能 24・C3 外部実行 3［見送り確定］、到達可能上限 355/379 = 93.7%。数字始まり 6 名を含む **385 名**基準では **89.1%**。`FileOpen`/`FileSaveAs`/`PutFile`/`InsFile` は引数 OS パスを参照情報のみとして扱いユーザーピッカー選択ファイル限定、`OpenHfromtoC` は開いているタブ内限定。`ExecExternalMacro`/`ExecCommand`/`ExecCommandDialog` と `F_EXECMD` はブラウザ制約とセキュリティのため見送り確定。`PrintDialog` は L70 コメントアウトのため集計外の互換別名。`YesNoBox` / `OkCancelBox` / `InputBox` / `CreateMenu` / `FileOpenDialog` / `FileSaveDialog` / `FolderDialog` は `public/sw.js`（`v8`）の COOP/COEP ヘッダー付与で本番動作する `SharedArrayBuffer` 同期実装［自動リロードなし・次回訪問/再読込から有効、非対応環境では明示エラー。`FileSaveDialog` は `showSaveFilePicker()` を使わず入力モーダルでファイル名のみ返却、`GetSaveFilename` は本家どおり保存時自動実行マクロ専用で通常時は常に `""` を返す］。詳細は `docs/macro-api-compatibility.md`）。未対応コマンドを「完全サポート」と記載しない。
    - 文字コード: `Shift_JIS` / `EUC-JP` / `ISO-2022-JP` / `UTF-8` / `UTF-8-BOM` / `UTF-16LE` / `UTF-16BE` / `UTF-7`（自前 RFC 2152 コーデック・**自動判別非対象**・EditorConfig 拡張 `charset=utf-7` 対応） / `CESU-8` / `Latin1` 対応。`UTF-7` はエンコード時に Set O 文字をシフト出力し、HTML プレビューへはデコード済み文字列のみを渡す。
  - **操作・描画仕様の例**: 未選択時 `Ctrl+C`（F8）で現在行全体（改行含む）をコピー、単一行選択時の `Tab` 挙動、ソフトタブ（SPACE 挿入）、逆インデント（`Shift+Tab`）の空白幅補正、全角括弧ジャンプ、循環検索時のステータスバー通知、印刷ヘッダー/フッター位置マクロ（`&l`, `&c`, `&r`）、強調キーワード／正規表現キーワードのみによる厳密な色分け（ハードコードによる勝手な装飾の禁止）。
  - **設定ファイル形式（本家形式のみ・JSON 廃止）**:
    - すべての設定インポート／エクスポートは本家形式のみを対象とする（`sakura.ini` / タイプ別設定 `.ini` / 色設定 `.col` / 正規表現キーワード `.rkw` / 強調キーワード `.kwd` / アウトラインルールファイル `.rule`・`.rul` / キーワードヘルプ `.khp` / キー割り当て `.key` / メニュー `.mnu`）。
    - タイプ別設定 `.ini` は本家 2.4.3.7173 の形式に合わせる（1行目 `; タイプ別設定 Ver1` + `[Types]`（`nInts` 12要素パック・`C[LNO]`/`C[MRK]`/`C[NUM]`/`C[BRC]`/`C[EOL]`/`C[KWA]`/`C[RKA]`/`C[CMT]`/`C[SQT]`/`C[WQT]` 等、`bUseTypeFont=0` 時は `lfFaceName=` 空文字、ON 時は単一フォント名 1 種類のみ）+ `[TypeEx]` + `[Info]`（`szVersion=2.4.3.7173`・`vStructureVersion=182`＋末尾空行））。
    - 色設定 `.col`（`; テキストエディタ色設定 Ver3` + `[SakuraColor]`）、正規表現キーワード `.rkw`（`// 正規表現キーワード Ver1` + `RxKey[NNN]=<色コード>,/<パターン>/k`）、強調キーワード `.kwd`（`// <セット名> キーワード定義ファイル` + `// CASE=True|False`）、キーワードヘルプ `.khp`（`単語1,単語2 /// 説明文` + `; コメント`）、キー割り当て `.key`（`// テキストエディタキー設定 Ver2 Count=N` + `[KeyBind]` `KeyBind[NNN]=<4桁VK>,<8修飾スロット機能名>,<キー名>`）、メインメニュー `.mnu`（`; メインメニュー設定 Ver1` + `[MainMenu]` `MM[NNN]=level,type,EFunctionCode,accessKey,label`）、カスタムメニュー `.mnu`（`; カスタムメニュー設定 Ver1` + `[CustMenu]` `szCMName` / `nCMCount` / `nCMIF[mm][ii]` / `cCMIK[mm][ii]`）、共通設定 `sakura.ini` は本家形式ベースで読み書きする（本家の全キー・全セクションの完全網羅は未達成）。
    - アウトライン解析方法の標準ルールは本家 `EOutlineType`（`0..16`）を基準とし独自項目（Markdown 等）を混入させない。Markdown 等の見出し解析は本家互換のルールファイル（`nDefaultOutline=12` + `szOutlineRuleFilename` + `;Mode=Regex` / `///` / `,Lv=N` 形式 `.rule`）で実現し、タイプ別設定エクスポート時には関連 `.kwd` / `.rule` も同時出力する。ファイル名の `/` は本家同様の全角 `／` に変換する。
    - 色値は Win32 `COLORREF` 順（`BBGGRR`）、出力は UTF-8 (BOM付) + CRLF、読み込み時は `CharEncoding.decode()` で Shift_JIS / UTF-8 / UTF-8-BOM / UTF-16LE / UTF-16BE 等を自動判別する。
  - **編集セッションの IndexedDB 永続化・作業再開**:
    - 画面上で編集中の全タブ（未保存内容・文字コード・改行コード・カーソル位置・ブックマーク・タイプ別設定ID・アクティブタブ・画面分割状態）は `src/core/storage/SessionStore.ts` 経由で **IndexedDB** へ自動保存し、ブラウザを閉じて開き直しても直前の作業状態からシームレスに再開できるようにする（保存済み `FileSystemFileHandle` も `FileHandleStore` から再紐付け）。
  - **ファイル保存・文字コード互換**:
    - 「名前を付けて保存」は `SaveAsDialog` を経由し、文字コード（`Shift_JIS` / `ISO-2022-JP` / `EUC-JP` / `UTF-16LE` / `UTF-16BE` / `UTF-8`）、BOM 有無、改行コード（`変換しない` / `CRLF` / `LF` / `CR`）を選択可能とする。
    - 新規作成時は共通設定の `defaultEncoding` / `defaultBom` / `defaultLineEnding` を反映する。
  - **マクロ記録・読み込み・実行の現状**:
    - キーマクロ記録は本家 `.mac` 形式（`//キーボードマクロのファイル` + `S_*` コマンド + `S_ReDraw(0);`）で出力する。
    - マクロファイル（`.mac` / `.js`）の読み込みは `CharEncoding.decode()` で Shift_JIS / UTF-8 / UTF-16 等を自動判別し、保存時も文字コード（既定 `Shift_JIS`）・改行コードを選択可能とする。
    - マクロ実行エンジンは本家 `.mac` の `(0)` ダミー引数・`S_Char(code)`・`S_ReDraw(0)`・ビットフラグ付き `SearchNext` / `ReplaceAll` および主要な `.js` API（本家 385 名中 93 名実装、24.2%）に対応する。未実装の 292 名は段階的に拡充対象とする。
  - **ブラウザ制約として明確に対象外とする領域**:
    - Windows レジストリ操作、エクスプローラー右クリック統合、`.chm` ヘルプ、ネイティブ Win32 DLL プラグイン、VBScript（`.vbs`）/ ActiveX（`WScript.Shell` / `Scripting.FileSystemObject`）、バイナリ `LOGFONT` 構造体。
- **改行コードの保護**
  - ファイルごとの改行コード（`CRLF` / `LF` / `CR`）を保持し、編集・コピー・一括置換・マクロ実行などで `\n` 固定に汚染しない。

---

## 2. アーキテクチャ固有の規約（再発防止ルール）

### 2.1 `EditorView` の全ペイン配線
- `src/App.tsx` には `<EditorView />` が **6箇所**（4分割用 4ペイン + 通常ペイン + 2分割ペイン）存在する。
- `EditorView` に新しい props（コールバックや設定など）を追加した場合、**全6箇所すべてに漏れなく配線する**こと。

### 2.2 Undo 履歴の徹底
- バッファ内容または改行コードを変更するあらゆる操作（文字入力、削除、貼付、切取、インデント、一括置換、改行コード変換ダイアログ適用、名前を付けて保存での改行変換、マクロ実行など）の前に、必ず `pushUndoState()` または `onBeforeChange()` を呼び出す。

### 2.3 `TextBuffer` のバージョンと描画同期
- `src/core/buffer/TextBuffer.ts` の内容を直接変更するメソッド（例：改行コード一括変換）を追加・修正した場合は、必ずバッファのバージョンをインクリメントし、`LineMap` 再構築および Canvas 再描画が確実に走るようにする。
- 検索件数やレイアウトなど、可変の `TextBuffer` から値を計算するキャッシュは、バッファの参照と `getVersion()` の両方で更新を判定する。

### 2.4 矩形選択（BoxSelect）の分岐
- 選択範囲に対する削除・切り取り・貼り付け・文字入力などの編集処理では、通常選択だけでなく必ず `selection.isBoxSelect`（`boxStartCol` / `boxEndCol`）の分岐を処理する。

### 2.5 ダイアログの state 同期・静的インポート
- ダイアログコンポーネント（`src/ui/components/Dialogs/*.tsx`）は、ダイアログを開いた際（`isOpen`）および対象タブの props（文字コード、改行コード、タイプ別設定など）が変化した際に、内部 state を必ず再同期する。タブ切替後に別ファイルの古い値が残らないようにする。
- ダイアログは `React.lazy` + `<React.Suspense fallback={null}>` + `<DialogErrorBoundary>` で遅延読み込みする（条件付きマウント `{is*Open && (...)}` を徹底し、チャンク読み込み失敗時はエラーUIから復帰可能にする）。

### 2.6 React Refs と OxLint / React Compiler 規約
- `src/ui/components/EditorView.tsx` の `bridgeHandlersRef` など、最新 props / コールバックを `useRef` 経由で参照する場合は、**レンダー本体ではなく `useEffect` 内で `ref.current` を更新する**（`react(refs)` 警告回避）。

### 2.7 マクロエンジン（`MacroEngine.ts`）のサンドボックス制約
- `src/core/macro/MacroEngine.ts` は純粋コマンド列を `eval`/`Function` なしで直接実行し、任意 JS 構文を含むマクロは opaque-origin `sandbox="allow-scripts"` iframe + CSP (`connect-src 'none'`) + Web Worker 内で `"use strict"` 付き `new Function(...)` により隔離実行する。
- 仮引数名リストに strict mode 予約語（`eval`, `arguments` 等）を含めないこと。

### 2.8 保存・復元・編集時のデータ保全
- 通常保存と「変換しない」は各行の改行を保持する。保存前に文字コード変換による欠落を検知し、バックアップが有効な既存ファイルの上書きでは、保存先の原バイトを退避してから書き込む。保存の取消・失敗時は本文、Undo 履歴、保存済み状態を保持する。
- 開き直しでは対象ファイルの読み取りとデコードが成功してから本文を置き換える。ファイルハンドル、自動保存、回復データはタブまたは文書の固有 ID で識別する。自動保存には文字コードと改行コードも保持する。
- 切り取りではクリップボードへの書き込み成功後に削除する。貼り付けなどの置換は、挿入に失敗した場合も元の選択内容が残るようにする。非同期処理の後に編集する場合は、対象文書と版数を確認してから適用する。

### 2.9 コマンドの入口と編集可否
- 同じコマンドはメニュー、ショートカット、ツールバーなどから同じ処理につなぐ。現在行や選択を使う処理はアクティブペインを対象とし、本文の変更前にビューモードと対象範囲を確認する。

---

## 3. 検証・テストルール

コード変更後は、完了報告の前に必ず以下 3 つすべてを実行してパスさせること。

1. **単体・統合テスト**: `npm.cmd test`（Vitest 全件パス）
2. **静的解析**: `npm.cmd run lint`（OxLint エラー 0 件）
3. **型検査 & 本番ビルド**: `npm.cmd run build`（`tsc -b && vite build` 成功）

- `src/core/` 配下のコアロジック（バッファ、検索・置換、レイアウト、エンコーディング、設定 INI、マクロ、印刷など）を修正・追加した場合は、対応する `src/core/**/__tests__/*.test.ts` に回帰テストを追加する。
- 本プロジェクトは Windows / PowerShell 環境で運用されている（`npm` は ExecutionPolicy で失敗するため `npm.cmd` を使用する）。
- ローカル専用の残件監査チェックリスト（`local-docs/remaining_issues_and_audit.md`、Git 管理外）に既知の残件、優先度、受入条件、未確認事項を記録する。 GitHub へプッシュしないこと。
- **コミット＆プッシュのゲート**: 既知の重大な問題（P0 / P1 のデータ保全・互換・性能不具合など）が残っている状態では、ユーザーからの明示的な指示がない限りコミット＆プッシュを行わないこと。またユーザーからコミット＆プッシュの指示があった場合も、未解決の大きな問題があれば事前に状況を明示して確認すること。

---

## 4. 利用可能なプロジェクトスキル

- **`.agents/skills/sakura-release-audit/SKILL.md`**: リリース版品質・サクラエディタ仕様の網羅監査とレポート生成を行う際に使用。
- **`.agents/skills/add-editor-command/SKILL.md`**: 新しいエディタコマンドやショートカットを追加する際の配線漏れ防止チェックリストとして使用。
