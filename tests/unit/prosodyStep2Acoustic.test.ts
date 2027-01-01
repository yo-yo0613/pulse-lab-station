import { describe, expect, it } from 'vitest';
import '../../extension/asrAdapter.js';
import '../../extension/acousticSync.js';
import { cloneDefaultConfig } from '../../src/shared/subtitleConfig';

interface ProsodyFrameResult {
  rms: number;
  f0: number | null;
  confidence: number;
  voiced: boolean;
  hfRatio: number;
}

const AsrAdapter = (
  globalThis as unknown as {
    ShysAsrAdapter: {
      estimateRealtimeProsodyFrame?: (
        samples: Float32Array,
        sampleRate: number
      ) => ProsodyFrameResult;
    };
  }
).ShysAsrAdapter;

const AcousticSync = (
  globalThis as unknown as {
    ShysAcousticSync: {
      createAcousticRingBuffer: (maxDurationMs?: number) => {
        push: (
          tsMs: number,
          rms: number,
          highFreqRatio?: number,
          prosody?: { f0?: number | null; confidence?: number; voiced?: boolean }
        ) => void;
        getBaselineSemitone?: () => number | null;
        queryWindow: (
          startMs: number,
          endMs: number
        ) => {
          peakRms: number;
          avgRms: number;
          peakHighFreq: number;
          medianF0?: number | null;
          pitchRangeSemitones?: number;
          voicedRatio?: number;
          sampleCount: number;
        };
        reset: () => void;
      };
      buildAsrCharPlan: (
        frame: Record<string, unknown>,
        ringBuffer: unknown,
        avgRms: number,
        options?: Record<string, unknown>
      ) => Array<{
        ch: string;
        sizeMul: number;
        sx: number;
        yOff: number;
        ml?: number;
        alpha: number;
        blur: number;
        fx: string;
        stRel?: number;
        warpStrength?: number;
      }>;
    };
  }
).ShysAcousticSync;

function synthSine(freqHz: number, sampleRate: number, length: number, amp = 0.25): Float32Array {
  const buf = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    buf[i] = Math.sin((2 * Math.PI * freqHz * i) / sampleRate) * amp;
  }
  return buf;
}

function synthPseudoNoise(length: number, amp = 0.12): Float32Array {
  const buf = new Float32Array(length);
  let seed = 1337;
  for (let i = 0; i < length; i++) {
    seed = (seed * 16807) % 2147483647;
    buf[i] = ((seed / 2147483647) * 2 - 1) * amp;
  }
  return buf;
}

describe('Stage 3 TDD: Real-time F0 Pitch Detection & Spectral Features (offscreen / asrAdapter)', () => {
  it('1. accurately detects voiced male (150Hz) and female (260Hz) F0 with confidence >= 0.72 and low hfRatio', () => {
    expect(typeof AsrAdapter.estimateRealtimeProsodyFrame).toBe('function');

    const male = AsrAdapter.estimateRealtimeProsodyFrame!(synthSine(150, 16000, 1024, 0.25), 16000);
    expect(male.voiced).toBe(true);
    expect(male.f0).not.toBeNull();
    expect(male.f0!).toBeGreaterThan(145);
    expect(male.f0!).toBeLessThan(155);
    expect(male.confidence).toBeGreaterThanOrEqual(0.72);
    expect(male.hfRatio).toBeLessThan(0.2);

    const female = AsrAdapter.estimateRealtimeProsodyFrame!(
      synthSine(260, 16000, 1024, 0.25),
      16000
    );
    expect(female.voiced).toBe(true);
    expect(female.f0).not.toBeNull();
    expect(female.f0!).toBeGreaterThan(252);
    expect(female.f0!).toBeLessThan(268);
    expect(female.confidence).toBeGreaterThanOrEqual(0.72);
  });

  it('2. strictly rejects silence and unvoiced white noise (voiced=false, f0=null) and measures real high hfRatio for noise', () => {
    const silence = AsrAdapter.estimateRealtimeProsodyFrame!(new Float32Array(1024), 16000);
    expect(silence.voiced).toBe(false);
    expect(silence.f0).toBeNull();

    const noise = AsrAdapter.estimateRealtimeProsodyFrame!(synthPseudoNoise(1024, 0.08), 16000);
    expect(noise.voiced).toBe(false);
    expect(noise.f0).toBeNull();
    expect(noise.hfRatio).toBeGreaterThan(0.45);
  });
});

