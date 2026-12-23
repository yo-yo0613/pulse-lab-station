import { describe, expect, it } from 'vitest';
import { PROMPT_SCENARIOS } from '../../src/config/speakScenarios';
import { resolveScenarioCharIndex } from '../../src/components/PromptVideoView';

describe('PROMPT_SCENARIOS timeline & KTV helper', () => {
  it('ensures every scenario has valid imitate bounds and non-empty line', () => {
    expect(PROMPT_SCENARIOS.length).toBeGreaterThanOrEqual(5);
    for (const sc of PROMPT_SCENARIOS) {
      expect(sc.id).toBeTruthy();
      expect(sc.line.trim().length).toBeGreaterThan(0);
      expect(sc.imitateStartSec).toBeGreaterThanOrEqual(0);
      expect(sc.imitateEndSec).toBeGreaterThan(sc.imitateStartSec);
    }
  });

  it('ensures scriptCues (when present) have monotonic valid intervals', () => {
    for (const sc of PROMPT_SCENARIOS) {
      if (!sc.scriptCues || sc.scriptCues.length === 0) continue;
      for (let i = 0; i < sc.scriptCues.length; i++) {
        const cue = sc.scriptCues[i];
        expect(cue.startSec).toBeGreaterThanOrEqual(0);
        expect(cue.endSec).toBeGreaterThan(cue.startSec);
        expect(cue.text.trim().length).toBeGreaterThan(0);
        if (i > 0) {
          expect(cue.startSec).toBeGreaterThanOrEqual(sc.scriptCues[i - 1].startSec);
        }
      }
    }
  });

  it('resolves KTV char index monotonically within scenario timings', () => {
    const sc = PROMPT_SCENARIOS[0];
    const lineLen = Array.from(sc.line).length;
    const beforeStart = resolveScenarioCharIndex(sc, 0, 0);
    expect(beforeStart).toBeGreaterThanOrEqual(-1);

    const mid = resolveScenarioCharIndex(sc, (sc.imitateStartSec + sc.imitateEndSec) / 2, 0.5);
    expect(mid).toBeGreaterThanOrEqual(-1);
    expect(mid).toBeLessThanOrEqual(lineLen);

    const end = resolveScenarioCharIndex(sc, sc.imitateEndSec + 10, 1);
    expect(end).toBeGreaterThanOrEqual(0);
  });
});
