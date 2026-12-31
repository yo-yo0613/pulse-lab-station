import { describe, expect, it, vi } from 'vitest';
import {
  computeCharAdvancePx,
  computeNoOverlapAdvancePx,
  measureTextVisualUnits,
} from '../../src/shared/subtitleRules';
import '../../extension/acousticSync.js';
import '../../extension/matsCaptionCore.js';
import '../../extension/service_worker.js';

interface StreamControllerMetrics {
  totalPagesDisplayed: number;
  coalescedPages: number;
  droppedStalePages: number;
  stalePacketsDropped: number;
  lateValidPackets: number;
  videoBufferingMs: number;
  asrLatencyAvgMs: number;
  asrLatencyP95Ms: number;
  lookaheadAvgMs: number;
  lookaheadP95Ms: number;
}

interface StreamController {
  ingest: (
    frame: {
      text: string;
      words?: Array<{ word: string; start: number; end: number }>;
      isFinal?: boolean;
      speechFinal?: boolean;
      type?: string;
      receivedAtMs?: number;
      generationId?: number;
    },
    opts?: { segThSec?: number; streamStartEpochMs?: number | null }
  ) => {
    kind: 'noop' | 'grow' | 'replace' | 'clear';
    text: string;
    words: Array<{ word: string; start: number; end: number }>;
    preservedPrefixLen: number;
    utteranceEnded: boolean;
    queuedCount: number;
  };
  tick: (nowMs: number) => {
    kind: 'noop' | 'replace' | 'clear';
    text: string;
    words: Array<{ word: string; start: number; end: number }>;
    preservedPrefixLen: number;
    utteranceEnded: boolean;
    queuedCount: number;
  };
  setPlaybackState: (state: {
    paused?: boolean;
    buffering?: boolean;
    playbackRate?: number;
    nowMs?: number;
  }) => void;
  setGenerationId: (genId: number) => void;
  bumpGeneration: (reason?: string) => number;
  getGenerationId: () => number;
  getMetrics: () => StreamControllerMetrics;
  reset: () => void;
}

const AcousticSync = (
  globalThis as unknown as {
    ShysAcousticSync: {
      paginateTextToPages: (
        text: string,
        words?: Array<{ word: string; start: number; end: number }>,
        options?: { maxPageUnits?: number; segThSec?: number }
      ) => Array<{ text: string; words: Array<{ word: string; start: number; end: number }> }>;
      createSubtitleStreamController?: (options?: {
        maxPageUnits?: number;
        lookaheadMs?: number;
        silenceClearMs?: number;
        maxQueueSize?: number;
        hardQueueLimit?: number;
      }) => StreamController;
      mergeAsrCharStates: (
        prevStates: Array<Record<string, unknown>>,
        nextPlan: Array<Record<string, unknown>>,
        preservedPrefixLen: number,
        nowMs: number,
        isFinalFrame: boolean
      ) => Array<Record<string, unknown>>;
    };
  }
).ShysAcousticSync;

const ServiceWorkerMod = (
  globalThis as unknown as {
    ShysServiceWorker: {
      createCaptureController: (chromeApi: Record<string, unknown>) => {
        startCaptureForTab: (
          tabId: number,
          asrConfig?: Record<string, unknown>,
          preAcquiredStreamId?: string
        ) => Promise<{ ok: boolean; tabId?: number; generationId?: number }>;
        stopCaptureForTab: (tabId?: number) => Promise<void>;
        getGenerationId?: () => number;
      };
    };
  }
).ShysServiceWorker;

describe('TDD (v1.3.4): Differentiated CJK/English Typography & Shared Width', () => {
  it('1. renders Latin letters with proportional width and tight kerning, while keeping inter-word space clearly wider than intra-word kerning and CJK unchanged', () => {
    const fontSize = 48;
    const letterGap = 6;

    // CJK must stay identical to legacy computeNoOverlapAdvancePx
    const cjkAdv = computeCharAdvancePx('中', fontSize, 1.0, 'none', letterGap, true);
    const legacyCjkAdv = computeNoOverlapAdvancePx(fontSize, 1.0, 'none', letterGap, true);
    expect(cjkAdv).toBe(legacyCjkAdv);

    // Latin 'a' and 'i' must be significantly narrower than full-width CJK square (48 + 6 = 54)
    const latinA = computeCharAdvancePx('a', fontSize, 1.0, 'none', letterGap, true);
    const latinI = computeCharAdvancePx('i', fontSize, 1.0, 'none', letterGap, true);
    const spaceAdv = computeCharAdvancePx(' ', fontSize, 1.0, 'none', letterGap, true);

    expect(latinA).toBeLessThan(cjkAdv * 0.7);
    expect(latinI).toBeLessThan(latinA);
    // Space width must be clearly visible (>= 0.42 * fontSize) and wider than the intra-word gap (~1.2px)
    expect(spaceAdv).toBeGreaterThanOrEqual(fontSize * 0.42);

    // Actual measured canvas glyph width is respected when provided
    const measuredW = computeCharAdvancePx('W', fontSize, 1.0, 'none', letterGap, true, 40);
    const measuredI = computeCharAdvancePx('i', fontSize, 1.0, 'none', letterGap, true, 12);
    expect(measuredW).toBeGreaterThan(measuredI + 20);

    // Shared visual units align with CJK = 1.0 and Latin < 0.75
    expect(measureTextVisualUnits('中文')).toBe(2);
    expect(measureTextVisualUnits('software')).toBeLessThan(5.5);
  });
});

