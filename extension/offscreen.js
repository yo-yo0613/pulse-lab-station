(() => {
  'use strict';

  let activeStream = null;
  let audioCtx = null;
  let sourceNode = null;
  let workletNode = null;
  let scriptNode = null;
  let silentGainNode = null;
  let asrAdapter = null;
  let activeTabId = null;
  let activeGenerationId = 0;
  let lastAcousticSentAt = 0;

  function sendRuntimeMsg(payload) {
    try {
      chrome.runtime.sendMessage(payload).catch(() => {});
    } catch {
      // ignore closed port
    }
  }

  async function waitForWhisperRunner(timeoutMs = 2500) {
    const start = Date.now();
    while (!globalThis.ShysWhisperRunner && Date.now() - start < timeoutMs) {
      await new Promise((r) => setTimeout(r, 50));
    }
    return globalThis.ShysWhisperRunner || null;
  }

  async function cleanupCapture() {
    if (asrAdapter) {
      try {
        asrAdapter.stop();
      } catch {
        // ignore
      }
      asrAdapter = null;
    }
    if (workletNode) {
      try {
        workletNode.port.onmessage = null;
        workletNode.disconnect();
      } catch {
        // ignore
      }
      workletNode = null;
    }
    if (scriptNode) {
      try {
        scriptNode.onaudioprocess = null;
        scriptNode.disconnect();
      } catch {
        // ignore
      }
      scriptNode = null;
    }
    if (silentGainNode) {
      try {
        silentGainNode.disconnect();
      } catch {
        // ignore
      }
      silentGainNode = null;
    }
    if (sourceNode) {
      try {
        sourceNode.disconnect();
      } catch {
        // ignore
      }
      sourceNode = null;
    }
    if (activeStream) {
      activeStream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      activeStream = null;
    }
    if (audioCtx && audioCtx.state !== 'closed') {
      try {
        await audioCtx.close();
      } catch {
        // ignore
      }
    }
    audioCtx = null;
    activeTabId = null;
  }

  function handleAudioSamples(float32Samples, sampleRate) {
    const AdapterApi = globalThis.ShysAsrAdapter;
    if (!AdapterApi) return;

    const now = performance.now();
    let rms = 0;
    if (now - lastAcousticSentAt >= 33) {
      lastAcousticSentAt = now;
      const prosody =
        typeof AdapterApi.estimateRealtimeProsodyFrame === 'function'
          ? AdapterApi.estimateRealtimeProsodyFrame(float32Samples, sampleRate)
          : { rms: AdapterApi.computeRms(float32Samples), f0: null, confidence: 0, voiced: false, hfRatio: 0 };
      rms = prosody.rms;
      sendRuntimeMsg({
        type: 'SHYS_ASR_ACOUSTIC',
        tabId: activeTabId,
        generationId: activeGenerationId,
        rms: prosody.rms,
        hfRatio: prosody.hfRatio,
        f0: prosody.f0,
        confidence: prosody.confidence,
        voiced: prosody.voiced,
        timestampMs: Date.now(),
      });
    } else {
      rms = AdapterApi.computeRms(float32Samples);
    }

    if (asrAdapter) {
      const pcm16 = AdapterApi.downsampleFloat32ToInt16(float32Samples, sampleRate, 16000);
      asrAdapter.pushPcm16(pcm16, rms);
    }
  }

  async function startCapture({ tabId, streamId, asrConfig, generationId }) {
    await cleanupCapture();
    activeTabId = tabId;
    const captureGenId =
      typeof generationId === 'number' && Number.isFinite(generationId) && generationId > 0
        ? generationId
        : activeGenerationId + 1;
    activeGenerationId = captureGenId;

    try {
      activeStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          mandatory: {
            chromeMediaSource: 'tab',
            chromeMediaSourceId: streamId,
          },
        },
        video: false,
      });

      const Ctx = window.AudioContext || window.webkitAudioContext;
      audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume();
      }

      sourceNode = audioCtx.createMediaStreamSource(activeStream);

      // 核心紅線：立即將擷取的分頁音訊直通回 destination，確保 YouTube 絕對不靜音
      sourceNode.connect(audioCtx.destination);

      const streamStartEpochMs = Date.now();
      const cfg = asrConfig || {};
      const hasDeepgramKey = Boolean(typeof cfg.apiKey === 'string' && cfg.apiKey.trim());
      const useLocalWhisper =
        cfg.engine === 'local-whisper' || ((cfg.engine || 'auto') === 'auto' && !hasDeepgramKey);

      let transcribeFn = null;
      if (useLocalWhisper) {
        const runner = await waitForWhisperRunner();
        if (runner) {
          sendRuntimeMsg({
            type: 'SHYS_ASR_STATUS',
            tabId: activeTabId,
            status: {
              ok: true,
              code: 'WHISPER_LOADING',
              engine: 'local-whisper',
              message: '本地 Whisper 模型載入中（首次約需 15～40 秒下載快取）…',
            },
          });
          // 背景預熱模型，不阻塞聲音直通播放
          void runner
            .ensureReady((prog) => {
              const pctText = typeof prog.progress === 'number' ? ` ${prog.progress}%` : '';
              sendRuntimeMsg({
                type: 'SHYS_ASR_STATUS',
                tabId: activeTabId,
                status: {
                  ok: true,
                  code: 'WHISPER_LOADING',
                  engine: 'local-whisper',
                  message: `載入 Whisper (${prog.device})${pctText}…`,
                },
              });
            })
            .then(() => {
              sendRuntimeMsg({
                type: 'SHYS_ASR_STATUS',
                tabId: activeTabId,
                status: {
                  ok: true,
                  code: 'ASR_CONNECTED',
                  engine: 'local-whisper',
                  message: `本地 Whisper 就緒（${runner.getDevice()}）`,
                },
              });
            })
            .catch((err) => {
              sendRuntimeMsg({
                type: 'SHYS_ASR_STATUS',
                tabId: activeTabId,
                status: {
                  ok: false,
                  code: 'WHISPER_LOAD_FAILED',
                  message: err && err.message ? err.message : '本地 Whisper 載入失敗',
                },
              });
            });

          transcribeFn = (pcm16) => runner.transcribeInt16(pcm16);
        }
      }

      if (globalThis.ShysAsrAdapter) {
        asrAdapter = globalThis.ShysAsrAdapter.createAsrAdapter({
          ...cfg,
          sampleRate: 16000,
          chunkSeconds: 2.5,
          transcribeFn,
          onCaption: (frame) => {
            if (captureGenId !== activeGenerationId) return;
            sendRuntimeMsg({
              type: 'SHYS_ASR_CAPTION',
              tabId: activeTabId,
              generationId: captureGenId,
              frame: { ...frame, generationId: captureGenId },
            });
          },
          onStatus: (status) => {
            if (captureGenId !== activeGenerationId) return;
            sendRuntimeMsg({
              type: 'SHYS_ASR_STATUS',
              tabId: activeTabId,
              generationId: captureGenId,
              status: { ...status, generationId: captureGenId },
            });
          },
        });
        asrAdapter.start();
      }

      // 優先使用 AudioWorklet 擷取音訊幀；不支援時降級為 ScriptProcessorNode
      if (audioCtx.audioWorklet) {
        try {
          await audioCtx.audioWorklet.addModule(chrome.runtime.getURL('pcmWorkletProcessor.js'));
          workletNode = new AudioWorkletNode(audioCtx, 'shys-pcm-processor');
          workletNode.port.onmessage = (evt) => {
            if (evt.data) {
              handleAudioSamples(evt.data, audioCtx ? audioCtx.sampleRate : 48000);
            }
          };
          sourceNode.connect(workletNode);
        } catch {
          workletNode = null;
        }
      }

      if (!workletNode) {
        scriptNode = audioCtx.createScriptProcessor(2048, 1, 1);
        scriptNode.onaudioprocess = (evt) => {
          const ch0 = evt.inputBuffer.getChannelData(0);
          handleAudioSamples(ch0, audioCtx ? audioCtx.sampleRate : 48000);
        };
        sourceNode.connect(scriptNode);
        silentGainNode = audioCtx.createGain();
        silentGainNode.gain.value = 0;
        scriptNode.connect(silentGainNode);
        silentGainNode.connect(audioCtx.destination);
      }

      sendRuntimeMsg({
        type: 'SHYS_ASR_STATUS',
        tabId: activeTabId,
        generationId: captureGenId,
        status: {
          ok: true,
          code: 'CAPTURE_ACTIVE',
          unmutedPlayback: true,
          streamStartEpochMs,
          generationId: captureGenId,
          engine: asrAdapter ? asrAdapter.engine : 'none',
        },
      });
    } catch (err) {
      await cleanupCapture();
      sendRuntimeMsg({
        type: 'SHYS_ASR_STATUS',
        tabId,
        status: {
          ok: false,
          code: 'CAPTURE_FAILED',
          message: err && err.message ? err.message : 'tabCapture 啟動失敗',
        },
      });
    }
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || typeof msg.type !== 'string') return;
    if (msg.type === 'SHYS_OFFSCREEN_GET_STATE') {
      sendResponse({
        activeTabId,
        isCapturing: Boolean(activeStream),
      });
      return;
    }
    if (msg.type === 'SHYS_OFFSCREEN_START_CAPTURE') {
      void startCapture(msg).then(() => sendResponse({ ok: true }));
      return true;
    }
    if (msg.type === 'SHYS_OFFSCREEN_STOP_CAPTURE') {
      void cleanupCapture().then(() => {
        sendRuntimeMsg({
          type: 'SHYS_ASR_STATUS',
          tabId: msg.tabId ?? null,
          status: { ok: true, code: 'CAPTURE_STOPPED' },
        });
        sendResponse({ ok: true });
      });
      return true;
    }
  });
})();
