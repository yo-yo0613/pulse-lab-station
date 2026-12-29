import { useState, useEffect, useCallback, useRef } from 'react';
import { defaultThemeConfig } from './config/theme.config';
import type { FsmState, KineticStats, PosterExportData, ThemeConfig } from './types/pulse';
import { DualKineticCanvas } from './components/DualKineticCanvas';
import { HudOverlay } from './components/HudOverlay';
import { IdleView } from './components/IdleView';
import { PosterModal } from './components/PosterModal';
import { DebugDrawer } from './components/DebugDrawer';
import { setupKioskEventJail, handleMaintainerTap } from './utils/kioskLock';
import { unlockAndCheckAudioContext, playShutterSound } from './services/soundEngine';
import { poseDetector } from './services/poseDetector';
import { calculateRank, generateVerificationCode } from './utils/math';
import { Sliders, Mic } from 'lucide-react';
import { SharePage } from './components/SharePage';
import { SeeHowYouSpeakApp } from './components/SeeHowYouSpeakApp';
import { ShysV2ShowcaseApp } from './components/shys-v2/ShysV2ShowcaseApp';
import { SubtitleAdminStudio } from './components/shys-v2/SubtitleAdminStudio';
import { SpeakSharePage } from './components/SpeakSharePage';
import { MobileWebRemote } from './components/MobileWebRemote';

interface PulseLabStationAppProps {
  onSwitchToSpeak: () => void;
}

