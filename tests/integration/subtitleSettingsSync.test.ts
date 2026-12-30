import { describe, expect, it, vi } from 'vitest';
import SubtitleConfig from '../../extension/subtitleConfig.js';
import SubtitleRenderer from '../../extension/subtitleRenderer.js';
import AcousticSync from '../../extension/acousticSync.js';

function createMockCanvas2dContext() {
  return {
    save: vi.fn(),
    restore: vi.fn(),
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    scale: vi.fn(),
    strokeText: vi.fn(),
    fillText: vi.fn(),
    drawImage: vi.fn(),
    createImageData: (w: number, h: number) => ({
      data: new Uint8ClampedArray(w * h * 4),
      width: w,
      height: h,
    }),
    putImageData: vi.fn(),
    getImageData: (_x: number, _y: number, w: number, h: number) => ({
      data: new Uint8ClampedArray(w * h * 4),
      width: w,
      height: h,
    }),
    font: '',
    textAlign: '',
    textBaseline: '',
    lineJoin: '',
    miterLimit: 0,
    strokeStyle: '',
    lineWidth: 0,
    fillStyle: '',
    globalAlpha: 1,
    filter: 'none',
  };
}

describe('Subtitle settings integration: renderer + acoustic sync + stress', () => {
  it('generates CSS outline & shadow filter matching default and thin-stroke configs', () => {
    const def = SubtitleConfig.cloneDefaultConfig();
    const defCss = SubtitleRenderer.buildCanvasFilterCss(def);
    expect(defCss).toContain('drop-shadow(1.5px 0 0 #000000)');
    expect(defCss).toContain('rgba(0, 0, 0, 0.85)');

    const thin = SubtitleConfig.sanitizeConfig({
      stroke: { enabled: true, color: '#222222', widthScalePct: 50 },
      shadow: { enabled: false },
    });
    const thinCss = SubtitleRenderer.buildCanvasFilterCss(thin);
    expect(thinCss).toContain('drop-shadow(0.75px 0 0 #222222)');
    expect(thinCss).not.toContain('rgba(');

    const noStrokeNoShadow = SubtitleConfig.sanitizeConfig({
      stroke: { enabled: false },
      shadow: { enabled: false },
    });
    expect(SubtitleRenderer.buildCanvasFilterCss(noStrokeNoShadow)).toBe('none');
  });

  it('renders normal glyphs with updated color, stroke width scale, and disabled stroke via shared engine', () => {
    const ctx = createMockCanvas2dContext();
    const states = [
      {
        ch: '測',
        idx: 0,
        bornAt: 0,
        sizeMul: 1,
        sx: 1,
        weight: 600,
        yOff: 0,
        rot: 0,
        alpha: 1,
        blur: 0,
        fx: 'none',
        fxAmt: 0,
      },
    ];

    const thinCfg = SubtitleConfig.sanitizeConfig({
      typography: { color: '#FFEE88', fontWeight: 700 },
      stroke: { enabled: true, color: '#112233', widthScalePct: 50 },
    });

    SubtitleRenderer.renderSubtitleFrame({
      ctx,
      width: 960,
      height: 220,
      dpr: 1,
      charStates: states,
      now: 1000,
      spikeEnv: { active: false, amplitude: 0 },
      dramaMode: 'demo',
      config: thinCfg,
    });

    expect(ctx.strokeText).toHaveBeenCalledTimes(1);
    expect(ctx.strokeStyle).toBe('#112233');
    expect(ctx.fillStyle).toBe('#FFEE88');
    expect(ctx.fillText).toHaveBeenCalledTimes(1);

    // Disable stroke -> strokeText must NOT be called
    const ctxNoStroke = createMockCanvas2dContext();
    const noStrokeCfg = SubtitleConfig.sanitizeConfig({ stroke: { enabled: false } });
    SubtitleRenderer.renderSubtitleFrame({
      ctx: ctxNoStroke,
      width: 960,
      height: 220,
      dpr: 1,
      charStates: states,
      now: 1000,
      spikeEnv: { active: false, amplitude: 0 },
      dramaMode: 'demo',
      config: noStrokeCfg,
    });
    expect(ctxNoStroke.strokeText).not.toHaveBeenCalled();
    expect(ctxNoStroke.fillText).toHaveBeenCalledTimes(1);
  });

  it('propagates triggerThreshold, audioOffsetMs, and animation toggles into AcousticSync.buildAsrCharPlan', () => {
    const ring = AcousticSync.createAcousticRingBuffer(5000);
    // Loud spike around t = 1000..1200ms
    ring.push(1050, 0.25, 0.2);
    ring.push(1100, 0.28, 0.2);

    const frame = {
      text: '太誇張了',
      isFinal: true,
      receivedAtMs: 2000,
      words: [{ word: '太誇張了', start: 0.1, end: 0.3 }],
    };

    // With default audioOffsetMs = -80ms, window starts at 1000 + 100 - 80 = 1020ms -> hits the 0.28 spike!
    const defaultCfg = SubtitleConfig.cloneDefaultConfig();
    const defaultPlan = AcousticSync.buildAsrCharPlan(frame, ring, 0.06, {
      streamStartEpochMs: 1000,
      config: defaultCfg,
    });
    expect(defaultPlan.some((c: { fx: string }) => c.fx === 'spiky')).toBe(true);

    // Disabling animation turns off all spiky/ripple/bulge FX
    const disabledAnimCfg = SubtitleConfig.sanitizeConfig({
      animation: { enabled: false },
    });
    const calmPlan = AcousticSync.buildAsrCharPlan(frame, ring, 0.06, {
      streamStartEpochMs: 1000,
      config: disabledAnimCfg,
    });
    expect(calmPlan.every((c: { fx: string }) => c.fx === 'none')).toBe(true);

    // Locking primaryEffect to ripple switches peak FX to ripple
    const rippleCfg = SubtitleConfig.sanitizeConfig({
      animation: { primaryEffect: 'ripple' },
    });
    const ripplePlan = AcousticSync.buildAsrCharPlan(frame, ring, 0.06, {
      streamStartEpochMs: 1000,
      config: rippleCfg,
    });
    expect(ripplePlan.some((c: { fx: string }) => c.fx === 'ripple')).toBe(true);
  });

  it('stays stable and error-free under 200 rapid slider updates', () => {
    const ctx = createMockCanvas2dContext();
    const states = Array.from('快速拖曳滑桿測試').map((ch, idx) => ({
      ch,
      idx,
      bornAt: 0,
      sizeMul: 1,
      sx: 1,
      weight: 600,
      yOff: 0,
      rot: 0,
      alpha: 1,
      blur: 0,
      fx: 'none',
      fxAmt: 0,
    }));

    for (let i = 0; i < 200; i++) {
      const cfg = SubtitleConfig.sanitizeConfig({
        typography: { fontScalePct: 60 + (i % 120), letterSpacingPx: -4 + (i % 28) },
        stroke: { widthScalePct: i % 200 },
        animation: { sensitivity: 0.5 + (i % 17) * 0.1, audioOffsetMs: -500 + (i % 100) * 10 },
      });
      SubtitleRenderer.renderSubtitleFrame({
        ctx,
        width: 960,
        height: 220,
        dpr: 1.5,
        charStates: states,
        now: 1000 + i * 16,
        spikeEnv: { active: false, amplitude: 0 },
        dramaMode: 'demo',
        config: cfg,
      });
    }

    expect(ctx.clearRect).toHaveBeenCalledTimes(200);
  });

  it('One-shot + Hold mode freezes glyph position and scale after animation completes while letting new chars animate independently', () => {
    const holdCfg = SubtitleConfig.cloneDefaultConfig();
    expect(holdCfg.animation.playbackMode).toBe('hold');

    const charStates = [
      {
        ch: '爆',
        idx: 0,
        bornAt: 1000,
        sizeMul: 1.5,
        sx: 1.25,
        weight: 900,
        yOff: -12,
        rot: 8,
        alpha: 1,
        blur: 0,
        shakePx: 6,
        vibPx: 4,
        fx: 'none',
        fxAmt: 0,
      },
      {
        ch: '新',
        idx: 1,
        bornAt: 3000, // appears 2s later
        sizeMul: 1.2,
        sx: 1.0,
        weight: 700,
        yOff: 0,
        rot: 0,
        alpha: 1,
        blur: 0,
        shakePx: 0,
        vibPx: 0,
        fx: 'none',
        fxAmt: 0,
      },
    ];

    const renderAt = (now: number) => {
      const ctx = createMockCanvas2dContext();
      const alphas: number[] = [];
      ctx.fillText = vi.fn(() => {
        alphas.push(ctx.globalAlpha);
      });
      SubtitleRenderer.renderSubtitleFrame({
        ctx,
        width: 960,
        height: 220,
        dpr: 1,
        charStates,
        now,
        spikeEnv: { active: true, amplitude: 0.9 },
        dramaMode: 'demo',
        config: holdCfg,
      });
      return {
        translates: (ctx.translate as ReturnType<typeof vi.fn>).mock.calls,
        scales: (ctx.scale as ReturnType<typeof vi.fn>).mock.calls,
        alphas,
      };
    };

    // At t = 3050ms: char 0 ('爆') is already finished (> 565ms) and frozen; char 1 ('新') just spawned (50ms) and is fading in
    const mid = renderAt(3050);
    // At t = 5000ms and t = 9000ms: both chars are finished and MUST stay 100% frozen (zero jitter / drift)
    const after1 = renderAt(5000);
    const after2 = renderAt(9000);

    // Earlier char 0 stayed frozen at identical coordinates even while char 1 was fading in at t=3050
    expect(mid.translates[0]).toEqual(after1.translates[0]);
    expect(after1.translates).toEqual(after2.translates);
    expect(after1.scales).toEqual(after2.scales);
    // Char 1 enters via pure opacity fade-in with ZERO vertical bounce (enterY = 0)
    expect(mid.translates[1][1]).toBe(after1.translates[1][1]);
    expect(mid.alphas[1]).toBeLessThan(after1.alphas[1]);
  });

  it('hides dashed intonation curve by default (coh.curve=false) without affecting pitch yOff, and renders it when manually enabled', () => {
    const defaultCfg = SubtitleConfig.cloneDefaultConfig();
    expect(defaultCfg.coordination.curve).toBe(false);

    const charStates = [
      {
        ch: '高',
        idx: 0,
        bornAt: 0,
        sizeMul: 1,
        sx: 1,
        weight: 600,
        yOff: -24,
        rot: 0,
        alpha: 1,
        blur: 0,
        fx: 'none',
        fxAmt: 0,
      },
      {
        ch: '低',
        idx: 1,
        bornAt: 0,
        sizeMul: 1,
        sx: 1,
        weight: 600,
        yOff: 18,
        rot: 0,
        alpha: 1,
        blur: 0,
        fx: 'none',
        fxAmt: 0,
      },
    ];

    const ctxDefault = {
      ...createMockCanvas2dContext(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      quadraticCurveTo: vi.fn(),
      lineTo: vi.fn(),
      setLineDash: vi.fn(),
      stroke: vi.fn(),
    };
    SubtitleRenderer.renderSubtitleFrame({
      ctx: ctxDefault,
      width: 960,
      height: 220,
      dpr: 1,
      charStates,
      now: 5000,
      spikeEnv: { active: false, amplitude: 0 },
      dramaMode: 'demo',
      config: defaultCfg,
    });
    // Dashed curve NOT drawn by default, while pitch yOff still separates vertical positions
    expect(ctxDefault.stroke).not.toHaveBeenCalled();
    const defaultTranslates = (ctxDefault.translate as ReturnType<typeof vi.fn>).mock.calls;
    expect(defaultTranslates[0][1]).toBeLessThan(defaultTranslates[1][1]);

    // Manually enabling coh.curve draws the intonation curve
    const curveOnCfg = SubtitleConfig.cloneDefaultConfig();
    curveOnCfg.coordination.curve = true;
    const ctxCurveOn = {
      ...createMockCanvas2dContext(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      quadraticCurveTo: vi.fn(),
      lineTo: vi.fn(),
      setLineDash: vi.fn(),
      stroke: vi.fn(),
    };
    SubtitleRenderer.renderSubtitleFrame({
      ctx: ctxCurveOn,
      width: 960,
      height: 220,
      dpr: 1,
      charStates,
      now: 5000,
      spikeEnv: { active: false, amplitude: 0 },
      dramaMode: 'demo',
      config: curveOnCfg,
    });
    expect(ctxCurveOn.stroke).toHaveBeenCalledTimes(1);
  });
});
