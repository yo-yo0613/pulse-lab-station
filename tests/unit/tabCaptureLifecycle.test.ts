import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import ServiceWorkerMod from '../../extension/service_worker.js';

function createMockChromeApi(options?: {
  initialOffscreenExists?: boolean;
  initialOffscreenTabId?: number | null;
  externalActiveStreamLocked?: boolean;
}) {
  let offscreenExists = Boolean(options?.initialOffscreenExists);
  let offscreenActiveTabId: number | null = options?.initialOffscreenTabId ?? null;
  let capturedTabStream: number | null = options?.initialOffscreenTabId ?? null;
  const externalLocked = Boolean(options?.externalActiveStreamLocked);

  const runtime = {
    lastError: null as { message: string } | null,
    sendMessage: vi.fn(async (msg: { type: string; tabId?: number }) => {
      if (msg.type === 'SHYS_OFFSCREEN_GET_STATE') {
        return { activeTabId: offscreenActiveTabId, isCapturing: offscreenActiveTabId !== null };
      }
      if (msg.type === 'SHYS_OFFSCREEN_STOP_CAPTURE') {
        offscreenActiveTabId = null;
        capturedTabStream = null;
        return { ok: true };
      }
      if (msg.type === 'SHYS_OFFSCREEN_START_CAPTURE') {
        offscreenActiveTabId = typeof msg.tabId === 'number' ? msg.tabId : null;
        return { ok: true };
      }
      return { ok: true };
    }),
  };

  const offscreen = {
    hasDocument: vi.fn(async () => offscreenExists),
    createDocument: vi.fn(async () => {
      offscreenExists = true;
    }),
    closeDocument: vi.fn(async () => {
      offscreenExists = false;
      offscreenActiveTabId = null;
      capturedTabStream = null;
    }),
  };

  const tabCapture = {
    getMediaStreamId: vi.fn(
      ({ targetTabId }: { targetTabId: number }, cb: (id?: string) => void) => {
        if (externalLocked || capturedTabStream === targetTabId) {
          runtime.lastError = { message: 'Cannot capture a tab with an active stream.' };
          cb(undefined);
          runtime.lastError = null;
          return;
        }
        capturedTabStream = targetTabId;
        runtime.lastError = null;
        cb(`stream-${targetTabId}-${Date.now()}`);
      }
    ),
  };

  return {
    chromeApi: { runtime, offscreen, tabCapture },
    getCapturedTabStream: () => capturedTabStream,
    setCapturedTabStream: (id: number | null) => {
      capturedTabStream = id;
    },
  };
}

