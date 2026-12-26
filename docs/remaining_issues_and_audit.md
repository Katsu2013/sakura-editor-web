# 残件監査・パフォーマンス最適化・本家互換チェックリスト

対象: **サクラエディタ 32bit Ver. 2.4.3.7173 クローン（WebApp01）**  
作成基準コミット: `a490f73` (`main`)  
ステータス: **第 1 次監査・第 2 次監査・GitHub 外部報告 全件是正完了**（`UndoManager` 差分パッチ化のみ将来改善として記録）

本書は、コードベース監査で特定した **不具合・パフォーマンスボトルネック・本家 Ver. 2.4.3.7173 との仕様差** およびその是正状況を優先度順に記録したものです。

---

## 1. P0（最優先：体感性能に直結するボトルネック・明確なバグ） — ✅ 全件是正済

### 1.1 ✅ 【最重】カーソル移動／スクロールのたびに `lineMap.rebuildAll()` が再実行される
- **箇所**: `src/ui/components/EditorView.tsx` (L248-L263)
- **原因**: 設定変更反映用 `useEffect` の依存配列に `requestRender` が含まれており、`cursor` / `selection` / `viewport.scrollTop` / `imeText` が変化するたびに `FontMetrics.getMetrics()` → `layoutEngine.setConfig()` → **`lineMap.rebuildAll()`（全行再レイアウト）** → `requestRender()` が毎回走る。
- **是正方針**: `settings`・`viewport.width`・`zoomPercent` 変更時のみレイアウト再構築を実行し、描画呼び出し `requestRender()` 用の `useEffect` と分離する。

### 1.2 ✅ 【バグ】`TextTransform.ts` の全角→半角カタカナ変換不具合
- **箇所**: `src/core/transform/TextTransform.ts` (L14, L130)
- **原因**:
  1. `zenKataToHan()` の `kanaMap` に `'ｮ': 'ョ'` と **キーと値が逆** の定義がある（正: `'ョ': 'ｮ'`）。
  2. `toHalfWidth()` の正規表現が `/[\u30a1-\u30f6]/g` のため、`kanaMap` 内の `'ー'`・`'・'`・`'「'`・`'」'` が変換されない。
- **是正方針**: 逆転エントリを修正し、`kanaMap` を共通化して正規表現範囲を統一する（回帰テスト追加）。

### 1.3 ✅ 【バグ】`GrepEngine.ts` の正規表現置換でアンカー／先読み・後読みが壊れる
- **箇所**: `src/core/search/GrepEngine.ts` (L120-L128)
- **原因**: `text.replace(globalRegex, (...args) => matchStr.replace(lineRegex, processedReplace))` のようにマッチ済み部分文字列に対して `lineRegex` を再適用しているため、`^` / `$` / `(?<=...)` / `(?=...)` を含むパターンでは `$1` 等の置換が崩れる。
- **是正方針**: `replace()` コールバックのキャプチャ引数から直接置換文字列を展開する（または `globalRegex` の標準置換動作を利用する）。

### 1.4 ✅ 【最重】`DiffEngine.computeDiff()` が素朴な O(n×m) DP 行列 + `unshift()`
- **箇所**: `src/core/diff/DiffEngine.ts` (L15-L70)
- **原因**: 数千行同士を比較すると `matrix` で数千万要素（数百 MB 相当）を確保し、バックトラックで `diffResult.unshift()` を繰り返すため、フリーズ／OOM の原因になる。
- **是正方針**: 前後一致行のトリミング＋Myers 差分アルゴリズム（および `push()` → 最後 `reverse()`）へ置き換える。

### 1.5 ✅ 【実機再現バグ】`Alt + F` → `n` 等でメニュー操作後にエディタ画面へ謎の `n` が残る
- **箇所**: `src/ui/components/MenuBar.tsx` (L152-L260), `src/input/InputBridge.ts` (L134-L176)
- **原因**:
  1. `Alt+F` でメニューバーを展開してもエディタの不可視 `<textarea>` からフォーカスを外していない（`blur()` していない）。
  2. メニュー展開中に `n` を押した際、`keydown` で `preventDefault()` / `stopPropagation()` しても、ブラウザ／IME 経由の `composition`・`input` イベントや `ta.value` 残存分が `InputBridge` へ漏れ、新規作成後の画面に `'n'` が残る。
  3. 同様に `Alt+キー` でダイアログやメニューを開いた直後も `hiddenTextarea` がフォーカスを保持し続けるため、誤入力の原因になる。
