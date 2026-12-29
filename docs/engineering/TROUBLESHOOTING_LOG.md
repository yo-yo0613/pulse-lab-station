# TROUBLESHOOTING_LOG.md — 歷史問題、除錯與修復紀錄

> 最後更新：2026-12-29 ｜ 每筆紀錄均對應實際 Git Commit 與原始碼。  
> 未在 Repo 找到量化重測數據者，明確標記「未量化／待實機覆核」。

---

## 1. 問題總表

| # | 問題摘要 | 類型 | 對應 Commit | 驗證狀態 |
| --- | --- | --- | --- | --- |
| 1 | `src/App.tsx` 25 個 React `rules-of-hooks` 錯誤 | 靜態 / 架構 | `dd99de8` | 已驗證（Oxlint 0 errors） |
| 2 | 靜音 / 全 0 陣列被 `compareVoiceDTW` 算出假保底分（約 37%） | 演算法 / 邊界值 | `0340455`, `dd99de8` | 已驗證（Unit + Regression Test） |
| 3 | `useVoiceTuner.ts` 不支援 Web MIDI 時提前 return 導致卸載漏清 `AudioContext` | 記憶體 / 資源洩漏 | `dd99de8` | 已驗證（Code Review + Test） |
| 4 | `KORG nanoKONTROL2` 導覽鍵放開送出 `value=0` 誤觸滑桿自動學習 | 硬體整合 / 狀態競態 | `dd99de8`（Round-2） | 自動化已驗證；實體器材待複核 |
| 5 | `UI 2ver` 頁面無法用滑鼠滾輪捲動（被全域鎖死） | CSS / UX | `0fb4177` | 已驗證（E2E + 線上部署） |
| 6 | Windows 開啟 `prefers-reduced-motion: reduce` 導致 P1/P5 文字凍結或全黑 | 動畫 / 無障礙相容 | `cc11806`, `1874f09`, `6e7c9c1` | 已驗證（Verify + Push） |
| 7 | `Normal` 模式錯誤出現模糊（`blurPx` 未在低強度時歸零） | 視覺 / 數值邊界 | `7b320f2` | 已驗證（Regression Test） |
| 8 | `extension/content.js` 連觸兩次爆麥時舊字 SVG filter 殘留與 SPA 重複綁定 `play` | DOM / 事件洩漏 | `dd99de8`（Round-2） | 自動化已驗證；真實 YT 待實測 |
| 9 | `extension/content.js` 脫離擴充環境測試時 `chrome is not defined` | 測試 / 執行環境 | `dd99de8` | 已驗證（Playwright DOM Fixture） |
| 10 | Playwright Headless Shell 161 在 `chromium-restricted` 啟動崩潰 | 測試基礎設施 | `dd99de8` | 已驗證（11/11 E2E PASS） |
| 11 | P5 黑框換成 `ShysSpecPreviewStage` 後右上角舊 `▶ 播放` 按鈕脫鉤 | UI / 狀態連接 | `6e7c9c1` | 已驗證（`npm run verify` PASS） |
| 12 | `shysParamsEngine` 正弦波造成組長不喜歡的「毛毛蟲蠕動感」 | 視覺 / 需求對齊 | `f192aa3` | 已驗證（`npm run verify` PASS） |
| 13 | 筆電麥克風系統音量被鎖在 50%，收音訊號過小 | 硬體 / 音訊 | `9a4f9ec`, `232e576` | 軟體增益已實作；實機待複核 |
| 14 | `webm` 回放凍結與不同情境切換時 `<video>` 快取不同步 | 媒體 / 時鐘 | `26dd4e2`, `3bf79e6` | 已實作；實機長播待覆核 |
| 15 | 切換 `ShysSpecPreviewStage` 後 `takes.loud` 第 0 字「我」測試數值不符 | 測試資料 / 移植核對 | `b92f32d` | 已驗證（11/11 逐字 PASS） |
| 16 | `DualKineticCanvas.tsx` 進入 `FREEZE_CAPTURE` 時覆寫 `ACTIVE` 最高動能快照（見 `PULSE_LAB_AUDIT.md`） | 邏輯 / 快照緩衝 | 未修（盤點發現） | **尚未修正** |
| 17 | `DualKineticCanvas.tsx` 的 `playChargeTone()` 在 `kineticIndex > 30` 時每幀建立 `OscillatorNode` | 效能 / 音訊節流 | 未修（盤點發現） | **尚未修正** |
| 18 | YouTube 外掛右上角控制膠囊被 `.ytp-chrome-top` 蓋住無法點擊／拖滑桿（`z-index: 35` + 未 `stopPropagation()`） | CSS / 事件穿透 | `96414cc` | 已驗證（實機 Chrome + `verify`） |
| 19 | GitHub Actions `npm ci` 連續失敗（`package.json` vs `package-lock.json` 8 套件不同步 + Node 20 不相容） | CI/CD / 依賴管理 | `26a5bf4` | 已驗證（`npm ci` + CI #22 全綠） |
| 20 | Vitest v8 報告 `extension/matsCaptionCore.js` 為 `0%`（`vm.runInNewContext` 未插樁） | 測試 / 覆蓋率 | `eb2d0fa` | 已驗證（`94.73%`；總覆蓋率 `91.11%`） |
| 21 | Chrome MV3 Offscreen 載入 Whisper 報錯 `Failed to resolve module specifier "onnxruntime-web/webgpu"` + 缺 `asyncify.mjs` | MV3 / Bundling | `bd8f8a0` | 已驗證（實機 Chrome WebGPU 啟動出字） |
| 22 | 滑鼠移入 YouTube 播放器導致無 CC 影片的 ASR AI 字幕瞬間消失 | DOM / 狀態競態 | `bd8f8a0` | 已驗證（Playwright 回歸測試 + 實機） |
| 23 | GitHub Actions CI Playwright E2E 超時與 strict mode violation（彈窗關閉鈕改名 `關閉` 與 `關閉下載彈窗` 撞名） | E2E / Selector | `4528b19` | 已驗證（12/12 E2E PASS、CI #22 `1m 59s` 全綠） |

