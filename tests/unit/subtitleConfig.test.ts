import { describe, expect, it } from 'vitest';
import SubtitleConfig from '../../extension/subtitleConfig.js';

function createMemoryStorage() {
  const store: Record<string, unknown> = {};
  return {
    store,
    get(defaults: Record<string, unknown>, cb: (res: Record<string, unknown>) => void) {
      const out: Record<string, unknown> = {};
      Object.keys(defaults).forEach((k) => {
        out[k] = k in store ? store[k] : defaults[k];
      });
      cb(out);
    },
    set(items: Record<string, unknown>, cb?: () => void) {
      Object.assign(store, items);
      if (cb) cb();
    },
  };
}

describe('extension/subtitleConfig.js', () => {
  it('preserves exact original default values (dynamic scale 100%, stroke 100%, audioOffset -80ms)', () => {
    const def = SubtitleConfig.cloneDefaultConfig();
    expect(def.schemaVersion).toBe(1);
    expect(def.typography.fontScalePct).toBe(100);
    expect(def.typography.color).toBe('#FFFFFF');
    expect(def.typography.letterSpacingPx).toBe(6);
    expect(def.typography.positionBottomPct).toBe(9);
    expect(def.typography.opacityPct).toBe(100);
    expect(def.stroke.enabled).toBe(true);
    expect(def.stroke.color).toBe('#000000');
    expect(def.stroke.widthScalePct).toBe(100);
    expect(def.shadow.enabled).toBe(true);
    expect(def.shadow.intensityPct).toBe(85);
    expect(def.shadow.blurPx).toBe(6);
    expect(def.shadow.offsetXPx).toBe(0);
    expect(def.shadow.offsetYPx).toBe(3);
    expect(def.animation.enabled).toBe(true);
    expect(def.animation.primaryEffect).toBe('auto');
    expect(def.animation.effects).toEqual({ spiky: true, ripple: true, bulge: true });
    expect(def.animation.durationMs).toBe(565);
    expect(def.animation.sensitivity).toBe(1.0);
    expect(def.animation.triggerThreshold).toBe(1.85);
    expect(def.animation.minBurstRms).toBe(0.16);
    expect(def.animation.audioOffsetMs).toBe(-80);
  });

  it('clamps out-of-range values and handles NaN/null/invalid inputs safely', () => {
    const sanitized = SubtitleConfig.sanitizeConfig({
      typography: {
        fontScalePct: 999,
        fontWeight: 540,
        color: '#abc',
        letterSpacingPx: -99,
        lineHeight: Number.NaN,
        positionBottomPct: 88,
        opacityPct: 5,
      },
      stroke: {
        enabled: false,
        color: 'not-a-color',
        widthScalePct: -30,
      },
      shadow: {
        intensityPct: 250,
        blurPx: 100,
        offsetXPx: -50,
        offsetYPx: 50,
      },
      animation: {
        primaryEffect: 'unknown-fx',
        speedPct: 10,
        durationMs: 5000,
        intensityPct: 500,
        scalePct: 50,
        sensitivity: 9,
        triggerThreshold: 0.2,
        audioOffsetMs: 9999,
      },
    });

    expect(sanitized.typography.fontScalePct).toBe(180);
    expect(sanitized.typography.fontWeight).toBe(500);
    expect(sanitized.typography.color).toBe('#AABBCC');
    expect(sanitized.typography.letterSpacingPx).toBe(-4);
    expect(sanitized.typography.lineHeight).toBe(1.25);
    expect(sanitized.typography.positionBottomPct).toBe(45);
    expect(sanitized.typography.opacityPct).toBe(20);
    expect(sanitized.stroke.enabled).toBe(false);
    expect(sanitized.stroke.color).toBe('#000000');
    expect(sanitized.stroke.widthScalePct).toBe(0);
    expect(sanitized.shadow.intensityPct).toBe(100);
    expect(sanitized.shadow.blurPx).toBe(24);
    expect(sanitized.shadow.offsetXPx).toBe(-16);
    expect(sanitized.shadow.offsetYPx).toBe(16);
    expect(sanitized.animation.primaryEffect).toBe('auto');
    expect(sanitized.animation.speedPct).toBe(30);
    expect(sanitized.animation.durationMs).toBe(1200);
    expect(sanitized.animation.intensityPct).toBe(200);
    expect(sanitized.animation.scalePct).toBe(100);
    expect(sanitized.animation.sensitivity).toBe(2.2);
    expect(sanitized.animation.triggerThreshold).toBe(1.05);
    expect(sanitized.animation.audioOffsetMs).toBe(500);
  });

  it('computes exact original ADSR timing at default 565ms and scales proportionally', () => {
    expect(SubtitleConfig.computeSpikeTiming(565)).toEqual({
      attackMs: 65,
      holdMs: 240,
      releaseMs: 260,
    });
    const doubled = SubtitleConfig.computeSpikeTiming(1130);
    expect(doubled.attackMs).toBe(130);
    expect(doubled.holdMs).toBe(480);
    expect(doubled.releaseMs).toBe(520);
  });

  it('persists and restores active config and presets via chrome.storage.local', async () => {
    const storage = createMemoryStorage();
    const custom = SubtitleConfig.sanitizeConfig({
      stroke: { widthScalePct: 45, color: '#111111' },
      animation: { audioOffsetMs: -40, sensitivity: 1.5 },
    });

    await SubtitleConfig.saveActiveConfig(storage, custom);
    const reloaded = await SubtitleConfig.loadActiveConfig(storage);
    expect(reloaded).toEqual(custom);

    const added = SubtitleConfig.upsertPreset([], '細黑框清爽版', custom);
    expect(added.ok).toBe(true);
    await SubtitleConfig.savePresets(storage, added.presets);
    const loadedPresets = await SubtitleConfig.loadPresets(storage);
    expect(loadedPresets).toHaveLength(1);
    expect(loadedPresets[0].name).toBe('細黑框清爽版');
    expect(loadedPresets[0].config.stroke.widthScalePct).toBe(45);

    const afterDelete = SubtitleConfig.deletePreset(loadedPresets, loadedPresets[0].id);
    expect(afterDelete).toHaveLength(0);
  });

  it('round-trips JSON export/import and rejects invalid JSON or unsupported versions', () => {
    const custom = SubtitleConfig.sanitizeConfig({
      typography: { fontScalePct: 120, color: '#FFEEAA' },
      stroke: { widthScalePct: 50 },
      animation: { audioOffsetMs: -120, triggerThreshold: 1.3 },
    });

    const json = SubtitleConfig.exportConfigJson(custom, '妤安簡報版');
    const imported = SubtitleConfig.importConfigJson(json);
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(imported.name).toBe('妤安簡報版');
      expect(imported.config).toEqual(custom);
    }

    expect(SubtitleConfig.importConfigJson('').ok).toBe(false);
    expect(SubtitleConfig.importConfigJson('{broken json').ok).toBe(false);
    expect(SubtitleConfig.importConfigJson('[]').ok).toBe(false);
    expect(
      SubtitleConfig.importConfigJson(JSON.stringify({ schemaVersion: 99, typography: {} })).ok
    ).toBe(false);
    expect(
      SubtitleConfig.importConfigJson(JSON.stringify({ format: 'wrong', typography: {} })).ok
    ).toBe(false);
    expect(SubtitleConfig.importConfigJson(JSON.stringify({ hello: 'world' })).ok).toBe(false);
  });

  it('exposes single-source-of-truth FIELD_BOUNDS for all 23 numeric fields and keeps defaults inside bounds', () => {
    const def = SubtitleConfig.cloneDefaultConfig();
    const paths = Object.keys(SubtitleConfig.FIELD_BOUNDS);
    expect(paths).toHaveLength(23);
    paths.forEach((p) => {
      const bound = SubtitleConfig.getBoundForPath(p);
      expect(bound).not.toBeNull();
      const [section, key] = p.split('.') as [keyof typeof def, string];
      const val = (def[section] as Record<string, number>)[key];
      expect(val).toBeGreaterThanOrEqual(bound.min);
      expect(val).toBeLessThanOrEqual(bound.max);
    });
    expect(SubtitleConfig.getBoundForPath('non.existent')).toBeNull();
  });

  it('survives preset save -> JSON export -> import -> browser restart persistence round-trip', async () => {
    const storage = createMemoryStorage();
    const designerConfig = SubtitleConfig.sanitizeConfig({
      typography: { fontScalePct: 110, positionBottomPct: 14 },
      stroke: { enabled: true, color: '#000000', widthScalePct: 50 },
      animation: { triggerThreshold: 1.6, audioOffsetMs: -80 },
    });

    const savedPreset = SubtitleConfig.upsertPreset([], '演唱會細黑框', designerConfig);
    expect(savedPreset.ok).toBe(true);
    await SubtitleConfig.savePresets(storage, savedPreset.presets);

    const exported = SubtitleConfig.exportConfigJson(
      savedPreset.preset.config,
      savedPreset.preset.name
    );
    const reimported = SubtitleConfig.importConfigJson(exported);
    expect(reimported.ok).toBe(true);
    if (reimported.ok) {
      await SubtitleConfig.saveActiveConfig(storage, reimported.config);
    }

    const afterRestartConfig = await SubtitleConfig.loadActiveConfig(storage);
    const afterRestartPresets = await SubtitleConfig.loadPresets(storage);
    expect(afterRestartConfig).toEqual(designerConfig);
    expect(afterRestartPresets).toHaveLength(1);
    expect(afterRestartPresets[0].name).toBe('演唱會細黑框');
  });
});
