# コマンド一覧 棚卸し・互換表（本家 Ver. 2.4.3 比較）

- 一次情報: `sakura-editor/sakura` タグ `v2.4.3` / `sakura_core/Funccode_x.hsrc`（メニュー・キー割当域 `30000..32767`）
- 再集計コマンド: `node scripts/gen_command_doc.js <path/to/Funccode_x.hsrc>`（または `SAKURA_FUNCCODE_HSRC` 環境変数）

## 集計サマリー
- `src/core/config/CommandList.ts`（`ALL_COMMANDS`）登録数: **133** 件（重複なし）
- `src/App.tsx`（`handleExecuteCommand`）実コマンドグループ数: **133** 件（case ラベル総数 **168**、別名統合済み）
- 双方向差分: `CommandList` にあり未実装 = **0** 件 / `handleExecuteCommand` にあり一覧未掲載 = **0** 件
- 本家 `Funccode_x.hsrc`（`30000..32767`）非コメント定義: **366** 件（ユニークコード **364**、範囲マーカー **5** 件を除く実コマンド **361** 件 / ユニーク **361**）
- `SakuraFunctionCodes.ts` 登録: 合計 **134** 件（本家域 `30000..32767` 一致 **122** 件 / Web 版独自 `60000+` **12** 件）
- 本家実コマンド **361** 件に対する機能コード表未登録: **239** 件（A: **189** / B: **16** / C1: **27** / C3: **7**）

## 分母・集計差分の説明

### 1. 本家コマンド分母（`408` / `366` / `361` / `313` の関係）
- **旧 `gen_command_doc.js` の抽出 `408` 件の内訳**: 旧正規表現 `/\\b(F_[A-Za-z0-9_]+)\\b[^\\n]*\\b(3[0-2]\\d{3})\\b/g` が以下の 3 種類を `Set` で合算していたためです。
  - 非コメントの `30000..32767` 定義: **366** 件
  - コメントアウト済みの `//F_* = 3xxxx` 定義: **22** 件（うち **4** 件は有効定義と同名重複のため、新規追加分は **18** 件）
  - メニュー非使用・間接呼び出し域（`32768..32999`）の定義: **24** 件
  - 合計（ユニーク名）: `366 + 18 + 24 = 408` 件
- **本ドキュメントの新しい再現可能な分母**: `Funccode_x.hsrc` の非コメントかつ `30000..32767` 定義 **366** 件から、範囲マーカー定数 **5** 件（`F_MENU_FIRST`, `F_WHEEL_FIRST`, `F_WHEEL_LAST`, `F_USERMACRO_0`, `F_CUSTMENU_BASE`）を除いた実コマンド **361** 件を分母とします。
- **従来記載 `313` 件との関係**: `313` 件は本家 UI コマンド一覧（`Funccode.cpp`）ベースの数であり、`Funccode_x.hsrc` 単体からは同じ除外ルールを再現できません（カーソル移動・選択・矩形選択・タブ指定・カスタムメニュー等の内部／詳細コマンドを含むため）。そのため再集計スクリプトで毎回検証可能な **361** 件（マーカー込み 366 件）を正式基準として採用します。

### 2. `SakuraFunctionCodes.ts` の本家域一致（`115` → `122`、差 7 件）の理由
- 旧 `gen_command_doc.js` は `/\\b(F_[A-Za-z0-9_]+)\\b[^0-9]*(\\d{5})/g` と「`enumName` の後に `code` がある」前提で抽出していました。
- 実際の `SakuraFunctionCodes.ts` は `{ webId: '...', code: 30101, enumName: 'F_FILENEW', ... }` のように **`code` が `enumName` より前** に並ぶため、各行の `enumName` を **次の行の `code`** と誤ってペアリングしていました。
- その 1 行ずれにより、Web 版独自（`60001..60012`）エントリ直前や末尾にあった本家域エントリ **12 件** が漏れ／誤分類され、逆に本家域エントリ直前にあった Web 版独自エントリ **5 件** が本家域に誤計上された結果、`122 - 12 + 5 = 115` 件と表示されていました（構造を正しく読む正規表現へ修正済み、実測 **122** 件＋独自 **12** 件＝合計 **134** 件）。

## 未実装の本家コマンド分類（A / B / C1 / C3）
| 分類 | 意味 | 件数 |
| :--- | :--- | ---: |
| **A** | 配線・UI 追加で可能（既存処理／MacroEngine／ダイアログあり） | **189** |
| **B** | 機能自体の新規実装が必要 | **16** |
| **C1** | ブラウザ制約で本当に不可能 | **27** |
| **C3** | セキュリティ・UX の方針判断が必要 | **7** |
| 合計 | 未登録の本家実コマンド | **239** |