---

## 2. 代表性除錯案例詳解（面試可用）

### 案例 A：靜音全 0 陣列算出 ~37% 假高分（`src/utils/audioDTW.ts`）
- **重現步驟**：錄音期間完全不講話，傳入長度 >= 15 的全 `0` 或含 `NaN` 陣列至 `compareVoiceDTW()`。
- **Expected Behavior**：回傳 `overallScore: 0`，評級提示未偵測到有效人聲。
- **Actual Behavior**：舊邏輯未先過濾無能量訊號與非有限數值，導致靜音陣列算出約 37% 保底分。
- **Root Cause**：缺乏能量門檻（peak / voicedRatio）與 `Number.isFinite` 清洗。
- **修正方式**：加入 `cleanUserVolume` / `cleanUserPitch` 清洗，當 `length < 15`、`peakVolume < 10` 或 `voicedRatio < 0.08` 時一律直接回傳 `0%`。
- **驗證結果**：`tests/unit/audioDTW.test.ts` 與 `tests/regression/historicalBugs.test.tsx` 通過。

### 案例 B：KORG nanoKONTROL2 走帶鍵放開 `value=0` 誤綁滑桿（`src/hooks/useVoiceTuner.ts`）
- **重現步驟**：在未鎖定學習的狀況下按下並放開預設導覽鍵，控制器送出 `value=0` CC 訊號。
- **Expected Behavior**：忽略預設導覽鍵放開事件，不覆蓋音高/語速/回音滑桿映射。
- **Actual Behavior**：`value=0` 漏進未知 CC 自動學習分支，把導覽鍵誤綁定成調音滑桿；且 `learningParam` / `ccMap` 透過閉包讀取容易過時。
- **Root Cause**：預設導覽 CC 未在自動學習前攔截，且未同步維護 `learningParamRef` / `ccMapRef`。
- **修正方式**：在 Round-2 Code Review 後攔截預設導覽鍵放開事件，並同步更新 ref；另拆出無條件清理 `AudioContext` 的 `useEffect`（修復不支援 Web MIDI 時的 early return 洩漏）。
- **驗證結果**：`tests/unit/voiceTunerMidi.test.ts` 與 `tests/integration/midiToTunerAndNav.test.tsx` 通過；**實體硬體仍待展場彩排覆核**。

