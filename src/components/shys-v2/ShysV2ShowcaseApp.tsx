import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Menu, X, Mic, MicOff, Download, Usb, Check, Minus } from 'lucide-react';
import rawShysPlan from '../../config/shysParamsDefault.json';
import {
  computeCoordinatedLineStyles,
  parseShysParamPlan,
  SHYS_EVENT_LABELS,
  type ShysEventId,
} from '../../core/shysParamsEngine';
import { useAudioAnalyzer } from '../../hooks/useAudioAnalyzer';
import { useVoiceTuner } from '../../hooks/useVoiceTuner';
import {
  sanitizeConfig,
  type AnimationPlaybackMode,
} from '../../shared/subtitleConfig';
import { DotMatrixWave } from './DotMatrixWave';
import { ShysSpecPreviewStage } from './ShysSpecPreviewStage';

interface ShysV2ShowcaseAppProps {
  onOpenLegacyStudio: () => void;
}

const DEFAULT_PLAN = parseShysParamPlan(rawShysPlan)!;

const SHOWCASE_EFFECTS: Array<{
  id: 'normal' | ShysEventId;
  label: string;
  sample: string;
  desc: string;
}> = [
  { id: 'normal', label: 'Normal', sample: '你今天好嗎', desc: '標準白字字幕，無情緒物理形變' },
  { id: 'explode', label: 'Effect. 1', sample: '太扯了吧！', desc: '爆麥炸開（explode · outMax 120）' },
  { id: 'wind', label: 'Effect. 2', sample: '呼—風吹過', desc: '氣音飄散（wind · outMax 24）' },
  { id: 'fisheye', label: 'Effect. 3', sample: '真的假的ㄥ', desc: '音節膨脹（fisheye · outMax 0.8）' },
  { id: 'echo', label: 'Effect. 4', sample: '喔咿喔咿—', desc: '空間回音重影（echo · outMax 50）' },
  { id: 'roar', label: 'Effect. 5', sample: '不要鬧了！', desc: '高能量吼叫（roar · outMax 1.6）' },
];

const EMOTION_PRESETS: Array<{
  id: string;
  label: string;
  event: ShysEventId;
  volume: number;
  speed: number;
  intensity: number;
  smooth: number;
  sample: string;
}> = [
  {
    id: 'happy',
    label: '開心',
    event: 'surprise',
    volume: 74,
    speed: 68,
    intensity: 76,
    smooth: 45,
    sample: '太好了！今天就這樣決定！',
  },
  {
    id: 'angry',
    label: '憤怒',
    event: 'roar',
    volume: 94,
    speed: 82,
    intensity: 95,
    smooth: 22,
    sample: '我真的不想再聽一遍了！',
  },
  {
    id: 'sad',
    label: '難過',
    event: 'fadeout',
    volume: 32,
    speed: 28,
    intensity: 58,
    smooth: 82,
    sample: '算了…你先忙吧…',
  },
  {
    id: 'fear',
    label: '恐懼',
    event: 'tremble',
    volume: 55,
    speed: 62,
    intensity: 80,
    smooth: 30,
    sample: '等一下…後面是不是有人？',
  },
  {
    id: 'surprise',
    label: '驚訝',
    event: 'explode',
    volume: 90,
    speed: 74,
    intensity: 92,
    smooth: 35,
    sample: '欸！你說什麼再說一次！',
  },
  {
    id: 'disgust',
    label: '厭惡',
    event: 'snap',
    volume: 60,
    speed: 40,
    intensity: 72,
    smooth: 50,
    sample: '蛤…真的超母湯的欸。',
  },
];

const GALLERY_CELLS: Array<{ text: string; event: ShysEventId; energy: number }> = [
  { text: '好耶！', event: 'surprise', energy: 0.85 },
  { text: '真假？', event: 'fisheye', energy: 0.72 },
  { text: '我不同意', event: 'snap', energy: 0.68 },
  { text: '喔不！', event: 'tremble', energy: 0.75 },
  { text: '好痛喔…', event: 'fadeout', energy: 0.55 },
  { text: '不可能！', event: 'explode', energy: 0.9 },
  { text: '太扯了', event: 'wind', energy: 0.78 },
  { text: '為什麼？', event: 'sway', energy: 0.66 },
  { text: '心跳加速', event: 'echo', energy: 0.8 },
];

const COMPARISON_ROWS: Array<{
  feature: string;
  shys: boolean;
  phont: boolean;
  premiere: boolean;
}> = [
  { feature: '字幕動態效果', shys: true, phont: true, premiere: false },
  { feature: '逐字字幕同步', shys: true, phont: true, premiere: true },
  { feature: '聲音轉化視覺', shys: true, phont: true, premiere: false },
  { feature: '中文語音轉化', shys: true, phont: false, premiere: true },
  { feature: '即時生成視覺', shys: true, phont: false, premiere: false },
];

