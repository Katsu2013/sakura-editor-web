import { describe, it, expect } from 'vitest';
import { clampDialogOffset } from '../DialogDragManager';

describe('DialogDragManager', () => {
  it('allows free movement within viewport bounds', () => {
    const res = clampDialogOffset({
      baseLeft: 300,
      baseTop: 150,
      width: 500,
      height: 400,
      targetOffsetX: 120,
      targetOffsetY: -60,
      viewportWidth: 1280,
      viewportHeight: 800,
    });
    expect(res).toEqual({ x: 120, y: -60 });
  });

  it('clamps dialog so titlebar stays reachable inside all 4 viewport edges', () => {
    // 上端外へドラッグしても top >= 0 で止まる
    const topClamped = clampDialogOffset({
      baseLeft: 300,
      baseTop: 100,
      width: 500,
      height: 400,
      targetOffsetX: 0,
      targetOffsetY: -300,
      viewportWidth: 1280,
      viewportHeight: 800,
    });
    expect(topClamped.y).toBe(-100);

    // 下端外へドラッグしてもタイトルバー分 (32px) が画面内に残る
    const bottomClamped = clampDialogOffset({
      baseLeft: 300,
      baseTop: 100,
      width: 500,
      height: 400,
      targetOffsetX: 0,
      targetOffsetY: 2000,
      viewportWidth: 1280,
      viewportHeight: 800,
    });
    expect(bottomClamped.y).toBe(668); // 800 - 32 - 100

    // 右端外へドラッグしても最低 80px は画面内に残る
    const rightClamped = clampDialogOffset({
      baseLeft: 300,
      baseTop: 100,
      width: 500,
      height: 400,
      targetOffsetX: 2000,
      targetOffsetY: 0,
      viewportWidth: 1280,
      viewportHeight: 800,
    });
    expect(rightClamped.x).toBe(900); // 1280 - 80 - 300

    // 左端外へドラッグしても右端 80px は画面内に残る
    const leftClamped = clampDialogOffset({
      baseLeft: 300,
      baseTop: 100,
      width: 500,
      height: 400,
      targetOffsetX: -2000,
      targetOffsetY: 0,
      viewportWidth: 1280,
      viewportHeight: 800,
    });
    expect(leftClamped.x).toBe(-720); // -(500 - 80) - 300
  });
});