### 案例 C：Windows `prefers-reduced-motion: reduce` 導致舞台凍結與全黑（`ShysV2ShowcaseApp.tsx` / `ShysSpecPreviewStage.tsx`）
- **重現步驟**：在開啟「減少動態效果」的 Windows 系統瀏覽 P1/P5 區域。
- **Expected Behavior**：字體展示動畫與播放按鈕可正常逐字演出。
- **Actual Behavior**：動畫迴圈被 `prefers-reduced-motion` 攔截停在第 0 幀（`opacity: 0`），畫面呈現整片黑框或靜止不動。
- **Root Cause**：將展示用 `rAF` 播放邏輯直接綁死系統 reduced-motion 偏好。
- **修正方式**：移除對播放迴圈的阻斷，並在 `ShysSpecPreviewStage.tsx` 內建獨立 `playing` 狀態、倍速與進度條。
- **驗證結果**：Commits `cc11806` → `1874f09` → `6e7c9c1`，`npm run verify` PASS。

### 案例 D：YouTube Extension SPA 導覽重複綁定與 SVG filter 殘留（`extension/content.js`）
- **重現步驟**：在 YouTube SPA 切換影片或連續觸發兩次爆麥特效。
- **Expected Behavior**：每顆 `<video>` 僅綁定一次 `play` listener，新焦點字觸發時清除前一顆字的 SVG `filter`。
- **Actual Behavior**：切換影片重複掛載 listener，且前一顆焦點字殘留 SVG 濾鏡。
- **Root Cause**：缺少已綁定元素的 `WeakSet` 紀錄與 `lastBurstTargetSpan` 清除機制。
- **修正方式**：加入 `WeakMap`/`WeakSet` 防重綁、切換焦點字時主動清除舊 `filter`，並在觸發當下鎖定 `activeBurstScale`。
- **驗證結果**：`tests/integration/youtubeCaptionEngine.test.ts` 與 `tests/e2e/youtubeExtensionDom.spec.ts` 通過；**真實 YouTube 實機待驗證**。

### 案例 E：全域滾動鎖死影響 UI 2ver 展示頁（`index.html` / `src/index.css`）
- **重現步驟**：在新版 `UI 2ver` 首頁嘗試使用滑鼠滾輪往下瀏覽 P2～P8。
- **Expected Behavior**：正常垂直捲動並顯示滾動條。
- **Actual Behavior**：頁面無法捲動。
- **Root Cause**：舊 Kiosk 展場模式的 `overflow-hidden select-none` 與隱藏 scrollbar CSS 被寫死在全域 `html/body`。
- **修正方式**：移除全域鎖定，改為僅在 `PulseLabStationApp` 掛載時於 `body` 加上 `kiosk-locked` class（commit `0fb4177`）。
- **驗證結果**：`npm run verify` 與後續 E2E 通過。

### 案例 F：Playwright Headless Shell 161 崩潰（`playwright.config.ts`）
- **重現步驟**：執行 `npm run test:e2e` 中的 `chromium-restricted` 專案。
- **Expected Behavior**：正常啟動瀏覽器並驗證無麥克風/攝影機權限情境。
- **Actual Behavior**：Chromium 啟動即崩潰。
- **Root Cause**：`--autoplay-policy=document-user-gesture-required` 與 Chromium Headless Shell 161 不相容。
- **修正方式**：移除該 launch flag，維持預設限制權限測試。
- **驗證結果**：E2E `11 / 11` 通過（見 `docs/QA_REPORT.md`）。