describe('TDD (v1.3.4): Chinese Word Boundaries, English Phrase Glue & Legal Short Utterances', () => {
  it('2. protects Chinese multi-character words (工程師, 軟體) from being split mid-word across pages', () => {
    const text = '今天我們邀請到一位資深軟體工程師來分享';
    const pages = AcousticSync.paginateTextToPages(text, [], { maxPageUnits: 11.5 });

    expect(pages.length).toBeGreaterThanOrEqual(2);
    expect(pages.map((p) => p.text).join('')).toBe(text);
    // Must never orphan '師' or split '工程師' / '軟體'
    expect(pages.some((p) => p.text.includes('工程師'))).toBe(true);
    expect(pages.every((p) => p.text.trim() !== '師')).toBe(true);
  });

  it('3. protects English phrases (a software engineer, principal engineer) and prevents orphan modifier pages', () => {
    const text = 'The difference between a software engineer and a principal engineer';
    const pages = AcousticSync.paginateTextToPages(text, [], { maxPageUnits: 15.5 });

    expect(pages.map((p) => p.text).join(' ')).toBe(text);
    // "a software" must not be split from "engineer"
    expect(pages.some((p) => p.text.includes('software engineer'))).toBe(true);
    // "principal" must not be stranded as a lone orphan page
    expect(pages.every((p) => p.text.trim().toLowerCase() !== 'principal')).toBe(true);
    expect(pages.some((p) => p.text.includes('principal engineer'))).toBe(true);
  });

  it('4. preserves valid standalone short utterances (好, 對, Yes!, Wait.) without treating them as broken orphans', () => {
    for (const shortReply of ['好', '對', 'Yes!', 'Wait.']) {
      const pages = AcousticSync.paginateTextToPages(shortReply, [], { maxPageUnits: 11.5 });
      expect(pages).toHaveLength(1);
      expect(pages[0].text).toBe(shortReply.replace(/[!.。！？]+$/, ''));
    }
  });
});

