export interface GlyphMask {
  w: number;
  h: number;
  a: Uint8ClampedArray;
}

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface GlyphPerformanceProfile {
  id: 'web-quality' | 'extension-realtime';
  spikyRays: number;
  spikyBaseHeight: number;
  spikyVarHeight: number;
  fxFps: number;
  spikyCanvasScale: number;
  minSpikyCanvasPx: number;
  quantizeSizeStep: number;
  maxAngleCache: number;
  baselineYOffsetRatio: number;
}

export const WEB_QUALITY_PROFILE: GlyphPerformanceProfile = Object.freeze({
  id: 'web-quality',
  spikyRays: 30,
  spikyBaseHeight: 0.3,
  spikyVarHeight: 0.7,
  fxFps: 24,
  spikyCanvasScale: 3.1,
  minSpikyCanvasPx: 8,
  quantizeSizeStep: 0.1,
  maxAngleCache: 16,
  baselineYOffsetRatio: 0.06,
});

export const EXTENSION_REALTIME_PROFILE: GlyphPerformanceProfile = Object.freeze({
  id: 'extension-realtime',
  spikyRays: 28,
  spikyBaseHeight: 0.32,
  spikyVarHeight: 0.68,
  fxFps: 20,
  spikyCanvasScale: 2.9,
  minSpikyCanvasPx: 12,
  quantizeSizeStep: 2,
  maxAngleCache: 12,
  baselineYOffsetRatio: 0.05,
});

export const PERFORMANCE_PROFILES = Object.freeze({
  web: WEB_QUALITY_PROFILE,
  extension: EXTENSION_REALTIME_PROFILE,
});

export const EFFECT_REGISTRY = Object.freeze([
  { id: 'spiky', label: '爆裂尖刺（Spiky）', defaultAmt: 0.64 },
  { id: 'ripple', label: '高頻抖動波紋（Ripple）', defaultAmt: 2.0 },
  { id: 'bulge', label: '持續膨脹（Bulge）', defaultAmt: 0.38 },
  { id: 'liquify', label: '液化流體扭曲（Liquify）', defaultAmt: 8.0 },
] as const);

const MAX_GLYPH_CACHE = 48;
const glyphCache = new Map<string, GlyphMask>();
const angCache = new Map<number, Int16Array>();

const DEFAULT_FONT_FAMILY = '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';
const WHITE_RGB: RgbColor = { r: 255, g: 255, b: 255 };

export function shysRnd(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export function shysEase(p: number): number {
  const t = Math.max(0, Math.min(1, p));
  return 1 - Math.pow(1 - t, 3);
}

export function shysClamp(v: number, a: number, b: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return a;
  return Math.min(b, Math.max(a, v));
}

export function shysMap(
  v: number,
  inMin: number,
  inMax: number,
  outMin: number,
  outMax: number
): number {
  const denom = inMax - inMin || 1;
  return outMin + shysClamp((v - inMin) / denom, 0, 1) * (outMax - outMin);
}

export function getGlyphMask(
  ch: string,
  size: number,
  weight: number,
  fontFamily: string = DEFAULT_FONT_FAMILY,
  profile: GlyphPerformanceProfile = EXTENSION_REALTIME_PROFILE
): GlyphMask {
  const qSize =
    profile.quantizeSizeStep >= 1
      ? Math.round(size / profile.quantizeSizeStep) * profile.quantizeSizeStep
      : Number(size.toFixed(1));
  const fam = fontFamily || DEFAULT_FONT_FAMILY;
  const key = `${ch}|${qSize}|${weight}|${fam}|${profile.id}`;
  const existing = glyphCache.get(key);
  if (existing) {
    glyphCache.delete(key);
    glyphCache.set(key, existing);
    return existing;
  }

  const w = Math.max(profile.id === 'web-quality' ? 4 : 8, Math.ceil(qSize * 2));
  const h = w;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true });
  const a = new Uint8ClampedArray(w * h);
  if (x) {
    x.font = `${weight} ${qSize}px ${fam}`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillStyle = '#FFFFFF';
    x.fillText(ch, w / 2, h / 2 + qSize * profile.baselineYOffsetRatio);
    const img = x.getImageData(0, 0, w, h);
    if (img && img.data) {
      const d = img.data;
      for (let i = 0; i < w * h; i++) a[i] = d[i * 4 + 3];
    }
  }

  const mask: GlyphMask = { w, h, a };
  glyphCache.set(key, mask);
  while (glyphCache.size > MAX_GLYPH_CACHE) {
    const oldest = glyphCache.keys().next().value;
    if (oldest !== undefined) glyphCache.delete(oldest);
    else break;
  }
  return mask;
}