### A（配線・UI追加で可能） — 189 件
| 機能コード | 数値 | 本家説明 | 理由 |
| :--- | ---: | :--- | :--- |
| `F_FILESAVEAS` | 30106 | 名前を付けて保存 | 既存の保存ダイアログ／マクロ保存処理への配線で対応可能 |
| `F_FILEOPEN_DROPDOWN` | 30108 | 開く(ドロップダウン) | 既存の最近使ったファイル一覧 UI と開く処理の配線で対応可能 |
| `F_FILE_REOPEN_SJIS` | 30111 | SJISで開き直す | 既存の reopen 処理（Shift_JIS 指定）への配線で対応可能 |
| `F_FILE_REOPEN_JIS` | 30112 | JISで開き直す | 既存の reopen 処理（ISO-2022-JP 指定）への配線で対応可能 |
| `F_FILE_REOPEN_EUC` | 30113 | EUCで開き直す | 既存の reopen 処理（EUC-JP 指定）への配線で対応可能 |
| `F_FILE_REOPEN_UNICODE` | 30114 | Unicodeで開き直す | 既存の reopen 処理（UTF-16LE 指定）への配線で対応可能 |
| `F_FILE_REOPEN_UTF8` | 30115 | UTF-8で開き直す | 既存の reopen 処理（UTF-8 指定）への配線で対応可能 |
| `F_FILE_REOPEN_UNICODEBE` | 30117 | UnicodeBEで開き直す | 既存の reopen 処理（UTF-16BE 指定）への配線で対応可能 |
| `F_FILE_REOPEN_CESU8` | 30118 | CESU-8で開き直す | 既存の reopen 処理（CESU-8 指定）への配線で対応可能 |
| `F_FILE_REOPEN_LATIN1` | 30122 | Latin1で開き直す | 既存の reopen 処理（Latin1 指定）への配線で対応可能 |
| `F_EXITALLEDITORS` | 30194 | 編集の全終了 | 既存の全タブ終了処理（exit-all-edit）と重複する別コードのため配線可能 |
| `F_WCHAR` | 30200 | 文字入力 | 既存の文字入力処理／マクロ Char と同じ配線で対応可能 |
| `F_IME_CHAR` | 30201 | 全角文字入力 | 既存の IME／文字入力処理への配線で対応可能 |
| `F_WordCut` | 30232 | 単語切り取り | 既存の単語範囲取得と切り取り処理の組合せ配線で対応可能 |
| `F_LineCutToStart` | 30240 | 行頭まで切り取り(改行単位) | 既存の行頭までの削除＋コピー処理への配線で対応可能 |
| `F_LineDeleteToStart` | 30242 | 行頭まで削除(改行単位) | 既存の行頭までの削除処理への配線で対応可能 |
| `F_CUT_LINE` | 30244 | 行切り取り(折り返し単位) | 既存の行削除＋コピー処理への配線で対応可能 |
| `F_INDENT_SPACE` | 30262 | SPACEインデント | 既存のソフトタブ／スペースインデント処理への配線で対応可能 |
| `F_UNINDENT_SPACE` | 30263 | 逆SPACEインデント | 既存の逆インデント処理（空白幅基準）への配線で対応可能 |
| `F_UP` | 30311 | カーソル上移動 | EditorView / MacroEngine に既存のカーソル移動を機能コード表へ配線可能 |
| `F_DOWN` | 30312 | カーソル下移動 | EditorView / MacroEngine に既存のカーソル移動を機能コード表へ配線可能 |
| `F_LEFT` | 30313 | カーソル左移動 | EditorView / MacroEngine に既存のカーソル移動を機能コード表へ配線可能 |
| `F_RIGHT` | 30314 | カーソル右移動 | EditorView / MacroEngine に既存のカーソル移動を機能コード表へ配線可能 |
| `F_UP2` | 30315 | カーソル上移動(２行ごと) | 既存のカーソル上移動（2行単位）への配線で対応可能 |
| `F_DOWN2` | 30316 | カーソル下移動(２行ごと) | 既存のカーソル下移動（2行単位）への配線で対応可能 |
| `F_WORDLEFT` | 30320 | 単語の左端に移動 | EditorView / MacroEngine に既存の単語左移動を配線可能 |
| `F_WORDRIGHT` | 30321 | 単語の右端に移動 | EditorView / MacroEngine に既存の単語右移動を配線可能 |
| `F_HalfPageUp` | 30340 | 半ページアップ | 既存のページ移動処理（半ページ分）への配線で対応可能 |
| `F_HalfPageDown` | 30341 | 半ページダウン | 既存のページ移動処理（半ページ分）への配線で対応可能 |
| `F_1PageUp` | 30342 | １ページアップ | EditorView / MacroEngine に既存の1ページ移動を配線可能 |
| `F_1PageDown` | 30343 | １ページダウン | EditorView / MacroEngine に既存の1ページ移動を配線可能 |
| `F_CURLINECENTER` | 30360 | カーソル行をウィンドウ中央へ | MacroEngine / EditorView のスクロール要求に既存のため配線可能 |
| `F_CURLINETOP` | 30361 | カーソル行をウィンドウ上部へ | MacroEngine / EditorView のスクロール要求に既存のため配線可能 |
| `F_CURLINEBOTTOM` | 30362 | カーソル行をウィンドウ下部へ | MacroEngine / EditorView のスクロール要求に既存のため配線可能 |
| `F_JUMPHIST_PREV` | 30370 | 移動履歴: 前へ | MacroEngine の移動履歴（MoveHistPrev）と既存のため配線可能 |
| `F_JUMPHIST_NEXT` | 30371 | 移動履歴: 次へ | MacroEngine の移動履歴（MoveHistNext）と既存のため配線可能 |
| `F_JUMPHIST_SET` | 30372 | 現在位置を移動履歴に登録 | MacroEngine の移動履歴（MoveHistSet）と既存のため配線可能 |
| `F_WndScrollDown` | 30380 | テキストを１行下へスクロール | MacroEngine / EditorView のスクロール要求に既存のため配線可能 |
| `F_WndScrollUp` | 30381 | テキストを１行上へスクロール | MacroEngine / EditorView のスクロール要求に既存のため配線可能 |
| `F_GONEXTPARAGRAPH` | 30382 | 次の段落へ | MacroEngine に既存の段落移動（GoNextPara）を配線可能 |
| `F_GOPREVPARAGRAPH` | 30383 | 前の段落へ | MacroEngine に既存の段落移動（GoPrevPara）を配線可能 |
| `F_WHEELUP` | 30385 | ホイールアップ | MacroEngine / EditorView のホイールスクロール処理に既存のため配線可能 |
| `F_WHEELDOWN` | 30386 | ホイールダウン | MacroEngine / EditorView のホイールスクロール処理に既存のため配線可能 |
| `F_WHEELLEFT` | 30387 | ホイール左 | MacroEngine / EditorView のホイールスクロール処理に既存のため配線可能 |
| `F_WHEELRIGHT` | 30388 | ホイール右 | MacroEngine / EditorView のホイールスクロール処理に既存のため配線可能 |
| `F_WHEELPAGEUP` | 30389 | ホイールページアップ | MacroEngine / EditorView のホイールページ移動に既存のため配線可能 |
| `F_WHEELPAGEDOWN` | 30390 | ホイールページダウン | MacroEngine / EditorView のホイールページ移動に既存のため配線可能 |
| `F_WHEELPAGELEFT` | 30391 | ホイールページ左 | MacroEngine / EditorView のホイールページ移動に既存のため配線可能 |
| `F_WHEELPAGERIGHT` | 30392 | ホイールページ右 | MacroEngine / EditorView のホイールページ移動に既存のため配線可能 |
| `F_MODIFYLINE_NEXT` | 30393 | 次の変更行へ | MacroEngine の変更行移動（GoModifyLineNext）に既存のため配線可能 |
| `F_MODIFYLINE_PREV` | 30394 | 前の変更行へ | MacroEngine の変更行移動（GoModifyLinePrev）に既存のため配線可能 |
| `F_BEGIN_SEL` | 30410 | 範囲選択開始 | MacroEngine / EditorView の範囲選択開始処理に既存のため配線可能 |
| `F_UP_SEL` | 30411 | (範囲選択)カーソル上移動 | 既存の選択移動処理（EditorView / MacroEngine）を配線可能 |
| `F_DOWN_SEL` | 30412 | (範囲選択)カーソル下移動 | 既存の選択移動処理（EditorView / MacroEngine）を配線可能 |
| `F_LEFT_SEL` | 30413 | (範囲選択)カーソル左移動 | 既存の選択移動処理（EditorView / MacroEngine）を配線可能 |
| `F_RIGHT_SEL` | 30414 | (範囲選択)カーソル右移動 | 既存の選択移動処理（EditorView / MacroEngine）を配線可能 |
| `F_UP2_SEL` | 30415 | (範囲選択)カーソル上移動(２行ごと) | 既存の選択移動（2行単位）への配線で対応可能 |
| `F_DOWN2_SEL` | 30416 | (範囲選択)カーソル下移動(２行ごと) | 既存の選択移動（2行単位）への配線で対応可能 |
| `F_WORDLEFT_SEL` | 30420 | (範囲選択)単語の左端に移動 | 既存の単語左選択移動を機能コード表へ配線可能 |
| `F_WORDRIGHT_SEL` | 30421 | (範囲選択)単語の右端に移動 | 既存の単語右選択移動を機能コード表へ配線可能 |
| `F_GOLINETOP_SEL` | 30432 | (範囲選択)行頭に移動(折り返し単位) | 既存の行頭選択移動を機能コード表へ配線可能 |
| `F_GOLINEEND_SEL` | 30433 | (範囲選択)行末に移動(折り返し単位) | 既存の行末選択移動を機能コード表へ配線可能 |
| `F_HalfPageUp_Sel` | 30440 | (範囲選択)半ページアップ | 既存のページ選択移動（半ページ）への配線で対応可能 |
| `F_HalfPageDown_Sel` | 30441 | (範囲選択)半ページダウン | 既存のページ選択移動（半ページ）への配線で対応可能 |
| `F_1PageUp_Sel` | 30442 | (範囲選択)１ページアップ | 既存の1ページ選択移動を機能コード表へ配線可能 |
| `F_1PageDown_Sel` | 30443 | (範囲選択)１ページダウン | 既存の1ページ選択移動を機能コード表へ配線可能 |
| `F_GOFILETOP_SEL` | 30450 | (範囲選択)ファイルの先頭に移動 | 既存の先頭選択移動を機能コード表へ配線可能 |
| `F_GOFILEEND_SEL` | 30451 | (範囲選択)ファイルの最後に移動 | 既存の末尾選択移動を機能コード表へ配線可能 |
| `F_GONEXTPARAGRAPH_SEL` | 30482 | (範囲選択)次の段落へ | MacroEngine の段落選択移動に既存のため配線可能 |
| `F_GOPREVPARAGRAPH_SEL` | 30483 | (範囲選択)前の段落へ | MacroEngine の段落選択移動に既存のため配線可能 |
| `F_MODIFYLINE_NEXT_SEL` | 30484 | (範囲選択)次の変更行へ | MacroEngine の変更行選択移動に既存のため配線可能 |
| `F_MODIFYLINE_PREV_SEL` | 30485 | (範囲選択)前の変更行へ | MacroEngine の変更行選択移動に既存のため配線可能 |
| `F_BEGIN_BOX` | 30510 | 矩形範囲選択開始 | MacroEngine / EditorView の矩形選択開始に既存のため配線可能 |
| `F_UP_BOX` | 30511 | (矩形選択)カーソル上移動 | 既存の矩形選択移動処理を機能コード表へ配線可能 |
| `F_DOWN_BOX` | 30512 | (矩形選択)カーソル下移動 | 既存の矩形選択移動処理を機能コード表へ配線可能 |
| `F_LEFT_BOX` | 30513 | (矩形選択)カーソル左移動 | 既存の矩形選択移動処理を機能コード表へ配線可能 |
| `F_RIGHT_BOX` | 30514 | (矩形選択)カーソル右移動 | 既存の矩形選択移動処理を機能コード表へ配線可能 |
| `F_UP2_BOX` | 30515 | (矩形選択)カーソル上移動(２行ごと) | 既存の矩形選択移動（2行単位）への配線で対応可能 |
| `F_DOWN2_BOX` | 30516 | (矩形選択)カーソル下移動(２行ごと) | 既存の矩形選択移動（2行単位）への配線で対応可能 |
| `F_WORDLEFT_BOX` | 30520 | (矩形選択)単語の左端に移動 | 既存の矩形単語左移動への配線で対応可能 |
| `F_WORDRIGHT_BOX` | 30521 | (矩形選択)単語の右端に移動 | 既存の矩形単語右移動への配線で対応可能 |
| `F_GOLOGICALLINETOP_BOX` | 30530 | (矩形選択)行頭に移動(改行単位) | MacroEngine の論理行頭矩形選択移動に既存のため配線可能 |
| `F_GOLINETOP_BOX` | 30532 | (矩形選択)行頭に移動(折り返し単位) | 既存の行頭矩形選択移動への配線で対応可能 |
| `F_GOLINEEND_BOX` | 30533 | (矩形選択)行末に移動(折り返し単位) | 既存の行末矩形選択移動への配線で対応可能 |
| `F_HalfPageUp_BOX` | 30540 | (矩形選択)半ページアップ | 既存の矩形半ページ移動への配線で対応可能 |
| `F_HalfPageDown_BOX` | 30541 | (矩形選択)半ページダウン | 既存の矩形半ページ移動への配線で対応可能 |
| `F_1PageUp_BOX` | 30542 | (矩形選択)１ページアップ | 既存の矩形1ページ移動への配線で対応可能 |
| `F_1PageDown_BOX` | 30543 | (矩形選択)１ページダウン | 既存の矩形1ページ移動への配線で対応可能 |
| `F_GOFILETOP_BOX` | 30550 | (矩形選択)ファイルの先頭に移動 | 既存の矩形ファイル先頭移動への配線で対応可能 |
| `F_GOFILEEND_BOX` | 30551 | (矩形選択)ファイルの最後に移動 | 既存の矩形ファイル末尾移動への配線で対応可能 |
| `F_INSTEXT_W` | 30606 | テキストを貼り付け | MacroEngine の InsText と同じ挿入処理への配線で対応可能 |
| `F_COPYLINES` | 30610 | 選択範囲内全行コピー | MacroEngine の CopyLines と既存のため配線可能 |
| `F_COPYLINESASPASSAGE` | 30611 | 選択範囲内全行引用符付きコピー | MacroEngine の CopyLinesAsPassage と既存のため配線可能 |
| `F_COPYLINESWITHLINENUMBER` | 30612 | 選択範囲内全行行番号付きコピー | MacroEngine の CopyLinesWithLineNumber と既存のため配線可能 |
| `F_COPY_COLOR_HTML` | 30613 | 選択範囲内色付きHTMLコピー | MacroEngine の CopyColorHtml と既存のため配線可能 |
| `F_COPY_COLOR_HTML_LINENUMBER` | 30614 | 選択範囲内行番号色付きHTMLコピー | MacroEngine の CopyColorHtmlWithLineNumber と既存のため配線可能 |
| `F_COPYFNAME` | 30622 | このファイル名をクリップボードにコピー | MacroEngine の CopyFilename と既存のため配線可能 |
| `F_CREATEKEYBINDLIST` | 30630 | キー割り当て一覧をコピー | MacroEngine の CopyKeyBindList と既存のため配線可能 |
| `F_INS_TIME` | 30791 | 時刻挿入 | 既存の日時挿入処理（時刻のみ書式）への配線で対応可能 |
| `F_CTRL_CODE` | 30793 | コントロールコードの入力 | MacroEngine の CtrlCode と既存のため配線可能 |
| `F_INS_FILE_USED_RECENTLY` | 30794 | 最近使ったファイル挿入 | MacroEngine 実装済みの履歴挿入処理への配線で対応可能（注記付き代替） |
| `F_TOZENKAKUKATA` | 30811 | 半角＋全ひら→全角・カタカナ | 既存の全角変換ロジック（半角＋ひらがな→全角カタカナ）を配線可能 |
| `F_TOZENKAKUHIRA` | 30812 | 半角＋全カタ→全角・ひらがな | 既存の全角変換ロジック（半角＋カタカナ→全角ひらがな）を配線可能 |
| `F_CODECNV_AUTO2SJIS` | 30850 | 自動判別→SJISコード変換 | MacroEngine の AutoToSJIS（選択範囲限定）と既存のため配線可能 |
| `F_CODECNV_EMAIL` | 30851 | E-Mail(JIS→SJIS)コード変換 | MacroEngine の JIStoSJIS（選択範囲限定）と既存のため配線可能 |
| `F_CODECNV_EUC2SJIS` | 30852 | EUC→SJISコード変換 | MacroEngine の EUCtoSJIS（選択範囲限定）と既存のため配線可能 |
| `F_CODECNV_UNICODE2SJIS` | 30853 | Unicode→SJISコード変換 | MacroEngine の CodeCnvUNICODEtoSJIS と既存のため配線可能 |
| `F_CODECNV_UNICODEBE2SJIS` | 30856 | UnicodeBE→SJISコード変換 | MacroEngine の CodeCnvUNICODEBEtoSJIS と既存のため配線可能 |
| `F_CODECNV_UTF82SJIS` | 30854 | UTF-8→SJISコード変換 | MacroEngine の UTF8toSJIS（選択範囲限定）と既存のため配線可能 |
| `F_CODECNV_SJIS2JIS` | 30860 | SJIS→JISコード変換 | MacroEngine の SJIStoJIS（選択範囲限定）と既存のため配線可能 |
| `F_CODECNV_SJIS2EUC` | 30861 | SJIS→EUCコード変換 | MacroEngine の SJIStoEUC（選択範囲限定）と既存のため配線可能 |
| `F_CODECNV_SJIS2UTF8` | 30862 | SJIS→UTF-8コード変換 | MacroEngine の SJIStoUTF8（選択範囲限定）と既存のため配線可能 |
| `F_BASE64DECODE` | 30870 | Base64デコードして保存 | MacroEngine の Base64Decode と既存のため配線可能 |
| `F_UUDECODE` | 30880 | uudecodeして保存 | MacroEngine の Uudecode と既存のため配線可能 |
| `F_REPLACE` | 30906 | 置換(実行) | 既存の置換実行ロジックへの配線で対応可能 |
| `F_REPLACE_ALL` | 30907 | すべて置換(実行) | 既存のすべて置換ロジックへの配線で対応可能 |
| `F_GREP` | 30911 | Grep | 既存の Grep 実行処理／ダイアログへの配線で対応可能 |
| `F_GREP_REPLACE_DLG` | 30912 | Grep置換 | 既存の GrepDialog（置換モード）への配線で対応可能 |
| `F_GREP_REPLACE` | 30913 | Grep置換 | 既存の Grep 置換実行処理への配線で対応可能 |
| `F_JUMP` | 30921 | 指定行へジャンプ | 既存の行ジャンプ処理への配線で対応可能 |
| `F_OUTLINE_TOGGLE` | 30931 | アウトライン解析(toggle) | 既存のアウトライン表示トグル処理への配線で対応可能 |
| `F_DIRECT_TAGJUMP` | 30944 | ダイレクトタグジャンプ | MacroEngine の DirectTagJump 処理をコマンド配線可能 |
| `F_TAGJUMP_CLOSE` | 30945 | 閉じてタグジャンプ(元ウィンドウclose) | 既存のタグジャンプ＋元タブクローズ組合せ配線で対応可能 |
| `F_TAGJUMP_KEYWORD` | 30946 | キーワードを指定してダイレクトタグジャンプ | MacroEngine の KeywordTagJump 処理をコマンド配線可能 |
| `F_COMPARE` | 30950 | ファイル内容比較 | 既存の DIFF 比較ダイアログへの配線で対応可能 |
| `F_BOOKMARK_VIEW` | 30974 | ブックマークの一覧 | 既存のブックマーク一覧ダイアログへの配線で対応可能 |
| `F_DIFF` | 30977 | DIFF差分表示 | 既存の DIFF 差分実行処理への配線で対応可能 |
| `F_ISEARCH_PREV` | 30982 | 後方インクリメンタルサーチ | 既存のインクリメンタルサーチ（後方指定）への配線で対応可能 |
| `F_FUNCLIST_NEXT` | 30988 | 次の関数リストマークへ | MacroEngine の FuncListNext 処理をコマンド配線可能 |
| `F_FUNCLIST_PREV` | 30989 | 前の関数リストマークへ | MacroEngine の FuncListPrev 処理をコマンド配線可能 |
| `F_CHG_CHARSET` | 31010 | 文字コードセット指定 | MacroEngine の ChgCharSet と同じ設定変更処理を配線可能 |
| `F_SETFONTSIZE` | 31121 | フォントサイズ設定 | MacroEngine の SetFontSize（1/10pt 単位）をコマンド配線可能 |
| `F_SETFONTSIZEUP` | 31122 | フォントサイズ拡大 | 既存のフォントサイズ拡大処理への配線で対応可能 |
| `F_SETFONTSIZEDOWN` | 31123 | フォントサイズ縮小 | 既存のフォントサイズ縮小処理への配線で対応可能 |
| `F_TYPE_SCREEN` | 31115 | タイプ別設定『スクリーン』 | 既存の TypeSettingDialog の該当タブ初期表示配線で対応可能 |
| `F_TYPE_WINDOW` | 31114 | タイプ別設定『ウィンドウ』 | 既存の TypeSettingDialog の該当タブ初期表示配線で対応可能 |
| `F_TYPE_HELPER` | 31117 | タイプ別設定『支援』 | 既存の TypeSettingDialog の該当タブ初期表示配線で対応可能 |
| `F_TYPE_REGEX_KEYWORD` | 31118 | タイプ別設定『正規表現キーワード』 | 既存の TypeSettingDialog の該当タブ初期表示配線で対応可能 |
| `F_TYPE_KEYHELP` | 31119 | タイプ別設定『キーワードヘルプ』 | 既存の TypeSettingDialog の該当タブ初期表示配線で対応可能 |
| `F_OPTION_GENERAL` | 32000 | 共通設定『全般』 | 既存の CommonSettingDialog の該当タブ初期表示配線で対応可能 |
| `F_OPTION_WINDOW` | 32001 | 共通設定『ウィンドウ』 | 既存の CommonSettingDialog の該当タブ初期表示配線で対応可能 |
| `F_OPTION_EDIT` | 32002 | 共通設定『編集』 | 既存の CommonSettingDialog の該当タブ初期表示配線で対応可能 |
| `F_OPTION_FILE` | 32003 | 共通設定『ファイル』 | 既存の CommonSettingDialog の該当タブ初期表示配線で対応可能 |
| `F_OPTION_BACKUP` | 32004 | 共通設定『バックアップ』 | 既存の CommonSettingDialog の該当タブ初期表示配線で対応可能 |
| `F_OPTION_FORMAT` | 32005 | 共通設定『書式』 | 既存の CommonSettingDialog の該当タブ初期表示配線で対応可能 |
| `F_OPTION_GREP` | 32007 | 共通設定『Grep』 | 既存の CommonSettingDialog の該当タブ初期表示配線で対応可能 |
| `F_OPTION_KEYBIND` | 32008 | 共通設定『キー割り当て』 | 既存の CommonSettingDialog の該当タブ初期表示配線で対応可能 |
| `F_OPTION_CUSTMENU` | 32009 | 共通設定『カスタムメニュー』 | 既存の CommonSettingDialog の該当タブ初期表示配線で対応可能 |
| `F_OPTION_TOOLBAR` | 32010 | 共通設定『ツールバー』 | 既存の CommonSettingDialog の該当タブ初期表示配線で対応可能 |
| `F_OPTION_KEYWORD` | 32011 | 共通設定『強調キーワード』 | 既存の CommonSettingDialog の該当タブ初期表示配線で対応可能 |
| `F_OPTION_HELPER` | 32012 | 共通設定『支援』 | 既存の CommonSettingDialog の該当タブ初期表示配線で対応可能 |
| `F_OPTION_FNAME` | 32014 | 共通設定『ファイル名表示』 | 既存の CommonSettingDialog の該当タブ初期表示配線で対応可能 |
| `F_OPTION_TAB` | 32015 | 共通設定『タブ』 | 既存の CommonSettingDialog の該当タブ初期表示配線で対応可能 |
| `F_OPTION_STATUSBAR` | 32016 | 共通設定『ステータスバー』 | 既存の CommonSettingDialog の該当タブ初期表示配線で対応可能 |
| `F_OPTION_MAINMENU` | 32018 | 共通設定『メインメニュー』 | 既存の CommonSettingDialog の該当タブ初期表示配線で対応可能 |
| `F_WINCLOSE` | 31320 | 閉じる | 既存のタブを閉じる処理（close）と重複・配線可能 |
| `F_WINLIST` | 31336 | ウィンドウ一覧 | 既存のタブ一覧ドロップダウン UI への配線で対応可能 |
| `F_GROUPCLOSE` | 31380 | グループを閉じる | MacroEngine / App.tsx のグループ終了処理と配線可能 |
| `F_TAB_MOVERIGHT` | 31383 | タブを右に移動 | 既存のタブ並び替え処理への配線で対応可能 |
| `F_TAB_MOVELEFT` | 31384 | タブを左に移動 | 既存のタブ並び替え処理への配線で対応可能 |
| `F_TAB_CLOSEOTHER` | 31388 | このタブ以外を閉じる | 既存の「他を閉じる」処理への配線で対応可能 |
| `F_TAB_CLOSELEFT` | 31389 | 左をすべて閉じる | 既存の「左を閉じる」処理への配線で対応可能 |
| `F_TAB_CLOSERIGHT` | 31390 | 右をすべて閉じる | 既存の「右を閉じる」処理への配線で対応可能 |
| `F_TOGGLE_KEY_SEARCH` | 31431 | キーワードヘルプ自動表示 | 既存のキーワードヘルプ表示トグル処理への配線で対応可能 |
| `F_MENU_ALLFUNC` | 31445 | コマンド一覧 | 既存の command-list コマンド（60012）を本家コード 31445 に統合配線可能 |
| `F_CUSTMENU_1` | 31501 | カスタムメニュー1 | MacroEngine 実装済みの CustMenu1（共通定義UI）をコマンド表へ配線可能 |
| `F_CUSTMENU_2` | 31502 | カスタムメニュー2 | MacroEngine 実装済みの CustMenu2（共通定義UI）をコマンド表へ配線可能 |
| `F_CUSTMENU_3` | 31503 | カスタムメニュー3 | MacroEngine 実装済みの CustMenu3（共通定義UI）をコマンド表へ配線可能 |
| `F_CUSTMENU_4` | 31504 | カスタムメニュー4 | MacroEngine 実装済みの CustMenu4（共通定義UI）をコマンド表へ配線可能 |
| `F_CUSTMENU_5` | 31505 | カスタムメニュー5 | MacroEngine 実装済みの CustMenu5（共通定義UI）をコマンド表へ配線可能 |
| `F_CUSTMENU_6` | 31506 | カスタムメニュー6 | MacroEngine 実装済みの CustMenu6（共通定義UI）をコマンド表へ配線可能 |
| `F_CUSTMENU_7` | 31507 | カスタムメニュー7 | MacroEngine 実装済みの CustMenu7（共通定義UI）をコマンド表へ配線可能 |
| `F_CUSTMENU_8` | 31508 | カスタムメニュー8 | MacroEngine 実装済みの CustMenu8（共通定義UI）をコマンド表へ配線可能 |
| `F_CUSTMENU_9` | 31509 | カスタムメニュー9 | MacroEngine 実装済みの CustMenu9（共通定義UI）をコマンド表へ配線可能 |
| `F_CUSTMENU_10` | 31510 | カスタムメニュー10 | MacroEngine 実装済みの CustMenu10（共通定義UI）をコマンド表へ配線可能 |
| `F_CUSTMENU_11` | 31511 | カスタムメニュー11 | MacroEngine 実装済みの CustMenu11（共通定義UI）をコマンド表へ配線可能 |
| `F_CUSTMENU_12` | 31512 | カスタムメニュー12 | MacroEngine 実装済みの CustMenu12（共通定義UI）をコマンド表へ配線可能 |
| `F_CUSTMENU_13` | 31513 | カスタムメニュー13 | MacroEngine 実装済みの CustMenu13（共通定義UI）をコマンド表へ配線可能 |
| `F_CUSTMENU_14` | 31514 | カスタムメニュー14 | MacroEngine 実装済みの CustMenu14（共通定義UI）をコマンド表へ配線可能 |
| `F_CUSTMENU_15` | 31515 | カスタムメニュー15 | MacroEngine 実装済みの CustMenu15（共通定義UI）をコマンド表へ配線可能 |
| `F_CUSTMENU_16` | 31516 | カスタムメニュー16 | MacroEngine 実装済みの CustMenu16（共通定義UI）をコマンド表へ配線可能 |
| `F_CUSTMENU_17` | 31517 | カスタムメニュー17 | MacroEngine 実装済みの CustMenu17（共通定義UI）をコマンド表へ配線可能 |
| `F_CUSTMENU_18` | 31518 | カスタムメニュー18 | MacroEngine 実装済みの CustMenu18（共通定義UI）をコマンド表へ配線可能 |
| `F_CUSTMENU_19` | 31519 | カスタムメニュー19 | MacroEngine 実装済みの CustMenu19（共通定義UI）をコマンド表へ配線可能 |
| `F_CUSTMENU_20` | 31520 | カスタムメニュー20 | MacroEngine 実装済みの CustMenu20（共通定義UI）をコマンド表へ配線可能 |
| `F_CUSTMENU_21` | 31521 | カスタムメニュー21 | MacroEngine 実装済みの CustMenu21（共通定義UI）をコマンド表へ配線可能 |
| `F_CUSTMENU_22` | 31522 | カスタムメニュー22 | MacroEngine 実装済みの CustMenu22（共通定義UI）をコマンド表へ配線可能 |
| `F_CUSTMENU_23` | 31523 | カスタムメニュー23 | MacroEngine 実装済みの CustMenu23（共通定義UI）をコマンド表へ配線可能 |
| `F_CUSTMENU_24` | 31524 | カスタムメニュー24 | MacroEngine 実装済みの CustMenu24（共通定義UI）をコマンド表へ配線可能 |

