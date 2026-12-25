/**
 * AccessKeyManager:
 * 本家サクラエディタ (Win32) と同様に、ボタン・チェックボックス・ラジオボタン・
 * 入力欄ラベル等に記載された `(A)`・`(N)`・`(1)` などのアクセスキー（ニーモニック）を
 * `Alt + 対象キー` で自動実行／フォーカス移動できるようにするグローバルマネージャ。
 */

const ACCESS_KEY_PATTERN = /\(([A-Za-z0-9])\)/;

/**
 * UI ラベル文字列からアクセスキー1文字 (大文字 A-Z / 0-9) を抽出する。
 * 例: "追加(A)..." -> "A", "セット名(N):" -> "N", "(1)..." -> "1"
 */
export function extractAccessKeyFromText(text: string | null | undefined): string | null {
  if (!text) return null;
  const match = text.match(ACCESS_KEY_PATTERN);
  return match ? match[1].toUpperCase() : null;
}

/**
 * KeyboardEvent からアクセスキー文字 (A-Z / 0-9) を取り出す。
 * IME オン時や OS の Alt 記号変換時でも機能するよう e.code ('KeyA' / 'Digit1') へフォールバックする。
 */
export function getEventAccessKey(e: Pick<KeyboardEvent, 'key' | 'code'>): string | null {
  if (e.key && e.key.length === 1 && /^[a-zA-Z0-9]$/.test(e.key)) {
    return e.key.toUpperCase();
  }
  if (e.code) {
    const keyMatch = e.code.match(/^Key([A-Z])$/);
    if (keyMatch) return keyMatch[1];
    const digitMatch = e.code.match(/^Digit([0-9])$/);
    if (digitMatch) return digitMatch[1];
  }
  return null;
}

function isElementVisible(el: HTMLElement): boolean {
  if (el.hidden) return false;
  if (el.getAttribute('aria-hidden') === 'true') return false;
  if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
  }
  return true;
}

function isDisabledControl(el: HTMLElement): boolean {
  if ('disabled' in el && Boolean((el as HTMLButtonElement).disabled)) return true;
  if (el.getAttribute('aria-disabled') === 'true') return true;
  return false;
}

function getEffectiveZIndex(el: HTMLElement): number {
  let cur: HTMLElement | null = el;
  let best = 0;
  while (cur && cur !== document.body) {
    const zStr = window.getComputedStyle(cur).zIndex;
    const z = parseInt(zStr, 10);
    if (Number.isFinite(z) && z > best) best = z;
    cur = cur.parentElement;
  }
  return best;
}

/**
 * 現在表示されている最前面のダイアログ要素を返す（モーダル未表示なら null）
 */
export function getTopmostDialogScope(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  const candidates = Array.from(
    document.querySelectorAll<HTMLElement>('.sakura-dialog-window, .sakura-preview-overlay')
  ).filter((el) => isElementVisible(el));

  if (candidates.length === 0) return null;

  let best = candidates[0];
  let bestZ = getEffectiveZIndex(best);
  for (let i = 1; i < candidates.length; i++) {
    const z = getEffectiveZIndex(candidates[i]);
    // z-index が同じまたは高い後出の要素（子ダイアログ等）を最前面とする
    if (z >= bestZ) {
      best = candidates[i];
      bestZ = z;
    }
  }
  return best;
}

export interface AccessKeyTarget {
  element: HTMLElement;
  action: 'click' | 'focus';
}

const FOCUSABLE_INPUT_SELECTOR =
  'input:not([type="hidden"]):not(:disabled), select:not(:disabled), textarea:not(:disabled), [role="listbox"], [tabindex]:not([tabindex="-1"])';

function findAssociatedControlForLabel(captionEl: HTMLElement, scope: HTMLElement): AccessKeyTarget | null {
  // 1. <label htmlFor="...">
  if (captionEl.tagName === 'LABEL') {
    const forId = captionEl.getAttribute('for');
    if (forId) {
      const target = document.getElementById(forId);
      if (target && scope.contains(target) && !isDisabledControl(target)) {
        const isToggle =
          target.tagName === 'INPUT' &&
          ((target as HTMLInputElement).type === 'checkbox' || (target as HTMLInputElement).type === 'radio');
        return { element: target, action: isToggle ? 'click' : 'focus' };
      }
    }
    // 2. <label> の内側に input/select/textarea がある場合
    const nested = captionEl.querySelector<HTMLElement>(FOCUSABLE_INPUT_SELECTOR);
    if (nested && !isDisabledControl(nested)) {
      const isToggle =
        nested.tagName === 'INPUT' &&
        ((nested as HTMLInputElement).type === 'checkbox' || (nested as HTMLInputElement).type === 'radio');
      return { element: nested, action: isToggle ? 'click' : 'focus' };
    }
  }

  // 3. 兄弟要素 (例: <span>セット名(N):</span> <select ... /> や <label>桁数(R):</label> <input ... />)
  let sibling = captionEl.nextElementSibling as HTMLElement | null;
  while (sibling) {
    if (sibling.matches(FOCUSABLE_INPUT_SELECTOR) && !isDisabledControl(sibling)) {
      const isToggle =
        sibling.tagName === 'INPUT' &&
        ((sibling as HTMLInputElement).type === 'checkbox' || (sibling as HTMLInputElement).type === 'radio');
      return { element: sibling, action: isToggle ? 'click' : 'focus' };
    }
    const inner = sibling.querySelector<HTMLElement>(FOCUSABLE_INPUT_SELECTOR);
    if (inner && !isDisabledControl(inner)) {
      const isToggle =
        inner.tagName === 'INPUT' &&
        ((inner as HTMLInputElement).type === 'checkbox' || (inner as HTMLInputElement).type === 'radio');
      return { element: inner, action: isToggle ? 'click' : 'focus' };
    }
    sibling = sibling.nextElementSibling as HTMLElement | null;
  }

  // 4. <legend> 内のアクセスキーなら同じ <fieldset> 内の先頭フォーカス可能要素
  if (captionEl.tagName === 'LEGEND' && captionEl.parentElement) {
    const inner = captionEl.parentElement.querySelector<HTMLElement>(FOCUSABLE_INPUT_SELECTOR);
    if (inner && !isDisabledControl(inner)) {
      return { element: inner, action: 'focus' };
    }
  }

  return null;
}