function getAngleTable(W: number, maxCache: number): Int16Array {
  const cached = angCache.get(W);
  if (cached) return cached;
  const cx = W / 2;
  const t = new Int16Array(W * W);
  for (let y = 0; y < W; y++) {
    for (let X = 0; X < W; X++) {
      const dx = X - cx;
      const dy = y - cx;
      t[y * W + X] = (((Math.atan2(dy, dx) / (2 * Math.PI)) * 360 + 360) % 360) | 0;
    }
  }
  angCache.set(W, t);
  if (angCache.size > maxCache) {
    const oldest = angCache.keys().next().value;
    if (oldest !== undefined) angCache.delete(oldest);
  }
  return t;
}

export function drawSpikyGlyph(
  cv: HTMLCanvasElement,
  ch: string,
  size: number,
  weight: number,
  amt: number,
  T: number,
  seed: number,
  fontFamily: string = DEFAULT_FONT_FAMILY,
  rgb: RgbColor = WHITE_RGB,
  profile: GlyphPerformanceProfile = EXTENSION_REALTIME_PROFILE
): { w: number; h: number } {
  const g = getGlyphMask(ch, size, weight, fontFamily, profile);
  const { w: gw, h: gh, a } = g;
  const W = Math.max(profile.minSpikyCanvasPx, Math.ceil(size * profile.spikyCanvasScale));
  const cx = W / 2;
  if (cv.width !== W || cv.height !== W) {
    cv.width = W;
    cv.height = W;
  }
  const x = cv.getContext('2d');
  if (!x) return { w: W, h: W };

  const ang = getAngleTable(W, profile.maxAngleCache);
  const N = 360;
  const tab = new Float32Array(N);
  const fr = Math.floor(T * profile.fxFps);
  for (let j = 0; j < profile.spikyRays; j++) {
    const c0 = Math.round(shysRnd(seed * 31 + j) * N);
    const h =
      profile.spikyBaseHeight + profile.spikyVarHeight * shysRnd(seed * 17 + j * 5 + fr * 3);
    const wd = 2 + shysRnd(seed + j * 9) * 3.5;
    for (let o = -Math.ceil(wd); o <= Math.ceil(wd); o++) {
      const v = h * Math.pow(Math.max(0, 1 - Math.abs(o) / wd), 1.4);
      const k = (c0 + o + N * 2) % N;
      if (v > tab[k]) tab[k] = v;
    }
  }

  const out = x.createImageData(W, W);
  const o = out.data;
  const hx = gw / 2;
  const hy = gh / 2;
  for (let y = 0; y < W; y++) {
    for (let X = 0; X < W; X++) {
      const s = 1 + amt * tab[ang[y * W + X]];
      const ix = Math.round(hx + (X - cx) / s);
      const iy = Math.round(hy + (y - cx) / s);
      let al = 0;
      if (ix >= 0 && iy >= 0 && ix < gw && iy < gh) al = a[iy * gw + ix];
      const k = (y * W + X) * 4;
      o[k] = rgb.r;
      o[k + 1] = rgb.g;
      o[k + 2] = rgb.b;
      o[k + 3] = al;
    }
  }
  x.putImageData(out, 0, 0);
  return { w: W, h: W };
}