### 案例 G：滑鼠移入 YouTube 播放器導致無 CC 影片的 ASR 字幕消失（`extension/content.js`）
- **重現步驟**：在無 CC 影片啟動 Deepgram ASR 後，按 F5 重整或切換影片，再將滑鼠移進播放器上方。
- **Expected Behavior**：AI 動態字幕持續顯示不受滑鼠移動影響。
- **Actual Behavior**：滑鼠一移進播放器，AI 字幕立刻被清空；移出才重新出現。
- **Root Cause**：兩層疊加——(1) `MutationObserver` 監聽整個 `.html5-video-player`，滑鼠移入觸發進度條 DOM 變動，呼叫 `readYouTubeCaptions()` 發現無 `.ytp-caption-segment` 就執行清空；(2) 重整頁面後新 `content.js` 的 `asrActive` 重置為 `false`，未收到先前的 `CAPTURE_ACTIVE`。
- **修正方式**：收到任何 `SHYS_ASR_CAPTION` / `SHYS_ASR_ACOUSTIC` 即自動還原 `asrActive = true`，並新增 `lastCaptionSource`（`'cc' | 'asr'`），限制 CC 偵測器永遠只准清空自己產生的 CC 字幕（Commit `bd8f8a0`）。
- **驗證結果**：`tests/e2e/youtubeExtensionDom.spec.ts` 新增回歸測試通過（2/2 PASS），實機確認修復。

### 案例 H：Chrome MV3 Offscreen 裸模組名稱與缺少 ONNX WASM 變體（`extension/whisperRunner.js` / `scripts/sync-extension-vendor.mjs`）
- **重現步驟**：在 `offscreen.html` 直接以 `<script type="module">` 載入 `transformers.web.min.js`。
- **Expected Behavior**：本地 Whisper 初始化並開始下載模型。
- **Actual Behavior**：先報 `Failed to resolve module specifier "onnxruntime-web/webgpu"`；打包後又報缺 `ort-wasm-simd-threaded.asyncify.mjs`。
- **Root Cause**：Chrome 瀏覽器不認得裸 npm 模組名且 MV3 禁止遠端 JS；ONNX Runtime 依環境動態抓取 `asyncify` / `jspi` WASM 變體。
- **修正方式**：用 Vite 以 ES format 打包單一本地 `whisperRunner.bundle.js`（保留 `import.meta.url` 且消除所有裸模組名），並複製全部 8 個 ONNX `.mjs/.wasm` 變體至 `extension/vendor/`，搭配 `manifest.json` `'wasm-unsafe-eval'` CSP 與 `numThreads = 1`（Commit `bd8f8a0`）。
- **驗證結果**：實機 Chrome 無錯誤啟動 WebGPU，成功即時轉錄無 CC 中文影片。

### 案例 I：GitHub Actions CI 從連續 21 次紅燈修到全綠（`26a5bf4` → `eb2d0fa` → `4528b19`）
- **重現步驟**：推送程式碼至 `main` 觸發 `.github/workflows/ci.yml`。
- **Expected Behavior**：`npm ci` → `lint` → `typecheck` → `format:check` → `test:coverage` → `build` → `test:e2e` 全數綠燈。
- **Actual Behavior**：依序踩中 3 個真實 CI 問題：(1) `package.json` 與 `package-lock.json` 有 8 個 `devDependencies` 不同步＋`ci.yml` Node 20 不相容 `vitest 5 / jsdom 31`；(2) `matsCaptionCore.js` 透過 `vm.runInNewContext` 跑測試導致 v8 覆蓋率 `0%`，拉低總覆蓋率至 `68.48% < 80%`；(3) 下載彈窗關閉鈕改名 `關閉`，造成 Playwright 超時與 strict mode 與 `關閉下載彈窗` 撞名。
- **修正方式**：對齊 `package.json` 並升 CI Node 至 `22`（`26a5bf4`）→ 改原生 ESM `import` 並補實質測試將覆蓋率拉至 `91.11% / 75.25%`（`eb2d0fa`）→ E2E 改 `exact: true` 並驗證 `.zip` 連結（`4528b19`）。
- **驗證結果**：GitHub Actions **Run #22 全綠通過（`1m 59s`，68/68 Vitest + 12/12 Playwright E2E）**，未降低任何門檻。
