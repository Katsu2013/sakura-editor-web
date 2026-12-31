// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { PageSetupDialog } from '../Dialogs/PageSetupDialog';
import { PrintPreviewDialog } from '../Dialogs/PrintPreviewDialog';
import { FilePropertyDialog } from '../Dialogs/FilePropertyDialog';
import { DEFAULT_PAGE_SETUP_SETTINGS } from '../../../core/print/PrintEngine';
import { TextBuffer } from '../../../core/buffer/TextBuffer';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('UI: PageSetupDialog (v2.4.3 parity)', () => {
  it('displays v2.4.3 defaults, live calculated grid metrics, and does not save on cancel', () => {
    const onClose = vi.fn();
    const onApply = vi.fn();

    render(
      <PageSetupDialog
        isOpen={true}
        settings={DEFAULT_PAGE_SETUP_SETTINGS}
        onClose={onClose}
        onApply={onApply}
      />
    );

    const dialog = screen.getByRole('dialog', { name: '印刷ページ設定' });
    expect(dialog.textContent).toContain('6.8pt');
    expect(dialog.textContent).toContain('行あたりの文字数：150');
    expect(dialog.textContent).toContain('縦方向の行数：82');

    // 行番号印刷を ON にすると行あたり文字数が 6 桁減る（実計算）
    const lineNumCb = screen.getByLabelText('行番号を印刷(N)') as HTMLInputElement;
    expect(lineNumCb.checked).toBe(false);
    fireEvent.click(lineNumCb);
    expect(dialog.textContent).toContain('行あたりの文字数：144');

    // キャンセル時は onApply を呼ばない
    fireEvent.click(screen.getByRole('button', { name: 'キャンセル(X)' }));
    expect(onApply).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);

    // OK 時は変更値を適用
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(onApply).toHaveBeenCalledTimes(1);
    expect(onApply.mock.calls[0][0].showLineNumbers).toBe(true);
    expect(onApply.mock.calls[0][0].marginTop).toBe(10);
    expect(onApply.mock.calls[0][0].headerLeft).toBe('$f');
    expect(onApply.mock.calls[0][0].footerCenter).toBe('- $p -');
  });
});

describe('UI: PrintPreviewDialog (v2.4.3 parity)', () => {
  it('supports 2-row v2.4.3 toolbar, 100% default zoom, 10% zoom steps, page jump modal dialog, and opens page setup / print without touching files', () => {
    const buf = new TextBuffer(
      Array.from({ length: 120 }, (_, i) => `Line ${i + 1}`).join('\n'),
      'LF'
    );
    const onClose = vi.fn();
    const onRequestPrint = vi.fn();
    const onOpenPageSetup = vi.fn();

    render(
      <PrintPreviewDialog
        isOpen={true}
        onClose={onClose}
        buffer={buf}
        title="demo.txt"
        pageSetup={DEFAULT_PAGE_SETUP_SETTINGS}
        onRequestPrint={onRequestPrint}
        onOpenPageSetup={onOpenPageSetup}
      />
    );

    const dialog = screen.getByRole('dialog', { name: '印刷プレビュー' });
    expect(dialog.textContent).toContain('1/2頁');
    expect(dialog.textContent).toContain('100 %');
    expect(dialog.textContent).toContain('A4 (210 x 297 mm) 縦');
    // ヘッダー・フッター使用 OFF のため $f や - 1 - は出ない
    expect(dialog.textContent).not.toContain('demo.txt');
    expect(dialog.textContent).not.toContain('- 1 -');

    // 次頁 / 前頁 / ... 「プレビューページ指定」モーダル
    fireEvent.click(screen.getByRole('button', { name: '次(N)' }));
    expect(dialog.textContent).toContain('2/2頁');
    fireEvent.click(screen.getByRole('button', { name: '前(V)' }));
    expect(dialog.textContent).toContain('1/2頁');

    fireEvent.click(screen.getByRole('button', { name: '...' }));
    const jumpDialog = screen.getByRole('dialog', { name: 'プレビューページ指定' });
    expect(jumpDialog.textContent).toContain('表示するページ番号を指定してください。(1 - 2)');
    fireEvent.change(screen.getByLabelText(/表示するページ番号を指定してください/), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(screen.queryByRole('dialog', { name: 'プレビューページ指定' })).toBeNull();
    expect(dialog.textContent).toContain('2/2頁');

    // キャンセル(X) で閉じるとページは変わらない
    fireEvent.click(screen.getByRole('button', { name: '...' }));
    fireEvent.change(screen.getByLabelText(/表示するページ番号を指定してください/), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: 'キャンセル(X)' }));
    expect(screen.queryByRole('dialog', { name: 'プレビューページ指定' })).toBeNull();
    expect(dialog.textContent).toContain('2/2頁');

    // 拡大/縮小 10% 刻み
    fireEvent.click(screen.getByRole('button', { name: '拡大(I)' }));
    expect(dialog.textContent).toContain('110 %');
    fireEvent.click(screen.getByRole('button', { name: '縮小(O)' }));
    expect(dialog.textContent).toContain('100 %');

    // ページ設定・印刷・戻る
    fireEvent.click(screen.getByRole('button', { name: 'ページ設定(S)...' }));
    expect(onOpenPageSetup).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: '印刷(P)...' }));
    expect(onRequestPrint).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: '戻る(Q)' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('UI: FilePropertyDialog (v2.4.3 parity)', () => {
  it('renders authentic text summary with type, encoding, line counts, modified notice, and closes with 閉じる(C)', () => {
    const buf = new TextBuffer('line1\nline2\nline3', 'LF');
    const onClose = vi.fn();

    render(
      <FilePropertyDialog
        isOpen={true}
        title="memo.txt"
        encoding="UTF-8"
        lineEnding="LF"
        typeName="基本"
        isModified={true}
        layoutLineCount={5}
        buffer={buf}
        onClose={onClose}
      />
    );

    const textarea = screen.getByLabelText('プロパティ詳細') as HTMLTextAreaElement;
    expect(textarea.readOnly).toBe(true);
    expect(textarea.value).toContain('ファイル名 memo.txt');
    expect(textarea.value).toContain('設定のタイプ 基本');
    expect(textarea.value).toContain('文字コード UTF-8');
    expect(textarea.value).toContain('行数 3行');
    expect(textarea.value).toContain('レイアウト行数 5行');
    expect(textarea.value).toContain('変更されています。');
    expect(textarea.value).toContain('--ファイル情報------------------');
    // コマンド実行回数は実測していないため捏造表示しない
    expect(textarea.value).not.toContain('コマンド実行回数');

    fireEvent.click(screen.getByRole('button', { name: '閉じる(C)' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