- **是正方針**:
  - `MenuBar` のメニュー展開中（`openIndex !== null`）はエディタ側 `<textarea>` を `blur()` して `ta.value = ''` にリセットする（または `InputBridge` に `isMenuOpen` / フォーカス抑止ガードを設け、メニュー閉鎖時にのみ必要ならフォーカス復帰する）。
  - `MenuBar` 展開中の `keydown` 処理は `keyup` / `keypress` も含め確実にメニュー側で消費し、メニュー操作実行後に `setTimeout` で安全にフォーカス復帰する。
  - 関連バグ: `MenuBar.tsx` の単キーアクセスキー処理が `matchedItem.action` を持つ項目のみ対象にしており、**サブメニューを持つ項目（例: `開き直す(W)`・`挿入(I)`・`高度な操作(V)`・`ブックマーク(M)`）のアクセスキーが効かず本文へ文字漏れする**。また `ArrowRight` がサブメニュー展開ではなく次のトップメニューへ飛ぶ。

---

## 2. P1（高：重い処理・本家互換の重要な未反映項目） — ✅ 全件是正済

### 2.1 ✅ パフォーマンス最適化
| 項目 | 箇所 | 原因 | 是正方針 |
|---|---|---|---|
| 正規表現キーワード毎行コンパイル・`substring` 連打 | `src/core/syntax/SyntaxHighlighter.ts` (L830-L837, L982-L990) | 行ごとに `new RegExp(...)` を生成し、文字位置 `i` ごとに `text.substring(i)` + `toLowerCase()` を繰り返している | コンパイル済み `rk.regex` を `lastIndex = 0` で再利用し、先頭文字／事前小文字化で不要な文字列コピーを削減 |
| 検索マーク（`searchHighlight`）毎フレーム再スキャン | `src/renderer/CanvasRenderer.ts` (L259-L280) | スクロール・描画のたびに全可視行で `SearchEngine.findAllInLine()` を呼び出し | 検索正規表現を事前コンパイルし、折り返し行境界をまたぐマッチにも対応した論理行単位キャッシュを導入 |
| 対括弧探索（`BracketMatcher`）毎フレーム全行スキャン | `src/ui/components/EditorView.tsx` (L214-L216), `src/core/navigation/BookmarkManager.ts` (L84-L132) | 括弧上にカーソルがある間、描画ごとに同じ探索が走る（コメント・文字列内も無視しない） | `(buffer, version, cursor)` でメモ化し、将来的には構文状態を考慮してコメント／文字列内をスキップ |
| `SearchEngine.findPrevious()` の `^` 誤マッチ・配列展開 | `src/core/search/SearchEngine.ts` (L450-L505) | 循環検索時に `lineText.substring(minCol)` へ正規表現を当てており、行途中でも `^` がマッチする。また `[...lineText.matchAll(regex)]` で全一致を配列化している | 行全体に対して `exec` ループを回し、`minCol` 以上／`column` 未満の最後の 1 件のみ保持する |
| `CharEncoding.decode()` の高速化・UTF-8 誤判別防止 | `src/core/encoding/CharEncoding.ts` (L57-L110) | 大容量ファイルでも `Encoding.convert()` で JS 配列変換し、改行判定に 3 本の正規表現全走査を使用（先頭 `\n` / 末尾 `\r` も見逃す）。UTF-8 判別時も `from: 'AUTO'` を使用 | UTF-8 / UTF-16LE / UTF-16BE は `TextDecoder` を優先使用し、UTF-8 は `from: 'UTF8'` を指定。改行コード判定は単一 `charCodeAt` ループに統合 |

### 2.2 ✅ 本家サクラエディタ Ver. 2.4.3.7173 との仕様差・未接続項目

