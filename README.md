# 🌸 Sakura Editor Web (非公式 Web クローン / Unofficial)

🌐 **公開URL**: <https://katsu2013.github.io/sakura-editor-web/>（無料・インストール不要）

> [!NOTE]
> **非公式プロジェクトについて:** 本アプリケーションは、Windows向けテキストエディタ「サクラエディタ（Sakura Editor / 参考バージョン 2.4.3.7173）」の操作性やクラシックUIを参考に、React 19 + TypeScript + HTML5 Canvas でゼロから独立実装した**非公式のWebクローン**です。本家サクラエディタ開発プロジェクト（Sakura-Editor Project）とは無関係であり、本家のソースコード・バイナリ・画像資産は含まれていません。

[![Version](https://img.shields.io/badge/version-2.4.3-pink.svg)](package.json)
[![React](https://img.shields.io/badge/React-19.2-61dafb.svg)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.x-blue.svg)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-8.x-646cff.svg)](https://vite.dev/)
[![License](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

---

## 📖 概要 (Overview)

長年にわたり多くの開発者・執筆者に愛用されてきた国産テキストエディタ「サクラエディタ」の外観・操作性・記号描画・設定体系を参考に、ブラウザ環境（SPA）上で再実装した非公式プロジェクトです。

HTML5 Canvas 2D 仮想レンダリングエンジンと、不可視 Native Input Bridge による日本語 IME インライン入力を備え、ブラウザ上で軽快な編集体験を目指しています。

---

## ✨ 主な機能 (Key Features)

* **Win32 Classic UI の再現**:
  * タイトルバー（未保存マーク `*`、ドキュメントタイトル同期）
  * メニューバー（ファイル〜ヘルプの8大メニュー、アクセスキー `Alt+キー`、動的グレーアウト、サブメニュー）
  * ツールバー（独自作成の Win32 風 SVG アイコン & Lucide アイコン、クラシック/フラットボタンスタイル切替、有効/無効状態同期）
  * タブバー（上部/下部配置切替、右端ドロップダウン `▼` & タブ終了 `✕`、右クリックコンテキストメニュー）
  * **ファンクションキーバー**（`F1`〜`F12`、`Shift` 押下時 `S+F1..S+F12`、`Ctrl` 押下時 `C+F1..C+F12` の動的ラベル切り替えと直接実行）
  * ステータスバー（選択文字/行数連動、カーソル行・桁ジャンプ、文字コード/改行指定、INS/OVR、REC表示）
* **Canvas 2D 描画エンジン**:
  * 仮想スクロール最適化（大きなテキストファイルでも軽快に描画）
  * 桁ルーラー（10桁目盛り数字、5桁中目盛り、1桁ドット、折り返し赤三角マーカー、下端青実線 `#0000cc`）
  * 行番号・Gutter（論理行/表示行切替、青色しおりバッジ、緑色変更行バー、DIFF差分マーカー）
  * **サクラエディタ風の特殊記号可視化**:
    * 全角空白: SeaGreen枠 `□`（`#2e8b57`）
    * 半角空白: 中黒 `·`
    * TAB: RoyalBlue水平矢印 `────>`（`#4169e1`）
    * 改行: CRLF（DarkCyan `↲`）、LF（`↓`）、CR（`←`）
    * **[EOF] 記号**: ティール色角丸バッジ `[EOF]` ＋ ウィンドウ全幅に伸びる青下線（`#0000cc`）
* **編集 & 文字種変換**:
  * 矩形選択（`Alt`+ドラッグ）、矩形貼り付け（`Shift+F9`）、矩形文字種変換
  * 文字種変換（大文字/小文字、全角/半角、カタカナ/ひらがな、英数全半角など選択範囲優先で適用）
  * CRLF改行でコピー（`Shift+F8`）、折り返し改行付きコピー
  * テキスト整形（TAB↔空白変換、行頭/行末空白削除、空行削除、重複行ユニーク化、行ソート、連番挿入）
* **マルチエンコーディング & 改行コード**:
  * Shift_JIS (CP932), EUC-JP, ISO-2022-JP, UTF-8, UTF-8(BOM付), UTF-16LE, UTF-16BE
  * CRLF (Windows), LF (Unix/macOS), CR (Classic Mac)
* **検索・解析・各種ダイアログ**:
  * 検索・置換（正規表現、単語単位、大文字小文字、循環検索、該当行全マーク、ReDoS対策チェック付き）
  * Grep & Grep置換（開いているタブ・フォルダ指定対応、ワイルドカード絞り込み、結果ダブルクリックジャンプ）
  * DIFF差分比較（タブ間比較、カラーハイライト）
  * アウトライン解析（関数・クラス・見出しツリー抽出）
  * 共通設定（18タブ）、タイプ別設定（6タブ）、フォント設定、印刷プレビュー（改ページ計算）
* **画面分割**:
  * 縦2分割、横2分割、4象限分割（Quad Split）、分割解除
* **設定保持 & 互換性**:
  * `localStorage` 設定保存（スキーマ検証・破損時フォールバック付き）
  * 本家形式の設定インポート / エクスポート（`sakura.ini` / タイプ別 `.ini` / `.col` / `.rkw` / `.kwd` / `.rule` / `.khp` / `.key` / `.mnu`、JSON 設定入出力は廃止済み）。ただし本家の全設定キー・全機能コード（機能コード表 334 件中 本家 `v2.4.3` 一致 322 件・Web版独自 12 件／本家 `Funccode_x.hsrc` `30000..32767` 実コマンド 361 件［範囲マーカー 5 件込み 366 件］、コマンド一覧 `ALL_COMMANDS` 333 件・実行ディスパッチ 307 グループ・case ラベル 367・双方向差分 0 件。詳細は `docs/command-compatibility.md`）を網羅しているわけではありません。
  * 文字コードは `Shift_JIS` / `EUC-JP` / `ISO-2022-JP` / `UTF-8` / `UTF-8-BOM` / `UTF-16LE` / `UTF-16BE` / `UTF-7`（自前 RFC 2152 コーデック・**自動判別非対象**・明示選択/保存/開き直し/EditorConfig 拡張対応） / `CESU-8` / `Latin1` に対応。`UTF-7` は過去の XSS 誤解釈リスク防止のため自動判別を行わず、エンコード時は Set O（`<`, `>`, `&`, `"` 等）を Modified Base64 シフト表現で出力し、HTML プレビューにはデコード済み文字列（`meta charset="utf-8"` / 隔離 iframe）のみを渡します。

---

## 🔒 セキュリティとブラウザ版の制限事項 (Security & Limitations)

本アプリは Web SPA として動作するため、セキュリティ保護およびブラウザ制約による以下の仕様・本家との差異があります。

* **マクロ実行の隔離**:
  * 純粋なコマンド列（`.mac` の `S_InsText` / `Editor.Down` 等）は `eval` / `Function` を使わず安全に解釈実行します。
  * 任意の JavaScript 構文を含むマクロは、別オリジン隔離された `sandbox="allow-scripts"` iframe（`allow-same-origin` 無効）＋ CSP（`default-src 'none'; connect-src 'none'`）＋ Web Worker 内でタイムアウト（5秒）・操作回数上限（10,000回）・挿入文字数上限（1回10万文字／合計100万文字）付きで実行され、アプリの `localStorage` や外部ネットワークにはアクセスできません。
  * 外部設定 JSON インポート時にはマクロ登録を自動取り込みせず除外し、登録済み・外部マクロの実行前には確認ダイアログを表示します。
  * マクロ API は主要コマンドのみ対応しており（本家 `v2.4.3` `CSMacroMgr.cpp` の有効定義のうち英字・`_` 始まり 379 名中 同名実装 343 名 / 90.5%、未実装 36 名［うち A/B 候補 9（見送り確定のみ）・C1 不可能 24・C3 外部実行 3（見送り確定）］。数字始まり 6 名を含めた 385 名基準では 89.1%。`FileOpen` / `FileSaveAs` / `PutFile` / `InsFile` は引数 OS パスを参照情報のみとして扱いユーザーピッカー選択ファイルに限定、`OpenHfromtoC` は開いているタブ内のみで探索切替、`ExecExternalMacro` / `ExecCommand` / `ExecCommandDialog`（およびコマンド `F_EXECMD`）はブラウザ制約とセキュリティのため見送り確定。`PrintDialog` は本家 `CSMacroMgr.cpp` L70 コメントアウトのため集計外の互換別名。`YesNoBox` / `OkCancelBox` / `InputBox` / `CreateMenu` / `FileOpenDialog` / `FileSaveDialog` / `FolderDialog` は `public/sw.js`（`v8`）の COOP/COEP ヘッダー付与により本番配信でも動作する `SharedArrayBuffer` 同期実装［編集内容保護のため自動リロードは行わず、初回訪問後の再読み込み／次回訪問から有効。非対応環境では明示エラー。`FileSaveDialog` は `showSaveFilePicker()` を使わず IME 対応入力モーダルでファイル名のみ返却し実ファイルに一切触れない。`GetSaveFilename` は本家仕様どおり保存時自動実行マクロ専用で通常時は常に `""` を返す］。なお `COEP: require-corp` 下では `HtmlPreviewDialog` 内の CORP 非対応外部リソースがブロックされる場合あり。一覧は `docs/macro-api-compatibility.md`）、本家の全コマンドを網羅しているわけではありません。
* **外部コマンド実行ダイアログ**:
  * ブラウザ上では OS シェルコマンドや任意 JavaScript を実行せず、内蔵ユーティリティ（`echo`, `date`, `iso`, `uuid`, `json`, `base64`/`unbase64`, `urlencode`/`urldecode`）および安全な算術式パーサー（`eval` / `Function` 不使用）のみ評価します。
* **HTMLブラウズ（Ctrl+B）**:
  * 同一オリジンの Blob URL ではなく、アプリ内モーダルの隔離 `<iframe sandbox>`（`allow-same-origin` 無効、デフォルトはスクリプト無効）でプレビュー表示します。スクリプト許可は表示中の単一文書にのみ有効で、ダイアログを閉じるか別文書へ切り替えると自動的に無効へ戻ります。
* **ファイルサイズ上限・フォルダGrep置換保護**:
  * ブラウザタブのメモリ枯渇を防ぐため、エディタで開くファイルは **20 MB 上限**（5 MB 以上で確認警告）、フォルダ Grep 対象は **1ファイル 5 MB 上限**（バイナリは自動スキップ）、設定・マクロ・辞書ファイルは **2 MB 上限**としています。
  * フォルダ Grep 置換時は上書き前にブラウザ内バックアップへの退避を試み、`Shift_JIS` / `EUC-JP` / `ISO-2022-JP` 等で表現不能文字による文字化けが生じるファイルは上書きを自動スキップします。
  * 正規表現検索では静的ヒューリスティック（長さ・量指定子上限・ネスト量指定子・隣接重複量指定子・曖昧分岐・後方参照繰り返し検出）により代表的な ReDoS パターンを抑止していますが、Worker タイムアウトによる完全な実行時間保証ではありません。
* **自動保存・バックアップ・セッション永続化のストレージ制限**:
  * 自動保存・バックアップはデフォルト無効です。有効化するとブラウザの `localStorage`（平文）に保存されます。
  * 容量圧迫と無期限残留を防ぐため、自動保存は **最大10件・7日間・1件25万文字／合計100万文字（UTF-16換算約2MB）**、バックアップは **設定世代数・最大20件・30日間・1件25万文字／合計100万文字（約2MB）** で自動整理されます。機密データを扱う際はオフにすることを推奨します。
  * **作業セッション永続化（IndexedDB）**: ブラウザを閉じて開き直した際に作業を再開できるよう、デフォルトで有効です。開いている全タブの本文（未保存内容含む）・文字コード・改行コード・カーソル・ブックマーク・分割状態が IndexedDB に **平文** で保存されます（上限: **最大50タブ・合計5,000万文字**）。[設定] → [共通設定] → [ファイル] タブの「前回終了時の作業セッションを復元・保存する (IndexedDB)」で無効化でき、「セッションを消去」ボタンで保存済みデータを削除できます。共有 PC や機密データを扱う際はオフおよび消去を推奨します。
* **ブラウザ API の差異**:
  * フォルダ指定 Grep / 置換や直接上書き保存には File System Access API 対応ブラウザ（Chromium 系等）が必要です。非対応ブラウザではダウンロード保存・開いているタブ検索へフォールバックします。
  * タスクトレイ常駐や外部プロセスのネイティブ実行など、Win32 デスクトップ固有の機能はブラウザ環境では再現できません。

---

## 🛠 技術スタック (Tech Stack)

| レイヤー | 技術 |
| :--- | :--- |
| **Framework** | [React 19](https://react.dev/) + [TypeScript 6](https://www.typescriptlang.org/) |
| **Bundler** | [Vite 8](https://vite.dev/) |
| **Test / Lint** | [Vitest 5](https://vitest.dev/) + [Oxlint](https://oxc.rs/) |
| **Icons** | [Lucide React](https://lucide.dev/) + 独自作成 Win32 風 SVG アイコン |
| **Encoding** | `encoding-japanese` + Web TextDecoder / TextEncoder |
| **Rendering** | HTML5 Canvas 2D + Custom Virtual Scroller |
| **Input Method** | Transparent Caret-Tracking Input Bridge (`<textarea>`) |

---

## 🚀 クイックスタート (Quick Start)

### 開発サーバー起動
```bash
# 依存パッケージのインストール
npm ci

# ローカル開発サーバー起動 (Vite)
npm run dev
```
ブラウザで `http://localhost:5173/` を開きます。

### テスト・Lint・プロダクションビルド
```bash
# 単体テスト実行 (Vitest)
npm test

# 静的解析 (Oxlint)
npm run lint

# 型チェックと本番ビルド
npm run build

# ビルド成果物のプレビュー
npm run preview
```
成果物は `dist/` ディレクトリに出力されます（相対パス `base: './'` 設定済みのため、GitHub Pages等のサブディレクトリや静的ホスティングへそのままデプロイ可能）。

---

## 📚 ドキュメント & 設計書

プロジェクトの設計メモ・仕様ドキュメントは以下を参照してください：

* **[設計仕様書 (docs/sakura_editor_specification.md)](docs/sakura_editor_specification.md)**
  * TypeScript 型定義・データモデル
  * Canvas 座標系・仮想スクロール計算
  * IME Native Bridge 連携仕様
  * 文字種変換アルゴリズム
  * ダイアログ仕様 & コマンドディスパッチ構成

---

## 📄 ライセンス・権利表記 (License & Attribution)

* 本プロジェクトのソースコードは [MIT License](LICENSE) のもとで公開されています。
* 本プロジェクトは「サクラエディタ（Sakura-Editor Project）」の仕様・UIに敬意を表しインスパイアされて作成された**非公式の独自Web実装**です。オリジナル版サクラエディタおよびその改変バイナリではありません。
* UIアイコンには [Lucide Icons](https://lucide.dev/)（ISC License）および本プロジェクト用に独自作成した SVG アイコンを使用しており、本家サクラエディタの画像・バイナリ資産は含まれていません。
