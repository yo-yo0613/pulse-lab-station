import { hexToRgb, sanitizeConfig, type SubtitleConfig } from './subtitleConfig';
import {
  computeBaselineOffsetPx,
  computeCharAdvancePx,
  findRuleById,
  isLatinOrAsciiChar,
  measureCharVisualUnits,
  measureTextVisualUnits,
} from './subtitleRules';
import {
  applyWholeLineLiquify,
  buildWholeLineLiquifyBrushes,
  drawBulgeGlyph,
  drawLiquifyGlyph,
  drawRippleGlyph,
  drawSpikyGlyph,
  EFFECT_REGISTRY,
  EXTENSION_REALTIME_PROFILE,
  getGlyphMask,
  PERFORMANCE_PROFILES,
  shysClamp,
  shysEase,
  shysRnd,
  WHOLE_LINE_LIQUIFY_DEFAULTS,
  type GlyphPerformanceProfile,
} from './glyphFxCore';

export interface SubtitleCharState {
  ch: string;
  idx: number;
  bornAt?: number;
  sizeMul: number;
  sx: number;
  sy?: number;
  weight: number;
  yOff: number;
  txOff?: number;
  ml?: number;
  rot: number;
  alpha: number;
  blur: number;
  shakePx?: number;
  vibPx?: number;
  echoPx?: number;
  fontOverride?: string;
  fx: 'none' | 'spiky' | 'ripple' | 'bulge' | 'liquify' | string;
  fxAmt: number;
  stRel?: number;
  warpStrength?: number;
  tone?: number;
  endSec?: number;
  skewDeg?: number;
  swayDeg?: number;
  splitOffsetPx?: number;
  explodeSpread?: number;
  keepMotion?: boolean;
}

export interface RenderSubtitleFrameParams {
  ctx: CanvasRenderingContext2D | null;
  width: number;
  height: number;
  dpr?: number;
  charStates: SubtitleCharState[];
  now: number;
  spikeEnv?: { active: boolean; amplitude: number } | null;
  dramaMode?: 'demo' | 'balanced' | string;
  config?: unknown;
  fxCanvas?: HTMLCanvasElement | null;
  profile?: GlyphPerformanceProfile;
  anchorMode?: 'center' | 'fixed-left';
}

let sharedFxCanvas: HTMLCanvasElement | null = null;
let sharedLineWarpCanvas: HTMLCanvasElement | null = null;

export function buildCanvasFilterCss(config?: unknown): string {
  const cfg: SubtitleConfig = sanitizeConfig(config);
  const parts: string[] = [];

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
    const rgb = hexToRgb(cfg.shadow.color);
    const alpha = shysClamp(cfg.shadow.intensityPct / 100, 0, 1).toFixed(2);
    parts.push(
      `drop-shadow(${cfg.shadow.offsetXPx}px ${cfg.shadow.offsetYPx}px ${cfg.shadow.blurPx}px rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha}))`
    );
  }

  return parts.length > 0 ? parts.join(' ') : 'none';
}