/**
 * 指定スコープ内から指定アクセスキーに一致する操作対象候補を DOM 順で収集する
 */
export function findAccessKeyTargets(scope: HTMLElement, accessKey: string): AccessKeyTarget[] {
  const upper = accessKey.toUpperCase();
  const results: AccessKeyTarget[] = [];
  const seenElements = new Set<HTMLElement>();

  const pushTarget = (target: AccessKeyTarget | null) => {
    if (!target || seenElements.has(target.element)) return;
    if (!isElementVisible(target.element) || isDisabledControl(target.element)) return;
    seenElements.add(target.element);
    results.push(target);
  };

  const candidates = scope.querySelectorAll<HTMLElement>(
    'button, [role="button"], [role="tab"], label, legend, span, div'
  );

  for (const el of candidates) {
    if (!isElementVisible(el)) continue;

    // 明示的 data-access-key 属性
    const explicitKey = el.dataset.accessKey?.toUpperCase();
    if (explicitKey === upper) {
      const isClickable = el.matches('button, [role="button"], [role="tab"]');
      if (isClickable) {
        pushTarget({ element: el, action: 'click' });
      } else {
        pushTarget(findAssociatedControlForLabel(el, scope));
      }
      continue;
    }

    // 1. ボタン・タブ類
    if (el.matches('button, [role="button"], [role="tab"]')) {
      if (isDisabledControl(el)) continue;
      if (extractAccessKeyFromText(el.textContent) === upper) {
        pushTarget({ element: el, action: 'click' });
      }
      continue;
    }

    // 2. ラベル・凡例
    if (el.tagName === 'LABEL' || el.tagName === 'LEGEND') {
      if (extractAccessKeyFromText(el.textContent) === upper) {
        pushTarget(findAssociatedControlForLabel(el, scope));
      }
      continue;
    }

    // 3. <span> / <div> による短いキャプション (ボタンや入力欄を内包していないリーフ要素のみ)
    if (el.tagName === 'SPAN' || el.tagName === 'DIV') {
      if (el.closest('button, label, legend')) continue;
      if (el.querySelector('button, input, select, textarea, label')) continue;
      const text = (el.textContent || '').trim();
      if (!text || text.length > 40) continue;
      if (extractAccessKeyFromText(text) === upper) {
        pushTarget(findAssociatedControlForLabel(el, scope));
      }
    }
  }

  return results;
}

/**
 * 指定スコープ内でアクセスキーを実行する（同一キーが複数ある場合はフォーカス位置から巡回）
 */
export function activateAccessKeyInScope(scope: HTMLElement, accessKey: string): boolean {
  const targets = findAccessKeyTargets(scope, accessKey);
  if (targets.length === 0) return false;

  const active = document.activeElement as HTMLElement | null;
  let chosen = targets[0];
  if (targets.length > 1 && active) {
    const currentIdx = targets.findIndex((t) => t.element === active);
    if (currentIdx >= 0) {
      chosen = targets[(currentIdx + 1) % targets.length];
    }
  }

  chosen.element.focus();
  if (chosen.action === 'click') {
    chosen.element.click();
  } else if (chosen.element.tagName === 'INPUT') {
    const input = chosen.element as HTMLInputElement;
    if (typeof input.select === 'function' && input.type !== 'checkbox' && input.type !== 'radio') {
      input.select();
    }
  }
  return true;
}

/**
 * 最前面のモーダルダイアログ向け `Alt + アクセスキー` グローバルリスナーを登録する
 */
export function installAccessKeySupport(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (!e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return;

    // キー割り当て設定のショートカット入力欄では Alt 組み合わせを記録するため介入しない
    const active = document.activeElement as HTMLElement | null;
    if (active && active.closest('[data-capture-shortcut="true"]')) {
      return;
    }

    const accessKey = getEventAccessKey(e);
    if (!accessKey) return;

    const dialogScope = getTopmostDialogScope();
    if (!dialogScope) return;

    if (activateAccessKeyInScope(dialogScope, accessKey)) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  window.addEventListener('keydown', onKeyDown, true);
  return () => {
    window.removeEventListener('keydown', onKeyDown, true);
  };
}
