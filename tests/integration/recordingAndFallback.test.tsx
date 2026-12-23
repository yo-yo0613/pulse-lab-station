import { describe, expect, it } from 'vitest';
import { compareVoiceDTW } from '../../src/utils/audioDTW';
import { REF_PITCH_CURVE, REF_VOLUME_CURVE, SILENT_CURVE } from '../fixtures/audioCurves';

describe('Integration: Recording buffer -> DTW score gating', () => {
  it('never awards a fake positive score when user recorded silence (fallback tuner must not fake score)', () => {
    const emptyUserScore = compareVoiceDTW(
      SILENT_CURVE,
      SILENT_CURVE,
      REF_VOLUME_CURVE,
      REF_PITCH_CURVE
    );
    expect(emptyUserScore.overallScore).toBe(0);
    expect(emptyUserScore.rankTitle).toBe('靜音潛行者');
  });

  it('awards a non-zero score only when genuine voiced recording data exists', () => {
    const voiced = new Float32Array(REF_VOLUME_CURVE);
    const pitched = new Float32Array(REF_PITCH_CURVE);
    const score = compareVoiceDTW(voiced, pitched, REF_VOLUME_CURVE, REF_PITCH_CURVE);
    expect(score.overallScore).toBeGreaterThanOrEqual(90);
    expect(score.rank).toBe('SSS');
  });
});