export function drawRippleGlyph(
  cv: HTMLCanvasElement,
  ch: string,
  size: number,
  weight: number,
  amt: number,
  T: number,
  fontFamily: string = DEFAULT_FONT_FAMILY,
  rgb: RgbColor = WHITE_RGB,
  profile: GlyphPerformanceProfile = EXTENSION_REALTIME_PROFILE
): { w: number; h: number } {
  const g = getGlyphMask(ch, size, weight, fontFamily, profile);
  const { w, h, a } = g;
  if (cv.width !== w || cv.height !== h) {
    cv.width = w;
    cv.height = h;
  }
  const x = cv.getContext('2d');
  if (!x) return { w, h };

  const out = x.createImageData(w, h);
  const o = out.data;
  const fr = Math.floor(T * profile.fxFps);
  const dxr = new Float32Array(h);
  for (let y = 0; y < h; y++) {
    dxr[y] = amt * (Math.sin(y * 0.45 + fr * 1.9) * 0.6 + (shysRnd(y * 3.1 + fr) - 0.5) * 0.9);
  }
  for (let y = 0; y < h; y++) {
    for (let X = 0; X < w; X++) {
      const sx = Math.round(X + dxr[y]);
      const sy = Math.round(y + amt * 0.7 * Math.sin(X * 0.5 + fr * 1.5));
      let al = 0;
      if (sx >= 0 && sy >= 0 && sx < w && sy < h) al = a[sy * w + sx];
      const k = (y * w + X) * 4;
      o[k] = rgb.r;
      o[k + 1] = rgb.g;
      o[k + 2] = rgb.b;
      o[k + 3] = al;
    }
  }
  x.putImageData(out, 0, 0);
  return { w, h };
}

export function drawBulgeGlyph(
  cv: HTMLCanvasElement,
  ch: string,
  size: number,
  weight: number,
  amt: number,
  fontFamily: string = DEFAULT_FONT_FAMILY,
  rgb: RgbColor = WHITE_RGB,
  profile: GlyphPerformanceProfile = EXTENSION_REALTIME_PROFILE
): { w: number; h: number } {
  const g = getGlyphMask(ch, size, weight, fontFamily, profile);
  const { w, h, a } = g;
  if (cv.width !== w || cv.height !== h) {
    cv.width = w;
    cv.height = h;
  }
  const x = cv.getContext('2d');
  if (!x) return { w, h };

  const out = x.createImageData(w, h);
  const o = out.data;
  const cx = w / 2;
  const cy = h / 2 + size * 0.04;
  const R0 = size * 0.62;
  for (let y = 0; y < h; y++) {
    for (let X = 0; X < w; X++) {
      const dx = X - cx;
      const dy = y - cy;
      const r = Math.sqrt(dx * dx + dy * dy) / R0;
      const f = r < 1 ? 1 - amt * (1 - r * r) : 1;
      const sx = cx + dx * f;
      const sy = cy + dy * f;
      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const fx = sx - x0;
      const fy = sy - y0;
      let al = 0;
      if (x0 >= 0 && y0 >= 0 && x0 < w - 1 && y0 < h - 1) {
        const i0 = y0 * w + x0;
        al =
          (a[i0] * (1 - fx) + a[i0 + 1] * fx) * (1 - fy) +
          (a[i0 + w] * (1 - fx) + a[i0 + w + 1] * fx) * fy;
      }
      const k = (y * w + X) * 4;
      o[k] = rgb.r;
      o[k + 1] = rgb.g;
      o[k + 2] = rgb.b;
      o[k + 3] = al;
    }
  }
  x.putImageData(out, 0, 0);
  return { w, h };
}

