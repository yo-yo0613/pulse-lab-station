import { describe, expect, it } from 'vitest';
import { clampMats, computeMatsFramePhysics } from '../../src/core/matsPhysics';

describe('matsPhysics', () => {
  it('clamps values strictly within bounds', () => {
    expect(clampMats(-10, 0, 100)).toBe(0);
    expect(clampMats(150, 0, 100)).toBe(100);
    expect(clampMats(42, 0, 100)).toBe(42);
  });

  it('returns neutral resting physics when voice is inactive', () => {
    const p = computeMatsFramePhysics({
      smoothVolume: 0,
      pitchNormalized: 0.5,
      sustainedDuration: 0,
      isStaccato: false,
      isVoiceActive: false,
    });
    expect(p.weight).toBeGreaterThanOrEqual(300);
    expect(p.weight).toBeLessThanOrEqual(900);
    expect(p.scale).toBe(1.0);
    expect(p.scaleX).toBe(1.0);
    expect(p.yOffsetPx).toBe(0);
    expect(p.blurPx).toBe(0);
    expect(p.opacity).toBe(1.0);
    expect(p.jitterX).toBe(0);
    expect(p.jitterY).toBe(0);
    expect(p.isExplosion).toBe(false);
    expect(p.explosionIntensity).toBe(0);
  });

  it('triggers explosion when active voice exceeds threshold', () => {
    const p = computeMatsFramePhysics({
      smoothVolume: 92,
      pitchNormalized: 0.85,
      sustainedDuration: 0.1,
      isStaccato: false,
      isVoiceActive: true,
      deltaRms: 0.6,
      deltaF0: 0.5,
      jitter: 4.5,
      hnrDb: 9,
      explosionThreshold: 68,
    });
    expect(p.isExplosion).toBe(true);
    expect(p.explosionIntensity).toBeGreaterThan(0.2);
    expect(p.explosionIntensity).toBeLessThanOrEqual(1.0);
    expect(p.weight).toBe(900);
    expect(p.scale).toBeGreaterThan(1.0);
    expect(p.scale).toBeLessThanOrEqual(1.55);
    expect(p.yOffsetPx).toBeLessThan(0);
    expect(p.blurPx).toBeGreaterThan(0);
    expect(p.opacity).toBeLessThan(1.0);
    expect(p.jitterX).toBeGreaterThan(0);
    expect(p.jitterY).toBeGreaterThan(0);
  });

  it('compresses scaleX on staccato and stretches on sustained duration', () => {
    const staccato = computeMatsFramePhysics({
      smoothVolume: 50,
      pitchNormalized: 0.5,
      sustainedDuration: 1.5,
      isStaccato: true,
      isVoiceActive: true,
    });
    expect(staccato.scaleX).toBe(0.85);

    const sustained = computeMatsFramePhysics({
      smoothVolume: 50,
      pitchNormalized: 0.5,
      sustainedDuration: 2.0,
      isStaccato: false,
      isVoiceActive: true,
    });
    expect(sustained.scaleX).toBe(2.2);
  });

  it('clamps extreme volume and delta inputs within safe bounds', () => {
    const extreme = computeMatsFramePhysics({
      smoothVolume: 999,
      pitchNormalized: 5,
      sustainedDuration: 100,
      isStaccato: false,
      isVoiceActive: true,
      deltaRms: 50,
      deltaF0: -50,
      jitter: 50,
      hnrDb: -20,
    });
    expect(extreme.weight).toBe(900);
    expect(extreme.scale).toBe(1.5);
    expect(extreme.scaleX).toBe(2.2);
    expect(extreme.yOffsetPx).toBe(20);
    expect(extreme.blurPx).toBe(2.5);
    expect(extreme.opacity).toBeGreaterThanOrEqual(0.45);
    expect(extreme.jitterX).toBe(1.5);
    expect(extreme.jitterY).toBe(1.0);
    expect(extreme.explosionIntensity).toBe(1.0);
  });
});
