import { describe, expect, it } from 'vitest';
import rawPlan from '../../src/config/shysParamsDefault.json';
import {
  analyzeTakeExact,
  computeVisualExact,
  type ShysExactCoherence,
  type ShysExactRule,
} from '../../src/core/shysExactEngine';
import { SHYS_SPEC_PRESETS } from '../../src/components/shys-v2/ShysSpecPreviewStage';
import {
  applyWholeLineLiquify,
  buildWholeLineLiquifyBrushes,
  WHOLE_LINE_LIQUIFY_DEFAULTS,
} from '../../src/shared/glyphFxCore';

/**
 * 黃金對答案資料：直接摘錄自設計組員提供之《SHYS語調液化規格.json》
 * 用於驗證 Shared Core 整句液化公式與原型 lineDraw 逐字數值完全一致。
 */
const GOLDEN_FLAT_SEGMENT_0 = [
  {
    char: '我',
    stRel: 0.183,
    fontSizePx: 68.238,
    warpStrengthPx: 1.538,
    slope: 0.591,
    slopePushPx: -1.33,
    dxPx: -1.004,
    dyPx: -2.042,
    radiusPx: 108.992,
    active: true,
  },
  {
    char: '真',
    stRel: 0.774,
    fontSizePx: 68.214,
    warpStrengthPx: 0,
    slope: 0.027,
    slopePushPx: -0.06,
    dxPx: 0,
    dyPx: -0.06,
    radiusPx: 108.957,
    active: false,
  },
  {
    char: '的',
    stRel: 0.236,
    fontSizePx: 64.926,
    warpStrengthPx: 0,
    slope: -0.222,
    slopePushPx: 0.501,
    dxPx: 0,
    dyPx: 0.501,
    radiusPx: 104.091,
    active: true,
  },
  {
    char: '不',
    stRel: 0.329,
    fontSizePx: 68.214,
    warpStrengthPx: 0,
    slope: -0.235,
    slopePushPx: 0.528,
    dxPx: 0,
    dyPx: 0.528,
    radiusPx: 108.957,
    active: true,
  },
  {
    char: '想',
    stRel: -0.233,
    fontSizePx: 68.496,
    warpStrengthPx: 2.154,
    slope: 0.122,
    slopePushPx: -0.275,
    dxPx: -1.683,
    dyPx: 0.096,
    radiusPx: 109.374,
    active: true,
  },
  {
    char: '再',
    stRel: 0.573,
    fontSizePx: 69.248,
    warpStrengthPx: 0,
    slope: 0.557,
    slopePushPx: -1.254,
    dxPx: 0,
    dyPx: -1.254,
    radiusPx: 110.487,
    active: true,
  },
  {
    char: '說',
    stRel: 0.882,
    fontSizePx: 67.979,
    warpStrengthPx: 0,
    slope: -0.099,
    slopePushPx: 0.223,
    dxPx: 0,
    dyPx: 0.223,
    radiusPx: 108.61,
    active: true,
  },
  {
    char: '第',
    stRel: 0.375,
    fontSizePx: 67.463,
    warpStrengthPx: 0,
    slope: -0.473,
    slopePushPx: 1.064,
    dxPx: 0,
    dyPx: 1.064,
    radiusPx: 107.845,
    active: true,
  },
  {
    char: '二',
    stRel: -0.064,
    fontSizePx: 66.946,
    warpStrengthPx: 0,
    slope: -0.578,
    slopePushPx: 1.301,
    dxPx: 0,
    dyPx: 1.301,
    radiusPx: 107.08,
    active: true,
  },
  {
    char: '遍',
    stRel: -0.782,
    fontSizePx: 63.095,
    warpStrengthPx: 0,
    slope: -0.938,
    slopePushPx: 2.109,
    dxPx: 0,
    dyPx: 2.109,
    radiusPx: 101.38,
    active: true,
  },
  {
    char: '了',
    stRel: -1.939,
    fontSizePx: 56.472,
    warpStrengthPx: 0,
    slope: -1.158,
    slopePushPx: 2.604,
    dxPx: 0,
    dyPx: 2.604,
    radiusPx: 91.578,
    active: true,
  },
];

