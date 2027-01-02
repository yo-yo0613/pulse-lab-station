import { expect, test } from '@playwright/test';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const FIXTURE_URL = pathToFileURL(
  path.resolve(process.cwd(), 'tests/fixtures/youtubePlayerFixture.html')
).href;

test.describe('YouTube Extension Local DOM Fixture', () => {
  test('injects matsCaptionCore + content.js and handles caption updates, ad reset, and navigation reset', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto(FIXTURE_URL);
    await page.addScriptTag({ path: path.resolve(process.cwd(), 'extension/matsCaptionCore.js') });
    await page.addScriptTag({ path: path.resolve(process.cwd(), 'extension/content.js') });

    // Wait for content.js delayed initForPlayer() (600ms) and confirm overlay mounted
    await page.waitForTimeout(800);

    const hasCore = await page.evaluate(() =>
      Boolean((window as unknown as { MatsCaptionCore?: unknown }).MatsCaptionCore)
    );
    expect(hasCore).toBe(true);

    const stageHost = page.locator('#mats-yt-host');
    await expect(stageHost).toHaveCount(1);

    // Trigger caption append and verify char spans render inside shadow root
    await page.evaluate(() => {
      const api = (
        window as unknown as {
          __shysFixture: {
            setCaption: (t: string) => void;
            setAdShowing: (b: boolean) => void;
            triggerNavigate: () => void;
          };
        }
      ).__shysFixture;
      api.setCaption('我真的不想再聽一遍了！真的！');
    });
    await page.waitForTimeout(250);

    const charCount = await page.evaluate(() => {
      const host = document.getElementById('mats-yt-host');
      return host?.shadowRoot?.querySelectorAll('.ch').length ?? 0;
    });
    expect(charCount).toBeGreaterThan(0);

    // Trigger ad state reset
    await page.evaluate(() => {
      const api = (
        window as unknown as {
          __shysFixture: { setAdShowing: (b: boolean) => void };
        }
      ).__shysFixture;
      api.setAdShowing(true);
    });
    await page.waitForTimeout(200);
    await page.evaluate(() => {
      const api = (
        window as unknown as {
          __shysFixture: { setAdShowing: (b: boolean) => void };
        }
      ).__shysFixture;
      api.setAdShowing(false);
    });

    // Trigger YouTube SPA navigation event and confirm captions clear
    await page.evaluate(() => {
      const api = (
        window as unknown as {
          __shysFixture: { triggerNavigate: () => void };
        }
      ).__shysFixture;
      api.triggerNavigate();
    });
    await page.waitForTimeout(200);

    const afterNavCharCount = await page.evaluate(() => {
      const host = document.getElementById('mats-yt-host');
      return host?.shadowRoot?.querySelectorAll('.ch').length ?? 0;
    });
    expect(afterNavCharCount).toBe(0);

    expect(pageErrors).toEqual([]);
  });

  test('regression: player DOM mutations (mouse hover / playbar) do not wipe ASR captions when CC is absent', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.addInitScript(() => {
      const listeners: Array<(msg: unknown) => void> = [];
      (window as unknown as { __shysEmitRuntimeMsg: (m: unknown) => void }).__shysEmitRuntimeMsg = (
        msg: unknown
      ) => {
        listeners.forEach((fn) => fn(msg));
      };
      (window as unknown as { chrome: unknown }).chrome = {
        storage: {
          local: {
            get: (_d: unknown, cb: (r: Record<string, unknown>) => void) =>
              cb({ matsEnabled: true }),
            set: () => {},
          },
          onChanged: { addListener: () => {} },
        },
        runtime: {
          onMessage: { addListener: (fn: (msg: unknown) => void) => listeners.push(fn) },
        },
      };
    });

    await page.goto(FIXTURE_URL);
    await page.addScriptTag({ path: path.resolve(process.cwd(), 'extension/matsCaptionCore.js') });
    await page.addScriptTag({ path: path.resolve(process.cwd(), 'extension/acousticSync.js') });
    await page.addScriptTag({ path: path.resolve(process.cwd(), 'extension/content.js') });
    await page.waitForTimeout(800);

    await page.evaluate(() => {
      const emit = (window as unknown as { __shysEmitRuntimeMsg: (m: unknown) => void })
        .__shysEmitRuntimeMsg;
      emit({
        type: 'SHYS_ASR_STATUS',
        status: { ok: true, code: 'CAPTURE_ACTIVE', streamStartEpochMs: Date.now() },
      });
      emit({
        type: 'SHYS_ASR_CAPTION',
        frame: {
          mode: 'asr',
          engine: 'deepgram',
          text: '經典的米勒時刻主要有三次',
          isFinal: true,
          words: [],
        },
      });
    });
    await page.waitForTimeout(150);

    // Simulate mouse hover mutating player UI DOM while no CC segments exist
    await page.evaluate(() => {
      const player = document.querySelector('.html5-video-player');
      const hoverBar = document.createElement('div');
      hoverBar.className = 'ytp-chrome-bottom';
      hoverBar.textContent = '0:48 / 11:13';
      player?.appendChild(hoverBar);
    });
    await page.waitForTimeout(200);

    const remainingChars = await page.evaluate(() => {
      const host = document.getElementById('mats-yt-host');
      return host?.shadowRoot?.querySelectorAll('.ch').length ?? 0;
    });
    expect(remainingChars).toBeGreaterThan(0);
    expect(pageErrors).toEqual([]);
  });

  test('live syncs Side Panel chrome.storage.onChanged updates and preview bursts without reload', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.addInitScript(() => {
      const msgListeners: Array<(msg: unknown) => void> = [];
      const storageListeners: Array<(changes: Record<string, { newValue: unknown }>) => void> = [];
      (window as unknown as { __shysEmitRuntimeMsg: (m: unknown) => void }).__shysEmitRuntimeMsg = (
        msg: unknown
      ) => {
        msgListeners.forEach((fn) => fn(msg));
      };
      (
        window as unknown as {
          __shysEmitStorageChange: (c: Record<string, { newValue: unknown }>) => void;
        }
      ).__shysEmitStorageChange = (changes) => {
        storageListeners.forEach((fn) => fn(changes));
      };
      (window as unknown as { chrome: unknown }).chrome = {
        storage: {
          local: {
            get: (defaults: Record<string, unknown>, cb: (r: Record<string, unknown>) => void) =>
              cb({ ...defaults, matsEnabled: true }),
            set: () => {},
          },
          onChanged: {
            addListener: (fn: (c: Record<string, { newValue: unknown }>) => void) =>
              storageListeners.push(fn),
          },
        },
        runtime: {
          onMessage: { addListener: (fn: (msg: unknown) => void) => msgListeners.push(fn) },
          sendMessage: () => {},
        },
      };
    });

    await page.goto(FIXTURE_URL);
    await page.addScriptTag({ path: path.resolve(process.cwd(), 'extension/matsCaptionCore.js') });
    await page.addScriptTag({ path: path.resolve(process.cwd(), 'extension/subtitleConfig.js') });
    await page.addScriptTag({ path: path.resolve(process.cwd(), 'extension/subtitleRenderer.js') });
    await page.addScriptTag({ path: path.resolve(process.cwd(), 'extension/acousticSync.js') });
    await page.addScriptTag({ path: path.resolve(process.cwd(), 'extension/content.js') });
    await page.waitForTimeout(800);

    // Push live style update (thin stroke 40%, raised bottom position 22%)
    await page.evaluate(() => {
      const emitStorage = (
        window as unknown as {
          __shysEmitStorageChange: (c: Record<string, { newValue: unknown }>) => void;
        }
      ).__shysEmitStorageChange;
      emitStorage({
        shysSubtitleConfig: {
          newValue: {
            typography: { positionBottomPct: 22 },
            stroke: { enabled: true, color: '#000000', widthScalePct: 40 },
            shadow: { enabled: false },
          },
        },
      });
      const emitMsg = (window as unknown as { __shysEmitRuntimeMsg: (m: unknown) => void })
        .__shysEmitRuntimeMsg;
      emitMsg({ type: 'SHYS_PREVIEW_BURST', text: '細黑框即時預覽！' });
    });
    await page.waitForTimeout(150);

    const state = await page.evaluate(() => {
      const host = document.getElementById('mats-yt-host');
      const stage = host?.shadowRoot?.querySelector('.stage') as HTMLElement | null;
      const canvas = host?.shadowRoot?.querySelector('.mats-canvas') as HTMLElement | null;
      const chars = host?.shadowRoot?.querySelectorAll('.ch').length ?? 0;
      return {
        bottom: stage?.style.bottom ?? '',
        filter: canvas?.style.filter ?? '',
        chars,
      };
    });

    expect(state.bottom).toBe('22%');
    expect(state.filter).toContain('0.6px');
    expect(state.chars).toBeGreaterThan(0);
    expect(pageErrors).toEqual([]);
  });

  test('lifecycle regression: clears ASR captions on CAPTURE_STOPPED, drops late frames, restarts cleanly, and self-cleans on context invalidation', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.addInitScript(() => {
      const msgListeners: Array<(msg: unknown) => void> = [];
      const runtimeObj: {
        id?: string;
        onMessage: { addListener: (fn: (msg: unknown) => void) => void };
        sendMessage: () => void;
      } = {
        id: 'mock-ext-id-v1',
        onMessage: { addListener: (fn) => msgListeners.push(fn) },
        sendMessage: () => {},
      };
      (window as unknown as { __shysEmitRuntimeMsg: (m: unknown) => void }).__shysEmitRuntimeMsg = (
        msg: unknown
      ) => {
        msgListeners.forEach((fn) => fn(msg));
      };
      (window as unknown as { __shysInvalidateExtContext: () => void }).__shysInvalidateExtContext =
        () => {
          runtimeObj.id = undefined;
        };
      (window as unknown as { chrome: unknown }).chrome = {
        storage: {
          local: {
            get: (defaults: Record<string, unknown>, cb: (r: Record<string, unknown>) => void) =>
              cb({ ...defaults, matsEnabled: true }),
            set: () => {},
          },
          onChanged: { addListener: () => {} },
        },
        runtime: runtimeObj,
      };
    });

    await page.goto(FIXTURE_URL);
    await page.addScriptTag({ path: path.resolve(process.cwd(), 'extension/matsCaptionCore.js') });
    await page.addScriptTag({ path: path.resolve(process.cwd(), 'extension/subtitleConfig.js') });
    await page.addScriptTag({ path: path.resolve(process.cwd(), 'extension/subtitleRenderer.js') });
    await page.addScriptTag({ path: path.resolve(process.cwd(), 'extension/acousticSync.js') });
    await page.addScriptTag({ path: path.resolve(process.cwd(), 'extension/content.js') });
    await page.waitForTimeout(800);

    // 1. Simulate a no-CC video (remove fixture CC segment), start ASR session, and show ASR caption
    await page.evaluate(() => {
      document.querySelectorAll('.ytp-caption-segment').forEach((el) => el.remove());
      const emit = (window as unknown as { __shysEmitRuntimeMsg: (m: unknown) => void })
        .__shysEmitRuntimeMsg;
      emit({
        type: 'SHYS_ASR_STATUS',
        status: { ok: true, code: 'CAPTURE_ACTIVE', streamStartEpochMs: Date.now() },
      });
      emit({
        type: 'SHYS_ASR_CAPTION',
        frame: { mode: 'asr', engine: 'deepgram', text: '第一輪舊字幕', isFinal: true, words: [] },
      });
    });
    await page.waitForTimeout(100);
    const countActive = await page.evaluate(
      () => document.getElementById('mats-yt-host')?.shadowRoot?.querySelectorAll('.ch').length ?? 0
    );
    expect(countActive).toBeGreaterThan(0);

    // 2. Stop ASR -> must immediately clear caption AND drop late in-flight frame from old session
    await page.evaluate(() => {
      const emit = (window as unknown as { __shysEmitRuntimeMsg: (m: unknown) => void })
        .__shysEmitRuntimeMsg;
      emit({ type: 'SHYS_ASR_STATUS', status: { ok: true, code: 'CAPTURE_STOPPED' } });
      emit({
        type: 'SHYS_ASR_CAPTION',
        frame: {
          mode: 'asr',
          engine: 'deepgram',
          text: '遲到的殘留字幕',
          isFinal: true,
          words: [],
        },
      });
    });
    await page.waitForTimeout(100);
    const countAfterStop = await page.evaluate(
      () => document.getElementById('mats-yt-host')?.shadowRoot?.querySelectorAll('.ch').length ?? 0
    );
    expect(countAfterStop).toBe(0);

    // 3. Restart new ASR session -> displays fresh caption cleanly
    await page.evaluate(() => {
      const emit = (window as unknown as { __shysEmitRuntimeMsg: (m: unknown) => void })
        .__shysEmitRuntimeMsg;
      emit({
        type: 'SHYS_ASR_STATUS',
        status: { ok: true, code: 'CAPTURE_ACTIVE', streamStartEpochMs: Date.now() },
      });
      emit({
        type: 'SHYS_ASR_CAPTION',
        frame: { mode: 'asr', engine: 'deepgram', text: '第二輪新字幕', isFinal: true, words: [] },
      });
    });
    await page.waitForTimeout(100);
    const textSecondSession = await page.evaluate(() =>
      Array.from(document.getElementById('mats-yt-host')?.shadowRoot?.querySelectorAll('.ch') ?? [])
        .map((el) => el.textContent)
        .join('')
    );
    expect(textSecondSession).toBe('第二輪新字幕');

    // 4. Extension reload / context invalidation -> old overlay self-destructs
    await page.evaluate(() => {
      (
        window as unknown as { __shysInvalidateExtContext: () => void }
      ).__shysInvalidateExtContext();
    });
    await page.waitForTimeout(150);
    await expect(page.locator('#mats-yt-host')).toHaveCount(0);
    expect(pageErrors).toEqual([]);
  });

  test('segmentation & canvas hold-freeze regression (simulated DOM fixture): cleanly separates sentences, deduplicates frames, prevents CC two-line gluing, and holds canvas pixels steady', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.addInitScript(() => {
      const msgListeners: Array<(msg: unknown) => void> = [];
      (window as unknown as { __shysEmitRuntimeMsg: (m: unknown) => void }).__shysEmitRuntimeMsg = (
        msg: unknown
      ) => {
        msgListeners.forEach((fn) => fn(msg));
      };
      (window as unknown as { chrome: unknown }).chrome = {
        storage: {
          local: {
            get: (defaults: Record<string, unknown>, cb: (r: Record<string, unknown>) => void) =>
              cb({ ...defaults, matsEnabled: true }),
            set: () => {},
          },
          onChanged: { addListener: () => {} },
        },
        runtime: {
          id: 'mock-ext-seg-test',
          onMessage: { addListener: (fn: (msg: unknown) => void) => msgListeners.push(fn) },
          sendMessage: () => {},
        },
      };
    });

    await page.goto(FIXTURE_URL);
    await page.addScriptTag({ path: path.resolve(process.cwd(), 'extension/matsCaptionCore.js') });
    await page.addScriptTag({ path: path.resolve(process.cwd(), 'extension/subtitleConfig.js') });
    await page.addScriptTag({ path: path.resolve(process.cwd(), 'extension/subtitleRenderer.js') });
    await page.addScriptTag({ path: path.resolve(process.cwd(), 'extension/acousticSync.js') });
    await page.addScriptTag({ path: path.resolve(process.cwd(), 'extension/content.js') });
    await page.waitForTimeout(800);

    const readRenderedText = () =>
      page.evaluate(() =>
        Array.from(
          document.getElementById('mats-yt-host')?.shadowRoot?.querySelectorAll('.ch') ?? []
        )
          .map((el) => el.textContent)
          .join('')
      );

    // 1. Two-line rolling CC segments must render ONLY the active clause without gluing old sentence
    await page.evaluate(() => {
      const container = document.querySelector('.ytp-caption-window-container');
      if (container) {
        container.innerHTML =
          '<span class="ytp-caption-segment">2009年</span><span class="ytp-caption-segment">北科發生了巨大的變化</span>';
      }
    });
    await page.waitForTimeout(150);
    expect(await readRenderedText()).toBe('北科發生了巨大的變化');

    // 2. Switch to ASR mode (remove CC), verify sentence separation, deduplication, and canvas pixel freeze
    await page.evaluate(() => {
      document.querySelectorAll('.ytp-caption-segment').forEach((el) => el.remove());
      const emit = (window as unknown as { __shysEmitRuntimeMsg: (m: unknown) => void })
        .__shysEmitRuntimeMsg;
      const now = Date.now();
      emit({
        type: 'SHYS_ASR_STATUS',
        status: { ok: true, code: 'CAPTURE_ACTIVE', streamStartEpochMs: now - 500 },
      });
      emit({
        type: 'SHYS_ASR_CAPTION',
        frame: {
          mode: 'asr',
          engine: 'deepgram',
          text: '2009年',
          isFinal: true,
          isChunkFinal: true,
          speechFinal: true,
          receivedAtMs: now,
          words: [{ word: '2009年', start: 0.1, end: 0.4 }],
        },
      });
      // Duplicate frame -> must NOT duplicate text
      emit({
        type: 'SHYS_ASR_CAPTION',
        frame: {
          mode: 'asr',
          engine: 'deepgram',
          text: '2009年',
          isFinal: true,
          isChunkFinal: true,
          speechFinal: true,
          receivedAtMs: now + 50,
          words: [{ word: '2009年', start: 0.1, end: 0.4 }],
        },
      });
    });
    await page.waitForTimeout(150);
    expect(await readRenderedText()).toBe('2009年');

    // Next sentence cleanly replaces '2009年' (never glues as '2009年北科發生了巨大的變化')
    await page.evaluate(() => {
      const emit = (window as unknown as { __shysEmitRuntimeMsg: (m: unknown) => void })
        .__shysEmitRuntimeMsg;
      const now = Date.now();
      emit({
        type: 'SHYS_ASR_CAPTION',
        frame: {
          mode: 'asr',
          engine: 'deepgram',
          text: '北科發生了巨大的變化',
          isFinal: true,
          isChunkFinal: true,
          speechFinal: true,
          receivedAtMs: now,
          words: [{ word: '北科發生了巨大的變化', start: 0.8, end: 1.5 }],
        },
      });
    });
    await page.waitForTimeout(700);
    expect(await readRenderedText()).toBe('北科發生了巨大的變化');

    // Verify rendered canvas has non-empty pixels AND freezes bit-for-bit in One-shot + Hold mode
    const canvasSnap1 = await page.evaluate(() => {
      const canvas = document
        .getElementById('mats-yt-host')
        ?.shadowRoot?.querySelector('.mats-canvas') as HTMLCanvasElement | null;
      return canvas ? canvas.toDataURL() : '';
    });
    expect(canvasSnap1.length).toBeGreaterThan(200);
    await page.waitForTimeout(600);
    const canvasSnap2 = await page.evaluate(() => {
      const canvas = document
        .getElementById('mats-yt-host')
        ?.shadowRoot?.querySelector('.mats-canvas') as HTMLCanvasElement | null;
      return canvas ? canvas.toDataURL() : '';
    });
    expect(canvasSnap2).toBe(canvasSnap1);
    expect(pageErrors).toEqual([]);
  });

  test('in-sentence fixed-left layout & chunk-overlap dedup regression (simulated DOM fixture): existing chars do not shift left as sentence grows, chunk stutter collapses, real repeat preserved', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.addInitScript(() => {
      const msgListeners: Array<(msg: unknown) => void> = [];
      (window as unknown as { __shysEmitRuntimeMsg: (m: unknown) => void }).__shysEmitRuntimeMsg = (
        msg: unknown
      ) => {
        msgListeners.forEach((fn) => fn(msg));
      };
      (window as unknown as { chrome: unknown }).chrome = {
        storage: {
          local: {
            get: (defaults: Record<string, unknown>, cb: (r: Record<string, unknown>) => void) =>
              cb({ ...defaults, matsEnabled: true }),
            set: () => {},
          },
          onChanged: { addListener: () => {} },
        },
        runtime: {
          id: 'mock-ext-fixed-left-test',
          onMessage: { addListener: (fn: (msg: unknown) => void) => msgListeners.push(fn) },
          sendMessage: () => {},
        },
      };
    });

    await page.goto(FIXTURE_URL);
    await page.addScriptTag({ path: path.resolve(process.cwd(), 'extension/matsCaptionCore.js') });
    await page.addScriptTag({ path: path.resolve(process.cwd(), 'extension/subtitleConfig.js') });
    await page.addScriptTag({ path: path.resolve(process.cwd(), 'extension/subtitleRenderer.js') });
    await page.addScriptTag({ path: path.resolve(process.cwd(), 'extension/acousticSync.js') });
    await page.addScriptTag({ path: path.resolve(process.cwd(), 'extension/content.js') });
    await page.waitForTimeout(800);

    const readText = () =>
      page.evaluate(() =>
        Array.from(
          document.getElementById('mats-yt-host')?.shadowRoot?.querySelectorAll('.ch') ?? []
        )
          .map((el) => el.textContent)
          .join('')
      );

    const getCanvasLeftmostInkX = () =>
      page.evaluate(() => {
        const canvas = document
          .getElementById('mats-yt-host')
          ?.shadowRoot?.querySelector('.mats-canvas') as HTMLCanvasElement | null;
        if (!canvas) return -1;
        const ctx = canvas.getContext('2d');
        if (!ctx) return -1;
        const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
        for (let x = 0; x < width; x++) {
          for (let y = 0; y < height; y++) {
            if (data[(y * width + x) * 4 + 3] > 20) return x;
          }
        }
        return -1;
      });

    // 1. Start ASR, emit short phrase '我就說', measure leftmost rendered ink X on real Chromium canvas
    await page.evaluate(() => {
      document.querySelectorAll('.ytp-caption-segment').forEach((el) => el.remove());
      const emit = (window as unknown as { __shysEmitRuntimeMsg: (m: unknown) => void })
        .__shysEmitRuntimeMsg;
      const now = Date.now();
      emit({
        type: 'SHYS_ASR_STATUS',
        status: { ok: true, code: 'CAPTURE_ACTIVE', streamStartEpochMs: now - 500 },
      });
      emit({
        type: 'SHYS_ASR_CAPTION',
        frame: {
          mode: 'asr',
          engine: 'deepgram',
          text: '我就說',
          isFinal: false,
          receivedAtMs: now,
          words: [],
        },
      });
    });
    await page.waitForTimeout(260);
    expect(await readText()).toBe('我就說');
    const leftXShort = await getCanvasLeftmostInkX();
    expect(leftXShort).toBeGreaterThan(0);

    // 2. Grow same sentence to '我就說你媽在武漢' -> leftmost ink X MUST stay anchored (<= 2px tolerance, NOT shift left by 100px!)
    await page.evaluate(() => {
      const emit = (window as unknown as { __shysEmitRuntimeMsg: (m: unknown) => void })
        .__shysEmitRuntimeMsg;
      emit({
        type: 'SHYS_ASR_CAPTION',
        frame: {
          mode: 'asr',
          engine: 'deepgram',
          text: '我就說你媽在武漢',
          isFinal: false,
          receivedAtMs: Date.now(),
          words: [],
        },
      });
    });
    await page.waitForTimeout(260);
    expect(await readText()).toBe('我就說你媽在武漢');
    const leftXGrown = await getCanvasLeftmostInkX();
    expect(Math.abs(leftXGrown - leftXShort)).toBeLessThanOrEqual(2);

    // 3. Chunk-boundary stutter '我 我就說你媽' collapses to '我就說你媽', while real spoken repeat '那個抱抱抱' is preserved
    await page.evaluate(() => {
      const emit = (window as unknown as { __shysEmitRuntimeMsg: (m: unknown) => void })
        .__shysEmitRuntimeMsg;
      emit({
        type: 'SHYS_ASR_CAPTION',
        frame: {
          mode: 'asr',
          engine: 'deepgram',
          text: '我 我就說你媽',
          isFinal: true,
          speechFinal: true,
          receivedAtMs: Date.now(),
          words: [],
        },
      });
    });
    await page.waitForTimeout(120);
    expect(await readText()).toBe('我就說你媽');

    await page.evaluate(() => {
      const emit = (window as unknown as { __shysEmitRuntimeMsg: (m: unknown) => void })
        .__shysEmitRuntimeMsg;
      emit({
        type: 'SHYS_ASR_CAPTION',
        frame: {
          mode: 'asr',
          engine: 'deepgram',
          text: '那個抱抱抱',
          isFinal: true,
          speechFinal: true,
          receivedAtMs: Date.now(),
          words: [],
        },
      });
    });
    await page.waitForTimeout(120);
    expect(await readText()).toBe('那個抱抱抱');

    // 4. Long unpunctuated continuous speech flips cleanly to page 2 (NO slice(-14) marquee!), and video seek resets page state
    await page.evaluate(() => {
      const emit = (window as unknown as { __shysEmitRuntimeMsg: (m: unknown) => void })
        .__shysEmitRuntimeMsg;
      const now = Date.now();
      emit({
        type: 'SHYS_ASR_CAPTION',
        frame: {
          mode: 'asr',
          engine: 'deepgram',
          text: '我真的不想再說第二遍了',
          isFinal: false,
          receivedAtMs: now,
          words: [],
        },
      });
      emit({
        type: 'SHYS_ASR_CAPTION',
        frame: {
          mode: 'asr',
          engine: 'deepgram',
          text: '我真的不想再說第二遍了你到底',
          isFinal: false,
          receivedAtMs: now + 200,
          words: [],
        },
      });
    });
    await page.waitForTimeout(120);
    expect(await readText()).toBe('你到底');

    // Video seek clears current page and resets page cursor cleanly
    await page.evaluate(() => {
      const video = document.querySelector('video');
      video?.dispatchEvent(new Event('seeked'));
    });
    await page.waitForTimeout(120);
    expect(await readText()).toBe('');

    // 5. v1.3.4: Multi-page ASR burst plays Page 1 first (never skips to Page 3), stale generation packet is dropped, and English typography renders tight proportional Latin width
    await page.evaluate(() => {
      const emit = (window as unknown as { __shysEmitRuntimeMsg: (m: unknown) => void })
        .__shysEmitRuntimeMsg;
      const now = Date.now();
      emit({
        type: 'SHYS_ASR_STATUS',
        generationId: 5,
        status: { ok: true, code: 'CAPTURE_ACTIVE', generationId: 5, streamStartEpochMs: now },
      });
      // Stale generation packet (generationId: 2 < 5) must be ignored
      emit({
        type: 'SHYS_ASR_CAPTION',
        generationId: 2,
        frame: {
          mode: 'asr',
          engine: 'deepgram',
          text: '過期世代字幕不該出現',
          isFinal: true,
          speechFinal: true,
          generationId: 2,
          receivedAtMs: now + 10,
          words: [],
        },
      });
      // Multi-page burst with valid generationId: 5 -> must show Page 1 first, NOT skip to Page 3
      emit({
        type: 'SHYS_ASR_CAPTION',
        generationId: 5,
        frame: {
          mode: 'asr',
          engine: 'deepgram',
          text: '第一頁字幕內容，第二頁字幕內容，第三頁字幕內容。',
          isFinal: true,
          speechFinal: true,
          generationId: 5,
          receivedAtMs: now + 40,
          words: [],
        },
      });
    });
    await page.waitForTimeout(150);
    const firstBurstPage = await readText();
    expect(firstBurstPage).toContain('第一頁');
    expect(firstBurstPage).not.toContain('第三頁');

    const metrics = await page.evaluate(() =>
      (
        window as unknown as {
          __SHYS_STREAM_METRICS__?: () => { stalePacketsDropped: number };
        }
      ).__SHYS_STREAM_METRICS__?.()
    );
    expect(metrics?.stalePacketsDropped).toBeGreaterThanOrEqual(1);

    // English phrase renders intact without splitting "a software" from "engineer" and with tight Latin canvas ink width
    await page.evaluate(() => {
      const emit = (window as unknown as { __shysEmitRuntimeMsg: (m: unknown) => void })
        .__shysEmitRuntimeMsg;
      const now = Date.now();
      emit({
        type: 'SHYS_ASR_STATUS',
        generationId: 6,
        status: { ok: true, code: 'CAPTURE_ACTIVE', generationId: 6, streamStartEpochMs: now },
      });
      emit({
        type: 'SHYS_ASR_CAPTION',
        generationId: 6,
        frame: {
          mode: 'asr',
          engine: 'deepgram',
          text: 'a software engineer',
          isFinal: true,
          speechFinal: true,
          generationId: 6,
          receivedAtMs: now + 20,
          words: [],
        },
      });
    });
    await page.waitForTimeout(180);
    expect(await readText()).toBe('a\u00A0software\u00A0engineer');

    const englishInkWidth = await page.evaluate(() => {
      const canvas = document
        .getElementById('mats-yt-host')
        ?.shadowRoot?.querySelector('canvas.mats-canvas') as HTMLCanvasElement | null;
      if (!canvas) return 0;
      const ctx = canvas.getContext('2d');
      if (!ctx) return 0;
      const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      let minX = width;
      let maxX = 0;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const idx = (y * width + x) * 4;
          if (data[idx + 3] > 25) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
          }
        }
      }
      return maxX > minX ? (maxX - minX) / (window.devicePixelRatio || 1) : 0;
    });
    // 19 chars of "a software engineer" at proportional Latin width should be clearly narrower than 19 full CJK squares (~850px)
    expect(englishInkWidth).toBeGreaterThan(120);
    expect(englishInkWidth).toBeLessThan(650);

    expect(pageErrors).toEqual([]);
  });

  test('v1.4.0 AI sound events E2E (simulated DOM fixture): displays standalone 【爆裂聲】 when silent, overlays 【風聲】 onto active speech without erasing words, and auto-expires', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.addInitScript(() => {
      const msgListeners: Array<(msg: unknown) => void> = [];
      (window as unknown as { __shysEmitRuntimeMsg: (m: unknown) => void }).__shysEmitRuntimeMsg = (
        msg: unknown
      ) => {
        msgListeners.forEach((fn) => fn(msg));
      };
      (window as unknown as { chrome: unknown }).chrome = {
        storage: {
          local: {
            get: (defaults: Record<string, unknown>, cb: (r: Record<string, unknown>) => void) =>
              cb({ ...defaults, matsEnabled: true }),
            set: () => {},
          },
          onChanged: { addListener: () => {} },
        },
        runtime: {
          id: 'mock-ext-sfx-test',
          onMessage: { addListener: (fn: (msg: unknown) => void) => msgListeners.push(fn) },
          sendMessage: () => {},
        },
      };
    });

    await page.goto(FIXTURE_URL);
    await page.addScriptTag({ path: path.resolve(process.cwd(), 'extension/matsCaptionCore.js') });
    await page.addScriptTag({ path: path.resolve(process.cwd(), 'extension/subtitleConfig.js') });
    await page.addScriptTag({ path: path.resolve(process.cwd(), 'extension/subtitleRenderer.js') });
    await page.addScriptTag({ path: path.resolve(process.cwd(), 'extension/acousticSync.js') });
    await page.addScriptTag({
      path: path.resolve(process.cwd(), 'extension/soundEventDetector.js'),
    });
    await page.addScriptTag({ path: path.resolve(process.cwd(), 'extension/content.js') });
    await page.waitForTimeout(800);

    const readText = () =>
      page.evaluate(() =>
        Array.from(
          document.getElementById('mats-yt-host')?.shadowRoot?.querySelectorAll('.ch') ?? []
        )
          .map((el) => el.textContent)
          .join('')
      );

    // Remove initial CC fixture node so ASR mode is active (no native CC present)
    await page.evaluate(() => {
      document.querySelectorAll('.ytp-caption-segment').forEach((el) => el.remove());
    });

    // 1. Nobody speaking -> SHYS_SOUND_EVENT renders standalone 【爆裂聲】 with visible canvas pixels
    await page.evaluate(() => {
      const emit = (window as unknown as { __shysEmitRuntimeMsg: (m: unknown) => void })
        .__shysEmitRuntimeMsg;
      const now = Date.now();
      emit({
        type: 'SHYS_ASR_STATUS',
        generationId: 1,
        status: { ok: true, code: 'CAPTURE_ACTIVE', generationId: 1, streamStartEpochMs: now },
      });
      emit({
        type: 'SHYS_SOUND_EVENT',
        generationId: 1,
        event: {
          type: 'explosion',
          ccText: '【爆裂聲】',
          label: '爆裂聲',
          source: 'ai-ast',
          confidence: 0.88,
          rawLabel: 'Explosion',
          durationMs: 450,
          detectedAtMs: now,
        },
      });
    });
    await page.waitForTimeout(140);
    expect(await readText()).toBe('【爆裂聲】');

    const nonZeroInkPixels = await page.evaluate(() => {
      const canvas = document
        .getElementById('mats-yt-host')
        ?.shadowRoot?.querySelector('canvas.mats-canvas') as HTMLCanvasElement | null;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return 0;
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      let count = 0;
      for (let i = 3; i < data.length; i += 4) {
        if (data[i] > 30) count += 1;
      }
      return count;
    });
    expect(nonZeroInkPixels).toBeGreaterThan(200);

    // Auto-expires cleanly after durationMs (450ms)
    await page.waitForTimeout(450);
    expect(await readText()).toBe('');

    // 2. Someone speaking -> SHYS_SOUND_EVENT overlays 【風聲】 visual without erasing speech words
    await page.evaluate(() => {
      const emit = (window as unknown as { __shysEmitRuntimeMsg: (m: unknown) => void })
        .__shysEmitRuntimeMsg;
      const now = Date.now();
      emit({
        type: 'SHYS_ASR_CAPTION',
        generationId: 1,
        frame: {
          mode: 'asr',
          engine: 'deepgram',
          text: '外面風好大喔',
          isFinal: true,
          speechFinal: true,
          generationId: 1,
          receivedAtMs: now,
          words: [],
        },
      });
      emit({
        type: 'SHYS_SOUND_EVENT',
        generationId: 1,
        event: {
          type: 'wind',
          ccText: '【風聲】',
          label: '風聲',
          source: 'ai-ast',
          confidence: 0.72,
          rawLabel: 'Wind',
          durationMs: 1200,
          detectedAtMs: now + 20,
        },
      });
    });
    await page.waitForTimeout(160);
    expect(await readText()).toBe('外面風好大喔');

    const sfxState = await page.evaluate(() =>
      (
        window as unknown as {
          __SHYS_SFX_STATE__?: () => {
            activeSfxEvent?: { type: string } | null;
            lastCaptionSource: string;
          };
        }
      ).__SHYS_SFX_STATE__?.()
    );
    expect(sfxState?.activeSfxEvent?.type).toBe('wind');
    expect(sfxState?.lastCaptionSource).toBe('asr');
    expect(pageErrors).toEqual([]);
  });
});