### B（機能自体の実装が必要） — 16 件
| 機能コード | 数値 | 本家説明 | 理由 |
| :--- | ---: | :--- | :--- |
| `F_AUTOSCROLL` | 30384 | オートスクロール | 中クリック／オートスクロールモードの UI・タイマー制御の実装が必要 |
| `F_CTRL_CODE_DIALOG` | 30792 | コントロールコードの入力(ダイアログ) | 制御コード一覧選択ダイアログ UI の新規実装が必要 |
| `F_SEARCH_BOX` | 30908 | 検索(ボックス) | ツールバー検索ボックス UI とフォーカス制御の新規実装が必要 |
| `F_TAGJUMP_LIST` | 30942 | タグジャンプリスト | タグファイル候補一覧ダイアログ UI の新規実装が必要 |
| `F_ISEARCH_REGEXP_NEXT` | 30983 | 前方正規表現インクリメンタルサーチ | 正規表現インクリメンタルサーチのモード・UI 実装が必要 |
| `F_ISEARCH_REGEXP_PREV` | 30984 | 後方正規表現インクリメンタルサーチ | 正規表現インクリメンタルサーチ（後方）の実装が必要 |
| `F_CHGMOD_EOL_NEL` | 31084 | 入力改行コード指定(NEL) | NEL（U+0085）改行コードのバッファ・保存・描画対応が必要 |
| `F_CHGMOD_EOL_PS` | 31085 | 入力改行コード指定(PS) | PS（U+2029）改行コードのバッファ・保存・描画対応が必要 |
| `F_CHGMOD_EOL_LS` | 31086 | 入力改行コード指定(LS) | LS（U+2028）改行コードのバッファ・保存・描画対応が必要 |
| `F_SELECT_COUNT_MODE` | 31144 | 文字カウントの方法を取得、設定する | 選択文字カウント方式（文字数／バイト数等）の切替・ステータス反映が必要 |
| `F_DLGWINLIST` | 31337 | ウィンドウ一覧ダイアログ | ウィンドウ／タブ一覧ダイアログ UI の新規実装が必要 |
| `F_WIN_OUTPUT` | 31370 | アウトプットウィンドウ表示 | マクロ TraceOut 用のアウトプットウィンドウ／ペイン UI の実装が必要 |
| `F_TAB_SEPARATE` | 31385 | 新規グループ | 新規タブグループ分離機能のデータモデル・UI 実装が必要 |
| `F_TAB_JOINTNEXT` | 31386 | 次のグループに移動 | タブグループ間移動機能のデータモデル・UI 実装が必要 |
| `F_TAB_JOINTPREV` | 31387 | 前のグループに移動 | タブグループ間移動機能のデータモデル・UI 実装が必要 |
| `F_MENU_RBUTTON` | 31580 | 右クリックメニュー | キーボード起点の右クリックメニュー表示コマンドの実装が必要 |

