// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CommonSettingDialog } from '../Dialogs/CommonSettingDialog';
import { DEFAULT_COMMON_SETTINGS, type CommonSettingsModel } from '../../../core/config/CommonSettingsModel';
import { PlatformService } from '../../../core/platform/PlatformService';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function makeSettings(): CommonSettingsModel {
  return structuredClone(DEFAULT_COMMON_SETTINGS);
}

describe('UI: CommonSettingDialog', () => {
  it('toggles macro autoExecOnSave and persists only on OK (never on Cancel)', () => {
    const onSave = vi.fn();
    const onClose = vi.fn();
    const base = makeSettings();
    base.macros = [
      { id: 1, name: 'save-hook.js', path: 'save-hook.js', shortcut: '', autoExecOnSave: false },
    ];

    const { rerender } = render(
      <CommonSettingDialog
        isOpen={true}
        initialTab="macro"
        settings={base}
        typeSettingsList={[]}
        onClose={onClose}
        onSave={onSave}
      />
    );

    const checkbox = screen.getByLabelText(/ファイル保存前/) as HTMLInputElement;
    expect(checkbox.checked).toBe(false);
    fireEvent.click(checkbox);
    expect(checkbox.checked).toBe(true);

    // キャンセル時は onSave を呼ばない
    fireEvent.click(screen.getByRole('button', { name: 'キャンセル' }));
    expect(onSave).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);

    // 再度開いて ON -> OK で保存される
    rerender(
      <CommonSettingDialog
        isOpen={false}
        initialTab="macro"
        settings={base}
        typeSettingsList={[]}
        onClose={onClose}
        onSave={onSave}
      />
    );
    rerender(
      <CommonSettingDialog
        isOpen={true}
        initialTab="macro"
        settings={base}
        typeSettingsList={[]}
        onClose={onClose}
        onSave={onSave}
      />
    );
    const checkbox2 = screen.getByLabelText(/ファイル保存前/) as HTMLInputElement;
    expect(checkbox2.checked).toBe(false);
    fireEvent.click(checkbox2);
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0].macros[0].autoExecOnSave).toBe(true);
  });

  it('registers and clears EditorConfig on file tab without calling real pickers', async () => {
    const ecContent = 'root = true\n[*]\nindent_size = 2\n';
    const pickSpy = vi.spyOn(PlatformService, 'pickFile').mockResolvedValue({
      name: '.editorconfig',
      path: '.editorconfig',
      content: ecContent,
      size: ecContent.length,
    });
    const onSave = vi.fn();
    const onClose = vi.fn();

    render(
      <CommonSettingDialog
        isOpen={true}
        initialTab="file"
        settings={makeSettings()}
        typeSettingsList={[]}
        onClose={onClose}
        onSave={onSave}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: '.editorconfig を選択...' }));
    await waitFor(() => {
      expect(screen.getByText(new RegExp(`\\.editorconfig（${ecContent.length} 文字）`))).toBeTruthy();
    });
    expect(pickSpy).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: '解除 / クリア' }));
    expect(screen.getByText(/登録状態:\s*未登録/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'キャンセル' }));
    expect(onSave).not.toHaveBeenCalled();
  });

  it('displays explicit unsupported warning on plugin tab', () => {
    const { container } = render(
      <CommonSettingDialog
        isOpen={true}
        initialTab="plugin"
        settings={makeSettings()}
        typeSettingsList={[]}
        onClose={vi.fn()}
        onSave={vi.fn()}
      />
    );

    expect(container.textContent).toContain('ネイティブ Win32 DLL プラグイン');
    expect(container.textContent).toContain('未対応');
    expect(container.textContent).toContain('プラグインコードの実行は行いません');
  });

  it('uses OK/キャンセル/ヘルプ without 適用(A), independent checkboxes on tabbar, bEnableExtEol/copy/paste on edit, and v2.4.3 stats on keyword', () => {
    const onSave = vi.fn();
    const onClose = vi.fn();
    const base = makeSettings();

    const { rerender, container } = render(
      <CommonSettingDialog
        isOpen={true}
        initialTab="tabbar"
        settings={base}
        typeSettingsList={[]}
        onClose={onClose}
        onSave={onSave}
      />
    );

    // 本家 v2.4.3 準拠: 適用(A) ボタンなし
    expect(screen.queryByRole('button', { name: '適用(A)' })).toBeNull();
    expect(screen.getByRole('button', { name: 'OK' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'キャンセル' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'ヘルプ(H)' })).toBeTruthy();

    // タブバー: 2項目とも独立チェックボックス（ラジオボタンではない）
    const retainCb = screen.getByLabelText(/最後のファイルを閉じたとき/) as HTMLInputElement;
    const closeOnlyCb = screen.getByLabelText(/ウィンドウの閉じるボタンは現在のファイルのみ閉じる/) as HTMLInputElement;
    expect(retainCb.type).toBe('checkbox');
    expect(closeOnlyCb.type).toBe('checkbox');
    expect(retainCb.checked).toBe(true);
    expect(closeOnlyCb.checked).toBe(false);
    fireEvent.click(closeOnlyCb);
    expect(retainCb.checked).toBe(true);
    expect(closeOnlyCb.checked).toBe(true);

    // キャンセル時は保存されない
    fireEvent.click(screen.getByRole('button', { name: 'キャンセル' }));
    expect(onSave).not.toHaveBeenCalled();

    // 編集タブ: 選択なしコピー / 改行コード変換貼付 / 拡張改行コード NEL,PS,LS
    rerender(
      <CommonSettingDialog
        isOpen={true}
        initialTab="edit"
        settings={base}
        typeSettingsList={[]}
        onClose={onClose}
        onSave={onSave}
      />
    );
    const extEolCb = screen.getByLabelText(/改行コードNEL, PS, LSを有効にする/) as HTMLInputElement;
    expect(extEolCb.checked).toBe(false);
    expect((screen.getByLabelText(/選択なしでコピーを可能にする/) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByLabelText(/改行コードを変換して貼り付ける/) as HTMLInputElement).checked).toBe(false);
    fireEvent.click(extEolCb);
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0].edit.enableExtEol).toBe(true);

    // 強調キーワードタブ: 最大 63 文字・登録数・空き個数表示
    rerender(
      <CommonSettingDialog
        isOpen={true}
        initialTab="keyword"
        settings={base}
        typeSettingsList={[]}
        onClose={onClose}
        onSave={onSave}
      />
    );
    expect(container.textContent).toMatch(/\(最大 63 文字, 登録数 \d+, 空き \d+ 個\)/);
  });

  it('wires statusbar byte mode, format live preview without print header/footer, grep regex note, backup default 10, and macro open/type auto-exec checkboxes', () => {
    const onSave = vi.fn();
    const onClose = vi.fn();
    const base = makeSettings();
    base.macros = [
      { id: 0, name: 'evt.js', path: 'evt.js', shortcut: '', autoExecOnOpen: false, autoExecOnTypeChange: false, autoExecOnSave: false },
    ];

    const { rerender, container } = render(
      <CommonSettingDialog
        isOpen={true}
        initialTab="statusbar"
        settings={base}
        typeSettingsList={[]}
        onClose={onClose}
        onSave={onSave}
      />
    );
    const byteCb = screen.getByLabelText(/バイト単位で表示する/) as HTMLInputElement;
    expect(byteCb.checked).toBe(false);
    fireEvent.click(byteCb);
    expect(byteCb.checked).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0].statusbar.selectCountMode).toBe('byte');

    onSave.mockClear();
    rerender(
      <CommonSettingDialog
        isOpen={true}
        initialTab="format"
        settings={base}
        typeSettingsList={[]}
        onClose={onClose}
        onSave={onSave}
      />
    );
    expect(container.textContent).toContain('例: 2026/12/31 23:41:57');
    expect(container.textContent).toContain('印刷ページ設定');
    expect(container.textContent).not.toContain('ヘッダー書式:');

    rerender(
      <CommonSettingDialog
        isOpen={true}
        initialTab="grep"
        settings={base}
        typeSettingsList={[]}
        onClose={onClose}
        onSave={onSave}
      />
    );
    expect(container.textContent).toContain('JavaScript 標準 RegExp 固定');
    expect(container.textContent).toContain('bregonig.dll');

    rerender(
      <CommonSettingDialog
        isOpen={true}
        initialTab="backup"
        settings={base}
        typeSettingsList={[]}
        onClose={onClose}
        onSave={onSave}
      />
    );
    expect(base.backup.maxGenerations).toBe(10);

    rerender(
      <CommonSettingDialog
        isOpen={true}
        initialTab="macro"
        settings={base}
        typeSettingsList={[]}
        onClose={onClose}
        onSave={onSave}
      />
    );
    const openCb = screen.getByLabelText(/新規／開いた後/) as HTMLInputElement;
    const typeCb = screen.getByLabelText(/タイプ変更後/) as HTMLInputElement;
    expect(openCb.checked).toBe(false);
    expect(typeCb.checked).toBe(false);
    fireEvent.click(openCb);
    fireEvent.click(typeCb);

    fireEvent.click(screen.getByRole('button', { name: 'キャンセル' }));
    expect(onSave).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0].macros[0].autoExecOnOpen).toBe(true);
    expect(onSave.mock.calls[0][0].macros[0].autoExecOnTypeChange).toBe(true);
  });

  it('supports reordering on custmenu and displays honest browser-constraint notes on helper, fname, file, and keybind', () => {
    const onSave = vi.fn();
    const base = makeSettings();
    base.custMenu = {
      currentMenuId: 1,
      menus: {
        1: [
          { id: 'undo', name: '元に戻す(U)' },
          { id: 'redo', name: 'やり直し(R)' },
        ],
      },
    };

    const { rerender, container } = render(
      <CommonSettingDialog
        isOpen={true}
        initialTab="custmenu"
        settings={base}
        typeSettingsList={[]}
        onClose={vi.fn()}
        onSave={onSave}
      />
    );

    // 1件目を選択して ↓(O) で入れ替え -> OK で順序反映
    fireEvent.click(screen.getByRole('button', { name: '↓(O)' }));
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0].custMenu.menus[1].map((i: { id: string }) => i.id)).toEqual([
      'redo',
      'undo',
    ]);

    rerender(
      <CommonSettingDialog
        isOpen={true}
        initialTab="helper"
        settings={base}
        typeSettingsList={[]}
        onClose={vi.fn()}
        onSave={onSave}
      />
    );
    expect(container.textContent).toContain('migemo');
    expect(container.textContent).toContain('未対応');

    rerender(
      <CommonSettingDialog
        isOpen={true}
        initialTab="fname"
        settings={base}
        typeSettingsList={[]}
        onClose={vi.fn()}
        onSave={onSave}
      />
    );
    expect(container.textContent).toContain('簡易表示置換表');
    expect(container.textContent).toContain('未対応');

    rerender(
      <CommonSettingDialog
        isOpen={true}
        initialTab="file"
        settings={base}
        typeSettingsList={[]}
        onClose={vi.fn()}
        onSave={onSave}
      />
    );
    expect(container.textContent).toContain('排他ロック');
    expect(container.textContent).toContain('未対応');

    rerender(
      <CommonSettingDialog
        isOpen={true}
        initialTab="keybind"
        settings={base}
        typeSettingsList={[]}
        onClose={vi.fn()}
        onSave={onSave}
      />
    );
    expect(container.textContent).toContain('マウス・ホイール割り当て');
    expect(container.textContent).toContain('未対応');
  });

  it('wires Batch 4 checkboxes on edit, helper, and file tabs and never saves on cancel', () => {
    const onSave = vi.fn();
    const base = makeSettings();

    const { rerender } = render(
      <CommonSettingDialog
        isOpen={true}
        initialTab="edit"
        settings={base}
        typeSettingsList={[]}
        onClose={vi.fn()}
        onSave={onSave}
      />
    );

    const wrapCopy = screen.getByLabelText(/折り返し行に改行を付けてコピー/) as HTMLInputElement;
    const unselectCopy = screen.getByLabelText(/コピーしたら選択解除/) as HTMLInputElement;
    const linePaste = screen.getByLabelText(/ラインモード貼り付けを可能にする/) as HTMLInputElement;
    const clickableUrl = screen.getByLabelText(/クリックで URL を選択/) as HTMLInputElement;
    const boxDel = screen.getByLabelText(/矩形入力で選択範囲を削除する/) as HTMLInputElement;
    fireEvent.click(wrapCopy);
    fireEvent.click(unselectCopy);
    fireEvent.click(linePaste);
    fireEvent.click(clickableUrl);
    fireEvent.click(boxDel);
    fireEvent.click(screen.getByRole('button', { name: 'キャンセル' }));
    expect(onSave).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0].edit.addCrlfOnWrapCopy).toBe(true);
    expect(onSave.mock.calls[0][0].edit.unselectAfterCopy).toBe(true);
    expect(onSave.mock.calls[0][0].edit.enableLineModePaste).toBe(false);
    expect(onSave.mock.calls[0][0].edit.clickableUrl).toBe(false);
    expect(onSave.mock.calls[0][0].edit.overWriteBoxDelete).toBe(true);

    onSave.mockClear();
    rerender(
      <CommonSettingDialog
        isOpen={true}
        initialTab="helper"
        settings={base}
        typeSettingsList={[]}
        onClose={vi.fn()}
        onSave={onSave}
      />
    );
    const enterCb = screen.getByLabelText('Enter') as HTMLInputElement;
    const tabCb = screen.getByLabelText('Tab') as HTMLInputElement;
    const rightCb = screen.getByLabelText(/→\(R\)/) as HTMLInputElement;
    expect(enterCb.checked).toBe(true);
    expect(tabCb.checked).toBe(false);
    expect(rightCb.checked).toBe(true);
    fireEvent.click(tabCb);
    fireEvent.click(rightCb);
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(onSave.mock.calls[0][0].helper.compDecideTab).toBe(true);
    expect(onSave.mock.calls[0][0].helper.compDecideRight).toBe(false);

    onSave.mockClear();
    rerender(
      <CommonSettingDialog
        isOpen={true}
        initialTab="file"
        settings={base}
        typeSettingsList={[]}
        onClose={vi.fn()}
        onSave={onSave}
      />
    );
    fireEvent.click(screen.getByLabelText(/無変更でも上書きする/));
    fireEvent.click(screen.getByLabelText(/閉じて開く/));
    fireEvent.click(screen.getByLabelText(/大きい場合に警告する/));
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(onSave.mock.calls[0][0].file.saveWithoutChange).toBe(false);
    expect(onSave.mock.calls[0][0].file.dropOpenClose).toBe(true);
    expect(onSave.mock.calls[0][0].file.warnLargeFile).toBe(false);
  });
});
