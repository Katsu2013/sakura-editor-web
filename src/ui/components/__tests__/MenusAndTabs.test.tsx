// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { TabBar } from '../TabBar';
import { ContextMenu } from '../ContextMenu';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('UI: TabBar and F_WINLIST dropdown', () => {
  it('switches tabs, closes tabs via button, and handles F_WINLIST dropdown keyboard controls', () => {
    vi.useFakeTimers();
    const onSelectTab = vi.fn();
    const onCloseTab = vi.fn();
    const onNewTab = vi.fn();

    render(
      <TabBar
        tabs={[
          { id: 't1', title: 'alpha.txt', isModified: false, groupId: 1 },
          { id: 't2', title: 'beta.txt', isModified: true, groupId: 1 },
          { id: 't3', title: 'gamma.txt', isModified: false, groupId: 2 },
        ]}
        activeTabId="t1"
        onSelectTab={onSelectTab}
        onCloseTab={onCloseTab}
        onNewTab={onNewTab}
      />
    );

    // 複数グループ時のみグループ区切りが表示される
    expect(screen.getByLabelText('タブグループ 2')).toBeTruthy();

    // タブクリックで切替（未保存マーク * 付き）
    fireEvent.click(screen.getByText('beta.txt *'));
    expect(onSelectTab).toHaveBeenCalledWith('t2');

    // F_WINLIST イベントでドロップダウンを開く
    act(() => {
      window.dispatchEvent(new Event('sakura-open-winlist'));
      vi.runOnlyPendingTimers();
    });

    const menu = screen.getByRole('menu', { name: 'ウィンドウ一覧' });
    const items = screen.getAllByRole('menuitem');
    expect(items.map((el) => el.textContent)).toEqual([
      '1: alpha.txt',
      '2: beta.txt *',
      '3: gamma.txt',
    ]);

    // IME 変換中の Enter は誤確定しない
    onSelectTab.mockClear();
    fireEvent.keyDown(menu, { key: 'Enter', isComposing: true });
    expect(onSelectTab).not.toHaveBeenCalled();

    // ArrowDown -> Enter で beta.txt を選択して閉じる
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    fireEvent.keyDown(menu, { key: 'Enter' });
    expect(onSelectTab).toHaveBeenCalledWith('t2');
    expect(screen.queryByRole('menu', { name: 'ウィンドウ一覧' })).toBeNull();

    // 再度開いて Escape で閉じるときは onSelectTab を呼ばない
    onSelectTab.mockClear();
    act(() => {
      window.dispatchEvent(new Event('sakura-open-winlist'));
      vi.runOnlyPendingTimers();
    });
    const menu2 = screen.getByRole('menu', { name: 'ウィンドウ一覧' });
    fireEvent.keyDown(menu2, { key: 'Escape' });
    expect(onSelectTab).not.toHaveBeenCalled();
    expect(screen.queryByRole('menu', { name: 'ウィンドウ一覧' })).toBeNull();

    // 閉じるボタンは onCloseTab を呼ぶ（無確認破棄をしない）
    fireEvent.click(screen.getByTitle('閉じる (Ctrl+F4)'));
    expect(onCloseTab).toHaveBeenCalledWith('t1');
  });
});

describe('UI: ContextMenu (custom menu / CreateMenu)', () => {
  it('skips separators/disabled items on keyboard nav, triggers action on Enter/click/accessKey, and closes on Escape', () => {
    const actCopy = vi.fn();
    const actPaste = vi.fn();
    const onClose = vi.fn();

    render(
      <ContextMenu
        isOpen={true}
        x={10}
        y={10}
        items={[
          { id: 'c', label: 'コピー(C)', action: actCopy },
          { id: 'sep', label: '', separator: true },
          { id: 'dis', label: '無効項目', disabled: true, action: vi.fn() },
          { id: 'p', label: '貼り付け(P)', action: actPaste },
        ]}
        onClose={onClose}
      />
    );

    // ArrowDown 2 回で separator と disabled を飛ばして貼り付け(P)を選択
    fireEvent.keyDown(window, { key: 'ArrowDown' });
    fireEvent.keyDown(window, { key: 'ArrowDown' });
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(actPaste).toHaveBeenCalledTimes(1);
    expect(actCopy).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);

    // アクセスキー C でコピー(C)を実行
    fireEvent.keyDown(window, { key: 'c' });
    expect(actCopy).toHaveBeenCalledTimes(1);

    // Escape で何も実行せずに閉じる
    actCopy.mockClear();
    onClose.mockClear();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(actCopy).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renders nothing when closed and handles empty menu safely', () => {
    const onClose = vi.fn();
    const { container, rerender } = render(
      <ContextMenu isOpen={false} x={0} y={0} items={[]} onClose={onClose} />
    );
    expect(container.innerHTML).toBe('');

    rerender(<ContextMenu isOpen={true} x={0} y={0} items={[]} onClose={onClose} />);
    fireEvent.keyDown(window, { key: 'ArrowDown' });
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
