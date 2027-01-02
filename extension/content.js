(() => {
  'use strict';

  const sourceMap = new WeakMap();
  const analyserMap = new WeakMap();
  const attachedVideos = new WeakSet();

  let audioCtx = null;
  let matsEnabled = true;
  let dramaMode = 'demo'; // 'demo' (強烈對比) | 'balanced' (平衡)
  let sensitivity = 1.0; // 0.6 .. 1.8
  let manualBurstUntil = 0;

  const Core = globalThis.MatsCaptionCore;
  const Sync = globalThis.ShysAcousticSync || null;
  const SfxMod = globalThis.ShysSoundEventDetector || null;
  const ConfigMod = globalThis.ShysSubtitleConfig || null;
  const RendererMod = globalThis.ShysSubtitleRenderer || null;
  if (!Core) {
    console.warn('[SHYS-YT] MatsCaptionCore failed to load; aborting overlay init.');
    return;
  }
  let activeConfig = ConfigMod ? ConfigMod.cloneDefaultConfig() : null;
  const selfNormalizer = Core.createSelfNormalizer(240);
  const acousticRing = Sync ? Sync.createAcousticRingBuffer(5000) : null;
  const asrSegmenter =
    Sync && typeof Sync.createAsrPhraseSegmenter === 'function'
      ? Sync.createAsrPhraseSegmenter({ maxPageUnits: 11.5, silenceClearMs: 2000 })
      : null;
  const asrStreamController =
    Sync && typeof Sync.createSubtitleStreamController === 'function'
      ? Sync.createSubtitleStreamController({ lookaheadMs: 150, silenceClearMs: 2800 })
      : null;
  let lastAsrFrameRef = null;
  let activeSfxEvent = null;
  let activeSfxExpiresAtMs = 0;
  globalThis.__SHYS_STREAM_METRICS__ = () => (asrStreamController ? asrStreamController.getMetrics() : null);
  globalThis.__SHYS_SFX_STATE__ = () => ({
    activeSfxEvent,
    lastCaptionSource,
    currentCaptionText,
  });
  let spikeTriggeredAtMs = null;
  let asrActive = false;
  let asrAcceptingCaptions = true;
  let asrStreamStartEpochMs = null;
  let asrStatusBadgeEl = null;
  let noCcElapsedSec = 0;
  let isTornDown = false;
  const hadRuntimeIdOnBoot = Boolean(globalThis.chrome?.runtime?.id);
  function getActiveSpikeTiming() {
    if (ConfigMod && activeConfig) {
      return ConfigMod.computeSpikeTiming(activeConfig.animation.durationMs);
    }
    return { attackMs: 65, holdMs: 240, releaseMs: 260 };
  }

  function applyConfigToStageDom() {
    if (!activeConfig) return;
    sensitivity = activeConfig.animation.sensitivity;
    if (sensInputEl) {
      sensInputEl.value = String(sensitivity);
    }
    if (stageEl) {
      stageEl.style.bottom = `${activeConfig.typography.positionBottomPct}%`;
    }
    if (canvasEl && RendererMod && typeof RendererMod.buildCanvasFilterCss === 'function') {
      canvasEl.style.filter = RendererMod.buildCanvasFilterCss(activeConfig);
    }
  }

  // 逐字狀態（與 Demo 純白 Canvas 2D 引擎同級參數）
  let currentCaptionText = '';
  let lastCaptionSource = 'none'; // 'cc' | 'asr' | 'none'
  let charSpans = [];
  let charStates = [];
  let cursorFloat = 0;
  let lastTickMs = performance.now();
  let peakCountInLine = 0;
  let stretchCountInLine = 0;
  let tenseCountInLine = 0;
  let sustainedHighSec = 0;
  let smoothedRatio = 1.0;
  let canvasCssWidth = 960;
  let canvasCssHeight = 220;

  let playerEl = null;
  let videoEl = null;
  let shadowRoot = null;
  let stageEl = null;
  let canvasEl = null;
  let canvasCtx = null;
  let textEl = null;
  let togglePillEl = null;
  let modeBtnEl = null;
  let burstBtnEl = null;
  let sensInputEl = null;
  let captionObserver = null;
  let resizeObserver = null;
  let rafId = null;

  // --- 單例暫存畫布與基礎數學工具（視覺繪製統一委派給 extension/subtitleRenderer.js）---
  const fxCanvas = document.createElement('canvas');

  function clamp(val, min, max) {
    if (typeof val !== 'number' || !Number.isFinite(val)) return min;
    return Math.max(min, Math.min(max, val));
  }

  function shysRnd(n) {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  function ensureHeadFontStyle() {
    if (document.getElementById('mats-yt-font-style')) return;
    const style = document.createElement('style');
    style.id = 'mats-yt-font-style';
    style.textContent = `
      .mats-yt-hide-native .ytp-caption-window-container {
        opacity: 0 !important;
        pointer-events: none !important;
      }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  function ensureAudioConnected(video) {
    if (!video) return null;
    try {
      if (!audioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return null;
        audioCtx = new Ctx();
      }
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
      if (!sourceMap.has(video)) {
        const src = audioCtx.createMediaElementSource(video);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 1024;
        analyser.smoothingTimeConstant = 0.35;
        src.connect(analyser);
        src.connect(audioCtx.destination);
        sourceMap.set(video, src);
        analyserMap.set(video, analyser);
      }
      return analyserMap.get(video) || null;
    } catch (err) {
      console.warn('[MATS YT] Audio hook skipped:', err);
      return null;
    }
  }

  function syncCanvasSize(playerWidth) {
    if (!canvasEl) return;
    const cssW = clamp(Math.round(playerWidth * 0.92), 320, 1440);
    const cssH = clamp(Math.round(playerWidth * 0.24), 140, 260);
    canvasCssWidth = cssW;
    canvasCssHeight = cssH;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const targetW = Math.round(cssW * dpr);
    const targetH = Math.round(cssH * dpr);
    if (canvasEl.width !== targetW || canvasEl.height !== targetH) {
      canvasEl.width = targetW;
      canvasEl.height = targetH;
    }
    canvasEl.style.width = `${cssW}px`;
    canvasEl.style.height = `${cssH}px`;
  }

  function clearCaptionOverlay(onlyIfSource) {
    if (onlyIfSource && lastCaptionSource !== onlyIfSource) return;
    currentCaptionText = '';
    lastCaptionSource = 'none';
    spikeTriggeredAtMs = null;
    manualBurstUntil = 0;
    if (asrSegmenter && (!onlyIfSource || onlyIfSource === 'asr')) {
      asrSegmenter.reset();
    }
    rebuildCharSpans('');
    if (canvasCtx && canvasEl) {
      canvasCtx.save();
      canvasCtx.setTransform(1, 0, 0, 1, 0, 0);
      canvasCtx.clearRect(0, 0, canvasEl.width, canvasEl.height);
      canvasCtx.restore();
    }
  }

  function teardownOverlay() {
    if (isTornDown) return;
    isTornDown = true;
    asrActive = false;
    asrAcceptingCaptions = false;
    asrStreamStartEpochMs = null;
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (captionObserver) {
      captionObserver.disconnect();
      captionObserver = null;
    }
    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
    }
    clearCaptionOverlay();
    if (playerEl) {
      playerEl.classList.remove('mats-yt-hide-native');
      const existingHost = playerEl.querySelector('#mats-yt-host');
      if (existingHost) existingHost.remove();
    }
  }

  function mountOverlay(player) {
    if (!player) return;
    const existingHost = player.querySelector('#mats-yt-host');
    if (existingHost) {
      if (shadowRoot && existingHost.shadowRoot === shadowRoot) return;
      existingHost.remove();
    }

    const host = document.createElement('div');
    host.id = 'mats-yt-host';
    host.style.position = 'absolute';
    host.style.inset = '0';
    host.style.pointerEvents = 'none';
    host.style.zIndex = '9999';

    shadowRoot = host.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = `
      .stage {
        position: absolute;
        left: 4%;
        right: 4%;
        bottom: 9%;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: flex-end;
        pointer-events: none;
        overflow: visible;
      }
      .mats-canvas {
        display: block;
        pointer-events: none;
        filter:
          drop-shadow(1.5px 0 0 #000000)
          drop-shadow(-1.5px 0 0 #000000)
          drop-shadow(0 1.5px 0 #000000)
          drop-shadow(0 -1.5px 0 #000000)
          drop-shadow(0 3px 6px rgba(0, 0, 0, 0.85));
      }
      .sr-text-wrap {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        opacity: 0;
        pointer-events: none;
      }
      .capsule {
        position: absolute;
        right: 14px;
        top: 56px;
        z-index: 9999;
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 5px 10px;
        border-radius: 999px;
        background: rgba(17, 17, 17, 0.85);
        border: 1px solid rgba(255, 255, 255, 0.28);
        backdrop-filter: blur(8px);
        pointer-events: auto;
        font-family: "Noto Sans TC", system-ui, sans-serif;
        font-size: 11px;
        color: #ffffff;
        opacity: 0.55;
        transition: opacity 180ms ease;
      }
      .capsule:hover, .capsule:focus-within {
        opacity: 1;
      }
      .capsule button {
        border: none;
        border-radius: 999px;
        padding: 3px 8px;
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
        background: rgba(255, 255, 255, 0.14);
        color: #ffffff;
      }
      .capsule button.active {
        background: #ffffff;
        color: #111111;
      }
      .capsule input[type="range"] {
        width: 56px;
        accent-color: #ffffff;
        cursor: pointer;
      }
    `;
    shadowRoot.appendChild(style);

    stageEl = document.createElement('div');
    stageEl.className = 'stage';

    canvasEl = document.createElement('canvas');
    canvasEl.className = 'mats-canvas';
    canvasCtx = canvasEl.getContext('2d');
    syncCanvasSize(player.clientWidth || 960);

    // 保留無障礙與自動化 DOM 同步節點（.ch）
    textEl = document.createElement('div');
    textEl.className = 'sr-text-wrap';

    stageEl.appendChild(canvasEl);
    stageEl.appendChild(textEl);
    shadowRoot.appendChild(stageEl);

    // 右上角純白控制膠囊（避開 YouTube 頂部按鈕並阻止點擊／拖曳穿透至播放器）
    const capsule = document.createElement('div');
    capsule.className = 'capsule';
    ['click', 'dblclick', 'mousedown', 'pointerdown', 'touchstart', 'keydown'].forEach((evt) => {
      capsule.addEventListener(evt, (e) => {
        e.stopPropagation();
      });
    });

    togglePillEl = document.createElement('button');
    togglePillEl.type = 'button';
    togglePillEl.textContent = 'MATS ON';
    togglePillEl.className = 'active';
    togglePillEl.addEventListener('click', () => {
      matsEnabled = !matsEnabled;
      try {
        globalThis.chrome?.storage?.local?.set({ matsEnabled });
      } catch {
        // 擴充功能剛重新載入且分頁尚未 F5 時略過
      }
      syncEnabledClass();
    });

    modeBtnEl = document.createElement('button');
    modeBtnEl.type = 'button';
    modeBtnEl.textContent = 'Demo強效';
    modeBtnEl.className = 'active';
    modeBtnEl.addEventListener('click', () => {
      dramaMode = dramaMode === 'demo' ? 'balanced' : 'demo';
      modeBtnEl.textContent = dramaMode === 'demo' ? 'Demo強效' : '平衡模式';
      modeBtnEl.className = dramaMode === 'demo' ? 'active' : '';
    });

    sensInputEl = document.createElement('input');
    sensInputEl.type = 'range';
    sensInputEl.min = '0.6';
    sensInputEl.max = '1.8';
    sensInputEl.step = '0.1';
    sensInputEl.value = String(sensitivity);
    sensInputEl.title = '動態敏感度';
    sensInputEl.addEventListener('input', (e) => {
      sensitivity = parseFloat(e.target.value) || 1.15;
    });

    burstBtnEl = document.createElement('button');
    burstBtnEl.type = 'button';
    burstBtnEl.textContent = '💥 測試爆炸';
    burstBtnEl.addEventListener('click', () => {
      if (videoEl) ensureAudioConnected(videoEl);
      manualBurstUntil = performance.now() + 900;
      spikeTriggeredAtMs = performance.now();
      if (!currentCaptionText) {
        rebuildCharSpans('我真的不想再說第二遍了！');
      }
      // 立即為最後 2 個實字賦予 Demo 級尖刺＋拉長預覽
      let tagged = 0;
      for (let i = charStates.length - 1; i >= 0 && tagged < 2; i--) {
        const st = charStates[i];
        if (!st || !st.ch.trim() || /[，。！？、,.!?]/.test(st.ch)) continue;
        st.locked = true;
        st.bornAt = performance.now();
        st.sizeMul = tagged === 0 ? 1.62 : 1.48;
        st.sx = tagged === 0 ? 1.75 : 1.15;
        st.weight = 900;
        st.yOff = -10;
        st.rot = tagged === 0 ? 4 : -6;
        st.fx = 'spiky';
        st.fxAmt = 0.72;
        st.alpha = 1;
        tagged += 1;
      }
    });

    const styleBtnEl = document.createElement('button');
    styleBtnEl.type = 'button';
    styleBtnEl.textContent = '⚙ 樣式';
    styleBtnEl.title = '開啟右側字幕樣式側邊面板（邊看邊調）';
    styleBtnEl.addEventListener('click', () => {
      try {
        globalThis.chrome?.runtime?.sendMessage({ type: 'SHYS_OPEN_SIDEPANEL' });
      } catch {
        // 擴充功能剛重載尚未 F5 時忽略
      }
    });

    asrStatusBadgeEl = document.createElement('span');
    asrStatusBadgeEl.style.fontSize = '10px';
    asrStatusBadgeEl.style.opacity = '0.85';
    asrStatusBadgeEl.style.marginLeft = '2px';
    asrStatusBadgeEl.style.maxWidth = '170px';
    asrStatusBadgeEl.style.overflow = 'hidden';
    asrStatusBadgeEl.style.textOverflow = 'ellipsis';
    asrStatusBadgeEl.style.whiteSpace = 'nowrap';
    asrStatusBadgeEl.style.display = 'none';

    capsule.appendChild(togglePillEl);
    capsule.appendChild(modeBtnEl);
    capsule.appendChild(sensInputEl);
    capsule.appendChild(burstBtnEl);
    capsule.appendChild(styleBtnEl);
    capsule.appendChild(asrStatusBadgeEl);
    shadowRoot.appendChild(capsule);

    player.appendChild(host);
    applyConfigToStageDom();
    syncEnabledClass();
  }

  function createDefaultCharState(ch, idx) {
    return {
      ch,
      idx,
      locked: false,
      bornAt: performance.now(),
      sizeMul: 0.94,
      sx: 1.0,
      weight: 500,
      yOff: 0,
      rot: 0,
      alpha: 0.92,
      blur: 0,
      fx: 'none', // 'none' | 'spiky' | 'ripple' | 'bulge'
      fxAmt: 0,
    };
  }

  function rebuildCharSpans(text) {
    if (!textEl) return;
    while (textEl.firstChild) {
      textEl.removeChild(textEl.firstChild);
    }
    // 頁面已由 Paged Segmentation 切分（不再使用 slice(-14) 跑馬燈硬切；僅保留 40 字安全防爆上限）
    const rawChars = Array.from(typeof text === 'string' ? text : '');
    const chars = rawChars.length > 40 ? rawChars.slice(0, 40) : rawChars;
    charSpans = chars.map((ch) => {
      const span = document.createElement('span');
      span.className = 'ch';
      span.textContent = ch === ' ' ? '\u00A0' : ch;
      textEl.appendChild(span);
      return span;
    });
    charStates = chars.map((ch, idx) => createDefaultCharState(ch, idx));
    cursorFloat = 0;
    peakCountInLine = 0;
    stretchCountInLine = 0;
    tenseCountInLine = 0;
    sustainedHighSec = 0;
  }

  function syncEnabledClass() {
    if (!playerEl) return;
    if (matsEnabled) {
      playerEl.classList.add('mats-yt-hide-native');
    } else {
      playerEl.classList.remove('mats-yt-hide-native');
      clearCaptionOverlay();
    }
    if (togglePillEl) {
      togglePillEl.textContent = matsEnabled ? 'MATS ON' : 'MATS OFF';
      togglePillEl.className = matsEnabled ? 'active' : '';
    }
    if (stageEl) {
      stageEl.style.display = matsEnabled ? 'flex' : 'none';
    }
  }

  function readYouTubeCaptions() {
    if (!playerEl || !textEl) return;
    const segments = playerEl.querySelectorAll('.ytp-caption-segment');
    if (!segments || segments.length === 0) {
      // 僅在目前字幕確實來自 CC Mode 時才清空；絕不讓空的 CC DOM 清空 ASR AI 字幕
      if (lastCaptionSource === 'cc' && !asrActive && performance.now() > manualBurstUntil && currentCaptionText) {
        currentCaptionText = '';
        lastCaptionSource = 'none';
        rebuildCharSpans('');
      }
      return;
    }
    const segmentTexts = Array.from(segments)
      .map((s) => (s.textContent || '').trim())
      .filter(Boolean);
    const activeLine =
      typeof Core.extractActiveCcLine === 'function'
        ? Core.extractActiveCcLine(segmentTexts, 11.5)
        : segmentTexts.join(' ').trim();

    const diff = Core.diffCaptionUpdate(currentCaptionText, activeLine, 11.5);
    if (diff.kind === 'noop') return;
    lastCaptionSource = 'cc';
    if (diff.kind === 'append') {
      Array.from(diff.appended).forEach((ch) => {
        const span = document.createElement('span');
        span.className = 'ch';
        span.textContent = ch === ' ' ? '\u00A0' : ch;
        textEl.appendChild(span);
        charSpans.push(span);
        charStates.push(createDefaultCharState(ch, charStates.length));
      });
      currentCaptionText = diff.text;
      return;
    }

    currentCaptionText = diff.text;
    rebuildCharSpans(diff.text);
  }

  function renderCanvasStage(now, spikeEnv) {
    if (!canvasCtx || !canvasEl) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const W = canvasCssWidth;
    const H = canvasCssHeight;

    if (RendererMod && typeof RendererMod.renderSubtitleFrame === 'function') {
      RendererMod.renderSubtitleFrame({
        ctx: canvasCtx,
        width: W,
        height: H,
        dpr,
        charStates: matsEnabled ? charStates : [],
        now,
        spikeEnv,
        dramaMode,
        config: activeConfig,
        fxCanvas,
        anchorMode: 'fixed-left',
      });
      return;
    }

    canvasCtx.save();
    canvasCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    canvasCtx.clearRect(0, 0, W, H);
    canvasCtx.restore();
  }

  function startRenderLoop() {
    if (rafId !== null) cancelAnimationFrame(rafId);
    const waveBuf = new Uint8Array(512);
    const freqBuf = new Uint8Array(512);

    const tick = () => {
      if (isTornDown) return;
      if (hadRuntimeIdOnBoot && !globalThis.chrome?.runtime?.id) {
        teardownOverlay();
        return;
      }

      const now = performance.now();
      const dtSec = clamp((now - lastTickMs) / 1000, 0.008, 0.1);
      lastTickMs = now;

      const isAd = Boolean(playerEl && playerEl.classList.contains('ad-showing'));
      if (isAd) {
        selfNormalizer.reset();
        spikeTriggeredAtMs = null;
        if (stageEl) stageEl.style.opacity = '0';
        rafId = requestAnimationFrame(tick);
        return;
      }
      if (stageEl) stageEl.style.opacity = '1';

      const spikeEnv = Core.evaluateSpikeEnvelope(spikeTriggeredAtMs, now, getActiveSpikeTiming());
      if (!spikeEnv.active) {
        spikeTriggeredAtMs = null;
      }

      if (lastCaptionSource === 'sfx' && activeSfxExpiresAtMs > 0 && Date.now() > activeSfxExpiresAtMs) {
        activeSfxEvent = null;
        activeSfxExpiresAtMs = 0;
        clearCaptionOverlay('sfx');
      }

      if (asrActive && lastCaptionSource === 'asr' && now > manualBurstUntil) {
        if (asrStreamController) {
          const tickRes = asrStreamController.tick(Date.now());
          if (tickRes.kind === 'clear') {
            clearCaptionOverlay('asr');
          } else if (tickRes.kind === 'replace' && tickRes.text) {
            applyAsrSegmentResult(tickRes, lastAsrFrameRef || { isFinal: true, receivedAtMs: Date.now() });
          }
        } else if (asrSegmenter && videoEl && !videoEl.paused && asrSegmenter.shouldClearForSilence(Date.now())) {
          clearCaptionOverlay('asr');
        }
      }

      if (matsEnabled && videoEl && charStates.length > 0) {
        const isManualBurst = now < manualBurstUntil;
        let rms = 0;
        let highFreqRatio = 0;

        const analyser = analyserMap.get(videoEl);
        if (analyser && !videoEl.paused) {
          analyser.getByteTimeDomainData(waveBuf);
          let sumSq = 0;
          for (let i = 0; i < waveBuf.length; i++) {
            const v = (waveBuf[i] - 128) / 128;
            sumSq += v * v;
          }
          rms = Math.sqrt(sumSq / waveBuf.length);

          analyser.getByteFrequencyData(freqBuf);
          let lowSum = 0;
          let highSum = 0;
          for (let i = 4; i < 48; i++) lowSum += freqBuf[i];
          for (let i = 48; i < 180; i++) highSum += freqBuf[i];
          highFreqRatio = highSum / (lowSum + highSum + 1);
        }

        const isVoiced = rms > 0.012 || isManualBurst;
        selfNormalizer.push(rms);
        if (acousticRing && !asrActive) {
          acousticRing.push(Date.now(), rms, highFreqRatio);
        }

        // 決策 3A：偵測播放超過 4 秒無 CC 字幕時於右上膠囊柔和提示
        const hasCcDom = Boolean(playerEl && playerEl.querySelector('.ytp-caption-segment'));
        if (hasCcDom || asrActive) {
          noCcElapsedSec = 0;
          if (hasCcDom && asrStatusBadgeEl && !asrActive) {
            asrStatusBadgeEl.style.display = 'none';
          }
        } else if (!videoEl.paused) {
          noCcElapsedSec += dtSec;
          if (noCcElapsedSec > 4 && asrStatusBadgeEl && asrStatusBadgeEl.style.display === 'none') {
            asrStatusBadgeEl.textContent = '無 CC｜點擴充開 AI';
            asrStatusBadgeEl.style.display = 'inline';
          }
        }

        const avgRms = selfNormalizer.getAverage();
        const rawRatio = isManualBurst ? 1.95 : (rms / avgRms) * sensitivity;
        const smoothFactor = activeConfig?.coordination ? clamp(activeConfig.coordination.smooth, 0, 0.95) : 0.55;
        smoothedRatio = isManualBurst
          ? rawRatio
          : smoothedRatio * (smoothFactor * 0.5) + rawRatio * (1 - smoothFactor * 0.5);
        const ratio = smoothedRatio;
        const isDemo = dramaMode === 'demo';
        const gain = isDemo ? 1.0 : 0.65;

        if (ratio > 1.12 && isVoiced) {
          sustainedHighSec = Math.min(2.0, sustainedHighSec + dtSec);
        } else {
          sustainedHighSec = Math.max(0, sustainedHighSec - dtSec * 1.8);
        }

        if (isVoiced && lastCaptionSource !== 'asr') {
          const speedCps = charStates.length > 12 ? 4.8 : 3.6;
          cursorFloat = Math.min(charStates.length - 1, cursorFloat + dtSec * speedCps);
        }

        const activeIdx = clamp(Math.floor(cursorFloat), 0, charStates.length - 1);
        const st = lastCaptionSource !== 'asr' ? charStates[activeIdx] : null;

        if (st && !st.locked && isVoiced) {
          st.locked = true;
          st.bornAt = now;

          const animCfg = activeConfig ? activeConfig.animation : null;
          const cohCfg = activeConfig ? activeConfig.coordination : null;
          const rulesList = Array.isArray(activeConfig?.rules) ? activeConfig.rules : [];
          const findRule = (id) => rulesList.find((r) => r && r.id === id) || null;
          const crackRule = findRule('crack');
          const sxRule = findRule('sx');
          const weightRule = findRule('weight');
          const maxHighlights = cohCfg && typeof cohCfg.highlight === 'number' ? cohCfg.highlight : 2;
          const sxMaxScale = sxRule && sxRule.on ? clamp((sxRule.outMax || 220) / 100, 1.0, 2.5) : 1.0;
          const emphWeight = weightRule && weightRule.on ? clamp(weightRule.outMax || 900, 500, 900) : 900;
          const animEnabled = animCfg ? animCfg.enabled !== false : true;
          const threshold = animCfg ? animCfg.triggerThreshold : 1.85;
          const minBurstRms = animCfg && typeof animCfg.minBurstRms === 'number' ? animCfg.minBurstRms : 0.16;
          const effectsAllowed = animCfg ? animCfg.effects : { spiky: true, ripple: true, bulge: true };
          const primaryEffect = animCfg ? animCfg.primaryEffect : 'auto';
          const scaleFactor = animCfg ? animCfg.scalePct / 135 : 1;
          const baseWeight = activeConfig ? activeConfig.typography.fontWeight : 600;

          const isPunct = /[，。！？、,.!?…\s]/.test(st.ch);
          const isPeak =
            animEnabled &&
            !isPunct &&
            (isManualBurst || (ratio > threshold && rms >= minBurstRms)) &&
            peakCountInLine < maxHighlights;
          const isSustained =
            animEnabled &&
            !isPunct &&
            !isPeak &&
            stretchCountInLine < 1 &&
            sustainedHighSec > 0.28 &&
            ratio > Math.max(1.25, threshold - 0.25) &&
            rms >= minBurstRms * 0.75;
          const isTense =
            animEnabled &&
            !isPunct &&
            !isPeak &&
            !isSustained &&
            tenseCountInLine < 1 &&
            highFreqRatio > 0.5 &&
            ratio > 1.25 &&
            rms >= minBurstRms * 0.7;
          const isQuiet = ratio < 0.78;

          if (isPeak) {
            peakCountInLine += 1;
            spikeTriggeredAtMs = now;
            let peakFx = crackRule && !crackRule.on ? 'none' : 'spiky';
            let peakFxAmt = 0.48 + 0.16 * gain;
            if (primaryEffect !== 'auto') {
              peakFx = effectsAllowed[primaryEffect] ? primaryEffect : 'none';
              peakFxAmt = peakFx === 'ripple' ? 2.4 * gain : peakFx === 'bulge' ? 0.45 : peakFxAmt;
            } else if (!effectsAllowed.spiky) {
              peakFx = 'none';
            }
            st.sizeMul = (1.34 + clamp((ratio - 1.4) * 0.3, 0, 0.22) * gain) * scaleFactor;
            st.sx = 1.04;
            st.weight = emphWeight;
            st.yOff = -9 * gain;
            st.rot = (shysRnd(activeIdx * 13 + 5) > 0.5 ? 1 : -1) * (4 + 2.5 * gain);
            st.fx = peakFx;
            st.fxAmt = peakFx === 'none' ? 0 : peakFxAmt;
            st.alpha = 1;
          } else if (isSustained) {
            stretchCountInLine += 1;
            const allowBulge = effectsAllowed.bulge && isDemo && ratio > Math.max(1.18, threshold - 0.13);
            st.sizeMul = (1.14 + 0.14 * gain) * Math.max(1, scaleFactor * 0.95);
            st.sx = sxRule && !sxRule.on ? 1.0 : Math.min(sxMaxScale, 1.32 + 0.2 * gain);
            st.weight = Math.min(emphWeight, 800);
            st.yOff = -4 * gain;
            st.rot = -3 * gain;
            st.fx = allowBulge ? 'bulge' : 'none';
            st.fxAmt = allowBulge ? 0.38 : 0;
            st.alpha = 1;
          } else if (isTense) {
            tenseCountInLine += 1;
            st.sizeMul = 1.06;
            st.sx = 1.0;
            st.weight = 700;
            st.yOff = -3 * gain;
            st.rot = (shysRnd(activeIdx * 7) - 0.5) * 7 * gain;
            st.fx = effectsAllowed.ripple ? 'ripple' : 'none';
            st.fxAmt = effectsAllowed.ripple ? 2.0 * gain : 0;
            st.alpha = 0.96;
          } else if (isQuiet) {
            st.sizeMul = 0.88;
            st.sx = 1.0;
            st.weight = Math.max(400, baseWeight - 100);
            st.yOff = 3;
            st.rot = 0;
            st.blur = 0;
            st.alpha = 0.82;
          } else {
            st.sizeMul = 1.0;
            st.sx = 1.0;
            st.weight = baseWeight;
            st.yOff = 0;
            st.rot = 0;
            st.alpha = 0.96;
          }
        }
      }

      renderCanvasStage(now, spikeEnv);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
  }

  function initForPlayer() {
    const player = document.querySelector('.html5-video-player');
    const video = document.querySelector('video.html5-main-video') || document.querySelector('video');
    if (!player || !video) return;

    playerEl = player;
    videoEl = video;
    ensureHeadFontStyle();
    mountOverlay(player);

    if (!attachedVideos.has(video)) {
      attachedVideos.add(video);
      video.addEventListener(
        'play',
        () => {
          ensureAudioConnected(video);
          if (asrStreamController) {
            asrStreamController.setPlaybackState({
              paused: false,
              buffering: video.readyState < 3,
              playbackRate: video.playbackRate || 1,
              nowMs: Date.now(),
            });
          }
        },
        { passive: true }
      );
      video.addEventListener(
        'pause',
        () => {
          if (asrStreamController) {
            asrStreamController.setPlaybackState({ paused: true, nowMs: Date.now() });
          }
        },
        { passive: true }
      );
      video.addEventListener(
        'waiting',
        () => {
          if (asrStreamController) {
            asrStreamController.setPlaybackState({ buffering: true, nowMs: Date.now() });
          }
        },
        { passive: true }
      );
      video.addEventListener(
        'stalled',
        () => {
          if (asrStreamController) {
            asrStreamController.setPlaybackState({ buffering: true, nowMs: Date.now() });
          }
        },
        { passive: true }
      );
      video.addEventListener(
        'playing',
        () => {
          if (asrStreamController) {
            asrStreamController.setPlaybackState({
              paused: false,
              buffering: false,
              playbackRate: video.playbackRate || 1,
              nowMs: Date.now(),
            });
          }
        },
        { passive: true }
      );
      video.addEventListener(
        'canplay',
        () => {
          if (asrStreamController) {
            asrStreamController.setPlaybackState({ buffering: false, nowMs: Date.now() });
          }
        },
        { passive: true }
      );
      video.addEventListener(
        'ratechange',
        () => {
          if (asrStreamController) {
            asrStreamController.setPlaybackState({
              playbackRate: video.playbackRate || 1,
              nowMs: Date.now(),
            });
          }
        },
        { passive: true }
      );
      video.addEventListener(
        'seeked',
        () => {
          if (asrSegmenter) asrSegmenter.reset();
          if (asrStreamController) asrStreamController.bumpGeneration('seek');
          clearCaptionOverlay();
        },
        { passive: true }
      );
    }

    if (!video.paused) {
      ensureAudioConnected(video);
    }

    if (captionObserver) captionObserver.disconnect();
    captionObserver = new MutationObserver(() => {
      readYouTubeCaptions();
    });
    captionObserver.observe(player, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    if (resizeObserver) resizeObserver.disconnect();
    resizeObserver = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect?.width || 960;
      syncCanvasSize(w);
    });
    resizeObserver.observe(player);

    startRenderLoop();
  }

  const configKey = ConfigMod ? ConfigMod.STORAGE_KEYS.activeConfig : 'shysSubtitleConfig';
  globalThis.chrome?.storage?.local?.get({ matsEnabled: true, [configKey]: null }, (res) => {
    matsEnabled = Boolean(res.matsEnabled);
    if (ConfigMod) {
      activeConfig = ConfigMod.sanitizeConfig(res[configKey]);
      applyConfigToStageDom();
    }
    syncEnabledClass();
  });

  globalThis.chrome?.storage?.onChanged?.addListener((changes) => {
    if (changes.matsEnabled) {
      matsEnabled = Boolean(changes.matsEnabled.newValue);
      syncEnabledClass();
    }
    if (ConfigMod && changes[configKey]) {
      activeConfig = ConfigMod.sanitizeConfig(changes[configKey].newValue);
      applyConfigToStageDom();
    }
  });

  function applyAsrSegmentResult(seg, sourceFrame) {
    if (!seg || seg.kind === 'noop' || !seg.text) return;
    const prevStates = charStates.slice();
    lastCaptionSource = 'asr';
    currentCaptionText = seg.text;
    rebuildCharSpans(currentCaptionText);

    if (Sync && acousticRing) {
      const baseFrame = sourceFrame || { isFinal: true, receivedAtMs: Date.now() };
      const segmentedFrame = {
        ...baseFrame,
        text: seg.text,
        words: seg.words,
      };
      const plan = Sync.buildAsrCharPlan(segmentedFrame, acousticRing, selfNormalizer.getAverage(), {
        sensitivity,
        dramaMode,
        streamStartEpochMs: asrStreamStartEpochMs,
        config: activeConfig,
      });
      const now = performance.now();
      if (typeof Sync.mergeAsrCharStates === 'function') {
        const merged = Sync.mergeAsrCharStates(
          prevStates,
          plan,
          seg.preservedPrefixLen,
          now,
          Boolean(baseFrame.isFinal)
        );
        for (let i = 0; i < Math.min(charStates.length, merged.length); i++) {
          const m = merged[i];
          const st = charStates[i];
          st.locked = m.locked;
          st.bornAt = m.bornAt;
          st.sizeMul = m.sizeMul;
          st.sx = m.sx;
          st.weight = m.weight;
          st.yOff = m.yOff;
          st.rot = m.rot;
          st.alpha = m.alpha;
          st.blur = m.blur;
          st.fx = m.fx;
          st.fxAmt = m.fxAmt;
          if (typeof m.ml === 'number') st.ml = m.ml;
          if (typeof m.stRel === 'number') st.stRel = m.stRel;
          if (typeof m.warpStrength === 'number') st.warpStrength = m.warpStrength;
          if (typeof m.endSec === 'number') st.endSec = m.endSec;
          if (m.fx === 'spiky' && (!prevStates[i] || prevStates[i].fx !== 'spiky')) {
            spikeTriggeredAtMs = now;
          }
        }
      }
    }
  }

  // 接收來自 Side Panel / Offscreen / Service Worker 的預覽測試、ASR 狀態、聲學指標與字幕幀（不影響既有 CC Mode）
  globalThis.chrome?.runtime?.onMessage?.addListener((msg) => {
    if (!msg || typeof msg.type !== 'string') return;

    if (msg.type === 'SHYS_PREVIEW_BURST') {
      const sampleText = typeof msg.text === 'string' && msg.text.trim() ? msg.text.trim() : '我真的不想再說第二遍了！';
      manualBurstUntil = performance.now() + 1800;
      spikeTriggeredAtMs = performance.now();
      currentCaptionText = sampleText.slice(0, 14);
      rebuildCharSpans(currentCaptionText);
      const scaleFactor = activeConfig ? activeConfig.animation.scalePct / 135 : 1;
      let tagged = 0;
      for (let i = charStates.length - 1; i >= 0 && tagged < 2; i--) {
        const st = charStates[i];
        if (!st || !st.ch.trim() || /[，。！？、,.!?]/.test(st.ch)) continue;
        st.locked = true;
        st.bornAt = performance.now();
        st.sizeMul = (tagged === 0 ? 1.52 : 1.36) * scaleFactor;
        st.sx = tagged === 0 ? 1.35 : 1.08;
        st.weight = 900;
        st.yOff = -10;
        st.rot = tagged === 0 ? 4 : -5;
        st.fx = 'spiky';
        st.fxAmt = 0.68;
        st.alpha = 1;
        tagged += 1;
      }
      return;
    }

    if (msg.type === 'SHYS_SOUND_EVENT' && msg.event && typeof msg.event.type === 'string') {
      if (!matsEnabled || !SfxMod) return;
      if (
        asrStreamController &&
        typeof msg.generationId === 'number' &&
        msg.generationId < asrStreamController.getGenerationId()
      ) {
        return;
      }

      const ev = msg.event;
      const nowMs = Date.now();
      const nowPerf = performance.now();
      activeSfxEvent = ev;
      activeSfxExpiresAtMs = nowMs + (typeof ev.durationMs === 'number' ? ev.durationMs : 1600);

      if (asrStatusBadgeEl) {
        asrStatusBadgeEl.textContent = `🔊 ${ev.ccText || ev.label}`;
        asrStatusBadgeEl.style.display = 'inline';
      }

      // 雙模式仲裁：
      // 1. 有人說話中（ASR / CC 字幕存在）-> 保留說話文字，直接疊加環境音效視覺特效
      // 2. 沒人說話中 -> 自動生成獨立 CC 風格音效字幕（如【風聲】、【爆裂聲】、【撞擊聲】）
      const hasActiveSpeech =
        Boolean(currentCaptionText) &&
        charStates.length > 0 &&
        (lastCaptionSource === 'asr' || lastCaptionSource === 'cc');

      if (hasActiveSpeech) {
        const overlaid = SfxMod.applySoundEventToChars(charStates, ev, nowPerf, activeConfig);
        for (let i = 0; i < Math.min(charStates.length, overlaid.length); i++) {
          Object.assign(charStates[i], overlaid[i]);
        }
        if (ev.type === 'explosion' || ev.type === 'collision') {
          spikeTriggeredAtMs = nowPerf;
        }
      } else {
        const sfxChars = SfxMod.buildStandaloneSfxChars(ev, nowPerf, activeConfig);
        if (sfxChars.length > 0) {
          lastCaptionSource = 'sfx';
          currentCaptionText = ev.ccText || sfxChars.map((c) => c.ch).join('');
          rebuildCharSpans(currentCaptionText);
          for (let i = 0; i < Math.min(charStates.length, sfxChars.length); i++) {
            Object.assign(charStates[i], sfxChars[i]);
          }
          if (ev.type === 'explosion' || ev.type === 'collision') {
            spikeTriggeredAtMs = nowPerf;
          }
        }
      }
      return;
    }

    if (msg.type === 'SHYS_ASR_ACOUSTIC' && typeof msg.rms === 'number') {
      if (!asrAcceptingCaptions) return;
      asrActive = true;
      selfNormalizer.push(msg.rms);
      if (acousticRing) {
        const realHf =
          typeof msg.hfRatio === 'number' && Number.isFinite(msg.hfRatio) ? msg.hfRatio : 0;
        acousticRing.push(msg.timestampMs || Date.now(), msg.rms, realHf, {
          f0: typeof msg.f0 === 'number' ? msg.f0 : null,
          confidence: typeof msg.confidence === 'number' ? msg.confidence : 0,
          voiced: Boolean(msg.voiced),
        });
      }
      return;
    }

    if (msg.type === 'SHYS_ASR_STATUS' && msg.status) {
      const code = msg.status.code;
      if (code === 'CAPTURE_ACTIVE') {
        asrActive = true;
        asrAcceptingCaptions = true;
        asrStreamStartEpochMs = msg.status.streamStartEpochMs || Date.now();
        if (acousticRing) acousticRing.reset();
        selfNormalizer.reset();
        if (asrStreamController) {
          asrStreamController.reset();
          const genId = msg.generationId || msg.status.generationId;
          if (typeof genId === 'number') asrStreamController.setGenerationId(genId);
        }
        clearCaptionOverlay('asr');
        if (asrStatusBadgeEl) {
          asrStatusBadgeEl.textContent = 'AI 聆聽中';
          asrStatusBadgeEl.style.display = 'inline';
        }
      } else if (code === 'WHISPER_LOADING') {
        if (asrStatusBadgeEl) {
          asrStatusBadgeEl.textContent = msg.status.message || '載入 Whisper 中…';
          asrStatusBadgeEl.style.display = 'inline';
        }
      } else if (code === 'ASR_CONNECTED') {
        asrActive = true;
        asrAcceptingCaptions = true;
        if (asrStatusBadgeEl) {
          asrStatusBadgeEl.textContent = `AI 就緒 (${msg.status.engine || 'ASR'})`;
          asrStatusBadgeEl.style.display = 'inline';
        }
      } else if (code === 'CAPTURE_STOPPED' || !msg.status.ok) {
        if (code === 'CAPTURE_STOPPED' || code === 'CAPTURE_FAILED') {
          asrActive = false;
          asrAcceptingCaptions = false;
          asrStreamStartEpochMs = null;
          if (acousticRing) acousticRing.reset();
          clearCaptionOverlay('asr');
          // 若停止 ASR 時影片本身有開啟 CC，立刻恢復讀取 CC 字幕
          readYouTubeCaptions();
        }
        if (asrStatusBadgeEl) {
          asrStatusBadgeEl.textContent = msg.status.message || 'AI 待機';
          asrStatusBadgeEl.style.display = code === 'CAPTURE_STOPPED' ? 'none' : 'inline';
        }
      }
      return;
    }

    if (msg.type === 'SHYS_ASR_CAPTION' && msg.frame && typeof msg.frame.text === 'string') {
      if (!asrAcceptingCaptions) return;
      asrActive = true;
      // 僅在目前沒有原生 CC 字幕時才由 ASR 驅動字幕，確保 CC Mode 100% 優先
      const hasCc = Boolean(playerEl && playerEl.querySelector('.ytp-caption-segment'));
      if (hasCc) return;

      const segThSec = activeConfig?.coordination?.segTh ?? 0.25;
      const incomingFrame = {
        ...msg.frame,
        generationId:
          typeof msg.frame.generationId === 'number'
            ? msg.frame.generationId
            : typeof msg.generationId === 'number'
              ? msg.generationId
              : undefined,
      };
      lastAsrFrameRef = incomingFrame;
      const seg = asrStreamController
        ? asrStreamController.ingest(incomingFrame, {
            segThSec,
            streamStartEpochMs: asrStreamStartEpochMs,
          })
        : asrSegmenter
          ? asrSegmenter.ingest(incomingFrame, { segThSec })
          : {
              kind: 'replace',
              text:
                Sync && typeof Sync.extractLatestPhrase === 'function'
                  ? Sync.extractLatestPhrase(msg.frame.text.trim(), 11.5)
                  : msg.frame.text.trim(),
              words: Array.isArray(msg.frame.words) ? msg.frame.words : [],
              preservedPrefixLen: 0,
              utteranceEnded: Boolean(msg.frame.speechFinal || msg.frame.isFinal),
            };

      applyAsrSegmentResult(seg, incomingFrame);
    }
  });

  window.addEventListener('yt-navigate-finish', () => {
    currentCaptionText = '';
    lastCaptionSource = 'none';
    selfNormalizer.reset();
    if (asrSegmenter) asrSegmenter.reset();
    if (asrStreamController) asrStreamController.bumpGeneration('navigate');
    spikeTriggeredAtMs = null;
    rebuildCharSpans('');
    window.setTimeout(initForPlayer, 450);
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => window.setTimeout(initForPlayer, 600));
  } else {
    window.setTimeout(initForPlayer, 600);
  }
})();
