import rawDefaultPlan from '../config/shysParamsDefault.json';

export type RealtimeSupportLevel = 'exact' | 'approx' | 'step2' | 'offline-only';

export interface SubtitleRule {
  id: string;
  on: boolean;
  inMin?: number;
  inMax?: number;
  outMin?: number;
  outMax: number;
}

export interface SubtitleCoherence {
  smooth: number;
  highlight: number;
  budget: number;
  curve: boolean;
  tex: number;
  space: number;
  noOv: boolean;
  off: number;
  base: boolean;
  bm: number;
  upright: boolean;
  seg: boolean;
  segTh: number;
  lineWarp: boolean;
}

export interface MappingRuleMeta {
  id: string;
  label: string;
  category: 'acoustic' | 'event';
  inUnit: string;
  outUnit: string;
  realtimeSupport: RealtimeSupportLevel;
  note: string;
}

export interface CoordinationFieldMeta {
  id: keyof SubtitleCoherence;
  label: string;
  type: 'number' | 'boolean';
  unit: string;
  min?: number;
  max?: number;
  step?: number;
  realtimeSupport: RealtimeSupportLevel;
  note: string;
}

export const EFFECT_PRIORITY = Object.freeze(['crack', 'warp', 'vib', 'shake', 'blur'] as const);