describe('TDD (v1.3.4): Sequential Page Queue, Dynamic Hold, Backpressure, Lookahead & Generation ID', () => {
  it('5. plays multi-page ASR bursts sequentially (Page 1 -> Page 2 -> Page 3) instead of skipping to the last page', () => {
    expect(typeof AcousticSync.createSubtitleStreamController).toBe('function');
    const ctrl = AcousticSync.createSubtitleStreamController!({
      maxPageUnits: 12,
      lookaheadMs: 0,
      silenceClearMs: 3000,
    });

    const threePageSentence = '我們今天要討論第一個重點，接著分析第二個重點，最後確認第三個結論。';
    const r1 = ctrl.ingest({
      text: threePageSentence,
      isFinal: true,
      speechFinal: true,
      receivedAtMs: 1000,
      generationId: 1,
    });

    expect(r1.kind).toBe('replace');
    expect(r1.text).toContain('第一個重點');
    expect(r1.queuedCount).toBeGreaterThanOrEqual(2);

    // Page 1 (12 CJK chars) Dynamic Hold is 650 + 12 * 95 = 1790ms -> must still hold at 2600ms, then advance to Page 2 at 2850ms
    expect(ctrl.tick(2600).kind).toBe('noop');
    const r2 = ctrl.tick(2850);
    expect(r2.kind).toBe('replace');
    expect(r2.text).toContain('第二個重點');

    // Advance time past Page 2 dynamic hold (~1505ms) -> Page 3 appears last
    const r3 = ctrl.tick(4700);
    expect(r3.kind).toBe('replace');
    expect(r3.text).toContain('第三個結論');
  });

  it('6. scales Dynamic Hold by playbackRate and freezes timers during pause or video buffering', () => {
    const ctrl = AcousticSync.createSubtitleStreamController!({
      maxPageUnits: 10,
      lookaheadMs: 0,
      silenceClearMs: 2500,
    });

    ctrl.ingest({
      text: '第一頁完整內容在這裡，第二頁內容在後面。',
      isFinal: true,
      speechFinal: true,
      receivedAtMs: 1000,
      generationId: 1,
    });

    // Video starts buffering at 1400ms -> hold timer MUST freeze during buffering
    ctrl.setPlaybackState({ buffering: true, nowMs: 1400 });
    expect(ctrl.tick(3000).kind).toBe('noop');
    expect(ctrl.tick(4500).kind).toBe('noop');

    // Buffering ends at 5000ms -> videoBufferingMs recorded, page 2 only advances after remaining hold elapses
    ctrl.setPlaybackState({ buffering: false, nowMs: 5000 });
    expect(ctrl.getMetrics().videoBufferingMs).toBeGreaterThanOrEqual(3500);

    // Speed up to 2x playbackRate -> hold shrinks proportionally and Page 2 advances quickly
    ctrl.setPlaybackState({ playbackRate: 2.0, nowMs: 5000 });
    const afterSpeed = ctrl.tick(6200);
    expect(afterSpeed.kind).toBe('replace');
    expect(afterSpeed.text).toContain('第二頁');
  });

  it('7. handles Backpressure by coalescing and accelerating hold first, and records droppedStalePages if hard limit exceeded', () => {
    const ctrl = AcousticSync.createSubtitleStreamController!({
      maxPageUnits: 11.5,
      lookaheadMs: 0,
      maxQueueSize: 3,
      hardQueueLimit: 4,
    });

    const burst =
      '第一句話。第二句話。第三句話。第四句話。第五句話。第六句話。第七句話。第八句話。';
    ctrl.ingest({
      text: burst,
      isFinal: true,
      speechFinal: true,
      receivedAtMs: 1000,
      generationId: 1,
    });

    const metrics = ctrl.getMetrics();
    // Must coalesce short adjacent pages first (never silently drop without accounting)
    expect(metrics.coalescedPages + metrics.droppedStalePages).toBeGreaterThan(0);
    expect(metrics.coalescedPages).toBeGreaterThan(0);
  });

  it('8. Adaptive Lookahead holds incomplete phrase tail up to 150ms (0ms for terminal speechFinal) and compares 0/150/300ms deterministically', () => {
    const ctrl150 = AcousticSync.createSubtitleStreamController!({
      maxPageUnits: 15.5,
      lookaheadMs: 150,
    });

    // Incomplete trailing modifier "a software" arrives -> held briefly instead of flashing split phrase
    const held = ctrl150.ingest({
      text: 'a software',
      isFinal: false,
      speechFinal: false,
      receivedAtMs: 1000,
      generationId: 1,
    });
    expect(held.kind).toBe('noop');

    // "engineer" arrives 90ms later -> commits full phrase "a software engineer" cleanly!
    const completed = ctrl150.ingest({
      text: 'a software engineer',
      isFinal: false,
      speechFinal: false,
      receivedAtMs: 1090,
      generationId: 1,
    });
    expect(completed.kind).toBe('replace');
    expect(completed.text).toBe('a software engineer');

    // Terminal punctuation / speechFinal releases IMMEDIATELY at 0ms lookahead
    const immediate = ctrl150.ingest({
      text: 'Done!',
      isFinal: true,
      speechFinal: true,
      receivedAtMs: 3000,
      generationId: 1,
    });
    expect(immediate.kind).toBe('replace');
    expect(immediate.text).toBe('Done');
  });

  it('9. propagates Generation ID from service_worker source and separates stale packets from valid late packets', async () => {
    const sentMessages: Array<Record<string, unknown>> = [];
    const chromeMock = {
      offscreen: {
        hasDocument: vi.fn().mockResolvedValue(true),
        createDocument: vi.fn().mockResolvedValue(undefined),
        closeDocument: vi.fn().mockResolvedValue(undefined),
      },
      runtime: {
        sendMessage: vi.fn().mockImplementation(async (msg: Record<string, unknown>) => {
          sentMessages.push(msg);
          return { ok: true };
        }),
      },
      tabs: {
        sendMessage: vi.fn().mockResolvedValue(undefined),
      },
      tabCapture: {
        getMediaStreamId: vi.fn((_opts: unknown, cb: (id: string) => void) => cb('stream-1')),
      },
    };

    const swCtrl = ServiceWorkerMod.createCaptureController(chromeMock);
    const start1 = await swCtrl.startCaptureForTab(10, {}, 'pre-stream-1');
    const start2 = await swCtrl.startCaptureForTab(10, {}, 'pre-stream-2');

    expect(typeof start1.generationId).toBe('number');
    expect(typeof start2.generationId).toBe('number');
    expect(start2.generationId!).toBeGreaterThan(start1.generationId!);

    const offscreenStarts = sentMessages.filter((m) => m.type === 'SHYS_OFFSCREEN_START_CAPTURE');
    expect(offscreenStarts[0].generationId).toBe(start1.generationId);
    expect(offscreenStarts[1].generationId).toBe(start2.generationId);

    // Stream controller rejects stale generation packets and accepts valid late packets
    const streamCtrl = AcousticSync.createSubtitleStreamController!({ lookaheadMs: 0 });
    streamCtrl.setGenerationId(2);

    const staleRes = streamCtrl.ingest({
      text: '舊影片遲到字幕',
      isFinal: true,
      speechFinal: true,
      receivedAtMs: 2000,
      generationId: 1,
    });
    expect(staleRes.kind).toBe('noop');
    expect(streamCtrl.getMetrics().stalePacketsDropped).toBe(1);

    // Valid late packet from current generation (generationId = 2, word ended 1.6s ago)
    const lateValidRes = streamCtrl.ingest(
      {
        text: '目前影片遲到但有效',
        words: [{ word: '目前影片遲到但有效', start: 0.1, end: 0.4 }],
        isFinal: true,
        speechFinal: true,
        receivedAtMs: 3000,
        generationId: 2,
      },
      { streamStartEpochMs: 1000 }
    );
    expect(lateValidRes.kind).toBe('replace');
    expect(streamCtrl.getMetrics().lateValidPackets).toBe(1);
    expect(streamCtrl.getMetrics().asrLatencyAvgMs).toBeGreaterThan(1000);

    // Seek bumps generation and clears pending queue
    const nextGen = streamCtrl.bumpGeneration('seek');
    expect(nextGen).toBe(3);
  });

  it('10. benchmarks 0ms vs 150ms vs 300ms Adaptive Lookahead deterministically on EN/ZH streaming fixtures', () => {
    const streamFixtures = [
      { text: 'The difference between a', isFinal: false, speechFinal: false, receivedAtMs: 1000 },
      {
        text: 'The difference between a software',
        isFinal: false,
        speechFinal: false,
        receivedAtMs: 1110,
      },
      {
        text: 'The difference between a software engineer',
        isFinal: false,
        speechFinal: false,
        receivedAtMs: 1210,
      },
      {
        text: 'The difference between a software engineer and a principal',
        isFinal: false,
        speechFinal: false,
        receivedAtMs: 1450,
      },
      {
        text: 'The difference between a software engineer and a principal engineer.',
        isFinal: true,
        speechFinal: true,
        receivedAtMs: 1560,
      },
    ];

    const results: Record<
      number,
      { emittedIncompleteTails: number; lookaheadAvgMs: number; lookaheadP95Ms: number }
    > = {};

    for (const ms of [0, 150, 300]) {
      const ctrl = AcousticSync.createSubtitleStreamController!({
        maxPageUnits: 15.5,
        lookaheadMs: ms,
      });
      let emittedIncompleteTails = 0;
      let simNow = 1000;
      for (const f of streamFixtures) {
        // 模擬真實瀏覽器 30ms tick 迴圈，確保 lookahead 逾時行為真實反映
        while (simNow + 30 < f.receivedAtMs) {
          simNow += 30;
          const ticked = ctrl.tick(simNow);
          if (ticked.kind !== 'noop' && /\b(a|software|principal)$/i.test(ticked.text.trim())) {
            emittedIncompleteTails += 1;
          }
        }
        simNow = f.receivedAtMs;
        const out = ctrl.ingest({ ...f, generationId: 1 });
        if (out.kind !== 'noop' && /\b(a|software|principal)$/i.test(out.text.trim())) {
          emittedIncompleteTails += 1;
        }
      }
      const m = ctrl.getMetrics();
      results[ms] = {
        emittedIncompleteTails,
        lookaheadAvgMs: m.lookaheadAvgMs,
        lookaheadP95Ms: m.lookaheadP95Ms,
      };
    }

    // 0ms emits incomplete trailing modifiers immediately; 300ms eliminates all; 150ms bounds hold <= 150ms
    expect(results[0].emittedIncompleteTails).toBeGreaterThan(0);
    expect(results[150].emittedIncompleteTails).toBeLessThan(results[0].emittedIncompleteTails);
    expect(results[300].emittedIncompleteTails).toBe(0);
    expect(results[0].lookaheadAvgMs).toBe(0);
    expect(results[150].lookaheadAvgMs).toBeLessThanOrEqual(150);
    expect(results[300].lookaheadAvgMs).toBeGreaterThanOrEqual(results[150].lookaheadAvgMs);
  });
});
