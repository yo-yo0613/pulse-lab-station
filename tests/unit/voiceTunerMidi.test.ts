import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_VOICE_TUNE,
  useVoiceTuner,
  VOICE_TUNE_PRESETS,
  type MidiNavCommand,
} from '../../src/hooks/useVoiceTuner';

type MidiMsgHandler = ((event: MIDIMessageEvent) => void) | null;

function createMockMidiEnvironment() {
  const input = {
    name: 'KORG nanoKONTROL2 Mock',
    onmidimessage: null as MidiMsgHandler,
  };
  const access = {
    inputs: new Map([['in-1', input]]),
    onstatechange: null as (() => void) | null,
  };
  const requestMIDIAccess = vi.fn().mockResolvedValue(access);
  Object.defineProperty(navigator, 'requestMIDIAccess', {
    configurable: true,
    value: requestMIDIAccess,
  });

  const emitCc = (cc: number, value: number) => {
    input.onmidimessage?.({
      data: new Uint8Array([0xb0, cc, value]),
    } as unknown as MIDIMessageEvent);
  };

  return { input, access, requestMIDIAccess, emitCc };
}

describe('useVoiceTuner & Web MIDI', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    Reflect.deleteProperty(navigator, 'requestMIDIAccess');
  });

  it('applies presets and resets cleanly to defaults', () => {
    const { result } = renderHook(() => useVoiceTuner());
    const monster = VOICE_TUNE_PRESETS.find((p) => p.id === 'monster')!;
    act(() => result.current.applyPreset(monster.params));
    expect(result.current.voiceTune).toEqual(monster.params);

    act(() => result.current.resetVoiceTune());
    expect(result.current.voiceTune).toEqual(DEFAULT_VOICE_TUNE);
  });

  it('reports unsupported when requestMIDIAccess is unavailable', () => {
    Reflect.deleteProperty(navigator, 'requestMIDIAccess');
    const { result } = renderHook(() => useVoiceTuner());
    expect(result.current.midiStatus).toBe('unsupported');
  });

  it('maps KORG nanoKONTROL2 default CCs for pitch, speed, echo, and mic gain', async () => {
    const onMicGainChange = vi.fn();
    const { emitCc } = createMockMidiEnvironment();

    const { result } = renderHook(() => useVoiceTuner({ onMicGainChange }));
    await act(async () => {
      await Promise.resolve();
    });

    expect(result.current.midiStatus).toBe('connected');
    expect(result.current.midiDeviceName).toContain('nanoKONTROL2');

    act(() => {
      emitCc(0, 127); // pitch +8
      emitCc(1, 0); // speed 0.70
      emitCc(2, 127); // echo 1.0
      emitCc(7, 127); // mic gain 12.0
    });

    expect(result.current.voiceTune.pitchSemitones).toBe(8);
    expect(result.current.voiceTune.speedRate).toBe(0.7);
    expect(result.current.voiceTune.echoAmount).toBe(1);
    expect(onMicGainChange).toHaveBeenCalledWith(12);
  });

  it('persists learned CC map in localStorage and prevents CC 40/41/42 slider-nav collisions', async () => {
    const navCalls: MidiNavCommand[] = [];
    const { emitCc } = createMockMidiEnvironment();

    const { result, unmount } = renderHook(() =>
      useVoiceTuner({ onNavCommand: (cmd) => navCalls.push(cmd) })
    );
    await act(async () => {
      await Promise.resolve();
    });

    // Learn CC 42 (normally BACK button) as pitchSemitones
    act(() => result.current.setLearningParam('pitchSemitones'));
    act(() => emitCc(42, 127));

    expect(result.current.ccMap.pitchSemitones).toBe(42);
    expect(JSON.parse(localStorage.getItem('shys_midi_cc_map_v1') || '{}').pitchSemitones).toBe(42);

    // Subsequent CC 42 press must control pitch, NOT trigger BACK nav
    act(() => emitCc(42, 100));
    expect(navCalls).toEqual([]);

    unmount();

    // Re-mount restores CC 42 from localStorage
    const { result: result2 } = renderHook(() =>
      useVoiceTuner({ onNavCommand: (cmd) => navCalls.push(cmd) })
    );
    await act(async () => {
      await Promise.resolve();
    });
    expect(result2.current.ccMap.pitchSemitones).toBe(42);
  });

  it('enforces press >= 64 and 500ms cooldown on MIDI navigation commands', async () => {
    const navCalls: MidiNavCommand[] = [];
    let fakeNow = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => fakeNow);
    const { emitCc } = createMockMidiEnvironment();

    renderHook(() => useVoiceTuner({ onNavCommand: (cmd) => navCalls.push(cmd) }));
    await act(async () => {
      await Promise.resolve();
    });

    act(() => {
      emitCc(43, 0); // release -> ignored
      emitCc(43, 127); // press -> PREV
      fakeNow = 1200;
      emitCc(44, 127); // within 500ms cooldown -> ignored
      fakeNow = 1600;
      emitCc(44, 127); // past cooldown -> NEXT
      fakeNow = 2200;
      emitCc(42, 127); // past cooldown -> BACK
    });

    expect(navCalls).toEqual(['PREV', 'NEXT', 'BACK']);
  });

  it('recovers gracefully when localStorage contains malformed MIDI CC JSON', () => {
    localStorage.setItem('shys_midi_cc_map_v1', '{broken-json');
    const { result } = renderHook(() => useVoiceTuner());
    expect(result.current.ccMap).toEqual({
      pitchSemitones: null,
      speedRate: null,
      echoAmount: null,
    });
  });

  it('plays tuned Web Audio, updates live nodes, evicts LRU beyond 6 buffers, and cleans up AudioContext when MIDI is unsupported', async () => {
    Reflect.deleteProperty(navigator, 'requestMIDIAccess');

    const closeSpy = vi.fn().mockResolvedValue(undefined);
    const resumeSpy = vi.fn().mockResolvedValue(undefined);
    const decodeAudioDataSpy = vi
      .fn()
      .mockImplementation(async () => ({ duration: 1.5 }) as AudioBuffer);
    const createdSources: Array<{
      start: ReturnType<typeof vi.fn>;
      stop: ReturnType<typeof vi.fn>;
      disconnect: ReturnType<typeof vi.fn>;
      onended: (() => void) | null;
      playbackRate: { value: number; setTargetAtTime: ReturnType<typeof vi.fn> };
      detune: { value: number; setTargetAtTime: ReturnType<typeof vi.fn> };
    }> = [];

    class MockAudioContext {
      state: AudioContextState = 'suspended';
      currentTime = 0;
      destination = {};
      resume = resumeSpy;
      close = closeSpy;
      decodeAudioData = decodeAudioDataSpy;
      createBufferSource = () => {
        const src = {
          buffer: null as AudioBuffer | null,
          playbackRate: { value: 1, setTargetAtTime: vi.fn() },
          detune: { value: 0, setTargetAtTime: vi.fn() },
          connect: vi.fn(),
          disconnect: vi.fn(),
          start: vi.fn(),
          stop: vi.fn(),
          onended: null as (() => void) | null,
        };
        createdSources.push(src);
        return src;
      };
      createGain = () => ({
        gain: { value: 1, setTargetAtTime: vi.fn() },
        connect: vi.fn(),
        disconnect: vi.fn(),
      });
      createDelay = () => ({
        delayTime: { value: 0 },
        connect: vi.fn(),
        disconnect: vi.fn(),
      });
      createBiquadFilter = () => ({
        type: 'lowpass',
        frequency: { value: 2600 },
        connect: vi.fn(),
        disconnect: vi.fn(),
      });
    }

    const origAudioContext = window.AudioContext;
    Object.defineProperty(window, 'AudioContext', {
      configurable: true,
      value: MockAudioContext,
    });

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      arrayBuffer: async () => new ArrayBuffer(16),
    } as Response);

    try {
      const { result, unmount } = renderHook(() => useVoiceTuner());
      expect(result.current.midiStatus).toBe('unsupported');

      const onPlay = vi.fn();
      const onEnded = vi.fn();

      // Play 7 distinct URLs to trigger LRU eviction (MAX_BUFFER_CACHE = 6)
      for (let i = 1; i <= 7; i++) {
        await act(async () => {
          await result.current.playTunedUrl(`/audio/clip-${i}.wav`, { onPlay, onEnded });
        });
      }
      expect(fetchSpy).toHaveBeenCalledTimes(7);
      expect(resumeSpy).toHaveBeenCalled();

      // Updating voiceTune while playing updates active AudioParams
      act(() => {
        result.current.setVoiceTune({ pitchSemitones: 4, speedRate: 1.2, echoAmount: 0.5 });
      });
      const latestSource = createdSources[createdSources.length - 1];
      expect(latestSource.detune.setTargetAtTime).toHaveBeenCalledWith(400, 0, 0.02);

      // Playing cached clip-7 again must NOT re-fetch
      await act(async () => {
        await result.current.playTunedUrl('/audio/clip-7.wav');
      });
      expect(fetchSpy).toHaveBeenCalledTimes(7);

      // Playing evicted clip-1 MUST re-fetch (proves LRU eviction of oldest key)
      await act(async () => {
        await result.current.playTunedUrl('/audio/clip-1.wav');
      });
      expect(fetchSpy).toHaveBeenCalledTimes(8);

      // Fire onended callback cleanly
      act(() => {
        createdSources[createdSources.length - 1].onended?.();
      });

      // Unmount must close AudioContext unconditionally even when Web MIDI is unsupported
      unmount();
      expect(closeSpy).toHaveBeenCalledTimes(1);
    } finally {
      Object.defineProperty(window, 'AudioContext', {
        configurable: true,
        value: origAudioContext,
      });
    }
  });

  it('maps nanoKONTROL2 Faders 5-8 (CC 4-7) to sound params and R buttons (CC 68-71) to per-param reset without release double-trigger', async () => {
    const onMicGainChange = vi.fn();
    const { emitCc } = createMockMidiEnvironment();

    const { result } = renderHook(() => useVoiceTuner({ onMicGainChange }));
    await act(async () => {
      await Promise.resolve();
    });

    act(() => {
      emitCc(4, 127); // Fader 5 -> pitch +8
      emitCc(5, 127); // Fader 6 -> speed 1.45
      emitCc(6, 127); // Fader 7 -> echo 1.0
      emitCc(7, 127); // Fader 8 -> micGain 12.0
    });
    expect(result.current.voiceTune).toEqual({ pitchSemitones: 8, speedRate: 1.45, echoAmount: 1 });
    expect(onMicGainChange).toHaveBeenLastCalledWith(12);

    // R5..R8 press (>=64) resets each individual param; release (0) must NOT re-trigger or auto-learn
    act(() => {
      emitCc(68, 127); // R5 reset pitch
      emitCc(68, 0);
      emitCc(69, 127); // R6 reset speed
      emitCc(69, 0);
      emitCc(70, 127); // R7 reset echo
      emitCc(70, 0);
      emitCc(71, 127); // R8 reset mic gain (must NOT alter speedRate!)
      emitCc(71, 0);
    });
    expect(result.current.voiceTune).toEqual(DEFAULT_VOICE_TUNE);
    expect(onMicGainChange).toHaveBeenLastCalledWith(2.8);
    expect(result.current.ccMap).toEqual({
      pitchSemitones: null,
      speedRate: null,
      echoAmount: null,
    });
  });

  it('routes Play (CC 41) to CALIBRATE, Record (CC 45) to RECORD, and blocks S/M buttons (CC 36-39, 52-55) from hijacking sound controls', async () => {
    const navCalls: MidiNavCommand[] = [];
    let fakeNow = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => fakeNow);
    const { emitCc } = createMockMidiEnvironment();

    const { result } = renderHook(() =>
      useVoiceTuner({ onNavCommand: (cmd) => navCalls.push(cmd) })
    );
    await act(async () => {
      await Promise.resolve();
    });

    act(() => {
      emitCc(41, 127); // Play -> CALIBRATE
      emitCc(41, 0); // release -> ignored
      fakeNow = 1600;
      emitCc(45, 127); // Record -> RECORD
      emitCc(45, 0); // release -> ignored
      // S & M buttons on channels 5-8 must NOT change voiceTune or auto-learn
      [36, 37, 38, 39, 52, 53, 54, 55].forEach((cc) => {
        emitCc(cc, 127);
        emitCc(cc, 0);
      });
    });

    expect(navCalls).toEqual(['CALIBRATE', 'RECORD']);
    expect(result.current.voiceTune).toEqual(DEFAULT_VOICE_TUNE);
    expect(result.current.ccMap).toEqual({
      pitchSemitones: null,
      speedRate: null,
      echoAmount: null,
    });
  });

  it('uses Knob 8 (CC 23) as joystick webpage scroll with deadzone (58-69), boundary clamping, and zero Mic Gain conflict', async () => {
    const onMicGainChange = vi.fn();
    const scrollDeltas: number[] = [];
    const rafQueue: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafQueue.push(cb);
      return rafQueue.length;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});

    const { emitCc } = createMockMidiEnvironment();
    const { unmount } = renderHook(() =>
      useVoiceTuner({
        onMicGainChange,
        onScrollDelta: (delta) => scrollDeltas.push(delta),
      })
    );
    await act(async () => {
      await Promise.resolve();
    });

    // Deadzone 58..69 -> zero scroll
    act(() => {
      emitCc(23, 64);
    });
    expect(scrollDeltas).toHaveLength(0);
    expect(onMicGainChange).not.toHaveBeenCalled();

    // Turn right (127) -> positive downward scroll delta
    act(() => {
      emitCc(23, 127);
      const cb = rafQueue.shift();
      cb?.(16);
    });
    expect(scrollDeltas[0]).toBeGreaterThan(0);

    // Turn left (0) -> negative upward scroll delta
    act(() => {
      emitCc(23, 0);
      const cb = rafQueue.shift();
      cb?.(32);
    });
    expect(scrollDeltas[1]).toBeLessThan(0);

    // Return to deadzone -> stops emitting scroll
    const countBeforeCenter = scrollDeltas.length;
    act(() => {
      emitCc(23, 63);
      while (rafQueue.length) rafQueue.shift()?.(48);
    });
    expect(scrollDeltas.length).toBe(countBeforeCenter);
    expect(onMicGainChange).not.toHaveBeenCalled();
    unmount();
  });

  it('migrates legacy v1 localStorage CC map by clearing newly reserved Play/Record/Scroll/SMR CCs', () => {
    localStorage.setItem(
      'shys_midi_cc_map_v1',
      JSON.stringify({ pitchSemitones: 41, speedRate: 23, echoAmount: 71 })
    );
    const { result } = renderHook(() => useVoiceTuner());
    expect(result.current.ccMap).toEqual({
      pitchSemitones: null,
      speedRate: null,
      echoAmount: null,
    });
  });

  it('handles 200 rapid slider updates, unplug/reconnect, permission denial, and clean listener teardown', async () => {
    // 1. Permission denied -> no crash, stays idle
    Object.defineProperty(navigator, 'requestMIDIAccess', {
      configurable: true,
      value: vi.fn().mockRejectedValue(new Error('NotAllowedError')),
    });
    const deniedHook = renderHook(() => useVoiceTuner());
    await act(async () => {
      await Promise.resolve();
    });
    expect(deniedHook.result.current.midiStatus).toBe('idle');
    deniedHook.unmount();

    // 2. Rapid slider burst + unplug/reconnect + unmount cleanup
    const { input, access, emitCc } = createMockMidiEnvironment();
    const { result, unmount } = renderHook(() => useVoiceTuner());
    await act(async () => {
      await Promise.resolve();
    });

    act(() => {
      for (let i = 0; i < 200; i++) {
        emitCc(4, i % 128);
      }
      emitCc(4, 127);
    });
    expect(result.current.voiceTune.pitchSemitones).toBe(8);

    // Simulate unplug
    act(() => {
      access.inputs.clear();
      access.onstatechange?.();
    });
    expect(result.current.midiStatus).toBe('idle');

    // Simulate reconnect
    act(() => {
      access.inputs.set('in-1', input);
      access.onstatechange?.();
    });
    expect(result.current.midiStatus).toBe('connected');
    expect(typeof input.onmidimessage).toBe('function');

    // Unmount cleans up all listeners
    unmount();
    expect(input.onmidimessage).toBeNull();
    expect(access.onstatechange).toBeNull();
  });
});
