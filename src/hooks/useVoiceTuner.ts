import { useState, useEffect, useRef, useCallback } from 'react';

export interface VoiceTuneParams {
  /** 音高偏移（半音）：-8 ~ +8 */
  pitchSemitones: number;
  /** 語速倍率：0.70 ~ 1.45 */
  speedRate: number;
  /** 空間混響／張力：0 ~ 1 */
  echoAmount: number;
}

export const DEFAULT_VOICE_TUNE: VoiceTuneParams = {
  pitchSemitones: 0,
  speedRate: 1.0,
  echoAmount: 0,
};

export interface VoiceTunePreset {
  id: string;
  label: string;
  params: VoiceTuneParams;
}

export const VOICE_TUNE_PRESETS: VoiceTunePreset[] = [
  { id: 'original', label: '原聲', params: { pitchSemitones: 0, speedRate: 1.0, echoAmount: 0 } },
  { id: 'chipmunk', label: '花栗鼠 +6', params: { pitchSemitones: 6, speedRate: 1.08, echoAmount: 0.1 } },
  { id: 'monster', label: '大魔王 -6', params: { pitchSemitones: -6, speedRate: 0.92, echoAmount: 0.35 } },
  { id: 'drama', label: '戲劇慢放', params: { pitchSemitones: -2, speedRate: 0.78, echoAmount: 0.45 } },
  { id: 'space', label: '空間混響', params: { pitchSemitones: 2, speedRate: 1.0, echoAmount: 0.8 } },
];

export type MidiStatus = 'unsupported' | 'idle' | 'connected';
export type TuneParamKey = keyof VoiceTuneParams;

export interface MidiCcMap {
  pitchSemitones: number | null;
  speedRate: number | null;
  echoAmount: number | null;
}

export type MidiNavCommand = 'PREV' | 'NEXT' | 'BACK' | 'CALIBRATE' | 'RECORD';

export const DEFAULT_MIC_GAIN_RESET = 2.8;
export const MIDI_SCROLL_KNOB_CC = 23; // KORG nanoKONTROL2 最右上第 8 軌旋鈕
export const MIDI_SCROLL_DEADZONE_MIN = 58;
export const MIDI_SCROLL_DEADZONE_MAX = 69;

const DEFAULT_NAV_PREV_CCS = new Set([43, 58]); // ◀◀ Rewind / TRACK ◀
const DEFAULT_NAV_NEXT_CCS = new Set([44, 59]); // ▶▶ Fast Forward / TRACK ▶
const DEFAULT_NAV_BACK_CCS = new Set([42, 46]); // ■ STOP / CYCLE
const DEFAULT_CALIBRATE_CCS = new Set([41]); // ▶ PLAY（執行校正／播放範本）
const DEFAULT_RECORD_CCS = new Set([45]); // ● REC（開始／停止錄音）
// KORG nanoKONTROL2 第 5~8 組推桿 (CC 4,5,6,7) 主控聲音參數，保留既有 1~3 組相容
const DEFAULT_PITCH_CCS = new Set([4, 0, 16, 21, 74]);
const DEFAULT_SPEED_CCS = new Set([5, 1, 17, 22]);
const DEFAULT_ECHO_CCS = new Set([6, 2, 18, 91]);
const DEFAULT_MIC_GAIN_CCS = new Set([7]);
// 第 5~8 組 R 鍵（單項重設回預設值）與 S/M 鍵（保留防誤觸攔截）
const DEFAULT_RESET_PARAM_CCS: Readonly<Record<number, TuneParamKey | 'micGain'>> = Object.freeze({
  68: 'pitchSemitones',
  69: 'speedRate',
  70: 'echoAmount',
  71: 'micGain',
});
const DEFAULT_GUARDED_SM_CCS = new Set([36, 37, 38, 39, 52, 53, 54, 55]);
const LEGACY_RESERVED_MIGRATION_CCS = new Set([
  41,
  45,
  MIDI_SCROLL_KNOB_CC,
  36,
  37,
  38,
  39,
  52,
  53,
  54,
  55,
  68,
  69,
  70,
  71,
]);

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

