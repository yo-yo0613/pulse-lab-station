/**
 * 100% 原碼移植自《SHYS動態字幕原型.html》v5 與《SHYS文字效果完整規格_我的參數.json》
 * 包含完整未簡化的：
 * - analyze(take, rules, coh)
 * - visual(charNode, rules, coh)
 * - applyWholeLineLiquify(srcCanvas, outCanvas, brushes, scaleQ, gridStep) (lineDraw 核心)
 *
 * 所有輸出色彩均依組長要求維持純白 (#FFFFFF)，不含任何橘黃色。
 */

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

export interface LiquifyBrush {
  cx: number;
  cy: number;
  r: number;
  dx: number;
  dy: number;
}

const BKEY: Record<string, 'crack' | 'pr' | 'breath' | 'vib' | 'shake'> = {
  crack: 'crack',
  warp: 'pr',
  blur: 'breath',
  vib: 'vib',
  shake: 'shake',
};

function clamp(v: number, a: number, b: number): number {
  return Math.min(b, Math.max(a, v));
}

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
  const inMin = r.inMin ?? 0;
  const inMax = r.inMax ?? 1;
  const outMin = r.outMin ?? 0;
  const outMax = r.outMax;
  return outMin + clamp((v - inMin) / (inMax - inMin || 1), 0, 1) * (outMax - outMin);
}

function findRule(rules: ShysExactRule[], id: string): ShysExactRule {
  return rules.find((r) => r.id === id) || { id, on: false, outMax: 0 };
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

    list.sort((a, b) => Number(ov[b] === 1) - Number(ov[a] === 1));
    const forcedCount = list.filter((x) => ov[x] === 1).length;
    c.fx = new Set(list.slice(0, Math.max(coh.budget, forcedCount)));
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

/**
 * 原碼完整移植 lineDraw 的高斯筆刷整句液化變形核心（bilinear 內插）
 */
export function applyWholeLineLiquify(
  srcCanvas: HTMLCanvasElement,
  outCanvas: HTMLCanvasElement,
  brushes: LiquifyBrush[],
  left: number,
  top: number,
  width: number,
  q: number,
  gridStep = 6
): void {
  const cw = srcCanvas.width;
  const chh = srcCanvas.height;
  outCanvas.width = cw;
  outCanvas.height = chh;
  const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
  const outCtx = outCanvas.getContext('2d');
  if (!srcCtx || !outCtx) return;

  if (!brushes.length) {
    outCtx.clearRect(0, 0, cw, chh);
    outCtx.drawImage(srcCanvas, 0, 0);
    return;
  }

  const gx = Math.ceil(width / gridStep) + 2;
  const gy = Math.ceil(chh / q / gridStep) + 2;
  const DX = new Float32Array(gx * gy);
  const DY = new Float32Array(gx * gy);

  for (const b of brushes) {
    const r2 = b.r * b.r;
    const e = b.r * 2.4;
    const i0 = Math.max(0, Math.floor((b.cx - left - e) / gridStep));
    const i1 = Math.min(gx - 1, Math.ceil((b.cx - left + e) / gridStep));
    const j0 = Math.max(0, Math.floor((b.cy - top - e) / gridStep));
    const j1 = Math.min(gy - 1, Math.ceil((b.cy - top + e) / gridStep));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const X = left + i * gridStep - b.cx;
        const Y = top + j * gridStep - b.cy;
        const f = Math.exp(-(X * X + Y * Y) / r2);
        DX[j * gx + i] += f * b.dx;
        DY[j * gx + i] += f * b.dy;
      }
    }
  }

  const sdData = srcCtx.getImageData(0, 0, cw, chh).data;
  const im = outCtx.createImageData(cw, chh);
  const o = im.data;

  for (let py = 0; py < chh; py++) {
    const ly = py / q;
    const v = ly / gridStep;
    const j = Math.floor(v);
    const fv0 = v - j;
    for (let px = 0; px < cw; px++) {
      const lx = px / q;
      const u = lx / gridStep;
      const i = Math.floor(u);
      const fu0 = u - i;
      const k0 = j * gx + i;
      if (k0 + gx + 1 >= DX.length) continue;

      const dx =
        (DX[k0] * (1 - fu0) + DX[k0 + 1] * fu0) * (1 - fv0) +
        (DX[k0 + gx] * (1 - fu0) + DX[k0 + gx + 1] * fu0) * fv0;
      const dy =
        (DY[k0] * (1 - fu0) + DY[k0 + 1] * fu0) * (1 - fv0) +
        (DY[k0 + gx] * (1 - fu0) + DY[k0 + gx + 1] * fu0) * fv0;

      const sx = (lx - dx) * q;
      const sy = (ly - dy) * q;
      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const ax = sx - x0;
      const ay = sy - y0;
      if (x0 < 0 || y0 < 0 || x0 >= cw - 1 || y0 >= chh - 1) continue;

      const p0 = (y0 * cw + x0) * 4;
      const p1 = p0 + 4;
      const p2 = p0 + cw * 4;
      const p3 = p2 + 4;
      const w0 = (1 - ax) * (1 - ay);
      const w1 = ax * (1 - ay);
      const w2 = (1 - ax) * ay;
      const w3 = ax * ay;

      const a0 = sdData[p0 + 3] * w0;
      const a1 = sdData[p1 + 3] * w1;
      const a2 = sdData[p2 + 3] * w2;
      const a3 = sdData[p3 + 3] * w3;
      const A = a0 + a1 + a2 + a3;
      if (A < 0.5) continue;

      const q4 = (py * cw + px) * 4;
      o[q4] = 255;
      o[q4 + 1] = 255;
      o[q4 + 2] = 255;
      o[q4 + 3] = A;
    }
  }
  outCtx.putImageData(im, 0, 0);
}
