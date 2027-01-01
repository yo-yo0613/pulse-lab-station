(function (globalScope) {
  'use strict';

  function computeRms(float32Samples) {
    if (!float32Samples || float32Samples.length === 0) return 0;
    let sumSq = 0;
    for (let i = 0; i < float32Samples.length; i++) {
      const s = float32Samples[i];
      if (Number.isFinite(s)) sumSq += s * s;
    }
    return Math.sqrt(sumSq / float32Samples.length);
  }

  /**
   * 輕量即時聲學語調偵測（Prosody Step 2）：
   * - RMS 能量與真實高頻能量比例（一階高通差分，取代寫死常數 0.25）
   * - 時域 Normalized Autocorrelation 基頻 F0（75–420 Hz）＋拋物線內插
   * - 嚴格有聲／信心門檻（rms < 0.015 或 confidence < 0.72 一律回傳 voiced=false, f0=null，絕不輸出假音高）
   */
  function estimateRealtimeProsodyFrame(float32Samples, sampleRate) {
    if (!float32Samples || float32Samples.length === 0) {
      return { rms: 0, f0: null, confidence: 0, voiced: false, hfRatio: 0 };
    }
    const srcRate =
      typeof sampleRate === 'number' && Number.isFinite(sampleRate) && sampleRate > 0
        ? sampleRate
        : 48000;

    // 1. 降採樣至 ~16kHz（最多取最近 1024 樣本，單幀 CPU < 0.3ms）
    const decimate = Math.max(1, Math.round(srcRate / 16000));
    const effectiveRate = srcRate / decimate;
    const totalDown = Math.floor(float32Samples.length / decimate);
    const n = Math.min(1024, totalDown);
    if (n < 64) {
      const rmsOnly = computeRms(float32Samples);
      return { rms: rmsOnly, f0: null, confidence: 0, voiced: false, hfRatio: 0 };
    }

    const startOffset = (totalDown - n) * decimate;
    const buf = new Float32Array(n);
    let mean = 0;
    for (let i = 0; i < n; i++) {
      const v = float32Samples[startOffset + i * decimate];
      const safe = Number.isFinite(v) ? v : 0;
      buf[i] = safe;
      mean += safe;
    }
    mean /= n;

    let sumSq = 0;
    let diffSq = 0;
    for (let i = 0; i < n; i++) {
      const v = buf[i] - mean;
      buf[i] = v;
      sumSq += v * v;
      if (i > 0) {
        const d = v - buf[i - 1];
        diffSq += d * d;
      }
    }
    const rms = Math.sqrt(sumSq / n);
    const hfRatio = sumSq > 1e-9 ? Math.max(0, Math.min(1, diffSq / (4 * sumSq))) : 0;

    // 無聲／極低能量短路：絕不把靜音當作有效音高
    if (rms < 0.015) {
      return { rms, f0: null, confidence: 0, voiced: false, hfRatio };
    }

    const minLag = Math.max(16, Math.floor(effectiveRate / 420));
    const maxLag = Math.min(Math.floor(n / 2) - 1, Math.ceil(effectiveRate / 75));
    if (maxLag <= minLag) {
      return { rms, f0: null, confidence: 0, voiced: false, hfRatio };
    }

    const corr = new Float32Array(maxLag + 1);
    let bestLag = -1;
    let bestCorr = -1;
    const windowLen = n - maxLag;

    for (let lag = minLag; lag <= maxLag; lag++) {
      let num = 0;
      let e1 = 0;
      let e2 = 0;
      for (let i = 0; i < windowLen; i++) {
        const a = buf[i];
        const b = buf[i + lag];
        num += a * b;
        e1 += a * a;
        e2 += b * b;
      }
      const denom = Math.sqrt(e1 * e2);
      const r = denom > 1e-9 ? num / denom : 0;
      corr[lag] = r;
      if (r > bestCorr) {
        bestCorr = r;
        bestLag = lag;
      }
    }

    const confidence = Math.max(0, Math.min(1, bestCorr));
    if (bestLag < minLag || confidence < 0.72) {
      return { rms, f0: null, confidence, voiced: false, hfRatio };
    }

    // 防止倍週期降八度誤判（octave-halving）：優先選取第一個達到峰值 92% 以上的局部極大值作為真正基頻
    const firstPeakThreshold = Math.max(0.72, bestCorr * 0.92);
    let chosenLag = bestLag;
    for (let lag = minLag + 1; lag < maxLag; lag++) {
      if (
        corr[lag] >= firstPeakThreshold &&
        corr[lag] >= corr[lag - 1] &&
        corr[lag] >= corr[lag + 1]
      ) {
        chosenLag = lag;
        break;
      }
    }

    // 拋物線內插細化 lag 精度
    let refinedLag = chosenLag;
    if (chosenLag > minLag && chosenLag < maxLag) {
      const y0 = corr[chosenLag - 1];
      const y1 = corr[chosenLag];
      const y2 = corr[chosenLag + 1];
      const denom = y0 - 2 * y1 + y2;
      if (Math.abs(denom) > 1e-9) {
        const shift = (0.5 * (y0 - y2)) / denom;
        if (Math.abs(shift) <= 0.5) {
          refinedLag = chosenLag + shift;
        }
      }
    }

    const f0 = Math.round((effectiveRate / refinedLag) * 10) / 10;
    if (!Number.isFinite(f0) || f0 < 75 || f0 > 420) {
      return { rms, f0: null, confidence: 0, voiced: false, hfRatio };
    }

    return { rms, f0, confidence, voiced: true, hfRatio };
  }

  /**
   * 將瀏覽器 AudioContext 取樣率（常見 44.1kHz / 48kHz）線性降採樣為 16kHz PCM16
   */
  function downsampleFloat32ToInt16(float32Samples, inputSampleRate, targetSampleRate) {
    const srcRate =
      typeof inputSampleRate === 'number' && Number.isFinite(inputSampleRate) && inputSampleRate > 0
        ? inputSampleRate
        : 48000;
    const dstRate =
      typeof targetSampleRate === 'number' &&
      Number.isFinite(targetSampleRate) &&
      targetSampleRate > 0
        ? targetSampleRate
        : 16000;

    if (!float32Samples || float32Samples.length === 0) {
      return new Int16Array(0);
    }

    if (srcRate <= dstRate) {
      const out = new Int16Array(float32Samples.length);
      for (let i = 0; i < float32Samples.length; i++) {
        const clamped = Math.max(-1, Math.min(1, float32Samples[i] || 0));
        out[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
      }
      return out;
    }

    const ratio = srcRate / dstRate;
    const outLength = Math.max(1, Math.floor(float32Samples.length / ratio));
    const result = new Int16Array(outLength);

    for (let i = 0; i < outLength; i++) {
      const start = Math.floor(i * ratio);
      const end = Math.min(float32Samples.length, Math.floor((i + 1) * ratio));
      let acc = 0;
      let count = 0;
      for (let j = start; j < end; j++) {
        const val = float32Samples[j];
        if (Number.isFinite(val)) {
          acc += val;
          count += 1;
        }
      }
      const avg = count > 0 ? acc / count : 0;
      const clamped = Math.max(-1, Math.min(1, avg));
      result[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    }

    return result;
  }

  /**
   * 正規化 Deepgram Nova-3 Streaming JSON 為統一 CaptionFrame
   */
  function parseDeepgramPayload(rawData) {
    let data = rawData;
    if (typeof rawData === 'string') {
      try {
        data = JSON.parse(rawData);
      } catch {
        return null;
      }
    }
    if (!data || typeof data !== 'object') return null;

    if (data.type === 'UtteranceEnd') {
      return {
        mode: 'asr',
        engine: 'deepgram',
        type: 'utterance_end',
        text: '',
        words: [],
        isFinal: true,
        isChunkFinal: true,
        speechFinal: true,
        receivedAtMs: Date.now(),
      };
    }

    const alt = data.channel && Array.isArray(data.channel.alternatives)
      ? data.channel.alternatives[0]
      : null;
    if (!alt || typeof alt.transcript !== 'string') return null;

    const text = alt.transcript.trim();
    if (!text) return null;

    const words = Array.isArray(alt.words)
      ? alt.words
          .filter((w) => w && typeof w.word === 'string')
          .map((w) => ({
            word: String(w.punctuated_word || w.word),
            start: typeof w.start === 'number' && Number.isFinite(w.start) ? w.start : 0,
            end: typeof w.end === 'number' && Number.isFinite(w.end) ? w.end : 0,
            confidence:
              typeof w.confidence === 'number' && Number.isFinite(w.confidence) ? w.confidence : 1,
          }))
      : [];

    const isChunkFinal = Boolean(data.is_final);
    const speechFinal = Boolean(data.speech_final);

    return {
      mode: 'asr',
      engine: 'deepgram',
      type: 'transcript',
      text,
      words,
      isFinal: isChunkFinal || speechFinal,
      isChunkFinal,
      speechFinal,
      receivedAtMs: Date.now(),
    };
  }

  function buildDeepgramWsUrl(options) {
    const language = (options && options.language) || 'zh-TW';
    const model = (options && options.model) || 'nova-3';
    const sampleRate = (options && options.sampleRate) || 16000;
    const params = new URLSearchParams({
      model,
      language,
      encoding: 'linear16',
      sample_rate: String(sampleRate),
      channels: '1',
      interim_results: 'true',
      punctuate: 'true',
      smart_format: 'true',
      endpointing: '250',
      utterance_end_ms: '1000',
    });
    return `wss://api.deepgram.com/v1/listen?${params.toString()}`;
  }

  /**
   * 雲端串流引擎：Deepgram Nova-3 WebSocket Adapter（BYOK，不硬編碼金鑰）
   */
  function createDeepgramAdapter(options) {
    const apiKey = options && typeof options.apiKey === 'string' ? options.apiKey.trim() : '';
    const onCaption = (options && options.onCaption) || function () {};
    const onStatus = (options && options.onStatus) || function () {};
    const WebSocketCtor = (options && options.WebSocketCtor) || globalScope.WebSocket;

    let ws = null;
    let isReady = false;
    let closedByUser = false;

    return {
      engine: 'deepgram',
      start() {
        if (!apiKey) {
          onStatus({
            ok: false,
            code: 'MISSING_API_KEY',
            message: '尚未設定 Deepgram API Key（僅存本機 storage）',
          });
          return false;
        }
        if (typeof WebSocketCtor !== 'function') {
          onStatus({ ok: false, code: 'WS_UNSUPPORTED', message: '環境不支援 WebSocket' });
          return false;
        }
        closedByUser = false;
        const url = buildDeepgramWsUrl(options);
        try {
          ws = new WebSocketCtor(url, ['token', apiKey]);
        } catch (err) {
          onStatus({
            ok: false,
            code: 'WS_INIT_FAILED',
            message: err && err.message ? err.message : 'WebSocket 初始化失敗',
          });
          return false;
        }

        ws.onopen = () => {
          isReady = true;
          onStatus({ ok: true, code: 'ASR_CONNECTED', engine: 'deepgram' });
        };
        ws.onmessage = (evt) => {
          const frame = parseDeepgramPayload(evt && evt.data);
          if (frame) onCaption(frame);
        };
        ws.onerror = () => {
          isReady = false;
          onStatus({ ok: false, code: 'WS_ERROR', message: 'Deepgram 連線發生錯誤' });
        };
        ws.onclose = () => {
          isReady = false;
          if (!closedByUser) {
            onStatus({ ok: false, code: 'WS_CLOSED', message: 'Deepgram 連線已中斷' });
          }
        };
        return true;
      },
      pushPcm16(int16Buffer) {
        if (!ws || !isReady || ws.readyState !== 1) return false;
        if (!int16Buffer || int16Buffer.byteLength === 0) return false;
        try {
          ws.send(int16Buffer.buffer);
          return true;
        } catch {
          return false;
        }
      },
      stop() {
        closedByUser = true;
        isReady = false;
        if (ws) {
          try {
            if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'CloseStream' }));
          } catch {
            // ignore
          }
          try {
            ws.close();
          } catch {
            // ignore
          }
          ws = null;
        }
      },
    };
  }

  /**
   * 本地備援引擎：Whisper WebGPU / WASM Chunked Adapter 骨架（Phase 2 掛載模型推論器）
   */
  function createLocalWhisperAdapter(options) {
    const onCaption = (options && options.onCaption) || function () {};
    const onStatus = (options && options.onStatus) || function () {};
    const transcribeFn = options && typeof options.transcribeFn === 'function' ? options.transcribeFn : null;
    const sampleRate = (options && options.sampleRate) || 16000;
    const chunkSeconds = Math.max(1, (options && options.chunkSeconds) || 2.5);
    const maxChunkSamples = Math.floor(sampleRate * chunkSeconds);

    let chunks = [];
    let totalSamples = 0;
    let active = false;
    let busy = false;

    async function flushChunk() {
      if (busy || totalSamples === 0 || !transcribeFn) return;
      busy = true;
      const merged = new Int16Array(totalSamples);
      let offset = 0;
      for (let i = 0; i < chunks.length; i++) {
        merged.set(chunks[i], offset);
        offset += chunks[i].length;
      }
      chunks = [];
      totalSamples = 0;

      try {
        const res = await transcribeFn(merged);
        if (res && typeof res.text === 'string' && res.text.trim()) {
          onCaption({
            mode: 'asr',
            engine: 'local-whisper',
            text: res.text.trim(),
            words: Array.isArray(res.words) ? res.words : [],
            isFinal: true,
            receivedAtMs: Date.now(),
          });
        }
      } catch (err) {
        onStatus({
          ok: false,
          code: 'WHISPER_INFER_ERROR',
          message: err && err.message ? err.message : '本地 Whisper 推論失敗',
        });
      } finally {
        busy = false;
      }
    }

    return {
      engine: 'local-whisper',
      start() {
        active = true;
        chunks = [];
        totalSamples = 0;
        if (!transcribeFn) {
          onStatus({
            ok: false,
            code: 'WHISPER_MODEL_NOT_LOADED',
            message: '本地 Whisper 模型尚未載入（Phase 1 僅驗證不靜音音訊擷取，Phase 2 掛載 WebGPU/WASM 模型）',
          });
          return false;
        }
        onStatus({ ok: true, code: 'ASR_CONNECTED', engine: 'local-whisper' });
        return true;
      },
      pushPcm16(int16Buffer, rms) {
        if (!active || !transcribeFn || !int16Buffer || int16Buffer.length === 0) return false;
        // VAD 靜音過濾：避免把純靜音送進 Whisper 產生幻覺字幕
        if (typeof rms === 'number' && rms < 0.012) return false;
        chunks.push(int16Buffer);
        totalSamples += int16Buffer.length;
        if (totalSamples >= maxChunkSamples) {
          void flushChunk();
        }
        return true;
      },
      stop() {
        active = false;
        chunks = [];
        totalSamples = 0;
      },
    };
  }

  /**
   * 雙引擎工廠：auto 模式優先 Deepgram（若有 Key），否則退回 Local Whisper 骨架
   */
  function createAsrAdapter(options) {
    const mode = (options && options.engine) || 'auto';
    const hasKey = Boolean(options && typeof options.apiKey === 'string' && options.apiKey.trim());
    if (mode === 'deepgram' || (mode === 'auto' && hasKey)) {
      return createDeepgramAdapter(options);
    }
    return createLocalWhisperAdapter(options);
  }

  const api = {
    computeRms,
    estimateRealtimeProsodyFrame,
    downsampleFloat32ToInt16,
    parseDeepgramPayload,
    buildDeepgramWsUrl,
    createDeepgramAdapter,
    createLocalWhisperAdapter,
    createAsrAdapter,
  };

  globalScope.ShysAsrAdapter = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
