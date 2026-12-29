(function (globalScope) {
  'use strict';

  const MAX_GLYPH_CACHE = 48;
  const glyphCache = new Map();
  const angCache = new Map();
  let sharedFxCanvas = null;

  function clamp(val, min, max) {
    if (typeof val !== 'number' || !Number.isFinite(val)) return min;
    return Math.max(min, Math.min(max, val));
  }

  function shysRnd(n) {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  function shysEase(p) {
    const t = clamp(p, 0, 1);
    return 1 - Math.pow(1 - t, 3);
  }

  function parseHexRgb(hex) {
    const cfg = globalScope.ShysSubtitleConfig;
    if (cfg && typeof cfg.hexToRgb === 'function') {
      return cfg.hexToRgb(hex);
    }
    if (typeof hex === 'string' && /^#[0-9a-fA-F]{6}$/.test(hex)) {
      return {
        r: parseInt(hex.slice(1, 3), 16),
        g: parseInt(hex.slice(3, 5), 16),
        b: parseInt(hex.slice(5, 7), 16),
      };
    }
    return { r: 255, g: 255, b: 255 };
  }

  function resolveConfig(config) {
    const cfgMod = globalScope.ShysSubtitleConfig;
    if (cfgMod && typeof cfgMod.sanitizeConfig === 'function') {
      return cfgMod.sanitizeConfig(config);
    }
    return (
      config || {
        typography: {
          fontFamily: '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif',
          fontScalePct: 100,
          fontWeight: 600,
          color: '#FFFFFF',
          letterSpacingPx: 6,
          lineHeight: 1.25,
          positionBottomPct: 9,
          opacityPct: 100,
        },
        stroke: { enabled: true, color: '#000000', widthScalePct: 100 },
        shadow: { enabled: true, color: '#000000', intensityPct: 85, blurPx: 6, offsetXPx: 0, offsetYPx: 3 },
        animation: {
          enabled: true,
          primaryEffect: 'auto',
          effects: { spiky: true, ripple: true, bulge: true },
          speedPct: 100,
          durationMs: 565,
          intensityPct: 100,
          scalePct: 135,
          sensitivity: 1.15,
          triggerThreshold: 1.45,
          audioOffsetMs: -80,
        },
      }
    );
  }

  function buildCanvasFilterCss(config) {
    const cfg = resolveConfig(config);
    const parts = [];

    if (cfg.stroke.enabled && cfg.stroke.widthScalePct > 0) {
      const outlinePx = Math.max(0.5, Number(((1.5 * cfg.stroke.widthScalePct) / 100).toFixed(2)));
      const c = cfg.stroke.color;
      parts.push(
        `drop-shadow(${outlinePx}px 0 0 ${c})`,
        `drop-shadow(-${outlinePx}px 0 0 ${c})`,
        `drop-shadow(0 ${outlinePx}px 0 ${c})`,
        `drop-shadow(0 -${outlinePx}px 0 ${c})`
      );
    }

    if (cfg.shadow.enabled && cfg.shadow.intensityPct > 0) {
      const rgb = parseHexRgb(cfg.shadow.color);
      const alpha = clamp(cfg.shadow.intensityPct / 100, 0, 1).toFixed(2);
      parts.push(
        `drop-shadow(${cfg.shadow.offsetXPx}px ${cfg.shadow.offsetYPx}px ${cfg.shadow.blurPx}px rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha}))`
      );
    }

    return parts.length > 0 ? parts.join(' ') : 'none';
  }

  function getGlyphMask(ch, size, weight, fontFamily) {
    const qSize = Math.round(size / 2) * 2;
    const fam = fontFamily || '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';
    const key = `${ch}|${qSize}|${weight}|${fam}`;
    const existing = glyphCache.get(key);
    if (existing) {
      glyphCache.delete(key);
      glyphCache.set(key, existing);
      return existing;
    }

    const w = Math.max(8, Math.ceil(qSize * 2));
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
      x.fillText(ch, w / 2, h / 2 + qSize * 0.05);
      const img = x.getImageData(0, 0, w, h);
      if (img && img.data) {
        const d = img.data;
        for (let i = 0; i < w * h; i++) a[i] = d[i * 4 + 3];
      }
    }

    const mask = { w, h, a };
    glyphCache.set(key, mask);
    while (glyphCache.size > MAX_GLYPH_CACHE) {
      const oldest = glyphCache.keys().next().value;
      if (oldest !== undefined) glyphCache.delete(oldest);
      else break;
    }
    return mask;
  }

  function getAngleTable(W) {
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
    if (angCache.size > 12) {
      const oldest = angCache.keys().next().value;
      if (oldest !== undefined) angCache.delete(oldest);
    }
    return t;
  }

  function drawSpikyGlyph(cv, ch, size, weight, amt, T, seed, fontFamily, rgb) {
    const g = getGlyphMask(ch, size, weight, fontFamily);
    const { w: gw, h: gh, a } = g;
    const W = Math.max(12, Math.ceil(size * 2.9));
    const cx = W / 2;
    if (cv.width !== W || cv.height !== W) {
      cv.width = W;
      cv.height = W;
    }
    const x = cv.getContext('2d');
    if (!x) return { w: W, h: W };

    const ang = getAngleTable(W);
    const N = 360;
    const tab = new Float32Array(N);
    const fr = Math.floor(T * 20);
    for (let j = 0; j < 28; j++) {
      const c0 = Math.round(shysRnd(seed * 31 + j) * N);
      const h = 0.32 + 0.68 * shysRnd(seed * 17 + j * 5 + fr * 3);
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
    const R = rgb ? rgb.r : 255;
    const G = rgb ? rgb.g : 255;
    const B = rgb ? rgb.b : 255;
    for (let y = 0; y < W; y++) {
      for (let X = 0; X < W; X++) {
        const s = 1 + amt * tab[ang[y * W + X]];
        const ix = Math.round(hx + (X - cx) / s);
        const iy = Math.round(hy + (y - cx) / s);
        let al = 0;
        if (ix >= 0 && iy >= 0 && ix < gw && iy < gh) al = a[iy * gw + ix];
        const k = (y * W + X) * 4;
        o[k] = R;
        o[k + 1] = G;
        o[k + 2] = B;
        o[k + 3] = al;
      }
    }
    x.putImageData(out, 0, 0);
    return { w: W, h: W };
  }

  function drawRippleGlyph(cv, ch, size, weight, amt, T, fontFamily, rgb) {
    const g = getGlyphMask(ch, size, weight, fontFamily);
    const { w, h, a } = g;
    if (cv.width !== w || cv.height !== h) {
      cv.width = w;
      cv.height = h;
    }
    const x = cv.getContext('2d');
    if (!x) return { w, h };

    const out = x.createImageData(w, h);
    const o = out.data;
    const fr = Math.floor(T * 20);
    const dxr = new Float32Array(h);
    const R = rgb ? rgb.r : 255;
    const G = rgb ? rgb.g : 255;
    const B = rgb ? rgb.b : 255;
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
        o[k] = R;
        o[k + 1] = G;
        o[k + 2] = B;
        o[k + 3] = al;
      }
    }
    x.putImageData(out, 0, 0);
    return { w, h };
  }

  function drawBulgeGlyph(cv, ch, size, weight, amt, fontFamily, rgb) {
    const g = getGlyphMask(ch, size, weight, fontFamily);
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
    const R = rgb ? rgb.r : 255;
    const G = rgb ? rgb.g : 255;
    const B = rgb ? rgb.b : 255;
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
        o[k] = R;
        o[k + 1] = G;
        o[k + 2] = B;
        o[k + 3] = al;
      }
    }
    x.putImageData(out, 0, 0);
    return { w, h };
  }

  function renderSubtitleFrame(params) {
    const { ctx, width, height, dpr, charStates, now, spikeEnv, dramaMode, config, fxCanvas } = params;
    if (!ctx) return;

    const safeDpr = typeof dpr === 'number' && Number.isFinite(dpr) ? dpr : 1;
    const W = width;
    const H = height;
    const cfg = resolveConfig(config);

    ctx.save();
    ctx.setTransform(safeDpr, 0, 0, safeDpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    if (!Array.isArray(charStates) || charStates.length === 0) {
      ctx.restore();
      return;
    }

    const fontScale = cfg.typography.fontScalePct / 100;
    const baseSize = clamp(Math.round(W * 0.038 * fontScale), 18, 76);
    const isDemo = (dramaMode || 'demo') === 'demo';
    const maxLineW = W * 0.88;
    const letterGap = cfg.typography.letterSpacingPx;
    const globalOpacity = clamp(cfg.typography.opacityPct / 100, 0.2, 1);
    const animEnabled = cfg.animation.enabled;
    const speedMul = cfg.animation.speedPct / 100;
    const intensityMul = cfg.animation.intensityPct / 100;
    const rgb = parseHexRgb(cfg.typography.color);
    const fontFamily = cfg.typography.fontFamily;
    const scratchCanvas = fxCanvas || sharedFxCanvas || (sharedFxCanvas = document.createElement('canvas'));

    const items = charStates.map((st) => {
      const effectiveSizeMul = animEnabled ? st.sizeMul : 1.0;
      const effectiveSx = animEnabled ? st.sx : 1.0;
      const effectiveFx = animEnabled ? st.fx : 'none';
      const sz = clamp(Math.round(baseSize * effectiveSizeMul), 16, isDemo ? Math.round(74 * fontScale) : Math.round(58 * fontScale));
      const w =
        st.ch === ' '
          ? sz * 0.35
          : Math.max(8, sz * effectiveSx + (effectiveFx === 'spiky' ? sz * 0.42 + Math.max(0, letterGap - 6) : letterGap));
      return { st, sz, w, effectiveSx, effectiveFx };
    });

    const totalW = items.reduce((acc, it) => acc + it.w, 0);
    const fitScale = totalW > maxLineW ? maxLineW / totalW : 1;
    const renderedW = totalW * fitScale;
    let curX = (W - renderedW) / 2;
    const baseY = H * clamp(0.68 - (cfg.typography.lineHeight - 1.25) * 0.08, 0.48, 0.78);
    const T = (now / 1000) * speedMul;

    for (let i = 0; i < items.length; i++) {
      const { st, sz, w, effectiveSx, effectiveFx } = items[i];
      const drawW = w * fitScale;
      const drawSz = Math.max(16, sz * fitScale);
      const cx = curX + drawW / 2;
      curX += drawW;

      if (!st.ch || !st.ch.trim()) continue;

      const age = (now - (st.bornAt || now)) / 1000;
      const popDur = 0.14 / Math.max(0.3, speedMul);
      const pop = animEnabled ? shysEase(age / popDur) : 1;
      const enterY = animEnabled ? (1 - pop) * 14 : 0;
      const yOff = animEnabled ? st.yOff * fitScale : 0;
      const cy = baseY + yOff + enterY;

      ctx.save();
      ctx.translate(cx, cy);
      if (animEnabled && st.rot !== 0) {
        ctx.rotate((st.rot * Math.PI) / 180);
      }

      const burstBoost =
        animEnabled && effectiveFx === 'spiky' && spikeEnv && spikeEnv.active
          ? 1 + 0.12 * intensityMul * spikeEnv.amplitude
          : 1;
      ctx.scale(effectiveSx * burstBoost, burstBoost);
      ctx.globalAlpha = clamp(st.alpha * (0.35 + 0.65 * pop) * globalOpacity, 0.15, 1);

      const drawWeight =
        st.fx !== 'none' || st.weight >= 800 ? st.weight : cfg.typography.fontWeight;

      if (effectiveFx === 'spiky') {
        const amt = clamp(
          st.fxAmt * intensityMul * (spikeEnv && spikeEnv.active ? 0.85 + 0.45 * spikeEnv.amplitude : 0.72),
          0.2,
          1.15
        );
        const dim = drawSpikyGlyph(scratchCanvas, st.ch, drawSz, drawWeight, amt, T, st.idx + 3, fontFamily, rgb);
        ctx.drawImage(scratchCanvas, -dim.w / 2, -dim.h / 2);
      } else if (effectiveFx === 'ripple') {
        const dim = drawRippleGlyph(
          scratchCanvas,
          st.ch,
          drawSz,
          drawWeight,
          clamp(st.fxAmt * intensityMul, 0.8, 6.0),
          T,
          fontFamily,
          rgb
        );
        ctx.drawImage(scratchCanvas, -dim.w / 2, -dim.h / 2);
      } else if (effectiveFx === 'bulge') {
        const dim = drawBulgeGlyph(
          scratchCanvas,
          st.ch,
          drawSz,
          drawWeight,
          clamp(st.fxAmt * intensityMul, 0.15, 0.85),
          fontFamily,
          rgb
        );
        ctx.drawImage(scratchCanvas, -dim.w / 2, -dim.h / 2);
      } else {
        if (st.blur > 0.2) {
          ctx.filter = `blur(${st.blur.toFixed(1)}px)`;
        }
        ctx.font = `${drawWeight} ${drawSz.toFixed(1)}px ${fontFamily}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (cfg.stroke.enabled && cfg.stroke.widthScalePct > 0) {
          ctx.lineJoin = 'round';
          ctx.miterLimit = 2;
          ctx.strokeStyle = cfg.stroke.color;
          const baseStroke = Math.max(3, drawSz * 0.16);
          ctx.lineWidth = Math.max(0.5, (baseStroke * cfg.stroke.widthScalePct) / 100);
          ctx.strokeText(st.ch, 0, drawSz * 0.04);
        }
        ctx.fillStyle = cfg.typography.color;
        ctx.fillText(st.ch, 0, drawSz * 0.04);
      }

      ctx.restore();
    }

    ctx.restore();
  }

  const api = {
    shysRnd,
    shysEase,
    buildCanvasFilterCss,
    getGlyphMask,
    drawSpikyGlyph,
    drawRippleGlyph,
    drawBulgeGlyph,
    renderSubtitleFrame,
  };

  globalScope.ShysSubtitleRenderer = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
