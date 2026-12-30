import { describe, expect, it, vi } from 'vitest';
import '../../extension/acousticSync.js';
import { cloneDefaultConfig } from '../../src/shared/subtitleConfig';
import { renderSubtitleFrame } from '../../src/shared/subtitleRenderer';

const AcousticSync = (
  globalThis as unknown as {
    ShysAcousticSync: {
      createAcousticRingBuffer: (maxDurationMs?: number) => {
        push: (tsMs: number, rms: number, highFreqRatio?: number) => void;
      };
      extractCurrentUtterance: (
        text: string,
        words?: Array<{ word: string; start: number; end: number }>,
        options?: { maxLen?: number; segThSec?: number }
      ) => { text: string; words: Array<{ word: string; start: number; end: number }> };
      buildAsrCharPlan: (
        frame: {
          text: string;
          words?: Array<{ word: string; start: number; end: number }>;
          isFinal: boolean;
          receivedAtMs?: number;
        },
        ringBuffer: unknown,
        avgRms: number,
        options?: {
          streamStartEpochMs?: number;
          config?: ReturnType<typeof cloneDefaultConfig>;
        }
      ) => Array<{
        ch: string;
        idx: number;
        sizeMul: number;
        sx: number;
        weight: number;
        yOff: number;
        rot: number;
        alpha: number;
        blur: number;
        fx: string;
        fxAmt: number;
      }>;
      mergeAsrCharStates?: (
        prevStates: Array<Record<string, unknown>>,
        nextPlan: Array<Record<string, unknown>>,
        preservedPrefixLen: number,
        nowMs: number,
        isFinalFrame: boolean
      ) => Array<Record<string, unknown>>;
    };
  }
).ShysAcousticSync;

