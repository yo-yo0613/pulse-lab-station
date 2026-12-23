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
});
