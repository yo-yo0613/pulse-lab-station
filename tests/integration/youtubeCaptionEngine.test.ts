import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';

const coreCode = readFileSync(resolve(process.cwd(), 'extension/matsCaptionCore.js'), 'utf8');
const sandbox: {
  globalThis: Record<string, unknown>;
  module: { exports: Record<string, unknown> };
} = {
  globalThis: {},
  module: { exports: {} },
};
vm.runInNewContext(coreCode, sandbox);
const MatsCaptionCore = (sandbox.globalThis.MatsCaptionCore || sandbox.module.exports) as {
  clamp: (val: number, min: number, max: number) => number;
  createSelfNormalizer: (maxSamples?: number) => {
    push: (rms: number) => void;
    getAverage: () => number;
    getSampleCount: () => number;
    reset: () => void;
  };
  diffCaptionUpdate: (
    prevText: string,
    nextText: string,
    maxLength?: number
  ) => { kind: 'clear' | 'noop' | 'append' | 'replace'; text: string; appended: string };
  evaluateSpikeEnvelope: (
    triggeredAtMs: number | null,
    nowMs: number,
    timing?: { attackMs?: number; holdMs?: number; releaseMs?: number }
  ) => { active: boolean; phase: 'idle' | 'attack' | 'hold' | 'release'; amplitude: number };
  computeCharStyle: (
    ratio: number,
    normRel: number,
    isFocalPeak: boolean
  ) => { yOff: number; scale: number; weight: number };
};

describe('Integration: YouTube extension MatsCaptionCore', () => {
  it('excludes silence from self-normalizer window and resets cleanly', () => {
    const norm = MatsCaptionCore.createSelfNormalizer(30);
    for (let i = 0; i < 20; i++) norm.push(0.005); // silent breaths ignored
    expect(norm.getSampleCount()).toBe(0);
    expect(norm.getAverage()).toBe(0.06); // cold-start fallback

    for (let i = 0; i < 20; i++) norm.push(0.12);
    expect(norm.getSampleCount()).toBe(20);
    expect(norm.getAverage()).toBeCloseTo(0.12, 3);

    norm.reset();
    expect(norm.getSampleCount()).toBe(0);
  });

  it('distinguishes append vs replace vs clear for auto-CC lines', () => {
    expect(MatsCaptionCore.diffCaptionUpdate('你今天', '你今天好嗎')).toEqual({
      kind: 'append',
      text: '你今天好嗎',
      appended: '好嗎',
    });
    expect(MatsCaptionCore.diffCaptionUpdate('你今天', '你今天')).toEqual({
      kind: 'noop',
      text: '你今天',
      appended: '',
    });
    expect(MatsCaptionCore.diffCaptionUpdate('你今天', '換句話說')).toEqual({
      kind: 'replace',
      text: '換句話說',
      appended: '',
    });
    expect(MatsCaptionCore.diffCaptionUpdate('你今天', '')).toEqual({
      kind: 'clear',
      text: '',
      appended: '',
    });
  });

  it('keeps explosion ADSR envelope active across single-frame volume drops until full release', () => {
    const timing = { attackMs: 70, holdMs: 200, releaseMs: 240 };
    expect(MatsCaptionCore.evaluateSpikeEnvelope(1000, 1035, timing).phase).toBe('attack');
    expect(MatsCaptionCore.evaluateSpikeEnvelope(1000, 1150, timing).phase).toBe('hold');
    const rel = MatsCaptionCore.evaluateSpikeEnvelope(1000, 1380, timing);
    expect(rel.phase).toBe('release');
    expect(rel.active).toBe(true);
    expect(MatsCaptionCore.evaluateSpikeEnvelope(1000, 1520, timing)).toEqual({
      active: false,
      phase: 'idle',
      amplitude: 0,
    });
  });

  it('caps focal peak scale to avoid overlapping adjacent Traditional Chinese characters', () => {
    const peak = MatsCaptionCore.computeCharStyle(1.8, 100, true);
    expect(peak.scale).toBeLessThanOrEqual(1.24);
    expect(peak.scale).toBeGreaterThanOrEqual(1.12);
    expect(peak.weight).toBe(900);
  });
});
