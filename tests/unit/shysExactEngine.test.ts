import { describe, expect, it, vi } from 'vitest';
import rawPlan from '../../src/config/shysParamsDefault.json';
import {
  analyzeTakeExact,
  applyWholeLineLiquify,
  computeVisualExact,
  type ShysExactCoherence,
  type ShysExactRule,
  type ShysRawChar,
} from '../../src/core/shysExactEngine';

// Exact raw inputs from 《SHYS文字效果完整規格_我的參數.json》 -> takes.loud.chars
const LOUD_RAW_CHARS: ShysRawChar[] = [
  {
    c: '我',
    gap: 0,
    d: 0.22,
    f0: 210,
    db: 72,
    tone: 3,
    pr: 3.5,
    breath: 0.5,
    vib: 0,
    shake: 0.2,
    crack: 0,
  },
  {
    c: '真',
    gap: 0,
    d: 0.45,
    f0: 290,
    db: 82,
    tone: 1,
    pr: 6,
    breath: 0,
    vib: 0.5,
    shake: 0.1,
    crack: 0,
  },
  {
    c: '的',
    gap: 0,
    d: 0.1,
    f0: 250,
    db: 72,
    tone: 0,
    pr: 1,
    breath: 0.2,
    vib: 0,
    shake: 0,
    crack: 0,
  },
  {
    c: '不',
    gap: 0.45,
    d: 0.2,
    f0: 300,
    db: 85,
    tone: 4,
    pr: 5,
    breath: 0,
    vib: 0,
    shake: 0.4,
    crack: 0.6,
  },
  {
    c: '想',
    gap: 0,
    d: 0.24,
    f0: 240,
    db: 79,
    tone: 3,
    pr: 4.5,
    breath: 0.2,
    vib: 0,
    shake: 0.5,
    crack: 0,
  },
  {
    c: '再',
    gap: 0.25,
    d: 0.14,
    f0: 265,
    db: 81,
    tone: 4,
    pr: 2,
    breath: 0,
    vib: 0,
    shake: 0.3,
    crack: 0,
  },
  {
    c: '說',
    gap: 0,
    d: 0.14,
    f0: 275,
    db: 82,
    tone: 1,
    pr: 1.5,
    breath: 0,
    vib: 0,
    shake: 0.3,
    crack: 0,
  },
  {
    c: '第',
    gap: 0.3,
    d: 0.18,
    f0: 305,
    db: 87,
    tone: 4,
    pr: 3,
    breath: 0,
    vib: 0,
    shake: 0.6,
    crack: 0.5,
  },
  {
    c: '二',
    gap: 0.12,
    d: 0.2,
    f0: 315,
    db: 89,
    tone: 4,
    pr: 3.5,
    breath: 0,
    vib: 0,
    shake: 0.7,
    crack: 0.9,
  },
  {
    c: '遍',
    gap: 0.12,
    d: 0.5,
    f0: 340,
    db: 94,
    tone: 4,
    pr: 8,
    breath: 0.1,
    vib: 0.2,
    shake: 0.8,
    crack: 1,
  },
  {
    c: '了',
    gap: 0.08,
    d: 0.55,
    f0: 190,
    db: 66,
    tone: 0,
    pr: 7,
    breath: 0.8,
    vib: 0.9,
    shake: 0.4,
    crack: 0,
  },
];

// Ground-truth expectedVisual from 《SHYS文字效果完整規格_我的參數.json》 -> takes.loud.chars
const LOUD_EXPECTED = [
  {
    c: '我',
    sg: 0,
    size: 49.081,
    y: -10.383,
    sx: 0.933,
    w: 500,
    crack: 0,
    warp: 6.154,
    blur: 1.5,
    emph: false,
  },
  {
    c: '真',
    sg: 0,
    size: 59.179,
    y: -3.081,
    sx: 1.59,
    w: 500,
    crack: 0,
    warp: 13.846,
    blur: 0,
    emph: false,
  },
  {
    c: '的',
    sg: 0,
    size: 53.214,
    y: -3.15,
    sx: 0.76,
    w: 500,
    crack: 0,
    warp: 0,
    blur: 0.6,
    emph: false,
  },
  {
    c: '不',
    sg: 1,
    size: 68.15,
    y: -0.808,
    sx: 0.876,
    w: 500,
    crack: 0.847,
    warp: 10.769,
    blur: 0,
    emph: false,
  },
  {
    c: '想',
    sg: 1,
    size: 65.191,
    y: -5.247,
    sx: 0.99,
    w: 500,
    crack: 0,
    warp: 9.231,
    blur: 0.6,
    emph: false,
  },
  {
    c: '再',
    sg: 2,
    size: 66.178,
    y: -3.83,
    sx: 0.76,
    w: 500,
    crack: 0,
    warp: 1.538,
    blur: 0,
    emph: false,
  },
  {
    c: '說',
    sg: 2,
    size: 71.579,
    y: -0.832,
    sx: 0.76,
    w: 500,
    crack: 0,
    warp: 0,
    blur: 0,
    emph: false,
  },
  {
    c: '第',
    sg: 3,
    size: 82.053,
    y: 3.04,
    sx: 0.819,
    w: 500,
    crack: 0.659,
    warp: 4.615,
    blur: 0,
    emph: false,
  },
  {
    c: '二',
    sg: 3,
    size: 101.684,
    y: 5.682,
    sx: 0.876,
    w: 900,
    crack: 1.412,
    warp: 6.154,
    blur: 0,
    emph: true,
  },
  {
    c: '遍',
    sg: 3,
    size: 96.634,
    y: 3.09,
    sx: 1.733,
    w: 900,
    crack: 1.6,
    warp: 20,
    blur: 0,
    emph: true,
  },
  {
    c: '了',
    sg: 3,
    size: 46.121,
    y: -11.809,
    sx: 1.876,
    w: 500,
    crack: 0,
    warp: 16.923,
    blur: 2.4,
    emph: false,
  },
];

