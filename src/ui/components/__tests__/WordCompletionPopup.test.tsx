// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { WordCompletionPopup } from '../WordCompletionPopup';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('UI: WordCompletionPopup decideKeys', () => {
  it('honors Enter, Tab, and ArrowRight decideKeys settings dynamically', () => {
    const onSelect = vi.fn();
    const candidates = [
      { word: 'alpha', isKeyword: false },
      { word: 'always', isKeyword: true },
    ];

    const { rerender, container } = render(
      <WordCompletionPopup
        isOpen={true}
        onClose={vi.fn()}
        onSelect={onSelect}
        anchorPos={{ x: 10, y: 10 }}
        prefix="al"
        candidates={candidates}
        decideKeys={{ enter: true, tab: false, right: true }}
      />
    );

    expect(container.textContent).toContain('Enter/→: 決定');

    // Tab は無効なので決定しない
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(onSelect).not.toHaveBeenCalled();

    // ArrowRight は有効なので決定する
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(onSelect).toHaveBeenCalledWith('alpha');

    // Enter のみ無効・Tab のみ有効に切り替え
    onSelect.mockClear();
    rerender(
      <WordCompletionPopup
        isOpen={true}
        onClose={vi.fn()}
        onSelect={onSelect}
        anchorPos={{ x: 10, y: 10 }}
        prefix="al"
        candidates={candidates}
        decideKeys={{ enter: false, tab: true, right: false }}
      />
    );
    expect(container.textContent).toContain('Tab: 決定');
    fireEvent.keyDown(window, { key: 'Enter' });
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(onSelect).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(onSelect).toHaveBeenCalledWith('alpha');
  });
});
