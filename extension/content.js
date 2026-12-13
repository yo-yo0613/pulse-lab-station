(() => {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const sourceMap = new WeakMap();
  const analyserMap = new WeakMap();

  let audioCtx = null;
  let matsEnabled = true;
  let themeMode = 'amber'; // 'amber' | 'mono'
  let sensitivity = 1.0; // 0.6 .. 1.8
  let manualBurstUntil = 0;

  let currentCaptionText = '';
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

  // 在主頁面的 document.head 宣告字型，避免 Shadow DOM @font-face 隔離問題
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
        analyser.smoothingTimeConstant = 0.45;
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
      const rX = isOuter ? (i % 4 === 0 ? 124 : 96) : 44;
      const rY = isOuter ? (i % 4 === 0 ? 58 : 44) : 22;
      pts.push(`${(Math.cos(angle) * rX).toFixed(1)},${(Math.sin(angle) * rY).toFixed(1)}`);
    }
    return pts.join(' ');
  }

  // 全數使用 createElement / createElementNS，完全避開 innerHTML 以符合 YouTube Trusted Types CSP
  function mountOverlay(player) {
    if (!player || player.querySelector('#mats-yt-host')) return;

    const host = document.createElement('div');
    host.id = 'mats-yt-host';
    host.style.position = 'absolute';
    host.style.inset = '0';
    host.style.pointerEvents = 'none';
    host.style.zIndex = '35';

    shadowRoot = host.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = `
      .stage {
        position: absolute;
        left: 6%;
        right: 6%;
        bottom: 13%;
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
        max-width: 88%;
        padding: 10px 18px;
        text-align: center;
        font-family: "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", system-ui, sans-serif;
        font-weight: 800;
        line-height: 1.45;
        color: #ffffff;
        text-shadow: 0 3px 14px rgba(0, 0, 0, 0.85);
        transform-origin: center center;
        will-change: transform, font-weight, filter;
        transition: color 120ms ease;
        word-break: break-word;
      }
      .capsule {
        position: absolute;
        right: 14px;
        bottom: 58px;
        z-index: 40;
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 5px 10px;
        border-radius: 999px;
        background: rgba(17, 17, 17, 0.82);
        border: 1px solid rgba(255, 255, 255, 0.2);
        backdrop-filter: blur(8px);
        pointer-events: auto;
        font-family: "Noto Sans TC", system-ui, sans-serif;
        font-size: 11px;
        color: #ffffff;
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
        background: #f5a623;
        color: #111111;
      }
      .capsule input[type="range"] {
        width: 56px;
        accent-color: #f5a623;
        cursor: pointer;
      }
    `;
    shadowRoot.appendChild(style);

    stageEl = document.createElement('div');
    stageEl.className = 'stage';

    spikeSvgEl = document.createElementNS(SVG_NS, 'svg');
    spikeSvgEl.setAttribute('viewBox', '-135 -68 270 136');
    spikeSvgEl.style.position = 'absolute';
    spikeSvgEl.style.width = '360px';
    spikeSvgEl.style.height = '150px';
    spikeSvgEl.style.overflow = 'visible';
    spikeSvgEl.style.pointerEvents = 'none';
    spikeSvgEl.style.opacity = '0';
    spikeSvgEl.style.transition = 'opacity 90ms ease-out, transform 110ms cubic-bezier(0.22, 1, 0.36, 1)';

    const defs = document.createElementNS(SVG_NS, 'defs');
    const filter = document.createElementNS(SVG_NS, 'filter');
    filter.setAttribute('id', 'mats-yt-impulse');
    filter.setAttribute('x', '-25%');
    filter.setAttribute('y', '-25%');
    filter.setAttribute('width', '150%');
    filter.setAttribute('height', '150%');

    const turb = document.createElementNS(SVG_NS, 'feTurbulence');
    turb.setAttribute('type', 'fractalNoise');
    turb.setAttribute('baseFrequency', '0.06 0.22');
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
    poly.setAttribute('fill', 'rgba(245, 166, 35, 0.3)');
    poly.setAttribute('stroke', '#f5a623');
    poly.setAttribute('stroke-width', '1.6');
    spikeSvgEl.appendChild(poly);

    textEl = document.createElement('div');
    textEl.className = 'text-wrap';

    stageEl.appendChild(spikeSvgEl);
    stageEl.appendChild(textEl);
    shadowRoot.appendChild(stageEl);

    // 右下角極簡控制膠囊（決策 4-A）
    const capsule = document.createElement('div');
    capsule.className = 'capsule';

    togglePillEl = document.createElement('button');
    togglePillEl.type = 'button';
    togglePillEl.textContent = 'MATS ON';
    togglePillEl.className = 'active';
    togglePillEl.addEventListener('click', () => {
      matsEnabled = !matsEnabled;
      chrome.storage?.local?.set({ matsEnabled });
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
      if (!currentCaptionText && textEl) {
        textEl.textContent = 'IMPULSE // 爆麥測試中！';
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
      if (performance.now() > manualBurstUntil) {
        currentCaptionText = '';
        textEl.textContent = '';
      }
      return;
    }
    const joined = Array.from(segments)
      .map((s) => (s.textContent || '').trim())
      .filter(Boolean)
      .join(' ')
      .trim();

    if (joined && joined !== currentCaptionText) {
      currentCaptionText = joined;
      // 最多保留最後 36 字，避免長段佔滿畫面
      textEl.textContent = joined.length > 36 ? joined.slice(-36) : joined;
    }
  }

  function startRenderLoop() {
    if (rafId !== null) cancelAnimationFrame(rafId);
    const freqBuf = new Uint8Array(512);

    const tick = () => {
      if (matsEnabled && textEl && videoEl) {
        const now = performance.now();
        const isManualBurst = now < manualBurstUntil;
        let normVol = 0;

        const analyser = analyserMap.get(videoEl);
        if (analyser && !videoEl.paused) {
          analyser.getByteTimeDomainData(freqBuf);
          let sumSq = 0;
          for (let i = 0; i < freqBuf.length; i++) {
            const v = (freqBuf[i] - 128) / 128;
            sumSq += v * v;
          }
          const rms = Math.sqrt(sumSq / freqBuf.length);
          normVol = clamp(rms * 280 * sensitivity, 0, 100);
        }

        if (isManualBurst) {
          normVol = 92;
        }

        const hasText = Boolean((textEl.textContent || '').trim());
        const isBurst = hasText && normVol > 68;
        const burstIntensity = isBurst ? clamp((normVol - 68) / 32, 0.2, 1.0) : 0;

        const scale = hasText ? clamp(1 + (normVol / 100) * 0.28, 0.96, 1.32) : 1.0;
        const weight = clamp(Math.round(500 + (normVol / 100) * 400), 500, 900);
        const yOff = hasText ? clamp(-(normVol - 30) * 0.14, -10, 6) : 0;

        textEl.style.fontWeight = String(weight);
        textEl.style.transform = `translate3d(0, ${yOff.toFixed(1)}px, 0) scale(${scale.toFixed(2)})`;
        textEl.style.color = isBurst && themeMode === 'amber' ? '#f5a623' : '#ffffff';

        // 60fps 條件閘門：僅在爆麥時開啟 SVG <feDisplacementMap> 與背後黑刺
        if (isBurst) {
          textEl.style.filter = 'url(#mats-yt-impulse)';
          dispMapEl?.setAttribute('scale', String(Math.round(10 + burstIntensity * 22)));
          if (spikeSvgEl) {
            spikeSvgEl.style.opacity = '0.92';
            spikeSvgEl.style.transform = `scale(${(0.6 + burstIntensity * 0.65).toFixed(2)})`;
          }
        } else {
          textEl.style.filter = 'none';
          dispMapEl?.setAttribute('scale', '0');
          if (spikeSvgEl) {
            spikeSvgEl.style.opacity = '0';
          }
        }
      }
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

    video.addEventListener(
      'play',
      () => {
        ensureAudioConnected(video);
      },
      { passive: true }
    );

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
        const px = clamp(Math.round(w * 0.032), 16, 44);
        textEl.style.fontSize = `${px}px`;
      }
    });
    resizeObserver.observe(player);

    startRenderLoop();
  }

  chrome.storage?.local?.get({ matsEnabled: true }, (res) => {
    matsEnabled = Boolean(res.matsEnabled);
    syncEnabledClass();
  });

  chrome.storage?.onChanged?.addListener((changes) => {
    if (changes.matsEnabled) {
      matsEnabled = Boolean(changes.matsEnabled.newValue);
      syncEnabledClass();
    }
  });

  window.addEventListener('yt-navigate-finish', () => {
    currentCaptionText = '';
    if (textEl) textEl.textContent = '';
    window.setTimeout(initForPlayer, 450);
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => window.setTimeout(initForPlayer, 600));
  } else {
    window.setTimeout(initForPlayer, 600);
  }
})();