#### (A) `TypeSettingDialog` の値は `.ini` 互換済みだが、実動作に未接続の項目
| 設定項目 | 現状の挙動 | 該当箇所 |
|---|---|---|
| `autoIndentZenSpace`（全角空白も自動インデント） | `/^([ \t]+)/` のみで `\u3000` を無視 | `src/ui/components/EditorView.tsx` (L604-L609) |
| `rtrimPrevLine`（改行時に末尾の空白を削除） | Enter 時の末尾空白削除が未処理 | `src/ui/components/EditorView.tsx` (L600-L612) |
| `kinsokuHeadFlag` / `kinsokuTailFlag` / `kinsokuKutoFlag` / `kinsokuHead` / `kinsokuTail` / `kinsokuKuto` | `LayoutEngine` へ渡されておらず既定値（常に ON）のまま | `src/core/layout/LayoutEngine.ts` (L86-L90), `EditorView.tsx` |
| `lineTermType` / `lineTermChar`（行番号区切り: なし／縦線／任意文字） | 常に縦線固定描画 | `src/renderer/CanvasRenderer.ts` (L516-L525) |
| `stringEscape` / `stringLineOnly` / `stringEndLine` | `\` エスケープ固定・単一行固定で、`PL/SQL言語風 ""`・`なし`・未閉じ文字列の挙動が未反映 | `src/core/syntax/SyntaxHighlighter.ts` (L947-L961) |
| `smartIndent`（C/C++ スマートインデント） | `{` / `}` 入力時の自動字下げ増減が未実装 | `src/ui/components/EditorView.tsx` (L600-L612) |
| `defaultCodetype` / `defaultEoltype` / `defaultBom` | 新規作成時は共通設定側のみ参照 | `src/App.tsx` |

#### (B) 特殊記号・`[EOF]` の見た目・色設定・位置の違和感
- **箇所**: `src/renderer/CanvasRenderer.ts` (L396-L465), `src/renderer/symbols.ts` (L11-L206)
- **`[EOF]` の本家 Ver. 2.4.3.7173 との具体的な差異**:
  1. **表示位置**: 本家は最終行に改行がなければ **最終行テキスト末尾の直後（同一行）** に `[EOF]` を描画するが、現状は `eofRow = lineMap.getVisualLineCount()` 固定のため、改行がなくても常に次行先頭に表示される。
  2. **配色**: 本家標準（`C[EOF]=1,0,ffff00,000000,0`）は **シアン文字 `#00ffff` / 黒背景 `#000000`** だが、現状はティール背景 `#008080` / 白文字 `#ffffff` がハードコードされ、`colorSettings.eof` を無視している。
  3. **右端までの青実線**: `SymbolRenderer.drawEof()` が `[EOF]` 行の下にウィンドウ右端まで `#0000cc` の横線を独自描画している（本家には存在しない）。
  4. **表示切替フラグ**: `colorSettings.eof?.show` を参照せず `showSymbols.eof` のみを見ている。
- **その他特殊記号の色無視**:
  - `SymbolRenderer.drawFullWidthSpace` / `drawHalfWidthSpace` / `drawTab` / `drawLineEnding` / `drawEof` 呼び出し時に色引数が渡されておらず、`タイプ別設定 → カラー` で変更しても常にハードコード既定色（`#2e8b57` / `#4169e1` / `#008b8b` 等）のまま描画される（本家標準は全角空白 `#c0c0c0`・半角空白 `#c0c0c0`・タブ `#808080`・改行 `#0080ff`）。