describe('Stage 3 TDD: Relative Pitch, Pitch Contour, Intra-word Warp, Relative Duration, Gap & Fadeout', () => {
  it('3. normalizes Relative Pitch across male (120Hz) and female (240Hz) speakers so +5.5st question tail yields matching stRel & yOff', () => {
    const cfg = cloneDefaultConfig();

    const runSpeaker = (baseHz: number) => {
      const ring = AcousticSync.createAcousticRingBuffer(10000);
      const epoch = 10000;
      // Establish 1.2s speaker baseline at baseHz
      for (let t = 0; t < 1200; t += 40) {
        ring.push(epoch + t, 0.08, 0.12, { f0: baseHz, confidence: 0.9, voiced: true });
      }
      // Tail rises +5.5 semitones (ratio 2^(5.5/12) ≈ 1.374)
      const highHz = baseHz * Math.pow(2, 5.5 / 12);
      for (let t = 1200; t < 1600; t += 40) {
        ring.push(epoch + t, 0.09, 0.14, { f0: highHz, confidence: 0.9, voiced: true });
      }

      const plan = AcousticSync.buildAsrCharPlan(
        {
          text: '我是接體員',
          isFinal: true,
          speechFinal: true,
          receivedAtMs: epoch + 1700,
          words: [
            { word: '我是', start: 0.4, end: 0.8 },
            { word: '接體', start: 0.8, end: 1.2 },
            { word: '員', start: 1.2, end: 1.55 },
          ],
        },
        ring,
        0.08,
        { streamStartEpochMs: epoch, audioOffsetMs: 0, config: cfg }
      );
      return plan[plan.length - 1];
    };

    const maleTail = runSpeaker(120);
    const femaleTail = runSpeaker(240);

    // Rising tail must lift upward (yOff < -5) with positive stRel (~+4..+6)
    expect(maleTail.stRel).toBeGreaterThan(3.5);
    expect(femaleTail.stRel).toBeGreaterThan(3.5);
    expect(Math.abs(maleTail.stRel! - femaleTail.stRel!)).toBeLessThan(0.8);
    expect(maleTail.yOff).toBeLessThan(-5);
    expect(femaleTail.yOff).toBeLessThan(-5);
  });

  it('4. maps intra-word pitch swing (150->240Hz) to real warpStrength > 0 while flat pitch stays warpStrength = 0', () => {
    const cfg = cloneDefaultConfig();
    const ring = AcousticSync.createAcousticRingBuffer(10000);
    const epoch = 20000;

    // Word 1 ("平淡"): steady 150Hz
    for (let t = 0; t < 400; t += 40) {
      ring.push(epoch + t, 0.08, 0.12, { f0: 150, confidence: 0.9, voiced: true });
    }
    // Word 2 ("激動"): wide pitch swing 150Hz -> 240Hz (~8.1 semitones)
    for (let t = 400; t < 800; t += 40) {
      const frac = (t - 400) / 360;
      ring.push(epoch + t, 0.1, 0.15, { f0: 150 + frac * 90, confidence: 0.9, voiced: true });
    }

    const plan = AcousticSync.buildAsrCharPlan(
      {
        text: '平淡激動',
        isFinal: true,
        speechFinal: true,
        receivedAtMs: epoch + 900,
        words: [
          { word: '平淡', start: 0.0, end: 0.38 },
          { word: '激動', start: 0.4, end: 0.78 },
        ],
      },
      ring,
      0.08,
      { streamStartEpochMs: epoch, audioOffsetMs: 0, config: cfg }
    );

    expect(plan[0].warpStrength).toBe(0);
    expect(plan[2].warpStrength).toBeGreaterThan(5);
  });

  it('5. adapts Relative Duration (dRel -> sx), Pause Gap (gap -> ml), Trailing Fadeout (ΔdB <= -4), and multi-condition Breathy Blur', () => {
    const cfg = cloneDefaultConfig();
    const ring = AcousticSync.createAcousticRingBuffer(10000);
    const epoch = 30000;

    // Word 1 ("你好"): normal voiced 0.00-0.30s (0.15s/char)
    for (let t = 0; t < 300; t += 30) {
      ring.push(epoch + t, 0.11, 0.12, { f0: 160, confidence: 0.9, voiced: true });
    }
    // Word 2 ("久"): elongated 0.50-0.88s (0.38s/char -> dRel > 2.0, plus 0.20s pause gap before it!)
    for (let t = 500; t < 880; t += 30) {
      ring.push(epoch + t, 0.1, 0.14, { f0: 165, confidence: 0.9, voiced: true });
    }
    // Word 3 ("喔"): breathy quiet fadeout 0.90-1.10s (ΔdB <= -4, unvoiced, high hfRatio > 0.55)
    for (let t = 900; t < 1100; t += 30) {
      ring.push(epoch + t, 0.045, 0.62, { f0: null, confidence: 0.2, voiced: false });
    }

    const plan = AcousticSync.buildAsrCharPlan(
      {
        text: '你好久喔',
        isFinal: true,
        speechFinal: true,
        receivedAtMs: epoch + 1200,
        words: [
          { word: '你好', start: 0.0, end: 0.3 },
          { word: '久', start: 0.5, end: 0.88 },
          { word: '喔', start: 0.9, end: 1.1 },
        ],
      },
      ring,
      0.09,
      { streamStartEpochMs: epoch, audioOffsetMs: 0, config: cfg }
    );

    const charJiu = plan[2]; // '久'
    const charWo = plan[3]; // '喔'

    // Pause gap 0.20s (< 0.25s segTh) -> forward margin ml > 0
    expect(charJiu.ml).toBeGreaterThan(8);
    // Relative duration dRel > 2.0 (even though 0.38s < old hardcoded 0.45s!) -> horizontal stretch sx > 1.25
    expect(charJiu.sx).toBeGreaterThan(1.25);
    // Quiet breathy fadeout -> blur > 0 and reduced alpha (< 0.85)
    expect(charWo.blur).toBeGreaterThan(0.3);
    expect(charWo.alpha).toBeLessThan(0.85);
    // Loud voiced word ('你') must NEVER trigger breathy blur
    expect(plan[0].blur).toBe(0);
  });
});
