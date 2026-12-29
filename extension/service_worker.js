(() => {
  'use strict';

  const OFFSCREEN_URL = 'offscreen.html';
  let activeCapturedTabId = null;

  async function ensureOffscreenDocument() {
    if (typeof chrome.offscreen?.hasDocument === 'function') {
      const exists = await chrome.offscreen.hasDocument();
      if (exists) return;
    }
    await chrome.offscreen.createDocument({
      url: OFFSCREEN_URL,
      reasons: ['USER_MEDIA'],
      justification: 'Capture YouTube tab audio without muting playback for SHYS ASR captions',
    });
  }

  async function stopCaptureForTab(tabId) {
    if (activeCapturedTabId === null) return;
    if (typeof tabId === 'number' && tabId !== activeCapturedTabId) return;
    const prevTabId = activeCapturedTabId;
    activeCapturedTabId = null;
    try {
      await chrome.runtime.sendMessage({
        type: 'SHYS_OFFSCREEN_STOP_CAPTURE',
        tabId: prevTabId,
      });
    } catch {
      // Offscreen may already be closed
    }
  }

  async function startCaptureForTab(tabId, asrConfig) {
    if (typeof tabId !== 'number') {
      return { ok: false, error: 'INVALID_TAB_ID' };
    }
    if (activeCapturedTabId !== null && activeCapturedTabId !== tabId) {
      await stopCaptureForTab(activeCapturedTabId);
    }

    const streamId = await new Promise((resolve, reject) => {
      chrome.tabCapture.getMediaStreamId({ targetTabId: tabId }, (id) => {
        if (chrome.runtime.lastError || !id) {
          reject(new Error(chrome.runtime.lastError?.message || '無法取得 tabCapture streamId'));
          return;
        }
        resolve(id);
      });
    });

    await ensureOffscreenDocument();
    activeCapturedTabId = tabId;

    await chrome.runtime.sendMessage({
      type: 'SHYS_OFFSCREEN_START_CAPTURE',
      tabId,
      streamId,
      asrConfig: asrConfig || {},
    });

    return { ok: true, tabId };
  }

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || typeof msg.type !== 'string') return;

    if (msg.type === 'SHYS_OPEN_SIDEPANEL') {
      const windowId = typeof msg.windowId === 'number' ? msg.windowId : sender?.tab?.windowId;
      if (chrome.sidePanel && typeof chrome.sidePanel.open === 'function' && typeof windowId === 'number') {
        void chrome.sidePanel
          .open({ windowId })
          .then(() => sendResponse({ ok: true }))
          .catch((err) => sendResponse({ ok: false, error: err?.message || 'SIDEPANEL_OPEN_FAILED' }));
        return true;
      }
      sendResponse({ ok: false, error: 'SIDEPANEL_UNSUPPORTED' });
      return;
    }

    if (msg.type === 'SHYS_START_ASR_CAPTURE') {
      void startCaptureForTab(msg.tabId, msg.asrConfig)
        .then((res) => sendResponse(res))
        .catch((err) => {
          activeCapturedTabId = null;
          sendResponse({
            ok: false,
            error: err && err.message ? err.message : 'ASR_CAPTURE_START_FAILED',
          });
        });
      return true;
    }

    if (msg.type === 'SHYS_STOP_ASR_CAPTURE') {
      void stopCaptureForTab(msg.tabId).then(() => sendResponse({ ok: true }));
      return true;
    }

    if (msg.type === 'SHYS_GET_ASR_STATE') {
      sendResponse({ activeCapturedTabId });
      return;
    }

    // 中繼 Offscreen 傳回的狀態、聲學指標與字幕幀至目標 YouTube 分頁
    if (
      msg.type === 'SHYS_ASR_STATUS' ||
      msg.type === 'SHYS_ASR_ACOUSTIC' ||
      msg.type === 'SHYS_ASR_CAPTION'
    ) {
      const targetTab = typeof msg.tabId === 'number' ? msg.tabId : activeCapturedTabId;
      if (typeof targetTab === 'number') {
        chrome.tabs.sendMessage(targetTab, msg).catch(() => {});
      }
      if (
        msg.type === 'SHYS_ASR_STATUS' &&
        msg.status &&
        (msg.status.code === 'CAPTURE_FAILED' || msg.status.code === 'CAPTURE_STOPPED')
      ) {
        if (targetTab === activeCapturedTabId) activeCapturedTabId = null;
      }
    }
  });

  chrome.tabs.onRemoved.addListener((tabId) => {
    if (tabId === activeCapturedTabId) {
      void stopCaptureForTab(tabId);
    }
  });

  chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
    if (tabId === activeCapturedTabId && changeInfo.url && !changeInfo.url.includes('youtube.com/watch')) {
      void stopCaptureForTab(tabId);
    }
  });
})();
