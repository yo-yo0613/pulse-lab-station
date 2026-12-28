import { describe, expect, it } from 'vitest';
import '../../extension/acousticSync.js';

const AcousticSync = (
  globalThis as unknown as {
    ShysAcousticSync: {
      extractLatestPhrase: (text: string, maxLen?: number) => string;
      createAcousticRingBuffer: (maxDurationMs?: number) => {
        push: (tsMs: number, rms: number, highFreqRatio?: number) => void;
        queryWindow: (
          startMs: number,
          endMs: number
        ) => { peakRms: number; avgRms: number; peakHighFreq: number; sampleCount: number };
        queryRecent: (
          nowMs: number,
          lookbackMs?: number
        ) => { peakRms: number; avgRms: number; peakHighFreq: number; sampleCount: number };
        size: () => number;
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
          dramaMode?: 'demo' | 'balanced';
          streamStartEpochMs?: number;
        }
      ) => Array<{
        ch: string;
        sizeMul: number;
        sx: number;
        weight: number;
        fx: string;
      }>;
    };
  }
).ShysAcousticSync;

describe('Extension Phase 2: ShysAcousticSync (5s Ring Buffer + Two-Stage Timestamp Sync)', () => {
  it('stores 5s acoustic history, evicts stale samples, and queries peak window accurately', () => {
    const ring = AcousticSync.createAcousticRingBuffer(5000);
    ring.push(1000, 0.05, 0.1);
    ring.push(3000, 0.25, 0.6); // loud spike at t=3000ms
    ring.push(6500, 0.04, 0.1); // t=1000ms should be evicted (6500 - 5000 = 1500)

    expect(ring.size()).toBe(2);
    const spikeWin = ring.queryWindow(2800, 3200);
    expect(spikeWin.peakRms).toBeCloseTo(0.25, 4);
    expect(spikeWin.peakHighFreq).toBeCloseTo(0.6, 4);
    expect(spikeWin.sampleCount).toBe(1);

    const quietWin = ring.queryWindow(6200, 6600);
    expect(quietWin.peakRms).toBeCloseTo(0.04, 4);

    ring.reset();
    expect(ring.size()).toBe(0);
  });

  it('keeps interim captions calm (no spiky flicker) and triggers spiky on final peak words via timestamp lookup', () => {
    const ring = AcousticSync.createAcousticRingBuffer(5000);
    const epoch = 10_000;
    ring.push(epoch + 200, 0.03, 0.1); // quiet word 0..0.4s
    ring.push(epoch + 600, 0.22, 0.3); // shouted peak word 0.5..0.9s
    ring.push(epoch + 1200, 0.02, 0.1); // quiet by the time ASR result arrives

    const interimPlan = AcousticSync.buildAsrCharPlan(
      { text: '閉嘴', isFinal: false, receivedAtMs: epoch + 1200 },
      ring,
      0.06,
      { streamStartEpochMs: epoch, dramaMode: 'demo' }
    );
    expect(interimPlan.every((c) => c.fx === 'none')).toBe(true);

    const finalPlan = AcousticSync.buildAsrCharPlan(
      {
        text: '你閉嘴',
        isFinal: true,
        receivedAtMs: epoch + 1200,
        words: [
          { word: '你', start: 0.1, end: 0.3 },
          { word: '閉嘴', start: 0.5, end: 0.9 },
        ],
      },
      ring,
      0.06,
      { streamStartEpochMs: epoch, dramaMode: 'demo', sensitivity: 1.15 }
    );

    expect(finalPlan).toHaveLength(3);
    // Word '你' (0.1..0.3s) was quiet -> no spiky
    expect(finalPlan[0].fx).toBe('none');
    // Word '閉嘴' (0.5..0.9s) hit loud spike in ring buffer even though current time (+1.2s) is quiet!
    expect(finalPlan[1].fx).toBe('spiky');
    expect(finalPlan[1].weight).toBe(900);
    expect(finalPlan[2].fx).toBe('spiky');
  });

  it('splits long text into <=14-char SRT-style phrases and caps stretched/spiky focal chars', () => {
    expect(AcousticSync.extractLatestPhrase('影片出來之後，大家都在留言說我們來講一下！', 14)).toBe(
      '大家都在留言說我們來講一下'
    );
    expect(AcousticSync.extractLatestPhrase('第一句。第二句短的！', 14)).toBe('第二句短的');

    const ring = AcousticSync.createAcousticRingBuffer(5000);
    ring.push(5000, 0.2, 0.2);
    const plan = AcousticSync.buildAsrCharPlan(
      { text: '這是一段很長很長而且很大聲的測試句子', isFinal: true, receivedAtMs: 5100 },
      ring,
      0.06,
      { dramaMode: 'demo', sensitivity: 1.15 }
    );

    expect(plan.length).toBeLessThanOrEqual(14);
    const spikyCount = plan.filter((c) => c.fx === 'spiky').length;
    const stretchedCount = plan.filter((c) => c.sx > 1.2).length;
    expect(spikyCount).toBeLessThanOrEqual(2);
    expect(stretchedCount).toBeLessThanOrEqual(1);
  });
});
