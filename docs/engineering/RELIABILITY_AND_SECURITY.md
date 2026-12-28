# RELIABILITY_AND_SECURITY.md — 可靠性、相容性、資源清理與安全性盤點

> 盤點日期：2026-12-24 ｜ 依實際原始碼與 `npm audit` 結果整理。

---

## 1. 裝置與瀏覽器相容性矩陣

| 能力 | Chrome / Edge (Desktop) | Firefox | iOS Safari | 備註 |
| --- | --- | --- | --- | --- |
| UI 2ver 展示站 / Canvas 2D | 支援 | 支援 | 支援 | 無外部硬體依賴 |
| Web Audio 麥克風收音與 F0 | 支援 | 支援（曾回報與部分筆電音效卡設定衝突） | 需使用者互動解鎖 | 含 `suspended` 自動 `resume()` |
| Web MIDI (`nanoKONTROL2`) | 支援 | 有限/預設不穩 | **不支援** | 不支援時降級為滑桿與鍵盤 |
| MediaPipe PoseLandmarker | 支援 | 視 WebGL/WASM 效能 | 較吃力 | 失敗時自動標示 `error` 不阻斷主流程 |
| Chrome Extension MV3 (`extension/`) | 支援 | 不適用 | 不支援 | 需手動「載入未封裝項目」 |

---

## 2. 權限與隱私管理

- **麥克風／攝影機**：僅在使用者進入需要的功能或點擊按鈕時呼叫 `getUserMedia`；權限被拒時由 `chromium-restricted` E2E 驗證不崩潰。
- **Chrome Extension 最小權限**（`extension/manifest.json`）：
  - `permissions: ["storage"]`
  - `host_permissions: ["https://www.youtube.com/*"]`
  - 無背景 Service Worker、無外部 API 回傳、無使用者音訊上傳。
- **CSP / Trusted Types 防護**：`extension/content.js` 使用 `Shadow DOM` 與 `document.createElementNS` 建構節點，避開 YouTube 頁面 `Trusted Types` 攔截 `innerHTML`。
- **雲端上傳（`src/services/cloudinary.ts`）**：僅用於海報 QR Code 分享（**待本人確認** Cloudinary upload preset 的安全性與流量限制）。

---

## 3. 事件衝突、競態與防誤觸機制

| 風險 | 防護設計 | 檔案位置 |
| --- | --- | --- |
| 雙擊或連按導致跳過兩頁 | `350ms` 狀態遷移互斥鎖 + 攔截 `e.repeat` | `src/hooks/useOmniInput.ts` |
| 示範影片聲音觸發麥克風 VAD | `voiceTriggerLocked` 鎖定旗標 | `src/hooks/useOmniInput.ts` |
| 借用 MIDI 推桿與走帶鍵撞號 | CC 互斥優先權 + 攔截導覽鍵放開 `value=0` | `src/hooks/useVoiceTuner.ts` |
| 演戲揮手誤觸跳頁 | `allowSwipe` 僅在選片頁開啟，其餘頁僅留舉手 0.85s 確認 | `src/hooks/useWebcamGesture.ts` |
| YouTube SPA 切換重複綁定 | `WeakMap` 追蹤 `MediaElementSource` + `WeakSet` 追蹤 `play` listener | `extension/content.js` |
| 爆麥特效動畫互相覆蓋 | 觸發當下鎖定 `activeBurstScale` + 清除前一個 `lastBurstTargetSpan` SVG filter | `extension/content.js` |
| 系統開啟 `prefers-reduced-motion` | Canvas 播放舞台以獨立 `playing` 狀態驅動，不再鎖死 frame 0 | `src/components/shys-v2/ShysSpecPreviewStage.tsx` |

---

## 4. Error Handling 與資源清理

- **AudioContext / AudioBuffer**：`useVoiceTuner.ts` 限制 `MAX_BUFFER_CACHE = 6` LRU 快取，並以無條件 `useEffect` cleanup 在卸載時呼叫 `disconnectActiveGraph()` 與關閉 `AudioContext`。
- **MediaStream Tracks**：`useWebcamGesture.ts` 在 `enabled === false` 與卸載時遍歷 `stream.getTracks().forEach(t => t.stop())`。
- **Timers / rAF**：`src/App.tsx` 清理 `sessionTimerRef` / `snapshotDelayTimerRef`；`useWebcamGesture.ts` 清理 `labelTimerRef` 與 `rafId`。
- **數值衛生（Sanitization）**：`audioDTW.ts` 與 `matsCaptionCore.js` 均以 `Number.isFinite` 與 `clamp` 過濾 `NaN` / `Infinity`。
- **Storage 容錯**：`localStorage` 與 `globalThis.chrome?.storage` 均包在 `try/catch` 或 optional chaining 中。

---

## 5. 已知安全性與效能風險

1. **`npm audit` 告警（尚未修復）**：
   - `source-map-js`（`1.0.0–1.2.1`，**high**）
   - `vite`（`8.3.0–8.3.6`，**critical**，dev-server 相關 advisories）
   - 兩者皆標示有 `npm audit fix` 可修，但尚未執行以避免未經完整回歸就變更建置鏈。
2. **單一 Bundle 偏大**：`dist/assets/index-BVZ9bsA6.js` 約 `821 kB`（gzip `255 kB`），尚未針對 `SeeHowYouSpeakApp`、`MobileWebRemote`、`ShysV2ShowcaseApp` 做 `React.lazy` code-splitting。
3. **`public/video/` 體積**：內含多支 `.mov` / `.webm`（如 `crowd_bikini.mov` 約 63 MB、`quirky_jake.mov` 約 45 MB），影響 repository clone 與首次載入頻寬，建議部署前確認壓縮或改外部 CDN。
4. **效能 Baseline 限制**：Playwright 測得 `approxFps: 45.8`（另有軟體渲染環境低至 `~10 FPS`），**未在實體展演筆電 GPU + HDMI 大螢幕上做 Chrome DevTools Performance profiling**。
5. **長時 Soak Test 尚未實跑**：雖具備 `SOAK_MINUTES` 參數，但未完成 30/60/120 分鐘連續記憶體趨勢驗證。
