import { describe, expect, it } from 'vitest';
import { compareVoiceDTW } from '../../src/utils/audioDTW';
import {
  NAN_INF_PITCH,
  NAN_INF_VOLUME,
  REF_PITCH_CURVE,
  REF_VOLUME_CURVE,
  SHORT_CURVE,
  SILENT_CURVE,
  STRONG_VOICE_PITCH,
  STRONG_VOICE_VOLUME,
  SUB_NOISE_CURVE,
} from '../fixtures/audioCurves';

describe('audioDTW.compareVoiceDTW', () => {
  it('returns high score and SSS rank for a matching voiced curve', () => {
    const res = compareVoiceDTW(
      STRONG_VOICE_VOLUME,
      STRONG_VOICE_PITCH,
      REF_VOLUME_CURVE,
      REF_PITCH_CURVE
    );
    expect(res.overallScore).toBeGreaterThanOrEqual(80);
    expect(res.volumeScore).toBeGreaterThanOrEqual(80);
    expect(res.pitchScore).toBeGreaterThanOrEqual(80);
    expect(['SSS', 'SS', 'S']).toContain(res.rank);
    expect(res.alignedPathLength).toBe(64);
  });

  it('returns 0% for completely silent (all-zero) input', () => {
    const res = compareVoiceDTW(SILENT_CURVE, SILENT_CURVE, REF_VOLUME_CURVE, REF_PITCH_CURVE);
    expect(res.overallScore).toBe(0);
    expect(res.volumeScore).toBe(0);
    expect(res.pitchScore).toBe(0);
    expect(res.rank).toBe('A');
    expect(res.rankTitle).toBe('靜音潛行者');
    expect(res.alignedPathLength).toBe(0);
  });

  it('returns 0% for sub-noise floor input below peak threshold', () => {
    const res = compareVoiceDTW(
      SUB_NOISE_CURVE,
      SUB_NOISE_CURVE,
      REF_VOLUME_CURVE,
      REF_PITCH_CURVE
    );
    expect(res.overallScore).toBe(0);
    expect(res.alignedPathLength).toBe(0);
  });

  it('returns 0% for short recordings (< 15 samples)', () => {
    const res = compareVoiceDTW(SHORT_CURVE, SHORT_CURVE, REF_VOLUME_CURVE, REF_PITCH_CURVE);
    expect(res.overallScore).toBe(0);
    expect(res.alignedPathLength).toBe(0);
  });

  it('sanitizes NaN and Infinity values without producing NaN scores', () => {
    const res = compareVoiceDTW(NAN_INF_VOLUME, NAN_INF_PITCH, REF_VOLUME_CURVE, REF_PITCH_CURVE);
    expect(Number.isFinite(res.overallScore)).toBe(true);
    expect(Number.isFinite(res.volumeScore)).toBe(true);
    expect(Number.isFinite(res.pitchScore)).toBe(true);
    expect(res.overallScore).toBeGreaterThanOrEqual(0);
    expect(res.overallScore).toBeLessThanOrEqual(100);
  });

  it('returns 0% safely when reference curves are empty', () => {
    const res = compareVoiceDTW(STRONG_VOICE_VOLUME, STRONG_VOICE_PITCH, [], []);
    expect(res.overallScore).toBe(0);
    expect(res.comment).toContain('缺少參考聲波曲線');
  });

  it('assigns expected rank tiers across low, mid, and high match curves', () => {
    const identical = compareVoiceDTW(
      REF_VOLUME_CURVE,
      REF_PITCH_CURVE,
      REF_VOLUME_CURVE,
      REF_PITCH_CURVE
    );
    expect(identical.rank).toBe('SSS');

    const flatVoiced = new Float32Array(64).fill(50);
    const flatPitch = new Float32Array(64).fill(0.1);
    const mismatched = compareVoiceDTW(flatVoiced, flatPitch, REF_VOLUME_CURVE, REF_PITCH_CURVE);
    expect(mismatched.overallScore).toBeGreaterThan(0);
    expect(mismatched.overallScore).toBeLessThan(identical.overallScore);
    expect(['A', 'S']).toContain(mismatched.rank);
  });

  it('handles sparse voiced spikes below 8% voiced ratio as silence', () => {
    const mostlySilent = new Float32Array(100).fill(0);
    mostlySilent[10] = 80;
    mostlySilent[11] = 80;
    const res = compareVoiceDTW(mostlySilent, mostlySilent, REF_VOLUME_CURVE, REF_PITCH_CURVE);
    expect(res.overallScore).toBe(0);
  });
});