export const MAPPING_RULE_REGISTRY: readonly MappingRuleMeta[] = Object.freeze([
  // 11 項聲音對應規則
  {
    id: 'size',
    label: '音量 → 字體大小',
    category: 'acoustic',
    inUnit: 'dB',
    outUnit: 'px',
    realtimeSupport: 'approx',
    note: '即時滑動相對 dB 近似',
  },
  {
    id: 'y',
    label: '音高 → 語調曲線高度',
    category: 'acoustic',
    inUnit: '半音',
    outUnit: 'px',
    realtimeSupport: 'step2',
    note: 'Step 2：需即時基頻 f0 估算',
  },
  {
    id: 'crack',
    label: '破音／爆麥 → 尖刺長度',
    category: 'acoustic',
    inUnit: '',
    outUnit: '倍',
    realtimeSupport: 'approx',
    note: '即時瞬態峰值近似',
  },
  {
    id: 'warp',
    label: '字內語調起伏 → 液化推擠',
    category: 'acoustic',
    inUnit: '半音',
    outUnit: 'px',
    realtimeSupport: 'offline-only',
    note: '需單字內基頻起伏，僅網頁離線支援',
  },
  {
    id: 'sx',
    label: '音長 → 字體寬度',
    category: 'acoustic',
    inUnit: '倍',
    outUnit: '%',
    realtimeSupport: 'approx',
    note: 'ASR 詞長／CC 持續有聲近似',
  },
  {
    id: 'gap',
    label: '停頓 → 前方留白',
    category: 'acoustic',
    inUnit: '秒',
    outUnit: 'px',
    realtimeSupport: 'step2',
    note: 'Step 2：僅 ASR 詞間停頓有效',
  },
  {
    id: 'blur',
    label: '氣音 → 模糊程度',
    category: 'acoustic',
    inUnit: '',
    outUnit: 'px',
    realtimeSupport: 'step2',
    note: 'Step 2：高頻＋低音量近似',
  },
  {
    id: 'vib',
    label: '顫音 → 邊緣顫抖',
    category: 'acoustic',
    inUnit: '',
    outUnit: 'px',
    realtimeSupport: 'offline-only',
    note: '需 4–8Hz 真顫音分析，僅網頁離線支援',
  },
  {
    id: 'shake',
    label: '顫抖 → 位移震動',
    category: 'acoustic',
    inUnit: '',
    outUnit: 'px',
    realtimeSupport: 'offline-only',
    note: '離線標記特徵，僅網頁離線支援',
  },
  {
    id: 'tone',
    label: '聲調（一二三四聲）→ 旋轉',
    category: 'acoustic',
    inUnit: '聲調',
    outUnit: '度',
    realtimeSupport: 'offline-only',
    note: '無即時聲調模型，僅網頁離線支援',
  },
  {
    id: 'weight',
    label: '強調字 → 字重',
    category: 'acoustic',
    inUnit: '',
    outUnit: '',
    realtimeSupport: 'approx',
    note: '相對 dB＋強調字數上限近似',
  },
  // 14 項事件特效規則
  {
    id: 'fadeout',
    label: '氣息漸弱（ΔdB ≤ -4）',
    category: 'event',
    inUnit: '',
    outUnit: '',
    realtimeSupport: 'step2',
    note: 'Step 2：連續降 dB 自動觸發',
  },
  {
    id: 'explode',
    label: '炸開',
    category: 'event',
    inUnit: '',
    outUnit: 'px',
    realtimeSupport: 'offline-only',
    note: '離線人工標記事件',
  },
  {
    id: 'wind',
    label: '風吹',
    category: 'event',
    inUnit: '',
    outUnit: 'px',
    realtimeSupport: 'offline-only',
    note: '離線人工標記事件',
  },
  {
    id: 'fisheye',
    label: '魚眼',
    category: 'event',
    inUnit: '',
    outUnit: '',
    realtimeSupport: 'offline-only',
    note: '離線人工標記事件',
  },
  {
    id: 'zoom',
    label: '衝出來',
    category: 'event',
    inUnit: '',
    outUnit: 'px',
    realtimeSupport: 'offline-only',
    note: '離線人工標記事件',
  },
  {
    id: 'snap',
    label: '斷一半',
    category: 'event',
    inUnit: '',
    outUnit: 'px',
    realtimeSupport: 'offline-only',
    note: '離線人工標記事件',
  },
  {
    id: 'echo',
    label: '回音',
    category: 'event',
    inUnit: '',
    outUnit: 'px',
    realtimeSupport: 'offline-only',
    note: '離線人工標記事件',
  },
  {
    id: 'drift',
    label: '左右飄移',
    category: 'event',
    inUnit: '',
    outUnit: 'px',
    realtimeSupport: 'offline-only',
    note: '離線人工標記事件',
  },
  {
    id: 'sway',
    label: '晃啊晃',
    category: 'event',
    inUnit: '',
    outUnit: '度',
    realtimeSupport: 'offline-only',
    note: '離線人工標記事件',
  },
  {
    id: 'clank',
    label: '碰撞',
    category: 'event',
    inUnit: '',
    outUnit: 'px',
    realtimeSupport: 'offline-only',
    note: '離線人工標記事件',
  },
  {
    id: 'tremble',
    label: '顫抖',
    category: 'event',
    inUnit: '',
    outUnit: '',
    realtimeSupport: 'offline-only',
    note: '離線人工標記事件',
  },
  {
    id: 'kaiti',
    label: '標楷體',
    category: 'event',
    inUnit: '',
    outUnit: '',
    realtimeSupport: 'offline-only',
    note: '離線人工標記事件',
  },
  {
    id: 'roar',
    label: '吼叫',
    category: 'event',
    inUnit: '',
    outUnit: '',
    realtimeSupport: 'offline-only',
    note: '離線人工標記事件',
  },
  {
    id: 'surprise',
    label: '驚喜',
    category: 'event',
    inUnit: '',
    outUnit: 'px',
    realtimeSupport: 'offline-only',
    note: '離線人工標記事件',
  },
]);

