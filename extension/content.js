(() => {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const sourceMap = new WeakMap();
  const analyserMap = new WeakMap();

  let audioCtx = null;
  let matsEnabled = true;
  let themeMode = 'mono'; // 'mono' | 'amber'
  let sensitivity = 1.0; // 0.6 .. 1.8
  let manualBurstUntil = 0;

  const Core = globalThis.MatsCaptionCore;
  if (!Core) {
    console.warn('[SHYS-YT] MatsCaptionCore failed to load; aborting overlay init.');
    return;
  }
  const selfNormalizer = Core.createSelfNormalizer(240);
  let spikeTriggeredAtMs = null;
  let lastBurstTargetSpan = null;
  let activeBurstScale = 5;
  const SPIKE_TIMING = { attackMs: 70, holdMs: 200, releaseMs: 240 };

  let currentCaptionText = '';
  let charSpans = [];
  let charLocked = [];
  let cursorFloat = 0;
  let lastTickMs = performance.now();

  let peakCountInLine = 0;

  let playerEl = null;
  let videoEl = null;
  let shadowRoot = null;
  let stageEl = null;
  let textEl = null;
  let spikeSvgEl = null;
  let dispMapEl = null;
  let togglePillEl = null;
  let burstBtnEl = null;
  let themeBtnEl = null;
  let sensInputEl = null;
  let captionObserver = null;
  let resizeObserver = null;
  let rafId = null;

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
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
        analyser.smoothingTimeConstant = 0.42;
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

  function buildSpikePoints() {
    const pts = [];
    const spikes = 28;
    for (let i = 0; i < spikes * 2; i++) {
      const angle = (i / (spikes * 2)) * Math.PI * 2;
      const isOuter = i % 2 === 0;
      const rX = isOuter ? (i % 4 === 0 ? 112 : 88) : 46;
      const rY = isOuter ? (i % 4 === 0 ? 48 : 36) : 20;
      pts.push(`${(Math.cos(angle) * rX).toFixed(1)},${(Math.sin(angle) * rY).toFixed(1)}`);
    }
    return pts.join(' ');
  }

  function mountOverlay(player) {
    if (!player || player.querySelector('#mats-yt-host')) return;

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
        left: 6%;
        right: 6%;
        bottom: 12%;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        pointer-events: none;
        overflow: visible;
      }
      .text-wrap {
        position: relative;
        z-index: 2;
        max-width: 90%;
        padding: 10px 18px;
        text-align: center;
        font-family: "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", system-ui, sans-serif;
        font-weight: 700;
        line-height: 1.5;
        color: #ffffff;
        text-shadow: 0 3px 14px rgba(0, 0, 0, 0.9);
        word-break: break-word;
      }
      .ch {
        display: inline-block;
        margin: 0 1.5px;
        transform-origin: center center;
        will-change: transform, font-weight, color, filter;
        transition: transform 90ms ease-out, color 100ms ease;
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
        width: 52px;
        accent-color: #ffffff;
        cursor: pointer;
      }
    `;
    shadowRoot.appendChild(style);

    stageEl = document.createElement('div');
    stageEl.className = 'stage';

    spikeSvgEl = document.createElementNS(SVG_NS, 'svg');
    spikeSvgEl.setAttribute('viewBox', '-135 -68 270 136');
    spikeSvgEl.style.position = 'absolute';
    spikeSvgEl.style.width = '280px';
    spikeSvgEl.style.height = '115px';
    spikeSvgEl.style.overflow = 'visible';
    spikeSvgEl.style.pointerEvents = 'none';
    spikeSvgEl.style.opacity = '0';
    spikeSvgEl.style.transition = 'opacity 100ms ease-out, transform 120ms cubic-bezier(0.22, 1, 0.36, 1)';

    const defs = document.createElementNS(SVG_NS, 'defs');
    const filter = document.createElementNS(SVG_NS, 'filter');
    filter.setAttribute('id', 'mats-yt-impulse');
    filter.setAttribute('x', '-20%');
    filter.setAttribute('y', '-20%');
    filter.setAttribute('width', '140%');
    filter.setAttribute('height', '140%');

    const turb = document.createElementNS(SVG_NS, 'feTurbulence');
    turb.setAttribute('type', 'fractalNoise');
    turb.setAttribute('baseFrequency', '0.05 0.18');
    turb.setAttribute('numOctaves', '2');
    turb.setAttribute('seed', '7');
    turb.setAttribute('result', 'noise');

    dispMapEl = document.createElementNS(SVG_NS, 'feDisplacementMap');
    dispMapEl.setAttribute('in', 'SourceGraphic');
    dispMapEl.setAttribute('in2', 'noise');
    dispMapEl.setAttribute('scale', '0');
    dispMapEl.setAttribute('xChannelSelector', 'R');
    dispMapEl.setAttribute('yChannelSelector', 'G');

    filter.appendChild(turb);
    filter.appendChild(dispMapEl);
    defs.appendChild(filter);
    spikeSvgEl.appendChild(defs);

    const poly = document.createElementNS(SVG_NS, 'polygon');
    poly.setAttribute('points', buildSpikePoints());
    poly.setAttribute('fill', 'rgba(245, 166, 35, 0.18)');
    poly.setAttribute('stroke', 'rgba(245, 166, 35, 0.65)');
    poly.setAttribute('stroke-width', '1.2');
    spikeSvgEl.appendChild(poly);

    textEl = document.createElement('div');
    textEl.className = 'text-wrap';

    stageEl.appendChild(spikeSvgEl);
    stageEl.appendChild(textEl);
    shadowRoot.appendChild(stageEl);

    // 右上角控制膠囊（避開 YouTube 頂部按鈕並阻止點擊／拖曳穿透至播放器）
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
      globalThis.chrome?.storage?.local?.set({ matsEnabled });
      syncEnabledClass();
    });

    themeBtnEl = document.createElement('button');
    themeBtnEl.type = 'button';
    themeBtnEl.textContent = '琥珀金';
    themeBtnEl.addEventListener('click', () => {
      themeMode = themeMode === 'amber' ? 'mono' : 'amber';
      themeBtnEl.textContent = themeMode === 'amber' ? '琥珀金' : '極簡白';
    });

    sensInputEl = document.createElement('input');
    sensInputEl.type = 'range';
    sensInputEl.min = '0.6';
    sensInputEl.max = '1.8';
    sensInputEl.step = '0.1';
    sensInputEl.value = String(sensitivity);
    sensInputEl.title = '動態敏感度';
    sensInputEl.addEventListener('input', (e) => {
      sensitivity = parseFloat(e.target.value) || 1.0;
    });

    burstBtnEl = document.createElement('button');
    burstBtnEl.type = 'button';
    burstBtnEl.textContent = '💥 測試爆炸';
    burstBtnEl.addEventListener('click', () => {
      if (videoEl) ensureAudioConnected(videoEl);
      manualBurstUntil = performance.now() + 450;
      if (!currentCaptionText) {
        rebuildCharSpans('我真的不想再聽一遍了！');
      }
    });

    capsule.appendChild(togglePillEl);
    capsule.appendChild(themeBtnEl);
    capsule.appendChild(sensInputEl);
    capsule.appendChild(burstBtnEl);
    shadowRoot.appendChild(capsule);

    player.appendChild(host);
    syncEnabledClass();
  }

  function rebuildCharSpans(text) {
    if (!textEl) return;
    while (textEl.firstChild) {
      textEl.removeChild(textEl.firstChild);
    }
    const chars = Array.from(text.length > 28 ? text.slice(-28) : text);
    charSpans = chars.map((ch) => {
      const span = document.createElement('span');
      span.className = 'ch';
      span.textContent = ch === ' ' ? '\u00A0' : ch;
      textEl.appendChild(span);
      return span;
    });
    charLocked = new Array(chars.length).fill(false);
    cursorFloat = 0;
    peakCountInLine = 0;
  }

  function syncEnabledClass() {
    if (!playerEl) return;
    if (matsEnabled) {
      playerEl.classList.add('mats-yt-hide-native');
    } else {
      playerEl.classList.remove('mats-yt-hide-native');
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
      if (performance.now() > manualBurstUntil && currentCaptionText) {
        currentCaptionText = '';
        rebuildCharSpans('');
      }
      return;
    }
    const joined = Array.from(segments)
      .map((s) => (s.textContent || '').trim())
      .filter(Boolean)
      .join(' ')
      .trim();

    const diff = Core.diffCaptionUpdate(currentCaptionText, joined, 28);
    if (diff.kind === 'noop') return;
    if (diff.kind === 'append') {
      Array.from(diff.appended).forEach((ch) => {
        const span = document.createElement('span');
        span.className = 'ch';
        span.textContent = ch === ' ' ? '\u00A0' : ch;
        textEl.appendChild(span);
        charSpans.push(span);
        charLocked.push(false);
      });
      currentCaptionText = diff.text;
      return;
    }

    currentCaptionText = diff.text;
    rebuildCharSpans(diff.text);
  }

  function startRenderLoop() {
    if (rafId !== null) cancelAnimationFrame(rafId);
    const waveBuf = new Uint8Array(512);

    const tick = () => {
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

      if (matsEnabled && textEl && videoEl && charSpans.length > 0) {
        const isManualBurst = now < manualBurstUntil;
        let rms = 0;

        const analyser = analyserMap.get(videoEl);
        if (analyser && !videoEl.paused) {
          analyser.getByteTimeDomainData(waveBuf);
          let sumSq = 0;
          for (let i = 0; i < waveBuf.length; i++) {
            const v = (waveBuf[i] - 128) / 128;
            sumSq += v * v;
          }
          rms = Math.sqrt(sumSq / waveBuf.length);
        }

        const isVoiced = rms > 0.015 || isManualBurst;
        selfNormalizer.push(rms);

        // 自行標準化：只跟講者過去 4 秒有聲平均比
        const avgRms = selfNormalizer.getAverage();
        const ratio = isManualBurst ? 1.85 : (rms / avgRms) * sensitivity;
        const normRel = clamp((ratio - 0.65) * 62, 0, 100);

        if (isVoiced) {
          const speedCps = charSpans.length > 18 ? 6.5 : 4.5;
          cursorFloat = Math.min(charSpans.length - 1, cursorFloat + dtSec * speedCps);
        }

        const activeIdx = clamp(Math.floor(cursorFloat), 0, charSpans.length - 1);
        const targetSpan = charSpans[activeIdx];
        const isFocalPeak = (isManualBurst || ratio > 1.38) && peakCountInLine < 2;

        if (targetSpan && !charLocked[activeIdx] && isVoiced) {
          charLocked[activeIdx] = true;
          const styleParams = Core.computeCharStyle(ratio, normRel, isFocalPeak);
          targetSpan.style.fontWeight = String(styleParams.weight);
          targetSpan.style.transform = `translate3d(0, ${styleParams.yOff.toFixed(1)}px, 0) scale(${styleParams.scale.toFixed(2)})`;

          if (isFocalPeak) {
            peakCountInLine += 1;
            spikeTriggeredAtMs = now;
            activeBurstScale = isManualBurst ? 8 : 5;
            if (lastBurstTargetSpan && lastBurstTargetSpan !== targetSpan && lastBurstTargetSpan.isConnected) {
              lastBurstTargetSpan.style.filter = 'none';
            }
            lastBurstTargetSpan = targetSpan;
            targetSpan.style.color = '#ffffff';
          } else {
            targetSpan.style.color = '#ffffff';
            targetSpan.style.filter = 'none';
          }
        }

        // 完整 ADSR 生命週期（Attack -> Hold -> Release），絕不因單幀音量回落截斷特效
        const env = Core.evaluateSpikeEnvelope(spikeTriggeredAtMs, now, SPIKE_TIMING);
        if (env.active) {
          dispMapEl?.setAttribute('scale', String(Math.round(activeBurstScale * env.amplitude)));
          if (lastBurstTargetSpan && lastBurstTargetSpan.isConnected) {
            lastBurstTargetSpan.style.filter = 'url(#mats-yt-impulse)';
          }
          if (spikeSvgEl) {
            spikeSvgEl.style.opacity = String((0.8 * env.amplitude).toFixed(2));
            spikeSvgEl.style.transform = `scale(${(0.75 + 0.25 * env.amplitude).toFixed(2)})`;
          }
        } else {
          spikeTriggeredAtMs = null;
          dispMapEl?.setAttribute('scale', '0');
          if (lastBurstTargetSpan && lastBurstTargetSpan.isConnected) {
            lastBurstTargetSpan.style.filter = 'none';
            lastBurstTargetSpan = null;
          }
          if (spikeSvgEl) {
            spikeSvgEl.style.opacity = '0';
          }
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
  }

  const attachedVideos = new WeakSet();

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
      const w = entries[0]?.contentRect?.width || 800;
      if (textEl) {
        const px = clamp(Math.round(w * 0.03), 16, 40);
        textEl.style.fontSize = `${px}px`;
      }
    });
    resizeObserver.observe(player);

    startRenderLoop();
  }

  globalThis.chrome?.storage?.local?.get({ matsEnabled: true }, (res) => {
    matsEnabled = Boolean(res.matsEnabled);
    syncEnabledClass();
  });

  globalThis.chrome?.storage?.onChanged?.addListener((changes) => {
    if (changes.matsEnabled) {
      matsEnabled = Boolean(changes.matsEnabled.newValue);
      syncEnabledClass();
    }
  });

  window.addEventListener('yt-navigate-finish', () => {
    currentCaptionText = '';
    selfNormalizer.reset();
    spikeTriggeredAtMs = null;
    lastBurstTargetSpan = null;
    rebuildCharSpans('');
    window.setTimeout(initForPlayer, 450);
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => window.setTimeout(initForPlayer, 600));
  } else {
    window.setTimeout(initForPlayer, 600);
  }
})();
