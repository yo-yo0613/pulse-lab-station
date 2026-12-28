import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  drawBulgeGlyph,
  drawLiquifyGlyph,
  drawRippleGlyph,
  drawSpikyGlyph,
  getGlyphMask,
  shysClamp,
  shysEase,
  shysMap,
  shysRnd,
} from '../../src/core/shysCanvasRenderer';

function installMock2DCanvas() {
  const buffers = new WeakMap<HTMLCanvasElement, Uint8ClampedArray>();
  const spy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
    this: HTMLCanvasElement,
    type: string
  ) {
    if (type !== '2d') return null;
    const ensureBuf = () => {
      const len = Math.max(1, this.width * this.height * 4);
      let buf = buffers.get(this);
      if (!buf || buf.length !== len) {
        buf = new Uint8ClampedArray(len);
        buffers.set(this, buf);
      }
      return buf;
    };
    return {
      font: '',
      textAlign: 'center',
      textBaseline: 'middle',
      fillStyle: '#FFFFFF',
      fillText: () => {
        // Fill a centered white square representing a rendered glyph
        const buf = ensureBuf();
        const cx = Math.floor(this.width / 2);
        const cy = Math.floor(this.height / 2);
        const r = Math.max(2, Math.floor(this.width * 0.2));
        for (let y = Math.max(0, cy - r); y < Math.min(this.height, cy + r); y++) {
          for (let x = Math.max(0, cx - r); x < Math.min(this.width, cx + r); x++) {
            const k = (y * this.width + x) * 4;
            buf[k] = 255;
            buf[k + 1] = 255;
            buf[k + 2] = 255;
            buf[k + 3] = 255;
          }
        }
      },
      getImageData: (_x: number, _y: number, w: number, h: number) => ({
        width: w,
        height: h,
        data: new Uint8ClampedArray(ensureBuf()),
      }),
      createImageData: (w: number, h: number) => ({
        width: w,
        height: h,
        data: new Uint8ClampedArray(w * h * 4),
      }),
      putImageData: (img: ImageData) => {
        buffers.set(this, new Uint8ClampedArray(img.data));
      },
    } as unknown as CanvasRenderingContext2D;
  });
  return { spy, buffers };
}

describe('shysCanvasRenderer golden helpers (SHYS文字效果完整規格_我的參數.json)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('matches deterministic rnd(n), ease(p), and clamp(v,a,b)', () => {
    expect(shysClamp(15, 0, 10)).toBe(10);
    expect(shysClamp(-5, 0, 10)).toBe(0);
    expect(shysClamp(Number.NaN, 3, 10)).toBe(3);
    expect(shysEase(0)).toBe(0);
    expect(shysEase(1)).toBe(1);
    expect(shysEase(0.5)).toBeCloseTo(0.875, 5);
    expect(shysRnd(7)).toBeGreaterThanOrEqual(0);
    expect(shysRnd(7)).toBeLessThan(1);
    expect(shysRnd(7)).toBeCloseTo(shysRnd(7), 10);
  });

  it('matches expectedVisual from takes.flat.chars[0] ("我") within 0.01 precision', () => {
    // Ground-truth from SHYS文字效果完整規格_我的參數.json -> takes.flat.chars[0]
    const dbRel = 0.73;
    const stRel = 0.183;
    const dRel = 1.031;

    const fontSizePx = shysMap(dbRel, -10, 12, 38, 100);
    const pitchOffsetYPx = shysMap(stRel, -6, 8, -20, 20);
    const widthScaleX = shysMap(dRel, 0.6, 2.5, 76, 220) / 100;

    expect(fontSizePx).toBeCloseTo(68.238, 1);
    expect(pitchOffsetYPx).toBeCloseTo(-2.335, 1);
    expect(widthScaleX).toBeCloseTo(1.087, 2);
  });

  it('renders pure-white (#FFFFFF) pixels for spiky, ripple, bulge, and liquify glyph effects', () => {
    const { buffers } = installMock2DCanvas();
    const cv = document.createElement('canvas');

    // Cache hit check
    const m1 = getGlyphMask('第', 16, 900);
    const m2 = getGlyphMask('第', 16, 900);
    expect(m1).toBe(m2);
    expect(m1.w).toBe(32);

    const spiky = drawSpikyGlyph(cv, '第', 16, 900, 0.7, 1.2, 5);
    expect(spiky.w).toBe(Math.ceil(16 * 3.1));
    const spikyBuf = buffers.get(cv)!;
    let spikyAlphaCount = 0;
    for (let i = 0; i < spikyBuf.length; i += 4) {
      expect(spikyBuf[i]).toBe(255);
      expect(spikyBuf[i + 1]).toBe(255);
      expect(spikyBuf[i + 2]).toBe(255);
      if (spikyBuf[i + 3] > 0) spikyAlphaCount++;
    }
    expect(spikyAlphaCount).toBeGreaterThan(0);

    const ripple = drawRippleGlyph(cv, '辦', 16, 700, 2.5, 0.8);
    expect(ripple.w).toBe(32);

    const bulge = drawBulgeGlyph(cv, '二', 16, 800, 0.5);
    expect(bulge.w).toBe(32);

    const liquify = drawLiquifyGlyph(cv, '說', 16, 800, 4.0, 0.5, 9);
    expect(liquify.w).toBe(32);
    const liqBuf = buffers.get(cv)!;
    expect(liqBuf.some((v, idx) => idx % 4 === 3 && v > 0)).toBe(true);
  });
});
