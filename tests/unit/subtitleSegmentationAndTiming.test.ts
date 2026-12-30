import { describe, expect, it, vi } from 'vitest';
import '../../extension/asrAdapter.js';
import '../../extension/acousticSync.js';
import '../../extension/matsCaptionCore.js';
import {
  cloneDefaultConfig,
  FIELD_BOUNDS,
  sanitizeConfig,
  type SubtitleConfig,
} from '../../src/shared/subtitleConfig';
import { renderSubtitleFrame } from '../../src/shared/subtitleRenderer';

const AsrAdapter = (
  globalThis as unknown as {
    ShysAsrAdapter: {
      parseDeepgramPayload: (raw: unknown) => {
        mode: 'asr';
        engine: string;
        type?: string;
        text: string;
        words: Array<{ word: string; start: number; end: number; confidence: number }>;
        isFinal: boolean;
        isChunkFinal?: boolean;
        speechFinal?: boolean;
      } | null;
      buildDeepgramWsUrl: (opts?: {
        language?: string;
        model?: string;
        sampleRate?: number;
      }) => string;
    };
  }
).ShysAsrAdapter;

const AcousticSync = (
  globalThis as unknown as {
    ShysAcousticSync: {
      createAcousticRingBuffer: (maxDurationMs?: number) => {
        push: (tsMs: number, rms: number, highFreqRatio?: number) => void;
        size: () => number;
        reset: () => void;
      };
      extractCurrentUtterance?: (
        text: string,
        words?: Array<{ word: string; start: number; end: number }>,
        options?: { maxLen?: number; segThSec?: number }
      ) => { text: string; words: Array<{ word: string; start: number; end: number }> };
      createAsrPhraseSegmenter?: (options?: { maxLen?: number; silenceClearMs?: number }) => {
        ingest: (
          frame: {
            type?: string;
            text: string;
            words?: Array<{ word: string; start: number; end: number }>;
            isFinal?: boolean;
            isChunkFinal?: boolean;
            speechFinal?: boolean;
            receivedAtMs?: number;
          },
          options?: { segThSec?: number }
        ) => {
          kind: 'noop' | 'grow' | 'replace' | 'clear';
          text: string;
          words: Array<{ word: string; start: number; end: number }>;
          preservedPrefixLen: number;
          utteranceEnded: boolean;
        };
        shouldClearForSilence: (nowMs: number) => boolean;
        reset: () => void;
      };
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
          sensitivity?: number;
          triggerThreshold?: number;
          minBurstRms?: number;
          dramaMode?: 'demo' | 'balanced';
          streamStartEpochMs?: number;
          config?: SubtitleConfig;
        }
      ) => Array<{
        ch: string;
        sizeMul: number;
        sx: number;
        weight: number;
        yOff: number;
        fx: string;
      }>;
    };
  }
).ShysAcousticSync;

const MatsCaptionCore = (
  globalThis as unknown as {
    MatsCaptionCore: {
      extractActiveCcLine?: (segments: string[], maxLength?: number) => string;
      diffCaptionUpdate: (
        prevText: string,
        nextText: string,
        maxLength?: number
      ) => { kind: 'clear' | 'noop' | 'append' | 'replace'; text: string; appended: string };
    };
  }
).MatsCaptionCore;