### C1（ブラウザ制約で本当に不可能） — 27 件
| 機能コード | 数値 | 本家説明 | 理由 |
| :--- | ---: | :--- | :--- |
| `F_FILE_REOPEN_UTF7` | 30116 | UTF-7で開き直す | UTF-7 はブラウザ標準 API / encoding-japanese 非対応（セキュリティ制約） |
| `F_ACTIVATE_SQLPLUS` | 30170 | Oracle SQL*Plusをアクティブ表示 | 外部デスクトップアプリ（Oracle SQL*Plus）の起動・制御はブラウザ不可 |
| `F_PLSQL_COMPILE_ON_SQLPLUS` | 30171 | Oracle SQL*Plusで実行 | 外部デスクトップアプリ（Oracle SQL*Plus）連携はブラウザ不可 |
| `F_PROFILEMGR` | 30191 | プロファイルマネージャ | Win32 の複数プロファイル管理・プロセス切替はブラウザ SPA では対象外 |
| `F_OPEN_FOLDER_IN_EXPLORER` | 30196 | ファイルの場所を開く | OS のエクスプローラー起動はブラウザセキュリティ上不可能 |
| `F_OPEN_COMMAND_PROMPT` | 30197 | コマンドプロンプトを開く | OS のコマンドプロンプト起動はブラウザセキュリティ上不可能 |
| `F_OPEN_COMMAND_PROMPT_AS_ADMIN` | 30198 | 管理者としてコマンドプロンプトを開く | 管理者権限コマンドプロンプト起動はブラウザセキュリティ上不可能 |
| `F_OPEN_POWERSHELL` | 31456 | PowerShellを開く | OS の PowerShell 起動はブラウザセキュリティ上不可能 |
| `F_OPEN_POWERSHELL_AS_ADMIN` | 31457 | 管理者としてPowerShellを開く | 管理者権限 PowerShell 起動はブラウザセキュリティ上不可能 |
| `F_COPYPATH` | 30620 | このファイルのパス名をクリップボードにコピー | ブラウザ仕様上、OS のフルパス文字列を取得できない |
| `F_COPYTAG` | 30621 | このファイルのパス名とカーソル位置をコピー | OS フルパスを取得できないため本家形式のタグ文字列を生成不可 |
| `F_COPYDIRPATH` | 30631 | このファイルのフォルダー名をクリップボードにコピー | ブラウザ仕様上、OS の親フォルダパス文字列を取得できない |
| `F_INS_FOLDER_USED_RECENTLY` | 30795 | 最近使ったフォルダー挿入 | ブラウザ仕様上、最近使ったフォルダの OS フルパスを保持・挿入不可 |
| `F_CODECNV_UTF72SJIS` | 30855 | UTF-7→SJISコード変換 | UTF-7 はブラウザ標準 API / encoding-japanese 非対応（セキュリティ制約） |
| `F_CODECNV_SJIS2UTF7` | 30863 | SJIS→UTF-7コード変換 | UTF-7 はブラウザ標準 API / encoding-japanese 非対応（セキュリティ制約） |
| `F_ISEARCH_MIGEMO_NEXT` | 30985 | 前方MIGEMOインクリメンタルサーチ | C/Migemo ネイティブ辞書・DLL はブラウザ単体で再現不可 |
| `F_ISEARCH_MIGEMO_PREV` | 30986 | 後方MIGEMOインクリメンタルサーチ | C/Migemo ネイティブ辞書・DLL はブラウザ単体で再現不可 |
| `F_CASCADE` | 31330 | 重ねて表示 | 複数 OS ウィンドウの重ねて表示はブラウザ単一タブ SPA では不可 |
| `F_BIND_WINDOW` | 31333 | グループ化 | 複数 OS ウィンドウのグループ化はブラウザ SPA では対象外 |
| `F_TOPMOST` | 31334 | 常に手前に表示 | ウィンドウの常に手前表示（HWND_TOPMOST）はブラウザ権限で不可 |
| `F_MAXIMIZE_V` | 31350 | 縦方向に最大化 | OS ウィンドウの縦方向最大化はブラウザ仕様上不可 |
| `F_MINIMIZE_ALL` | 31351 | すべて最小化 | 全 OS ウィンドウの最小化はブラウザ仕様上不可 |
| `F_MAXIMIZE_H` | 31352 | 横方向に最大化 | OS ウィンドウの横方向最大化はブラウザ仕様上不可 |
| `F_HELP_CONTENTS` | 31440 | ヘルプ目次 | Win32 .chm ヘルプファイルの起動はブラウザ環境では不可 |
| `F_HELP_SEARCH` | 31441 | ヘルプキーワード検索 | Win32 .chm ヘルプキーワード検索はブラウザ環境では不可 |
| `F_EXTHELP1` | 31450 | 外部ヘルプ１ | ローカル外部ヘルプ（.chm/.hlp）起動はブラウザ環境では不可 |
| `F_EXTHTMLHELP` | 31451 | 外部HTMLヘルプ | ローカル外部 HTML ヘルプファイル指定起動はブラウザ環境では不可 |