function PulseLabStationApp({ onSwitchToSpeak }: PulseLabStationAppProps) {
  // 僅在實體互動展演主站鎖定滾動與手勢
  useEffect(() => {
    document.body.classList.add('kiosk-locked');
    return () => {
      document.body.classList.remove('kiosk-locked');
    };
  }, []);

  const [theme, setTheme] = useState<ThemeConfig>(defaultThemeConfig);
  const [fsmState, setFsmState] = useState<FsmState>('IDLE');
  const [stats, setStats] = useState<KineticStats>({
    smoothVelocity: 0,
    kineticIndex: 0,
    pulseScore: 0,
    isSurge: false,
    surgeCount: 0,
    peakVelocity: 0,
    isEmulated: false,
  });

  const [remainingSeconds, setRemainingSeconds] = useState(theme.gameplay.sessionDurationSeconds);
  const sessionTimerRef = useRef<number | null>(null);
  const snapshotDelayTimerRef = useRef<number | null>(null);
  const [posterData, setPosterData] = useState<PosterExportData | null>(null);

  const [isDebugOpen, setIsDebugOpen] = useState(false);
  const [showSkeleton, setShowSkeleton] = useState(false);
  const [isCameraActive, setIsCameraActive] = useState(true);
  const [selectedCameraId, setSelectedCameraId] = useState<string | undefined>(undefined);
  const [isEmulationMode, setIsEmulationMode] = useState(false);

  const [isAudioUnlocked, setIsAudioUnlocked] = useState(false);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const wakeLockSentinelRef = useRef<{
    addEventListener: (ev: string, cb: () => void) => void;
    release: () => Promise<void>;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (sessionTimerRef.current) clearInterval(sessionTimerRef.current);
      if (snapshotDelayTimerRef.current) clearTimeout(snapshotDelayTimerRef.current);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const acquireWakeLock = async () => {
      if (
        typeof navigator !== 'undefined' &&
        'wakeLock' in navigator &&
        document.visibilityState === 'visible'
      ) {
        try {
          const wl = navigator as unknown as {
            wakeLock: {
              request: (type: 'screen') => Promise<{
                addEventListener: (ev: string, cb: () => void) => void;
                release: () => Promise<void>;
              }>;
            };
          };
          const sentinel = await wl.wakeLock.request('screen');
          if (!active) {
            sentinel.release().catch(() => {});
            return;
          }
          wakeLockSentinelRef.current = sentinel;
          setWakeLockActive(true);
          sentinel.addEventListener('release', () => {
            if (active) setWakeLockActive(false);
          });
        } catch (e) {
          console.warn('[PULSE LAB] WakeLock request deferred/ignored:', e);
        }
      }
    };

    void acquireWakeLock();

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void acquireWakeLock();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (wakeLockSentinelRef.current) {
        wakeLockSentinelRef.current.release().catch(() => {});
        wakeLockSentinelRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const cleanupJail = setupKioskEventJail(() => {
      setIsDebugOpen((prev) => !prev);
    });
    return cleanupJail;
  }, []);

  const handleUserGestureUnlock = useCallback(async () => {
    await unlockAndCheckAudioContext();
    setIsAudioUnlocked(true);
  }, []);

  const handleAdminTap = useCallback(() => {
    handleMaintainerTap(() => {
      setIsDebugOpen((prev) => !prev);
    });
  }, []);

  const statsRef = useRef(stats);
  useEffect(() => {
    statsRef.current = stats;
  }, [stats]);

  const handleSessionFinish = useCallback(() => {
    if (sessionTimerRef.current) {
      clearInterval(sessionTimerRef.current);
      sessionTimerRef.current = null;
    }
    playShutterSound();
    setFsmState('FREEZE_CAPTURE');
  }, []);

  const handleActivate = useCallback(async () => {
    await unlockAndCheckAudioContext();
    setIsAudioUnlocked(true);
    setRemainingSeconds(theme.gameplay.sessionDurationSeconds);
    setFsmState('ACTIVE');

    if (sessionTimerRef.current) clearInterval(sessionTimerRef.current);
    const startTime = performance.now();
    const durationMs = theme.gameplay.sessionDurationSeconds * 1000;

    sessionTimerRef.current = window.setInterval(() => {
      const elapsed = performance.now() - startTime;
      const left = Math.max(0, Math.ceil((durationMs - elapsed) / 1000));
      setRemainingSeconds(left);

      if (elapsed >= durationMs) {
        if (sessionTimerRef.current) {
          clearInterval(sessionTimerRef.current);
          sessionTimerRef.current = null;
        }
        handleSessionFinish();
      }
    }, 100);
  }, [theme.gameplay.sessionDurationSeconds, handleSessionFinish]);

  const handlePeakSnapshotReady = useCallback((blobUrl: string) => {
    const currentStats = statsRef.current;
    const rankInfo = calculateRank(currentStats.pulseScore);
    const verifyCode = generateVerificationCode();
    const nowStr = new Date().toLocaleDateString('zh-TW', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });

    setPosterData({
      snapshotBlobUrl: blobUrl,
      pulseScore: currentStats.pulseScore,
      rank: `${rankInfo.rank} (${rankInfo.title})`,
      verificationCode: verifyCode,
      timestamp: nowStr,
      peakKinetic: currentStats.peakVelocity,
      surgeCount: currentStats.surgeCount,
    });

    if (snapshotDelayTimerRef.current) clearTimeout(snapshotDelayTimerRef.current);
    snapshotDelayTimerRef.current = window.setTimeout(() => {
      setFsmState('RESULT_POSTER');
    }, 350);
  }, []);

  const handleRestart = useCallback(() => {
    if (sessionTimerRef.current) {
      clearInterval(sessionTimerRef.current);
      sessionTimerRef.current = null;
    }
    if (snapshotDelayTimerRef.current) {
      clearTimeout(snapshotDelayTimerRef.current);
      snapshotDelayTimerRef.current = null;
    }
    setRemainingSeconds(theme.gameplay.sessionDurationSeconds);
    setPosterData(null);
    setFsmState('IDLE');
  }, [theme.gameplay.sessionDurationSeconds]);

  const handleToggleEmulation = (val: boolean) => {
    setIsEmulationMode(val);
    poseDetector.setEmulationMode(val);
  };

  return (
    <main
      className="relative w-screen h-screen overflow-hidden bg-[#0A0A0A] font-mono select-none"
      onClick={handleUserGestureUnlock}
    >
      <DualKineticCanvas
        fsmState={fsmState}
        theme={theme}
        showSkeleton={showSkeleton}
        onStatsUpdate={setStats}
        onPeakSnapshotReady={handlePeakSnapshotReady}
        onSessionFinish={handleSessionFinish}
        cameraDeviceId={selectedCameraId}
        isCameraActive={isCameraActive}
      />

      <HudOverlay
        fsmState={fsmState}
        stats={stats}
        theme={theme}
        remainingSeconds={remainingSeconds}
        onAdminTap={handleAdminTap}
        wakeLockActive={wakeLockActive}
      />

      <div className="fixed top-4 right-20 z-40">
        <button
          onClick={(e) => {
            e.stopPropagation();
            onSwitchToSpeak();
          }}
          className="px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-white font-mono text-xs backdrop-blur-md cursor-pointer transition-all flex items-center gap-2 active:scale-95"
          title="切換至 See How You Speak 聲音動態字體模式"
        >
          <Mic className="w-3.5 h-3.5 text-amber-400" />
          <span>切換 See How You Speak</span>
        </button>
      </div>

      <IdleView
        fsmState={fsmState}
        stats={stats}
        theme={theme}
        onActivate={handleActivate}
        onAudioUnlockClick={handleUserGestureUnlock}
        isAudioUnlocked={isAudioUnlocked}
      />

      {fsmState === 'RESULT_POSTER' && posterData && (
        <PosterModal data={posterData} theme={theme} onRestart={handleRestart} />
      )}

      <DebugDrawer
        isOpen={isDebugOpen}
        onClose={() => setIsDebugOpen(false)}
        theme={theme}
        onUpdateTheme={setTheme}
        showSkeleton={showSkeleton}
        onToggleSkeleton={setShowSkeleton}
        isCameraActive={isCameraActive}
        onToggleCamera={setIsCameraActive}
        selectedCameraId={selectedCameraId}
        onSelectCamera={setSelectedCameraId}
        isEmulationMode={isEmulationMode}
        onToggleEmulation={handleToggleEmulation}
      />

      <button
        onClick={(e) => {
          e.stopPropagation();
          setIsDebugOpen(true);
        }}
        className="fixed bottom-4 right-4 z-40 p-2.5 bg-white/5 hover:bg-white/15 border border-white/20 text-white/50 hover:text-white rounded-full transition-colors backdrop-blur-md cursor-pointer"
        title="開啟設計師調試面板"
      >
        <Sliders className="w-4 h-4" />
      </button>
    </main>
  );
}