describe('extension/service_worker.js tabCapture lifecycle regression', () => {
  it('releases existing stream before re-capturing the SAME tabId (prevents active stream error)', async () => {
    const { chromeApi } = createMockChromeApi();
    const ctrl = ServiceWorkerMod.createCaptureController(chromeApi);

    const first = await ctrl.startCaptureForTab(101, { engine: 'deepgram' });
    expect(first).toMatchObject({ ok: true, tabId: 101 });

    // Re-starting capture on the same tab must stop/close previous stream first instead of throwing
    const second = await ctrl.startCaptureForTab(101, { engine: 'deepgram' });
    expect(second).toMatchObject({ ok: true, tabId: 101 });
    expect(chromeApi.offscreen.closeDocument).toHaveBeenCalledTimes(1);
    expect(ctrl.getActiveTabId()).toBe(101);
  });

  it('syncs real active tab state from surviving Offscreen after Service Worker wakes up', async () => {
    const { chromeApi } = createMockChromeApi({
      initialOffscreenExists: true,
      initialOffscreenTabId: 42,
    });
    const ctrl = ServiceWorkerMod.createCaptureController(chromeApi);

    expect(ctrl.getActiveTabId()).toBeNull();
    const synced = await ctrl.syncStateFromOffscreen();
    expect(synced).toBe(42);
    expect(ctrl.getActiveTabId()).toBe(42);

    await ctrl.stopCaptureForTab(42);
    expect(ctrl.getActiveTabId()).toBeNull();
    expect(chromeApi.offscreen.closeDocument).toHaveBeenCalledTimes(1);
  });

  it('recovers once when stale active stream lingers after reload, and still surfaces real external errors', async () => {
    // Case A: Stale stream cleared on closeDocument retry
    const stale = createMockChromeApi({ initialOffscreenExists: true });
    stale.setCapturedTabStream(77);
    const ctrlA = ServiceWorkerMod.createCaptureController(stale.chromeApi);
    const res = await ctrlA.startCaptureForTab(77, { engine: 'auto' });
    expect(res).toMatchObject({ ok: true, tabId: 77 });

    // Case B: External lock never releases -> MUST NOT swallow or hide error
    const locked = createMockChromeApi({ externalActiveStreamLocked: true });
    const ctrlB = ServiceWorkerMod.createCaptureController(locked.chromeApi);
    await expect(ctrlB.startCaptureForTab(88, { engine: 'auto' })).rejects.toThrow(
      'Cannot capture a tab with an active stream.'
    );
  });

  it('cleanly stops previous tab capture when switching to another YouTube tab', async () => {
    const { chromeApi } = createMockChromeApi();
    const ctrl = ServiceWorkerMod.createCaptureController(chromeApi);

    await ctrl.startCaptureForTab(10, { engine: 'auto' });
    expect(ctrl.getActiveTabId()).toBe(10);

    await ctrl.startCaptureForTab(20, { engine: 'auto' });
    expect(ctrl.getActiveTabId()).toBe(20);
    expect(chromeApi.offscreen.closeDocument).toHaveBeenCalledTimes(1);
  });

  it('declares minimal activeTab permission in manifest.json without widening host permissions', () => {
    const manifest = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'extension/manifest.json'), 'utf8')
    ) as { permissions: string[]; host_permissions: string[] };
    expect(manifest.permissions).toContain('activeTab');
    expect(manifest.permissions).toContain('tabCapture');
    expect(manifest.permissions).toContain('offscreen');
    expect(manifest.permissions).not.toContain('tabs');
    expect(manifest.host_permissions).not.toContain('<all_urls>');
  });

  it('uses Popup pre-acquired streamId directly without re-calling getMediaStreamId and surfaces activeTab errors honestly', async () => {
    const { chromeApi } = createMockChromeApi();
    const ctrl = ServiceWorkerMod.createCaptureController(chromeApi);

    // Pre-acquired streamId from Popup user gesture bypasses redundant getMediaStreamId call
    const ok = await ctrl.startCaptureForTab(55, { engine: 'deepgram' }, 'popup-gesture-stream-55');
    expect(ok).toMatchObject({ ok: true, tabId: 55 });
    expect(chromeApi.tabCapture.getMediaStreamId).not.toHaveBeenCalled();

    // Stop -> restart with fresh pre-acquired streamId works cleanly
    await ctrl.stopCaptureForTab(55);
    const ok2 = await ctrl.startCaptureForTab(
      55,
      { engine: 'deepgram' },
      'popup-gesture-stream-55-v2'
    );
    expect(ok2).toMatchObject({ ok: true, tabId: 55 });

    // activeTab permission error must surface immediately without retrying or masking
    const uninvoked = createMockChromeApi();
    uninvoked.chromeApi.tabCapture.getMediaStreamId = vi.fn((_opts, cb) => {
      uninvoked.chromeApi.runtime.lastError = {
        message:
          'Extension has not been invoked for the current page (see activeTab permission). Chrome pages cannot be captured.',
      };
      cb(undefined);
      uninvoked.chromeApi.runtime.lastError = null;
    });
    const ctrlUninvoked = ServiceWorkerMod.createCaptureController(uninvoked.chromeApi);
    await expect(ctrlUninvoked.startCaptureForTab(99, { engine: 'auto' })).rejects.toThrow(
      'Extension has not been invoked for the current page'
    );
    expect(uninvoked.chromeApi.tabCapture.getMediaStreamId).toHaveBeenCalledTimes(1);
  });
});