### C3（方針判断が必要） — 7 件
| 機能コード | 数値 | 本家説明 | 理由 |
| :--- | ---: | :--- | :--- |
| `F_FILESAVE_QUIET` | 30121 | 上書き保存(限定動作) | 無確認・限定動作の上書き保存は既存のデータ保全方針との整理が必要 |
| `F_OPTION_PLUGIN` | 32017 | 共通設定『プラグイン』 | ネイティブ DLL プラグイン非対応のためタブ／コマンドの扱い判断が必要 |
| `F_EXECMD` | 31271 | 外部コマンド実行 | 任意 OS シェルコマンドの直接実行はブラウザ不可・内蔵コマンド代替の是非判断が必要 |
| `F_TILE_V` | 31331 | 上下に並べて表示 | OS ウィンドウの上下並べ表示は不可（分割表示への読替可否の判断が必要） |
| `F_TILE_H` | 31332 | 左右に並べて表示 | OS ウィンドウの左右並べ表示は不可（分割表示への読替可否の判断が必要） |
| `F_NEXTGROUP` | 31381 | 次のグループ | タブグループ概念の導入要否・次タブ切替への読替判断が必要 |
| `F_PREVGROUP` | 31382 | 前のグループ | タブグループ概念の導入要否・前タブ切替への読替判断が必要 |

