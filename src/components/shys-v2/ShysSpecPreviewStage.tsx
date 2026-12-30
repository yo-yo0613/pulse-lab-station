import React, { useEffect, useMemo, useRef, useState } from 'react';
import rawPlan from '../../config/shysParamsDefault.json';
import {
  drawBulgeGlyph,
  drawLiquifyGlyph,
  drawRippleGlyph,
  drawSpikyGlyph,
  shysClamp,
  shysEase,
} from '../../core/shysCanvasRenderer';
import {
  analyzeTakeExact,
  computeVisualExact,
  type ShysExactCoherence,
  type ShysExactRule,
  type ShysRawChar,
} from '../../core/shysExactEngine';

interface ExactTakeDef {
  id: string;
  label: string;
  chars: ShysRawChar[];
}

const D = { gap: 0, d: 0.2, f0: 150, db: 60, tone: 1, pr: 0.5, breath: 0, vib: 0, shake: 0, crack: 0 };
const mk = (id: string, label: string, txt: string, rows: Partial<ShysRawChar>[]): ExactTakeDef => ({
  id,
  label,
  chars: Array.from(txt).map((c, i) => ({ c, ...D, ...(rows[i] || {}) })),
});

// 100% 直接複製自組長《SHYS動態字幕原型.html》原始碼
export const SHYS_SPEC_PRESETS: ExactTakeDef[] = [
  {
    id: 'loud',
    label: '激動版｜我真的不想再說第二遍了',
    chars: [
      { c: '我', gap: 0, d: 0.22, f0: 210, db: 72, tone: 3, pr: 3.5, breath: 0.5, vib: 0, shake: 0.2, crack: 0 },
      { c: '真', gap: 0, d: 0.45, f0: 290, db: 82, tone: 1, pr: 6, breath: 0, vib: 0.5, shake: 0.1, crack: 0 },
      { c: '的', gap: 0, d: 0.1, f0: 250, db: 72, tone: 0, pr: 1, breath: 0.2, vib: 0, shake: 0, crack: 0 },
      { c: '不', gap: 0.45, d: 0.2, f0: 300, db: 85, tone: 4, pr: 5, breath: 0, vib: 0, shake: 0.4, crack: 0.6 },
      { c: '想', gap: 0, d: 0.24, f0: 240, db: 79, tone: 3, pr: 4.5, breath: 0.2, vib: 0, shake: 0.5, crack: 0 },
      { c: '再', gap: 0.25, d: 0.14, f0: 265, db: 81, tone: 4, pr: 2, breath: 0, vib: 0, shake: 0.3, crack: 0 },
      { c: '說', gap: 0, d: 0.14, f0: 275, db: 82, tone: 1, pr: 1.5, breath: 0, vib: 0, shake: 0.3, crack: 0 },
      { c: '第', gap: 0.3, d: 0.18, f0: 305, db: 87, tone: 4, pr: 3, breath: 0, vib: 0, shake: 0.6, crack: 0.5 },
      { c: '二', gap: 0.12, d: 0.2, f0: 315, db: 89, tone: 4, pr: 3.5, breath: 0, vib: 0, shake: 0.7, crack: 0.9 },
      { c: '遍', gap: 0.12, d: 0.5, f0: 340, db: 94, tone: 4, pr: 8, breath: 0.1, vib: 0.2, shake: 0.8, crack: 1 },
      { c: '了', gap: 0.08, d: 0.55, f0: 190, db: 66, tone: 0, pr: 7, breath: 0.8, vib: 0.9, shake: 0.4, crack: 0 },
    ],
  },
  mk('e2', '生氣吼叫｜你給我閉嘴', '你給我閉嘴', [
    { d: 0.3, f0: 230, db: 86, tone: 3, crack: 0.3 },
    { d: 0.25, f0: 250, db: 88, tone: 3 },
    { d: 0.3, f0: 260, db: 90, tone: 3, shake: 0.5 },
    { gap: 0.35, d: 0.4, f0: 300, db: 96, tone: 4, crack: 0.9, shake: 0.6, pr: 3 },
    { d: 0.7, f0: 310, db: 99, tone: 3, crack: 1, vib: 0.3 },
  ]),
  mk('e1', '開心驚喜｜哇太好了我成功了', '哇太好了我成功了', [
    { d: 0.35, f0: 280, db: 84, pr: 7 },
    { f0: 300, db: 86, tone: 4, pr: 4 },
    { d: 0.25, f0: 320, db: 88, tone: 3, pr: 5 },
    { gap: 0.05, d: 0.15, f0: 300, db: 80, tone: 0 },
    { gap: 0.25, d: 0.15, f0: 260, db: 78, tone: 3 },
    { d: 0.22, f0: 310, db: 88, tone: 2, pr: 6 },
    { d: 0.5, f0: 360, db: 94, vib: 0.3, pr: 3 },
    { d: 0.3, f0: 330, db: 86, tone: 0, breath: 0.1 },
  ]),
  mk('e3', '悲傷小聲｜我好想你', '我好想你', [
    { d: 0.4, f0: 130, db: 52, tone: 3, breath: 0.6 },
    { d: 0.4, f0: 125, db: 50, tone: 3, breath: 0.7 },
    { d: 0.5, f0: 120, db: 48, tone: 3, breath: 0.7, pr: 2 },
    { gap: 0.15, d: 0.9, f0: 115, db: 45, tone: 3, breath: 0.9, vib: 0.3, pr: 2 },
  ]),
  mk('e4', '緊張顫抖｜我我我不知道怎麼辦', '我我我不知道怎麼辦', [
    { d: 0.12, f0: 230, db: 66, tone: 3, shake: 0.8 },
    { gap: 0.08, d: 0.12, f0: 235, db: 67, tone: 3, shake: 0.8 },
    { gap: 0.08, d: 0.15, f0: 240, db: 68, tone: 3, shake: 0.9, vib: 0.5 },
    { gap: 0.3, d: 0.2, f0: 220, db: 62, tone: 4, shake: 0.7 },
    { d: 0.18, f0: 225, db: 62, shake: 0.7, vib: 0.6 },
    { d: 0.2, f0: 215, db: 61, tone: 4, shake: 0.8, vib: 0.6 },
    { gap: 0.1, d: 0.2, f0: 230, db: 63, tone: 3, shake: 0.8 },
    { d: 0.15, f0: 210, db: 60, tone: 0, shake: 0.8, breath: 0.3 },
    { d: 0.4, f0: 205, db: 62, tone: 4, shake: 0.9, vib: 0.7, breath: 0.3 },
  ]),
  mk('e5', '疑惑猶豫｜嗯…真的嗎', '嗯真的嗎', [
    { d: 0.6, f0: 170, db: 58, tone: 2, pr: 4, breath: 0.3 },
    { gap: 0.5, d: 0.25, f0: 180, db: 62, tone: 1 },
    { d: 0.15, f0: 175, db: 60, tone: 0 },
    { d: 0.5, f0: 300, db: 68, tone: 2, pr: 8, vib: 0.2 },
  ]),
  mk('e6', '撒嬌拖長音｜好啦好啦拜託嘛', '好啦好啦拜託嘛', [
    { d: 0.3, f0: 260, db: 70, tone: 3, pr: 3 },
    { d: 0.25, f0: 250, db: 68, tone: 0 },
    { gap: 0.1, d: 0.3, f0: 270, db: 72, tone: 3, pr: 3 },
    { d: 0.3, f0: 250, db: 68, tone: 0 },
    { gap: 0.2, d: 0.3, f0: 290, db: 76, tone: 4, pr: 4 },
    { d: 0.3, f0: 300, db: 76, tone: 1 },
    { d: 1.1, f0: 310, db: 78, tone: 0, pr: 6, vib: 0.7, breath: 0.2 },
  ]),
  {
    id: 'flat',
    label: '平淡版｜我真的不想再說第二遍了',
    chars: [
      { c: '我', gap: 0, d: 0.18, f0: 150, db: 60, tone: 3, pr: 2, breath: 0.1, vib: 0, shake: 0, crack: 0 },
      { c: '真', gap: 0.02, d: 0.18, f0: 165, db: 61, tone: 1, pr: 0.6, breath: 0, vib: 0, shake: 0, crack: 0 },
      { c: '的', gap: 0, d: 0.12, f0: 150, db: 58, tone: 0, pr: 0.4, breath: 0.1, vib: 0, shake: 0, crack: 0 },
      { c: '不', gap: 0.1, d: 0.16, f0: 160, db: 61, tone: 4, pr: 1, breath: 0, vib: 0, shake: 0, crack: 0 },
      { c: '想', gap: 0, d: 0.2, f0: 145, db: 60, tone: 3, pr: 2.2, breath: 0, vib: 0, shake: 0, crack: 0 },
      { c: '再', gap: 0.05, d: 0.17, f0: 160, db: 61, tone: 4, pr: 0.8, breath: 0, vib: 0, shake: 0, crack: 0 },
      { c: '說', gap: 0, d: 0.18, f0: 162, db: 60, tone: 1, pr: 0.5, breath: 0, vib: 0, shake: 0, crack: 0 },
      { c: '第', gap: 0.04, d: 0.16, f0: 155, db: 60, tone: 4, pr: 0.8, breath: 0, vib: 0, shake: 0, crack: 0 },
      { c: '二', gap: 0, d: 0.17, f0: 152, db: 60, tone: 4, pr: 0.6, breath: 0, vib: 0, shake: 0, crack: 0 },
      { c: '遍', gap: 0, d: 0.18, f0: 148, db: 59, tone: 4, pr: 0.8, breath: 0.1, vib: 0, shake: 0, crack: 0 },
      { c: '了', gap: 0, d: 0.22, f0: 132, db: 55, tone: 0, pr: 1.2, breath: 0.6, vib: 0, shake: 0, crack: 0 },
    ],
  },
];

