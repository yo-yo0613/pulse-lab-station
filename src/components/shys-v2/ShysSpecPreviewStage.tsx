import React, { useEffect, useRef, useState } from 'react';
import {
  drawBulgeGlyph,
  drawLiquifyGlyph,
  drawRippleGlyph,
  drawSpikyGlyph,
  shysClamp,
  shysEase,
} from '../../core/shysCanvasRenderer';

type SpecialFx = 'none' | 'spiky' | 'ripple' | 'bulge' | 'liquify';

interface PreviewCharSpec {
  char: string;
  start: number;
  dur: number;
  size: number;
  weight: number;
  scaleX: number;
  yOffset: number;
  blur: number;
  opacity: number;
  gap: number;
  seg: number;
  fx?: SpecialFx;
  amt?: number;
}

interface PreviewPreset {
  id: string;
  label: string;
  duration: number;
  chars: PreviewCharSpec[];
}

export const SHYS_SPEC_PRESETS: PreviewPreset[] = [
  {
    id: 'loud',
    label: '激動版｜我真的不想再說第二遍了',
    duration: 4.9,
    chars: [
      { char: '我', start: 0.0, dur: 0.22, size: 49, weight: 500, scaleX: 0.93, yOffset: -2, blur: 1.5, opacity: 0.86, gap: 0, seg: 0, fx: 'liquify', amt: 6 },
      { char: '真', start: 0.22, dur: 0.45, size: 59, weight: 500, scaleX: 1.59, yOffset: -1, blur: 0, opacity: 1, gap: 6, seg: 0, fx: 'liquify', amt: 12 },
      { char: '的', start: 0.67, dur: 0.1, size: 53, weight: 500, scaleX: 0.76, yOffset: -1, blur: 0.6, opacity: 0.68, gap: 6, seg: 0 },
      { char: '不', start: 1.22, dur: 0.2, size: 68, weight: 500, scaleX: 0.88, yOffset: 0, blur: 0, opacity: 1, gap: 0, seg: 1, fx: 'spiky', amt: 0.85 },
      { char: '想', start: 1.42, dur: 0.24, size: 65, weight: 500, scaleX: 0.99, yOffset: -1, blur: 0.6, opacity: 0.9, gap: 10, seg: 1, fx: 'liquify', amt: 9 },
      { char: '再', start: 1.91, dur: 0.14, size: 66, weight: 500, scaleX: 0.76, yOffset: -1, blur: 0, opacity: 1, gap: 0, seg: 2 },
      { char: '說', start: 2.05, dur: 0.14, size: 72, weight: 500, scaleX: 0.76, yOffset: 0, blur: 0, opacity: 1, gap: 6, seg: 2 },
      { char: '第', start: 2.49, dur: 0.18, size: 82, weight: 500, scaleX: 0.82, yOffset: -2, blur: 0, opacity: 1, gap: 0, seg: 3, fx: 'spiky', amt: 0.66 },
      { char: '二', start: 2.79, dur: 0.2, size: 102, weight: 900, scaleX: 0.88, yOffset: -4, blur: 0, opacity: 1, gap: 18, seg: 3, fx: 'spiky', amt: 1.41 },
      { char: '遍', start: 3.11, dur: 0.5, size: 97, weight: 900, scaleX: 1.73, yOffset: -3, blur: 0, opacity: 1, gap: 24, seg: 3, fx: 'spiky', amt: 1.6 },
      { char: '了', start: 3.69, dur: 0.55, size: 46, weight: 500, scaleX: 1.88, yOffset: 2, blur: 2.4, opacity: 0.58, gap: 14, seg: 3, fx: 'liquify', amt: 10 },
    ],
  },
  {
    id: 'angry',
    label: '生氣吼叫｜你給我閉嘴',
    duration: 3.1,
    chars: [
      { char: '你', start: 0.0, dur: 0.18, size: 58, weight: 500, scaleX: 1, yOffset: 0, blur: 0, opacity: 0.9, gap: 0, seg: 0 },
      { char: '給', start: 0.16, dur: 0.18, size: 60, weight: 600, scaleX: 1, yOffset: -2, blur: 0, opacity: 0.95, gap: 4, seg: 0 },
      { char: '我', start: 0.34, dur: 0.2, size: 66, weight: 700, scaleX: 1.05, yOffset: -4, blur: 0, opacity: 1, gap: 4, seg: 0 },
      { char: '閉', start: 0.92, dur: 0.38, size: 96, weight: 900, scaleX: 1.08, yOffset: -8, blur: 0, opacity: 1, gap: 0, seg: 1, fx: 'spiky', amt: 1.25 },
      { char: '嘴', start: 1.15, dur: 0.48, size: 102, weight: 900, scaleX: 1.18, yOffset: -10, blur: 0, opacity: 1, gap: 16, seg: 1, fx: 'spiky', amt: 1.45 },
    ],
  },
  {
    id: 'pout',
    label: '撒嬌拖長音｜好啦好啦拜託嘛',
    duration: 3.6,
    chars: [
      { char: '好', start: 0.0, dur: 0.2, size: 60, weight: 600, scaleX: 1.02, yOffset: 0, blur: 0, opacity: 0.92, gap: 0, seg: 0 },
      { char: '啦', start: 0.2, dur: 0.26, size: 56, weight: 500, scaleX: 1.16, yOffset: -3, blur: 0, opacity: 0.88, gap: 4, seg: 0 },
      { char: '好', start: 0.58, dur: 0.2, size: 62, weight: 600, scaleX: 1.02, yOffset: 0, blur: 0, opacity: 0.95, gap: 18, seg: 0 },
      { char: '啦', start: 0.78, dur: 0.28, size: 58, weight: 500, scaleX: 1.18, yOffset: -4, blur: 0, opacity: 0.92, gap: 4, seg: 0 },
      { char: '拜', start: 1.24, dur: 0.24, size: 70, weight: 700, scaleX: 1.05, yOffset: -6, blur: 0, opacity: 1, gap: 22, seg: 0 },
      { char: '託', start: 1.48, dur: 0.26, size: 74, weight: 700, scaleX: 1.08, yOffset: -6, blur: 0, opacity: 1, gap: 6, seg: 0 },
      { char: '嘛', start: 1.76, dur: 0.65, size: 98, weight: 900, scaleX: 1.48, yOffset: -10, blur: 0, opacity: 1, gap: 14, seg: 0, fx: 'bulge', amt: 0.36 },
    ],
  },
  {
    id: 'happy',
    label: '開心驚喜｜哇太好了我成功了',
    duration: 3.4,
    chars: [
      { char: '哇', start: 0.0, dur: 0.36, size: 98, weight: 900, scaleX: 1.15, yOffset: -12, blur: 0, opacity: 1, gap: 0, seg: 0, fx: 'bulge', amt: 0.28 },
      { char: '我', start: 0.85, dur: 0.2, size: 58, weight: 600, scaleX: 1, yOffset: 0, blur: 0, opacity: 0.92, gap: 0, seg: 1 },
      { char: '成', start: 1.06, dur: 0.22, size: 68, weight: 700, scaleX: 1.06, yOffset: -4, blur: 0, opacity: 1, gap: 6, seg: 1 },
      { char: '功', start: 1.28, dur: 0.42, size: 96, weight: 900, scaleX: 1.18, yOffset: -10, blur: 0, opacity: 1, gap: 8, seg: 1 },
      { char: '了', start: 1.66, dur: 0.3, size: 62, weight: 500, scaleX: 1.05, yOffset: -2, blur: 0, opacity: 0.85, gap: 6, seg: 1 },
    ],
  },
  {
    id: 'sad',
    label: '悲傷小聲｜我好想你',
    duration: 3.2,
    chars: [
      { char: '我', start: 0.0, dur: 0.35, size: 84, weight: 700, scaleX: 1.05, yOffset: 0, blur: 0, opacity: 1, gap: 0, seg: 0 },
      { char: '好', start: 0.48, dur: 0.35, size: 68, weight: 500, scaleX: 1.06, yOffset: 2, blur: 0.6, opacity: 0.85, gap: 14, seg: 0 },
      { char: '想', start: 0.92, dur: 0.42, size: 58, weight: 400, scaleX: 1.12, yOffset: 4, blur: 1.6, opacity: 0.68, gap: 10, seg: 0 },
      { char: '你', start: 1.48, dur: 0.55, size: 50, weight: 400, scaleX: 1.18, yOffset: 6, blur: 2.8, opacity: 0.52, gap: 16, seg: 0 },
    ],
  },
  {
    id: 'nervous',
    label: '緊張顫抖｜我我不知道怎麼辦',
    duration: 3.3,
    chars: [
      { char: '我', start: 0.0, dur: 0.22, size: 70, weight: 600, scaleX: 1, yOffset: 0, blur: 0, opacity: 0.95, gap: 0, seg: 0 },
      { char: '不', start: 0.62, dur: 0.16, size: 58, weight: 500, scaleX: 0.96, yOffset: 0, blur: 0, opacity: 0.92, gap: 0, seg: 1 },
      { char: '知', start: 0.78, dur: 0.16, size: 58, weight: 500, scaleX: 0.96, yOffset: 0, blur: 0, opacity: 0.92, gap: 4, seg: 1 },
      { char: '道', start: 0.94, dur: 0.18, size: 60, weight: 500, scaleX: 1, yOffset: 0, blur: 0, opacity: 0.95, gap: 4, seg: 1 },
      { char: '怎', start: 1.24, dur: 0.2, size: 62, weight: 600, scaleX: 1, yOffset: -2, blur: 0, opacity: 0.96, gap: 16, seg: 1 },
      { char: '麼', start: 1.44, dur: 0.2, size: 62, weight: 600, scaleX: 1, yOffset: -2, blur: 0, opacity: 0.96, gap: 4, seg: 1 },
      { char: '辦', start: 1.66, dur: 0.55, size: 78, weight: 700, scaleX: 1.05, yOffset: -4, blur: 0, opacity: 1, gap: 10, seg: 1, fx: 'ripple', amt: 2.2 },
    ],
  },
  {
    id: 'doubt',
    label: '疑惑猶豫｜嗯…真的嗎',
    duration: 3.1,
    chars: [
      { char: '嗯', start: 0.0, dur: 0.35, size: 80, weight: 700, scaleX: 1.12, yOffset: 0, blur: 0, opacity: 0.95, gap: 0, seg: 0, fx: 'liquify', amt: 6 },
      { char: '真', start: 0.95, dur: 0.2, size: 58, weight: 600, scaleX: 1, yOffset: 0, blur: 0, opacity: 0.92, gap: 0, seg: 1 },
      { char: '的', start: 1.15, dur: 0.18, size: 56, weight: 500, scaleX: 0.96, yOffset: -2, blur: 0, opacity: 0.85, gap: 4, seg: 1 },
      { char: '嗎', start: 1.38, dur: 0.45, size: 94, weight: 900, scaleX: 1.15, yOffset: -12, blur: 0, opacity: 1, gap: 10, seg: 1 },
    ],
  },
];