/**
 * 搖桿式旋鈕捲動速度計算（中間 58~69 死區停止，往左負值上捲、往右正值下捲）
 */
export function computeMidiScrollVelocity(rawVal: number): number {
  if (!Number.isFinite(rawVal)) return 0;
  const v = clamp(rawVal, 0, 127);
  if (v >= MIDI_SCROLL_DEADZONE_MIN && v <= MIDI_SCROLL_DEADZONE_MAX) return 0;
  const maxPxPerFrame = 18;
  if (v < MIDI_SCROLL_DEADZONE_MIN) {
    const norm = (MIDI_SCROLL_DEADZONE_MIN - v) / MIDI_SCROLL_DEADZONE_MIN;
    return -Math.max(1, Math.round(norm * norm * maxPxPerFrame * 10) / 10);
  }
  const norm = (v - MIDI_SCROLL_DEADZONE_MAX) / (127 - MIDI_SCROLL_DEADZONE_MAX);
  return Math.max(1, Math.round(norm * norm * maxPxPerFrame * 10) / 10);
}

/**
 * 嚴格限制捲動目標於 [0, maxScrollTop]，防止上溢或超過頁面底部
 */
export function applyClampedScrollDelta(
  currentTop: number,
  deltaPx: number,
  maxScrollTop: number
): number {
  const safeMax = Math.max(0, Number.isFinite(maxScrollTop) ? maxScrollTop : 0);
  const safeCurrent = Number.isFinite(currentTop) ? currentTop : 0;
  const safeDelta = Number.isFinite(deltaPx) ? deltaPx : 0;
  return clamp(safeCurrent + safeDelta, 0, safeMax);
}

/**
 * 雙支援調音變聲 Hook：
 * 1. Web Audio API 即時變調（detune）、變速（playbackRate）與空間回音（Delay + Lowpass）
 * 2. Web MIDI API 旋鈕雙向連動（支援 nanoKONTROL2 5~8 軌調音、傳輸控制、旋鈕捲動與手動學習）
 */
