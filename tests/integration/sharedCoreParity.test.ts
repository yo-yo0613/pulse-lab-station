import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import WebConfig from '../../src/shared/subtitleConfig';
import WebRenderer from '../../src/shared/subtitleRenderer';
import { EXTENSION_REALTIME_PROFILE, WEB_QUALITY_PROFILE } from '../../src/shared/glyphFxCore';
import * as WebCanvasFacade from '../../src/core/shysCanvasRenderer';
import ExtConfig from '../../extension/subtitleConfig.js';
import ExtRenderer from '../../extension/subtitleRenderer.js';

function createDeterministicMockCanvas() {
  let width = 64;
  let height = 64;
  let lastPixels: Uint8ClampedArray | null = null;

  const ctx = {
    font: '',
    textAlign: '',
    textBaseline: '',
    fillStyle: '',
    fillText: () => {},
    getImageData: (_x: number, _y: number, w: number, h: number) => {
      const data = new Uint8ClampedArray(w * h * 4);
      // Deterministic synthetic glyph mask in the center
      for (let y = Math.floor(h * 0.25); y < Math.floor(h * 0.75); y++) {
        for (let x = Math.floor(w * 0.25); x < Math.floor(w * 0.75); x++) {
          data[(y * w + x) * 4 + 3] = 255;
        }
      }
      return { data, width: w, height: h };
    },
    createImageData: (w: number, h: number) => ({
      data: new Uint8ClampedArray(w * h * 4),
      width: w,
      height: h,
    }),
    putImageData: (img: { data: Uint8ClampedArray }) => {
      lastPixels = new Uint8ClampedArray(img.data);
    },
  };

  return {
    canvas: {
      get width() {
        return width;
      },
      set width(v: number) {
        width = v;
      },
      get height() {
        return height;
      },
      set height(v: number) {
        height = v;
      },
      getContext: () => ctx,
    } as unknown as HTMLCanvasElement,
    getLastPixels: () => lastPixels,
  };
}

describe('Shared Core Cross-Platform Parity (Web ESM <-> Extension IIFE)', () => {
  it('ensures extension bundles are auto-generated from src/shared (drift guard)', () => {
    const extCfgSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'extension/subtitleConfig.js'),
      'utf8'
    );
    const extRenSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'extension/subtitleRenderer.js'),
      'utf8'
    );
    expect(extCfgSrc.startsWith('/* AUTO-GENERATED FROM src/shared/subtitleConfig.ts')).toBe(true);
    expect(extRenSrc.startsWith('/* AUTO-GENERATED FROM src/shared/subtitleRenderer.ts')).toBe(
      true
    );
  });

  it('keeps subtitleConfig defaults, bounds, sanitizeConfig, and JSON I/O 100% identical', () => {
    expect(ExtConfig.DEFAULT_SUBTITLE_CONFIG).toEqual(WebConfig.DEFAULT_SUBTITLE_CONFIG);
    expect(ExtConfig.FIELD_BOUNDS).toEqual(WebConfig.FIELD_BOUNDS);

    const messyInput = {
      typography: { fontScalePct: 145, color: '#abc', letterSpacingPx: 12 },
      stroke: { enabled: true, color: '#222222', widthScalePct: 55 },
      animation: { durationMs: 700, sensitivity: 1.4, audioOffsetMs: -120 },
    };
    const webSanitized = WebConfig.sanitizeConfig(messyInput);
    const extSanitized = ExtConfig.sanitizeConfig(messyInput);
    expect(extSanitized).toEqual(webSanitized);

    const webJson = WebConfig.exportConfigJson(webSanitized, '跨端同步測試');
    const extImported = ExtConfig.importConfigJson(webJson);
    expect(extImported.ok).toBe(true);
    if (extImported.ok) {
      expect(extImported.config).toEqual(webSanitized);
    }
  });

  it('produces identical dimensions and pixel output for spiky, ripple, and bulge under the same profile', () => {
    const rgb = { r: 255, g: 240, b: 200 };
    const font = '"Noto Sans TC", sans-serif';

    // Spiky parity under EXTENSION_REALTIME_PROFILE
    const webSpiky = createDeterministicMockCanvas();
    const extSpiky = createDeterministicMockCanvas();
    const dWebS = WebRenderer.drawSpikyGlyph(
      webSpiky.canvas,
      '爆',
      36,
      900,
      0.64,
      1.25,
      7,
      font,
      rgb,
      EXTENSION_REALTIME_PROFILE
    );
    const dExtS = ExtRenderer.drawSpikyGlyph(
      extSpiky.canvas,
      '爆',
      36,
      900,
      0.64,
      1.25,
      7,
      font,
      rgb,
      EXTENSION_REALTIME_PROFILE
    );
    expect(dExtS).toEqual(dWebS);
    expect(extSpiky.getLastPixels()).toEqual(webSpiky.getLastPixels());

    // Ripple parity
    const webRipple = createDeterministicMockCanvas();
    const extRipple = createDeterministicMockCanvas();
    const dWebR = WebRenderer.drawRippleGlyph(
      webRipple.canvas,
      '震',
      32,
      700,
      2.2,
      0.8,
      font,
      rgb,
      WEB_QUALITY_PROFILE
    );
    const dExtR = ExtRenderer.drawRippleGlyph(
      extRipple.canvas,
      '震',
      32,
      700,
      2.2,
      0.8,
      font,
      rgb,
      WEB_QUALITY_PROFILE
    );
    expect(dExtR).toEqual(dWebR);
    expect(extRipple.getLastPixels()).toEqual(webRipple.getLastPixels());

    // Bulge parity
    const webBulge = createDeterministicMockCanvas();
    const extBulge = createDeterministicMockCanvas();
    const dWebB = WebRenderer.drawBulgeGlyph(
      webBulge.canvas,
      '脹',
      32,
      800,
      0.4,
      font,
      rgb,
      WEB_QUALITY_PROFILE
    );
    const dExtB = ExtRenderer.drawBulgeGlyph(
      extBulge.canvas,
      '脹',
      32,
      800,
      0.4,
      font,
      rgb,
      WEB_QUALITY_PROFILE
    );
    expect(dExtB).toEqual(dWebB);
    expect(extBulge.getLastPixels()).toEqual(webBulge.getLastPixels());
  });

  it('preserves explicit Performance Profiles and Web facade exports for 25 offline rules', () => {
    expect(WEB_QUALITY_PROFILE.spikyRays).toBe(30);
    expect(WEB_QUALITY_PROFILE.fxFps).toBe(24);
    expect(WEB_QUALITY_PROFILE.spikyCanvasScale).toBe(3.1);

    expect(EXTENSION_REALTIME_PROFILE.spikyRays).toBe(28);
    expect(EXTENSION_REALTIME_PROFILE.fxFps).toBe(20);
    expect(EXTENSION_REALTIME_PROFILE.spikyCanvasScale).toBe(2.9);

    expect(typeof WebCanvasFacade.drawLiquifyGlyph).toBe('function');
    expect(typeof WebCanvasFacade.shysMap).toBe('function');
    expect(typeof WebCanvasFacade.drawSpikyGlyph).toBe('function');
  });
});
