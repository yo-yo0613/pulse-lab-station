export interface MatsFrameInput {
  smoothVolume: number; // 0..100
  pitchNormalized: number; // 0..1
  sustainedDuration: number; // seconds
  isStaccato: boolean;
  isVoiceActive: boolean;
  deltaRms?: number;
  deltaF0?: number;
  jitter?: number;
  hnrDb?: number;
  explosionThreshold?: number; // default 68
}

export interface MatsFramePhysics {
  weight: number; // 300..900
  scale: number; // 0.75..1.55
  scaleX: number; // 0.8..2.2
  yOffsetPx: number; // -20..20
  blurPx: number; // 0..2.5
  opacity: number; // 0.45..1.0
  jitterX: number;
  jitterY: number;
  isExplosion: boolean;
  explosionIntensity: number; // 0..1
}

export function clampMats(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

/**
 * MATS 共用聲學物理映射核心（同時服務主網站與 YouTube 瀏覽器擴充功能）
 */
export function computeMatsFramePhysics(input: MatsFrameInput): MatsFramePhysics {
  const {
    smoothVolume,
    sustainedDuration,
    isStaccato,
    isVoiceActive,
    deltaRms = 0,
    deltaF0 = 0,
    jitter = 0,
    hnrDb = 18,
    explosionThreshold = 68,
  } = input;

  const sigmoid = 1 / (1 + Math.exp(-(smoothVolume + Math.max(0, deltaRms) * 18 - 24) / 10));
  const weight = clampMats(Math.round(450 + sigmoid * 450), 300, 900);

  const effDeltaRms = deltaRms > 0 ? deltaRms : Math.max(0, (smoothVolume - 25) / 55);
  const scale = isVoiceActive
    ? clampMats(1.0 + clampMats(effDeltaRms * 0.8, 0, 0.5), 0.75, 1.55)
    : 1.0;

  const sustainExcess = Math.max(0, sustainedDuration - 0.35);
  const scaleX = isStaccato
    ? 0.85
    : clampMats(1.0 + clampMats(sustainExcess * 1.5, 0, 1.4), 0.8, 2.2);

  const yOffsetPx = isVoiceActive ? clampMats(-deltaF0 * 30, -20, 20) : 0;
  const blurPx = isVoiceActive && hnrDb < 14 ? clampMats((14 - hnrDb) * 0.3, 0, 2.5) : 0;
  const opacity = isVoiceActive ? clampMats(1.0 - (blurPx / 2.5) * 0.18, 0.45, 1.0) : 1.0;

  const jitterX = isVoiceActive && jitter > 2.2 ? clampMats((jitter - 2.2) * 0.45, 0, 1.5) : 0;
  const jitterY = isVoiceActive && jitter > 2.2 ? clampMats((jitter - 2.2) * 0.3, 0, 1.0) : 0;

  const isExplosion = isVoiceActive && smoothVolume > explosionThreshold;
  const explosionIntensity = isExplosion
    ? clampMats(
        (smoothVolume - explosionThreshold) / Math.max(10, 100 - explosionThreshold),
        0.2,
        1.0
      )
    : 0;

  return {
    weight,
    scale,
    scaleX,
    yOffsetPx,
    blurPx,
    opacity,
    jitterX,
    jitterY,
    isExplosion,
    explosionIntensity,
  };
}
