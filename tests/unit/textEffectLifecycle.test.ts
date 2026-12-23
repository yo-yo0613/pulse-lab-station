import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TEXT_EFFECT_PRESET,
  evaluateEffectLifecycle,
  parseAndValidateTextEffect,
} from '../../src/core/textEffectSchema';
import effectPresets from '../fixtures/effectPresets.json';

describe('textEffectSchema', () => {
  it('validates all valid presets from fixture', () => {
    for (const raw of effectPresets.validPresets) {
      const res = parseAndValidateTextEffect(raw);
      expect(res.valid).toBe(true);
      expect(res.errors).toEqual([]);
      expect(res.preset?.id).toBe(raw.id);
    }
  });

  it('parses valid JSON strings and normalizes hex color', () => {
    const res = parseAndValidateTextEffect(
      JSON.stringify({
        id: 'json-str',
        label: 'JSON 字串',
        type: 'vibrato',
        accentColor: '#f5a623',
      })
    );
    expect(res.valid).toBe(true);
    expect(res.preset?.accentColor).toBe('#F5A623');
    expect(res.preset?.threshold).toBe(DEFAULT_TEXT_EFFECT_PRESET.threshold);
  });

  it('rejects all invalid presets from fixture without throwing', () => {
    for (const raw of effectPresets.invalidPresets) {
      const res = parseAndValidateTextEffect(raw);
      expect(res.valid).toBe(false);
      expect(res.preset).toBeNull();
      expect(res.errors.length).toBeGreaterThan(0);
    }
  });

  it('rejects non-finite threshold and clamps out-of-range optional fields', () => {
    const badThreshold = parseAndValidateTextEffect({
      id: 'nan-th',
      label: 'NaN',
      type: 'scale',
      threshold: Number.NaN,
    });
    expect(badThreshold.valid).toBe(false);

    const clamped = parseAndValidateTextEffect({
      id: 'clamped',
      label: 'Clamped',
      type: 'liquidWarp',
      threshold: 250,
      maxScale: 9.0,
      displacementScale: 99,
      intensity: -2,
      accentColor: 'not-a-color',
    });
    expect(clamped.valid).toBe(true);
    expect(clamped.preset?.threshold).toBe(100);
    expect(clamped.preset?.maxScale).toBe(1.6);
    expect(clamped.preset?.displacementScale).toBe(14);
    expect(clamped.preset?.intensity).toBe(0);
    expect(clamped.preset?.accentColor).toBe(DEFAULT_TEXT_EFFECT_PRESET.accentColor);
  });

  it('evaluates full ADSR lifecycle: idle -> attack -> hold -> release -> idle', () => {
    const timing = { attackMs: 100, holdMs: 200, releaseMs: 200 };

    expect(evaluateEffectLifecycle(null, 500, timing)).toEqual({
      phase: 'idle',
      progress: 0,
      isActive: false,
    });

    const attack = evaluateEffectLifecycle(1000, 1050, timing);
    expect(attack.phase).toBe('attack');
    expect(attack.isActive).toBe(true);
    expect(attack.progress).toBeGreaterThan(0);
    expect(attack.progress).toBeLessThan(1);

    const hold = evaluateEffectLifecycle(1000, 1200, timing);
    expect(hold.phase).toBe('hold');
    expect(hold.isActive).toBe(true);
    expect(hold.progress).toBe(1);

    const release = evaluateEffectLifecycle(1000, 1400, timing);
    expect(release.phase).toBe('release');
    expect(release.isActive).toBe(true);
    expect(release.progress).toBeGreaterThan(0);
    expect(release.progress).toBeLessThan(1);

    const done = evaluateEffectLifecycle(1000, 1500, timing);
    expect(done.phase).toBe('idle');
    expect(done.isActive).toBe(false);
    expect(done.progress).toBe(0);
  });
});