function createTranslateTrackingCtx() {
  const xs: number[] = [];
  const ctx = {
    save: vi.fn(),
    restore: vi.fn(),
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    translate: vi.fn((x: number) => {
      xs.push(x);
    }),
    rotate: vi.fn(),
    scale: vi.fn(),
    strokeText: vi.fn(),
    fillText: vi.fn(),
    drawImage: vi.fn(),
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
  return { ctx, xs };
}

describe('TDD: ASR Hold Stability, Honest Interim Timing, Fixed In-Line X & Chunk Overlap Dedup', () => {
  it('1. preserves locked char fx, sizeMul, weight, and bornAt when subsequent interim/final frames arrive', () => {
    expect(typeof AcousticSync.mergeAsrCharStates).toBe('function');

    const prevStates = [
      {
        ch: '突',
        idx: 0,
        locked: true,
        bornAt: 1000,
        sizeMul: 1.48,
        sx: 1.04,
        weight: 900,
        yOff: -9,
        rot: 5,
        alpha: 1,
        blur: 0,
        fx: 'spiky',
        fxAmt: 0.64,
      },
      {
        ch: '然',
        idx: 1,
        locked: true,
        bornAt: 1100,
        sizeMul: 1.0,
        sx: 1.0,
        weight: 600,
        yOff: 0,
        rot: 0,
        alpha: 0.96,
        blur: 0,
        fx: 'none',
        fxAmt: 0,
      },
    ];

    // Next frame (e.g., interim or re-emitted chunk) returns calm 'fx: none' for '突' and appends '被'
    const nextPlan = [
      {
        ch: '突',
        idx: 0,
        sizeMul: 0.98,
        sx: 1.0,
        weight: 600,
        yOff: 0,
        rot: 0,
        alpha: 0.9,
        blur: 0,
        fx: 'none',
        fxAmt: 0,
      },
      {
        ch: '然',
        idx: 1,
        sizeMul: 0.98,
        sx: 1.0,
        weight: 600,
        yOff: 0,
        rot: 0,
        alpha: 0.9,
        blur: 0,
        fx: 'none',
        fxAmt: 0,
      },
      {
        ch: '被',
        idx: 2,
        sizeMul: 0.98,
        sx: 1.0,
        weight: 600,
        yOff: 0,
        rot: 0,
        alpha: 0.9,
        blur: 0,
        fx: 'none',
        fxAmt: 0,
      },
    ];

    const merged = AcousticSync.mergeAsrCharStates!(prevStates, nextPlan, 2, 1800, false);
    expect(merged).toHaveLength(3);
    // '突' MUST retain its locked spiky morph & bornAt instead of reverting to plain normal glyph!
    expect(merged[0].fx).toBe('spiky');
    expect(merged[0].sizeMul).toBe(1.48);
    expect(merged[0].weight).toBe(900);
    expect(merged[0].bornAt).toBe(1000);
    expect(merged[0].locked).toBe(true);
    // Newly appended '被' gets fresh bornAt
    expect(merged[2].bornAt).toBe(1800);
  });

  it('2. triggers interim morph ONLY when verified word timestamps match spoken audio (never for future or missing-timestamp words)', () => {
    const cfg = cloneDefaultConfig();
    const epoch = 30_000;
    const ring = AcousticSync.createAcousticRingBuffer(5000);
    // Loud shout at +0.25s matching spoken word '操' (0.15..0.35s)
    ring.push(epoch + 250, 0.34, 0.45);

    const interimWithVerifiedTimestamps = AcousticSync.buildAsrCharPlan(
      {
        text: '操你媽',
        isFinal: false,
        receivedAtMs: epoch + 600, // elapsed ~0.52s
        words: [
          { word: '操', start: 0.15, end: 0.35 }, // already spoken + matches +0.25s loud burst
          { word: '你媽', start: 0.55, end: 0.85 }, // same clause (gap 0.20s < 0.25s), still unfinished (> elapsed 0.52s) -> MUST stay calm!
        ],
      },
      ring,
      0.08,
      { streamStartEpochMs: epoch, config: cfg }
    );

    expect(interimWithVerifiedTimestamps[0].fx).toBe('spiky');
    expect(interimWithVerifiedTimestamps[1].fx).toBe('none');
    expect(interimWithVerifiedTimestamps[2].fx).toBe('none');

    // Interim WITHOUT word timestamps MUST stay completely calm (no fake sync!)
    const interimNoTimestamps = AcousticSync.buildAsrCharPlan(
      { text: '操你媽', isFinal: false, receivedAtMs: epoch + 600, words: [] },
      ring,
      0.08,
      { streamStartEpochMs: epoch, config: cfg }
    );
    expect(interimNoTimestamps.every((c) => c.fx === 'none')).toBe(true);
  });

  it('3. keeps existing character X coordinates fixed within the same sentence in fixed-left anchorMode as new chars append', () => {
    const cfg = cloneDefaultConfig();
    const makeChar = (ch: string, idx: number) => ({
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
      fx: 'none' as const,
      fxAmt: 0,
    });

    const shortLine = Array.from('我就說').map(makeChar);
    const grownLine = Array.from('我就說你媽在武漢').map(makeChar);

    const r1 = createTranslateTrackingCtx();
    renderSubtitleFrame({
      ctx: r1.ctx as unknown as CanvasRenderingContext2D,
      width: 960,
      height: 220,
      dpr: 1,
      charStates: shortLine,
      now: 2000,
      spikeEnv: { active: false, amplitude: 0 },
      dramaMode: 'balanced',
      config: cfg,
      anchorMode: 'fixed-left',
    });

    const r2 = createTranslateTrackingCtx();
    renderSubtitleFrame({
      ctx: r2.ctx as unknown as CanvasRenderingContext2D,
      width: 960,
      height: 220,
      dpr: 1,
      charStates: grownLine,
      now: 2500,
      spikeEnv: { active: false, amplitude: 0 },
      dramaMode: 'balanced',
      config: cfg,
      anchorMode: 'fixed-left',
    });

    // Existing chars '我', '就', '說' MUST NOT shift left when '你媽在武漢' appends!
    expect(r2.xs[0]).toBeCloseTo(r1.xs[0], 2);
    expect(r2.xs[1]).toBeCloseTo(r1.xs[1], 2);
    expect(r2.xs[2]).toBeCloseTo(r1.xs[2], 2);
  });

  it('4. removes ASR chunk-boundary duplicate prefix (e.g. "我 我就說" or overlapping timestamps) while preserving genuine spoken repetition ("不要不要", "抱抱抱")', () => {
    // 4a. Leading chunk-boundary stutter separated by whitespace: "我 我就說你媽" -> "我就說你媽"
    const stutter = AcousticSync.extractCurrentUtterance('我 我就說你媽', [], { maxLen: 14 });
    expect(stutter.text).toBe('我就說你媽');

    // 4b. Overlapping identical timestamps from chunk splice -> deduplicated
    const overlapWords = AcousticSync.extractCurrentUtterance(
      '我我就說',
      [
        { word: '我', start: 0.1, end: 0.28 },
        { word: '我', start: 0.12, end: 0.28 }, // overlaps previous '我' (0.12 < 0.28 - 0.02)
        { word: '就說', start: 0.3, end: 0.55 },
      ],
      { maxLen: 14 }
    );
    expect(overlapWords.text).toBe('我就說');

    // 4c. Genuine human spoken repetition (non-overlapping timestamps or natural Chinese repeat) -> PRESERVED!
    const realRepeatWords = AcousticSync.extractCurrentUtterance(
      '不要不要',
      [
        { word: '不要', start: 0.1, end: 0.35 },
        { word: '不要', start: 0.38, end: 0.62 }, // non-overlapping real repeat
      ],
      { maxLen: 14 }
    );
    expect(realRepeatWords.text).toBe('不要不要');

    const naturalRepeatNoTs = AcousticSync.extractCurrentUtterance('那個抱抱抱', [], {
      maxLen: 14,
    });
    expect(naturalRepeatNoTs.text).toBe('那個抱抱抱');
  });
});