const NAV_ITEMS = [
  { id: 'showcase', label: '效果展示', sub: 'SHOWCASE' },
  { id: 'maker', label: '字形製作', sub: 'LAB & MIDI' },
  { id: 'tech', label: '技術', sub: 'TECHNOLOGY' },
  { id: 'positioning', label: '定位', sub: 'POSITIONING' },
];

/**
 * UI 2ver 主站：
 * P1 滿版情境影片＋開關 → P2/P3 導覽＋點陣波浪＋側滑選單 →
 * P4 效果展示 → P5 字形製作（麥克風＋KORG nanoKONTROL2 MIDI 4 推桿）→
 * P6 技術 → P7 定位 → P8 核心價值＋3×3 中文展示格＋Footer
 */
export const ShysV2ShowcaseApp: React.FC<ShysV2ShowcaseAppProps> = ({ onOpenLegacyStudio }) => {
  const [heroDynamicOn, setHeroDynamicOn] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [downloadModalOpen, setDownloadModalOpen] = useState(false);

  // P4 效果展示
  const [selectedEffectIdx, setSelectedEffectIdx] = useState(0);
  const [showcaseSlider, setShowcaseSlider] = useState(75);

  // P5 字形製作（支援 6 情緒預設 + 4 支垂直推桿 + 麥克風 + MIDI）
  const [activeEmotionId, setActiveEmotionId] = useState('happy');
  const [customPhrase, setCustomPhrase] = useState('See How U Speak');
  const [faderVolume, setFaderVolume] = useState(65);
  const [faderSpeed, setFaderSpeed] = useState(50);
  const [faderIntensity, setFaderIntensity] = useState(72);
  const [faderSmooth, setFaderSmooth] = useState(Math.round(DEFAULT_PLAN.coh.smooth * 100));
  const [micEnabled, setMicEnabled] = useState(false);
  const [phaseTick, setPhaseTick] = useState(0);
  const [replayEpoch, setReplayEpoch] = useState(0);
  const [playbackMode, setPlaybackMode] = useState<AnimationPlaybackMode>(() => {
    try {
      const raw = window.localStorage.getItem('shys_web_admin_active_config_v1');
      return sanitizeConfig(raw ? JSON.parse(raw) : null).animation.playbackMode;
    } catch {
      return 'hold';
    }
  });

  const rafRef = useRef<number | null>(null);
  const audio = useAudioAnalyzer();
  const muteInputRef = useRef(audio.muteInput);
  muteInputRef.current = audio.muteInput;
  const tuner = useVoiceTuner({
    onMicGainChange: (gain) => {
      // KORG nanoKONTROL2 第 8 軌：同步控制平滑度／收音增益
      audio.setMicGainMultiplier(gain);
      setFaderSmooth(Math.round(Math.max(0, Math.min(100, ((gain - 1) / 11) * 100))));
    },
    onNavCommand: (cmd) => {
      if (cmd === 'PREV') {
        setSelectedEffectIdx((i) => (i - 1 + SHOWCASE_EFFECTS.length) % SHOWCASE_EFFECTS.length);
      } else if (cmd === 'NEXT') {
        setSelectedEffectIdx((i) => (i + 1) % SHOWCASE_EFFECTS.length);
      }
    },
  });

  // MIDI 推桿雙向連動 P5 垂直推桿
  useEffect(() => {
    if (tuner.midiStatus !== 'connected') return;
    setFaderVolume(Math.round(((tuner.voiceTune.pitchSemitones + 8) / 16) * 100));
    setFaderSpeed(Math.round(((tuner.voiceTune.speedRate - 0.7) / 0.75) * 100));
    setFaderIntensity(Math.round(tuner.voiceTune.echoAmount * 100));
  }, [tuner.midiStatus, tuner.voiceTune]);

  // 逐字播放動畫相位驅動：
  // - hold（預設）：播完一次逐字變形後停在最終定格相位，停止 RAF 循環，不再自動淡出重播或持續浮動
  // - continuous：保留原有循環動態展示
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const start = performance.now();
    let lastEmit = start;
    const holdEndSec = 3.2;
    const tick = (now: number) => {
      const elapsedSec = (now - start) / 1000;
      if (playbackMode === 'hold' && elapsedSec >= holdEndSec) {
        setPhaseTick(holdEndSec);
        rafRef.current = null;
        return;
      }
      if (now - lastEmit >= 75) {
        lastEmit = now;
        setPhaseTick(elapsedSec);
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [replayEpoch, playbackMode]);

  const handleToggleMic = async () => {
    if (micEnabled) {
      audio.muteInput(true);
      setMicEnabled(false);
    } else {
      const ok = await audio.unlockAudio();
      if (ok) audio.muteInput(false);
      setMicEnabled(ok);
    }
  };

  useEffect(() => {
    return () => {
      muteInputRef.current(true);
    };
  }, []);

  const handleSelectEmotion = (presetId: string) => {
    const preset = EMOTION_PRESETS.find((e) => e.id === presetId);
    if (!preset) return;
    setActiveEmotionId(preset.id);
    setFaderVolume(preset.volume);
    setFaderSpeed(preset.speed);
    setFaderIntensity(preset.intensity);
    setFaderSmooth(preset.smooth);
    setCustomPhrase(preset.sample);
    setPhaseTick(0);
    setReplayEpoch((n) => n + 1);
  };

  const scrollToSection = (id: string) => {
    setDrawerOpen(false);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const activeShowcase = SHOWCASE_EFFECTS[selectedEffectIdx] || SHOWCASE_EFFECTS[0];

  const heroStyles = useMemo(
    () =>
      computeCoordinatedLineStyles(
        '我們等一下要直接去設計館討論耶！',
        DEFAULT_PLAN,
        heroDynamicOn ? 0.78 : 0,
        {
          speed01: 0.6,
          smooth01: DEFAULT_PLAN.coh.smooth,
          pitch01: heroDynamicOn ? 0.68 : 0.5,
          eventOverride: heroDynamicOn ? 'surprise' : '',
          intensity01: heroDynamicOn ? 0.85 : 0,
          phaseTick: playbackMode === 'hold' ? 1 : phaseTick,
          baseFontSizePx: 34,
        }
      ),
    [heroDynamicOn, playbackMode, phaseTick]
  );

  const showcaseStyles = useMemo(
    () =>
      computeCoordinatedLineStyles(
        activeShowcase.sample,
        DEFAULT_PLAN,
        activeShowcase.id === 'normal' ? 0 : showcaseSlider / 100,
        {
          speed01: 0.55,
          smooth01: DEFAULT_PLAN.coh.smooth,
          pitch01: 0.6,
          eventOverride: activeShowcase.id === 'normal' ? '' : activeShowcase.id,
          intensity01: activeShowcase.id === 'normal' ? 0 : showcaseSlider / 100,
          phaseTick: playbackMode === 'hold' ? 1 : phaseTick,
          baseFontSizePx: 44,
        }
      ),
    [activeShowcase, showcaseSlider, playbackMode, phaseTick]
  );

  const renderSpokenChars = (
    styles: ReturnType<typeof computeCoordinatedLineStyles>,
    stepSec: number,
    holdSec = 1.4,
    darkBg = true
  ) => {
    const total = Math.max(1, styles.length);
    const cycleSec = total * stepSec + holdSec + 0.28;
    const isHold = playbackMode === 'hold';
    const t = isHold ? phaseTick : phaseTick % cycleSec;
    const isResetting = !isHold && t > total * stepSec + holdSec;

    return styles.map((s, idx) => {
      const charStart = idx * stepSec;
      const shown = t >= charStart && !isResetting;
      const progress = shown ? Math.min(1, Math.max(0.05, (t - charStart) / 0.16)) : 0;
      const eased = 1 - Math.pow(1 - progress, 3);

      return (
        <span
          key={`${idx}-${s.char}`}
          data-testid={darkBg ? `hero-char-${idx}` : undefined}
          className="inline-block transition-opacity duration-150"
          style={{
            fontSize: `${s.fontSizePx}px`,
            fontWeight: s.fontWeight,
            fontFamily: s.isKaiti
              ? '"DFKai-SB", "BiauKai", "Kaiti TC", serif'
              : '"Noto Sans TC", "Inter", system-ui, sans-serif',
            transform: `translate3d(${s.translateXPx * 0.25}px, ${s.translateYPx.toFixed(1)}px, 0) scale(${s.scaleX.toFixed(2)}, ${s.scaleY.toFixed(2)})`,
            letterSpacing: `${s.letterSpacingPx}px`,
            filter: s.blurPx > 0.05 && shown ? `blur(${s.blurPx}px)` : undefined,
            opacity: shown ? Number((s.opacity * eased).toFixed(2)) : 0,
            textShadow:
              darkBg && s.isHighlight && shown ? '0 0 18px rgba(255,255,255,0.45)' : undefined,
            color: darkBg ? '#FFFFFF' : '#0A0A0A',
          }}
        >
          {s.char === ' ' ? '\u00A0' : s.char}
        </span>
      );
    });
  };

  const renderStyledChars = (
    styles: ReturnType<typeof computeCoordinatedLineStyles>,
    darkBg = true
  ) =>
    styles.map((s, idx) => (
      <span
        key={`${idx}-${s.char}`}
        className="inline-block transition-[transform,opacity] duration-150"
        style={{
          fontSize: `${s.fontSizePx}px`,
          fontWeight: s.fontWeight,
          fontFamily: s.isKaiti
            ? '"DFKai-SB", "BiauKai", "Kaiti TC", serif'
            : '"Noto Sans TC", "Inter", system-ui, sans-serif',
          transform: `translate3d(${s.translateXPx}px, ${s.translateYPx}px, 0) scale(${s.scaleX}, ${s.scaleY}) rotate(${s.rotateDeg}deg)`,
          letterSpacing: `${s.letterSpacingPx}px`,
          filter: s.blurPx > 0.05 ? `blur(${s.blurPx}px)` : undefined,
          opacity: s.opacity,
          textShadow: s.textShadow !== 'none' ? s.textShadow : undefined,
          color: darkBg ? '#FFFFFF' : '#0A0A0A',
        }}
      >
        {s.char === ' ' ? '\u00A0' : s.char}
      </span>
    ));

  return (
    <div className="min-h-screen bg-[#DDDCDC] text-[#0D0D0D] overflow-x-hidden selection:bg-black selection:text-white">
      {/* P2 頂部固定導覽列 */}
      <header className="sticky top-0 z-40 flex items-center justify-between px-5 sm:px-10 py-4 bg-[#DDDCDC]/95 border-b border-black/10">
        <div className="flex items-center gap-4 sm:gap-6">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="font-bold tracking-[0.12em] text-xs sm:text-sm uppercase text-black hover:opacity-70 transition"
          >
            LIST &nbsp; OPEN &nbsp; SHOWCASE
          </button>
          <button
            type="button"
            onClick={onOpenLegacyStudio}
            className="hidden md:inline-flex items-center px-3 py-1 rounded-full border border-black/20 text-[11px] font-medium text-black/70 hover:bg-black hover:text-white transition"
          >
            舊版配音體驗
          </button>
        </div>

        <div className="flex items-center gap-3">
          {tuner.midiStatus === 'connected' && (
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-100 border border-emerald-500/40 text-[11px] text-emerald-900">
              <Usb className="w-3 h-3" />
              MIDI 已連線
            </span>
          )}
          <button
            type="button"
            onClick={() => setDownloadModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-black text-white text-xs font-bold tracking-wider hover:bg-black/80 transition"
          >
            <Download className="w-3.5 h-3.5" />
            下載
          </button>
          <button
            type="button"
            aria-label="開啟選單"
            onClick={() => setDrawerOpen(true)}
            className="w-9 h-9 rounded-full border border-black/70 flex items-center justify-center hover:bg-black hover:text-white transition"
          >
            <Menu className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* P3 右側滑出選單 Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/35 backdrop-blur-xs">
          <button
            type="button"
            aria-label="關閉選單背景"
            className="flex-1 cursor-default"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="w-full max-w-xs sm:max-w-sm h-full bg-[#ECEBEB] shadow-2xl flex flex-col justify-between">
            <div className="p-6 flex items-center justify-end gap-3 border-b border-black/10">
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  setDownloadModalOpen(true);
                }}
                className="px-5 py-2 rounded-full bg-black text-white text-xs font-bold"
              >
                下載
              </button>
              <button
                type="button"
                aria-label="關閉選單"
                onClick={() => setDrawerOpen(false)}
                className="w-9 h-9 rounded-full border border-black/70 flex items-center justify-center hover:bg-black hover:text-white transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <nav className="flex-1 px-8 py-8 flex flex-col justify-center gap-7">
              {NAV_ITEMS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => scrollToSection(item.id)}
                  className="group text-left border-b border-dashed border-black/45 pb-3 flex items-baseline justify-between hover:border-black transition"
                >
                  <span className="text-xl font-bold tracking-wide text-black">{item.label}</span>
                  <span className="text-[10px] tracking-[0.18em] text-black/45 group-hover:text-black transition">
                    {item.sub}
                  </span>
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onOpenLegacyStudio();
                }}
                className="text-left text-xs text-black/60 hover:text-black underline underline-offset-4 pt-2"
              >
                切換回舊版「模仿配音體驗」 →
              </button>
            </nav>

            <div className="bg-black text-white px-8 py-12 flex items-center justify-center">
              <p className="text-2xl font-black tracking-tight">See How You Speak.</p>
            </div>
          </aside>
        </div>
      )}

      {/* P1 Hero 滿版情境示範區 + 超大黑白 Toggle 開關 */}
      <section className="relative w-full min-h-[78vh] bg-[#0B0D10] text-white flex flex-col items-center justify-between px-5 sm:px-10 py-14 overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_35%,rgba(255,255,255,0.08),transparent_60%)] pointer-events-none" />
        <div className="relative z-10 w-full max-w-5xl flex items-center justify-between text-[11px] tracking-[0.2em] uppercase text-white/50">
          <span>SEE HOW YOU SPEAK // V2</span>
          <span>PODCAST · YOUTUBE · LIVE DEMO</span>
        </div>

        <div className="relative z-10 w-full max-w-5xl text-center my-10">
          <p className="text-xs uppercase tracking-[0.28em] text-white/75 mb-4">
            {heroDynamicOn ? '動態情緒字幕 ON · SHYS 參數方案 v1' : '一般平淡字幕 OFF'}
          </p>
          <div className="min-h-[120px] flex flex-wrap items-end justify-center leading-tight px-2">
            {heroDynamicOn ? (
              renderSpokenChars(heroStyles, 0.18, 1.5, true)
            ) : (
              <span className="text-2xl sm:text-4xl font-normal tracking-wide text-white/90">
                我們等一下要直接去設計館討論耶！
              </span>
            )}
          </div>
        </div>

        <div className="relative z-10 flex flex-col items-center gap-4">
          <button
            type="button"
            data-testid="landing-start-btn"
            aria-label="切換動態情緒字幕"
            aria-pressed={heroDynamicOn}
            onClick={() => {
              setHeroDynamicOn((v) => {
                const next = !v;
                if (next) {
                  setPhaseTick(0);
                  setReplayEpoch((n) => n + 1);
                }
                return next;
              });
            }}
            className={`relative w-32 h-16 rounded-full border-2 border-white/80 p-1.5 transition-colors duration-300 ${
              heroDynamicOn ? 'bg-black' : 'bg-white/25'
            }`}
          >
            <span
              className={`block w-12 h-12 rounded-full bg-white shadow-lg transition-transform duration-300 ${
                heroDynamicOn ? 'translate-x-16' : 'translate-x-0'
              }`}
            />
          </button>
          <div className="flex items-center gap-2 flex-wrap justify-center">
            <button
              type="button"
              data-testid="hero-playback-toggle"
              onClick={() => {
                setPlaybackMode((m) => (m === 'hold' ? 'continuous' : 'hold'));
                setPhaseTick(0);
                setReplayEpoch((n) => n + 1);
              }}
              className="rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[11px] text-white/85 hover:bg-white/20 cursor-pointer"
            >
              {playbackMode === 'hold' ? '模式：變形後定格' : '模式：持續動態'}
            </button>
            <button
              type="button"
              data-testid="hero-replay-btn"
              onClick={() => {
                setPhaseTick(0);
                setReplayEpoch((n) => n + 1);
              }}
              className="rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[11px] text-white/85 hover:bg-white/20 cursor-pointer"
            >
              ↺ 重播變形
            </button>
          </div>
          <p className="text-xs text-white/60 tracking-wider">
            點擊開關對比「一般字幕」與「聲音驅動動態字幕」
          </p>
        </div>
      </section>

      {/* P2 點陣波浪過場 */}
      <div className="relative bg-[#DDDCDC] pt-16 pb-4">
        <div className="max-w-6xl mx-auto px-6 sm:px-10">
          <h1 className="text-5xl sm:text-7xl font-black tracking-tight text-black">
            See How You Speak.
          </h1>
          <p className="mt-4 max-w-2xl text-sm sm:text-base text-black/70 leading-relaxed">
            專為華語語氣與情緒打造的聲學動態字幕系統。整合 11 條基礎聲學規則、14 種事件特效與
            `coh` 協調防重疊引擎，讓每一句話都「看得見語氣」。
          </p>
        </div>
        <DotMatrixWave className="mt-6" height={180} />
      </div>

      {/* P4 效果展示 */}
      <section
        id="showcase"
        className="relative bg-[#DDDCDC] border-t border-black/10 pt-20 pb-24 px-6 sm:px-10"
      >
        <div className="max-w-6xl mx-auto">
          <h2 className="text-2xl sm:text-3xl font-black mb-6">效果展示</h2>

          <div className="mb-12">
            <ShysSpecPreviewStage playbackMode={playbackMode} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            {/* 左側暗灰方形預覽框 */}
            <div className="lg:col-span-6 flex flex-col items-center">
              <div className="relative w-full max-w-md aspect-square rounded-2xl bg-[#3D3D3D] shadow-inner flex items-center justify-center overflow-hidden px-6">
                <div className="absolute inset-y-8 left-1/2 w-px border-l border-dashed border-white/45" />
                <div className="absolute inset-x-8 top-1/2 h-px border-t border-dashed border-white/45" />
                <div className="relative z-10 text-center flex flex-wrap items-center justify-center">
                  {renderStyledChars(showcaseStyles, true)}
                </div>
              </div>
              <p className="mt-4 text-base font-bold text-black">{activeShowcase.label}</p>
              <p className="text-xs text-black/60">{activeShowcase.desc}</p>
            </div>

            {/* 右側 Normal / Effect. 1~5 清單 + 垂直拉桿 */}
            <div className="lg:col-span-6 flex items-center justify-between gap-6">
              <div className="flex-1 space-y-3">
                {SHOWCASE_EFFECTS.map((eff, idx) => {
                  const active = idx === selectedEffectIdx;
                  return (
                    <button
                      key={eff.id}
                      type="button"
                      onClick={() => setSelectedEffectIdx(idx)}
                      className={`w-full px-6 py-4 rounded-md text-left transition flex items-center justify-between ${
                        active
                          ? 'bg-[#8F8F8F] text-white font-black shadow-sm border-x-2 border-dashed border-black/60'
                          : 'bg-transparent text-white/80 bg-black/20 hover:bg-black/35 font-semibold'
                      }`}
                    >
                      <span className="text-xl">{eff.label}</span>
                      <span className="text-xs opacity-85">
                        {eff.id === 'normal' ? '原始字幕' : SHYS_EVENT_LABELS[eff.id]}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="hidden sm:flex flex-col items-center gap-3">
                <span className="text-[10px] font-bold tracking-widest uppercase text-black/60">
                  強度
                </span>
                <div className="h-72 flex items-center justify-center">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={showcaseSlider}
                    onChange={(e) => setShowcaseSlider(Number(e.target.value))}
                    aria-label="效果展示強度拉桿"
                    className="w-64 -rotate-90 accent-black cursor-pointer"
                  />
                </div>
                <span className="text-xs font-mono font-bold">{showcaseSlider}%</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* P5 字形製作（互動實驗室 + 6 情緒按鈕 + 4 支垂直推桿 + 麥克風 + MIDI） */}
      <section
        id="maker"
        className="relative bg-[#DDDCDC] border-t border-black/10 pt-20 pb-24 px-6 sm:px-10"
      >
        <div className="max-w-6xl mx-auto">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
            <div>
              <h2 className="text-2xl sm:text-3xl font-black">字形製作</h2>
              <p className="text-xs text-black/60 mt-1">
                調整後將自動播放一次 · 可接上 KORG nanoKONTROL2 MIDI 控制器即時連動推桿
              </p>
            </div>
            <input
              type="text"
              value={customPhrase}
              onChange={(e) => setCustomPhrase(e.target.value)}
              placeholder="輸入你想測試的句子..."
              className="px-4 py-2 rounded-full bg-white/80 border border-black/20 text-sm text-black w-full sm:w-64 focus:outline-none focus:border-black"
            />
          </div>

          {/* 上方黑底動態展示區：直接採用組長原版純白 Canvas 2D 斷句爆裂引擎（無毛毛蟲蠕動） */}
          <ShysSpecPreviewStage playbackMode={playbackMode} />

          {/* 下方灰底控制面板 */}
          <div className="mt-6 rounded-2xl bg-[#9B9B9B]/90 p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center shadow-sm">
            {/* 6 情緒預設 + 麥克風按鈕 */}
            <div className="lg:col-span-5 flex flex-col justify-between gap-6">
              <div className="grid grid-cols-2 gap-3">
                {EMOTION_PRESETS.map((preset) => {
                  const isActive = preset.id === activeEmotionId;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectEmotion(preset.id)}
                      className={`py-2.5 px-5 rounded-full text-sm font-bold tracking-widest transition border ${
                        isActive
                          ? 'bg-black text-white border-black'
                          : 'bg-white text-black border-black/25 hover:bg-black/10'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-3 pt-2">
                <span className="text-sm font-bold text-black">按下</span>
                <button
                  type="button"
                  onClick={handleToggleMic}
                  aria-label={micEnabled ? '關閉麥克風' : '開啟麥克風'}
                  className={`w-12 h-12 rounded-xl border-2 border-black flex items-center justify-center transition ${
                    micEnabled ? 'bg-red-600 text-white' : 'bg-white text-black hover:bg-black hover:text-white'
                  }`}
                >
                  {micEnabled ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                </button>
                <span className="text-sm font-bold text-black">
                  {micEnabled
                    ? `收音中（${Math.round(audio.audioMetrics.smoothVolume)}）`
                    : '開啟麥克風'}
                </span>
              </div>
            </div>

            {/* 4 支垂直推桿 */}
            <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-4 items-end text-center">
              {[
                { label: '聲音大小', val: faderVolume, set: setFaderVolume },
                { label: '速度快慢', val: faderSpeed, set: setFaderSpeed },
                { label: '情緒強度', val: faderIntensity, set: setFaderIntensity },
                { label: '抑揚頓挫（平滑度）', val: faderSmooth, set: setFaderSmooth },
              ].map((fader) => (
                <div key={fader.label} className="flex flex-col items-center gap-3">
                  <div className="h-44 flex items-center justify-center">
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={fader.val}
                      onChange={(e) => fader.set(Number(e.target.value))}
                      aria-label={fader.label}
                      className="w-36 -rotate-90 accent-black cursor-pointer"
                    />
                  </div>
                  <span className="text-xs font-mono font-bold text-black">{fader.val}</span>
                  <span className="text-xs font-bold text-black/90">{fader.label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* P6 技術 */}
      <section
        id="tech"
        className="relative bg-[#DDDCDC] border-t border-black/10 pt-20 pb-24 px-6 sm:px-10"
      >
        <div className="max-w-6xl mx-auto">
          <h2 className="text-2xl sm:text-3xl font-black mb-4">技術</h2>
          <p className="text-sm text-black/75 max-w-2xl mb-10 leading-relaxed">
            透過 Web Audio API 即時分析音量（dB）、音高（半音 st）、音長、氣音與破音，依{' '}
            <strong>SHYS 完整規格 v{DEFAULT_PLAN.version}</strong> 的 5 步驟流程轉譯為純白動態字幕。
          </p>

          <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
            {[
              {
                step: '01',
                title: '逐字資料',
                desc: '每個字帶有音高、音量、tone、氣音、顫音與破音數值（示範為預設資料，錄音則由聲音即時分析）。',
              },
              {
                step: '02',
                title: '算相對值',
                desc: '將每個字與整句平均比較：音量大幾 dB、音高高幾個半音、音長比平均長或短。',
              },
              {
                step: '03',
                title: '規則換畫面',
                desc: '線性映射至視覺參數，例如音量相對值對應字級 38–100px、音長對應字寬 76–220%。',
              },
              {
                step: '04',
                title: '協調做限制',
                desc: `強調上限 ${DEFAULT_PLAN.coh.highlight} 字、每字效果上限 ${DEFAULT_PLAN.coh.budget} 種、平滑 ${DEFAULT_PLAN.coh.smooth}、停頓換句、底部對齊 0.8 與整句液化。`,
              },
              {
                step: '05',
                title: '事件特效',
                desc: '14 種標記事件（爆炸、風吹等）；唯一自動觸發為「氣息漸弱（比前一字低 ≥ 4dB）」。',
              },
            ].map((item) => (
              <div
                key={item.step}
                className="rounded-2xl bg-white/80 border border-black/10 p-5 flex flex-col gap-2"
              >
                <span className="text-xs font-mono font-bold text-black/45">{item.step}</span>
                <h3 className="text-base font-black text-black">{item.title}</h3>
                <p className="text-xs text-black/70 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>

          <div className="mt-6 rounded-xl bg-black/5 border border-black/10 px-5 py-4 text-xs text-black/75 leading-relaxed space-y-1">
            <p>
              <strong>固定種子一致性：</strong>破音與顫抖的細小抖動使用固定公式（以字元編號為種子），因此每次重播結果完全一致，不是隨機重骰。
            </p>
            <p>
              <strong>目前限制：</strong>本網頁不含語音辨識，直接錄音時文字係對應既定台詞，音高與音量則由實際聲音量測取得。
            </p>
          </div>
        </div>
      </section>

      {/* P7 定位 */}
      <section
        id="positioning"
        className="relative bg-[#DDDCDC] border-t border-black/10 pt-20 pb-24 px-6 sm:px-10"
      >
        <div className="max-w-6xl mx-auto">
          <h2 className="text-2xl sm:text-3xl font-black mb-10">定位</h2>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            {/* 左：2×2 象限圖 */}
            <div className="lg:col-span-6 rounded-2xl bg-[#ECEBEB] border border-black/10 p-6 relative min-h-[360px] flex flex-col justify-between">
              <div className="text-center text-[11px] font-bold text-black/60">
                字幕的視覺表現力 強 ↑
              </div>
              <div className="relative flex-1 my-4 border border-black/10 rounded-xl bg-white/60">
                <div className="absolute inset-y-2 left-1/2 w-px bg-black/30" />
                <div className="absolute inset-x-2 top-1/2 h-px bg-black/30" />

                <div className="absolute top-6 left-6 text-xs text-black/65">
                  <p className="font-bold text-black">一般 Kinetic Typography</p>
                  <p>視覺豐富，與聲音特徵關聯較低</p>
                </div>
                <div className="absolute top-5 right-5 text-xs bg-black text-white px-3.5 py-2.5 rounded-xl shadow">
                  <p className="font-black">★ 看見你說話的樣子</p>
                  <p className="text-[10px] text-white/75">華語聲學特徵 → 即時動態字幕</p>
                </div>
                <div className="absolute bottom-14 right-14 text-xs text-black/75 bg-white/90 px-2.5 py-1 rounded border border-black/15">
                  PHONT
                </div>
                <div className="absolute bottom-6 left-6 text-xs text-black/65">
                  <p className="font-bold text-black">Adobe Premiere Pro</p>
                  <p>語音轉文字與時間軸對齊為主</p>
                </div>
                <div className="absolute bottom-6 right-6 text-xs text-black/65 text-right">
                  <p className="font-bold text-black">Headroom</p>
                  <p>語音同步，視覺變化較少</p>
                </div>
              </div>
              <div className="flex justify-between text-[10px] text-black/55">
                <span>← 聲音與視覺關聯度低</span>
                <span>聲音與視覺關聯度高 →</span>
              </div>
            </div>

            {/* 右：5 維度比較表 */}
            <div className="lg:col-span-6 rounded-2xl bg-[#9B9B9B]/90 text-black p-6 sm:p-8 flex flex-col justify-center">
              <div className="grid grid-cols-4 pb-3 border-b border-black/40 text-xs font-bold">
                <span />
                <span className="text-center">SHYS</span>
                <span className="text-center">PHONT</span>
                <span className="text-center">Premiere Pro</span>
              </div>
              {COMPARISON_ROWS.map((row) => (
                <div
                  key={row.feature}
                  className="grid grid-cols-4 py-4 border-b border-black/25 items-center text-sm"
                >
                  <span className="font-bold">{row.feature}</span>
                  <span className="flex justify-center">
                    {row.shys ? <Check className="w-5 h-5" /> : <Minus className="w-4 h-4 opacity-40" />}
                  </span>
                  <span className="flex justify-center">
                    {row.phont ? <Check className="w-5 h-5" /> : <Minus className="w-4 h-4 opacity-40" />}
                  </span>
                  <span className="flex justify-center">
                    {row.premiere ? (
                      <Check className="w-5 h-5" />
                    ) : (
                      <Minus className="w-4 h-4 opacity-40" />
                    )}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* P8 核心價值 + 3×3 中文動態字展示格 */}
      <section className="bg-[#DDDCDC] border-t border-black/10 pt-20 pb-20 px-6 sm:px-10">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-5 space-y-6">
            {[
              '打破字幕的「情緒扁平化」',
              '專為華語使用者打造',
              '沉浸式的文字體驗',
              '建立「聲音特徵 → 字體變化」公式',
            ].map((point, idx) => (
              <div key={point} className="flex items-center gap-4">
                <span className="w-9 h-9 rounded-full border border-black/70 flex items-center justify-center text-sm font-bold shrink-0">
                  {idx + 1}
                </span>
                <p className="text-base sm:text-lg font-black text-black">{point}</p>
              </div>
            ))}
          </div>

          <div className="lg:col-span-7 rounded-2xl bg-black text-white p-8 grid grid-cols-3 gap-6 text-center shadow-xl">
            {GALLERY_CELLS.map((cell) => {
              const cellStyles = computeCoordinatedLineStyles(cell.text, DEFAULT_PLAN, cell.energy, {
                eventOverride: cell.event,
                intensity01: cell.energy,
                phaseTick,
                baseFontSizePx: 26,
              });
              return (
                <div
                  key={cell.text}
                  className="py-4 flex flex-col items-center justify-center gap-1"
                >
                  <div className="flex items-center justify-center">
                    {renderStyledChars(cellStyles, true)}
                  </div>
                  <span className="text-[10px] text-white/40">{SHYS_EVENT_LABELS[cell.event]}</span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 深黑 Footer */}
      <footer className="bg-[#0B0B0B] text-white pt-12">
        <div className="max-w-6xl mx-auto px-6 sm:px-10 flex flex-col sm:flex-row sm:items-end justify-between gap-6 pb-8">
          <div>
            <p className="text-2xl font-black leading-tight">
              See
              <br />
              How You Speak.
            </p>
          </div>
          <div className="flex flex-wrap gap-6 text-xs text-white/65">
            <span>讓情緒被看見 · See How You Speak</span>
            <button
              type="button"
              onClick={onOpenLegacyStudio}
              className="underline underline-offset-4 hover:text-white transition"
            >
              舊版模仿配音體驗
            </button>
          </div>
        </div>
        <DotMatrixWave dotColor="rgba(255,255,255,0.22)" height={120} />
      </footer>

      {/* 下載 Chrome 擴充功能說明彈窗 */}
      {downloadModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white text-black p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black">下載 YouTube 動態字幕擴充功能</h3>
              <button
                type="button"
                aria-label="關閉下載彈窗"
                onClick={() => setDownloadModalOpen(false)}
                className="w-8 h-8 rounded-full border border-black/20 flex items-center justify-center hover:bg-black hover:text-white transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ol className="text-sm text-black/80 space-y-3 list-none">
              <li>
                <span className="font-bold text-black block">步驟一｜下載並解壓縮</span>
                <span className="text-black/70">下載外掛壓縮檔，右鍵解壓縮成資料夾。</span>
              </li>
              <li>
                <span className="font-bold text-black block">步驟二｜開啟擴充功能頁</span>
                <span className="text-black/70">
                  打開 Chrome，網址列輸入 <code>chrome://extensions</code>。
                </span>
              </li>
              <li>
                <span className="font-bold text-black block">步驟三｜載入外掛資料夾</span>
                <span className="text-black/70">開啟右上「開發人員模式」，點「載入未封裝項目」。</span>
              </li>
              <li>
                <span className="font-bold text-black block">步驟四｜開啟影片字幕</span>
                <span className="text-black/70">打開有 CC 字幕的 YouTube 影片，字幕即自動變化。</span>
              </li>
            </ol>
            <div className="space-y-2 pt-1">
              <a
                href="/downloads/shys-youtube-extension.zip"
                download="shys-youtube-extension.zip"
                className="w-full py-2.5 rounded-full bg-black text-white text-sm font-bold flex items-center justify-center gap-2 hover:bg-black/85 transition"
              >
                <Download className="w-4 h-4" />
                下載外掛（.zip）
              </a>
              <button
                type="button"
                onClick={() => setDownloadModalOpen(false)}
                className="w-full py-2 rounded-full border border-black/20 text-black text-sm font-semibold hover:bg-black/5 transition"
              >
                關閉
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
