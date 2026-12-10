import React from 'react';
import { SlidersHorizontal, RotateCcw, Usb } from 'lucide-react';
import {
  VOICE_TUNE_PRESETS,
  DEFAULT_VOICE_TUNE,
  type VoiceTuneParams,
  type MidiStatus,
  type MidiCcMap,
  type TuneParamKey,
} from '../hooks/useVoiceTuner';

interface VoiceTunerPanelProps {
  voiceTune: VoiceTuneParams;
  onChange: (next: VoiceTuneParams) => void;
  onReset: () => void;
  onApplyPreset: (params: VoiceTuneParams) => void;
  midiStatus: MidiStatus;
  midiDeviceName: string;
  lastMidiCc: { cc: number; value: number } | null;
  ccMap: MidiCcMap;
  learningParam: TuneParamKey | null;
  onToggleLearn: (param: TuneParamKey) => void;
  compact?: boolean;
}

export const VoiceTunerPanel: React.FC<VoiceTunerPanelProps> = ({
  voiceTune,
  onChange,
  onReset,
  onApplyPreset,
  midiStatus,
  midiDeviceName,
  lastMidiCc,
  ccMap,
  learningParam,
  onToggleLearn,
  compact = false,
}) => {
  const isDefault =
    voiceTune.pitchSemitones === DEFAULT_VOICE_TUNE.pitchSemitones &&
    voiceTune.speedRate === DEFAULT_VOICE_TUNE.speedRate &&
    voiceTune.echoAmount === DEFAULT_VOICE_TUNE.echoAmount;

  const sliders: Array<{
    key: TuneParamKey;
    label: string;
    effectHint: string;
    min: number;
    max: number;
    step: number;
    value: number;
    display: string;
    onInput: (val: number) => void;
  }> = [
    {
      key: 'pitchSemitones',
      label: '音高變聲',
      effectHint: '高低／粗細',
      min: -8,
      max: 8,
      step: 0.5,
      value: voiceTune.pitchSemitones,
      display: `${voiceTune.pitchSemitones > 0 ? '+' : ''}${voiceTune.pitchSemitones.toFixed(1)} st`,
      onInput: (v) => onChange({ ...voiceTune, pitchSemitones: v }),
    },
    {
      key: 'speedRate',
      label: '語速節奏',
      effectHint: '字寬／傾斜',
      min: 0.7,
      max: 1.45,
      step: 0.01,
      value: voiceTune.speedRate,
      display: `${voiceTune.speedRate.toFixed(2)}x`,
      onInput: (v) => onChange({ ...voiceTune, speedRate: v }),
    },
    {
      key: 'echoAmount',
      label: '空間混響',
      effectHint: '重影／光暈',
      min: 0,
      max: 1,
      step: 0.02,
      value: voiceTune.echoAmount,
      display: `${Math.round(voiceTune.echoAmount * 100)}%`,
      onInput: (v) => onChange({ ...voiceTune, echoAmount: v }),
    },
  ];

  return (
    <div
      className={`w-full rounded-2xl bg-white/88 backdrop-blur-md border border-black/15 shadow-sm ${
        compact ? 'p-3 space-y-2' : 'p-3.5 sm:p-4 space-y-2.5'
      }`}
    >
      {/* 標題列 + MIDI 連線狀態 + 重設 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-3.5 h-3.5 text-black" />
          <span className="font-mats-tc font-bold text-xs sm:text-sm text-black">
            調音變聲 × 字體即時連動
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <span
            className={`px-2 py-0.5 rounded-full font-iosevka text-[10px] flex items-center gap-1 border ${
              midiStatus === 'connected'
                ? 'bg-emerald-50 border-emerald-500/40 text-emerald-800'
                : 'bg-black/5 border-black/10 text-black/55'
            }`}
            title={
              midiStatus === 'connected'
                ? `已連線 MIDI 裝置：${midiDeviceName}`
                : '可隨時接上 USB MIDI 旋鈕，或直接拖動下方滑桿'
            }
          >
            <Usb className="w-2.5 h-2.5" />
            <span className="truncate max-w-[140px]">
              {midiStatus === 'connected'
                ? `MIDI: ${midiDeviceName}${lastMidiCc ? ` · CC${lastMidiCc.cc}` : ''}`
                : '滑桿模式 · 支援 MIDI 旋鈕'}
            </span>
          </span>

          {!isDefault && (
            <button
              type="button"
              onClick={onReset}
              className="px-2 py-0.5 rounded-full bg-black/5 hover:bg-black/10 text-black/70 font-mats-tc text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
            >
              <RotateCcw className="w-2.5 h-2.5" />
              <span>重設</span>
            </button>
          )}
        </div>
      </div>

      {/* 快速變聲預設膠囊 */}
      <div className="flex flex-wrap items-center gap-1.5">
        {VOICE_TUNE_PRESETS.map((preset) => {
          const active =
            Math.abs(voiceTune.pitchSemitones - preset.params.pitchSemitones) < 0.26 &&
            Math.abs(voiceTune.speedRate - preset.params.speedRate) < 0.03 &&
            Math.abs(voiceTune.echoAmount - preset.params.echoAmount) < 0.05;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => onApplyPreset(preset.params)}
              className={`px-2.5 py-1 rounded-full font-mats-tc text-[11px] font-bold cursor-pointer transition-all border ${
                active
                  ? 'bg-black text-white border-black shadow-xs'
                  : 'bg-white hover:bg-black/5 text-black/75 border-black/15'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {/* 三軸調音滑桿 (畫面滑桿 + MIDI CC 雙向同步) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 pt-0.5">
        {sliders.map((s) => {
          const mappedCc = ccMap[s.key];
          const isLearning = learningParam === s.key;
          return (
            <div
              key={s.key}
              className="flex flex-col gap-1 px-2.5 py-2 rounded-xl bg-black/[0.035] border border-black/10"
            >
              <div className="flex items-center justify-between gap-1">
                <div className="flex items-baseline gap-1.5 min-w-0">
                  <span className="font-mats-tc text-[11px] font-bold text-black truncate">
                    {s.label}
                  </span>
                  <span className="font-mats-tc text-[9px] text-black/45 hidden sm:inline">
                    {s.effectHint}
                  </span>
                </div>
                <span className="font-iosevka text-[11px] font-bold text-black shrink-0">
                  {s.display}
                </span>
              </div>

              <input
                type="range"
                min={s.min}
                max={s.max}
                step={s.step}
                value={s.value}
                onChange={(e) => s.onInput(parseFloat(e.target.value))}
                className="w-full h-1.5 accent-black cursor-pointer"
                aria-label={s.label}
              />

              {midiStatus === 'connected' && (
                <button
                  type="button"
                  onClick={() => onToggleLearn(s.key)}
                  className={`self-end px-1.5 py-0.5 rounded font-iosevka text-[9px] cursor-pointer transition-colors ${
                    isLearning
                      ? 'bg-[#F5A623] text-black font-bold animate-pulse'
                      : 'bg-black/10 hover:bg-black/20 text-black/65'
                  }`}
                >
                  {isLearning
                    ? '轉動旋鈕綁定…'
                    : mappedCc !== null
                    ? `MIDI CC${mappedCc}`
                    : '綁定旋鈕'}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