export function renderSubtitleFrame(params: RenderSubtitleFrameParams): void {
  const {
    ctx,
    width,
    height,
    dpr,
    charStates,
    now,
    spikeEnv,
    dramaMode,
    config,
    fxCanvas,
    profile,
  } = params;
  if (!ctx) return;

  const safeDpr = typeof dpr === 'number' && Number.isFinite(dpr) ? dpr : 1;
  const W = width;
  const H = height;
  const cfg = sanitizeConfig(config);
  const activeProfile = profile || EXTENSION_REALTIME_PROFILE;

  ctx.save();
  ctx.setTransform(safeDpr, 0, 0, safeDpr, 0, 0);
  ctx.clearRect(0, 0, W, H);

  if (!Array.isArray(charStates) || charStates.length === 0) {
    ctx.restore();
    return;
  }

  const fontScale = cfg.typography.fontScalePct / 100;
  const coh = cfg.coordination;
  const sizeRule = findRuleById(cfg.rules, 'size');
  const crackRule = findRuleById(cfg.rules, 'crack');
  const warpRule = findRuleById(cfg.rules, 'warp');
  const minFontPx = sizeRule.on
    ? Math.max(16, Math.round((sizeRule.outMin ?? 38) * 0.55 * fontScale))
    : 18;
  const maxFontPx = sizeRule.on
    ? Math.max(minFontPx + 8, Math.round((sizeRule.outMax ?? 100) * 0.74 * fontScale))
    : Math.round(74 * fontScale);
  const baseSize = shysClamp(Math.round(W * 0.038 * fontScale), minFontPx, Math.min(maxFontPx, 76));
  const isDemo = (dramaMode || 'demo') === 'demo';
  const maxLineW = W * 0.88;
  const letterGap = cfg.typography.letterSpacingPx;
  const globalOpacity = shysClamp(cfg.typography.opacityPct / 100, 0.2, 1);
  const animEnabled = cfg.animation.enabled;
  const useWholeLineLiquify =
    animEnabled &&
    coh.lineWarp &&
    warpRule.on &&
    charStates.some((st) => typeof st.stRel === 'number' || (st.warpStrength || 0) > 0);
  const speedMul = cfg.animation.speedPct / 100;
  const intensityMul = cfg.animation.intensityPct / 100;
  const crackScale = crackRule.on ? shysClamp((crackRule.outMax || 1.6) / 1.6, 0.2, 2.0) : 0;
  const rgb = hexToRgb(cfg.typography.color);
  const fontFamily = cfg.typography.fontFamily;
  const scratchCanvas =
    fxCanvas || sharedFxCanvas || (sharedFxCanvas = document.createElement('canvas'));

  const items = charStates.map((st) => {
    const effectiveSizeMul = animEnabled && sizeRule.on ? st.sizeMul : 1.0;
    const effectiveSx = animEnabled ? st.sx : 1.0;
    const effectiveFx = animEnabled
      ? st.fx === 'spiky' && !crackRule.on
        ? 'none'
        : st.fx
      : 'none';
    const sz = shysClamp(
      Math.round(baseSize * effectiveSizeMul),
      minFontPx,
      isDemo ? maxFontPx : Math.min(maxFontPx, Math.round(58 * fontScale))
    );
    const ml = animEnabled ? Math.max(0, st.ml || 0) : 0;
    let measuredW: number | null = null;
    if (st.ch !== ' ' && isLatinOrAsciiChar(st.ch) && typeof ctx.measureText === 'function') {
      ctx.font = `${st.weight} ${sz}px ${fontFamily}`;
      const metrics = ctx.measureText(st.ch);
      if (metrics && typeof metrics.width === 'number' && metrics.width > 2) {
        measuredW = metrics.width;
      }
    }
    const w = computeCharAdvancePx(
      st.ch,
      sz,
      effectiveSx,
      effectiveFx,
      letterGap,
      coh.noOv,
      measuredW
    );
    return { st, sz, w, ml, effectiveSx, effectiveFx };
  });

  const totalW = items.reduce((acc, it) => acc + it.ml + it.w, 0);
  const fitScale = totalW > maxLineW ? maxLineW / totalW : 1;
  const renderedW = totalW * fitScale;
  const refFixedW = Math.min(maxLineW, (baseSize + Math.max(0, letterGap)) * 10);
  let curX =
    params.anchorMode === 'fixed-left' && totalW <= maxLineW
      ? Math.max((W - maxLineW) / 2, (W - refFixedW) / 2)
      : (W - renderedW) / 2;
  const baseY = H * shysClamp(0.68 - (cfg.typography.lineHeight - 1.25) * 0.08, 0.48, 0.78);
  const maxDrawSz = items.reduce((m, it) => Math.max(m, Math.max(16, it.sz * fitScale)), 16);
  const T = (now / 1000) * speedMul;
  const isHoldMode = cfg.animation.playbackMode === 'hold';
  const holdDurSec = Math.max(0.14, cfg.animation.durationMs / 1000 / Math.max(0.3, speedMul));

  const positions = items.map((it) => {
    const drawMl = it.ml * fitScale;
    const drawW = it.w * fitScale;
    const drawSz = Math.max(16, it.sz * fitScale);
    const cx = curX + drawMl + drawW / 2;
    curX += drawMl + drawW;
    const yOff = animEnabled ? it.st.yOff * fitScale : 0;
    const baseAlignOff = computeBaselineOffsetPx(maxDrawSz, drawSz, coh.base, coh.bm);
    return { ...it, drawW, drawSz, cx, yOff, baseAlignOff };
  });

  // 協調規則 curve：僅在有實際音高起伏且環境支援 Path API 時繪製整句平滑語調曲線（避免影響無 f0 的外掛平直線）
  if (coh.curve && positions.length >= 2 && typeof ctx.beginPath === 'function') {
    const pts = positions.filter((p) => p.st.ch && p.st.ch.trim());
    if (pts.length >= 2 && pts.some((p) => Math.abs(p.yOff) > 1)) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(pts[0].cx, baseY + pts[0].yOff + pts[0].baseAlignOff);
      for (let i = 1; i < pts.length; i++) {
        const prev = pts[i - 1];
        const curr = pts[i];
        const midX = (prev.cx + curr.cx) / 2;
        const midY =
          (baseY + prev.yOff + prev.baseAlignOff + baseY + curr.yOff + curr.baseAlignOff) / 2;
        ctx.quadraticCurveTo(prev.cx, baseY + prev.yOff + prev.baseAlignOff, midX, midY);
      }
      const last = pts[pts.length - 1];
      ctx.lineTo(last.cx, baseY + last.yOff + last.baseAlignOff);
      ctx.strokeStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${(0.28 * globalOpacity).toFixed(2)})`;
      ctx.lineWidth = 2;
      if (typeof ctx.setLineDash === 'function') ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.restore();
    }
  }

  for (let i = 0; i < positions.length; i++) {
    const { st, drawSz, cx, yOff, baseAlignOff, effectiveSx, effectiveFx } = positions[i];

    if (!st.ch || !st.ch.trim()) continue;

    const age = Math.max(0, (now - (st.bornAt || now)) / 1000);
    const popDur = 0.14 / Math.max(0.3, speedMul);
    const pop = animEnabled ? shysEase(age / popDur) : 1;
    // 取消逐字垂直進場彈跳（enterY 固定為 0），改以純透明度平穩淡入並保留音高 yOff 與字形變形
    const enterY = 0;

    // One-shot Animation + Hold：一般人聲變形後定格；動態環境音效（keepMotion=true）於存活期間維持動態
    const holdProgress = isHoldMode && !st.keepMotion ? shysClamp(age / holdDurSec, 0, 1) : 1;
    const holdEase = isHoldMode && !st.keepMotion ? shysEase(holdProgress) : 1;
    const isFrozen = isHoldMode && !st.keepMotion && holdProgress >= 1;
    const charT = isHoldMode && !st.keepMotion ? holdEase * holdDurSec : T;
    const morphMul = isHoldMode && !st.keepMotion ? 0.25 + 0.75 * holdEase : 1;

    const shakeAmp = animEnabled && !isFrozen ? (st.shakePx || 0) * fitScale : 0;
    const vibAmp = animEnabled && !isFrozen ? (st.vibPx || 0) * fitScale : 0;
    const jitterX =
      (shakeAmp ? Math.sin(charT * 42 + st.idx * 2.1) * shakeAmp : 0) +
      (vibAmp ? Math.sin(charT * 58 + st.idx * 3.7) * vibAmp * 0.45 : 0);
    const jitterY =
      (shakeAmp ? Math.cos(charT * 37 + st.idx * 1.9) * shakeAmp * 0.7 : 0) +
      (vibAmp ? Math.cos(charT * 64 + st.idx * 2.9) * vibAmp * 0.45 : 0);
    const txOff = animEnabled ? (st.txOff || 0) * fitScale * (isHoldMode ? holdEase : 1) : 0;
    const cy = baseY + yOff + enterY + baseAlignOff + jitterY;

    ctx.save();
    ctx.translate(cx + txOff + jitterX, cy);
    if (animEnabled && typeof st.swayDeg === 'number' && Math.abs(st.swayDeg) > 0.1) {
      const swayRad = (Math.sin(charT * 11 + st.idx * 0.8) * st.swayDeg * Math.PI) / 180;
      ctx.rotate(swayRad);
    } else if (animEnabled && !coh.upright && st.rot !== 0) {
      ctx.rotate((st.rot * (isHoldMode ? holdEase : 1) * Math.PI) / 180);
    }
    if (animEnabled && typeof st.skewDeg === 'number' && Math.abs(st.skewDeg) > 0.1) {
      ctx.transform(1, 0, Math.tan((st.skewDeg * Math.PI) / 180), 1, 0, 0);
    }

    const burstBoost =
      animEnabled && !isHoldMode && effectiveFx === 'spiky' && spikeEnv && spikeEnv.active
        ? 1 + 0.12 * intensityMul * spikeEnv.amplitude
        : 1;
    const effectiveSy = animEnabled && typeof st.sy === 'number' ? st.sy : 1;
    ctx.scale(effectiveSx * burstBoost, effectiveSy * burstBoost);
    const fadeAlpha = animEnabled ? pop : 1;
    ctx.globalAlpha = shysClamp(st.alpha * fadeAlpha * globalOpacity, 0, 1);

    const activeFontFamily = st.fontOverride || fontFamily;
    const drawWeight = st.fx !== 'none' || st.weight >= 800 ? st.weight : cfg.typography.fontWeight;

    if (animEnabled && st.echoPx && st.echoPx > 0.5) {
      ctx.save();
      ctx.globalAlpha = shysClamp(ctx.globalAlpha * 0.35, 0.08, 0.45);
      ctx.font = `${drawWeight} ${drawSz.toFixed(1)}px ${activeFontFamily}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = cfg.typography.color;
      ctx.fillText(st.ch, st.echoPx * fitScale, drawSz * 0.04);
      ctx.restore();
    }

    if (effectiveFx === 'spiky') {
      const spikeMul = isHoldMode
        ? 0.95 * morphMul
        : spikeEnv && spikeEnv.active
          ? 0.85 + 0.45 * spikeEnv.amplitude
          : 0.72;
      const amt = shysClamp(st.fxAmt * intensityMul * crackScale * spikeMul, 0.2, 1.45);
      const dim = drawSpikyGlyph(
        scratchCanvas,
        st.ch,
        drawSz,
        drawWeight,
        amt,
        charT,
        st.idx + 3,
        activeFontFamily,
        rgb,
        activeProfile
      );
      ctx.drawImage(scratchCanvas, -dim.w / 2, -dim.h / 2);
      if (animEnabled && st.explodeSpread && st.explodeSpread > 0.5) {
        const spread = st.explodeSpread * fitScale * shysClamp(age / 0.22, 0.35, 1.15);
        ctx.save();
        ctx.fillStyle = cfg.typography.color;
        for (let f = 0; f < 6; f++) {
          const ang = shysRnd(st.idx * 19 + f * 7) * Math.PI * 2;
          const dist = spread * (0.65 + shysRnd(st.idx * 11 + f * 13) * 0.85);
          const fragSz = Math.max(2, drawSz * (0.06 + shysRnd(f * 17 + st.idx) * 0.06));
          ctx.globalAlpha = shysClamp(0.85 * globalOpacity, 0.2, 0.9);
          ctx.fillRect(
            Math.cos(ang) * dist - fragSz / 2,
            Math.sin(ang) * dist - fragSz / 2,
            fragSz,
            fragSz * 0.65
          );
        }
        ctx.restore();
      }
    } else if (effectiveFx === 'liquify' && !useWholeLineLiquify) {
      const dim = drawLiquifyGlyph(
        scratchCanvas,
        st.ch,
        drawSz,
        drawWeight,
        shysClamp(st.fxAmt * intensityMul * morphMul, 0.5, 24),
        charT,
        st.idx + 7,
        shysClamp(coh.tex, 0.5, 2.5),
        activeFontFamily,
        rgb,
        activeProfile
      );
      ctx.drawImage(scratchCanvas, -dim.w / 2, -dim.h / 2);
    } else if (effectiveFx === 'ripple') {
      const dim = drawRippleGlyph(
        scratchCanvas,
        st.ch,
        drawSz,
        drawWeight,
        shysClamp(st.fxAmt * intensityMul * morphMul, 0.8, 6.0),
        charT,
        activeFontFamily,
        rgb,
        activeProfile
      );
      ctx.drawImage(scratchCanvas, -dim.w / 2, -dim.h / 2);
    } else if (effectiveFx === 'bulge') {
      const dim = drawBulgeGlyph(
        scratchCanvas,
        st.ch,
        drawSz,
        drawWeight,
        shysClamp(st.fxAmt * intensityMul * morphMul, 0.15, 0.85),
        activeFontFamily,
        rgb,
        activeProfile
      );
      ctx.drawImage(scratchCanvas, -dim.w / 2, -dim.h / 2);
    } else if (
      animEnabled &&
      st.splitOffsetPx &&
      st.splitOffsetPx > 0.5 &&
      typeof ctx.clip === 'function'
    ) {
      const splitPx = st.splitOffsetPx * fitScale;
      const box = drawSz * 1.1;
      const drawHalf = (isTop: boolean, dx: number, dy: number) => {
        ctx.save();
        ctx.beginPath();
        if (isTop) {
          ctx.rect(-box, -box, box * 2, box);
        } else {
          ctx.rect(-box, 0, box * 2, box);
        }
        ctx.clip();
        ctx.font = `${drawWeight} ${drawSz.toFixed(1)}px ${activeFontFamily}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (cfg.stroke.enabled && cfg.stroke.widthScalePct > 0) {
          ctx.lineJoin = 'round';
          ctx.miterLimit = 2;
          ctx.strokeStyle = cfg.stroke.color;
          const baseStroke = Math.max(3, drawSz * 0.16);
          ctx.lineWidth = Math.max(0.5, (baseStroke * cfg.stroke.widthScalePct) / 100);
          ctx.strokeText(st.ch, dx, drawSz * 0.04 + dy);
        }
        ctx.fillStyle = cfg.typography.color;
        ctx.fillText(st.ch, dx, drawSz * 0.04 + dy);
        ctx.restore();
      };
      drawHalf(true, -splitPx * 0.65, -splitPx * 0.35);
      drawHalf(false, splitPx * 0.65, splitPx * 0.35);
    } else {
      if (st.blur > 0.2) {
        ctx.filter = `blur(${st.blur.toFixed(1)}px)`;
      }
      ctx.font = `${drawWeight} ${drawSz.toFixed(1)}px ${activeFontFamily}`;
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

  // 協調規則 lineWarp：Shared Core 整句高斯筆刷液化（保留來源 RGB 與黑色描邊，網頁與外掛共用同一演算法）
  if (useWholeLineLiquify && ctx.canvas) {
    const brushInputs = positions
      .filter((p) => p.st.ch && p.st.ch.trim())
      .map((p) => {
        const age = Math.max(0, (now - (p.st.bornAt || now)) / 1000);
        const holdProgress = isHoldMode ? shysClamp(age / holdDurSec, 0, 1) : 1;
        const flowSec =
          typeof p.st.endSec === 'number' && Number.isFinite(p.st.endSec)
            ? p.st.endSec
            : isHoldMode
              ? holdDurSec
              : T;
        return {
          cx: p.cx,
          cy: baseY + p.yOff + p.baseAlignOff,
          fontSizePx: p.drawSz,
          stRel: typeof p.st.stRel === 'number' ? p.st.stRel : 0,
          warpStrengthPx: (p.st.warpStrength || 0) * fitScale * intensityMul,
          tone: p.st.tone,
          flowSec,
          progress: holdProgress,
          appearAlpha: shysClamp(p.st.alpha, 0, 1),
        };
      });
    const brushes = buildWholeLineLiquifyBrushes(brushInputs, {
      warpOutMax: warpRule.outMax,
      tex: coh.tex,
    });
    if (brushes.length > 0) {
      const warpCanvas =
        sharedLineWarpCanvas || (sharedLineWarpCanvas = document.createElement('canvas'));
      applyWholeLineLiquify(
        ctx.canvas,
        warpCanvas,
        brushes,
        0,
        0,
        W,
        dpr || 1,
        WHOLE_LINE_LIQUIFY_DEFAULTS.gridStepPx
      );
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.drawImage(warpCanvas, 0, 0);
      ctx.restore();
    }
  }
}

export const ShysSubtitleRendererApi = {
  shysRnd,
  shysEase,
  PERFORMANCE_PROFILES,
  EFFECT_REGISTRY,
  WHOLE_LINE_LIQUIFY_DEFAULTS,
  buildCanvasFilterCss,
  getGlyphMask,
  drawSpikyGlyph,
  drawRippleGlyph,
  drawBulgeGlyph,
  drawLiquifyGlyph,
  buildWholeLineLiquifyBrushes,
  applyWholeLineLiquify,
  computeCharAdvancePx,
  measureCharVisualUnits,
  measureTextVisualUnits,
  renderSubtitleFrame,
};

export default ShysSubtitleRendererApi;
