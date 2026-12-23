export type TextEffectType =
  | 'scale'
  | 'pitchCurve'
  | 'stretch'
  | 'whisperBlur'
  | 'vibrato'
  | 'shake'
  | 'liquidWarp'
  | 'crystalBurst';

export interface TextEffectPreset {
  id: string;
  label: string;
  type: TextEffectType;
  threshold: number; // 0..100
  attackMs: number; // 20..500
  holdMs: number; // 50..1500
  releaseMs: number; // 50..1200
  intensity: number; // 0..1
  maxScale: number; // 1.0..1.6
  displacementScale: number; // 0..14 (keep readable for Traditional Chinese)
  accentColor: string;
}

export interface TextEffectValidationResult {
  valid: boolean;
  preset: TextEffectPreset | null;
  errors: string[];
}

export interface EffectLifecycleState {
  phase: 'idle' | 'attack' | 'hold' | 'release';
  progress: number; // 0..1 envelope amplitude
  isActive: boolean;
}

const VALID_EFFECT_TYPES = new Set<TextEffectType>([
  'scale',
  'pitchCurve',
  'stretch',
  'whisperBlur',
  'vibrato',
  'shake',
  'liquidWarp',
  'crystalBurst',
]);

export const DEFAULT_TEXT_EFFECT_PRESET: TextEffectPreset = {
  id: 'default-burst',
  label: '重點爆麥',
  type: 'crystalBurst',
  threshold: 68,
  attackMs: 70,
  holdMs: 220,
  releaseMs: 260,
  intensity: 0.75,
  maxScale: 1.24,
  displacementScale: 6,
  accentColor: '#FFFFFF',
};

function clampFinite(val: unknown, fallback: number, min: number, max: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

function isValidHexColor(val: unknown): val is string {
  return typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim());
}

/**
 * 驗證並解析來自外部（如 @妤安 交付）的文字特效 JSON 字串或物件
 * - 絕不丟出未捕捉例外
 * - 自動攔截非法 JSON、缺欄位、錯誤型別、NaN/Infinity 與超界數值
 */
export function parseAndValidateTextEffect(raw: unknown): TextEffectValidationResult {
  const errors: string[] = [];
  let obj: unknown = raw;

  if (typeof raw === 'string') {
    if (!raw.trim()) {
      return { valid: false, preset: null, errors: ['JSON 字串為空'] };
    }
    try {
      obj = JSON.parse(raw);
    } catch {
      return { valid: false, preset: null, errors: ['非法 JSON 格式，無法解析'] };
    }
  }

  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { valid: false, preset: null, errors: ['特效資料必須是 JSON 物件'] };
  }

  const record = obj as Record<string, unknown>;

  if (typeof record.id !== 'string' || !record.id.trim()) {
    errors.push('缺少有效的字串欄位 id');
  }
  if (typeof record.label !== 'string' || !record.label.trim()) {
    errors.push('缺少有效的字串欄位 label');
  }
  if (typeof record.type !== 'string' || !VALID_EFFECT_TYPES.has(record.type as TextEffectType)) {
    errors.push(`不支援的特效類型 type: ${String(record.type)}`);
  }

  if (
    record.threshold !== undefined &&
    (typeof record.threshold !== 'number' || !Number.isFinite(record.threshold))
  ) {
    errors.push('threshold 必須為有限數值');
  }
  if (
    record.attackMs !== undefined &&
    (typeof record.attackMs !== 'number' ||
      !Number.isFinite(record.attackMs) ||
      record.attackMs < 0)
  ) {
    errors.push('attackMs 必須為非負有限數值');
  }
  if (
    record.holdMs !== undefined &&
    (typeof record.holdMs !== 'number' || !Number.isFinite(record.holdMs) || record.holdMs < 0)
  ) {
    errors.push('holdMs 必須為非負有限數值');
  }
  if (
    record.releaseMs !== undefined &&
    (typeof record.releaseMs !== 'number' ||
      !Number.isFinite(record.releaseMs) ||
      record.releaseMs < 0)
  ) {
    errors.push('releaseMs 必須為非負有限數值');
  }

  if (errors.length > 0) {
    return { valid: false, preset: null, errors };
  }

  const preset: TextEffectPreset = {
    id: (record.id as string).trim(),
    label: (record.label as string).trim(),
    type: record.type as TextEffectType,
    threshold: clampFinite(record.threshold, DEFAULT_TEXT_EFFECT_PRESET.threshold, 1, 100),
    attackMs: clampFinite(record.attackMs, DEFAULT_TEXT_EFFECT_PRESET.attackMs, 20, 500),
    holdMs: clampFinite(record.holdMs, DEFAULT_TEXT_EFFECT_PRESET.holdMs, 50, 1500),
    releaseMs: clampFinite(record.releaseMs, DEFAULT_TEXT_EFFECT_PRESET.releaseMs, 50, 1200),
    intensity: clampFinite(record.intensity, DEFAULT_TEXT_EFFECT_PRESET.intensity, 0, 1),
    maxScale: clampFinite(record.maxScale, DEFAULT_TEXT_EFFECT_PRESET.maxScale, 1.0, 1.6),
    displacementScale: clampFinite(
      record.displacementScale,
      DEFAULT_TEXT_EFFECT_PRESET.displacementScale,
      0,
      14
    ),
    accentColor: isValidHexColor(record.accentColor)
      ? record.accentColor.trim().toUpperCase()
      : DEFAULT_TEXT_EFFECT_PRESET.accentColor,
  };

  return { valid: true, preset, errors: [] };
}

/**
 * 計算特效完整 ADSR 生命週期（Attack -> Hold -> Release）
 * 確保任何被觸發的特效都跑完完整動畫，不會因為下一幀音量掉回就閃一半被截斷
 */
export function evaluateEffectLifecycle(
  triggeredAtMs: number | null,
  nowMs: number,
  preset: Pick<TextEffectPreset, 'attackMs' | 'holdMs' | 'releaseMs'>
): EffectLifecycleState {
  if (
    triggeredAtMs === null ||
    !Number.isFinite(triggeredAtMs) ||
    !Number.isFinite(nowMs) ||
    nowMs < triggeredAtMs
  ) {
    return { phase: 'idle', progress: 0, isActive: false };
  }

  const attackMs = Math.max(1, preset.attackMs);
  const holdMs = Math.max(0, preset.holdMs);
  const releaseMs = Math.max(1, preset.releaseMs);
  const elapsed = nowMs - triggeredAtMs;

  if (elapsed < attackMs) {
    const t = elapsed / attackMs;
    const eased = 1 - Math.pow(1 - t, 3);
    return { phase: 'attack', progress: eased, isActive: true };
  }

  if (elapsed < attackMs + holdMs) {
    return { phase: 'hold', progress: 1, isActive: true };
  }

  const releaseElapsed = elapsed - attackMs - holdMs;
  if (releaseElapsed < releaseMs) {
    const t = releaseElapsed / releaseMs;
    const eased = 1 - t * t;
    return { phase: 'release', progress: Math.max(0, eased), isActive: true };
  }

  return { phase: 'idle', progress: 0, isActive: false };
}
