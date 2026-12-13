const toggleBtn = document.getElementById('toggleBtn');

function renderState(enabled) {
  if (!toggleBtn) return;
  toggleBtn.textContent = enabled ? '動態字幕：開啟中 (點此關閉)' : '動態字幕：已關閉 (點此開啟)';
  toggleBtn.className = enabled ? '' : 'off';
}

chrome.storage.local.get({ matsEnabled: true }, (res) => {
  renderState(Boolean(res.matsEnabled));
});

toggleBtn?.addEventListener('click', () => {
  chrome.storage.local.get({ matsEnabled: true }, (res) => {
    const next = !res.matsEnabled;
    chrome.storage.local.set({ matsEnabled: next }, () => {
      renderState(next);
    });
  });
});
