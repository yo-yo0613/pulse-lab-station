import { hexToRgb, sanitizeConfig, type SubtitleConfig } from './subtitleConfig';
import { computeBaselineOffsetPx, computeNoOverlapAdvancePx, findRuleById } from './subtitleRules';
import {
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
  type GlyphPerformanceProfile,
} from './glyphFxCore';

export interface SubtitleCharState {
  ch: string;
  idx: number;
  bornAt?: number;
  sizeMul: number;
  sx: number;
  weight: number;
  yOff: number;
  rot: number;
  alpha: number;
  blur: number;
  fx: 'none' | 'spiky' | 'ripple' | 'bulge' | string;
  fxAmt: number;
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
}

let sharedFxCanvas: HTMLCanvasElement | null = null;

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
    const w =
      st.ch === ' '
        ? sz * 0.35
        : computeNoOverlapAdvancePx(sz, effectiveSx, effectiveFx, letterGap, coh.noOv);
    return { st, sz, w, effectiveSx, effectiveFx };
  });

  const totalW = items.reduce((acc, it) => acc + it.w, 0);
  const fitScale = totalW > maxLineW ? maxLineW / totalW : 1;
  const renderedW = totalW * fitScale;
  let curX = (W - renderedW) / 2;
  const baseY = H * shysClamp(0.68 - (cfg.typography.lineHeight - 1.25) * 0.08, 0.48, 0.78);
  const maxDrawSz = items.reduce((m, it) => Math.max(m, Math.max(16, it.sz * fitScale)), 16);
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
    const baseAlignOff = computeBaselineOffsetPx(maxDrawSz, drawSz, coh.base, coh.bm);
    const cy = baseY + yOff + enterY + baseAlignOff;

    ctx.save();
    ctx.translate(cx, cy);
    if (animEnabled && !coh.upright && st.rot !== 0) {
      ctx.rotate((st.rot * Math.PI) / 180);
    }

    const burstBoost =
      animEnabled && effectiveFx === 'spiky' && spikeEnv && spikeEnv.active
        ? 1 + 0.12 * intensityMul * spikeEnv.amplitude
        : 1;
    ctx.scale(effectiveSx * burstBoost, burstBoost);
    ctx.globalAlpha = shysClamp(st.alpha * (0.35 + 0.65 * pop) * globalOpacity, 0.15, 1);

    const drawWeight = st.fx !== 'none' || st.weight >= 800 ? st.weight : cfg.typography.fontWeight;

    if (effectiveFx === 'spiky') {
      const amt = shysClamp(
        st.fxAmt *
          intensityMul *
          crackScale *
          (spikeEnv && spikeEnv.active ? 0.85 + 0.45 * spikeEnv.amplitude : 0.72),
        0.2,
        1.45
      );
      const dim = drawSpikyGlyph(
        scratchCanvas,
        st.ch,
        drawSz,
        drawWeight,
        amt,
        T,
        st.idx + 3,
        fontFamily,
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
        shysClamp(st.fxAmt * intensityMul, 0.8, 6.0),
        T,
        fontFamily,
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
        shysClamp(st.fxAmt * intensityMul, 0.15, 0.85),
        fontFamily,
        rgb,
        activeProfile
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

export const ShysSubtitleRendererApi = {
  shysRnd,
  shysEase,
  PERFORMANCE_PROFILES,
  EFFECT_REGISTRY,
  buildCanvasFilterCss,
  getGlyphMask,
  drawSpikyGlyph,
  drawRippleGlyph,
  drawBulgeGlyph,
  drawLiquifyGlyph,
  renderSubtitleFrame,
};

export default ShysSubtitleRendererApi;
