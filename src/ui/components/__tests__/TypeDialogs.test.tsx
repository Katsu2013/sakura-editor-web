// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { TypeListDialog } from '../Dialogs/TypeListDialog';
import { TypeSettingDialog } from '../Dialogs/TypeSettingDialog';
import { DEFAULT_TYPE_SETTINGS } from '../../../core/config/TypeSettingsModel';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('UI: TypeListDialog and TypeSettingDialog (v2.4.3 parity)', () => {
  it('TypeListDialog uses ↓ (O), defaults ダブルクリックで開く to unchecked, and cancels without changing list', () => {
    const onClose = vi.fn();
    const onSelectType = vi.fn();
    const onEditType = vi.fn();
    const onUpdateList = vi.fn();

    render(
      <TypeListDialog
        isOpen={true}
        typeSettingsList={DEFAULT_TYPE_SETTINGS}
        activeTypeId="type-base"
        onClose={onClose}
        onSelectType={onSelectType}
        onEditType={onEditType}
        onUpdateList={onUpdateList}
      />
    );

    expect(screen.getByRole('button', { name: '↓ (O)' })).toBeTruthy();
    const dblCheck = screen.getByLabelText('ダブルクリックで開く') as HTMLInputElement;
    expect(dblCheck.checked).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'キャンセル(X)' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onUpdateList).not.toHaveBeenCalled();
  });

  it('TypeSettingDialog aligns text-type defaults, access keys 下へ(G), and does not save on cancel', () => {
    const textType = DEFAULT_TYPE_SETTINGS.find((t) => t.id === 'type-text')!;
    const onClose = vi.fn();
    const onSave = vi.fn();

    const { container } = render(
      <TypeSettingDialog
        isOpen={true}
        typeItem={textType}
        initialTab="window"
        onClose={onClose}
        onSave={onSave}
      />
    );

    // ウィンドウタブ: 「桁数」表記、背景画像プレースホルダーなし
    expect(container.textContent).toContain('桁数');
    expect(container.textContent).not.toContain('最小桁数');
    expect(screen.queryByPlaceholderText('画像ファイル名')).toBeNull();

    // 支援タブ: 混在警告既定 ON、外部ヘルプのプレースホルダーなし
    fireEvent.click(screen.getByRole('button', { name: '支援' }));
    const warnMixed = screen.getByLabelText('保存時に改行コードの混在を警告する(E)') as HTMLInputElement;
    expect(warnMixed.checked).toBe(true);
    expect(screen.queryByPlaceholderText('ヘルプファイル (.chm, .hlp, .exe)')).toBeNull();
    expect(screen.queryByPlaceholderText('HTMLヘルプファイル (.html, .chm)')).toBeNull();

    // カラータブ: コメントスタイルにダミープレースホルダーなし
    fireEvent.click(screen.getByRole('button', { name: 'カラー' }));
    expect(screen.queryByPlaceholderText('/*')).toBeNull();
    expect(screen.queryByPlaceholderText('*/')).toBeNull();
    expect(screen.queryByPlaceholderText('//')).toBeNull();

    // 正規表現キーワードタブ: 下へ(G)
    fireEvent.click(screen.getByRole('button', { name: '正規表現キーワード' }));
    expect(screen.getByRole('button', { name: '下へ(G)' })).toBeTruthy();

    // キーワードヘルプタブ: 下へ(G)、偽の内蔵辞書 js.dict が既定で入っていない
    fireEvent.click(screen.getByRole('button', { name: 'キーワードヘルプ' }));
    expect(screen.getByRole('button', { name: '下へ(G)' })).toBeTruthy();
    expect(container.textContent).not.toContain('js.dict');

    // キャンセル時は onSave を呼ばない
    fireEvent.click(screen.getByRole('button', { name: 'キャンセル' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
  });
});
