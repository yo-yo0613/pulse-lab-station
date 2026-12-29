const toggleBtn = document.getElementById('toggleBtn');
const openSidePanelBtn = document.getElementById('openSidePanelBtn');
const asrEngineSelect = document.getElementById('asrEngineSelect');
const deepgramKeyInput = document.getElementById('deepgramKeyInput');
const asrCaptureBtn = document.getElementById('asrCaptureBtn');
const asrStatusText = document.getElementById('asrStatusText');

let isCapturingCurrentTab = false;
let isCaptureBusy = false;

function renderState(enabled) {
  if (!toggleBtn) return;
  toggleBtn.textContent = enabled ? '動態字幕：開啟中 (點此關閉)' : '動態字幕：已關閉 (點此開啟)';
  toggleBtn.className = enabled ? '' : 'off';
}

function renderAsrBtn(capturing) {
  isCapturingCurrentTab = capturing;
  if (!asrCaptureBtn) return;
  asrCaptureBtn.textContent = capturing ? '停止無 CC 音訊捕捉' : '啟動無 CC 音訊捕捉（不靜音）';
  asrCaptureBtn.className = capturing ? '' : 'off';
}

chrome.storage.local.get(
  { matsEnabled: true, asrEngine: 'auto', deepgramApiKey: '' },
  (res) => {
    renderState(Boolean(res.matsEnabled));
    if (asrEngineSelect) asrEngineSelect.value = res.asrEngine || 'auto';
    if (deepgramKeyInput) deepgramKeyInput.value = res.deepgramApiKey || '';
  }
);

toggleBtn?.addEventListener('click', () => {
  chrome.storage.local.get({ matsEnabled: true }, (res) => {
    const next = !res.matsEnabled;
    chrome.storage.local.set({ matsEnabled: next }, () => {
      renderState(next);
    });
  });
});

openSidePanelBtn?.addEventListener('click', async () => {
  const tab = await getActiveTab();
  if (!tab || typeof tab.windowId !== 'number') return;
  try {
    if (chrome.sidePanel && typeof chrome.sidePanel.open === 'function') {
      await chrome.sidePanel.open({ windowId: tab.windowId });
      window.close();
      return;
    }
  } catch {
    // fallback to service worker relay
  }
  chrome.runtime.sendMessage({ type: 'SHYS_OPEN_SIDEPANEL', windowId: tab.windowId });
});

asrEngineSelect?.addEventListener('change', () => {
  chrome.storage.local.set({ asrEngine: asrEngineSelect.value });
});

deepgramKeyInput?.addEventListener('change', () => {
  chrome.storage.local.set({ deepgramApiKey: deepgramKeyInput.value.trim() });
});

async function getActiveTab() {
  if (!chrome.tabs?.query) return null;
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  return tabs[0] || null;
}

void getActiveTab().then((tab) => {
  if (!tab || typeof tab.id !== 'number') return;
  chrome.runtime.sendMessage({ type: 'SHYS_GET_ASR_STATE' }, (res) => {
    if (chrome.runtime.lastError) return;
    const active = Boolean(res && res.activeCapturedTabId === tab.id);
    renderAsrBtn(active);
    if (active && asrStatusText) {
      asrStatusText.textContent = '音訊捕捉中（原片保持出聲）';
    }
  });
});

asrCaptureBtn?.addEventListener('click', async () => {
  if (isCaptureBusy) return;
  const tab = await getActiveTab();
  if (!tab || typeof tab.id !== 'number') {
    if (asrStatusText) asrStatusText.textContent = '找不到目前分頁';
    return;
  }

  if (tab.url && !tab.url.startsWith('https://www.youtube.com/')) {
    if (asrStatusText) {
      asrStatusText.textContent = '請先切回 YouTube 影片分頁再啟動捕捉（Chrome 系統頁無法擷取音訊）。';
    }
    return;
  }

  isCaptureBusy = true;
  if (asrCaptureBtn) asrCaptureBtn.disabled = true;

  if (isCapturingCurrentTab) {
    chrome.runtime.sendMessage({ type: 'SHYS_STOP_ASR_CAPTURE', tabId: tab.id }, () => {
      isCaptureBusy = false;
      if (asrCaptureBtn) asrCaptureBtn.disabled = false;
      renderAsrBtn(false);
      if (asrStatusText) asrStatusText.textContent = '已停止捕捉，恢復待機';
    });
    return;
  }

  if (asrStatusText) asrStatusText.textContent = '啟動 tabCapture 中…';
  const asrConfig = {
    engine: asrEngineSelect ? asrEngineSelect.value : 'auto',
    apiKey: deepgramKeyInput ? deepgramKeyInput.value.trim() : '',
  };
  chrome.storage.local.set({ asrEngine: asrConfig.engine, deepgramApiKey: asrConfig.apiKey });

  // 在使用者點擊 Popup 按鈕的當下直接取得 streamId，保留 Chrome activeTab 授權上下文
  let preAcquiredStreamId = null;
  if (chrome.tabCapture && typeof chrome.tabCapture.getMediaStreamId === 'function') {
    try {
      preAcquiredStreamId = await new Promise((resolve, reject) => {
        chrome.tabCapture.getMediaStreamId({ targetTabId: tab.id }, (id) => {
          if (chrome.runtime.lastError || !id) {
            reject(new Error(chrome.runtime.lastError?.message || '無法取得 tabCapture streamId'));
            return;
          }
          resolve(id);
        });
      });
    } catch (err) {
      const msg = err && err.message ? err.message : '';
      // 若為殘留 active stream，交給 Service Worker 關閉舊 Offscreen 後重試；其他授權錯誤直接誠實回報
      if (!msg.includes('active stream')) {
        isCaptureBusy = false;
        if (asrCaptureBtn) asrCaptureBtn.disabled = false;
        renderAsrBtn(false);
        if (asrStatusText) {
          asrStatusText.textContent = `捕捉失敗（不影響 CC）：${msg}（請先點一下 YouTube 分頁並重開此圖示）`;
        }
        return;
      }
    }
  }

  chrome.runtime.sendMessage(
    { type: 'SHYS_START_ASR_CAPTURE', tabId: tab.id, streamId: preAcquiredStreamId, asrConfig },
    (res) => {
      isCaptureBusy = false;
      if (asrCaptureBtn) asrCaptureBtn.disabled = false;
      if (chrome.runtime.lastError || !res || !res.ok) {
        renderAsrBtn(false);
        if (asrStatusText) {
          asrStatusText.textContent = `捕捉失敗（不影響 CC）：${
            chrome.runtime.lastError?.message || res?.error || '請確認位於 YouTube 觀看頁'
          }`;
        }
        return;
      }
      renderAsrBtn(true);
      if (asrStatusText) asrStatusText.textContent = '音訊捕捉已啟動（原片保持出聲）';
    }
  );
});