- **その他の描画・UI の本家 Ver. 2.4.3.7173 との差異**:
  1. **最終行にも改行記号が描画される**（`CanvasRenderer.ts` L448-L454）: `span.logicalLine < buffer.getLineCount() - 1` チェックがなく、改行コードを持たない最終行（EOF 直前）にも `↵` / `↓` が描かれる。
  2. **折り返し記号（`RAP` / `wrapMarker`）未描画**: `span.endCharIndex < lineText.length` の折り返し行末に本家のマゼンタ色矢印が描かれない。
  3. **選択範囲（`C[SEL]`）が半透明ブルー固定**（`CanvasRenderer.ts` L202-L206）: `globalAlpha = 0.35` で塗るだけで、`colorSettings.selection` 未反映かつ文字色反転も行われない。
  4. **ルーラー（`renderRuler`）の色無視と数字の窮屈さ**（`CanvasRenderer.ts` L604-L668）: 既定 `rulerHeight = 13px` に対して `y = rulerHeight - 8`（`5px`）に `9px` フォントを描画するため数字上部が詰まる・切れる。また `colorSettings.ruler` / `wrapMarker` を未参照。
  5. **キャレット（カーソル）の未点滅・上書きモード形状固定・色無視**（`CanvasRenderer.ts` L497-L505）: 点滅せず、上書きモード（`Ins`）時もブロック／下線に変わらない。`colorSettings.caret` 未参照。
  6. **ブックマーク行の背景強調（`C[MRK]`）未描画**（`CanvasRenderer.ts` L571-L578）: ガター左端の青丸 `●` のみで、行背景色が塗られない。
  7. **`TabBar` のアクティブタブ色ズレ・共通設定未接続**（`TabBar.tsx` L174-L178）: アクティブタブ背景色が `#ffffef` 固定（本家本文色 `#fffbf0` と微妙に不一致）。また `equalWidth`・`multiLine`・`mouseWheelSwitch` が未接続。
  8. **`StatusBar` の文字コード値パネル幅**（`StatusBar.tsx` L160-L173）: `width: 78px` 固定のため、`U+3042 ('あ')` のような表記が切れることがある。
  9. **`TitleBar` の装飾ボタン**（`TitleBar.tsx` L45-L109）: 最小化・最大化・閉じるボタンに `onClick` が未接続（Web 制約上、最小化／最大化は対象外）。

