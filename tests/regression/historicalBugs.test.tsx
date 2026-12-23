import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { compareVoiceDTW } from '../../src/utils/audioDTW';
import { REF_PITCH_CURVE, REF_VOLUME_CURVE, SILENT_CURVE } from '../fixtures/audioCurves';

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
  evaluateSpikeEnvelope: (
    triggeredAtMs: number | null,
    nowMs: number,
    timing?: { attackMs?: number; holdMs?: number; releaseMs?: number }
  ) => { active: boolean; phase: string; amplitude: number };
  computeCharStyle: (
    ratio: number,
    normRel: number,
    isFocalPeak: boolean
  ) => { yOff: number; scale: number; weight: number };
};

describe('Regression: Historical SHYS bugs', () => {
  it('REG-01: Silent all-zero audio must return 0%, never ~37% fake fallback score', () => {
    const res = compareVoiceDTW(SILENT_CURVE, SILENT_CURVE, REF_VOLUME_CURVE, REF_PITCH_CURVE);
    expect(res.overallScore).toBe(0);
    expect(res.overallScore).not.toBe(37);
  });

  it('REG-02: YouTube explosion envelope must NOT cut off mid-animation on next quiet frame', () => {
    const start = 5000;
    const timing = { attackMs: 70, holdMs: 200, releaseMs: 240 };
    // Simulate quiet frame 16ms after trigger: envelope must still be active in attack phase
    const frame2 = MatsCaptionCore.evaluateSpikeEnvelope(start, start + 16, timing);
    expect(frame2.active).toBe(true);
    expect(frame2.amplitude).toBeGreaterThan(0);

    // Simulate frame 180ms later: must still be active in hold phase at full amplitude
    const frameHold = MatsCaptionCore.evaluateSpikeEnvelope(start, start + 180, timing);
    expect(frameHold.active).toBe(true);
    expect(frameHold.amplitude).toBe(1);
  });

  it('REG-03: YouTube focal peak scale must stay <= 1.24 so adjacent Chinese glyphs do not collide', () => {
    const style = MatsCaptionCore.computeCharStyle(3.0, 200, true);
    expect(style.scale).toBeLessThanOrEqual(1.24);
  });
});
