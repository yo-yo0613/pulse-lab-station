export const REF_VOLUME_CURVE = [20, 35, 50, 75, 92, 80, 60, 45, 70, 95, 88, 65, 40, 30, 55, 85];
export const REF_PITCH_CURVE = [
  0.3, 0.4, 0.55, 0.72, 0.88, 0.75, 0.5, 0.42, 0.65, 0.9, 0.82, 0.6, 0.38, 0.35, 0.58, 0.8,
];

export const SILENT_CURVE = new Float32Array(60).fill(0);
export const SUB_NOISE_CURVE = new Float32Array(60).fill(4);
export const SHORT_CURVE = new Float32Array([50, 60, 70, 80, 75]);
export const NAN_INF_VOLUME = [
  Number.NaN,
  Number.POSITIVE_INFINITY,
  Number.NEGATIVE_INFINITY,
  50,
  60,
  Number.NaN,
  70,
  80,
  40,
  55,
  65,
  75,
  85,
  45,
  35,
  50,
];
export const NAN_INF_PITCH = [
  Number.NaN,
  Number.POSITIVE_INFINITY,
  0.5,
  0.6,
  0.7,
  Number.NaN,
  0.8,
  0.6,
  0.4,
  0.5,
  0.6,
  0.7,
  0.8,
  0.5,
  0.4,
  0.5,
];
export const STRONG_VOICE_VOLUME = new Float32Array(
  Array.from({ length: 64 }, (_, i) => REF_VOLUME_CURVE[i % REF_VOLUME_CURVE.length])
);
export const STRONG_VOICE_PITCH = new Float32Array(
  Array.from({ length: 64 }, (_, i) => REF_PITCH_CURVE[i % REF_PITCH_CURVE.length])
);
