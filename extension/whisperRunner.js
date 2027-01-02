import { env, pipeline } from '@huggingface/transformers';

// MV3 Offscreen 環境配置：本地 WASM 路徑＋單執行緒避免 SharedArrayBuffer 錯誤
env.allowRemoteModels = true;
env.allowLocalModels = false;
if (env.backends?.onnx?.wasm) {
  env.backends.onnx.wasm.wasmPaths = chrome.runtime.getURL('vendor/');
  env.backends.onnx.wasm.numThreads = 1;
}

const MODEL_ID = 'onnx-community/whisper-tiny';
const HALLUCINATION_PATTERNS = [
  /謝謝觀看/i,
  /感謝收看/i,
  /字幕由/i,
  /請不吝點讚/i,
  /訂閱.*頻道/i,
  /^thank you for watching\.?$/i,
  /^thanks for watching\.?$/i,
  /^you$/i,
];

let transcriberPromise = null;
let loadedDevice = 'wasm';

function isHallucination(text) {
  const clean = text.trim();
  if (!clean || clean.length < 1) return true;
  return HALLUCINATION_PATTERNS.some((re) => re.test(clean));
}

async function ensureReady(onProgress) {
  if (!transcriberPromise) {
    loadedDevice = typeof navigator !== 'undefined' && navigator.gpu ? 'webgpu' : 'wasm';
    transcriberPromise = pipeline('automatic-speech-recognition', MODEL_ID, {
      device: loadedDevice,
      dtype: loadedDevice === 'webgpu'
        ? { encoder_model: 'fp32', decoder_model_merged: 'q4' }
        : 'q8',
      progress_callback: (info) => {
        if (typeof onProgress === 'function' && info) {
          const pct = typeof info.progress === 'number' ? Math.round(info.progress) : null;
          onProgress({
            status: info.status || 'loading',
            file: info.file || '',
            progress: pct,
            device: loadedDevice,
          });
        }
      },
    }).catch(async (err) => {
      // WebGPU 失敗時自動降級至 WASM，絕不讓外掛崩潰
      if (loadedDevice === 'webgpu') {
        loadedDevice = 'wasm';
        return pipeline('automatic-speech-recognition', MODEL_ID, {
          device: 'wasm',
          dtype: 'q8',
          progress_callback: (info) => {
            if (typeof onProgress === 'function' && info) {
              const pct = typeof info.progress === 'number' ? Math.round(info.progress) : null;
              onProgress({
                status: info.status || 'loading',
                file: info.file || '',
                progress: pct,
                device: 'wasm',
              });
            }
          },
        });
      }
      transcriberPromise = null;
      throw err;
    });
  }
  return transcriberPromise;
}

async function transcribeInt16(int16Pcm, onProgress) {
  const transcriber = await ensureReady(onProgress);
  const float32 = new Float32Array(int16Pcm.length);
  for (let i = 0; i < int16Pcm.length; i++) {
    float32[i] = int16Pcm[i] / 32768;
  }
  const output = await transcriber(float32, {
    language: 'chinese',
    task: 'transcribe',
    return_timestamps: false,
  });
  const rawText = output && typeof output.text === 'string' ? output.text.trim() : '';
  if (isHallucination(rawText)) {
    return { text: '', words: [] };
  }
  return { text: rawText, words: [] };
}

globalThis.ShysWhisperRunner = {
  ensureReady,
  transcribeInt16,
  getDevice: () => loadedDevice,
};

// --- AI 環境音效分類器（Audio Spectrogram Transformer / AudioSet 527 類，共用本地 ONNX WASM Runtime）---
const SFX_MODEL_ID = 'Xenova/ast-finetuned-audioset-10-10-0.4593';
let sfxClassifierPromise = null;
let sfxDevice = 'wasm';
let sfxStatus = 'idle'; // 'idle' | 'loading' | 'ready' | 'error'

async function ensureSfxReady(onProgress) {
  if (!sfxClassifierPromise) {
    sfxStatus = 'loading';
    sfxDevice = typeof navigator !== 'undefined' && navigator.gpu ? 'webgpu' : 'wasm';
    sfxClassifierPromise = pipeline('audio-classification', SFX_MODEL_ID, {
      device: sfxDevice,
      dtype: 'q8',
      progress_callback: (info) => {
        if (typeof onProgress === 'function' && info) {
          const pct = typeof info.progress === 'number' ? Math.round(info.progress) : null;
          onProgress({
            status: info.status || 'loading',
            file: info.file || '',
            progress: pct,
            device: sfxDevice,
          });
        }
      },
    })
      .then((clf) => {
        sfxStatus = 'ready';
        return clf;
      })
      .catch(async (err) => {
        if (sfxDevice === 'webgpu') {
          sfxDevice = 'wasm';
          return pipeline('audio-classification', SFX_MODEL_ID, {
            device: 'wasm',
            dtype: 'q8',
          }).then((clf) => {
            sfxStatus = 'ready';
            return clf;
          });
        }
        sfxStatus = 'error';
        sfxClassifierPromise = null;
        throw err;
      });
  }
  return sfxClassifierPromise;
}

async function classifyFloat32(float32At16k, topK = 6) {
  const clf = await ensureSfxReady();
  const output = await clf(float32At16k, { topk: topK });
  return Array.isArray(output) ? output : [];
}

globalThis.ShysSoundEventRunner = {
  ensureReady: ensureSfxReady,
  classifyFloat32,
  getDevice: () => sfxDevice,
  getStatus: () => sfxStatus,
};
