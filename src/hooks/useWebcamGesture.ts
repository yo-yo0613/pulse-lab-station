import { useState, useEffect, useRef, useCallback } from 'react';
import { poseDetector } from '../services/poseDetector';

export type WebcamGestureCommand = 'PREV_CARD' | 'NEXT_CARD' | 'CONFIRM';
export type WebcamGestureStatus = 'off' | 'initializing' | 'active' | 'error';

interface UseWebcamGestureProps {
  enabled: boolean;
  /** 倒數或錄音進行中暫停手勢觸發，避免演戲揮手誤觸停止 */
  paused?: boolean;
  /** 決策 4A：僅在選片頁開啟左右揮手切卡，其餘頁面只留舉手確認 */
  allowSwipe?: boolean;
  onCommand: (cmd: WebcamGestureCommand) => void;
}

export interface WristIndicator {
  x: number; // 0..1 (鏡像後螢幕座標)
  y: number;
  visible: boolean;
}

/**
 * Webcam 手勢免遙控器控制 Hook
 * - 複用專案既有的 MediaPipe PoseLandmarker (/models/pose_landmarker_lite.task)
 * - 支援：
 *   1. 左右揮手 (腕部水平速度超過閾值) -> PREV_CARD / NEXT_CARD
 *   2. 舉手過頭頂維持 0.85 秒 -> CONFIRM (帶 0..1 進度環防誤觸)
 */