#### (C) ダイアログ・入力・印刷の差異
| 項目 | 箇所 | 内容 |
|---|---|---|
| `SearchDialog` の置換オプション未接続 | `src/ui/components/Dialogs/SearchDialog.tsx` (L35-L37, L82-L127) | `consecutiveReplace`（連続置換）、`replaceTarget`（選択範囲／先頭／末尾／該当行削除）、`replaceScope`（ファイル全体／選択範囲）の UI 状態が `currentOptions` に含まれず実行時に無視される |
| `DiffDialog` の比較対象タブ state 未同期 | `src/ui/components/Dialogs/DiffDialog.tsx` (L23-L25) | `selectedTargetTabId` が初期 `useState` のまま固定されており、タブ切替・閉鎖後に古いタブIDが残る |
| `SaveAsDialog` の UTF-16 BOM 無し選択不可 | `src/ui/components/Dialogs/SaveAsDialog.tsx` (L66-L69) | `bomDisabled = !isUtf8` のため UTF-16LE / UTF-16BE が常に BOM 有り固定（本家では BOM 無し保存も選択可能） |
| `InputBridge` のハードコードショートカット優先 | `src/input/InputBridge.ts` (L186-L279) | `Ctrl+S/F/R/J/A/Z/Y` や `F2/F3/Ctrl+F2` 等を先に捕捉・`preventDefault()` するため、共通設定「キー割り当て」で変更しても一部が無視される。`Alt+Backspace`（Undo）も未対応 |
| `InputBridge` のホイール設定未反映 | `src/input/InputBridge.ts` (L88-L95) | 共通設定の `scrollLines`・`wheelPageScrollModifier`・`wheelHorizontalScrollModifier`（`Shift+ホイール` 横スクロール等）が未接続 |
| `PrintEngine` の印刷折り返し時の禁則処理未実装 | `src/core/print/PrintEngine.ts` (L78-L102) | 印刷時の折り返し `wrapLineByWidth()` で禁則処理が未適用（※ヘッダー／フッターの `&l`・`&c`・`&r` 分割は `parseHeaderFooterSections()` で実装済み） |
| `PrintPreviewDialog` のフォント未反映 | `src/ui/components/Dialogs/PrintPreviewDialog.tsx` (L28-L30), `src/App.tsx` | プレビュー表示に現在のタブ／タイプの `fontFamily`・`fontSize` が渡されておらず既定値固定 |
| `handleCloseAllTabs()` 後の新規無題タブ設定固定 | `src/App.tsx` (L2273-L2289) | タイトルが `'無題1.txt'`・文字コードが `'Shift_JIS'`・改行が `'CRLF'` にハードコードされており、共通設定の `defaultEncoding` / `defaultLineEnding` を反映していない |
| `EditorView` の `Ctrl+F2` ブックマーク切替時の通知漏れ | `src/ui/components/EditorView.tsx` (L914-L919) | `onBookmarkToggle` が `requestRender()` のみ呼んでおり、`onBookmarkChange?.()`（他ペイン同期・IndexedDB 即時保存）が漏れている |
| `MenuBar` のサブメニュー項目アクセスキー・キーボード操作未対応 | `src/ui/components/MenuBar.tsx` (L195-L255) | ドロップダウン展開中の `ArrowRight` がサブメニューを開かず隣のトップメニューへ移動し、サブメニュー付き項目のアクセスキーも無視される |
| `ContextMenu` のキーボード操作未対応 | `src/ui/components/ContextMenu.tsx` (L39-L43) | 右クリックメニューで `Escape` のみ対応し、上下矢印・`Enter`・アクセスキー単キーが未実装 |
| `WordCompletionPopup` の修飾キーチェック漏れ・色ズレ | `src/ui/components/WordCompletionPopup.tsx` (L81-L88, L119) | `1〜9` 直接選択で `!e.ctrlKey && !e.altKey && !e.metaKey` を確認しておらず修飾キー併用でも誤確定し得る。また背景色が `#ffffef` 固定 |
| `JumpDialog` の折り返し単位ジャンプ未反映・PL/SQL ブロックがダミー | `src/ui/components/Dialogs/JumpDialog.tsx` (L19, L44-L66) | `isCRLFLine`（改行単位／折り返し単位）の選択が `handleSubmit` で無視される。また `plsqlBlocks` がハードコードの例示値（1行目 / 10行目 / 25行目） |
| `NumberingDialog` で初期値 `0` が入力できない & `selectedLineCount` 未同期 | `src/ui/components/Dialogs/NumberingDialog.tsx` (L44, L52, L19) | `parseInt(..., 10) || 1` により `0`（0始まり連番）や増分 `0` が `1` に上書きされる。また `selectedLineCount` 変化時の state 同期がない（呼び出し側 `App.tsx` も `selectedLineCount={1}` 固定） |
| `FontDialog` のスタイル選択（太字・斜体）が未適用 | `src/ui/components/Dialogs/FontDialog.tsx` (L51, L64-L68) | UI 上に `標準 / 太字 / 斜体 / 太字 斜体` があるが、`handleOk` は `fontFamily` と `fontSize` しか渡さず破棄される |
| `FilePropertyDialog` の再計算メモ化漏れ | `src/ui/components/Dialogs/FilePropertyDialog.tsx` (L26-L35) | 開いている間の再レンダーごとに `buffer.getText()`・`replace()`・`CharEncoding.encode()` が走る（`useMemo` 未適用） |

---

## 3. P2（中〜低：UI パネル最適化・メモリ効率改善）

1. ✅ **`MiniMapPanel` の `React.memo` 化とテキスト行レイヤーキャッシュ**
   - 箇所: `src/ui/components/MiniMapPanel.tsx` (L18-L55)
   - カーソル 1 文字移動ごとに全行を再描画しているため、行レイヤーを `buffer.getVersion()` でキャッシュしカーソル枠だけ重ね描きする（是正済）。
2. ✅ **`FileTreePanel` の `React.memo` 化と不要な配列生成の抑止**
   - 箇所: `src/ui/components/FileTreePanel.tsx` (L20-L28), `src/App.tsx`
   - パネルが閉じていても毎レンダーで `currentDoc.bookmarkManager.getBookmarkedLines()` が呼ばれ、配列生成・ソートが走る（是正済）。
3. ✅ **`App.tsx` の `isCustomizedMainMenu` での毎回 `JSON.stringify()` 廃止**
   - 箇所: `src/App.tsx`
   - `useMemo` に置き換え済。
