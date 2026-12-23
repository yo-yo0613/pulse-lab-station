export type ShysRuleId =
  | 'size'
  | 'y'
  | 'crack'
  | 'warp'
  | 'sx'
  | 'gap'
  | 'blur'
  | 'vib'
  | 'shake'
  | 'tone'
  | 'weight'
  | 'explode'
  | 'wind'
  | 'fisheye'
  | 'zoom'
  | 'snap'
  | 'echo'
  | 'drift'
  | 'sway'
  | 'clank'
  | 'fadeout'
  | 'tremble'
  | 'kaiti'
  | 'roar'
  | 'surprise';

export type ShysEventId =
  | 'explode'
  | 'wind'
  | 'fisheye'
  | 'zoom'
  | 'snap'
  | 'echo'
  | 'drift'
  | 'sway'
  | 'clank'
  | 'fadeout'
  | 'tremble'
  | 'kaiti'
  | 'roar'
  | 'surprise';

export interface ShysRule {
  id: ShysRuleId;
  on: boolean;
  inMin?: number;
  inMax?: number;
  outMin?: number;
  outMax: number;
}

export interface ShysCoherenceConfig {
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

export interface ShysCharDirective {
  ev: string;
  ov: Record<string, number> | null;
  k: number;
}

export interface ShysParamPlan {
  version: number;
  rules: ShysRule[];
  coh: ShysCoherenceConfig;
  chars: {
    flat: ShysCharDirective[];
    loud: ShysCharDirective[];
    fx: ShysCharDirective[];
  };
}

export interface ShysCharRenderStyle {
  char: string;
  fontSizePx: number;
  fontWeight: number;
  scaleX: number;
  scaleY: number;
  translateYPx: number;
  translateXPx: number;
  rotateDeg: number;
  letterSpacingPx: number;
  blurPx: number;
  opacity: number;
  isHighlight: boolean;
  isKaiti: boolean;
  appliedEvent: string;
  textShadow: string;
}

export const SHYS_EVENT_LABELS: Record<ShysEventId, string> = {
  explode: '炸開',
  wind: '風吹',
  fisheye: '魚眼',
  zoom: '衝出來',
  snap: '斷一半',
  echo: '回音',
  drift: '左右飄移',
  sway: '晃啊晃',
  clank: '碰撞',
  fadeout: '氣息漸弱',
  tremble: '顫抖',
  kaiti: '標楷體',
  roar: '吼叫',
  surprise: '驚喜',
};

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

function mapRange(val: number, inMin: number, inMax: number, outMin: number, outMax: number) {
  const denom = inMax - inMin;
  const t = denom === 0 ? 0.5 : clamp((val - inMin) / denom, 0, 1);
  return outMin + t * (outMax - outMin);
}

/**
 * 解析並驗證團隊交付的 SHYS參數方案.json（含 version / rules / coh / chars）
 */
export function parseShysParamPlan(raw: unknown): ShysParamPlan | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Partial<ShysParamPlan>;
  if (typeof obj.version !== 'number' || !Array.isArray(obj.rules) || !obj.coh || !obj.chars) {
    return null;
  }
  const safeRules = obj.rules.filter(
    (r): r is ShysRule =>
      Boolean(r) &&
      typeof r.id === 'string' &&
      typeof r.on === 'boolean' &&
      Number.isFinite(r.outMax)
  );
  if (safeRules.length === 0) return null;

  return {
    version: obj.version,
    rules: safeRules,
    coh: {
      smooth: clamp(obj.coh.smooth ?? 0.55, 0, 1),
      highlight: Math.max(0, Math.min(6, Math.round(obj.coh.highlight ?? 2))),
      budget: Math.max(1, Math.min(10, Math.round(obj.coh.budget ?? 3))),
      curve: Boolean(obj.coh.curve),
      tex: clamp(obj.coh.tex ?? 1.0, 0.5, 2.0),
      space: clamp(obj.coh.space ?? 6, 0, 24),
      noOv: Boolean(obj.coh.noOv),
      off: clamp(obj.coh.off ?? 0, -20, 20),
      base: Boolean(obj.coh.base),
      bm: clamp(obj.coh.bm ?? 0.8, 0, 1.5),
      upright: Boolean(obj.coh.upright),
      seg: Boolean(obj.coh.seg),
      segTh: clamp(obj.coh.segTh ?? 0.25, 0, 1),
      lineWarp: Boolean(obj.coh.lineWarp),
    },
    chars: {
      flat: Array.isArray(obj.chars.flat) ? obj.chars.flat : [],
      loud: Array.isArray(obj.chars.loud) ? obj.chars.loud : [],
      fx: Array.isArray(obj.chars.fx) ? obj.chars.fx : [],
    },
  };
}

export function getRule(plan: ShysParamPlan, id: ShysRuleId): ShysRule | undefined {
  return plan.rules.find((r) => r.id === id);
}