const GOLDEN_LOUD_SEGMENT_3 = [
  {
    char: '第',
    stRel: 2.064,
    fontSizePx: 82.053,
    warpStrengthPx: 4.615,
    slope: 0.925,
    slopePushPx: -2.081,
    dxPx: 2.213,
    dyPx: -2.267,
    radiusPx: 129.439,
    active: true,
  },
  {
    char: '二',
    stRel: 2.989,
    fontSizePx: 101.684,
    warpStrengthPx: 6.154,
    slope: 0.009,
    slopePushPx: -0.02,
    dxPx: 2.943,
    dyPx: 7.619,
    radiusPx: 158.493,
    active: true,
  },
  {
    char: '遍',
    stRel: 2.082,
    fontSizePx: 96.634,
    warpStrengthPx: 20,
    slope: -3.061,
    slopePushPx: 6.887,
    dxPx: 15.757,
    dyPx: 21.667,
    radiusPx: 151.019,
    active: true,
  },
  {
    char: '了',
    stRel: -3.133,
    fontSizePx: 46.121,
    warpStrengthPx: 16.923,
    slope: -5.215,
    slopePushPx: 9,
    dxPx: 13.437,
    dyPx: 10.653,
    radiusPx: 76.26,
    active: true,
  },
];

describe('Stage 1 & 2 TDD: Whole-Line Prosody Liquify Golden Parity (SHYS語調液化規格.json)', () => {
  const rules = rawPlan.rules as ShysExactRule[];
  const coh = rawPlan.coh as ShysExactCoherence;

  it('1. preserves all designer specification constants (warpRule 0-20, tex 1.3, slopeGain 0.45, gridStep 6, upright true)', () => {
    expect(WHOLE_LINE_LIQUIFY_DEFAULTS.brushRadiusFactor).toBe(1.3);
    expect(WHOLE_LINE_LIQUIFY_DEFAULTS.slopeGain).toBe(0.45);
    expect(WHOLE_LINE_LIQUIFY_DEFAULTS.gridStepPx).toBe(6);
    expect(WHOLE_LINE_LIQUIFY_DEFAULTS.cutoffMultiplier).toBe(2.4);
    expect(coh.tex).toBe(1.3);
    expect(coh.upright).toBe(true);
    const warpRule = rules.find((r) => r.id === 'warp');
    expect(warpRule).toMatchObject({ on: true, inMin: 1.5, inMax: 8, outMin: 0, outMax: 20 });
  });

  it('2. matches golden flat take (11 chars) stRel, fontSizePx, warpStrengthPx, slopePushPx, dxPx, dyPx, radiusPx and active state', () => {
    const flatPreset = SHYS_SPEC_PRESETS.find((p) => p.id === 'flat')!;
    const analyzed = analyzeTakeExact(flatPreset.chars, rules, coh);
    const seg0 = analyzed.tl.filter((n) => n.sg === 0);
    expect(seg0).toHaveLength(GOLDEN_FLAT_SEGMENT_0.length);

    const inputs = seg0.map((node, j) => {
      const v = computeVisualExact(node, rules, coh);
      return {
        cx: 100 + j * 70,
        cy: 120,
        fontSizePx: v.size,
        stRel: node.stRel,
        warpStrengthPx: v.warp,
        tone: node.tone,
        flowSec: node.end,
        progress: 1,
        appearAlpha: 1,
      };
    });

    const details = buildWholeLineLiquifyBrushes(inputs, {
      warpOutMax: 20,
      tex: coh.tex,
      seedOffset: 0,
      includeInactive: true,
    });

    for (let i = 0; i < GOLDEN_FLAT_SEGMENT_0.length; i++) {
      const g = GOLDEN_FLAT_SEGMENT_0[i];
      const d = details[i];
      expect(seg0[i].c).toBe(g.char);
      expect(seg0[i].stRel).toBeCloseTo(g.stRel, 2);
      expect(inputs[i].fontSizePx).toBeCloseTo(g.fontSizePx, 2);
      expect(inputs[i].warpStrengthPx).toBeCloseTo(g.warpStrengthPx, 2);
      expect(d.slope).toBeCloseTo(g.slope, 2);
      expect(d.slopePushPx).toBeCloseTo(g.slopePushPx, 2);
      expect(d.r).toBeCloseTo(g.radiusPx, 1);
      expect(d.dx).toBeCloseTo(g.dxPx, 2);
      expect(d.dy).toBeCloseTo(g.dyPx, 2);
      expect(d.active).toBe(g.active);
    }
  });

  it('3. matches golden loud take segment 3 (第二遍了) brushes including toneBias (+0.6 for 4th tone) and seedOffset=50', () => {
    const loudPreset = SHYS_SPEC_PRESETS.find((p) => p.id === 'loud')!;
    const analyzed = analyzeTakeExact(loudPreset.chars, rules, coh);
    const seg3 = analyzed.tl.filter((n) => n.sg === 3);
    expect(seg3).toHaveLength(GOLDEN_LOUD_SEGMENT_3.length);

    const inputs = seg3.map((node, j) => {
      const v = computeVisualExact(node, rules, coh);
      return {
        cx: 100 + j * 90,
        cy: 120,
        fontSizePx: v.size,
        stRel: node.stRel,
        warpStrengthPx: v.warp,
        tone: node.tone,
        flowSec: node.end,
        progress: 1,
        appearAlpha: 1,
      };
    });

    const details = buildWholeLineLiquifyBrushes(inputs, {
      warpOutMax: 20,
      tex: coh.tex,
      seedOffset: 50,
      includeInactive: true,
    });

    for (let i = 0; i < GOLDEN_LOUD_SEGMENT_3.length; i++) {
      const g = GOLDEN_LOUD_SEGMENT_3[i];
      const d = details[i];
      expect(seg3[i].c).toBe(g.char);
      expect(seg3[i].stRel).toBeCloseTo(g.stRel, 2);
      expect(inputs[i].fontSizePx).toBeCloseTo(g.fontSizePx, 2);
      expect(inputs[i].warpStrengthPx).toBeCloseTo(g.warpStrengthPx, 2);
      expect(d.slope).toBeCloseTo(g.slope, 2);
      expect(d.slopePushPx).toBeCloseTo(g.slopePushPx, 2);
      expect(d.r).toBeCloseTo(g.radiusPx, 1);
      expect(d.dx).toBeCloseTo(g.dxPx, 2);
      expect(d.dy).toBeCloseTo(g.dyPx, 2);
      expect(d.active).toBe(g.active);
    }
  });

  it('4. preserves source RGB colors and black stroke pixels during bilinear displacement (never overwrites black stroke to white)', () => {
    const w = 24;
    const h = 24;
    const srcPixels = new Uint8ClampedArray(w * h * 4);
    // Left half = black stroke (0,0,0,255), right half = pure white fill (255,255,255,255)
    for (let y = 6; y < 18; y++) {
      for (let x = 6; x < 18; x++) {
        const idx = (y * w + x) * 4;
        const isStroke = x < 12;
        srcPixels[idx] = isStroke ? 0 : 255;
        srcPixels[idx + 1] = isStroke ? 0 : 255;
        srcPixels[idx + 2] = isStroke ? 0 : 255;
        srcPixels[idx + 3] = 255;
      }
    }

    let writtenOutput: Uint8ClampedArray | null = null;
    const makeFakeCanvas = (isSrc: boolean) =>
      ({
        width: w,
        height: h,
        getContext: () => ({
          getImageData: () => ({ data: srcPixels, width: w, height: h }),
          createImageData: (cw: number, ch: number) => ({
            data: new Uint8ClampedArray(cw * ch * 4),
            width: cw,
            height: ch,
          }),
          putImageData: (img: { data: Uint8ClampedArray }) => {
            if (!isSrc) writtenOutput = img.data;
          },
          clearRect: () => {},
          drawImage: () => {},
        }),
      }) as unknown as HTMLCanvasElement;

    const srcCanvas = makeFakeCanvas(true);
    const outCanvas = makeFakeCanvas(false);

    applyWholeLineLiquify(
      srcCanvas,
      outCanvas,
      [{ cx: 12, cy: 12, r: 14, dx: 2, dy: 0 }],
      0,
      0,
      w,
      1,
      6
    );

    expect(writtenOutput).not.toBeNull();
    // Must contain preserved black stroke pixels (R < 30, A > 200) AND white fill pixels (R > 220, A > 200)
    let blackStrokePixels = 0;
    let whiteFillPixels = 0;
    for (let i = 0; i < writtenOutput!.length; i += 4) {
      const r = writtenOutput![i];
      const a = writtenOutput![i + 3];
      if (a > 200 && r < 30) blackStrokePixels += 1;
      if (a > 200 && r > 220) whiteFillPixels += 1;
    }
    expect(blackStrokePixels).toBeGreaterThan(10);
    expect(whiteFillPixels).toBeGreaterThan(10);
  });
});
