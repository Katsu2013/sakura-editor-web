---
name: add-editor-command
description: >-
  WebApp01（サクラエディタ クローン）に新しいエディタ機能・編集コマンド・ショートカットを追加する際の
  配線漏れ防止チェックリスト。メニュー・ツールバー・マルチペイン・Undo・マクロ記録まで一貫して実装する。
---

# エディタコマンド追加チェックリスト

新しい編集機能やショートカットを追加する際、以下の配線ポイントを上から順に確認して実装漏れを防ぐ。

## 1. コアロジック & Undo / バッファ同期
- [ ] `src/core/` 配下にビジネスロジックを配置したか（UI コンポーネントに複雑なテキスト処理を抱え込まない）。
- [ ] バッファを変更する処理の前に `pushUndoState()` / `onBeforeChange()` を呼んでいるか。
- [ ] `TextBuffer` を直接変更する場合、バージョンインクリメントと `LineMap` 再構築・Canvas 再描画が走るか。
- [ ] 選択範囲を扱う場合、通常選択と矩形選択（`selection.isBoxSelect`）の両方を考慮したか。
- [ ] 改行コード（`CRLF` / `LF` / `CR`）を破壊していないか。

## 2. 入力・コンポーネント配線
- [ ] キーボードショートカットがある場合、`src/input/InputBridge.ts` にバインドし、必要に応じて `e.preventDefault()` でブラウザ既定動作を抑止したか。
- [ ] `src/ui/components/EditorView.tsx` の `bridgeHandlersRef` にハンドラを接続したか。
- [ ] `EditorView` に新しい props を追加した場合、`src/App.tsx` 内の **全 6 箇所の `<EditorView />`**（4分割×4 + メイン + 2分割）すべてに渡したか。
- [ ] `EditorView` で ref に最新 props を保持する場合、`useEffect` 内で更新しているか（レンダー中代入禁止）。

## 3. UI エントリポイント（メニュー・ツールバー・コマンド一覧）
- [ ] `src/ui/components/MenuBar.tsx` の適切なメニューへ追加し、`disabled` 条件がサクラエディタ仕様と一致しているか。
- [ ] 必要に応じて `ToolBar.tsx`、`ContextMenu.tsx`、`FunctionKeyBar.tsx` へ追加したか。
- [ ] `CommandListDialog`（コマンド一覧）にコマンドを登録したか。

## 4. マクロ記録・再生との連携（本家 `.mac` / `.js` 完全互換）
- [ ] 記録対象となる編集・移動・検索・置換・変換コマンドの場合、本家 `.mac` 形式の `S_Xxx(0);`（文字列引数は `formatSakuraMacroString` でシングルクォート化）を送出しているか。
- [ ] `src/core/macro/MacroEngine.ts` の `parseSafeCommandMacro`・`validateMacroOps`・`replayMacroOps`・Worker 内 `Editor` オブジェクトおよび `API_NAMES`（`S_Xxx` / `Xxx` バインド）に該当コマンドが実装されているか。

## 5. テスト・検証
- [ ] `src/core/**/__tests__/*.test.ts` に単体テストを追加したか。
- [ ] `npm test`（全件パス）、`npm run lint`（0 errors）、`npm run build`（成功）をすべて確認したか。
