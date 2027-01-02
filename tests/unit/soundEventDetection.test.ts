import { describe, expect, it } from 'vitest';
import { cloneDefaultConfig } from '../../src/shared/subtitleConfig';
import { DEFAULT_COHERENCE, DEFAULT_RULES } from '../../src/shared/subtitleRules';
import '../../extension/soundEventDetector.js';

interface SoundEventMatch {
  type:
    'wind' | 'explosion' | 'collision' | 'clicking' | 'siren' | 'cheering' | 'buzzing' | 'rattling';
  ccText: string;
  label: string;
  source: 'ai-ast' | 'dsp-fallback';
  confidence: number;
  rawLabel: string;
  durationMs: number;
  detectedAtMs: number;
}

interface SoundEventCharState {
  ch: string;
  idx: number;
  locked?: boolean;
  bornAt?: number;
  sizeMul: number;
  sx: number;
  sy?: number;
  weight: number;
  yOff: number;
  txOff?: number;
  rot: number;
  skewDeg?: number;
  swayDeg?: number;
  splitOffsetPx?: number;
  explodeSpread?: number;
  shakePx?: number;
  vibPx?: number;
  echoPx?: number;
  keepMotion?: boolean;
  alpha: number;
  blur: number;
  fx: string;
  fxAmt: number;
}

const SoundDetector = (
  globalThis as unknown as {
    ShysSoundEventDetector?: {
      SOUND_EVENT_SPECS: Record<
        string,
        { id: string; ccText: string; label: string; durationMs: number; cooldownMs: number }
      >;
      mapAudioSetPredictionsToEvent: (
        predictions: Array<{ label: string; score: number }>,
        options?: { minScore?: number; nowMs?: number }
      ) => SoundEventMatch | null;
      classifySoundEventDsp: (
        samples: Float32Array,
        sampleRate: number,
        options?: { nowMs?: number; baselineRms?: number; prevSirenF0?: number | null }
      ) => SoundEventMatch | null;
      createSoundEventTracker: (options?: { defaultCooldownMs?: number }) => {
        ingest: (event: SoundEventMatch | null, nowMs?: number) => SoundEventMatch | null;
        getActiveEvent: (nowMs: number) => SoundEventMatch | null;
        getMetrics: () => {
          totalDetected: number;
          suppressedByCooldown: number;
          byType: Record<string, number>;
        };
        reset: () => void;
      };
      buildStandaloneSfxChars: (
        event: SoundEventMatch,
        nowMs: number,
        config?: unknown
      ) => SoundEventCharState[];
      applySoundEventToChars: (
        charStates: SoundEventCharState[],
        event: SoundEventMatch,
        nowMs: number,
        config?: unknown
      ) => SoundEventCharState[];
    };
  }
).ShysSoundEventDetector;

function makeImpulseClick(sr = 16000, len = 4096): Float32Array {
  const buf = new Float32Array(len);
  // Sharp 4ms click spike at sample 1000 surrounded by near-silence
  for (let i = 0; i < 64; i++) {
    buf[1000 + i] = Math.exp(-i / 10) * Math.sin(i * 1.1) * 0.92;
  }
  return buf;
}

function makeExplosionBurst(sr = 16000, len = 8192): Float32Array {
  const buf = new Float32Array(len);
  let seed = 42;
  for (let i = 400; i < 5200; i++) {
    seed = (seed * 16807) % 2147483647;
    const env = Math.exp(-(i - 400) / 1800);
    // Low-frequency rumble + broadband blast
    buf[i] =
      (Math.sin((2 * Math.PI * 65 * i) / sr) * 0.65 + ((seed / 2147483647) * 2 - 1) * 0.35) *
      env *
      0.95;
  }
  return buf;
}

function makeSirenSweep(sr = 16000, len = 16000): Float32Array {
  const buf = new Float32Array(len);
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const freq = 820 + 280 * Math.sin(2 * Math.PI * 1.5 * t);
    phase += (2 * Math.PI * freq) / sr;
    buf[i] = Math.sin(phase) * 0.32;
  }
  return buf;
}

function makeWindNoise(len = 16000): Float32Array {
  const buf = new Float32Array(len);
  let seed = 99;
  let lp = 0;
  for (let i = 0; i < len; i++) {
    seed = (seed * 16807) % 2147483647;
    const white = (seed / 2147483647) * 2 - 1;
    // Soft low-passed whooshing air noise (moderate RMS, smooth envelope)
    lp = lp * 0.72 + white * 0.28;
    buf[i] = lp * 0.22;
  }
  return buf;
}