export function drawLiquifyGlyph(
  cv: HTMLCanvasElement,
  ch: string,
  size: number,
  weight: number,
  amt: number,
  flow: number,
  seed: number,
  tex = 1.3,
  fontFamily: string = DEFAULT_FONT_FAMILY,
  rgb: RgbColor = WHITE_RGB,
  profile: GlyphPerformanceProfile = WEB_QUALITY_PROFILE
): { w: number; h: number } {
  const g = getGlyphMask(ch, size, weight, fontFamily, profile);
  const { w, h, a } = g;
  if (cv.width !== w || cv.height !== h) {
    cv.width = w;
    cv.height = h;
  }
  const x = cv.getContext('2d');
  if (!x) return { w, h };

  const out = x.createImageData(w, h);
  const o = out.data;
  const B: Array<{ cx: number; cy: number; r2: number; dx: number; dy: number; tw: number }> = [];
  for (let j = 0; j < 3; j++) {
    const an = shysRnd(seed * 3 + j * 11) * Math.PI * 2 + flow * (j % 2 ? 1.3 : -1.1);
    B.push({
      cx: w / 2 + (shysRnd(seed * 13 + j) - 0.5) * size * 0.6,
      cy: h / 2 + (shysRnd(seed * 17 + j) - 0.5) * size * 0.6,
      r2: Math.pow(size * tex * (0.35 + shysRnd(seed * 7 + j * 3) * 0.35), 2),
      dx: Math.cos(an),
      dy: Math.sin(an),
      tw: (shysRnd(seed + j * 5) - 0.5) * 1.6,
    });
  }

  for (let y = 0; y < h; y++) {
    for (let X = 0; X < w; X++) {
      let Dx = 0;
      let Dy = 0;
      for (const b of B) {
        const ex = X - b.cx;
        const ey = y - b.cy;
        const q = Math.exp(-(ex * ex + ey * ey) / b.r2);
        const r = Math.sqrt(b.r2);
        Dx += q * (b.dx - (b.tw * ey) / r);
        Dy += q * (b.dy + (b.tw * ex) / r);
      }
      const sx = X - Dx * amt;
      const sy = y - Dy * amt;
      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const fx = sx - x0;
      const fy = sy - y0;
      let al = 0;
      if (x0 >= 0 && y0 >= 0 && x0 < w - 1 && y0 < h - 1) {
        const i0 = y0 * w + x0;
        al =
          (a[i0] * (1 - fx) + a[i0 + 1] * fx) * (1 - fy) +
          (a[i0 + w] * (1 - fx) + a[i0 + w + 1] * fx) * fy;
      }
      const k = (y * w + X) * 4;
      o[k] = rgb.r;
      o[k + 1] = rgb.g;
      o[k + 2] = rgb.b;
      o[k + 3] = al;
    }
  }
  x.putImageData(out, 0, 0);
  return { w, h };
}

export interface LiquifyBrush {
  cx: number;
  cy: number;
  r: number;
  dx: number;
  dy: number;
}

export interface WholeLineBrushInput {
  cx: number;
  cy: number;
  fontSizePx: number;
  stRel: number;
  warpStrengthPx: number;
  tone?: number;
  flowSec: number;
  progress?: number;
  appearAlpha?: number;
}

export interface WholeLineBrushDetail extends LiquifyBrush {
  slope: number;
  slopePushPx: number;
  phaseRad: number;
  active: boolean;
}

export const WHOLE_LINE_LIQUIFY_DEFAULTS = Object.freeze({
  brushRadiusFactor: 1.3,
  slopeGain: 0.45,
  gridStepPx: 6,
  cutoffMultiplier: 2.4,
  minActiveDisplacementPx: 0.15,
});

/**
 * 完整移植自《SHYS語調液化規格.json》之整句高斯筆刷計算（lineDraw 核心）：
 * - 依前後字相對音高斜率（slope）產生整句連貫推力 ct = clamp(slope,-4,4)/4 * warpOutMax * slopeGain * ap
 * - 疊加字內音高起伏推力 a = warpStrengthPx * ease(p) 與中文二聲/四聲偏置 toneBias (-0.6 / +0.6)
 * - 筆刷半徑 r = fontSize * (0.7 + 0.6 * tex) + 8，字與字之間筆刷重疊形成連續語調曲線
 */
