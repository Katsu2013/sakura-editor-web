// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MacroInputDialog, MacroYesNoDialog } from '../Dialogs/MacroPromptDialogs';
import { SaveConfirmDialog } from '../Dialogs/SaveConfirmDialog';
import { EncodingDialog } from '../Dialogs/EncodingDialog';
import { SaveAsDialog } from '../Dialogs/SaveAsDialog';
import { confirmSaveAsBackupBeforePicker } from '../../../core/platform/FileLimits';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('UI: MacroPromptDialogs', () => {
  it('handles YesNoBox mode (yes / no / Escape / close button)', () => {
    const onResolve = vi.fn();
    const { rerender } = render(
      <MacroYesNoDialog mode="yesno" message="続行しますか？" onResolve={onResolve} />
    );

    expect(screen.getByRole('dialog').textContent).toContain('続行しますか？');
    fireEvent.click(screen.getByRole('button', { name: 'はい(Y)' }));
    expect(onResolve).toHaveBeenLastCalledWith(true);

    fireEvent.click(screen.getByRole('button', { name: 'いいえ(N)' }));
    expect(onResolve).toHaveBeenLastCalledWith(false);

    rerender(<MacroYesNoDialog mode="yesno" message="Escテスト" onResolve={onResolve} />);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onResolve).toHaveBeenLastCalledWith(false);

    fireEvent.click(screen.getByText('✕'));
    expect(onResolve).toHaveBeenLastCalledWith(false);
    expect(onResolve).toHaveBeenCalledTimes(4);
  });

  it('handles OkCancelBox mode (OK / キャンセル / Escape)', () => {
    const onResolve = vi.fn();
    render(<MacroYesNoDialog mode="okcancel" message="確認メッセージ" onResolve={onResolve} />);

    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(onResolve).toHaveBeenLastCalledWith(true);

    fireEvent.click(screen.getByRole('button', { name: 'キャンセル' }));
    expect(onResolve).toHaveBeenLastCalledWith(false);

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onResolve).toHaveBeenLastCalledWith(false);
  });

  it('handles InputBox (Enter confirm, IME guard, maxLength, Escape/Cancel -> null)', () => {
    const onChangeValue = vi.fn();
    const onResolve = vi.fn();
    render(
      <MacroInputDialog
        message="値を入力"
        value="abc"
        maxLen={10}
        onChangeValue={onChangeValue}
        onResolve={onResolve}
      />
    );

    const input = screen.getByRole('textbox') as HTMLInputElement;
    expect(input.maxLength).toBe(10);
    expect(input.value).toBe('abc');

    fireEvent.change(input, { target: { value: 'hello' } });
    expect(onChangeValue).toHaveBeenCalledWith('hello');

    // IME 変換中の Enter は誤確定しない
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
    expect(onResolve).not.toHaveBeenCalled();

    // 通常 Enter で確定
    fireEvent.keyDown(input, { key: 'Enter', isComposing: false });
    expect(onResolve).toHaveBeenLastCalledWith('abc');

    // Escape / キャンセル / ✕ で null 返却
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(onResolve).toHaveBeenLastCalledWith(null);

    fireEvent.click(screen.getByRole('button', { name: 'キャンセル' }));
    expect(onResolve).toHaveBeenLastCalledWith(null);

    fireEvent.click(screen.getByText('✕'));
    expect(onResolve).toHaveBeenLastCalledWith(null);
  });
});

describe('UI: SaveConfirmDialog (3 choices)', () => {
  it('supports clicking and keyboard shortcuts (Y / N / Escape) and renders nothing when closed', () => {
    const onYes = vi.fn();
    const onNo = vi.fn();
    const onCancel = vi.fn();

    const { rerender, container } = render(
      <SaveConfirmDialog isOpen={false} title="draft.txt" onYes={onYes} onNo={onNo} onCancel={onCancel} />
    );
    expect(container.innerHTML).toBe('');

    rerender(
      <SaveConfirmDialog isOpen={true} title="draft.txt" onYes={onYes} onNo={onNo} onCancel={onCancel} />
    );
    expect(container.textContent).toContain('「draft.txt」への変更を保存しますか？');

    fireEvent.click(screen.getByRole('button', { name: 'はい(&Y)' }));
    fireEvent.click(screen.getByRole('button', { name: 'いいえ(&N)' }));
    fireEvent.click(screen.getByRole('button', { name: 'キャンセル' }));
    expect(onYes).toHaveBeenCalledTimes(1);
    expect(onNo).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: 'y' });
    fireEvent.keyDown(window, { key: 'N' });
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onYes).toHaveBeenCalledTimes(2);
    expect(onNo).toHaveBeenCalledTimes(2);
    expect(onCancel).toHaveBeenCalledTimes(2);
  });
});