export function useVoiceTuner(options?: {
  onMicGainChange?: (gain: number) => void;
  onNavCommand?: (cmd: MidiNavCommand) => void;
  onScrollDelta?: (deltaPx: number) => void;
}) {
  const [voiceTune, setVoiceTune] = useState<VoiceTuneParams>(DEFAULT_VOICE_TUNE);
  const onMicGainChangeRef = useRef(options?.onMicGainChange);
  onMicGainChangeRef.current = options?.onMicGainChange;
  const onNavCommandRef = useRef(options?.onNavCommand);
  onNavCommandRef.current = options?.onNavCommand;
  const onScrollDeltaRef = useRef(options?.onScrollDelta);
  onScrollDeltaRef.current = options?.onScrollDelta;
  const lastNavAtRef = useRef<number>(0);
  const scrollVelocityRef = useRef<number>(0);
  const scrollRafRef = useRef<number | null>(null);
  const [midiStatus, setMidiStatus] = useState<MidiStatus>('idle');
  const [midiDeviceName, setMidiDeviceName] = useState<string>('');
  const [lastMidiCc, setLastMidiCc] = useState<{ cc: number; value: number } | null>(null);
  const [learningParam, setLearningParam] = useState<TuneParamKey | null>(null);
  const MIDI_CC_STORAGE_KEY = 'shys_midi_cc_map_v1';

  const [ccMap, setCcMap] = useState<MidiCcMap>(() => {
    try {
      const raw =
        typeof localStorage !== 'undefined' ? localStorage.getItem(MIDI_CC_STORAGE_KEY) : null;
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<MidiCcMap> & { version?: number };
        const isLegacyV1 = parsed.version !== 2;
        const sanitizeLearnedCc = (val: unknown): number | null => {
          if (typeof val !== 'number' || !Number.isFinite(val)) return null;
          if (isLegacyV1 && LEGACY_RESERVED_MIGRATION_CCS.has(val)) return null;
          return val;
        };
        return {
          pitchSemitones: sanitizeLearnedCc(parsed.pitchSemitones),
          speedRate: sanitizeLearnedCc(parsed.speedRate),
          echoAmount: sanitizeLearnedCc(parsed.echoAmount),
        };
      }
    } catch {
      // ignore storage errors
    }
    return {
      pitchSemitones: null,
      speedRate: null,
      echoAmount: null,
    };
  });

  useEffect(() => {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(MIDI_CC_STORAGE_KEY, JSON.stringify({ version: 2, ...ccMap }));
      }
    } catch {
      // ignore storage errors
    }
  }, [ccMap]);

  const tuneRef = useRef<VoiceTuneParams>(voiceTune);
  tuneRef.current = voiceTune;

  const learningParamRef = useRef<TuneParamKey | null>(learningParam);
  learningParamRef.current = learningParam;

  const ccMapRef = useRef<MidiCcMap>(ccMap);
  ccMapRef.current = ccMap;

  // Web Audio 節點快取（含 LRU 上限防 2 小時展演記憶體洩漏）與當前播放參照
  const MAX_BUFFER_CACHE = 6;
  const audioCtxRef = useRef<AudioContext | null>(null);
  const bufferCacheRef = useRef<Map<string, AudioBuffer>>(new Map());
  const activeSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const activeWetGainRef = useRef<GainNode | null>(null);
  const activeDryGainRef = useRef<GainNode | null>(null);
  const activeGraphNodesRef = useRef<AudioNode[]>([]);
  const playTokenRef = useRef<number>(0);

  const disconnectActiveGraph = useCallback(() => {
    const nodes = activeGraphNodesRef.current;
    activeGraphNodesRef.current = [];
    for (let i = 0; i < nodes.length; i++) {
      try {
        nodes[i].disconnect();
      } catch {
        // 已斷開
      }
    }
    activeWetGainRef.current = null;
    activeDryGainRef.current = null;
  }, []);

  const getAudioContext = useCallback((): AudioContext | null => {
    if (typeof window === 'undefined') return null;
    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      audioCtxRef.current = new Ctx();
    }
    if (audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  }, []);

  // 當滑桿或 MIDI 數值改變時，即時更新正在播放中的音訊節點
  useEffect(() => {
    const ctx = audioCtxRef.current;
    if (!ctx) return;
    const now = ctx.currentTime;
    if (activeSourceRef.current) {
      try {
        activeSourceRef.current.playbackRate.setTargetAtTime(
          clamp(voiceTune.speedRate, 0.7, 1.45),
          now,
          0.02
        );
        activeSourceRef.current.detune.setTargetAtTime(
          clamp(voiceTune.pitchSemitones, -8, 8) * 100,
          now,
          0.02
        );
      } catch {
        // 忽略已停止的 source
      }
    }
    if (activeWetGainRef.current && activeDryGainRef.current) {
      const echo = clamp(voiceTune.echoAmount, 0, 1);
      activeWetGainRef.current.gain.setTargetAtTime(echo * 0.72, now, 0.02);
      activeDryGainRef.current.gain.setTargetAtTime(1.0 - echo * 0.18, now, 0.02);
    }
  }, [voiceTune]);

  const stopTunedAudio = useCallback(() => {
    playTokenRef.current += 1;
    if (activeSourceRef.current) {
      try {
        activeSourceRef.current.onended = null;
        activeSourceRef.current.stop();
        activeSourceRef.current.disconnect();
      } catch {
        // 已停止
      }
      activeSourceRef.current = null;
    }
    disconnectActiveGraph();
  }, [disconnectActiveGraph]);

  const playTunedUrl = useCallback(
    async (
      url: string,
      opts?: { onPlay?: () => void; onEnded?: () => void; onError?: () => void }
    ) => {
      if (!url) return;
      stopTunedAudio();
      const token = playTokenRef.current;
      const ctx = getAudioContext();

      if (!ctx) {
        opts?.onError?.();
        return;
      }

      try {
        let buffer = bufferCacheRef.current.get(url);
        if (buffer) {
          // LRU refresh: move key to end
          bufferCacheRef.current.delete(url);
          bufferCacheRef.current.set(url, buffer);
        } else {
          const resp = await fetch(url);
          const arr = await resp.arrayBuffer();
          buffer = await ctx.decodeAudioData(arr);
          bufferCacheRef.current.set(url, buffer);
          while (bufferCacheRef.current.size > MAX_BUFFER_CACHE) {
            const oldestKey = bufferCacheRef.current.keys().next().value;
            if (oldestKey !== undefined) {
              bufferCacheRef.current.delete(oldestKey);
            } else {
              break;
            }
          }
        }
        if (token !== playTokenRef.current) return;

        const source = ctx.createBufferSource();
        source.buffer = buffer;

        const { pitchSemitones, speedRate, echoAmount } = tuneRef.current;
        source.playbackRate.value = clamp(speedRate, 0.7, 1.45);
        source.detune.value = clamp(pitchSemitones, -8, 8) * 100;

        const dryGain = ctx.createGain();
        const wetGain = ctx.createGain();
        const delay = ctx.createDelay(1.0);
        const feedback = ctx.createGain();
        const lpFilter = ctx.createBiquadFilter();

        const echo = clamp(echoAmount, 0, 1);
        dryGain.gain.value = 1.0 - echo * 0.18;
        wetGain.gain.value = echo * 0.72;
        delay.delayTime.value = 0.19;
        feedback.gain.value = 0.36;
        lpFilter.type = 'lowpass';
        lpFilter.frequency.value = 2600;

        source.connect(dryGain);
        dryGain.connect(ctx.destination);

        source.connect(delay);
        delay.connect(lpFilter);
        lpFilter.connect(feedback);
        feedback.connect(delay);
        lpFilter.connect(wetGain);
        wetGain.connect(ctx.destination);

        activeSourceRef.current = source;
        activeDryGainRef.current = dryGain;
        activeWetGainRef.current = wetGain;
        activeGraphNodesRef.current = [source, dryGain, wetGain, delay, feedback, lpFilter];

        source.onended = () => {
          if (activeSourceRef.current === source) {
            activeSourceRef.current = null;
            disconnectActiveGraph();
          }
          if (token === playTokenRef.current) {
            opts?.onEnded?.();
          }
        };

        source.start(0);
        opts?.onPlay?.();
      } catch (err) {
        console.warn('[VoiceTuner] Web Audio playback failed:', err);
        if (token === playTokenRef.current) {
          opts?.onError?.();
        }
      }
    },
    [getAudioContext, stopTunedAudio, disconnectActiveGraph]
  );

  const resetVoiceTune = useCallback(() => {
    setVoiceTune(DEFAULT_VOICE_TUNE);
  }, []);

  const applyPreset = useCallback((params: VoiceTuneParams) => {
    setVoiceTune({ ...params });
  }, []);

  // 無條件清理 Web Audio 節點、快取與 AudioContext（即使瀏覽器不支援 Web MIDI 也不會洩漏）
  useEffect(() => {
    const bufferCache = bufferCacheRef.current;
    return () => {
      stopTunedAudio();
      bufferCache.clear();
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, [stopTunedAudio]);

  // Web MIDI 監聽與 CC 自動學習
  useEffect(() => {
    if (typeof navigator === 'undefined' || typeof navigator.requestMIDIAccess !== 'function') {
      setMidiStatus('unsupported');
      return;
    }

    let midiAccess: MIDIAccess | null = null;
    let isDisposed = false;
    const boundInputs = new Set<MIDIInput>();

    const stopScrollLoop = () => {
      scrollVelocityRef.current = 0;
      if (scrollRafRef.current !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(scrollRafRef.current);
        scrollRafRef.current = null;
      }
    };

    const ensureScrollLoop = () => {
      if (scrollRafRef.current !== null || typeof requestAnimationFrame !== 'function') return;
      const step = () => {
        scrollRafRef.current = null;
        if (isDisposed || scrollVelocityRef.current === 0) return;
        const delta = scrollVelocityRef.current;
        if (onScrollDeltaRef.current) {
          onScrollDeltaRef.current(delta);
        } else if (typeof window !== 'undefined' && typeof document !== 'undefined') {
          const maxTop = Math.max(
            0,
            (document.documentElement?.scrollHeight || 0) - window.innerHeight
          );
          const nextTop = applyClampedScrollDelta(window.scrollY || 0, delta, maxTop);
          window.scrollTo?.({ top: nextTop, behavior: 'auto' });
        }
        if (!isDisposed && scrollVelocityRef.current !== 0) {
          scrollRafRef.current = requestAnimationFrame(step);
        }
      };
      scrollRafRef.current = requestAnimationFrame(step);
    };

    const applyCcToParam = (param: TuneParamKey, norm01: number) => {
      setVoiceTune((prev) => {
        if (param === 'pitchSemitones') {
          const pitchSemitones = Math.round((norm01 * 16 - 8) * 2) / 2;
          return { ...prev, pitchSemitones };
        }
        if (param === 'speedRate') {
          const speedRate = Number((0.7 + norm01 * 0.75).toFixed(2));
          return { ...prev, speedRate };
        }
        const echoAmount = Number(norm01.toFixed(2));
        return { ...prev, echoAmount };
      });
    };

    const handleMidiMessage = (event: MIDIMessageEvent) => {
      const data = event.data;
      if (!data || data.length < 3) return;
      const status = data[0] & 0xf0;
      // 0xB0 = Control Change (CC 旋鈕／推桿)
      if (status !== 0xb0) return;

      const cc = data[1];
      const rawVal = data[2];
      const norm01 = clamp(rawVal / 127, 0, 1);
      setLastMidiCc({ cc, value: rawVal });

      // 1. 若處於手動指定學習模式
      const learning = learningParamRef.current;
      if (learning) {
        const nextMap = { ...ccMapRef.current, [learning]: cc };
        ccMapRef.current = nextMap;
        learningParamRef.current = null;
        setCcMap(nextMap);
        setLearningParam(null);
        applyCcToParam(learning, norm01);
        return;
      }

      // 2. 檢查已綁定 CC
      const map = ccMapRef.current;
      if (map.pitchSemitones === cc) {
        applyCcToParam('pitchSemitones', norm01);
        return;
      }
      if (map.speedRate === cc) {
        applyCcToParam('speedRate', norm01);
        return;
      }
      if (map.echoAmount === cc) {
        applyCcToParam('echoAmount', norm01);
        return;
      }

      // 2a. 最右上第 8 軌旋鈕（CC 23）：搖桿式網頁上下捲動（58~69 死區停止）
      if (cc === MIDI_SCROLL_KNOB_CC) {
        const vel = computeMidiScrollVelocity(rawVal);
        scrollVelocityRef.current = vel;
        if (vel === 0) {
          stopScrollLoop();
        } else {
          ensureScrollLoop();
        }
        return;
      }

      // 2b. 傳輸／導覽按鍵偵測（放開 value=0 一律攔截，絕不重複觸發或掉進自動學習）
      const isTransportCc =
        DEFAULT_NAV_PREV_CCS.has(cc) ||
        DEFAULT_NAV_NEXT_CCS.has(cc) ||
        DEFAULT_NAV_BACK_CCS.has(cc) ||
        DEFAULT_CALIBRATE_CCS.has(cc) ||
        DEFAULT_RECORD_CCS.has(cc);
      if (isTransportCc) {
        if (rawVal >= 64) {
          const nowMs = performance.now();
          if (nowMs - lastNavAtRef.current > 500) {
            if (DEFAULT_NAV_PREV_CCS.has(cc)) {
              lastNavAtRef.current = nowMs;
              onNavCommandRef.current?.('PREV');
            } else if (DEFAULT_NAV_NEXT_CCS.has(cc)) {
              lastNavAtRef.current = nowMs;
              onNavCommandRef.current?.('NEXT');
            } else if (DEFAULT_NAV_BACK_CCS.has(cc)) {
              lastNavAtRef.current = nowMs;
              onNavCommandRef.current?.('BACK');
            } else if (DEFAULT_CALIBRATE_CCS.has(cc)) {
              lastNavAtRef.current = nowMs;
              onNavCommandRef.current?.('CALIBRATE');
            } else if (DEFAULT_RECORD_CCS.has(cc)) {
              lastNavAtRef.current = nowMs;
              onNavCommandRef.current?.('RECORD');
            }
          }
        }
        return;
      }

      // 2c. 第 5~8 組 R 鍵（單項重設回預設值）與 S/M 鍵（保留防誤觸攔截）
      const resetTarget = DEFAULT_RESET_PARAM_CCS[cc];
      if (resetTarget) {
        if (rawVal >= 64) {
          if (resetTarget === 'micGain') {
            onMicGainChangeRef.current?.(DEFAULT_MIC_GAIN_RESET);
          } else {
            setVoiceTune((prev) => ({
              ...prev,
              [resetTarget]: DEFAULT_VOICE_TUNE[resetTarget],
            }));
          }
        }
        return;
      }
      if (DEFAULT_GUARDED_SM_CCS.has(cc)) {
        return;
      }

      // 3. KORG nanoKONTROL2 / 常見硬體預設 CC 對應
      if (DEFAULT_MIC_GAIN_CCS.has(cc)) {
        const nextGain = Number((1.0 + norm01 * 11.0).toFixed(1));
        onMicGainChangeRef.current?.(nextGain);
        return;
      }
      if (DEFAULT_PITCH_CCS.has(cc)) {
        applyCcToParam('pitchSemitones', norm01);
        return;
      }
      if (DEFAULT_SPEED_CCS.has(cc)) {
        applyCcToParam('speedRate', norm01);
        return;
      }
      if (DEFAULT_ECHO_CCS.has(cc)) {
        applyCcToParam('echoAmount', norm01);
        return;
      }

      // 4. 若使用者轉動未知 CC，自動依序綁定空位（讓任何品牌 MIDI 控制器都能隨插即用）
      if (map.pitchSemitones === null) {
        const nextMap = { ...map, pitchSemitones: cc };
        ccMapRef.current = nextMap;
        setCcMap(nextMap);
        applyCcToParam('pitchSemitones', norm01);
      } else if (map.speedRate === null) {
        const nextMap = { ...map, speedRate: cc };
        ccMapRef.current = nextMap;
        setCcMap(nextMap);
        applyCcToParam('speedRate', norm01);
      } else if (map.echoAmount === null) {
        const nextMap = { ...map, echoAmount: cc };
        ccMapRef.current = nextMap;
        setCcMap(nextMap);
        applyCcToParam('echoAmount', norm01);
      }
    };

    const syncInputs = (access: MIDIAccess) => {
      const currentInputs = Array.from(access.inputs.values());
      const currentSet = new Set(currentInputs);
      boundInputs.forEach((oldInput) => {
        if (!currentSet.has(oldInput)) {
          oldInput.onmidimessage = null;
          boundInputs.delete(oldInput);
        }
      });

      if (currentInputs.length > 0) {
        setMidiStatus('connected');
        setMidiDeviceName(currentInputs[0].name || 'MIDI 控制器');
        currentInputs.forEach((input) => {
          input.onmidimessage = handleMidiMessage;
          boundInputs.add(input);
        });
      } else {
        stopScrollLoop();
        setMidiStatus('idle');
        setMidiDeviceName('');
      }
    };

    navigator
      .requestMIDIAccess({ sysex: false })
      .then((access) => {
        if (isDisposed) return;
        midiAccess = access;
        syncInputs(access);
        access.onstatechange = () => {
          if (!isDisposed) syncInputs(access);
        };
      })
      .catch(() => {
        if (!isDisposed) setMidiStatus('idle');
      });

    return () => {
      isDisposed = true;
      stopScrollLoop();
      boundInputs.forEach((input) => {
        input.onmidimessage = null;
      });
      boundInputs.clear();
      if (midiAccess) {
        midiAccess.onstatechange = null;
        Array.from(midiAccess.inputs.values()).forEach((input) => {
          input.onmidimessage = null;
        });
      }
    };
  }, []);

  return {
    voiceTune,
    setVoiceTune,
    resetVoiceTune,
    applyPreset,
    playTunedUrl,
    stopTunedAudio,
    midiStatus,
    midiDeviceName,
    lastMidiCc,
    ccMap,
    learningParam,
    setLearningParam,
  };
}