export function buildWholeLineLiquifyBrushes(
  chars: readonly WholeLineBrushInput[],
  options?: {
    warpOutMax?: number;
    tex?: number;
    slopeGain?: number;
    seedOffset?: number;
    minActiveDisplacementPx?: number;
    includeInactive?: boolean;
  }
): WholeLineBrushDetail[] {
  if (!chars || chars.length === 0) return [];
  const warpOutMax =
    typeof options?.warpOutMax === 'number' && Number.isFinite(options.warpOutMax)
      ? options.warpOutMax
      : 20;
  const tex =
    typeof options?.tex === 'number' && Number.isFinite(options.tex)
      ? options.tex
      : WHOLE_LINE_LIQUIFY_DEFAULTS.brushRadiusFactor;
  const slopeGain =
    typeof options?.slopeGain === 'number' && Number.isFinite(options.slopeGain)
      ? options.slopeGain
      : WHOLE_LINE_LIQUIFY_DEFAULTS.slopeGain;
  const seedOffset =
    typeof options?.seedOffset === 'number' && Number.isFinite(options.seedOffset)
      ? options.seedOffset
      : 0;
  const minActive =
    typeof options?.minActiveDisplacementPx === 'number' &&
    Number.isFinite(options.minActiveDisplacementPx)
      ? options.minActiveDisplacementPx
      : WHOLE_LINE_LIQUIFY_DEFAULTS.minActiveDisplacementPx;
  const includeInactive = Boolean(options?.includeInactive);

  const sv = chars.map((c) => (Number.isFinite(c.stRel) ? c.stRel : 0));
  const result: WholeLineBrushDetail[] = [];

  for (let j = 0; j < chars.length; j++) {
    const c = chars[j];
    const p = typeof c.progress === 'number' && Number.isFinite(c.progress) ? c.progress : 1;
    const ap =
      typeof c.appearAlpha === 'number' && Number.isFinite(c.appearAlpha) ? c.appearAlpha : 1;
    const a = c.warpStrengthPx > 0 ? c.warpStrengthPx * shysEase(p) : 0;
    const j0 = Math.max(0, j - 1);
    const j1 = Math.min(chars.length - 1, j + 1);
    const slope = (sv[j1] - sv[j0]) / (j1 - j0 || 1);
    const ct = (shysClamp(slope, -4, 4) / 4) * warpOutMax * slopeGain * ap;
    const slopePushPx = -ct;
    const phaseRad = shysRnd(j * 7 + 3 + seedOffset) * 6.283 + c.flowSec * (j % 2 ? 1.3 : -1.1);
    const tb = c.tone === 2 ? -0.6 : c.tone === 4 ? 0.6 : 0;
    const dx = a * Math.cos(phaseRad) * 0.8;
    const dy = slopePushPx + a * (tb + Math.sin(phaseRad) * 0.8);
    const r = c.fontSizePx * (0.7 + 0.6 * tex) + 8;
    const active = Math.abs(dx) + Math.abs(dy) > minActive;

    if (active || includeInactive) {
      result.push({
        cx: c.cx,
        cy: c.cy,
        r,
        dx,
        dy,
        slope,
        slopePushPx,
        phaseRad,
        active,
      });
    }
  }

  return result;
}

/**
 * 完整移植自《SHYS語調液化規格.json》之整句高斯位移場變形（bilinear 雙線性取樣）：
 * - 嚴格保留來源像素 RGB 與黑色描邊（alpha 加權平均），不覆寫為純白
 * - 格點步距預設 6px，筆刷截斷半徑 2.4 * r
 */
export function applyWholeLineLiquify(
  srcCanvas: HTMLCanvasElement,
  outCanvas: HTMLCanvasElement,
  brushes: readonly LiquifyBrush[],
  left: number,
  top: number,
  width: number,
  q: number,
  gridStep = WHOLE_LINE_LIQUIFY_DEFAULTS.gridStepPx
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
    const e = b.r * WHOLE_LINE_LIQUIFY_DEFAULTS.cutoffMultiplier;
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
      o[q4] = (sdData[p0] * a0 + sdData[p1] * a1 + sdData[p2] * a2 + sdData[p3] * a3) / A;
      o[q4 + 1] =
        (sdData[p0 + 1] * a0 + sdData[p1 + 1] * a1 + sdData[p2 + 1] * a2 + sdData[p3 + 1] * a3) / A;
      o[q4 + 2] =
        (sdData[p0 + 2] * a0 + sdData[p1 + 2] * a1 + sdData[p2 + 2] * a2 + sdData[p3 + 2] * a3) / A;
      o[q4 + 3] = A;
    }
  }
  outCtx.putImageData(im, 0, 0);
}