## カテゴリ別内訳（`ALL_COMMANDS`）
| カテゴリ | 件数 |
| :--- | ---: |
| ファイル | 19 |
| 編集 | 31 |
| 変換 | 16 |
| 検索 | 31 |
| ツール | 7 |
| 設定 | 12 |
| ウィンドウ | 14 |
| ヘルプ | 3 |

## 実行可能コマンド一覧（`ALL_COMMANDS`）
| ID | カテゴリ | コマンド名 |
| :--- | :--- | :--- |
| `new` | ファイル | 新規作成 |
| `new-win` | ファイル | 新規ウインドウを開く |
| `open` | ファイル | 開く |
| `save` | ファイル | 上書き保存 |
| `save-as` | ファイル | 名前を付けて保存 |
| `save-all` | ファイル | すべて上書き保存 |
| `save-close` | ファイル | 保存して閉じる |
| `close` | ファイル | 閉じる |
| `close-untitled` | ファイル | 閉じて(無題) |
| `close-open` | ファイル | 閉じて開く |
| `print` | ファイル | 印刷 |
| `print-prev` | ファイル | 印刷プレビュー |
| `print-setup` | ファイル | 印刷ページ設定 |
| `prop` | ファイル | ファイルのプロパティ |
| `browse` | ファイル | ブラウズ |
| `exit-all-edit` | ファイル | 編集の全終了 |
| `exit-app` | ファイル | サクラエディタの全終了 |
| `undo` | 編集 | 元に戻す |
| `redo` | 編集 | やり直し |
| `cut` | 編集 | 切り取り |
| `copy` | 編集 | コピー |
| `paste` | 編集 | 貼り付け |
| `del` | 編集 | 削除 |
| `select-all` | 編集 | すべて選択 |
| `reconvert` | 編集 | 再変換 |
| `copy-crlf` | 編集 | CRLF改行でコピー |
| `copy-wrap-nl` | 編集 | 折り返し位置に改行をつけてコピー |
| `box-paste` | 編集 | 矩形貼り付け |
| `word-complete` | 編集 | 単語補完 |
| `ins-datetime` | 編集 | 現在日時を挿入 |
| `ins-num` | 編集 | 連番挿入 |
| `ins-quote` | 編集 | 引用符を付加 |
| `ins-filename` | 編集 | ファイル名を挿入 |
| `dup-line` | 編集 | 行の二重化 |
| `del-line` | 編集 | 行の削除 |
| `trim-head` | 編集 | 行頭の空白削除 |
| `trim-tail` | 編集 | 行末の空白削除 |
| `remove-empty` | 編集 | 空行の削除 |
| `remove-dup` | 編集 | 重複行の削除 (ユニーク) |
| `sort-asc` | 編集 | 行の昇順ソート |
| `sort-desc` | 編集 | 行の降順ソート |
| `indent-right` | 編集 | 行インデント (字下げ) |
| `indent-left` | 編集 | 行逆インデント (字上げ) |
| `to-lower` | 変換 | 小文字に変換 |
| `to-upper` | 変換 | 大文字に変換 |
| `to-half` | 変換 | 全角→半角 |
| `to-kana` | 変換 | 半角カタカナ→全角カタカナ |
| `to-hira` | 変換 | 半角カタカナ→全角ひらがな |
| `tab-to-space` | 変換 | TAB→空白 |
| `space-to-tab` | 変換 | 空白→TAB |
| `code-change` | 変換 | 文字コード・改行指定 |
| `find` | 検索 | 検索 |
| `find-next` | 検索 | 次を検索 |
| `find-prev` | 検索 | 前を検索 |
| `replace` | 検索 | 置換 |
| `toggle-search-mark` | 検索 | 検索マークの切替え |
| `search-start-pos` | 検索 | 検索開始位置へ戻る |
| `inc-search` | 検索 | インクリメンタルサーチ |
| `bm-toggle` | 検索 | ブックマーク設定・解除 |
| `bm-next` | 検索 | 次のブックマーク |
| `bm-prev` | 検索 | 前のブックマーク |
| `bm-clear` | 検索 | 全ブックマーク解除 |
| `bm-extract` | 検索 | ブックマーク行の抽出 |
| `grep` | 検索 | Grep検索 |
| `jump` | 検索 | 指定行へジャンプ |
| `outline` | 検索 | アウトライン解析 |
| `file-tree` | 検索 | ファイルツリー |
| `tag-jump` | 検索 | タグジャンプ |
| `tag-jump-back` | 検索 | タグジャンプバック |
| `tag-file-create` | 検索 | タグファイルの作成 |
| `toggle-header` | 検索 | 同名のヘッダー/ソースを開く |
| `diff-cmp` | 検索 | ファイル内容比較 (DIFF) |
| `diff-next` | 検索 | 次の差分へ |
| `diff-prev` | 検索 | 前の差分へ |
| `diff-clear` | 検索 | 差分表示の全解除 |
| `match-bracket` | 検索 | 対括弧の検索 |
| `macro-rec` | ツール | キーマクロ記録の開始/終了 |
| `macro-save` | ツール | キーマクロの保存 |
| `macro-load` | ツール | キーマクロの読み込み |
| `macro-play` | ツール | キーマクロの実行 |
| `macro-manage` | ツール | マクロの実行・管理 |
| `macro-register` | ツール | マクロ登録 |
| `external-tool` | ツール | 外部コマンド実行 |
| `type-list` | 設定 | タイプ別設定一覧 |
| `type-settings` | 設定 | タイプ別設定 |
| `color-settings` | 設定 | カラー設定 |
| `common-settings` | 設定 | 共通設定 |
| `font-dialog` | 設定 | フォント設定 |
| `export-ini` | 設定 | 設定エクスポート (sakura.ini) |
| `import-ini` | 設定 | 設定インポート (sakura.ini) |
| `split-v` | ウィンドウ | 縦に分割 |
| `split-h` | ウィンドウ | 横に分割 |
| `split-quad` | ウィンドウ | 4分割 |
| `split-clear` | ウィンドウ | 分割解除 |
| `next-tab` | ウィンドウ | 次のタブ |
| `prev-tab` | ウィンドウ | 前のタブ |
| `command-list` | ヘルプ | コマンド一覧 |
| `about` | ヘルプ | サクラエディタについて |
| `del-prev-caret` | 編集 | カーソル前を削除 |
| `select-word` | 編集 | 単語の選択 |
| `select-line` | 編集 | 行の選択 |
| `mv-head` | 検索 | 行頭へ移動 |
| `mv-tail` | 検索 | 行末へ移動 |
| `mv-top` | 検索 | ファイル先頭へ移動 |
| `mv-bot` | 検索 | ファイル末尾へ移動 |
| `redraw` | ウィンドウ | 再描画 |
| `to-half-alnum` | 変換 | 全角英数→半角英数 |
| `to-full-alnum` | 変換 | 半角英数→全角英数 |
| `to-half-kana` | 変換 | 全角カタカナ→半角カタカナ |
| `to-full-kana` | 変換 | 全角カタカナに変換 |
| `to-full-hira` | 変換 | 全角ひらがなに変換 |
| `bm-invert` | 検索 | ブックマークの反転 |
| `bm-delete` | 検索 | ブックマーク行の削除 |
| `ro-revert` | ファイル | 元に戻して開き直す |
| `toggle-toolbar` | ウィンドウ | ツールバーの表示切替 |
| `toggle-fnkey` | ウィンドウ | ファンクションキーの表示切替 |
| `toggle-tabbar` | ウィンドウ | タブバーの表示切替 |
| `toggle-statusbar` | ウィンドウ | ステータスバーの表示切替 |
| `toggle-minimap` | ウィンドウ | ミニマップの表示切替 |
| `history-manage` | 設定 | 履歴の管理 |
| `wrap-none` | 設定 | 折り返さない |
| `wrap-col` | 設定 | 指定桁で折り返す |
| `wrap-right` | 設定 | 右端で折り返す |
| `wrap-column-count` | 設定 | 折り返し桁数の指定 |
| `toggle-overstrike` | 編集 | 挿入／上書きモード切替 |
| `toggle-viewmode` | ファイル | ビューモード切替 |
| `toggle-keyword-help` | ヘルプ | キーワードヘルプ表示切替 |
| `line-ending-crlf` | 変換 | 改行コードをCRLFに変換 |
| `line-ending-lf` | 変換 | 改行コードをLFに変換 |
| `line-ending-cr` | 変換 | 改行コードをCRに変換 |
| `split-v-toggle` | ウィンドウ | 上下分割の切替 |
| `split-h-toggle` | ウィンドウ | 左右分割の切替 |
| `cancel-mode` | 編集 | 各種モードの取り消し |