function getInitialMode(): 'v2' | 'speak' | 'pulse' | 'admin' {
  if (typeof window === 'undefined') return 'v2';
  const search = window.location.search;
  if (search.includes('mode=admin') || window.location.hash.startsWith('#/admin')) return 'admin';
  if (search.includes('mode=pulse')) return 'pulse';
  if (search.includes('mode=speak')) return 'speak';
  return 'v2';
}

export function App() {
  const [appMode, setAppMode] = useState<'v2' | 'speak' | 'pulse' | 'admin'>(getInitialMode);

  if (typeof window !== 'undefined') {
    if (
      window.location.search.includes('remote=true') ||
      window.location.pathname.startsWith('/remote') ||
      window.location.hash.startsWith('#/remote')
    ) {
      return <MobileWebRemote />;
    }
    if (
      window.location.pathname.startsWith('/share-speak') ||
      window.location.hash.startsWith('#/share-speak') ||
      window.location.search.includes('share-speak')
    ) {
      return <SpeakSharePage />;
    }
    if (
      window.location.pathname.startsWith('/share') ||
      window.location.hash.startsWith('#/share') ||
      window.location.search.includes('share=true')
    ) {
      return <SharePage />;
    }
  }

  if (appMode === 'admin') {
    return (
      <SubtitleAdminStudio
        onBackToHome={() => {
          setAppMode('v2');
          const url = new URL(window.location.href);
          url.searchParams.delete('mode');
          window.history.pushState({}, '', url.toString());
        }}
      />
    );
  }

  if (appMode === 'v2') {
    return (
      <ShysV2ShowcaseApp
        onOpenLegacyStudio={() => {
          setAppMode('speak');
          const url = new URL(window.location.href);
          url.searchParams.set('mode', 'speak');
          window.history.pushState({}, '', url.toString());
        }}
      />
    );
  }

  if (appMode === 'speak') {
    return (
      <SeeHowYouSpeakApp
        onSwitchMode={() => {
          setAppMode('pulse');
          const url = new URL(window.location.href);
          url.searchParams.set('mode', 'pulse');
          window.history.pushState({}, '', url.toString());
        }}
      />
    );
  }

  return (
    <PulseLabStationApp
      onSwitchToSpeak={() => {
        setAppMode('speak');
        const url = new URL(window.location.href);
        url.searchParams.set('mode', 'speak');
        window.history.pushState({}, '', url.toString());
      }}
    />
  );
}

export default App;