describe('shysExactEngine (100% golden verification vs takes.loud)', () => {
  it('matches every single character of takes.loud expectedVisual to 0.05 precision', () => {
    const rules = rawPlan.rules as ShysExactRule[];
    const coh = rawPlan.coh as ShysExactCoherence;
    const { tl } = analyzeTakeExact(LOUD_RAW_CHARS, rules, coh);

    expect(tl.length).toBe(LOUD_EXPECTED.length);
    tl.forEach((ch, idx) => {
      const exp = LOUD_EXPECTED[idx];
      const vis = computeVisualExact(ch, rules, coh);
      expect(ch.c).toBe(exp.c);
      expect(ch.sg).toBe(exp.sg);
      expect(ch.emph).toBe(exp.emph);
      expect(vis.weight).toBe(exp.w);
      expect(vis.size).toBeCloseTo(exp.size, 1);
      expect(vis.y).toBeCloseTo(exp.y, 1);
      expect(vis.sx).toBeCloseTo(exp.sx, 2);
      expect(vis.crack).toBeCloseTo(exp.crack, 2);
      expect(vis.warp).toBeCloseTo(exp.warp, 1);
      expect(vis.blur).toBeCloseTo(exp.blur, 2);
      expect(vis.rot).toBe(0); // upright = true
    });
  });

  it('auto-triggers fadeout only when volume drops >= 4dB below previous char', () => {
    const rules = rawPlan.rules as ShysExactRule[];
    const coh = rawPlan.coh as ShysExactCoherence;
    const { tl } = analyzeTakeExact(LOUD_RAW_CHARS, rules, coh);
    expect(tl[2].evx).toBe('fadeout'); // 「的」 72dB <= 82-4
    expect(tl[10].evx).toBe('fadeout'); // 「了」 66dB <= 94-4
    expect(tl[9].evx).toBe(''); // 「遍」 94dB (loud peak)
  });

  it('applies whole-line liquify warp in pure white and fast-paths when brushes are empty', () => {
    const src = document.createElement('canvas');
    const out = document.createElement('canvas');
    src.width = 24;
    src.height = 24;

    const srcData = new Uint8ClampedArray(24 * 24 * 4);
    for (let y = 6; y < 18; y++) {
      for (let x = 6; x < 18; x++) {
        const k = (y * 24 + x) * 4;
        srcData[k] = 255;
        srcData[k + 1] = 255;
        srcData[k + 2] = 255;
        srcData[k + 3] = 255;
      }
    }

    const drawImageSpy = vi.fn();
    const clearRectSpy = vi.fn();
    let lastPut: Uint8ClampedArray | null = null;

    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
      this: HTMLCanvasElement
    ) {
      if (this === src) {
        return {
          getImageData: () => ({ width: 24, height: 24, data: srcData }),
        } as unknown as CanvasRenderingContext2D;
      }
      return {
        clearRect: clearRectSpy,
        drawImage: drawImageSpy,
        createImageData: (w: number, h: number) => ({
          width: w,
          height: h,
          data: new Uint8ClampedArray(w * h * 4),
        }),
        putImageData: (img: ImageData) => {
          lastPut = new Uint8ClampedArray(img.data);
        },
      } as unknown as CanvasRenderingContext2D;
    });

    // Empty brushes -> direct fast-path copy
    applyWholeLineLiquify(src, out, [], 0, 0, 24, 1, 6);
    expect(clearRectSpy).toHaveBeenCalledTimes(1);
    expect(drawImageSpy).toHaveBeenCalledWith(src, 0, 0);

    // Active brush -> grid warp writes pure-white warped pixels
    applyWholeLineLiquify(src, out, [{ cx: 12, cy: 12, r: 8, dx: 2, dy: -1.5 }], 0, 0, 24, 1, 6);
    expect(lastPut).not.toBeNull();
    let whitePixels = 0;
    for (let i = 0; i < lastPut!.length; i += 4) {
      if (lastPut![i + 3] > 0) {
        expect(lastPut![i]).toBe(255);
        expect(lastPut![i + 1]).toBe(255);
        expect(lastPut![i + 2]).toBe(255);
        whitePixels++;
      }
    }
    expect(whitePixels).toBeGreaterThan(0);
    vi.restoreAllMocks();
  });
});
