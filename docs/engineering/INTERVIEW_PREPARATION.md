# INTERVIEW_PREPARATION.md — SWE / QA / SDET 實習面試與履歷準備

> 盤點日期：2026-12-24 ｜ 僅引用實際已實作程式碼與已驗證紀錄；**不捏造使用者數、獎項或未測量之效能數據**。

---

## 1. 專案介紹講稿

### 30 秒版本（電梯簡報）
「**See How You Speak（SHYS）** 是一個純前端的即時影音與動態字體系統。它透過 **Web Audio API** 分析人聲的音量、基頻與氣音，將聲音情緒即時轉譯成純白 **Canvas 2D** 動態字幕，並整合 **KORG nanoKONTROL2（Web MIDI）**、**MediaPipe 手勢控制** 與 **Chrome MV3 YouTube 動態字幕外掛**。在團隊中我負責主要程式開發、硬體整合、自動化測試（Vitest + Playwright）與 CI/CD 部署，目前已有 55 個自動化單元/整合測試與本機 DOM Fixture E2E。」

### 90 秒版本（技術面試開場）
「這個專題原本只是模仿配音互動網頁，但在老師回饋後轉型成可以展示與掛載在真實影音平台的動態字體系統。我負責所有工程實作，拆成三個重點：
1. **聲學與動態字幕核心**：用 Web Audio API 計算 RMS 與 85–350Hz 歸一化自相關 F0，並完整移植組長的原型演算法（`analyzeTakeExact`、`computeVisualExact`、`applyWholeLineLiquify`）到純白 Canvas 2D，用 Golden Test 逐字核對 11 個字的輸出參數。
2. **展演級多模態控制與外掛**：為了降低現場燈光干擾，我把 `KORG nanoKONTROL2` 的推桿與走帶按鍵透過 Web MIDI 整合進統一事件匯流排 `useOmniInput`（含 350ms 互斥鎖、CC 撞號學習與 `localStorage` 持久化），同時做了 Chrome MV3 外掛，用 Shadow DOM 與 `createElementNS` 避開 YouTube Trusted Types CSP。
3. **Quality Gate 與 Double Verification**：前期曾踩過靜音給 37% 假分、不支援 MIDI 漏清 `AudioContext`、以及 `prefers-reduced-motion` 導致舞台黑屏等坑，因此建立了 Oxlint、Prettier、Vitest v8、Playwright（含本機 YouTube DOM Fixture）與 GitHub Actions CI，明確區分自動化結果與實體硬體驗收。」

---

## 2. 履歷英文 Bullet Points（可依職缺挑選 3～4 條）

> 注意：括號內數字皆來自本 Repo 實際紀錄（`80 commits`, `55 unit/integration tests`, `11 E2E specs`, `92.47%` / `93.28%` / `100%` coverage），請依本人實際貢獻微調。

- **Engineered** a real-time acoustic-to-typography web system (`React 19`, `TypeScript`, `Web Audio API`, `Canvas 2D`) translating vocal RMS, pitch (normalized autocorrelation F0, 85–350 Hz), and breathiness into synchronized pure-white kinetic captions, verified with a per-character golden test suite.
- **Built** a Chrome Manifest V3 extension injecting a `Shadow DOM` overlay into YouTube CC captions using `document.createElementNS` to satisfy `Trusted Types` CSP, with `WeakMap`/`WeakSet` lifecycle guards preventing duplicate `MediaElementSource` and listener bindings across SPA navigation.
- **Integrated** multi-modal exhibition controls (`KORG nanoKONTROL2` via Web MIDI API, `MediaPipe PoseLandmarker` gestures, keyboard/clicker) through a centralized action bus (`useOmniInput`) with a `350 ms` transition mutex, CC mutual-exclusion learning, and `localStorage` persistence.
- **Eliminated** silent-audio false-positive scoring (~37% floor score) in a 1D Dynamic Time Warping (DTW) comparator by sanitizing `NaN`/`Infinity` inputs and enforcing peak/voiced-frame energy gates, achieving `92.47%` statement coverage on `audioDTW.ts`.
- **Established** a CI/CD quality gate (`Oxlint`, `TypeScript`, `Prettier`, `Vitest`, `Playwright`, `GitHub Actions`) covering 55 unit/integration tests, 11 E2E scenarios (including a local YouTube DOM fixture and 6 RWD viewports), and permission-denied browser paths; fixed 25 pre-existing `rules-of-hooks` errors and an `AudioContext` cleanup leak.

---

## 3. 10 道實際除錯與 Trade-off 案例（STAR 速查）

