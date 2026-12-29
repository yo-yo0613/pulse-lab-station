/**
 * 純白版 SHYS Canvas 2D 字形特效核心（網頁端薄轉發層）
 * 底層演算法統一維護於 src/shared/glyphFxCore.ts（Single Source of Truth），
 * 本檔預設套用 WEB_QUALITY_PROFILE，完整保留既有 25 項離線規則與黃金測試行為。
 */

import {
  drawBulgeGlyph as sharedDrawBulgeGlyph,
  drawLiquifyGlyph as sharedDrawLiquifyGlyph,
  drawRippleGlyph as sharedDrawRippleGlyph,
  drawSpikyGlyph as sharedDrawSpikyGlyph,
  getGlyphMask as sharedGetGlyphMask,
  shysClamp,
  shysEase,
  shysMap,
  shysRnd,
  WEB_QUALITY_PROFILE,
  type GlyphMask,
  type GlyphPerformanceProfile,
} from '../shared/glyphFxCore';

export type { GlyphMask, GlyphPerformanceProfile };
export { shysRnd, shysEase, shysClamp, shysMap, WEB_QUALITY_PROFILE };

const WEB_FONT_FAMILY = '"Noto Sans TC", sans-serif';
const WHITE_RGB = { r: 255, g: 255, b: 255 };

export function getGlyphMask(
  ch: string,
  size: number,
  weight: number,
  profile: GlyphPerformanceProfile = WEB_QUALITY_PROFILE
): GlyphMask {
  return sharedGetGlyphMask(ch, size, weight, WEB_FONT_FAMILY, profile);
}

export function drawSpikyGlyph(
  cv: HTMLCanvasElement,
  ch: string,
  size: number,
  weight: number,
  amt: number,
  T: number,
  seed: number,
  profile: GlyphPerformanceProfile = WEB_QUALITY_PROFILE
): { w: number; h: number } {
  return sharedDrawSpikyGlyph(
    cv,
    ch,
    size,
    weight,
    amt,
    T,
    seed,
    WEB_FONT_FAMILY,
    WHITE_RGB,
    profile
  );
}

export function drawRippleGlyph(
  cv: HTMLCanvasElement,
  ch: string,
  size: number,
  weight: number,
  amt: number,
  T: number,
  profile: GlyphPerformanceProfile = WEB_QUALITY_PROFILE
): { w: number; h: number } {
  return sharedDrawRippleGlyph(cv, ch, size, weight, amt, T, WEB_FONT_FAMILY, WHITE_RGB, profile);
}

export function drawBulgeGlyph(
  cv: HTMLCanvasElement,
  ch: string,
  size: number,
  weight: number,
  amt: number,
  profile: GlyphPerformanceProfile = WEB_QUALITY_PROFILE
): { w: number; h: number } {
  return sharedDrawBulgeGlyph(cv, ch, size, weight, amt, WEB_FONT_FAMILY, WHITE_RGB, profile);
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
  profile: GlyphPerformanceProfile = WEB_QUALITY_PROFILE
): { w: number; h: number } {
  return sharedDrawLiquifyGlyph(
    cv,
    ch,
    size,
    weight,
    amt,
    flow,
    seed,
    tex,
    WEB_FONT_FAMILY,
    WHITE_RGB,
    profile
  );
}
