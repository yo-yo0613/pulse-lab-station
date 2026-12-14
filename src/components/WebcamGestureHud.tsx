import React from 'react';
import { Hand, CameraOff, X } from 'lucide-react';
import type { WebcamGestureStatus, WristIndicator } from '../hooks/useWebcamGesture';

interface WebcamGestureHudProps {
  enabled: boolean;
  onToggle: () => void;
  paused: boolean;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  status: WebcamGestureStatus;
  errorMsg: string;
  holdProgress: number;
  lastGestureLabel: string;
  wristDot: WristIndicator;
}

export const WebcamGestureHud: React.FC<WebcamGestureHudProps> = ({
  enabled,
  onToggle,
  paused,
  videoRef,
  status,
  errorMsg,
  holdProgress,
  lastGestureLabel,
  wristDot,
}) => {
  const ringR = 16;
  const ringCirc = 2 * Math.PI * ringR;
  const ringOffset = ringCirc * (1 - holdProgress);

  return (
    <div className="fixed bottom-3 left-3 z-40 flex flex-col items-start gap-2 pointer-events-auto">
      {enabled && (
        <div className="w-[164px] rounded-2xl bg-neutral-950/92 text-white border border-white/15 shadow-xl overflow-hidden backdrop-blur-md">
          <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-white/10">
            <div className="flex items-center gap-1.5">
              <span
                className={`w-2 h-2 rounded-full ${
                  status === 'active'
                    ? paused
                      ? 'bg-amber-400'
                      : 'bg-emerald-400 animate-pulse'
                    : status === 'error'
                    ? 'bg-red-400'
                    : 'bg-white/40 animate-pulse'
                }`}
              />
              <span className="font-mats-tc text-[10px] font-bold tracking-wide">
                {status === 'initializing'
                  ? '啟動鏡頭中…'
                  : status === 'error'
                  ? '鏡頭未就緒'
                  : paused
                  ? '錄音中暫停'
                  : '手勢感測中'}
              </span>
            </div>
            <button
              type="button"
              onClick={onToggle}
              className="text-white/55 hover:text-white cursor-pointer"
              aria-label="關閉手勢遙控"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="relative w-full h-[96px] bg-black flex items-center justify-center overflow-hidden">
            <video
              ref={videoRef}
              muted
              playsInline
              className={`w-full h-full object-cover -scale-x-100 ${
                status === 'active' ? 'opacity-85' : 'opacity-20'
              }`}
            />

            {/* 手腕追蹤光點 */}
            {status === 'active' && !paused && wristDot.visible && (
              <div
                className="absolute w-3 h-3 -ml-1.5 -mt-1.5 rounded-full bg-[#F5A623] border border-white shadow-[0_0_8px_#F5A623] pointer-events-none transition-transform duration-75"
                style={{
                  left: `${Math.max(4, Math.min(96, wristDot.x * 100))}%`,
                  top: `${Math.max(4, Math.min(96, wristDot.y * 100))}%`,
                }}
              />
            )}

            {/* 舉手確認進度環 */}
            {holdProgress > 0.05 && (
              <div className="absolute inset-0 bg-black/45 flex flex-col items-center justify-center pointer-events-none">
                <svg className="w-10 h-10 -rotate-90" viewBox="0 0 40 40">
                  <circle
                    cx="20"
                    cy="20"
                    r={ringR}
                    fill="none"
                    stroke="rgba(255,255,255,0.22)"
                    strokeWidth="3"
                  />
                  <circle
                    cx="20"
                    cy="20"
                    r={ringR}
                    fill="none"
                    stroke="#F5A623"
                    strokeWidth="3"
                    strokeDasharray={ringCirc}
                    strokeDashoffset={ringOffset}
                    strokeLinecap="round"
                  />
                </svg>
                <span className="font-mats-tc text-[9px] font-bold text-[#F5A623] mt-0.5">
                  舉手確認中
                </span>
              </div>
            )}

            {/* 手勢觸發快閃提示 */}
            {lastGestureLabel && (
              <div className="absolute inset-x-2 bottom-1.5 px-2 py-0.5 rounded-full bg-[#F5A623] text-black font-mats-tc text-[10px] font-black text-center shadow">
                {lastGestureLabel}
              </div>
            )}

            {status === 'error' && (
              <div className="absolute inset-0 p-2 flex flex-col items-center justify-center text-center bg-black/80">
                <CameraOff className="w-4 h-4 text-red-400 mb-1" />
                <span className="font-mats-tc text-[10px] text-white/80 leading-tight">
                  {errorMsg || '無法啟動攝影機'}
                </span>
              </div>
            )}
          </div>

          <div className="px-2 py-1 bg-white/5 text-center font-mats-tc text-[9px] text-white/65">
            左右揮手切卡 · 舉手過頭確認
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={onToggle}
        className={`px-3 py-1.5 rounded-full border shadow-md backdrop-blur-md font-mats-tc text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
          enabled
            ? 'bg-black text-white border-black'
            : 'bg-white/88 hover:bg-white text-black/80 border-black/15'
        }`}
      >
        <Hand className={`w-3.5 h-3.5 ${enabled ? 'text-[#F5A623]' : 'text-black/70'}`} />
        <span>{enabled ? '手勢遙控 ON' : '手勢遙控'}</span>
      </button>
    </div>
  );
};
