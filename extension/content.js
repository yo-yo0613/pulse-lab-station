(() => {
  'use strict';

  const sourceMap = new WeakMap();
  const analyserMap = new WeakMap();
  const attachedVideos = new WeakSet();

  let audioCtx = null;
  let matsEnabled = true;
  let dramaMode = 'demo'; // 'demo' (強烈對比) | 'balanced' (平衡)
  let sensitivity = 1.15; // 0.6 .. 1.8
  let manualBurstUntil = 0;

  const Core = globalThis.MatsCaptionCore;
  const Sync = globalThis.ShysAcousticSync || null;
  if (!Core) {
    console.warn('[SHYS-YT] MatsCaptionCore failed to load; aborting overlay init.');
    return;
  }
  const selfNormalizer = Core.createSelfNormalizer(240);
  const acousticRing = Sync ? Sync.createAcousticRingBuffer(5000) : null;
  let spikeTriggeredAtMs = null;
  let asrActive = false;
  let asrStreamStartEpochMs = null;
  let asrStatusBadgeEl = null;
  let noCcElapsedSec = 0;
  const SPIKE_TIMING = { attackMs: 65, holdMs: 240, releaseMs: 260 };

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

  // --- 純白 Canvas 2D 特效核心（移植自 src/core/shysCanvasRenderer.ts，含 LRU 快取與單例暫存畫布）---
  const MAX_GLYPH_CACHE = 48;
  const glyphCache = new Map();
  const angCache = new Map();
  const fxCanvas = document.createElement('canvas');

  function clamp(val, min, max) {
    if (typeof val !== 'number' || !Number.isFinite(val)) return min;
    return Math.max(min, Math.min(max, val));
  }

  function shysRnd(n) {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  function shysEase(p) {
    const t = clamp(p, 0, 1);
    return 1 - Math.pow(1 - t, 3);
  }

  function getGlyphMask(ch, size, weight) {
    const qSize = Math.round(size / 2) * 2;
    const key = `${ch}|${qSize}|${weight}`;
    const existing = glyphCache.get(key);
    if (existing) {
      glyphCache.delete(key);
      glyphCache.set(key, existing);
      return existing;
    }

    const w = Math.max(8, Math.ceil(qSize * 2));
    const h = w;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true });
    const a = new Uint8ClampedArray(w * h);
    if (x) {
      x.font = `${weight} ${qSize}px "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif`;
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillStyle = '#FFFFFF';
      x.fillText(ch, w / 2, h / 2 + qSize * 0.05);
      const d = x.getImageData(0, 0, w, h).data;
      for (let i = 0; i < w * h; i++) a[i] = d[i * 4 + 3];
    }

    const mask = { w, h, a };
    glyphCache.set(key, mask);
    while (glyphCache.size > MAX_GLYPH_CACHE) {
      const oldest = glyphCache.keys().next().value;
      if (oldest !== undefined) glyphCache.delete(oldest);
      else break;
    }
    return mask;
  }

  function getAngleTable(W) {
    const cached = angCache.get(W);
    if (cached) return cached;
    const cx = W / 2;
    const t = new Int16Array(W * W);
    for (let y = 0; y < W; y++) {
      for (let X = 0; X < W; X++) {
        const dx = X - cx;
        const dy = y - cx;
        t[y * W + X] = (((Math.atan2(dy, dx) / (2 * Math.PI)) * 360 + 360) % 360) | 0;
      }
    }
    angCache.set(W, t);
    if (angCache.size > 12) {
      const oldest = angCache.keys().next().value;
      if (oldest !== undefined) angCache.delete(oldest);
    }
    return t;
  }

  function drawSpikyGlyph(cv, ch, size, weight, amt, T, seed) {
    const g = getGlyphMask(ch, size, weight);
    const { w: gw, h: gh, a } = g;
    const W = Math.max(12, Math.ceil(size * 2.9));
    const cx = W / 2;
    if (cv.width !== W || cv.height !== W) {
      cv.width = W;
      cv.height = W;
    }
    const x = cv.getContext('2d');
    if (!x) return { w: W, h: W };

    const ang = getAngleTable(W);
    const N = 360;
    const tab = new Float32Array(N);
    const fr = Math.floor(T * 20);
    for (let j = 0; j < 28; j++) {
      const c0 = Math.round(shysRnd(seed * 31 + j) * N);
      const h = 0.32 + 0.68 * shysRnd(seed * 17 + j * 5 + fr * 3);
      const wd = 2 + shysRnd(seed + j * 9) * 3.5;
      for (let o = -Math.ceil(wd); o <= Math.ceil(wd); o++) {
        const v = h * Math.pow(Math.max(0, 1 - Math.abs(o) / wd), 1.4);
        const k = (c0 + o + N * 2) % N;
        if (v > tab[k]) tab[k] = v;
      }
    }

    const out = x.createImageData(W, W);
    const o = out.data;
    const hx = gw / 2;
    const hy = gh / 2;
    for (let y = 0; y < W; y++) {
      for (let X = 0; X < W; X++) {
        const s = 1 + amt * tab[ang[y * W + X]];
        const ix = Math.round(hx + (X - cx) / s);
        const iy = Math.round(hy + (y - cx) / s);
        let al = 0;
        if (ix >= 0 && iy >= 0 && ix < gw && iy < gh) al = a[iy * gw + ix];
        const k = (y * W + X) * 4;
        o[k] = 255;
        o[k + 1] = 255;
        o[k + 2] = 255;
        o[k + 3] = al;
      }
    }
    x.putImageData(out, 0, 0);
    return { w: W, h: W };
  }

  function drawRippleGlyph(cv, ch, size, weight, amt, T) {
    const g = getGlyphMask(ch, size, weight);
    const { w, h, a } = g;
    if (cv.width !== w || cv.height !== h) {
      cv.width = w;
      cv.height = h;
    }
    const x = cv.getContext('2d');
    if (!x) return { w, h };

    const out = x.createImageData(w, h);
    const o = out.data;
    const fr = Math.floor(T * 20);
    const dxr = new Float32Array(h);
    for (let y = 0; y < h; y++) {
      dxr[y] = amt * (Math.sin(y * 0.45 + fr * 1.9) * 0.6 + (shysRnd(y * 3.1 + fr) - 0.5) * 0.9);
    }
    for (let y = 0; y < h; y++) {
      for (let X = 0; X < w; X++) {
        const sx = Math.round(X + dxr[y]);
        const sy = Math.round(y + amt * 0.7 * Math.sin(X * 0.5 + fr * 1.5));
        let al = 0;
        if (sx >= 0 && sy >= 0 && sx < w && sy < h) al = a[sy * w + sx];
        const k = (y * w + X) * 4;
        o[k] = 255;
        o[k + 1] = 255;
        o[k + 2] = 255;
        o[k + 3] = al;
      }
    }
    x.putImageData(out, 0, 0);
    return { w, h };
  }

  function drawBulgeGlyph(cv, ch, size, weight, amt) {
    const g = getGlyphMask(ch, size, weight);
    const { w, h, a } = g;
    if (cv.width !== w || cv.height !== h) {
      cv.width = w;
      cv.height = h;
    }
    const x = cv.getContext('2d');
    if (!x) return { w, h };

    const out = x.createImageData(w, h);
    const o = out.data;
    const cx = w / 2;
    const cy = h / 2 + size * 0.04;
    const R0 = size * 0.62;
    for (let y = 0; y < h; y++) {
      for (let X = 0; X < w; X++) {
        const dx = X - cx;
        const dy = y - cy;
        const r = Math.sqrt(dx * dx + dy * dy) / R0;
        const f = r < 1 ? 1 - amt * (1 - r * r) : 1;
        const sx = cx + dx * f;
        const sy = cy + dy * f;
        const x0 = Math.floor(sx);
        const y0 = Math.floor(sy);
        const fx = sx - x0;
        const fy = sy - y0;
        let al = 0;
        if (x0 >= 0 && y0 >= 0 && x0 < w - 1 && y0 < h - 1) {
          const i0 = y0 * w + x0;
          al =
            (a[i0] * (1 - fx) + a[i0 + 1] * fx) * (1 - fy) +
            (a[i0 + w] * (1 - fx) + a[i0 + w + 1] * fx) * fy;
        }
        const k = (y * w + X) * 4;
        o[k] = 255;
        o[k + 1] = 255;
        o[k + 2] = 255;
        o[k + 3] = al;
      }
    }
    x.putImageData(out, 0, 0);
    return { w, h };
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
    capsule.appendChild(asrStatusBadgeEl);
    shadowRoot.appendChild(capsule);

    player.appendChild(host);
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
    const chars = Array.from(text.length > 14 ? text.slice(-14) : text);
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
    const joined = Array.from(segments)
      .map((s) => (s.textContent || '').trim())
      .filter(Boolean)
      .join(' ')
      .trim();

    const diff = Core.diffCaptionUpdate(currentCaptionText, joined, 14);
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

    canvasCtx.save();
    canvasCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    canvasCtx.clearRect(0, 0, W, H);

    if (!matsEnabled || charStates.length === 0) {
      canvasCtx.restore();
      return;
    }

    const baseSize = clamp(Math.round(W * 0.038), 24, 44);
    const isDemo = dramaMode === 'demo';
    const maxLineW = W * 0.88;

    // 預先量測每個字的實際寬度（spiky 預留 0.42x 左右呼吸空間防撞字）
    const items = charStates.map((st) => {
      const sz = clamp(Math.round(baseSize * st.sizeMul), 20, isDemo ? 74 : 58);
      const w = st.ch === ' ' ? sz * 0.35 : sz * st.sx + (st.fx === 'spiky' ? sz * 0.42 : 6);
      return { st, sz, w };
    });

    const totalW = items.reduce((acc, it) => acc + it.w, 0);
    const fitScale = totalW > maxLineW ? maxLineW / totalW : 1;
    const renderedW = totalW * fitScale;
    let curX = (W - renderedW) / 2;
    const baseY = H * 0.68;
    const T = now / 1000;

    for (let i = 0; i < items.length; i++) {
      const { st, sz, w } = items[i];
      const drawW = w * fitScale;
      const drawSz = Math.max(18, sz * fitScale);
      const cx = curX + drawW / 2;
      curX += drawW;

      if (!st.ch.trim()) continue;

      const age = (now - st.bornAt) / 1000;
      const pop = shysEase(age / 0.14);
      const enterY = (1 - pop) * 14;
      const cy = baseY + st.yOff * fitScale + enterY;

      canvasCtx.save();
      canvasCtx.translate(cx, cy);
      if (st.rot !== 0) {
        canvasCtx.rotate((st.rot * Math.PI) / 180);
      }

      const burstBoost = st.fx === 'spiky' && spikeEnv.active ? 1 + 0.12 * spikeEnv.amplitude : 1;
      canvasCtx.scale(st.sx * burstBoost, burstBoost);
      canvasCtx.globalAlpha = clamp(st.alpha * (0.35 + 0.65 * pop), 0.25, 1);

      if (st.fx === 'spiky') {
        const amt = clamp(st.fxAmt * (spikeEnv.active ? 0.85 + 0.45 * spikeEnv.amplitude : 0.72), 0.3, 0.95);
        const dim = drawSpikyGlyph(fxCanvas, st.ch, drawSz, st.weight, amt, T, st.idx + 3);
        canvasCtx.drawImage(fxCanvas, -dim.w / 2, -dim.h / 2);
      } else if (st.fx === 'ripple') {
        const dim = drawRippleGlyph(fxCanvas, st.ch, drawSz, st.weight, clamp(st.fxAmt, 1.5, 4.5), T);
        canvasCtx.drawImage(fxCanvas, -dim.w / 2, -dim.h / 2);
      } else if (st.fx === 'bulge') {
        const dim = drawBulgeGlyph(fxCanvas, st.ch, drawSz, st.weight, clamp(st.fxAmt, 0.25, 0.65));
        canvasCtx.drawImage(fxCanvas, -dim.w / 2, -dim.h / 2);
      } else {
        if (st.blur > 0.2) {
          canvasCtx.filter = `blur(${st.blur.toFixed(1)}px)`;
        }
        canvasCtx.font = `${st.weight} ${drawSz.toFixed(1)}px "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif`;
        canvasCtx.textAlign = 'center';
        canvasCtx.textBaseline = 'middle';
        // 純白文字＋清晰黑色圓角粗外框（無黑底塊）
        canvasCtx.lineJoin = 'round';
        canvasCtx.miterLimit = 2;
        canvasCtx.strokeStyle = '#000000';
        canvasCtx.lineWidth = Math.max(3, drawSz * 0.16);
        canvasCtx.strokeText(st.ch, 0, drawSz * 0.04);
        canvasCtx.fillStyle = '#FFFFFF';
        canvasCtx.fillText(st.ch, 0, drawSz * 0.04);
      }

      canvasCtx.restore();
    }

    canvasCtx.restore();
  }

  function startRenderLoop() {
    if (rafId !== null) cancelAnimationFrame(rafId);
    const waveBuf = new Uint8Array(512);
    const freqBuf = new Uint8Array(512);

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

      const spikeEnv = Core.evaluateSpikeEnvelope(spikeTriggeredAtMs, now, SPIKE_TIMING);
      if (!spikeEnv.active) {
        spikeTriggeredAtMs = null;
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
        const ratio = isManualBurst ? 1.95 : (rms / avgRms) * sensitivity;
        const isDemo = dramaMode === 'demo';
        const gain = isDemo ? 1.0 : 0.65;

        if (ratio > 1.12 && isVoiced) {
          sustainedHighSec = Math.min(2.0, sustainedHighSec + dtSec);
        } else {
          sustainedHighSec = Math.max(0, sustainedHighSec - dtSec * 1.8);
        }

        if (isVoiced) {
          const speedCps = charStates.length > 16 ? 7.0 : 5.0;
          cursorFloat = Math.min(charStates.length - 1, cursorFloat + dtSec * speedCps);
        }

        const activeIdx = clamp(Math.floor(cursorFloat), 0, charStates.length - 1);
        const st = charStates[activeIdx];

        if (st && !st.locked && isVoiced) {
          st.locked = true;
          st.bornAt = now;

          const isPunct = /[，。！？、,.!?…\s]/.test(st.ch);
          const isPeak = !isPunct && (isManualBurst || ratio > 1.45) && peakCountInLine < 2;
          const isSustained =
            !isPunct && !isPeak && stretchCountInLine < 1 && sustainedHighSec > 0.28 && ratio > 1.25;
          const isTense =
            !isPunct && !isPeak && !isSustained && tenseCountInLine < 1 && highFreqRatio > 0.5 && ratio > 1.12;
          const isQuiet = ratio < 0.78;

          if (isPeak) {
            peakCountInLine += 1;
            spikeTriggeredAtMs = now;
            st.sizeMul = 1.34 + clamp((ratio - 1.4) * 0.3, 0, 0.22) * gain;
            st.sx = 1.04;
            st.weight = 900;
            st.yOff = -9 * gain;
            st.rot = (shysRnd(activeIdx * 13 + 5) > 0.5 ? 1 : -1) * (4 + 2.5 * gain);
            st.fx = 'spiky';
            st.fxAmt = 0.48 + 0.16 * gain;
            st.alpha = 1;
          } else if (isSustained) {
            stretchCountInLine += 1;
            st.sizeMul = 1.14 + 0.14 * gain;
            st.sx = 1.32 + 0.2 * gain;
            st.weight = 800;
            st.yOff = -4 * gain;
            st.rot = -3 * gain;
            st.fx = isDemo && ratio > 1.32 ? 'bulge' : 'none';
            st.fxAmt = 0.38;
            st.alpha = 1;
          } else if (isTense) {
            tenseCountInLine += 1;
            st.sizeMul = 1.06;
            st.sx = 1.0;
            st.weight = 700;
            st.yOff = -3 * gain;
            st.rot = (shysRnd(activeIdx * 7) - 0.5) * 7 * gain;
            st.fx = 'ripple';
            st.fxAmt = 2.0 * gain;
            st.alpha = 0.96;
          } else if (isQuiet) {
            st.sizeMul = 0.88;
            st.sx = 1.0;
            st.weight = 500;
            st.yOff = 3;
            st.rot = 0;
            st.blur = 0;
            st.alpha = 0.82;
          } else {
            st.sizeMul = 1.0;
            st.sx = 1.0;
            st.weight = 600;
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

  // 接收來自 Offscreen / Service Worker 的 ASR 狀態、聲學指標與字幕幀（不影響既有 CC Mode）
  globalThis.chrome?.runtime?.onMessage?.addListener((msg) => {
    if (!msg || typeof msg.type !== 'string') return;

    if (msg.type === 'SHYS_ASR_ACOUSTIC' && typeof msg.rms === 'number') {
      asrActive = true;
      selfNormalizer.push(msg.rms);
      if (acousticRing) {
        acousticRing.push(msg.timestampMs || Date.now(), msg.rms, 0.25);
      }
      return;
    }

    if (msg.type === 'SHYS_ASR_STATUS' && msg.status) {
      const code = msg.status.code;
      if (code === 'CAPTURE_ACTIVE') {
        asrActive = true;
        asrStreamStartEpochMs = msg.status.streamStartEpochMs || Date.now();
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
        if (asrStatusBadgeEl) {
          asrStatusBadgeEl.textContent = `AI 就緒 (${msg.status.engine || 'ASR'})`;
          asrStatusBadgeEl.style.display = 'inline';
        }
      } else if (code === 'CAPTURE_STOPPED' || !msg.status.ok) {
        if (code === 'CAPTURE_STOPPED' || code === 'CAPTURE_FAILED') {
          asrActive = false;
          asrStreamStartEpochMs = null;
        }
        if (asrStatusBadgeEl) {
          asrStatusBadgeEl.textContent = msg.status.message || 'AI 待機';
          asrStatusBadgeEl.style.display = code === 'CAPTURE_STOPPED' ? 'none' : 'inline';
        }
      }
      return;
    }

    if (msg.type === 'SHYS_ASR_CAPTION' && msg.frame && typeof msg.frame.text === 'string') {
      asrActive = true;
      // 僅在目前沒有原生 CC 字幕時才由 ASR 驅動字幕，確保 CC Mode 100% 優先
      const hasCc = Boolean(playerEl && playerEl.querySelector('.ytp-caption-segment'));
      if (hasCc) return;

      const text = msg.frame.text.trim();
      if (!text) return;

      const phrase =
        Sync && typeof Sync.extractLatestPhrase === 'function'
          ? Sync.extractLatestPhrase(text, 14)
          : text.slice(-14);
      if (!phrase) return;

      lastCaptionSource = 'asr';
      currentCaptionText = phrase;
      rebuildCharSpans(currentCaptionText);

      // 套用 5 秒聲學緩衝回查＋雙階段（Interim 平穩 / Final 爆裂）計畫
      if (Sync && acousticRing) {
        const plan = Sync.buildAsrCharPlan(msg.frame, acousticRing, selfNormalizer.getAverage(), {
          sensitivity,
          dramaMode,
          streamStartEpochMs: asrStreamStartEpochMs,
        });
        const now = performance.now();
        for (let i = 0; i < Math.min(charStates.length, plan.length); i++) {
          const p = plan[i];
          const st = charStates[i];
          st.locked = Boolean(msg.frame.isFinal);
          st.bornAt = now;
          st.sizeMul = p.sizeMul;
          st.sx = p.sx;
          st.weight = p.weight;
          st.yOff = p.yOff;
          st.rot = p.rot;
          st.alpha = p.alpha;
          st.blur = p.blur;
          st.fx = p.fx;
          st.fxAmt = p.fxAmt;
          if (p.fx === 'spiky') {
            spikeTriggeredAtMs = now;
          }
        }
      }
    }
  });

  window.addEventListener('yt-navigate-finish', () => {
    currentCaptionText = '';
    selfNormalizer.reset();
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
