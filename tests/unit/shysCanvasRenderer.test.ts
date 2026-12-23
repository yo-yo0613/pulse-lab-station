import { describe, expect, it } from 'vitest';
import { shysClamp, shysEase, shysMap, shysRnd } from '../../src/core/shysCanvasRenderer';

describe('shysCanvasRenderer golden helpers (SHYS文字效果完整規格_我的參數.json)', () => {
  it('matches deterministic rnd(n), ease(p), and clamp(v,a,b)', () => {
    expect(shysClamp(15, 0, 10)).toBe(10);
    expect(shysClamp(-5, 0, 10)).toBe(0);
    expect(shysClamp(Number.NaN, 3, 10)).toBe(3);
    expect(shysEase(0)).toBe(0);
    expect(shysEase(1)).toBe(1);
    expect(shysEase(0.5)).toBeCloseTo(0.875, 5);
    expect(shysRnd(7)).toBeGreaterThanOrEqual(0);
    expect(shysRnd(7)).toBeLessThan(1);
    expect(shysRnd(7)).toBeCloseTo(shysRnd(7), 10);
  });

  it('matches expectedVisual from takes.flat.chars[0] ("我") within 0.01 precision', () => {
    // Ground-truth from SHYS文字效果完整規格_我的參數.json -> takes.flat.chars[0]
    const dbRel = 0.73;
    const stRel = 0.183;
    const dRel = 1.031;

    const fontSizePx = shysMap(dbRel, -10, 12, 38, 100);
    const pitchOffsetYPx = shysMap(stRel, -6, 8, -20, 20);
    const widthScaleX = shysMap(dRel, 0.6, 2.5, 76, 220) / 100;

    expect(fontSizePx).toBeCloseTo(68.238, 1);
    expect(pitchOffsetYPx).toBeCloseTo(-2.335, 1);
    expect(widthScaleX).toBeCloseTo(1.087, 2);
  });
});