4. ⏳ **`UndoManager` の差分パッチ化（大容量ファイル時のメモリ削減・将来改善）**
   - 箇所: `src/core/buffer/UndoManager.ts` (L10-L47)
   - 現在は全文スナップショット保持（1MB 超 25 件 / 5MB 超 10 件の上限あり）。将来的に差分ベースへ移行するとメモリ効率が大幅に改善する。
5. ✅ **折り返し境界をまたぐ検索マークの描画対応**
   - 箇所: `src/renderer/CanvasRenderer.ts` (L265-L275)
   - 論理行キャッシュ化により折り返しで分断された語も正確にハイライト描画（是正済）。

---

## 4. 第 2 次監査・外部報告 — ✅ 全件是正済

### 4.1 ✅ P0（最優先：データ誤上書き・データ破壊・最重パフォーマンス問題）

#### 4.1.1 ✅ 【最重大・外部報告確認済】セッション復元時の同名ファイルハンドル誤紐付けによる誤上書きリスク
- **報告内容（GitHub 読者報告・現行コードにて再現確認済）**:
  - 別々のフォルダにある同名のファイル（例: `folderA/notes.txt` と `folderB/notes.txt`）を 2 つのタブで開いた状態でブラウザを再読み込みすると、両タブが後から開いた `folderB/notes.txt` の `FileSystemFileHandle` を参照してしまう。
  - そのまま 1 つ目のタブで上書き保存（`Ctrl+S`）すると、**別フォルダの `folderB/notes.txt` を無警告で誤上書きし、データ損失を引き起こす**。
  - さらに、ドラッグ＆ドロップや `<input type="file">` 経由で開いた（`fileHandle` を持たない）同名ファイルも、リロード後に別の `FileSystemFileHandle` に勝手に紐付いてしまう副次リスクがある。
- **箇所**: `src/App.tsx` (L1523-L1531, L316, L1906, L2064), `src/core/platform/FileHandleStore.ts` (L1-L76), `src/core/storage/SessionStore.ts`
- **原因**:
  1. `FileHandleStore` が `keyPath: 'name'`（ファイル名のみ）で `FileSystemFileHandle` を保存しており、同名ファイルを開くと既存エントリを上書きする。
  2. セッション復元時（`App.tsx` L1523-L1531）に、`FileHandleStore.getHandle(rt.title)` でファイル名のみで照合し、すべての同名タブへ同じハンドルを割り当てている。
  3. 併せて `FileHandleStore.ts` では `openDB()` した `IDBDatabase` を `finally` で `close()` していない。
- **是正方針**:
  - `FileHandleStore` に **タブ単位の専用キー（例: `tab:${tabId}`）** またはセッション連携用ハンドル保存 API（`saveTabHandle(tabId, handle)` / `getTabHandle(tabId)` / `removeTabHandle(tabId)` / `pruneTabHandles(liveTabIds)`）を追加し、「最近使ったファイル」用の名前キーとは明確に分離する。
  - `PersistedTabState` に `hasFileHandle?: boolean`（または `handleKey?: string`）を記録し、セッション復元時は **タブ固有キーに一致するハンドルのみ** を紐付ける（ファイル名フォールバックによる誤紐付けを禁止）。
  - ファイルオープン・名前を付けて保存・タブ閉鎖時にタブ単位ハンドルを同期・掃除し、`IDBDatabase.close()` も確実に行う。同名別フォルダ 2 タブの模擬テスト（回帰テスト）を追加する。

#### 4.1.2 ✅ 【データ破壊バグ】`handleReconvert`（編集→再変換）が文書全体を書き換える
- **箇所**: `src/App.tsx` (L833-L847)
- **原因**: 選択単語のみを変換すべきところで `currentDoc.buffer.getText()` を取得し、文書全体を一括で大文字／小文字／全角へ上書きしている。
- **是正方針**: 選択範囲のみを対象とし、未選択時はカーソル位置の単語範囲のみを抽出して置換する（`isReadOnly` 時は実行抑止）。