const RULES = rawPlan.rules as ShysExactRule[];
const COH = rawPlan.coh as ShysExactCoherence;

import type { AnimationPlaybackMode } from '../../shared/subtitleConfig';

interface ShysSpecPreviewStageProps {
  playbackMode?: AnimationPlaybackMode;
}

export const ShysSpecPreviewStage: React.FC<ShysSpecPreviewStageProps> = ({
  playbackMode = 'hold',
}) => {
  const [presetId, setPresetId] = useState<string>('loud');
  const [timeSec, setTimeSec] = useState<number>(0);
  const [playing, setPlaying] = useState<boolean>(true);
  const [speed, setSpeed] = useState<number>(1);
  const canvasRefs = useRef<Map<number, HTMLCanvasElement>>(new Map());
  const lastFrameRef = useRef<number>(0);

  const preset = SHYS_SPEC_PRESETS.find((p) => p.id === presetId) || SHYS_SPEC_PRESETS[0];
  const analyzed = useMemo(() => analyzeTakeExact(preset.chars, RULES, COH), [preset]);
  const totalDuration = Math.max(0.5, analyzed.end + 0.9);

  // 播放循環：hold 模式播完定格於最終畫面（不自動循環重播）；continuous 模式維持循環
  useEffect(() => {
    if (!playing) return;
    let rafId: number | null = null;
    lastFrameRef.current = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastFrameRef.current) / 1000);
      lastFrameRef.current = now;
      let shouldStop = false;
      setTimeSec((prev) => {
        const next = prev + dt * speed;
        if (next >= totalDuration) {
          if (playbackMode === 'hold') {
            shouldStop = true;
            return totalDuration;
          }
          return 0;
        }
        return next;
      });
      if (shouldStop) {
        setPlaying(false);
        return;
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [playing, speed, totalDuration, playbackMode]);

  // 依組長原碼 seg 決定當前顯示的句子段
  let currentSeg = 0;
  for (const c of analyzed.tl) {
    if (timeSec >= c.start) currentSeg = c.sg;
  }

  // 在 Canvas 繪製純白 spiky / liquify / bulge / ripple
  useEffect(() => {
    analyzed.tl.forEach((c, idx) => {
      if (c.sg !== currentSeg) return;
      const v = computeVisualExact(c, RULES, COH);
      const cv = canvasRefs.current.get(idx);
      if (!cv) return;
      const tt = timeSec - c.start;
      const p = shysClamp(tt / c.d, 0, 1);
      const speaking = timeSec >= c.start && timeSec < c.end;
      const isHold = playbackMode === 'hold';
      const charT = isHold ? Math.min(timeSec, c.end) : timeSec;

      if (v.crack > 0) {
        let env = 0;
        if (timeSec >= c.start) {
          if (isHold) {
            env = 0.72 * shysEase(p);
          } else if (speaking) {
            env =
              shysEase(shysClamp(tt / 0.05, 0, 1)) *
              (0.55 + 0.45 * Math.abs(Math.sin(timeSec * 34 + idx * 1.7))) *
              (1 - 0.45 * p);
          } else {
            env = 0.4 * (1 - shysEase(shysClamp((timeSec - c.end) / 0.4, 0, 1))) + 0.06;
          }
        }
        drawSpikyGlyph(cv, c.c, v.size, v.weight, v.crack * env, charT, idx * 5 + 40);
      } else if (v.warp > 0) {
        const flow = speaking ? timeSec : Math.min(timeSec, c.end);
        drawLiquifyGlyph(cv, c.c, v.size, v.weight, v.warp * shysEase(p), flow, idx * 7 + 50, COH.tex);
      } else if (c.evx === 'fisheye') {
        drawBulgeGlyph(cv, c.c, v.size, v.weight, 0.45 * shysEase(shysClamp(tt / 0.35, 0, 1)));
      } else if (c.evx === 'tremble' || c.shake > 0.4) {
        drawRippleGlyph(cv, c.c, v.size, v.weight, 1.6, charT);
      }
    });
  }, [analyzed, currentSeg, timeSec, playbackMode]);

  return (
    <div className="w-full rounded-2xl bg-[#111111] border border-white/10 overflow-hidden shadow-xl">
      {/* 頂部下拉選單列 */}
      <div className="px-5 py-3 bg-[#1A1A1A] border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="text-xs font-bold text-white/90 tracking-wider">即時預覽</span>
          <select
            aria-label="選擇即時預覽例句"
            value={presetId}
            onChange={(e) => {
              setPresetId(e.target.value);
              setTimeSec(0);
              setPlaying(true);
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
          組長原版引擎 · 純白 Canvas 2D（spiky / liquify / bulge / ripple）
        </span>
      </div>

      {/* 黑色動態舞台（靠左依停頓換句，與組長原型一致） */}
      <div className="relative h-56 sm:h-64 px-8 sm:px-14 flex items-center justify-start overflow-hidden bg-[#0E0E0E]">
        <div className="flex items-end whitespace-nowrap">
          {analyzed.tl.map((c, idx) => {
            if (c.sg !== currentSeg) return null;
            const shown = timeSec >= c.start;
            if (!shown) return null;
            const v = computeVisualExact(c, RULES, COH);
            const ap = shysClamp((timeSec - c.start) / 0.12, 0, 1);
            const p = shysClamp((timeSec - c.start) / c.d, 0, 1);
            const sx = 1 + (v.sx - 1) * shysEase(p);
            const ml = idx === 0 || analyzed.tl[idx - 1].sg !== c.sg ? 0 : v.ml;
            const exw =
              COH.space + (COH.noOv ? v.crack * v.size * 0.3 + v.warp * 0.9 + (c.emph ? v.size * 0.06 : 0) : 0);
            const useCanvas = v.crack > 0 || v.warp > 0 || c.evx === 'fisheye' || c.evx === 'tremble' || c.shake > 0.4;
            const blurVal = v.blur > 0 ? v.blur * (1.5 - 0.9 * shysEase(p)) : 0;
            const op = (v.light ? 0.66 : 1) * ap;
            const ty = -(1 - COH.bm) * v.y + (1 - ap) * 8;

            return (
              <span
                key={`${preset.id}-${idx}`}
                className="relative inline-flex items-center justify-center leading-none"
                style={{
                  marginLeft: `${(ml + exw / 2).toFixed(1)}px`,
                  fontSize: `${v.size.toFixed(1)}px`,
                  fontWeight: v.weight,
                  fontFamily: '"Noto Sans TC", sans-serif',
                  color: useCanvas ? 'transparent' : '#FFFFFF',
                  opacity: op,
                  filter: blurVal > 0.05 ? `blur(${blurVal.toFixed(2)}px)` : undefined,
                  transform: `translate3d(0, ${ty.toFixed(1)}px, 0) scaleX(${sx.toFixed(3)})`,
                  textShadow:
                    !useCanvas && c.emph ? '0 0 18px rgba(255,255,255,0.45)' : undefined,
                }}
              >
                {c.c}
                {useCanvas && (
                  <canvas
                    ref={(el) => {
                      if (el) canvasRefs.current.set(idx, el);
                      else canvasRefs.current.delete(idx);
                    }}
                    className="absolute pointer-events-none"
                    style={{
                      filter:
                        v.crack > 0 ? 'drop-shadow(0 0 8px rgba(255,255,255,0.55))' : undefined,
                    }}
                  />
                )}
              </span>
            );
          })}
        </div>
      </div>

      {/* 原版播放控制列（播放／暫停／速度／拖曳時間軸） */}
      <div className="px-5 py-3 bg-[#1A1A1A] border-t border-white/10 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => {
            if (timeSec >= totalDuration - 0.05) setTimeSec(0);
            setPlaying((v) => !v);
          }}
          className="px-4 py-1.5 rounded-lg bg-white text-black text-xs font-bold hover:bg-white/85 transition cursor-pointer"
        >
          {playing ? '❚❚ 暫停' : '▶ 播放'}
        </button>
        <select
          aria-label="播放速度"
          value={String(speed)}
          onChange={(e) => setSpeed(Number(e.target.value))}
          className="px-2 py-1.5 rounded-lg bg-black/50 border border-white/20 text-white text-xs cursor-pointer"
        >
          <option value="1">1×</option>
          <option value="0.5">0.5×</option>
          <option value="0.25">0.25×</option>
        </select>
        <input
          type="range"
          min={0}
          max={totalDuration}
          step={0.01}
          value={timeSec}
          onChange={(e) => {
            setPlaying(false);
            setTimeSec(Number(e.target.value));
          }}
          aria-label="播放時間軸"
          className="flex-1 min-w-[140px] accent-white cursor-pointer"
        />
        <span className="text-xs font-mono text-white/75 min-w-[54px] text-right">
          {timeSec.toFixed(2)} s
        </span>
      </div>
    </div>
  );
};