export const COORDINATION_REGISTRY: readonly CoordinationFieldMeta[] = Object.freeze([
  {
    id: 'smooth',
    label: '平滑化',
    type: 'number',
    unit: '',
    min: 0,
    max: 1,
    step: 0.05,
    realtimeSupport: 'approx',
    note: '即時 EMA 單向平滑',
  },
  {
    id: 'highlight',
    label: '整句最多強調字數',
    type: 'number',
    unit: '個',
    min: 0,
    max: 6,
    step: 1,
    realtimeSupport: 'exact',
    note: '兩端直接共用',
  },
  {
    id: 'budget',
    label: '每字最多特效數',
    type: 'number',
    unit: '種',
    min: 1,
    max: 5,
    step: 1,
    realtimeSupport: 'exact',
    note: '依優先順序裁切',
  },
  {
    id: 'upright',
    label: '文字保持正向',
    type: 'boolean',
    unit: '',
    realtimeSupport: 'exact',
    note: '開啟時強制不旋轉',
  },
  {
    id: 'base',
    label: '文字底部對齊',
    type: 'boolean',
    unit: '',
    realtimeSupport: 'exact',
    note: '兩端直接共用',
  },
  {
    id: 'bm',
    label: '底部對齊程度',
    type: 'number',
    unit: '',
    min: 0,
    max: 1,
    step: 0.05,
    realtimeSupport: 'exact',
    note: '0=置中，1=完全貼底',
  },
  {
    id: 'noOv',
    label: '自動避免重疊',
    type: 'boolean',
    unit: '',
    realtimeSupport: 'exact',
    note: '依展開字寬動態防撞',
  },
  {
    id: 'space',
    label: '字距',
    type: 'number',
    unit: 'px',
    min: -4,
    max: 24,
    step: 1,
    realtimeSupport: 'exact',
    note: '與文字字距共用單一欄位',
  },
  {
    id: 'off',
    label: '字幕時間微調',
    type: 'number',
    unit: '秒',
    min: -0.5,
    max: 0.5,
    step: 0.01,
    realtimeSupport: 'approx',
    note: '與音訊時間偏移共用單一欄位',
  },
  {
    id: 'curve',
    label: '顯示語調曲線',
    type: 'boolean',
    unit: '',
    realtimeSupport: 'step2',
    note: 'Step 2：需配合即時音高 y',
  },
  {
    id: 'seg',
    label: '停頓直接換句',
    type: 'boolean',
    unit: '',
    realtimeSupport: 'step2',
    note: 'Step 2：僅 ASR 有效',
  },
  {
    id: 'segTh',
    label: '停頓換句門檻',
    type: 'number',
    unit: '秒',
    min: 0.05,
    max: 1,
    step: 0.05,
    realtimeSupport: 'step2',
    note: 'Step 2：僅 ASR 有效',
  },
  {
    id: 'lineWarp',
    label: '整句一起液化',
    type: 'boolean',
    unit: '',
    realtimeSupport: 'offline-only',
    note: '依賴 warp，僅網頁離線支援',
  },
  {
    id: 'tex',
    label: '液化筆刷大小',
    type: 'number',
    unit: '',
    min: 0.5,
    max: 2,
    step: 0.1,
    realtimeSupport: 'offline-only',
    note: '隨 lineWarp 僅網頁離線支援',
  },
]);

export const DEFAULT_RULES: readonly SubtitleRule[] = Object.freeze(
  (rawDefaultPlan.rules as SubtitleRule[]).map((r) => Object.freeze({ ...r }))
);