#### 4.1.3 ✅ 【保護漏れ】ビューモード（読み取り専用 `isReadOnly`）で編集コマンドが素通りする
- **箇所**: `src/App.tsx` (L689-L850, L2829-L2970, L3350-L3395), `src/ui/components/EditorView.tsx` (L1605-L1715)
- **原因**: キー入力以外（メニュー・ツールバー・ショートカット・右クリックメニューの切取／貼付／削除／行削除／行二重化／文字種変換／ソート／置換／マクロ実行）が `isReadOnly` を検証していない。
- **是正方針**: バッファ変更を伴う全ハンドラ・右クリックメニュー項目・マクロ変更系 API で `isReadOnly` をガードし、UI 上も無効表示にする。

#### 4.1.4 ✅ 【最重】1 文字入力のたびに構文状態キャッシュを 0 行目から全破棄している
- **箇所**: `src/renderer/CanvasRenderer.ts` (L169-L174), `src/core/syntax/SyntaxHighlighter.ts` (L1178-L1182)
- **原因**: `DocumentSyntaxStateTracker.invalidateFrom(lineIndex)` が用意されているにもかかわらず、`buffer.getVersion()` 変化時に毎回 `syntaxTracker.reset()` で全行破棄しており、10,000 行目での 1 文字入力ごとに 0 行目〜10,000 行目を全再トークン化している。
- **是正方針**: `TextBuffer` でバージョン更新ごとの最小変更行番号（`lastDirtyLine` 等）を追跡し、`CanvasRenderer` は `invalidateFrom(dirtyLine)` で変更行以降のみ無効化する。

#### 4.1.5 ✅ 【重】カーソル点滅（530ms ごと）で `EditorView` 全体が再レンダー＆Canvas 全描画される
- **箇所**: `src/ui/components/EditorView.tsx` (L206-L214, L338-L343, L617)
- **原因**: `caretVisible` を React `state` で 530ms ごとにトグルしているため、待機中でも毎秒約 2 回（4 分割時は全 4 ペインで毎秒約 8 回）React 再レンダー＋依存なし `useEffect` 2 本再実行＋Canvas フル描画が走る。
- **是正方針**: `caretVisibleRef`（`useRef`）へ移行し、フォーカス中ペインのみタイマーから直接 Canvas 再描画を呼び出す。

#### 4.1.6 ✅ 【重】カーソル 1 マス移動ごとに `App.tsx` 全体再レンダー＋リスナー再登録＋IndexedDB 全タブ書込みが走る
- **箇所**: `src/App.tsx` (L1372-L1381, L1580-L1586, L3747-L3752)
- **原因**: `tabs` state 内の `cursor` 更新のたびに `beforeunload`・グローバル `keydown` リスナーが解除＆再登録され、400ms デバウンスの `SessionStore.saveSession()` も毎回発火して全タブ本文を IndexedDB へ書き込んでいる。
- **是正方針**: `keydown` / `beforeunload` は `ref` 参照にしてマウント時 1 回のみ登録。`SessionStore` 保存は本文・タブ構成変更とカーソルのみ変更でデバウンスを分離する。

---

### 4.2 ✅ P1（高：編集バグ・本家サクラエディタ Ver. 2.4.3.7173 との仕様差）