export function useWebcamGesture({
  enabled,
  paused = false,
  allowSwipe = true,
  onCommand,
}: UseWebcamGestureProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [status, setStatus] = useState<WebcamGestureStatus>('off');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [holdProgress, setHoldProgress] = useState<number>(0); // 0..1
  const [lastGestureLabel, setLastGestureLabel] = useState<string>('');
  const [wristDot, setWristDot] = useState<WristIndicator>({ x: 0.5, y: 0.5, visible: false });

  const onCommandRef = useRef(onCommand);
  onCommandRef.current = onCommand;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const allowSwipeRef = useRef(allowSwipe);
  allowSwipeRef.current = allowSwipe;

  const prevWristRef = useRef<{ x: number; t: number } | null>(null);
  const lastSwipeAtRef = useRef<number>(0);
  const holdStartAtRef = useRef<number | null>(null);
  const lastConfirmAtRef = useRef<number>(0);
  const labelTimerRef = useRef<number | null>(null);

  const flashLabel = useCallback((label: string) => {
    setLastGestureLabel(label);
    if (labelTimerRef.current) window.clearTimeout(labelTimerRef.current);
    labelTimerRef.current = window.setTimeout(() => {
      setLastGestureLabel('');
    }, 1200);
  }, []);

  useEffect(() => {
    if (!enabled) {
      setStatus('off');
      setHoldProgress(0);
      setWristDot({ x: 0.5, y: 0.5, visible: false });
      const vid = videoRef.current;
      if (vid && vid.srcObject) {
        const stream = vid.srcObject as MediaStream;
        stream.getTracks().forEach((t) => t.stop());
        vid.srcObject = null;
      }
      return;
    }

    let cancelled = false;
    let rafId: number | null = null;
    let streamRef: MediaStream | null = null;

    const start = async () => {
      setStatus('initializing');
      setErrorMsg('');
      try {
        const initRes = await poseDetector.init();
        if (cancelled) return;
        if (!initRes.success || initRes.isEmulated) {
          setStatus('error');
          setErrorMsg('攝影機或手勢模型無法啟動');
          return;
        }

        const vid = videoRef.current;
        if (!vid) {
          setStatus('error');
          setErrorMsg('找不到攝影機預覽元件');
          return;
        }

        const ok = await poseDetector.startCameraStream(vid);
        if (cancelled) {
          if (vid.srcObject) {
            (vid.srcObject as MediaStream).getTracks().forEach((t) => t.stop());
            vid.srcObject = null;
          }
          return;
        }
        if (!ok) {
          setStatus('error');
          setErrorMsg('無法存取攝影機（請確認權限或無其他程式佔用）');
          return;
        }

        streamRef = vid.srcObject as MediaStream | null;
        setStatus('active');

        const loop = () => {
          if (cancelled) return;
          const v = videoRef.current;
          if (v && v.readyState >= 2 && !pausedRef.current) {
            const now = performance.now();
            const { landmarks, isEmulated } = poseDetector.detectPose(v, now);

            if (landmarks && !isEmulated) {
              const nose = landmarks[0];
              const lShoulder = landmarks[11];
              const rShoulder = landmarks[12];
              const lWrist = landmarks[15];
              const rWrist = landmarks[16];

              // 挑選可見度較高／舉得較高的手腕作為主控手
              const lVis = lWrist?.visibility ?? 0;
              const rVis = rWrist?.visibility ?? 0;
              const activeWrist =
                lVis > 0.35 && rVis > 0.35
                  ? lWrist.y < rWrist.y
                    ? lWrist
                    : rWrist
                  : rVis > 0.35
                  ? rWrist
                  : lVis > 0.35
                  ? lWrist
                  : null;

              if (activeWrist) {
                // 鏡像翻轉 X 軸，讓使用者感覺與畫面同向
                const mirroredX = 1 - activeWrist.x;
                setWristDot({ x: mirroredX, y: activeWrist.y, visible: true });

                // 1. 舉手過頭頂維持 0.85s -> CONFIRM
                const headThresholdY =
                  nose && lShoulder && rShoulder
                    ? Math.min(nose.y, (lShoulder.y + rShoulder.y) / 2) - 0.04
                    : 0.28;

                if (activeWrist.y < headThresholdY) {
                  if (holdStartAtRef.current === null) {
                    holdStartAtRef.current = now;
                  }
                  const heldMs = now - holdStartAtRef.current;
                  const pct = Math.min(1, heldMs / 850);
                  setHoldProgress(pct);

                  if (pct >= 1 && now - lastConfirmAtRef.current > 1500) {
                    lastConfirmAtRef.current = now;
                    holdStartAtRef.current = null;
                    setHoldProgress(0);
                    flashLabel('✓ 舉手確認');
                    onCommandRef.current('CONFIRM');
                  }
                } else {
                  holdStartAtRef.current = null;
                  setHoldProgress(0);

                  // 2. 左右揮手切卡 (僅在 allowSwipe 為 true 時啟用，冷卻 900ms)
                  const prev = prevWristRef.current;
                  if (allowSwipeRef.current && prev) {
                    const dtSec = Math.max(0.016, (now - prev.t) / 1000);
                    const vx = (mirroredX - prev.x) / dtSec; // 正值=往右揮, 負值=往左揮
                    if (now - lastSwipeAtRef.current > 900 && dtSec < 0.25) {
                      if (vx > 1.35) {
                        lastSwipeAtRef.current = now;
                        flashLabel('揮手 ➔ 下一張');
                        onCommandRef.current('NEXT_CARD');
                      } else if (vx < -1.35) {
                        lastSwipeAtRef.current = now;
                        flashLabel('上一張 ⬅ 揮手');
                        onCommandRef.current('PREV_CARD');
                      }
                    }
                  }
                  prevWristRef.current = { x: mirroredX, t: now };
                }
              } else {
                setWristDot({ x: 0.5, y: 0.5, visible: false });
                holdStartAtRef.current = null;
                setHoldProgress(0);
                prevWristRef.current = null;
              }
            }
          } else {
            holdStartAtRef.current = null;
            setHoldProgress(0);
          }

          rafId = requestAnimationFrame(loop);
        };

        rafId = requestAnimationFrame(loop);
      } catch (err) {
        console.warn('[WebcamGesture] Init failed:', err);
        if (!cancelled) {
          setStatus('error');
          setErrorMsg('攝影機初始化失敗');
        }
      }
    };

    start();

    return () => {
      cancelled = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (labelTimerRef.current) window.clearTimeout(labelTimerRef.current);
      if (streamRef) {
        streamRef.getTracks().forEach((t) => t.stop());
      }
    };
  }, [enabled, flashLabel]);

  return {
    videoRef,
    status,
    errorMsg,
    holdProgress,
    lastGestureLabel,
    wristDot,
  };
}