export const DEFAULT_COHERENCE: SubtitleCoherence = Object.freeze({
  ...(rawDefaultPlan.coh as SubtitleCoherence),
  // 預設隱藏文字後方灰色語調虛線，保留手動開啟，不影響音高 y 文字高低變化
  curve: false,
});

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  if (typeof n !== 'number' || !Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function cloneDefaultRules(): SubtitleRule[] {
  return DEFAULT_RULES.map((r) => ({ ...r }));
}

export function cloneDefaultCoherence(): SubtitleCoherence {
  return { ...DEFAULT_COHERENCE };
}

export function findRuleById(rules: readonly SubtitleRule[], id: string): SubtitleRule {
  return rules.find((r) => r.id === id) || { id, on: false, outMax: 0 };
}

export function mapRuleValue(v: number, r: SubtitleRule): number {
  const inMin = r.inMin ?? 0;
  const inMax = r.inMax ?? 1;
  const outMin = r.outMin ?? 0;
  const outMax = r.outMax;
  const t = clampNum((v - inMin) / (inMax - inMin || 1), 0, 1, 0);
  return outMin + t * (outMax - outMin);
}

export function sanitizeRules(raw: unknown): SubtitleRule[] {
  const inputList = Array.isArray(raw) ? (raw as Partial<SubtitleRule>[]) : [];
  const byId = new Map<string, Partial<SubtitleRule>>();
  for (const item of inputList) {
    if (item && typeof item === 'object' && typeof item.id === 'string') {
      byId.set(item.id, item);
    }
  }

  return DEFAULT_RULES.map((def) => {
    const incoming = byId.get(def.id);
    if (!incoming) return { ...def };
    const out: SubtitleRule = {
      id: def.id,
      on: typeof incoming.on === 'boolean' ? incoming.on : def.on,
      outMax: clampNum(incoming.outMax, -200, 1000, def.outMax),
    };
    if (def.inMin !== undefined) out.inMin = clampNum(incoming.inMin, -100, 100, def.inMin);
    if (def.inMax !== undefined) out.inMax = clampNum(incoming.inMax, -100, 100, def.inMax);
    if (def.outMin !== undefined) out.outMin = clampNum(incoming.outMin, -200, 1000, def.outMin);
    return out;
  });
}

export function sanitizeCoherence(raw: unknown): SubtitleCoherence {
  const def = DEFAULT_COHERENCE;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return cloneDefaultCoherence();
  const c = raw as Partial<SubtitleCoherence>;
  return {
    smooth: Math.round(clampNum(c.smooth, 0, 1, def.smooth) * 100) / 100,
    highlight: Math.round(clampNum(c.highlight, 0, 6, def.highlight)),
    budget: Math.round(clampNum(c.budget, 1, 5, def.budget)),
    curve: typeof c.curve === 'boolean' ? c.curve : def.curve,
    tex: Math.round(clampNum(c.tex, 0.5, 2, def.tex) * 10) / 10,
    space: Math.round(clampNum(c.space, -4, 24, def.space) * 10) / 10,
    noOv: typeof c.noOv === 'boolean' ? c.noOv : def.noOv,
    off: Math.round(clampNum(c.off, -0.5, 0.5, def.off) * 1000) / 1000,
    base: typeof c.base === 'boolean' ? c.base : def.base,
    bm: Math.round(clampNum(c.bm, 0, 1, def.bm) * 100) / 100,
    upright: typeof c.upright === 'boolean' ? c.upright : def.upright,
    seg: typeof c.seg === 'boolean' ? c.seg : def.seg,
    segTh: Math.round(clampNum(c.segTh, 0.05, 1, def.segTh) * 100) / 100,
    lineWarp: typeof c.lineWarp === 'boolean' ? c.lineWarp : def.lineWarp,
  };
}

/**
 * 共用特效優先順序與每字特效上限（coh.budget）篩選
 */
export function selectCharEffectsByBudget(
  candidates: readonly string[],
  budget: number,
  overrides?: Record<string, number> | null
): Set<string> {
  const ov = overrides || {};
  const ordered = candidates.slice().sort((a, b) => {
    const ovDiff = Number(ov[b] === 1) - Number(ov[a] === 1);
    if (ovDiff !== 0) return ovDiff;
    const ia = EFFECT_PRIORITY.indexOf(a as (typeof EFFECT_PRIORITY)[number]);
    const ib = EFFECT_PRIORITY.indexOf(b as (typeof EFFECT_PRIORITY)[number]);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });
  const forcedCount = ordered.filter((x) => ov[x] === 1).length;
  return new Set(ordered.slice(0, Math.max(Math.max(1, budget), forcedCount)));
}

/**
 * 共用底部對齊（coh.base + coh.bm）垂直偏移補償
 */
export function computeBaselineOffsetPx(
  maxFontSizePx: number,
  charFontSizePx: number,
  baseEnabled: boolean,
  bm: number
): number {
  if (!baseEnabled || bm <= 0 || maxFontSizePx <= charFontSizePx) return 0;
  return (maxFontSizePx - charFontSizePx) * 0.5 * clampNum(bm, 0, 1, 0.8);
}

/**
 * 共用防重疊字寬計算（coh.noOv + coh.space）— 全形字元基準
 */
export function computeNoOverlapAdvancePx(
  sizePx: number,
  scaleX: number,
  fx: string,
  letterSpacingPx: number,
  noOv: boolean
): number {
  const baseWidth = sizePx * scaleX;
  if (!noOv) {
    return Math.max(8, baseWidth + letterSpacingPx);
  }
  const fxPadding = fx === 'spiky' ? sizePx * 0.42 : fx === 'bulge' ? sizePx * 0.14 : 0;
  return Math.max(8, baseWidth + fxPadding + Math.max(0, letterSpacingPx));
}

const NARROW_LATIN_RE = /^[ilI1|.,!':;()[\]{}/\\`-]$/;
const WIDE_LATIN_RE = /^[mwMW@%&#]$/;

export function isLatinOrAsciiChar(ch: string): boolean {
  return typeof ch === 'string' && ch.length === 1 && /^[\u0020-\u007E]$/.test(ch);
}

/**
 * 統一字元視覺寬度單位（分頁與渲染共用同一套中英文比例）：
 * - 空白 = 0.46；窄拉丁 = 0.34；寬拉丁 = 0.72；一般拉丁 = 0.56；全形中文 = 1.0
 */
export function measureCharVisualUnits(ch: string): number {
  if (!ch) return 0;
  if (/\s/.test(ch)) return 0.46;
  if (isLatinOrAsciiChar(ch)) {
    if (NARROW_LATIN_RE.test(ch)) return 0.34;
    if (WIDE_LATIN_RE.test(ch)) return 0.72;
    return 0.56;
  }
  return 1.0;
}

export function measureTextVisualUnits(text: string): number {
  if (typeof text !== 'string' || !text) return 0;
  let units = 0;
  for (const ch of Array.from(text)) {
    units += measureCharVisualUnits(ch);
  }
  return Math.round(units * 100) / 100;
}

/**
 * 中英文差異化實際字形前進寬度：
 * - 中文（非 ASCII）：100% 維持既有 computeNoOverlapAdvancePx 行為，不影響既有 39 項規則
 * - 空白字元：固定明確字間距（sizePx * 0.46），確保明顯寬於英文詞內字距
 * - 拉丁／英數字元：優先採用 Canvas 實測字寬（fallback 為比例字寬），搭配緊密字內 kerning，
 *   僅在該字母觸發 spiky/bulge 時局部補償防重疊空間
 */
export function computeCharAdvancePx(
  ch: string,
  sizePx: number,
  scaleX: number,
  fx: string,
  letterSpacingPx: number,
  noOv: boolean,
  measuredGlyphWidthPx?: number | null
): number {
  if (/\s/.test(ch)) {
    return Math.max(6, sizePx * 0.46);
  }
  if (!isLatinOrAsciiChar(ch)) {
    return computeNoOverlapAdvancePx(sizePx, scaleX, fx, letterSpacingPx, noOv);
  }

  const hasMeasured =
    typeof measuredGlyphWidthPx === 'number' &&
    Number.isFinite(measuredGlyphWidthPx) &&
    measuredGlyphWidthPx > 2;
  const rawGlyphW = hasMeasured
    ? clampNum(
        measuredGlyphWidthPx,
        sizePx * 0.24,
        sizePx * 1.15,
        sizePx * measureCharVisualUnits(ch)
      )
    : sizePx * measureCharVisualUnits(ch);
  const baseWidth = rawGlyphW * scaleX;
  const latinGap =
    letterSpacingPx < 0
      ? Math.max(-2, letterSpacingPx * 0.25)
      : Math.min(1.5, letterSpacingPx * 0.2);

  if (!noOv) {
    return Math.max(5, baseWidth + latinGap);
  }
  const fxPadding = fx === 'spiky' ? sizePx * 0.34 : fx === 'bulge' ? sizePx * 0.12 : 0;
  return Math.max(5, baseWidth + fxPadding + Math.max(0, latinGap));
}
