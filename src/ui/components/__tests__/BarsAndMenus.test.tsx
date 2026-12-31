// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { FunctionKeyBar } from '../FunctionKeyBar';
import { StatusBar } from '../StatusBar';
import { buildWindowMenuItems } from '../../utils/buildWindowMenu';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('UI: FunctionKeyBar (v2.4.3 defaults and .key tracking)', () => {
  it('displays default v2.4.3 labels without F1..F12 prefix, disables unsupported F1/F10, and dispatches begin-sel on F6', () => {
    const onExec = vi.fn();
    render(<FunctionKeyBar onExecuteCommand={onExec} />);

    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(12);
    expect(buttons.map((b) => b.textContent)).toEqual([
      '外部HTMLヘルプ',
      '次のブックマーク',
      '次を検索',
      '上下に分割',
      '再描画',
      '範囲選択開始',
      '切り取り',
      'コピー',
      '貼り付け',
      'SQL*Plusで実行',
      'アウトライン解析',
      'タグジャンプ',
    ]);

    expect((buttons[0] as HTMLButtonElement).disabled).toBe(true);
    expect((buttons[9] as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(buttons[0]);
    fireEvent.click(buttons[9]);
    expect(onExec).not.toHaveBeenCalled();

    fireEvent.click(buttons[5]);
    expect(onExec).toHaveBeenCalledWith('begin-sel');

    // Shift+F6 は本家既定どおり矩形範囲選択開始
    fireEvent.keyDown(window, { key: 'Shift' });
    const shiftButtons = screen.getAllByRole('button');
    expect(shiftButtons[5].textContent).toBe('矩形範囲選択開始');
    fireEvent.click(shiftButtons[5]);
    expect(onExec).toHaveBeenLastCalledWith('begin-box');
    fireEvent.keyUp(window, { key: 'Shift' });
  });

  it('tracks custom keyBindings and explicit unboundKeys dynamically', () => {
    const onExec = vi.fn();
    render(
      <FunctionKeyBar
        onExecuteCommand={onExec}
        keyBindings={{ 'save': 'F1', 'select-word': 'F10' }}
        unboundKeys={['F6']}
      />
    );

    const buttons = screen.getAllByRole('button');
    expect(buttons[0].textContent).toBe('上書き保存');
    expect((buttons[0] as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(buttons[0]);
    expect(onExec).toHaveBeenCalledWith('save');

    expect(buttons[9].textContent).toBe('単語選択');
    expect((buttons[9] as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(buttons[9]);
    expect(onExec).toHaveBeenLastCalledWith('select-word');

    expect(buttons[5].textContent).toBe('');
    expect((buttons[5] as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('UI: StatusBar (v2.4.3 defaults)', () => {
  it('omits total lines and type name by default, uses spaced row/col and zoom, and keeps selection count & EOL click', () => {
    const onEolClick = vi.fn();
    const { container, rerender } = render(
      <StatusBar
        cursor={{ line: 21, column: 10 }}
        visualCol={37}
        totalLines={42}
        selectedChars={0}
        selectedLines={0}
        encoding="UTF-8"
        lineEnding="CRLF"
        isOverstrike={false}
        currentCharCode="U+005B ('[')"
        zoomPercent={100}
        typeName="テキスト"
        onLineEndingClick={onEolClick}
      />
    );

    expect(container.textContent).not.toContain('総行数');
    expect(container.textContent).not.toContain('テキスト');
    expect(container.textContent).not.toContain('%4.0');
    const posEl = screen.getByTitle('クリックして指定行へジャンプ (Ctrl+J)');
    expect(posEl.textContent).toBe('22 行  38 桁');
    expect(posEl.style.whiteSpace).toBe('pre');
    expect(container.textContent).toContain('CRLF');
    expect(container.textContent).toContain('UTF-8');
    expect(container.textContent).toContain('REC');
    expect(container.textContent).toContain('挿入');
    const zoomEl = screen.getByTitle('クリックして拡大率を変更');
    expect(zoomEl.textContent).toBe('100 %');
    expect(zoomEl.style.whiteSpace).toBe('pre');

    fireEvent.click(screen.getByText('CRLF'));
    expect(onEolClick).toHaveBeenCalledTimes(1);

    rerender(
      <StatusBar
        cursor={{ line: 0, column: 0 }}
        visualCol={0}
        totalLines={10}
        selectedChars={5}
        selectedLines={2}
        encoding="Shift_JIS"
        lineEnding="LF"
        isOverstrike={true}
        currentCharCode="U+0041 ('A')"
        zoomPercent={125}
        typeName="テキスト"
        config={{ showTypeName: true }}
      />
    );
    expect(screen.getByTitle('クリックして指定行へジャンプ (Ctrl+J)').textContent).toBe('1 行  1 桁');
    expect(screen.getByTitle('クリックして拡大率を変更').textContent).toBe('125 %');
    expect(container.textContent).toContain('選択中: 5文字 (2行)');
    expect(container.textContent).toContain('テキスト');
    expect(container.textContent).toContain('上書');
  });
});

describe('UI: buildWindowMenuItems (v2.4.3 parity)', () => {
  it('matches supported v2.4.3 Window menu items, omits browser-impossible ones, and wires actions cleanly', () => {
    const callbacks = {
      onToggleSplitHorizontal: vi.fn(),
      onToggleSplitVertical: vi.fn(),
      onToggleSplitQuad: vi.fn(),
      onTileHorizontal: vi.fn(),
      onTileVertical: vi.fn(),
      onCloseActive: vi.fn(),
      onCloseAll: vi.fn(),
      onCloseOthers: vi.fn(),
      onCloseLeft: vi.fn(),
      onCloseRight: vi.fn(),
      onNextTab: vi.fn(),
      onPrevTab: vi.fn(),
      onSelectTab: vi.fn(),
      onOpenWindowListDropdown: vi.fn(),
      onOpenWindowListDialog: vi.fn(),
      onTabCommand: vi.fn(),
      onRedraw: vi.fn(),
      onToggleOutput: vi.fn(),
    };

    const items = buildWindowMenuItems({
      splitMode: 'none',
      tabs: [
        { id: 't1', title: '(無題)1', isModified: false },
        { id: 't2', title: 'memo.txt', isModified: true },
      ],
      activeTabId: 't1',
      isOutputOpen: false,
      ...callbacks,
    });

    const labels = items.filter((i) => !i.separator).map((i) => i.label);
    expect(labels).toEqual([
      '上下に分割(-)',
      '左右に分割(I)',
      '縦横に分割(S)',
      '閉じる(C)',
      'すべて閉じる(Q)',
      'このタブ以外を閉じる(O)',
      '次のウィンドウ(N)',
      '前のウィンドウ(P)',
      'ウィンドウ一覧(W)...',
      '上下に並べて表示(H)',
      '左右に並べて表示(T)',
      'タブの操作(B)',
      '再描画(R)',
      'アウトプット(U)',
      'ウィンドウ一覧表示(D)...',
      'ウィンドウ一覧(A)',
    ]);

    // ブラウザ制約で見送りの項目は見せかけで置かない
    expect(labels.some((l) => l.includes('重ねて表示'))).toBe(false);
    expect(labels.some((l) => l.includes('常に手前に表示'))).toBe(false);
    expect(labels.some((l) => l.includes('最大化'))).toBe(false);
    expect(labels.some((l) => l.includes('最小化'))).toBe(false);

    items.find((i) => i.id === 'split-h-toggle')?.action?.();
    expect(callbacks.onToggleSplitHorizontal).toHaveBeenCalledTimes(1);
    items.find((i) => i.id === 'win-close-all')?.action?.();
    expect(callbacks.onCloseAll).toHaveBeenCalledTimes(1);

    const winSub = items.find((i) => i.id === 'win-list-sub');
    expect(winSub?.children?.map((c) => c.label)).toEqual(['1: (無題)1', '2: memo.txt *']);
  });
});
