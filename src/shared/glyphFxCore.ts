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