1. **靜音全 0 陣列被 DTW 算出 ~37% 假分**（`src/utils/audioDTW.ts`）— 加入 peak / voicedRatio 能量門檻與 `Number.isFinite` 清洗。
2. **不支援 Web MIDI 時提前 return 漏清 `AudioContext`**（`src/hooks/useVoiceTuner.ts`）— 拆出無條件清理 `useEffect` 並用 LRU 上限 6 筆限制 `AudioBuffer` 快取。
3. **借用 `nanoKONTROL2` 預設導覽鍵放開 `value=0` 誤綁滑桿**（`src/hooks/useVoiceTuner.ts`）— 攔截導覽鍵放開事件、同步 ref，並加上 `localStorage` 持久化。
4. **Windows `prefers-reduced-motion: reduce` 鎖死 P1/P5 動畫成黑框**（`ShysSpecPreviewStage.tsx`）— 改由獨立 `playing` 狀態驅動 `rAF` 迴圈與播放/倍速/進度條。
5. **YouTube SPA 切換重複綁定與爆麥 SVG filter 殘留**（`extension/content.js`）— `WeakMap` / `WeakSet` 去重 + 切換焦點字時主動清舊 `filter`。
6. **YouTube `Trusted Types` 阻擋 `innerHTML`**（`extension/content.js`）— 全數改用 `document.createElementNS` 建構 SVG 與 DOM。
7. **筆電麥克風鎖在 50% 收音過小**（`useAudioAnalyzer.ts` / `useVoiceTuner.ts`）— 預設 `2.8x` 增益 + `85Hz` 高通濾波 + 推桿最高 `12x` 補償（取捨：過高可能放大底噪）。
8. **簡化重寫字幕引擎導致「看起來像但數值不對」**（`shysExactEngine.ts`）— 改為完整移植原型演算法，搭配 `takes.loud` 11 字 Golden Test。
9. **全域 `overflow-hidden` 鎖死新版展示頁滾輪**（`index.html` / `src/index.css`）— 改為僅 Kiosk 模式動態掛載 `body.kiosk-locked`。
10. **Playwright `--autoplay-policy=document-user-gesture-required` 崩潰 Headless Shell 161**（`playwright.config.ts`）— 移除不相容 flag 後 11/11 E2E 恢復通過。

---

## 4. 30 道技術面試追問清單

### A. 架構與 Web API（1–10）
1. 為什麼同時用 Canvas 2D（P4/P5）和 DOM/SVG（YouTube 外掛）渲染字幕，各自取捨是什麼？
2. Web Audio API 的 `AudioContext.state === 'suspended'` 在什麼情境發生？你怎麼處理？
3. 歸一化自相關求基頻 F0 為何限定在 `85Hz–350Hz`？如果遇到女高音或環境噪音怎麼辦？
4. `MediaElementSource` 對同一個 `<video>` 呼叫兩次會發生什麼事？你如何避免？
5. 為什麼要使用 `Shadow DOM`？它解決了什麼問題，又帶來什麼 `@font-face` 或樣式副作用？
6. `useVoiceTuner` 中為什麼要用 LRU `MAX_BUFFER_CACHE = 6`？不限制會發生什麼？
7. 為什麼要使用 `document.createElementNS` 而不是 `innerHTML`？
8. `useOmniInput` 的 `350ms` 互斥鎖在什麼場景會誤擋正常操作？
9. 為什麼選用 Web MIDI 而不只用 Webcam 手勢？展場兩者衝突怎麼解決？
10. 為什麼不做後端伺服器？這對分享、遠端控制和部署帶來哪些限制？

### B. 演算法與數值邊界（11–18）
11. DTW（Dynamic Time Warping）的時間與空間複雜度是多少？在前端會不會卡？
12. 為什麼 `compareVoiceDTW` 要同時檢查 `length < 15`、`peakVolume < 10` 和 `voicedRatio < 0.08`？
13. 如果輸入曲線出現 `NaN` 或 `Infinity`，`computeDTWDistance` 會怎麼擴散？
14. Golden Test（`takes.loud` 11 字）的優缺點是什麼？如果規格合理微調怎麼維護？
15. `matsCaptionCore.js` 的 `createSelfNormalizer` 為什麼只採樣 `rms > 0.015` 的幀？
16. `evaluateSpikeEnvelope` 的 ADSR（Attack / Hold / Release）解決了什麼視覺問題？
17. `shysExactEngine.ts` 的抖動為什麼要「固定種子」而不是 `Math.random()`？
18. 目前沒有 ASR（語音辨識），對使用者體驗最大的限制是什麼？

