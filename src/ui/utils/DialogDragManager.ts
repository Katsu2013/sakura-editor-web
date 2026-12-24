/**
 * DialogDragManager:
 * すべての `.sakura-dialog-window` を `.sakura-dialog-titlebar` のドラッグで自由に移動可能にする。
 * - タイトルバー内の閉じるボタン (✕) / ヘルプ (?) / ボタン類クリックは妨げない
 * - 画面外へ完全に見失わないようビューポート境界へ自動クランプ
 * - タイトルバーのダブルクリックで中央位置へリセット
 * - ドラッグ終了直後の誤クリックによるオーバーレイ閉じを防止
 */

export interface DialogClampInput {
  baseLeft: number;
  baseTop: number;
  width: number;
  height: number;
  targetOffsetX: number;
  targetOffsetY: number;
  viewportWidth: number;
  viewportHeight: number;
  minVisibleX?: number;
  minVisibleHeaderY?: number;
}

export function clampDialogOffset(input: DialogClampInput): { x: number; y: number } {
  const minVisibleX = input.minVisibleX ?? 80;
  const minVisibleHeaderY = input.minVisibleHeaderY ?? 32;

  // 左端・右端のクランプ（タイトルバーの一部が必ず画面内に残る）
  const minLeft = -(input.width - Math.min(minVisibleX, input.width));
  const maxLeft = Math.max(minLeft, input.viewportWidth - Math.min(minVisibleX, input.width));
  const desiredLeft = input.baseLeft + input.targetOffsetX;
  const clampedLeft = Math.max(minLeft, Math.min(maxLeft, desiredLeft));

  // 上端は 0 以上（タイトルバーが上端外へ消えない）、下端はタイトルバー高さ分を残す
  const minTop = 0;
  const maxTop = Math.max(minTop, input.viewportHeight - minVisibleHeaderY);
  const desiredTop = input.baseTop + input.targetOffsetY;
  const clampedTop = Math.max(minTop, Math.min(maxTop, desiredTop));

  return {
    x: Math.round(clampedLeft - input.baseLeft),
    y: Math.round(clampedTop - input.baseTop),
  };
}

function isInteractiveTitlebarControl(target: HTMLElement, titlebar: HTMLElement): boolean {
  if (target === titlebar) return false;
  if (target.closest('button, a, input, select, textarea, [role="button"]')) {
    return true;
  }
  let el: HTMLElement | null = target;
  while (el && el !== titlebar) {
    const text = (el.textContent || '').trim();
    if (text === '✕' || text === '×' || text === '?' || text === '？') {
      return true;
    }
    if (el.style.cursor === 'pointer') {
      return true;
    }
    el = el.parentElement;
  }
  return false;
}

export function installDialogDragSupport(): () => void {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return () => {};
  }

  let activeDrag: {
    win: HTMLElement;
    titlebar: HTMLElement;
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startOffsetX: number;
    startOffsetY: number;
    baseLeft: number;
    baseTop: number;
    width: number;
    height: number;
    hasMoved: boolean;
  } | null = null;

  let suppressNextClickUntil = 0;

  const applyOffset = (win: HTMLElement, x: number, y: number) => {
    win.dataset.dragX = String(x);
    win.dataset.dragY = String(y);
    win.style.transform = x === 0 && y === 0 ? '' : `translate3d(${x}px, ${y}px, 0)`;
  };

  const onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (!target) return;

    const titlebar = target.closest('.sakura-dialog-titlebar') as HTMLElement | null;
    if (!titlebar) return;
    if (isInteractiveTitlebarControl(target, titlebar)) return;

    const win = titlebar.closest('.sakura-dialog-window') as HTMLElement | null;
    if (!win) return;

    const startOffsetX = Number(win.dataset.dragX || '0') || 0;
    const startOffsetY = Number(win.dataset.dragY || '0') || 0;
    const rect = win.getBoundingClientRect();

    activeDrag = {
      win,
      titlebar,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startOffsetX,
      startOffsetY,
      baseLeft: rect.left - startOffsetX,
      baseTop: rect.top - startOffsetY,
      width: rect.width,
      height: rect.height,
      hasMoved: false,
    };

    try {
      titlebar.setPointerCapture(e.pointerId);
    } catch {
      // pointer capture 非対応環境では無視
    }
    e.preventDefault();
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!activeDrag || e.pointerId !== activeDrag.pointerId) return;
    const dx = e.clientX - activeDrag.startClientX;
    const dy = e.clientY - activeDrag.startClientY;

    if (!activeDrag.hasMoved && Math.abs(dx) < 2 && Math.abs(dy) < 2) {
      return;
    }
    if (!activeDrag.hasMoved) {
      activeDrag.hasMoved = true;
      activeDrag.win.classList.add('is-dragging');
    }

    const clamped = clampDialogOffset({
      baseLeft: activeDrag.baseLeft,
      baseTop: activeDrag.baseTop,
      width: activeDrag.width,
      height: activeDrag.height,
      targetOffsetX: activeDrag.startOffsetX + dx,
      targetOffsetY: activeDrag.startOffsetY + dy,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
    });
    applyOffset(activeDrag.win, clamped.x, clamped.y);
  };

  const endDrag = (e: PointerEvent) => {
    if (!activeDrag || e.pointerId !== activeDrag.pointerId) return;
    const finished = activeDrag;
    activeDrag = null;
    finished.win.classList.remove('is-dragging');
    try {
      if (finished.titlebar.hasPointerCapture(e.pointerId)) {
        finished.titlebar.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    if (finished.hasMoved) {
      suppressNextClickUntil = Date.now() + 120;
    }
  };

  const onClickCapture = (e: MouseEvent) => {
    if (Date.now() < suppressNextClickUntil) {
      e.stopPropagation();
      e.preventDefault();
      suppressNextClickUntil = 0;
    }
  };

  const onDoubleClick = (e: MouseEvent) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    const titlebar = target.closest('.sakura-dialog-titlebar') as HTMLElement | null;
    if (!titlebar || isInteractiveTitlebarControl(target, titlebar)) return;
    const win = titlebar.closest('.sakura-dialog-window') as HTMLElement | null;
    if (!win) return;
    applyOffset(win, 0, 0);
  };

  const onWindowResize = () => {
    const openWindows = document.querySelectorAll<HTMLElement>('.sakura-dialog-window[data-drag-x]');
    openWindows.forEach((win) => {
      const curX = Number(win.dataset.dragX || '0') || 0;
      const curY = Number(win.dataset.dragY || '0') || 0;
      if (curX === 0 && curY === 0) return;
      const rect = win.getBoundingClientRect();
      const clamped = clampDialogOffset({
        baseLeft: rect.left - curX,
        baseTop: rect.top - curY,
        width: rect.width,
        height: rect.height,
        targetOffsetX: curX,
        targetOffsetY: curY,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
      });
      applyOffset(win, clamped.x, clamped.y);
    });
  };

  document.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);
  window.addEventListener('click', onClickCapture, true);
  document.addEventListener('dblclick', onDoubleClick);
  window.addEventListener('resize', onWindowResize);

  return () => {
    document.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', endDrag);
    window.removeEventListener('pointercancel', endDrag);
    window.removeEventListener('click', onClickCapture, true);
    document.removeEventListener('dblclick', onDoubleClick);
    window.removeEventListener('resize', onWindowResize);
  };
}