describe('UI: Save-As pre-picker backup warning', () => {
  it('prompts before mocked showSaveFilePicker when backup enabled, skips prompt when disabled, and aborts on cancel', async () => {
    const pickerMock = vi.fn(async () => ({ name: 'out.txt' }));
    const runSaveAsFlow = async (backupEnabled: boolean, confirmFn: (msg: string) => boolean) => {
      if (!confirmSaveAsBackupBeforePicker(backupEnabled, confirmFn)) return false;
      await pickerMock();
      return true;
    };

    // バックアップ有効 + キャンセル -> ピッカー未呼び出し
    const cancelConfirm = vi.fn(() => false);
    expect(await runSaveAsFlow(true, cancelConfirm)).toBe(false);
    expect(cancelConfirm).toHaveBeenCalledTimes(1);
    expect(pickerMock).not.toHaveBeenCalled();

    // バックアップ有効 + OK -> ピッカー 1 回呼び出し
    const okConfirm = vi.fn(() => true);
    expect(await runSaveAsFlow(true, okConfirm)).toBe(true);
    expect(okConfirm).toHaveBeenCalledTimes(1);
    expect(pickerMock).toHaveBeenCalledTimes(1);

    // バックアップ無効 -> 確認なしでピッカー呼び出し
    const unusedConfirm = vi.fn(() => false);
    expect(await runSaveAsFlow(false, unusedConfirm)).toBe(true);
    expect(unusedConfirm).not.toHaveBeenCalled();
    expect(pickerMock).toHaveBeenCalledTimes(2);
  });
});

describe('UI: Encoding selection dialogs (including UTF-7)', () => {
  it('EncodingDialog lists all 10 encodings including UTF-7, respects read-only, and cancels without apply', () => {
    const onClose = vi.fn();
    const onApply = vi.fn();
    const { rerender } = render(
      <EncodingDialog
        isOpen={true}
        currentEncoding="UTF-8"
        currentLineEnding="CRLF"
        onClose={onClose}
        onApply={onApply}
      />
    );

    const encSelect = screen.getAllByRole('combobox')[0] as HTMLSelectElement;
    const values = Array.from(encSelect.options).map((o) => o.value);
    expect(values).toEqual(
      expect.arrayContaining([
        'Shift_JIS', 'UTF-8', 'UTF-8-BOM', 'EUC-JP', 'ISO-2022-JP',
        'UTF-16LE', 'UTF-16BE', 'UTF-7', 'CESU-8', 'Latin1',
      ])
    );
    expect(values).toHaveLength(10);

    fireEvent.change(encSelect, { target: { value: 'UTF-7' } });
    fireEvent.click(screen.getByRole('button', { name: 'キャンセル' }));
    expect(onApply).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.change(encSelect, { target: { value: 'UTF-7' } });
    fireEvent.click(screen.getByRole('button', { name: '変更適用' }));
    expect(onApply).toHaveBeenCalledWith('UTF-7', 'CRLF');

    rerender(
      <EncodingDialog
        isOpen={true}
        currentEncoding="UTF-8"
        currentLineEnding="LF"
        isReadOnly={true}
        onClose={onClose}
        onApply={onApply}
      />
    );
    expect((screen.getByRole('button', { name: '変更適用' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('SaveAsDialog lists all 9 base encodings including UTF-7 and disables BOM for UTF-7', () => {
    const onClose = vi.fn();
    const onSave = vi.fn();
    render(
      <SaveAsDialog
        isOpen={true}
        currentTitle="(無題)1"
        currentEncoding="UTF-8-BOM"
        currentLineEnding="LF"
        currentHasBom={true}
        onClose={onClose}
        onSave={onSave}
      />
    );

    const encSelect = screen.getAllByRole('combobox')[0] as HTMLSelectElement;
    const values = Array.from(encSelect.options).map((o) => o.value);
    expect(values).toEqual(
      expect.arrayContaining([
        'Shift_JIS', 'ISO-2022-JP', 'EUC-JP', 'UTF-16LE', 'UTF-16BE',
        'UTF-8', 'UTF-7', 'CESU-8', 'Latin1',
      ])
    );
    expect(values).toHaveLength(9);

    fireEvent.change(encSelect, { target: { value: 'UTF-7' } });
    const bomCheckbox = screen.getByRole('checkbox') as HTMLInputElement;
    expect(bomCheckbox.disabled).toBe(true);
    expect(bomCheckbox.checked).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'キャンセル' }));
    expect(onSave).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /保存/ }));
    expect(onSave).toHaveBeenCalledWith({
      fileName: '(無題)1.txt',
      encoding: 'UTF-7',
      lineEnding: 'keep',
      bom: false,
    });
  });
});
