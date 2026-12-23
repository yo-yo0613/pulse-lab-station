import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useOmniInput } from '../../src/hooks/useOmniInput';
import type { AudioMetrics, SpeakState } from '../../src/types/speak';

const makeMetrics = (overrides: Partial<AudioMetrics> = {}): AudioMetrics => ({
  rawVolume: 0,
  smoothVolume: 0,
  pitchHz: 180,
  pitchNormalized: 0.5,
  pitchYOffset: 0,
  sustainedDuration: 0,
  isSustained: false,
  isStaccato: false,
  isVoiceActive: false,
  frequencyData: new Uint8Array(32),
  waveform: new Float32Array(32),
  ...overrides,
});

describe('useOmniInput', () => {
  let fakeNow = 1000;

  beforeEach(() => {
    fakeNow = 1000;
    vi.useFakeTimers();
    vi.spyOn(performance, 'now').mockImplementation(() => fakeNow);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('handles keyboard/clicker navigation, blocks event.repeat, and enforces 350ms mutex debounce', () => {
    const onAction = vi.fn();
    renderHook(() =>
      useOmniInput({
        currentState: 'LANDING',
        audioMetrics: makeMetrics(),
        onAction,
      })
    );

    // Repeat event must be ignored
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', repeat: true }));
    });
    expect(onAction).not.toHaveBeenCalled();

    // First ArrowRight dispatches NEXT_STEP
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', code: 'ArrowRight' }));
    });
    expect(onAction).toHaveBeenCalledWith('NEXT_STEP', 'clicker', undefined);

    // Within 350ms debounce -> blocked
    fakeNow += 150;
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', code: 'ArrowLeft' }));
    });
    expect(onAction).toHaveBeenCalledTimes(1);

    // TOGGLE_REMOTE_DRAWER bypasses debounce
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', code: 'KeyM' }));
    });
    expect(onAction).toHaveBeenLastCalledWith('TOGGLE_REMOTE_DRAWER', 'keyboard', undefined);

    // Past 350ms -> PREV_STEP, RESTART, SELECT_SCENARIO
    fakeNow += 500;
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', code: 'ArrowLeft' }));
    });
    expect(onAction).toHaveBeenLastCalledWith('PREV_STEP', 'clicker', undefined);

    fakeNow += 500;
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', code: 'KeyR' }));
    });
    expect(onAction).toHaveBeenLastCalledWith('RESTART', 'keyboard', undefined);

    fakeNow += 500;
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '2', code: 'Digit2' }));
    });
    expect(onAction).toHaveBeenLastCalledWith('SELECT_SCENARIO', 'keyboard', 1);
  });

  it('triggers voice VAD on LANDING after 150ms voiced energy, and stays locked when voiceTriggerLocked=true', () => {
    const onAction = vi.fn();
    const { rerender } = renderHook(
      ({ metrics, locked }) =>
        useOmniInput({
          currentState: 'LANDING',
          audioMetrics: metrics,
          voiceTriggerLocked: locked,
          onAction,
        }),
      {
        initialProps: {
          metrics: makeMetrics({ isVoiceActive: true, pitchHz: 200, smoothVolume: 40 }),
          locked: true,
        },
      }
    );

    // Locked -> must NOT trigger
    fakeNow += 300;
    rerender({
      metrics: makeMetrics({ isVoiceActive: true, pitchHz: 200, smoothVolume: 45 }),
      locked: true,
    });
    expect(onAction).not.toHaveBeenCalled();

    // Unlock -> starts accumulating
    rerender({
      metrics: makeMetrics({ isVoiceActive: true, pitchHz: 200, smoothVolume: 45 }),
      locked: false,
    });
    expect(onAction).not.toHaveBeenCalled();

    // After 200ms sustained human voice -> triggers NEXT_STEP
    fakeNow += 200;
    rerender({
      metrics: makeMetrics({ isVoiceActive: true, pitchHz: 210, smoothVolume: 50 }),
      locked: false,
    });
    expect(onAction).toHaveBeenCalledWith('NEXT_STEP', 'voice_vad', undefined);
  });

  it('runs tiered watchdog timers for SCORE_ANALYSIS (12s) and EXPORT_CARD (25s), pausing when watchdogPaused=true', () => {
    const onAction = vi.fn();
    const { result, rerender } = renderHook(
      ({ state, paused }: { state: SpeakState; paused: boolean }) =>
        useOmniInput({
          currentState: state,
          audioMetrics: makeMetrics(),
          onAction,
          watchdogPaused: paused,
        }),
      { initialProps: { state: 'SCORE_ANALYSIS' as SpeakState, paused: false } }
    );

    expect(result.current.watchdogRemaining).toBe(12);
    act(() => {
      vi.advanceTimersByTime(12000);
    });
    expect(onAction).toHaveBeenCalledWith('NEXT_STEP', 'watchdog', undefined);

    // Pause watchdog on EXPORT_CARD
    onAction.mockClear();
    rerender({ state: 'EXPORT_CARD', paused: true });
    expect(result.current.watchdogRemaining).toBeNull();
    act(() => {
      vi.advanceTimersByTime(30000);
    });
    expect(onAction).not.toHaveBeenCalled();

    // Resume EXPORT_CARD watchdog
    fakeNow += 1000;
    rerender({ state: 'EXPORT_CARD', paused: false });
    expect(result.current.watchdogRemaining).toBe(25);
    act(() => {
      vi.advanceTimersByTime(25000);
    });
    expect(onAction).toHaveBeenCalledWith('RESTART', 'watchdog', undefined);
  });
});