/**
 * 依據 SHYS參數方案.json 與協調規則（coh）計算一整句每個字元的視覺樣式：
 * - 自動套用 smooth 平滑化、highlight 上限（預設最多 2 個焦點字）與 noOv 防重疊字距
 * - 支援全部 14 種事件特效
 */
export function computeCoordinatedLineStyles(
  text: string,
  plan: ShysParamPlan,
  energy01: number, // 0..1
  options?: {
    speed01?: number; // 0..1 (對應「速度快慢」)
    smooth01?: number; // 0..1 (對應「抑揚頓挫平滑度」)
    pitch01?: number; // 0..1 (對應音高走勢)
    eventOverride?: ShysEventId | '';
    intensity01?: number; // 0..1 (對應「情緒強度」)
    phaseTick?: number; // 動畫相位秒數
    baseFontSizePx?: number;
  }
): ShysCharRenderStyle[] {
  const chars = Array.from(text);
  if (chars.length === 0) return [];

  const speed01 = clamp(options?.speed01 ?? 0.5, 0, 1);
  const smooth01 = clamp(options?.smooth01 ?? plan.coh.smooth, 0, 1);
  const pitch01 = clamp(options?.pitch01 ?? 0.5, 0, 1);
  const intensity01 = clamp(options?.intensity01 ?? energy01, 0, 1);
  const phase = options?.phaseTick ?? 0;
  const baseFont = options?.baseFontSizePx ?? 52;

  const sizeRule = getRule(plan, 'size');
  const yRule = getRule(plan, 'y');
  const sxRule = getRule(plan, 'sx');
  const weightRule = getRule(plan, 'weight');
  const blurRule = getRule(plan, 'blur');
  const gapRule = getRule(plan, 'gap');

  // 1. 產生每個字元的原始能量曲線，並套用 smooth 平滑
  const rawEnergies = chars.map((_, idx) => {
    const pos = chars.length > 1 ? idx / (chars.length - 1) : 0.5;
    const wave = Math.sin(pos * Math.PI * 1.3 + phase * (1.5 + speed01 * 2.5));
    const local = clamp(energy01 * (0.65 + 0.35 * wave) + intensity01 * 0.25, 0, 1);
    return local;
  });

  const smoothed = rawEnergies.map((val, idx) => {
    const prev = idx > 0 ? rawEnergies[idx - 1] : val;
    const next = idx < rawEnergies.length - 1 ? rawEnergies[idx + 1] : val;
    const neighborAvg = (prev + next) / 2;
    return val * (1 - smooth01 * 0.55) + neighborAvg * (smooth01 * 0.55);
  });

  // 2. 依 coh.highlight 選出全句能量最高的最多 N 個焦點字
  const highlightSet = new Set<number>();
  if (plan.coh.highlight > 0 && intensity01 > 0.2) {
    const sorted = smoothed
      .map((score, idx) => ({ score, idx }))
      .sort((a, b) => b.score - a.score)
      .slice(0, plan.coh.highlight);
    for (const item of sorted) {
      if (chars[item.idx].trim() && !'，。！？…、～ '.includes(chars[item.idx])) {
        highlightSet.add(item.idx);
      }
    }
  }

  return chars.map((char, idx) => {
    const e = smoothed[idx];
    const isHighlight = highlightSet.has(idx);
    const ev = options?.eventOverride ?? '';
    const evRule = ev ? getRule(plan, ev) : undefined;
    const evStrength = evRule?.on ? intensity01 : 0;

    // 基礎尺寸與字重映射
    const sizeScaleBase = sizeRule?.on
      ? mapRange(
          e * 22 - 10,
          sizeRule.inMin ?? -10,
          sizeRule.inMax ?? 12,
          sizeRule.outMin ?? 38,
          sizeRule.outMax
        ) / 70
      : 1;
    let fontSizePx = clamp(baseFont * clamp(sizeScaleBase, 0.72, 1.38), 20, 96);
    if (isHighlight) {
      fontSizePx = clamp(fontSizePx * 1.12, 24, 108);
    }

    let fontWeight = weightRule?.on
      ? Math.round(mapRange(e, 0, 1, weightRule.outMin ?? 500, weightRule.outMax ?? 900))
      : 600;
    if (isHighlight) fontWeight = 900;

    let scaleX = sxRule?.on
      ? clamp(
          mapRange(1 - speed01 * 0.65 + e * 0.35, 0.6, 2.5, sxRule.outMin ?? 76, sxRule.outMax) /
            110,
          0.76,
          1.65
        )
      : 1;
    let scaleY = 1;
    let translateYPx = yRule?.on
      ? clamp(
          mapRange(
            (pitch01 - 0.5) * 14 + Math.sin(idx * 0.9 + phase * 2) * e * 4,
            yRule.inMin ?? -6,
            yRule.inMax ?? 8,
            yRule.outMin ?? -20,
            yRule.outMax
          ),
          -22,
          22
        )
      : 0;
    let translateXPx = 0;
    let rotateDeg = plan.coh.upright ? 0 : (e - 0.5) * 6;
    let letterSpacingPx = plan.coh.noOv ? Math.max(plan.coh.space * 0.5, 2) : 0;
    if (gapRule?.on && isHighlight) {
      letterSpacingPx += clamp((gapRule.outMax / 56) * 4 * intensity01, 0, 6);
    }
    let blurPx =
      blurRule?.on && intensity01 > 0.05 && e < 0.25
        ? clamp((0.25 - e) * 4 * blurRule.outMax, 0, 3)
        : 0;
    let opacity = 1;
    let isKaiti = false;
    let textShadow = 'none';

    // 14 種事件特效對應
    if (ev && evStrength > 0.05) {
      const s = evStrength;
      const center = (chars.length - 1) / 2;
      const rel = idx - center;
      switch (ev) {
        case 'explode':
          translateXPx += rel * 10 * s;
          translateYPx += Math.sin(idx * 2.1 + phase * 8) * 16 * s;
          rotateDeg += rel * 6 * s;
          scaleX *= 1 + 0.18 * s;
          scaleY *= 1 + 0.18 * s;
          textShadow = `0 0 ${Math.round(14 * s)}px rgba(255,255,255,0.65)`;
          break;
        case 'wind':
          translateXPx += (12 + Math.sin(phase * 4 + idx) * 6) * s;
          rotateDeg += 8 * s;
          opacity = clamp(1 - 0.22 * s, 0.55, 1);
          blurPx = Math.max(blurPx, 1.4 * s);
          break;
        case 'fisheye': {
          const bulge = Math.max(0, 1 - Math.abs(rel) / Math.max(1, center + 0.5));
          scaleX *= 1 + bulge * 0.45 * s;
          scaleY *= 1 + bulge * 0.45 * s;
          fontWeight = bulge > 0.5 ? 900 : fontWeight;
          break;
        }
        case 'zoom':
          scaleX *= 1 + 0.35 * s;
          scaleY *= 1 + 0.35 * s;
          translateXPx += rel * 6 * s;
          break;
        case 'snap':
          translateYPx += (idx % 2 === 0 ? -10 : 12) * s;
          rotateDeg += (idx % 2 === 0 ? -5 : 6) * s;
          break;
        case 'echo':
          textShadow = `${Math.round(8 * s)}px 0 0 rgba(255,255,255,0.42), ${Math.round(16 * s)}px 0 0 rgba(255,255,255,0.22)`;
          break;
        case 'drift':
          translateXPx += Math.sin(phase * 2.2 + idx * 0.6) * 12 * s;
          break;
        case 'sway':
          rotateDeg += Math.sin(phase * 3 + idx * 0.5) * 12 * s;
          translateYPx += Math.cos(phase * 3 + idx * 0.5) * 6 * s;
          break;
        case 'clank':
          translateYPx += Math.abs(Math.sin(phase * 9 + idx)) * -10 * s;
          scaleY *= 1 - 0.14 * s;
          break;
        case 'fadeout':
          opacity = clamp(1 - (idx / Math.max(1, chars.length - 1)) * 0.72 * s, 0.25, 1);
          blurPx = Math.max(blurPx, (idx / Math.max(1, chars.length - 1)) * 2.6 * s);
          break;
        case 'tremble':
          translateXPx += Math.sin(phase * 28 + idx * 3.1) * 3.5 * s;
          translateYPx += Math.cos(phase * 31 + idx * 2.3) * 2.5 * s;
          break;
        case 'kaiti':
          isKaiti = true;
          fontWeight = 500;
          letterSpacingPx = Math.max(letterSpacingPx, 5 * s);
          break;
        case 'roar':
          scaleX *= 1 + 0.28 * s;
          scaleY *= 1 + 0.36 * s;
          fontWeight = 900;
          translateYPx -= 6 * s;
          textShadow = `0 0 ${Math.round(16 * s)}px rgba(255,255,255,0.5)`;
          break;
        case 'surprise':
          translateYPx -= Math.abs(Math.sin(phase * 5 + idx * 0.9)) * 18 * s;
          scaleX *= 1 + 0.15 * s;
          scaleY *= 1 + 0.2 * s;
          break;
      }
    }

    return {
      char,
      fontSizePx: Number(fontSizePx.toFixed(1)),
      fontWeight,
      scaleX: Number(clamp(scaleX, 0.7, 1.85).toFixed(2)),
      scaleY: Number(clamp(scaleY, 0.7, 1.85).toFixed(2)),
      translateYPx: Number(translateYPx.toFixed(1)),
      translateXPx: Number(translateXPx.toFixed(1)),
      rotateDeg: Number(rotateDeg.toFixed(1)),
      letterSpacingPx: Number(letterSpacingPx.toFixed(1)),
      blurPx: Number(blurPx.toFixed(2)),
      opacity: Number(clamp(opacity, 0.2, 1).toFixed(2)),
      isHighlight,
      isKaiti,
      appliedEvent: evStrength > 0.05 ? ev : '',
      textShadow,
    };
  });
}