describe('TDD (v1.4.0): AI Audio Event Detection (AudioSet 527-Class Mapping + DSP Fallback)', () => {
  it('1. maps all 8 required AudioSet sound categories to exact SHYS CC labels and ignores pure Speech/Music/Silence', () => {
    expect(SoundDetector).toBeDefined();

    const cases: Array<{ label: string; expectedType: string; expectedCc: string }> = [
      { label: 'Wind', expectedType: 'wind', expectedCc: '【風聲】' },
      { label: 'Explosion', expectedType: 'explosion', expectedCc: '【爆裂聲】' },
      { label: 'Smash, crash', expectedType: 'collision', expectedCc: '【撞擊聲】' },
      { label: 'Camera', expectedType: 'clicking', expectedCc: '【咔嚓聲】' },
      { label: 'Ambulance (siren)', expectedType: 'siren', expectedCc: '【警笛聲】' },
      { label: 'Cheering', expectedType: 'cheering', expectedCc: '【歡呼聲】' },
      { label: 'Bee, wasp, etc.', expectedType: 'buzzing', expectedCc: '【嗡嗡聲】' },
      { label: 'Rattle', expectedType: 'rattling', expectedCc: '【搖晃聲】' },
    ];

    for (const c of cases) {
      const match = SoundDetector!.mapAudioSetPredictionsToEvent(
        [
          { label: 'Speech', score: 0.4 },
          { label: c.label, score: 0.42 },
        ],
        { minScore: 0.22, nowMs: 1000 }
      );
      expect(match).not.toBeNull();
      expect(match!.type).toBe(c.expectedType);
      expect(match!.ccText).toBe(c.expectedCc);
      expect(match!.source).toBe('ai-ast');
    }

    // Pure speech, music, or silence must NOT trigger false SFX subtitles
    expect(
      SoundDetector!.mapAudioSetPredictionsToEvent(
        [
          { label: 'Speech', score: 0.91 },
          { label: 'Music', score: 0.55 },
          { label: 'Silence', score: 0.1 },
        ],
        { minScore: 0.22, nowMs: 1000 }
      )
    ).toBeNull();

    // Strong dominant speech (>0.82) suppresses weak borderline SFX noise (<0.26)
    expect(
      SoundDetector!.mapAudioSetPredictionsToEvent(
        [
          { label: 'Speech', score: 0.88 },
          { label: 'Wind', score: 0.23 },
        ],
        { minScore: 0.22, nowMs: 1000 }
      )
    ).toBeNull();
  });

  it('2. DSP zero-latency fallback detects sharp clicks, explosive blasts, siren FM sweeps, and wind while ignoring silence', () => {
    const silence = SoundDetector!.classifySoundEventDsp(new Float32Array(8192), 16000, {
      nowMs: 1000,
    });
    expect(silence).toBeNull();

    const click = SoundDetector!.classifySoundEventDsp(makeImpulseClick(), 16000, {
      nowMs: 2000,
      baselineRms: 0.04,
    });
    expect(click).not.toBeNull();
    expect(click!.type).toBe('clicking');
    expect(click!.ccText).toBe('【咔嚓聲】');

    const blast = SoundDetector!.classifySoundEventDsp(makeExplosionBurst(), 16000, {
      nowMs: 3000,
      baselineRms: 0.05,
    });
    expect(blast).not.toBeNull();
    expect(['explosion', 'collision']).toContain(blast!.type);

    const siren = SoundDetector!.classifySoundEventDsp(makeSirenSweep(), 16000, {
      nowMs: 4000,
      baselineRms: 0.06,
    });
    expect(siren).not.toBeNull();
    expect(siren!.type).toBe('siren');
    expect(siren!.ccText).toBe('【警笛聲】');

    const wind = SoundDetector!.classifySoundEventDsp(makeWindNoise(), 16000, {
      nowMs: 5000,
      baselineRms: 0.05,
    });
    expect(wind).not.toBeNull();
    expect(wind!.type).toBe('wind');
    expect(wind!.ccText).toBe('【風聲】');
  });

  it('3. enforces cooldown / debounce in tracker and tracks active TTL expiration cleanly', () => {
    const tracker = SoundDetector!.createSoundEventTracker({ defaultCooldownMs: 1500 });
    const ev1: SoundEventMatch = {
      type: 'collision',
      ccText: '【撞擊聲】',
      label: '撞擊聲',
      source: 'ai-ast',
      confidence: 0.65,
      rawLabel: 'Smash, crash',
      durationMs: 1400,
      detectedAtMs: 1000,
    };

    expect(tracker.ingest(ev1, 1000)).not.toBeNull();
    // Same event repeated 400ms later -> suppressed by cooldown
    expect(tracker.ingest({ ...ev1, detectedAtMs: 1400 }, 1400)).toBeNull();
    expect(tracker.getMetrics().suppressedByCooldown).toBe(1);

    // Active during durationMs, expires cleanly after 1000 + 1400 = 2400
    expect(tracker.getActiveEvent(2000)?.type).toBe('collision');
    expect(tracker.getActiveEvent(2600)).toBeNull();

    // After cooldown expires -> accepted again
    expect(tracker.ingest({ ...ev1, detectedAtMs: 2800 }, 2800)).not.toBeNull();
  });

  it('4. supports dual display mode: overlays SFX effects on active speech WITHOUT erasing text, and creates standalone 【SFX】 captions when silent', () => {
    const cfg = cloneDefaultConfig();
    const speechChars: SoundEventCharState[] = Array.from('快跑有車子').map((ch, idx) => ({
      ch,
      idx,
      sizeMul: 1,
      sx: 1,
      weight: 600,
      yOff: 0,
      rot: 0,
      alpha: 0.96,
      blur: 0,
      fx: 'none',
      fxAmt: 0,
    }));

    // Mode A: Active speech + Wind event -> text preserved, wind slant & drift applied
    const windEv: SoundEventMatch = {
      type: 'wind',
      ccText: '【風聲】',
      label: '風聲',
      source: 'ai-ast',
      confidence: 0.55,
      rawLabel: 'Wind',
      durationMs: 1600,
      detectedAtMs: 1000,
    };
    const overlaid = SoundDetector!.applySoundEventToChars(speechChars, windEv, 1000, cfg);
    expect(overlaid.map((c) => c.ch).join('')).toBe('快跑有車子');
    expect(Math.abs(overlaid[0].skewDeg || 0)).toBeGreaterThan(8);

    // Mode B: Nobody speaking -> standalone CC caption with dedicated effect for all 8 events
    const expectedEffects: Record<string, (chars: SoundEventCharState[]) => boolean> = {
      wind: (cs) => Math.abs(cs[1].skewDeg || 0) > 8 && cs[1].blur > 0,
      explosion: (cs) => cs[1].fx === 'spiky' && (cs[1].explodeSpread || 0) > 0,
      collision: (cs) => (cs[1].sy || 1) < 0.9 && cs[1].sx > 1.15 && (cs[1].shakePx || 0) > 0,
      clicking: (cs) => (cs[1].splitOffsetPx || 0) > 3,
      siren: (cs) => (cs[1].echoPx || 0) > 0 && Math.abs(cs[1].yOff - cs[2].yOff) > 4,
      cheering: (cs) => cs[1].sizeMul > 1.25 && (cs[1].shakePx || 0) > 0,
      buzzing: (cs) => (cs[1].vibPx || 0) > 3 && cs[1].fx === 'bulge',
      rattling: (cs) => Math.abs(cs[1].swayDeg || 0) > 5,
    };

    for (const [type, verify] of Object.entries(expectedEffects)) {
      const spec = SoundDetector!.SOUND_EVENT_SPECS[type];
      const ev: SoundEventMatch = {
        type: type as SoundEventMatch['type'],
        ccText: spec.ccText,
        label: spec.label,
        source: 'ai-ast',
        confidence: 0.72,
        rawLabel: type,
        durationMs: spec.durationMs,
        detectedAtMs: 2000,
      };
      const standalone = SoundDetector!.buildStandaloneSfxChars(ev, 2000, cfg);
      expect(standalone.map((c) => c.ch).join('')).toBe(spec.ccText);
      expect(verify(standalone)).toBe(true);
    }

    // Verify original 39 default parameters remain 100% untouched
    expect(DEFAULT_RULES).toHaveLength(25);
    expect(Object.keys(DEFAULT_COHERENCE)).toHaveLength(14);
    expect(DEFAULT_COHERENCE.tex).toBe(1.3);
    expect(DEFAULT_COHERENCE.upright).toBe(true);
  });
});
