# WebApp01 (サクラエディタ Web SPA クローン) エージェント開発ガイド

本リポジトリは **サクラエディタ 32bit Ver. 2.4.3.7173** の動作・外観・仕様をブラウザ上で再現する Web SPA（React + TypeScript + Vite + Canvas 描画）である。

---

## 1. 仕様・設計の大原則

- **サクラエディタ実機仕様を基準とする**
  - 一般的な Web エディタや VS Code の挙動ではなく、サクラエディタ Ver. 2.4.3.7173 の標準仕様に合わせる。
  - 例：未選択時 `Ctrl+C`（F8）で現在行全体（改行含む）をコピー、単一行選択時の `Tab` 挙動、ソフトタブ（SPACE の挿入）、逆インデント（`Shift+Tab`）の空白幅補正、全角括弧ジャンプ、循環検索時のステータスバー通知、印刷ヘッダー/フッター位置マクロ（`&l`, `&c`, `&r`）。
- **改行コードの保護**
  - ファイルごとの改行コード（`CRLF` / `LF` / `CR`）を保持し、編集・コピー・一括置換などで `\n` 固定に汚染しない。

---

## 2. アーキテクチャ固有の規約（再発防止ルール）

### 2.1 `EditorView` の全ペイン配線
- `src/App.tsx` には `<EditorView />` が **6箇所**（4分割用 4ペイン + 通常ペイン + 2分割ペイン）存在する。
- `EditorView` に新しい props（コールバックや設定など）を追加した場合、**全6箇所すべてに漏れなく配線する**こと。

### 2.2 Undo 履歴の徹底
- バッファ内容または改行コードを変更するあらゆる操作（文字入力、削除、貼付、切取、インデント、一括置換、改行コード変換ダイアログ適用、マクロ実行など）の前に、必ず `pushUndoState()` または `onBeforeChange()` を呼び出す。

### 2.3 `TextBuffer` のバージョンと描画同期
- `src/core/buffer/TextBuffer.ts` の内容を直接変更するメソッド（例：改行コード一括変換）を追加・修正した場合は、必ずバッファのバージョンをインクリメントし、`LineMap` 再構築および Canvas 再描画が確実に走るようにする。

### 2.4 矩形選択（BoxSelect）の分岐
- 選択範囲に対する削除・切り取り・貼り付け・文字入力などの編集処理では、通常選択だけでなく必ず `selection.isBoxSelect`（`boxStartCol` / `boxEndCol`）の分岐を処理する。

### 2.5 ダイアログの state 同期
- ダイアログコンポーネント（`src/ui/components/Dialogs/*.tsx`）は、ダイアログを開いた際（`isOpen`）および対象タブの props（文字コード、改行コード、タイプ別設定など）が変化した際に、内部 state を必ず再同期する。タブ切替後に別ファイルの古い値が残らないようにする。

### 2.6 React Refs と OxLint / React Compiler 規約
- `src/ui/components/EditorView.tsx` の `bridgeHandlersRef` など、最新 props / コールバックを `useRef` 経由で参照する場合は、**レンダー本体ではなく `useEffect` 内で `ref.current` を更新する**（`react(refs)` 警告回避）。

### 2.7 マクロエンジン（`MacroEngine.ts`）のサンドボックス制約
- `src/core/macro/MacroEngine.ts` は `"use strict"` を付与して `new Function(...)` でマクロを実行する。
- 遮断グローバル引数リストに、strict mode で仮引数名として構文エラーになる予約語（`eval`, `arguments`）を含めないこと。

---

## 3. 検証・テストルール

コード変更後は、完了報告の前に必ず以下 3 つすべてを実行してパスさせること。

1. **単体・統合テスト**: `npm test`（Vitest 全件パス）
2. **静的解析**: `npm run lint`（OxLint エラー 0 件）
3. **型検査 & 本番ビルド**: `npm run build`（`tsc -b && vite build` 成功）

- `src/core/` 配下のコアロジック（バッファ、検索・置換、レイアウト、エンコーディング、マクロ、印刷など）を修正・追加した場合は、対応する `src/core/**/__tests__/*.test.ts` に回帰テストを追加する。
- 本プロジェクトは Windows / PowerShell 環境で運用されている。

---

## 4. 利用可能なプロジェクトスキル

- **`.agents/skills/sakura-release-audit/SKILL.md`**: リリース版品質・サクラエディタ仕様の網羅監査とレポート生成を行う際に使用。
- **`.agents/skills/add-editor-command/SKILL.md`**: 新しいエディタコマンドやショートカットを追加する際の配線漏れ防止チェックリストとして使用。