| 項目 | 箇所 | 内容・是正方針 |
|---|---|---|
| **矩形選択（Box Select）の全角・タブ桁ズレ** | `src/core/buffer/TextBuffer.ts` (L247-L300, L339-L354), `src/App.tsx` (L2850-L2865) | `boxStartCol` / `boxEndCol` は表示桁（半角幅単位）なのに `substring(sCol, eCol)` の文字位置として処理しているため日本語・タブでズレる。表示桁↔文字位置変換ユーティリティを導入し、矩形コピー・切取・削除・貼付・文字種変換を正確に揃える |
| **フリーカーソル行末以右での視覚ワープ** | `src/core/layout/LineMap.ts` (L160-L179) | `pos.column > lineText.length` 時に `logicalToVisual()` が `visualColumn: 0` へフォールバックするバグ。最終スパン末尾桁＋超過文字数として正しく表示桁を返す |
| **最終行の行削除（`del-line`）が効かない** | `src/App.tsx` (L3353-L3360) | 最終行で `end: { line: l + 1, column: 0 }` がクランプされ無動作になる。`buffer.deleteLines([l])` を使用しカーソル位置を安全にクランプする |
| **`TextBuffer.modifiedLines` の行番号ズレ** | `src/core/buffer/TextBuffer.ts` (L175-L225) | 行挿入・行削除時に変更行インデックス `Set` をシフトしておらず、ガターの変更行マークが別行へズレる |
| **左右カーソル移動でのサロゲートペア分断** | `src/ui/components/EditorView.tsx` (L883-L895) | `onMoveCursor` が `column ± 1` 固定のため絵文字 `🌸` やサロゲート漢字 `𠮷` を分断する。サロゲートペア境界で 2 単位移動させる |
| **`Shift+Click` / `Alt+Shift+Click` 選択始点バグ** | `src/ui/components/EditorView.tsx` (L1443-L1455) | 既存選択の `start` を維持せず、また `dragStartVisualColRef` を直前に上書きしてから `boxStartCol` に渡すため `Alt+Shift+Click` が幅 0 になる |
| **ファンクションキー割当と下部バーの食い違い** | `src/App.tsx` (L3677-L3740, L3320), `src/ui/components/FunctionKeyBar.tsx` (L16-L90) | バー表示（`F5=再描画`, `Shift+F5=開き直す`, `F7=切り取り`, `F8=コピー`, `F9=貼り付け`, `F6=単語選択`, `F10=半角カタ`）とグローバル `defaultMap`（`F5=開き直す`, `F7=次差分`）が矛盾・未割当。また `word-complete` が無動作、`FunctionKeyBar` の `Shift`/`Ctrl` が `window.blur` で固着する |
| **未選択時 `Ctrl+X`（現在行切り取り）未対応** | `src/ui/components/EditorView.tsx` (L956, L1630), `src/App.tsx` (L690) | 本家標準の「未選択時 `Ctrl+X` / `F7` で現在行全体（改行含む）を切り取り」に対応し、右クリック「コピー(C)」の未選択時無効化も解除する |
| **日本語単語移動・ダブルクリック・トリプルクリック** | `src/ui/components/EditorView.tsx` (L1147-L1166, L1514-L1557) | 文字種境界（英数／ひらがな／カタカナ／漢字／半角カナ／記号／空白）で単語を区切り、`Ctrl+←`/`→` の行跨ぎ移動とトリプルクリック行選択を実装する |
| **ソフトタブ桁計算・複数行インデント境界** | `src/ui/components/EditorView.tsx` (L1200-L1280) | ソフトタブは `visualColumn % tabSize` を使用。複数行選択の終端が `end.column === 0` の行を除外し、`Shift+Tab` の最終行オフセット計算と不要 Undo 記録を修正する |
| **折り返し行での `Home`/`End`/`PageUp`/`PageDown`** | `src/ui/components/EditorView.tsx` (L1075-L1145) | 折り返し表示中は表示行（`LineMap`）単位で移動・ページ送りを行うよう本家仕様に合わせる |
| **対括弧ハイライトの色・表示フラグ無視** | `src/renderer/CanvasRenderer.ts` (L621-L634) | `colorSettings.bracket` の `show` / `fg` / `bg` / `bold` を反映する |
| **選択範囲（`C[SEL]`）コントラスト文字色・背景色統一** | `src/renderer/CanvasRenderer.ts` (L206-L256), `src/ui/components/EditorView.tsx` (L1803) | 選択範囲に `colorSettings.selection` の背景色・コントラスト文字色を反映し、`EditorView` コンテナの `#ffffef` 固定も `colorSettings.text.bg` 連動に統一する |
| **「閉じて(無題)」「閉じて開く」の保存確認競合** | `src/App.tsx` (L3258-L3259) | 未保存確認ダイアログの確定・キャンセルを待ってから新規作成／開くを実行する |

---

## 5. ブラウザ制約として対象外（本家完全再現しない領域）
- Windows レジストリ操作、エクスプローラー右クリック統合、`.chm` ヘルプ、ネイティブ Win32 DLL プラグイン、VBScript（`.vbs`）/ ActiveX（`WScript.Shell` / `Scripting.FileSystemObject`）、バイナリ `LOGFONT` 構造体。
