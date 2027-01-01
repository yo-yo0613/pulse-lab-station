/**
 * 100% 原碼移植自《SHYS動態字幕原型.html》v5 與《SHYS文字效果完整規格_我的參數.json》
 * 包含完整未簡化的：
 * - analyze(take, rules, coh)
 * - visual(charNode, rules, coh)
 * - applyWholeLineLiquify(srcCanvas, outCanvas, brushes, scaleQ, gridStep) (lineDraw 核心)
 *
 * 所有輸出色彩均依組長要求維持純白 (#FFFFFF)，不含任何橘黃色。
 */

import { findRuleById, mapRuleValue, selectCharEffectsByBudget } from '../shared/subtitleRules';
import { applyWholeLineLiquify, type LiquifyBrush } from '../shared/glyphFxCore';

export { applyWholeLineLiquify, type LiquifyBrush };

export interface ShysExactRule {
  id: string;
  on: boolean;
  inMin?: number;
  inMax?: number;
  outMin?: number;
  outMax: number;
}

export interface ShysExactCoherence {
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

export interface ShysRawChar {
  c: string;
  gap: number;
  d: number;
  f0: number;
  db: number;
  tone: number;
  pr: number;
  breath: number;
  vib: number;
  shake: number;
  crack: number;
  ev?: string;
  ov?: Record<string, number> | null;
  k?: number;
}

export interface ShysAnalyzedChar extends ShysRawChar {
  start: number;
  end: number;
  st: number;
  sg: number;
  dbRel: number;
  stRel: number;
  dRel: number;
  z: number;
  emph: boolean;
  evx: string;
  fadeIdx: number;
  snapIdx: number;
  runEnd: number;
  fx: Set<string>;
}

export interface ShysExactVisual {
  size: number;
  y: number;
  sx: number;
  ml: number;
  crack: number;
  warp: number;
  blur: number;
  vib: number;
  shake: number;
  rot: number;
  weight: number;
  light: boolean;
}

const BKEY: Record<string, 'crack' | 'pr' | 'breath' | 'vib' | 'shake'> = {
  crack: 'crack',
  warp: 'pr',
  blur: 'breath',
  vib: 'vib',
  shake: 'shake',
};

function mean(arr: number[]): number {
  if (arr.length === 0) return 0;
  return arr.reduce((s, v) => s + v, 0) / arr.length;
}

function sd(arr: number[]): number {
  if (arr.length === 0) return 1;
  const m = mean(arr);
  return Math.sqrt(mean(arr.map((v) => (v - m) ** 2))) || 1;
}

function mapRule(v: number, r: ShysExactRule): number {
  return mapRuleValue(v, r);
}

function findRule(rules: ShysExactRule[], id: string): ShysExactRule {
  return findRuleById(rules, id);
}

function fv(c: ShysRawChar, id: string, rules: ShysExactRule[]): number {
  const r = findRule(rules, id);
  const key = BKEY[id];
  const x = key ? c[key] || 0 : 0;
  const inMin = r.inMin ?? 0;
  const inMax = r.inMax ?? 1;
  return c.ov && c.ov[id] === 1 ? Math.max(x, inMin + 0.6 * (inMax - inMin)) : x;
}

/**
 * 原碼完整移植 analyze(take)：
 * - 逐字計算 start / end / st(半音) / sg(斷句段)
 * - dbRel / stRel 平滑化
 * - z-score 選強調字 (z > 0.8 且 ΔdB >= 3)
 * - 自動 fadeout 連鎖 & snap 連鎖 & runEnd
 * - 依優先順序 (crack > warp > vib > shake > blur) 與 budget 篩選 fx
 */
export function analyzeTakeExact(
  chars: ShysRawChar[],
  rules: ShysExactRule[],
  coh: ShysExactCoherence
): { tl: ShysAnalyzedChar[]; end: number; mDb: number; mF0: number } {
  if (!chars.length) return { tl: [], end: 0, mDb: 0, mF0: 100 };

  let s = 0;
  const tl: ShysAnalyzedChar[] = chars.map((c) => {
    s += +c.gap;
    const st = s;
    s += +c.d;
    return {
      ...c,
      start: st,
      end: s,
      st: 12 * Math.log2(c.f0 / 100),
      sg: 0,
      dbRel: 0,
      stRel: 0,
      dRel: 1,
      z: 0,
      emph: false,
      evx: '',
      fadeIdx: 0,
      snapIdx: 0,
      runEnd: s,
      fx: new Set<string>(),
    };
  });

  let g = 0;
  tl.forEach((c, i) => {
    if (i && c.gap >= coh.segTh) g++;
    c.sg = g;
  });

  const mDb = mean(tl.map((c) => c.db));
  const mSt = mean(tl.map((c) => c.st));
  const mD = mean(tl.map((c) => c.d));
  const smooth = (arr: number[]) =>
    arr.map((v, i) => {
      const nb = arr.slice(Math.max(0, i - 1), i + 2);
      return (1 - coh.smooth) * v + coh.smooth * mean(nb);
    });

  const dbRel = smooth(tl.map((c) => c.db - mDb));
  const stRel = smooth(tl.map((c) => c.st - mSt));
  tl.forEach((c, i) => {
    c.dbRel = dbRel[i];
    c.stRel = stRel[i];
    c.dRel = c.d / mD;
  });

  const zDb = sd(tl.map((c) => c.db));
  const zSt = sd(tl.map((c) => c.st));
  tl.forEach((c) => {
    c.z = (c.db - mDb) / zDb + (c.st - mSt) / zSt;
  });

  [...tl]
    .sort((a, b) => b.z - a.z)
    .slice(0, coh.highlight)
    .forEach((c) => {
      if (c.z > 0.8 && c.db - mDb >= 3) c.emph = true;
    });

  const fadeRule = findRule(rules, 'fadeout');
  tl.forEach((c, i) => {
    const pv = tl[i - 1];
    c.evx = c.ev && c.ev !== 'none' ? c.ev : '';
    c.fadeIdx = 0;
    c.snapIdx = 0;
    if (pv) {
      if (c.gap < 0.2 && c.db <= pv.db - 4) c.fadeIdx = 1;
      else if (c.gap < 0.2 && pv.fadeIdx > 0 && c.db <= pv.db + 1) c.fadeIdx = pv.fadeIdx + 1;
      if (pv.evx === 'snap' && c.gap < 0.5) c.snapIdx = pv.snapIdx + 1;
    }
    if (!c.evx && c.ev !== 'none' && c.fadeIdx > 0 && fadeRule.on) c.evx = 'fadeout';
    if (c.evx === 'fadeout' && !c.fadeIdx) c.fadeIdx = 1;
  });

  for (let i = tl.length - 1; i >= 0; i--) {
    const nx = tl[i + 1];
    tl[i].runEnd = nx && nx.evx && nx.evx === tl[i].evx && nx.gap < 0.3 ? nx.runEnd : tl[i].end;
  }

  const crackRule = findRule(rules, 'crack');
  const warpRule = findRule(rules, 'warp');
  const vibRule = findRule(rules, 'vib');
  const shakeRule = findRule(rules, 'shake');
  const blurRule = findRule(rules, 'blur');

  tl.forEach((c) => {
    const list: string[] = [];
    const ov = c.ov || {};
    const want = (rule: ShysExactRule, cond: boolean) =>
      rule.on && ov[rule.id] !== 0 && (cond || ov[rule.id] === 1);

    if (want(crackRule, c.crack > (crackRule.inMin ?? 0.15))) list.push('crack');
    if (want(warpRule, c.pr > (warpRule.inMin ?? 1.5))) list.push('warp');
    if (want(vibRule, c.vib > 0.05)) list.push('vib');
    if (want(shakeRule, c.shake > 0.05)) list.push('shake');
    if (want(blurRule, c.breath > 0.05)) list.push('blur');

    c.fx = selectCharEffectsByBudget(list, coh.budget, ov);
  });

  return { tl, end: s, mDb, mF0: 100 * Math.pow(2, mSt / 12) };
}

/**
 * 原碼完整移植 visual(c)：
 * 輸出數值可直接與《SHYS文字效果完整規格_我的參數.json》takes.*.expectedVisual 逐字核對
 */
export function computeVisualExact(
  c: ShysAnalyzedChar,
  rules: ShysExactRule[],
  coh?: Pick<ShysExactCoherence, 'upright'>
): ShysExactVisual {
  const kk = c.k == null ? 1 : c.k;
  const tn = findRule(rules, 'tone');
  const wt = findRule(rules, 'weight');
  const sz = findRule(rules, 'size');
  const yr = findRule(rules, 'y');
  const sxr = findRule(rules, 'sx');
  const gapr = findRule(rules, 'gap');
  const cr = findRule(rules, 'crack');
  const wr = findRule(rules, 'warp');
  const br = findRule(rules, 'blur');
  const vr = findRule(rules, 'vib');
  const sr = findRule(rules, 'shake');

  const em = wt.on && c.emph;
  let rot = 0;
  if (tn.on && !coh?.upright) {
    rot = c.tone === 2 ? -tn.outMax : c.tone === 4 ? tn.outMax : c.tone === 3 ? tn.outMax * 0.4 : 0;
  }

  return {
    size: (sz.on ? mapRule(c.dbRel, sz) : 46) * (em ? 1.12 : 1),
    y: yr.on ? mapRule(c.stRel, yr) : 0,
    sx: sxr.on ? mapRule(c.dRel, sxr) / 100 : 1,
    ml: gapr.on ? mapRule(c.gap, gapr) : 0,
    crack: c.fx.has('crack') ? mapRule(fv(c, 'crack', rules), cr) * kk : 0,
    warp: c.fx.has('warp') ? mapRule(fv(c, 'warp', rules), wr) * kk : 0,
    blur: c.fx.has('blur') ? mapRule(fv(c, 'blur', rules), br) * kk : 0,
    vib: c.fx.has('vib') ? mapRule(fv(c, 'vib', rules), vr) * kk : 0,
    shake: c.fx.has('shake') ? mapRule(fv(c, 'shake', rules), sr) * kk : 0,
    rot,
    weight: em ? wt.outMax : wt.on ? (wt.outMin ?? 500) : 700,
    light: c.tone === 0,
  };
}