export const ShysSpecPreviewStage: React.FC = () => {
  const [presetId, setPresetId] = useState<string>(SHYS_SPEC_PRESETS[0].id);
  const [timeSec, setTimeSec] = useState<number>(0);
  const canvasRefs = useRef<Map<number, HTMLCanvasElement>>(new Map());

  const preset = SHYS_SPEC_PRESETS.find((p) => p.id === presetId) || SHYS_SPEC_PRESETS[0];

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setTimeSec(preset.duration * 0.55);
      return;
    }

    let rafId: number | null = null;
    const startMs = performance.now();
    let lastEmit = 0;

    const tick = (now: number) => {
      const t = ((now - startMs) / 1000) % preset.duration;
      if (now - lastEmit >= 42) {
        lastEmit = now;
        setTimeSec(t);
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [preset.id, preset.duration]);

  // 計算當前句子段（sentenceBreak seg）
  let currentSeg = 0;
  for (const c of preset.chars) {
    if (timeSec >= c.start) currentSeg = c.seg;
  }

  // 在 React commit 後繪製 Canvas 特殊字形（spiky / ripple / bulge / liquify）
  useEffect(() => {
    preset.chars.forEach((c, idx) => {
      if (c.seg !== currentSeg || !c.fx || c.fx === 'none') return;
      const cv = canvasRefs.current.get(idx);
      if (!cv) return;
      const tt = timeSec - c.start;
      const p = shysClamp(tt / c.dur, 0, 1);
      const speaking = timeSec >= c.start && timeSec < c.start + c.dur;
      if (c.fx === 'spiky') {
        const env =
          timeSec < c.start
            ? 0
            : speaking
              ? shysEase(shysClamp(tt / 0.05, 0, 1)) * (0.6 + 0.4 * Math.abs(Math.sin(timeSec * 30 + idx)))
              : 0.42 + 0.08 * Math.sin(timeSec * 8 + idx);
        drawSpikyGlyph(cv, c.char, c.size, c.weight, (c.amt ?? 1.2) * env, timeSec, idx * 5 + 7);
      } else if (c.fx === 'ripple') {
        drawRippleGlyph(cv, c.char, c.size, c.weight, c.amt ?? 2.0, timeSec);
      } else if (c.fx === 'bulge') {
        drawBulgeGlyph(cv, c.char, c.size, c.weight, (c.amt ?? 0.35) * shysEase(p));
      } else if (c.fx === 'liquify') {
        drawLiquifyGlyph(cv, c.char, c.size, c.weight, (c.amt ?? 5) * shysEase(p), timeSec, idx * 7 + 3);
      }
    });
  }, [preset, currentSeg, timeSec]);

  return (
    <div className="w-full rounded-2xl bg-[#111111] border border-white/10 overflow-hidden shadow-xl">
      <div className="px-5 py-3 bg-[#1A1A1A] border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="text-xs font-bold text-white/90 tracking-wider">即時預覽</span>
          <select
            aria-label="選擇即時預覽例句"
            value={presetId}
            onChange={(e) => {
              setPresetId(e.target.value);
              setTimeSec(0);
            }}
            className="px-3 py-1.5 rounded-lg bg-white text-black text-xs font-bold cursor-pointer focus:outline-none"
          >
            {SHYS_SPEC_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
        <span className="text-[11px] text-white/55">
          純白版 Canvas 2D 引擎（spiky 爆裂 / ripple 顫抖 / bulge 魚眼 / liquify 液化）
        </span>
      </div>

      <div className="relative min-h-56 sm:min-h-64 py-10 px-6 flex items-center justify-center overflow-hidden bg-[#0E0E0E]">
        <div className="flex flex-wrap items-end justify-center gap-y-4">
          {preset.chars.map((c, idx) => {
            if (c.seg !== currentSeg) return null;
            const shown = timeSec >= c.start;
            if (!shown) return null;
            const ap = shysClamp((timeSec - c.start) / 0.12, 0, 1);
            const p = shysClamp((timeSec - c.start) / c.dur, 0, 1);
            const sx = 1 + (c.scaleX - 1) * shysEase(p);
            const hasCanvas = Boolean(c.fx && c.fx !== 'none');

            return (
              <span
                key={`${preset.id}-${idx}`}
                className="relative inline-flex items-center justify-center leading-none"
                style={{
                  marginLeft:
                    idx === 0 || preset.chars[idx - 1].seg !== c.seg ? 0 : `${c.gap}px`,
                  fontSize: `${c.size}px`,
                  fontWeight: c.weight,
                  fontFamily: '"Noto Sans TC", sans-serif',
                  color: hasCanvas ? 'transparent' : '#FFFFFF',
                  opacity: c.opacity * ap,
                  filter: c.blur > 0.05 ? `blur(${c.blur.toFixed(2)}px)` : undefined,
                  transform: `translate3d(0, ${(c.yOffset + (1 - ap) * 8).toFixed(1)}px, 0) scaleX(${sx.toFixed(3)})`,
                  textShadow:
                    !hasCanvas && c.weight >= 900 ? '0 0 18px rgba(255,255,255,0.45)' : undefined,
                }}
              >
                {c.char}
                {hasCanvas && (
                  <canvas
                    ref={(el) => {
                      if (el) canvasRefs.current.set(idx, el);
                      else canvasRefs.current.delete(idx);
                    }}
                    className="absolute pointer-events-none"
                    style={{
                      filter:
                        c.fx === 'spiky'
                          ? 'drop-shadow(0 0 10px rgba(255,255,255,0.55))'
                          : undefined,
                    }}
                  />
                )}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
};
