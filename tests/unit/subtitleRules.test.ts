import { describe, expect, it } from 'vitest';
import {
  cloneDefaultCoherence,
  cloneDefaultRules,
  computeBaselineOffsetPx,
  computeNoOverlapAdvancePx,
  COORDINATION_REGISTRY,
  EFFECT_PRIORITY,
  findRuleById,
  MAPPING_RULE_REGISTRY,
  mapRuleValue,
  sanitizeCoherence,
  sanitizeRules,
  selectCharEffectsByBudget,
} from '../../src/shared/subtitleRules';
import WebConfig from '../../src/shared/subtitleConfig';
import ExtConfig from '../../extension/subtitleConfig.js';

describe('src/shared/subtitleRules.ts (Complete 25 Mapping + 14 Coordination Rules)', () => {
  it('registers all 25 mapping rules (11 acoustic + 14 event) and all 14 coordination fields with zero omissions', () => {
    expect(MAPPING_RULE_REGISTRY).toHaveLength(25);
    expect(MAPPING_RULE_REGISTRY.filter((r) => r.category === 'acoustic')).toHaveLength(11);
    expect(MAPPING_RULE_REGISTRY.filter((r) => r.category === 'event')).toHaveLength(14);
    expect(COORDINATION_REGISTRY).toHaveLength(14);
    expect(cloneDefaultRules()).toHaveLength(25);
    expect(Object.keys(cloneDefaultCoherence())).toHaveLength(14);
  });

  it('enforces exact effect priority (crack > warp > vib > shake > blur), overrides, and coh.budget cap', () => {
    expect(EFFECT_PRIORITY).toEqual(['crack', 'warp', 'vib', 'shake', 'blur']);

    const capped = selectCharEffectsByBudget(['blur', 'shake', 'crack', 'vib'], 2);
    expect(Array.from(capped)).toEqual(['crack', 'vib']);

    const withOverride = selectCharEffectsByBudget(['crack', 'warp', 'blur'], 2, { blur: 1 });
    expect(withOverride.has('blur')).toBe(true);
    expect(withOverride.has('crack')).toBe(true);
    expect(withOverride.size).toBe(2);
  });

  it('computes baseline alignment (base + bm) and anti-overlap width (noOv) deterministically', () => {
    expect(computeBaselineOffsetPx(70, 30, false, 0.8)).toBe(0);
    expect(computeBaselineOffsetPx(70, 30, true, 0.8)).toBeCloseTo(16, 4);

    const withNoOv = computeNoOverlapAdvancePx(40, 1.0, 'spiky', 6, true);
    const withoutNoOv = computeNoOverlapAdvancePx(40, 1.0, 'spiky', 6, false);
    expect(withNoOv).toBeGreaterThan(withoutNoOv);
  });

  it('sanitizes rules and coherence bounds cleanly and maps values within [outMin, outMax]', () => {
    const rules = sanitizeRules([
      { id: 'size', on: true, inMin: -10, inMax: 12, outMin: 30, outMax: 84 },
    ]);
    const sizeRule = findRuleById(rules, 'size');
    expect(sizeRule.outMin).toBe(30);
    expect(sizeRule.outMax).toBe(84);
    expect(mapRuleValue(-10, sizeRule)).toBe(30);
    expect(mapRuleValue(12, sizeRule)).toBe(84);

    const coh = sanitizeCoherence({ highlight: 99, budget: 0, smooth: -5, bm: 2 });
    expect(coh.highlight).toBe(6);
    expect(coh.budget).toBe(1);
    expect(coh.smooth).toBe(0);
    expect(coh.bm).toBe(1);
  });

  it('keeps single-field sync (space/off) and Web ESM <-> Extension IIFE parity for rules and coordination', () => {
    const raw = {
      typography: { letterSpacingPx: 10 },
      animation: { audioOffsetMs: -120 },
      rules: [{ id: 'size', on: true, outMin: 30, outMax: 84 }],
      coordination: { highlight: 3, upright: false, base: true, bm: 0.7, noOv: true, smooth: 0.5 },
    };
    const webCfg = WebConfig.sanitizeConfig(raw);
    const extCfg = ExtConfig.sanitizeConfig(raw);

    expect(webCfg.coordination.space).toBe(10);
    expect(webCfg.coordination.off).toBeCloseTo(-0.12, 3);
    expect(extCfg).toEqual(webCfg);
    expect(ExtConfig.MAPPING_RULE_REGISTRY).toEqual(WebConfig.MAPPING_RULE_REGISTRY);
    expect(ExtConfig.COORDINATION_REGISTRY).toEqual(WebConfig.COORDINATION_REGISTRY);
  });
});
