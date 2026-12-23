import { describe, expect, it } from 'vitest';
import rawPlan from '../../src/config/shysParamsDefault.json';
import {
  computeCoordinatedLineStyles,
  parseShysParamPlan,
  SHYS_EVENT_LABELS,
  type ShysEventId,
} from '../../src/core/shysParamsEngine';

describe('shysParamsEngine (SHYS參數方案.json)', () => {
  it('parses the real team SHYS參數方案.json with 25 rules and coherence config', () => {
    const plan = parseShysParamPlan(rawPlan);
    expect(plan).not.toBeNull();
    expect(plan?.version).toBe(1);
    expect(plan?.rules.length).toBe(25);
    expect(plan?.coh.highlight).toBe(2);
    expect(plan?.coh.noOv).toBe(true);
    expect(plan?.chars.fx.length).toBe(40);
  });

  it('rejects malformed parameter objects cleanly without throwing', () => {
    expect(parseShysParamPlan(null)).toBeNull();
    expect(parseShysParamPlan({})).toBeNull();
    expect(parseShysParamPlan({ version: 1, rules: [], coh: {}, chars: {} })).toBeNull();
  });

  it('enforces coh.highlight maximum of 2 focal characters per line', () => {
    const plan = parseShysParamPlan(rawPlan)!;
    const styles = computeCoordinatedLineStyles('我們等一下要去設計館討論耶！', plan, 0.9, {
      intensity01: 0.9,
      eventOverride: 'explode',
    });
    const highlightCount = styles.filter((s) => s.isHighlight).length;
    expect(highlightCount).toBeLessThanOrEqual(plan.coh.highlight);
    expect(styles.every((s) => Number.isFinite(s.fontSizePx) && Number.isFinite(s.scaleX))).toBe(
      true
    );
  });

  it('supports all 14 event effects including kaiti, explode, echo, and fadeout', () => {
    const plan = parseShysParamPlan(rawPlan)!;
    const eventIds = Object.keys(SHYS_EVENT_LABELS) as ShysEventId[];
    expect(eventIds.length).toBe(14);

    for (const ev of eventIds) {
      const styles = computeCoordinatedLineStyles('測試文字', plan, 0.85, {
        eventOverride: ev,
        intensity01: 0.85,
        phaseTick: 0.5,
      });
      expect(styles.length).toBe(4);
      expect(styles.every((s) => s.appliedEvent === ev)).toBe(true);
      if (ev === 'kaiti') {
        expect(styles.every((s) => s.isKaiti)).toBe(true);
      }
      if (ev === 'echo') {
        expect(styles[0].textShadow).not.toBe('none');
      }
      if (ev === 'fadeout') {
        expect(styles[3].opacity).toBeLessThan(styles[0].opacity);
      }
    }
  });

  it('applies anti-overlap letter spacing when coh.noOv is enabled', () => {
    const plan = parseShysParamPlan(rawPlan)!;
    const styles = computeCoordinatedLineStyles('字距防撞', plan, 0.5);
    expect(styles.every((s) => s.letterSpacingPx >= 2)).toBe(true);
  });

  it('never blurs text in Normal resting mode (energy01 = 0, intensity01 = 0)', () => {
    const plan = parseShysParamPlan(rawPlan)!;
    const styles = computeCoordinatedLineStyles('你今天好嗎', plan, 0, {
      intensity01: 0,
      eventOverride: '',
    });
    expect(styles.every((s) => s.blurPx === 0)).toBe(true);
  });
});