function createTrackingCanvasCtx() {
  const alphas: number[] = [];
  const translates: Array<[number, number]> = [];
  const ctx = {
    save: vi.fn(),
    restore: vi.fn(),
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    translate: vi.fn((x: number, y: number) => {
      translates.push([x, y]);
    }),
    rotate: vi.fn(),
    scale: vi.fn(),
    strokeText: vi.fn(),
    fillText: vi.fn(() => {
      alphas.push(ctx.globalAlpha);
    }),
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
  return { ctx, alphas, translates };
}

describe('TDD: Subtitle Segmentation, Pure Fade-in, Configurable RMS Gate & Timing Accuracy', () => {
  it('1a. distinguishes Deepgram is_final vs speech_final and parses UtteranceEnd control frames', () => {
    const chunkOnly = AsrAdapter.parseDeepgramPayload({
      is_final: true,
      speech_final: false,
      channel: {
        alternatives: [{ transcript: '2009年', words: [{ word: '2009年', start: 0, end: 0.5 }] }],
      },
    });
    expect(chunkOnly).not.toBeNull();
    expect(chunkOnly?.isChunkFinal).toBe(true);
    expect(chunkOnly?.speechFinal).toBe(false);

    const utteranceDone = AsrAdapter.parseDeepgramPayload({
      is_final: true,
      speech_final: true,
      channel: {
        alternatives: [{ transcript: '北科發生了變化', words: [] }],
      },
    });
    expect(utteranceDone?.speechFinal).toBe(true);

    const endControl = AsrAdapter.parseDeepgramPayload({ type: 'UtteranceEnd' });
    expect(endControl).not.toBeNull();
    expect(endControl?.type).toBe('utterance_end');
    expect(endControl?.speechFinal).toBe(true);

    const wsUrl = AsrAdapter.buildDeepgramWsUrl({ language: 'zh-TW' });
    expect(wsUrl).toContain('utterance_end_ms=');
  });

  it('1b. splits clauses on word-gap pauses >= segTh (2009年 -> pause -> 北科發生了巨大的變化) without gluing sentences', () => {
    expect(typeof AcousticSync.extractCurrentUtterance).toBe('function');
    const res = AcousticSync.extractCurrentUtterance!(
      '2009年北科發生了巨大的變化',
      [
        { word: '2009年', start: 0.0, end: 0.55 },
        { word: '北科', start: 0.95, end: 1.25 }, // 0.40s pause >= 0.25s segTh
        { word: '發生了巨大的變化', start: 1.28, end: 2.1 },
      ],
      { maxLen: 14, segThSec: 0.25 }
    );
    expect(res.text).toBe('北科發生了巨大的變化');
    expect(res.words.map((w) => w.word).join('')).toBe('北科發生了巨大的變化');
  });

  it('1c. deduplicates repeated ASR frames, keeps bornAt prefix on interim growth, avoids over-splitting on is_final alone, and clears on silence', () => {
    expect(typeof AcousticSync.createAsrPhraseSegmenter).toBe('function');
    const seg = AcousticSync.createAsrPhraseSegmenter!({ maxLen: 14, silenceClearMs: 2000 });

    // Initial interim
    const f1 = seg.ingest({ text: '北科', isFinal: false, receivedAtMs: 1000 });
    expect(f1.kind).toBe('replace');
    expect(f1.text).toBe('北科');

    // Duplicate identical interim -> noop (must NOT duplicate or re-animate)
    const fDup = seg.ingest({ text: '北科', isFinal: false, receivedAtMs: 1100 });
    expect(fDup.kind).toBe('noop');

    // Progressive interim growth -> preserves prefix length 2 ('北科') so bornAt stays frozen
    const f2 = seg.ingest({ text: '北科發生了', isFinal: false, receivedAtMs: 1300 });
    expect(f2.kind).toBe('grow');
    expect(f2.text).toBe('北科發生了');
    expect(f2.preservedPrefixLen).toBe(2);

    // Chunk final WITHOUT speech_final -> does NOT mark utteranceEnded prematurely
    const f3 = seg.ingest({
      text: '北科發生了',
      isFinal: true,
      isChunkFinal: true,
      speechFinal: false,
      receivedAtMs: 1500,
    });
    expect(f3.utteranceEnded).toBe(false);

    // Duplicate finalized frame -> noop
    const f3Dup = seg.ingest({
      text: '北科發生了',
      isFinal: true,
      isChunkFinal: true,
      speechFinal: false,
      receivedAtMs: 1550,
    });
    expect(f3Dup.kind).toBe('noop');

    // Speech final -> marks clean utterance end
    const f4 = seg.ingest({
      text: '北科發生了巨大的變化',
      isFinal: true,
      isChunkFinal: true,
      speechFinal: true,
      receivedAtMs: 1900,
    });
    expect(f4.utteranceEnded).toBe(true);
    expect(f4.text).toBe('北科發生了巨大的變化');

    // Next sentence cleanly replaces previous sentence (never glues onto old sentence)
    const f5 = seg.ingest({
      text: '現在完全不一樣',
      isFinal: false,
      receivedAtMs: 2400,
    });
    expect(f5.kind).toBe('replace');
    expect(f5.text).toBe('現在完全不一樣');
    expect(f5.preservedPrefixLen).toBe(0);

    // Silence timeout clears stale subtitle after >= 2000ms of inactivity
    expect(seg.shouldClearForSilence(3500)).toBe(false);
    expect(seg.shouldClearForSilence(4500)).toBe(true);
  });

  it('1d. extracts only the active YouTube CC line instead of gluing two rolling CC lines together', () => {
    expect(typeof MatsCaptionCore.extractActiveCcLine).toBe('function');
    // Rolling 2-line YouTube auto-caption: top is finished previous line, bottom is current line
    expect(MatsCaptionCore.extractActiveCcLine!(['2009年', '北科發生了巨大的變化'], 14)).toBe(
      '北科發生了巨大的變化'
    );
    // Punctuated clause takes latest sentence only
    expect(MatsCaptionCore.extractActiveCcLine!(['前面講完了。這是最新一句'], 14)).toBe(
      '這是最新一句'
    );
  });

  it('2. removes per-character vertical entrance bounce (enterY === 0) while preserving pure opacity fade-in and pitch yOff', () => {
    const cfg = cloneDefaultConfig();
    const charStates = [
      {
        ch: '穩',
        idx: 0,
        bornAt: 1000,
        sizeMul: 1.0,
        sx: 1.0,
        weight: 600,
        yOff: 0, // pitch=0 -> MUST NOT have any vertical bounce during entrance
        rot: 0,
        alpha: 1,
        blur: 0,
        fx: 'none' as const,
        fxAmt: 0,
      },
    ];

    const early = createTrackingCanvasCtx();
    renderSubtitleFrame({
      ctx: early.ctx as unknown as CanvasRenderingContext2D,
      width: 960,
      height: 220,
      dpr: 1,
      charStates,
      now: 1030, // 30ms into entrance
      spikeEnv: { active: false, amplitude: 0 },
      dramaMode: 'demo',
      config: cfg,
    });

    const settled = createTrackingCanvasCtx();
    renderSubtitleFrame({
      ctx: settled.ctx as unknown as CanvasRenderingContext2D,
      width: 960,
      height: 220,
      dpr: 1,
      charStates,
      now: 2500, // fully settled
      spikeEnv: { active: false, amplitude: 0 },
      dramaMode: 'demo',
      config: cfg,
    });

    // Zero vertical entrance jump/drop
    expect(early.translates[0][1]).toBe(settled.translates[0][1]);
    // Pure opacity fade-in progresses upward to full alpha
    expect(early.alphas[0]).toBeLessThan(settled.alphas[0]);
    expect(settled.alphas[0]).toBeCloseTo(1, 2);
  });

  it('3. exposes configurable animation.minBurstRms & raised triggerThreshold and passes 4 audio scenarios (tutorial, dialog, music, scream)', () => {
    const def = cloneDefaultConfig();
    expect(def.animation.triggerThreshold).toBeGreaterThanOrEqual(1.8);
    expect(def.animation.minBurstRms).toBeCloseTo(0.16, 2);
    expect(FIELD_BOUNDS['animation.minBurstRms']).toBeDefined();

    const clamped = sanitizeConfig({ animation: { minBurstRms: 99 } });
    expect(clamped.animation.minBurstRms).toBeLessThanOrEqual(0.45);

    const epoch = 10_000;
    const makeFrame = (text: string) => ({
      text,
      isFinal: true,
      receivedAtMs: epoch + 900,
      words: [{ word: text, start: 0.1, end: 0.5 }],
    });

    // Scenario A: Calm tutorial (quiet avgRms=0.03, mild stress peakRms=0.07 -> ratio=2.33, but below minBurstRms=0.16)
    const tutorialRing = AcousticSync.createAcousticRingBuffer(5000);
    tutorialRing.push(epoch + 250, 0.07, 0.15);
    const tutorialPlan = AcousticSync.buildAsrCharPlan(
      makeFrame('我們來看這題'),
      tutorialRing,
      0.03,
      {
        streamStartEpochMs: epoch,
        config: def,
      }
    );
    expect(tutorialPlan.filter((c) => c.fx === 'spiky')).toHaveLength(0);

    // Scenario B: Normal conversation (avgRms=0.08, peakRms=0.12 -> ratio=1.5)
    const dialogRing = AcousticSync.createAcousticRingBuffer(5000);
    dialogRing.push(epoch + 250, 0.12, 0.2);
    const dialogPlan = AcousticSync.buildAsrCharPlan(makeFrame('今天吃什麼'), dialogRing, 0.08, {
      streamStartEpochMs: epoch,
      config: def,
    });
    expect(dialogPlan.filter((c) => c.fx === 'spiky')).toHaveLength(0);

    // Scenario C: Steady loud background music (high avgRms=0.22, steady music+speech peakRms=0.27 -> ratio=1.23 < 1.85)
    const musicRing = AcousticSync.createAcousticRingBuffer(5000);
    musicRing.push(epoch + 250, 0.27, 0.35);
    const musicPlan = AcousticSync.buildAsrCharPlan(makeFrame('背景音樂很大'), musicRing, 0.22, {
      streamStartEpochMs: epoch,
      config: def,
    });
    expect(musicPlan.filter((c) => c.fx === 'spiky')).toHaveLength(0);

    // Scenario D: Intense screaming / mic clipping (avgRms=0.09, loud clip peakRms=0.30 -> ratio=3.33 >= 1.85 AND >= 0.16)
    const screamRing = AcousticSync.createAcousticRingBuffer(5000);
    screamRing.push(epoch + 250, 0.3, 0.4);
    const screamPlan = AcousticSync.buildAsrCharPlan(makeFrame('不要再說了'), screamRing, 0.09, {
      streamStartEpochMs: epoch,
      config: def,
    });
    expect(screamPlan.some((c) => c.fx === 'spiky')).toBe(true);

    // Designer customizability: lowering minBurstRms + triggerThreshold via config unlocks spiky on Scenario A
    const sensitiveCfg = sanitizeConfig({
      animation: { minBurstRms: 0.05, triggerThreshold: 1.4, sensitivity: 1.15 },
    });
    const customTutorialPlan = AcousticSync.buildAsrCharPlan(
      makeFrame('我們來看這題'),
      tutorialRing,
      0.03,
      { streamStartEpochMs: epoch, config: sensitiveCfg }
    );
    expect(customTutorialPlan.some((c) => c.fx === 'spiky')).toBe(true);
  });

  it('4. never smears current loudness onto unspoken future words or missing timestamp windows', () => {
    const def = cloneDefaultConfig();
    const epoch = 20_000;
    const ring = AcousticSync.createAcousticRingBuffer(5000);
    // Monotonic same-sentence timestamps (gaps < 0.25s), loud spike ONLY at +450ms (within 750ms recent window of +800ms):
    // - Word 0 ('一'): 0.35..0.55 -> matches loud spike at +450ms
    // - Word 1 ('二三'): 0.60..0.72 -> window [+520ms..+800ms] has NO samples -> MUST stay calm (no queryRecent smear)
    // - Word 2 ('四五'): 0.85..1.05 -> future unspoken word (> elapsed 0.72s) -> MUST NOT trigger early
    ring.push(epoch + 450, 0.32, 0.4);

    const plan = AcousticSync.buildAsrCharPlan(
      {
        text: '一二三四五',
        isFinal: true,
        receivedAtMs: epoch + 800,
        words: [
          { word: '一', start: 0.35, end: 0.55 },
          { word: '二三', start: 0.6, end: 0.72 },
          { word: '四五', start: 0.85, end: 1.05 },
        ],
      },
      ring,
      0.08,
      { streamStartEpochMs: epoch, config: def }
    );

    expect(plan).toHaveLength(5);
    expect(plan[0].fx).toBe('spiky'); // spoken loud word triggers
    expect(plan[1].fx).toBe('none'); // missing window stays calm (no recent smear)
    expect(plan[1].sx).toBe(1.0);
    expect(plan[2].fx).toBe('none');
    expect(plan[3].fx).toBe('none'); // future unspoken word stays calm
    expect(plan[3].sx).toBe(1.0);
    expect(plan[4].fx).toBe('none');
  });

  it('5. long-play durability: stays bounded over 1,200 acoustic samples and 300 ASR sentences with zero unbounded accumulation', () => {
    const ring = AcousticSync.createAcousticRingBuffer(5000);
    const seg = AcousticSync.createAsrPhraseSegmenter!({ maxLen: 14, silenceClearMs: 2000 });

    for (let i = 0; i < 1200; i++) {
      ring.push(i * 50, 0.06 + (i % 5) * 0.01, 0.2);
    }
    // 5000ms window at 50ms intervals -> at most ~101 samples retained
    expect(ring.size()).toBeLessThanOrEqual(105);

    for (let s = 0; s < 300; s++) {
      const out = seg.ingest({
        text: `第${s}句測試長播放字幕內容不會累積溢出`,
        isFinal: true,
        isChunkFinal: true,
        speechFinal: true,
        receivedAtMs: 60_000 + s * 1000,
      });
      expect(Array.from(out.text).length).toBeLessThanOrEqual(14);
    }
  });
});
