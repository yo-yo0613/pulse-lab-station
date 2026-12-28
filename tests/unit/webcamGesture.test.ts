import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useWebcamGesture, type WebcamGestureCommand } from '../../src/hooks/useWebcamGesture';
import { poseDetector } from '../../src/services/poseDetector';

vi.mock('../../src/services/poseDetector', () => ({
  poseDetector: {
    init: vi.fn(),
    startCameraStream: vi.fn(),
    detectPose: vi.fn(),
  },
}));

describe('useWebcamGesture', () => {
  let rafCallback: FrameRequestCallback | null = null;
  let fakeNow = 1000;

  beforeEach(() => {
    fakeNow = 1000;
    rafCallback = null;
    vi.spyOn(performance, 'now').mockImplementation(() => fakeNow);
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCallback = cb;
      return 1;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {
      rafCallback = null;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const makeLandmarks = (wristX: number, wristY: number) => {
    const arr = Array.from({ length: 17 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.9 }));
    arr[0] = { x: 0.5, y: 0.3, z: 0, visibility: 0.9 }; // nose
    arr[11] = { x: 0.4, y: 0.45, z: 0, visibility: 0.9 }; // left shoulder
    arr[12] = { x: 0.6, y: 0.45, z: 0, visibility: 0.9 }; // right shoulder
    arr[15] = { x: wristX, y: wristY, z: 0, visibility: 0.95 }; // left wrist
    arr[16] = { x: wristX, y: wristY + 0.2, z: 0, visibility: 0.1 }; // right wrist hidden
    return arr;
  };

  it('stays off when disabled', () => {
    const onCommand = vi.fn();
    const { result } = renderHook(() => useWebcamGesture({ enabled: false, onCommand }));
    expect(result.current.status).toBe('off');
    expect(onCommand).not.toHaveBeenCalled();
  });

  it('detects swipe when allowSwipe=true and blocks swipe when allowSwipe=false', async () => {
    const commands: WebcamGestureCommand[] = [];
    const trackStop = vi.fn();
    const fakeStream = { getTracks: () => [{ stop: trackStop }] } as unknown as MediaStream;

    vi.mocked(poseDetector.init).mockResolvedValue({
      success: true,
      isEmulated: false,
      backend: 'CPU',
      initTimeMs: 10,
    });
    vi.mocked(poseDetector.startCameraStream).mockImplementation(async (vid) => {
      Object.defineProperty(vid, 'srcObject', { configurable: true, value: fakeStream });
      Object.defineProperty(vid, 'readyState', { configurable: true, value: 4 });
      return true;
    });
    vi.mocked(poseDetector.detectPose).mockReturnValue({
      landmarks: makeLandmarks(0.8, 0.55),
      isEmulated: false,
    });

    const { result, rerender, unmount } = renderHook(
      ({ allowSwipe }) =>
        useWebcamGesture({
          enabled: true,
          allowSwipe,
          onCommand: (cmd) => commands.push(cmd),
        }),
      { initialProps: { allowSwipe: true } }
    );

    const fakeVideo = document.createElement('video');
    act(() => {
      result.current.videoRef.current = fakeVideo;
    });

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    // Frame 1: mirroredX = 1 - 0.8 = 0.2
    act(() => rafCallback?.(fakeNow));

    // Frame 2: mirroredX = 1 - 0.5 = 0.5 (deltaX = +0.3 in 0.1s => vx = 3.0 > 1.35 => NEXT_CARD)
    fakeNow += 100;
    vi.mocked(poseDetector.detectPose).mockReturnValue({
      landmarks: makeLandmarks(0.5, 0.55),
      isEmulated: false,
    });
    act(() => rafCallback?.(fakeNow));
    expect(commands).toEqual(['NEXT_CARD']);

    // Lock swipe (allowSwipe = false) and advance past cooldown
    rerender({ allowSwipe: false });
    fakeNow += 1200;
    vi.mocked(poseDetector.detectPose).mockReturnValue({
      landmarks: makeLandmarks(0.9, 0.55),
      isEmulated: false,
    });
    act(() => rafCallback?.(fakeNow));
    expect(commands).toEqual(['NEXT_CARD']);

    // Unmount stops media tracks
    unmount();
    expect(trackStop).toHaveBeenCalledTimes(1);
  });

  it('sets error status when poseDetector init fails or falls back to emulated mode', async () => {
    vi.mocked(poseDetector.init).mockResolvedValue({
      success: false,
      isEmulated: true,
      backend: 'CPU',
      initTimeMs: 5,
    });

    const { result } = renderHook(() => useWebcamGesture({ enabled: true, onCommand: vi.fn() }));

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(result.current.status).toBe('error');
    expect(result.current.errorMsg.length).toBeGreaterThan(0);
  });

  it('triggers CONFIRM after holding hand above nose for 0.85s and suppresses gestures while paused', async () => {
    const commands: WebcamGestureCommand[] = [];
    const fakeStream = { getTracks: () => [{ stop: vi.fn() }] } as unknown as MediaStream;

    vi.mocked(poseDetector.init).mockResolvedValue({
      success: true,
      isEmulated: false,
      backend: 'CPU',
      initTimeMs: 5,
    });
    vi.mocked(poseDetector.startCameraStream).mockImplementation(async (vid) => {
      Object.defineProperty(vid, 'srcObject', { configurable: true, value: fakeStream });
      Object.defineProperty(vid, 'readyState', { configurable: true, value: 4 });
      return true;
    });
    // Wrist raised well above nose (nose.y = 0.3, wrist.y = 0.1)
    vi.mocked(poseDetector.detectPose).mockReturnValue({
      landmarks: makeLandmarks(0.5, 0.1),
      isEmulated: false,
    });

    const { result, rerender } = renderHook(
      ({ paused }) =>
        useWebcamGesture({
          enabled: true,
          paused,
          onCommand: (cmd) => commands.push(cmd),
        }),
      { initialProps: { paused: false } }
    );

    const fakeVideo = document.createElement('video');
    act(() => {
      result.current.videoRef.current = fakeVideo;
    });

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    // Start hold
    act(() => rafCallback?.(fakeNow));
    // Hold for 900ms (> 850ms threshold) -> CONFIRM
    fakeNow += 900;
    act(() => rafCallback?.(fakeNow));
    expect(commands).toEqual(['CONFIRM']);

    // While paused, raised hand should reset progress and not fire CONFIRM
    rerender({ paused: true });
    fakeNow += 2000;
    act(() => rafCallback?.(fakeNow));
    expect(result.current.holdProgress).toBe(0);
    expect(commands).toEqual(['CONFIRM']);
  });
});
