import { describe, expect, it, vi } from 'vitest';
import '../../extension/asrAdapter.js';

const AsrAdapter = (
  globalThis as unknown as {
    ShysAsrAdapter: {
      computeRms: (samples: Float32Array) => number;
      downsampleFloat32ToInt16: (
        samples: Float32Array,
        inputSampleRate: number,
        targetSampleRate: number
      ) => Int16Array;
      parseDeepgramPayload: (raw: unknown) => {
        mode: 'asr';
        engine: string;
        text: string;
        words: Array<{ word: string; start: number; end: number; confidence: number }>;
        isFinal: boolean;
      } | null;
      buildDeepgramWsUrl: (opts?: {
        language?: string;
        model?: string;
        sampleRate?: number;
      }) => string;
      createAsrAdapter: (opts: {
        engine?: 'auto' | 'deepgram' | 'local-whisper';
        apiKey?: string;
        WebSocketCtor?: unknown;
        transcribeFn?: (pcm: Int16Array) => Promise<{ text: string; words?: unknown[] }>;
        onCaption?: (frame: unknown) => void;
        onStatus?: (status: {
          ok: boolean;
          code: string;
          engine?: string;
          message?: string;
        }) => void;
      }) => {
        engine: string;
        start: () => boolean;
        pushPcm16: (pcm: Int16Array, rms?: number) => boolean;
        stop: () => void;
      };
    };
  }
).ShysAsrAdapter;

describe('Extension Phase 1: ShysAsrAdapter (Deepgram + Local Whisper fallback)', () => {
  it('computes RMS and downsamples 48kHz Float32 audio to 16kHz PCM16 safely', () => {
    expect(AsrAdapter.computeRms(new Float32Array(0))).toBe(0);
    const wave = new Float32Array([0.5, -0.5, 0.5, -0.5, 0.5, -0.5]);
    expect(AsrAdapter.computeRms(wave)).toBeCloseTo(0.5, 4);

    const pcm = AsrAdapter.downsampleFloat32ToInt16(wave, 48000, 16000);
    expect(pcm).toBeInstanceOf(Int16Array);
    expect(pcm.length).toBe(2); // 6 / (48000/16000) = 2
  });

  it('parses Deepgram Nova-3 streaming payloads with Traditional Chinese words and timestamps', () => {
    expect(AsrAdapter.parseDeepgramPayload('not-json')).toBeNull();
    expect(
      AsrAdapter.parseDeepgramPayload({ channel: { alternatives: [{ transcript: '   ' }] } })
    ).toBeNull();

    const parsed = AsrAdapter.parseDeepgramPayload(
      JSON.stringify({
        is_final: true,
        channel: {
          alternatives: [
            {
              transcript: '我真的不想',
              words: [
                { word: '我', punctuated_word: '我', start: 0.1, end: 0.25, confidence: 0.99 },
                { word: '真的', punctuated_word: '真的', start: 0.26, end: 0.55, confidence: 0.97 },
              ],
            },
          ],
        },
      })
    );

    expect(parsed).not.toBeNull();
    expect(parsed?.mode).toBe('asr');
    expect(parsed?.engine).toBe('deepgram');
    expect(parsed?.isFinal).toBe(true);
    expect(parsed?.words).toHaveLength(2);
    expect(parsed?.words[1].start).toBe(0.26);

    const url = AsrAdapter.buildDeepgramWsUrl({
      language: 'zh-TW',
      model: 'nova-3',
      sampleRate: 16000,
    });
    expect(url).toContain('wss://api.deepgram.com/v1/listen');
    expect(url).toContain('language=zh-TW');
    expect(url).toContain('model=nova-3');
  });

  it('selects Deepgram in auto mode when apiKey is set and falls back safely on errors', () => {
    const statuses: Array<{ ok: boolean; code: string }> = [];
    const captions: unknown[] = [];
    const sentBuffers: unknown[] = [];

    class MockWs {
      readyState = 1;
      onopen: (() => void) | null = null;
      onmessage: ((e: { data: string }) => void) | null = null;
      onerror: (() => void) | null = null;
      onclose: (() => void) | null = null;
      constructor(_url: string, _protocols?: string[]) {
        setTimeout(() => this.onopen?.(), 0);
      }
      send(data: unknown) {
        sentBuffers.push(data);
      }
      close() {
        this.readyState = 3;
      }
    }

    const adapter = AsrAdapter.createAsrAdapter({
      engine: 'auto',
      apiKey: 'test-key-only',
      WebSocketCtor: MockWs,
      onCaption: (f) => captions.push(f),
      onStatus: (s) => statuses.push(s),
    });

    expect(adapter.engine).toBe('deepgram');
    expect(adapter.start()).toBe(true);
    adapter.stop();

    // Missing API key reports non-crashing status
    const missingStatuses: Array<{ ok: boolean; code: string }> = [];
    const noKey = AsrAdapter.createAsrAdapter({
      engine: 'deepgram',
      apiKey: '',
      onStatus: (s) => missingStatuses.push(s),
    });
    expect(noKey.start()).toBe(false);
    expect(missingStatuses[0].code).toBe('MISSING_API_KEY');
  });

  it('falls back to LocalWhisperAdapter when no API key is given and gates silence via VAD', async () => {
    const statuses: Array<{ ok: boolean; code: string }> = [];
    const noModel = AsrAdapter.createAsrAdapter({
      engine: 'auto',
      apiKey: '',
      onStatus: (s) => statuses.push(s),
    });
    expect(noModel.engine).toBe('local-whisper');
    expect(noModel.start()).toBe(false);
    expect(statuses[0].code).toBe('WHISPER_MODEL_NOT_LOADED');

    const captions: Array<{ text: string; engine: string }> = [];
    const transcribeFn = vi.fn().mockResolvedValue({ text: '測試本地辨識' });
    const withModel = AsrAdapter.createAsrAdapter({
      engine: 'local-whisper',
      transcribeFn,
      onCaption: (f) => captions.push(f as { text: string; engine: string }),
    });
    expect(withModel.start()).toBe(true);

    const silentFrame = new Int16Array(16000);
    expect(withModel.pushPcm16(silentFrame, 0.002)).toBe(false); // filtered by VAD

    const voicedChunk = new Int16Array(40000); // 2.5s @ 16kHz -> triggers flush
    expect(withModel.pushPcm16(voicedChunk, 0.08)).toBe(true);
    await Promise.resolve();

    expect(transcribeFn).toHaveBeenCalledTimes(1);
    expect(captions[0]).toMatchObject({ text: '測試本地辨識', engine: 'local-whisper' });
    withModel.stop();
  });
});
