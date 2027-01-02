(function (globalScope) {
  'use strict';

  const OFFSCREEN_URL = 'offscreen.html';

  function createCaptureController(chromeApi) {
    let activeCapturedTabId = null;
    let inFlightStart = null;
    let captureGenerationId = 0;

    async function hasOffscreenDocument() {
      if (typeof chromeApi.offscreen?.hasDocument === 'function') {
        try {
          return Boolean(await chromeApi.offscreen.hasDocument());
        } catch {
          return false;
        }
      }
      return false;
    }

    async function ensureOffscreenDocument() {
      if (await hasOffscreenDocument()) return;
      await chromeApi.offscreen.createDocument({
        url: OFFSCREEN_URL,
        reasons: ['USER_MEDIA'],
        justification: 'Capture YouTube tab audio without muting playback for SHYS ASR captions',
      });
    }

    async function closeOffscreenDocumentIfAny() {
      if (!(await hasOffscreenDocument())) return;
      try {
        await chromeApi.runtime.sendMessage({
          type: 'SHYS_OFFSCREEN_STOP_CAPTURE',
          tabId: activeCapturedTabId,
        });
      } catch {
        // Offscreen listener may already be gone
      }
      if (typeof chromeApi.offscreen?.closeDocument === 'function') {
        try {
          await chromeApi.offscreen.closeDocument();
        } catch {
          // ignore if already closed
        }
      }
    }

    async function syncStateFromOffscreen() {
      if (activeCapturedTabId !== null) return activeCapturedTabId;
      if (!(await hasOffscreenDocument())) return null;
      try {
        const res = await chromeApi.runtime.sendMessage({ type: 'SHYS_OFFSCREEN_GET_STATE' });
        if (res && res.isCapturing && typeof res.activeTabId === 'number') {
          activeCapturedTabId = res.activeTabId;
          return activeCapturedTabId;
        }
      } catch {
        // ignore unreachable offscreen
      }
      return null;
    }

    async function stopCaptureForTab(tabId) {
      const current = await syncStateFromOffscreen();
      if (current !== null && typeof tabId === 'number' && tabId !== current) return;
      const targetTabToNotify = typeof tabId === 'number' ? tabId : current;
      activeCapturedTabId = null;
      captureGenerationId += 1;
      const stopGenId = captureGenerationId;
      await closeOffscreenDocumentIfAny();
      if (typeof targetTabToNotify === 'number' && chromeApi.tabs?.sendMessage) {
        chromeApi.tabs
          .sendMessage(targetTabToNotify, {
            type: 'SHYS_ASR_STATUS',
            tabId: targetTabToNotify,
            generationId: stopGenId,
            status: { ok: true, code: 'CAPTURE_STOPPED', generationId: stopGenId },
          })
          .catch(() => {});
      }
    }

    function requestMediaStreamId(tabId) {
      return new Promise((resolve, reject) => {
        chromeApi.tabCapture.getMediaStreamId({ targetTabId: tabId }, (id) => {
          if (chromeApi.runtime?.lastError || !id) {
            reject(new Error(chromeApi.runtime?.lastError?.message || '無法取得 tabCapture streamId'));
            return;
          }
          resolve(id);
        });
      });
    }

    async function startCaptureForTab(tabId, asrConfig, preAcquiredStreamId) {
      if (typeof tabId !== 'number') {
        return { ok: false, error: 'INVALID_TAB_ID' };
      }
      if (inFlightStart) {
        await inFlightStart.catch(() => {});
      }

      const task = (async () => {
        await syncStateFromOffscreen();

        let streamId = typeof preAcquiredStreamId === 'string' && preAcquiredStreamId ? preAcquiredStreamId : null;

        if (streamId) {
          // Popup 已於使用者點擊當下取得合法 streamId：若有其他分頁或舊 Offscreen 殘留則先清理，不重新索取 streamId 避免遺失 activeTab 授權
          if (activeCapturedTabId !== null && activeCapturedTabId !== tabId) {
            await stopCaptureForTab(activeCapturedTabId);
          }
        } else {
          // 無預先取得的 streamId（例如殘留 active stream 回退重試）：先完整釋放既有串流與 Offscreen
          if (activeCapturedTabId !== null || (await hasOffscreenDocument())) {
            await stopCaptureForTab();
          }

          try {
            streamId = await requestMediaStreamId(tabId);
          } catch (err) {
            const msg = err && err.message ? err.message : '';
            if (msg.includes('active stream')) {
              // 若 MV3 重載殘留舊 Offscreen 導致 active stream，強制關閉釋放後重試一次；仍失敗則如實回報
              await closeOffscreenDocumentIfAny();
              await new Promise((r) => setTimeout(r, 120));
              streamId = await requestMediaStreamId(tabId);
            } else {
              throw err;
            }
          }
        }

        await ensureOffscreenDocument();
        activeCapturedTabId = tabId;
        captureGenerationId += 1;
        const generationId = captureGenerationId;

        await chromeApi.runtime.sendMessage({
          type: 'SHYS_OFFSCREEN_START_CAPTURE',
          tabId,
          streamId,
          generationId,
          asrConfig: asrConfig || {},
        });

        return { ok: true, tabId, generationId };
      })();

      inFlightStart = task;
      try {
        return await task;
      } finally {
        if (inFlightStart === task) inFlightStart = null;
      }
    }

    function getActiveTabId() {
      return activeCapturedTabId;
    }

    function clearActiveTabIfMatches(tabId) {
      if (tabId === activeCapturedTabId) activeCapturedTabId = null;
    }

    function getGenerationId() {
      return captureGenerationId;
    }

    return {
      syncStateFromOffscreen,
      stopCaptureForTab,
      startCaptureForTab,
      getActiveTabId,
      getGenerationId,
      clearActiveTabIfMatches,
    };
  }

  if (typeof globalScope.chrome !== 'undefined' && globalScope.chrome.runtime?.onMessage) {
    const chromeApi = globalScope.chrome;
    const controller = createCaptureController(chromeApi);

    chromeApi.runtime.onMessage.addListener((msg, sender, sendResponse) => {
      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'SHYS_OPEN_SIDEPANEL') {
        const windowId = typeof msg.windowId === 'number' ? msg.windowId : sender?.tab?.windowId;
        if (chromeApi.sidePanel && typeof chromeApi.sidePanel.open === 'function' && typeof windowId === 'number') {
          void chromeApi.sidePanel
            .open({ windowId })
            .then(() => sendResponse({ ok: true }))
            .catch((err) => sendResponse({ ok: false, error: err?.message || 'SIDEPANEL_OPEN_FAILED' }));
          return true;
        }
        sendResponse({ ok: false, error: 'SIDEPANEL_UNSUPPORTED' });
        return;
      }

      if (msg.type === 'SHYS_START_ASR_CAPTURE') {
        void controller
          .startCaptureForTab(msg.tabId, msg.asrConfig, msg.streamId)
          .then((res) => sendResponse(res))
          .catch((err) => {
            controller.clearActiveTabIfMatches(msg.tabId);
            sendResponse({
              ok: false,
              error: err && err.message ? err.message : 'ASR_CAPTURE_START_FAILED',
            });
          });
        return true;
      }

      if (msg.type === 'SHYS_STOP_ASR_CAPTURE') {
        void controller.stopCaptureForTab(msg.tabId).then(() => sendResponse({ ok: true }));
        return true;
      }

      if (msg.type === 'SHYS_GET_ASR_STATE') {
        void controller
          .syncStateFromOffscreen()
          .then((activeCapturedTabId) => sendResponse({ activeCapturedTabId }))
          .catch(() => sendResponse({ activeCapturedTabId: controller.getActiveTabId() }));
        return true;
      }

      if (
        msg.type === 'SHYS_ASR_STATUS' ||
        msg.type === 'SHYS_ASR_ACOUSTIC' ||
        msg.type === 'SHYS_ASR_CAPTION' ||
        msg.type === 'SHYS_SOUND_EVENT'
      ) {
        const targetTab = typeof msg.tabId === 'number' ? msg.tabId : controller.getActiveTabId();
        if (typeof targetTab === 'number') {
          chromeApi.tabs.sendMessage(targetTab, msg).catch(() => {});
        }
        if (
          msg.type === 'SHYS_ASR_STATUS' &&
          msg.status &&
          (msg.status.code === 'CAPTURE_FAILED' || msg.status.code === 'CAPTURE_STOPPED')
        ) {
          controller.clearActiveTabIfMatches(targetTab);
        }
      }
    });

    chromeApi.tabs?.onRemoved?.addListener((tabId) => {
      if (tabId === controller.getActiveTabId()) {
        void controller.stopCaptureForTab(tabId);
      }
    });

    chromeApi.tabs?.onUpdated?.addListener((tabId, changeInfo) => {
      if (
        tabId === controller.getActiveTabId() &&
        changeInfo.url &&
        !changeInfo.url.includes('youtube.com/watch')
      ) {
        void controller.stopCaptureForTab(tabId);
      }
    });
  }

  const api = { createCaptureController };
  globalScope.ShysServiceWorker = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