### C. 測試、QA 與 SDET（19–25）
19. 你說 `npm run build` 通過不等於功能正常，請舉一個本專案真實發生的例子。
20. 為什麼 `extension/matsCaptionCore.js` 在 Vitest v8 覆蓋率報告顯示 `0%`，但整合測試有通過？
21. 為什麼 YouTube E2E 測試要用本機 DOM Fixture，而不是直接開真實 `youtube.com`？
22. `Mock 測試通過` 和 `實體硬體驗收` 的界線怎麼定義？你如何寫在 QA 報告裡？
23. 為什麼目前整體覆蓋率 `68.48%` 沒達標卻不降低 `vitest.config.ts` 的門檻？
24. 如果要設計真正的 2 小時 Soak Test，你會監控哪些指標來判斷 Memory Leak？
25. Round-2 Code Review（獨立審查）具體抓到了哪些第一輪測試沒抓到的 Bug？

### D. 效能、可靠性與部署（26–30）
26. 單一 JS bundle 約 `821 kB`，你要如何做 code-splitting 降低首屏載入？
27. `public/video/` 裡面有 45–63 MB 的 `.mov` 檔案，這對使用者與 CI/CD 有什麼影響？
28. Headless Chromium 測出的 `approxFps`（10.3 或 45.8）能拿來當作真實效能宣稱嗎？為什麼？
29. `npm audit` 報出 `vite` critical 與 `source-map-js` high，你會如何評估是否立刻升級？
30. 如果展演當天借來的 `nanoKONTROL2` 突然斷線或鍵位被改掉，系統有哪些退路？

---

## 5. 你必須能「不看文件」獨立解釋的核心程式碼

1. `src/utils/audioDTW.ts`：`resampleArray`、`computeDTWDistance`、`compareVoiceDTW` 靜音防呆
2. `src/hooks/useVoiceTuner.ts`：Web Audio Dry/Wet 節點圖、LRU 清理、MIDI CC 學習與互斥邏輯
3. `src/hooks/useOmniInput.ts`：`dispatchAction` 350ms mutex、`e.repeat` 攔截、VAD 鎖定
4. `src/hooks/useAudioAnalyzer.ts`：`detectFundamentalPitch` 自相關基頻估算
5. `extension/matsCaptionCore.js`：`createSelfNormalizer`、`diffCaptionUpdate`、`evaluateSpikeEnvelope`
6. `extension/content.js`：`Shadow DOM`、`createElementNS`、`WeakMap`/`WeakSet`、`lastBurstTargetSpan` 清理
7. `src/core/shysExactEngine.ts`：`analyzeTakeExact`、`computeVisualExact`、`applyWholeLineLiquify`
8. **Pulse Lab Kiosk**（詳見 [PULSE_LAB_AUDIT.md](file:///c:/Users/14L1/Desktop/%E4%BA%92%E5%8B%95%E5%89%B5%E6%84%8F%E8%A8%AD%E8%A8%88/docs/engineering/PULSE_LAB_AUDIT.md)）：
   - `DualKineticCanvas.tsx`：`Float32Array` 零 GC 粒子池、Clamped DPR ≤ 1.5、`performance.now()` 絕對時間差分（並誠實說明 `exportFinalSnapshotBlob` 覆寫快照 Bug 與 `playChargeTone` 缺節流風險）
   - `poseDetector.ts`：`isDetecting` In-Flight 互斥鎖、`cleanTearDownStream()`、主體黏著度與掉點緩衝
   - `posterExporter.ts`：單例 1080×1920 Canvas、`getCoverCrop()`、`toBlob()`、QR 白色靜區與 `imageSmoothingEnabled = false`
   - `soundEngine.ts`：`DynamicsCompressorNode`、350ms 冷卻、`onended` disconnect

---

## 6. 全專案 6 階段演進脈絡（80 commits）

1. **PULSE LAB Kiosk**（`dfbd7b1`～`0a7d8fe`）：離線 MediaPipe + 粒子池 + 原生合成音效 + 9:16 海報 + Cloudinary 雙軌。
2. **SHYS MVP & 防禦 v2.1–v2.8**（`80332a7`～`5cf6171`）：DTW、Omni-Input、VAD、`/remote`、硬體時鐘、MediaRecorder。
3. **影片同步配音 v3.0–v3.4**（`dce2f68`～`be1e12a`）：雙狀態動態字幕、卡拉 OK spotlight、無字幕短片對齊。
4. **黑白極簡 Looper V2.2–V2.3**（`92363e3`～`0bc4d35`）：6-slide、雙軌接力配音、`0%` 靜音門檻、KTV 四點倒數。
5. **硬體整合與 YouTube MV3 外掛 V3–V3.2**（`93c6fd5`～`b4b3f7d`）：`nanoKONTROL2` MIDI、Webcam 手勢、Shadow DOM 外掛。
6. **UI 2ver、Quality Gate 與原碼移植**（`dd99de8`～`6e7c9c1`）：Vitest + Playwright + GitHub Actions、純白 Canvas 2D 精確移植與播放控制列。
