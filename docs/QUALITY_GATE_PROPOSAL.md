# SHYS — Quality Gate & Double Verification System 技術企劃書 (`QUALITY_GATE_PROPOSAL.md`)

> [!IMPORTANT]
> **階段 0 嚴格唯讀確認**：本企劃書基於對目前 Repository 的實際掃描與靜態檢測結果撰寫，**尚未修改任何產品程式碼、設定檔或安裝任何套件**。待你審閱並拍板 A/B 決策後，才會進入實作階段（且正式實作時亦會將本文件同步寫入專案 `docs/QUALITY_GATE_PROPOSAL.md`）。

---

## 一、Repository 現況盤點報告（Empirical Audit Baseline）

### 1. Git 與協作狀態
* **Branch / Commit**：`main` @ `b4b3f7d`（`Your branch is up to date with 'origin/main'`）
* **Working Tree**：`clean`（無未提交變更）
* **Remote**：`https://github.com/yo-yo0613/pulse-lab-station.git`
* **組員並行開發風險區**（禁止擅自覆蓋）：
  * `@林科余`：首頁 Logo／簡介排版 ＋ 弧形選單／輪軸修改（涉及 `SeeHowYouSpeakApp.tsx` Page 1/Page 2 視圖層）
  * `@妤安`：文字效果 JSON 檔規格 ＋ 專題介紹頁與 YouTube 外掛影片輪播
  * `@耶穌養在地球的魚`：首頁與專題介紹文案

### 2. 既有品質工具、測試與 CI/CD 實測結果

| 檢查維度 | 現有工具 / 設定 | 實測執行指令 | 實測結果（真實數據） | 現況診斷 |
| :--- | :--- | :--- | :---: | :--- |
| **Type Check** | `typescript ~6.0.2` (`tsconfig.app.json` + `tsconfig.node.json`) | `npx tsc -b --pretty false` | **PASS** (`exit 0`) | 已開啟 `noUnusedLocals`、`noUnusedParameters`，但**未開啟 `strict: true`** 與 `noImplicitAny`。 |
| **Lint (全庫)** | `oxlint ^1.81.0` (`.oxlintrc.json`) | `npm run lint` (`oxlint`) | **FAIL** (`exit 1`)<br>**28 errors, 574 warnings** | 未設定 `ignorePatterns`，誤掃描 `public/models/wasm/vision_wasm_internal.js`（8,400 行壓縮檔）與 `dist/`。 |
| **Lint (僅源碼)** | `oxlint` (`react`, `typescript`, `oxc`) | `npx oxlint src extension` | **FAIL** (`exit 1`)<br>**25 errors, 49 warnings** | `src/App.tsx` 存在 **25 個真實 `react-hooks(rules-of-hooks)` 錯誤**（條件式提前 `return` 後才呼叫 24 個 Hooks）。 |
| **Format Check** | 無（未安裝 Prettier / Oxfmt） | — | **NOT CONFIGURED** | 無統一縮排、引號與換行檢查。 |
| **Unit / Component / Integration Test** | 無（0 個 `*.test.*` / `*.spec.*`） | — | **0 tests / 0% coverage** | 核心演算法、MIDI、音訊狀態機完全無自動化回歸保護。 |
| **E2E / Stress / Performance Test** | 無（未安裝 Playwright / Lighthouse CI） | — | **NOT CONFIGURED** | 過去完全依賴人工錄影與 `vite build` 成功推論功能正常。 |
| **Security Audit** | `npm audit` | `npm audit` | **BLOCKED Locally** (`403 Forbidden` by local registry policy) | 本機受網路策略阻擋 `/-/npm/v1/security/audits/quick`，需於 GitHub Actions CI 環境執行並誠實標記本機狀態。 |
| **CI/CD** | 僅 `vercel.json`（無 `.github/workflows/`） | — | **NOT CONFIGURED** | Push 後直接觸發 Vercel `npm run build`，即使 `oxlint` 有 25 個 Error 仍會照常部署上線。 |
| **AGENTS.md / 專案 Rules** | 專案目錄無 `AGENTS.md`、無 `.agents/rules/` | — | **NOT CONFIGURED** | 缺乏專案級永久約束，導致每次對話需手動重複提醒品質門檻。 |

### 3. 測試覆蓋缺口矩陣（Coverage Gap Matrix）

| 模組檔案 | 程式碼規模 | 目前覆蓋率 | 高風險未覆蓋邏輯 |
| :--- | :---: | :---: | :--- |
| [audioDTW.ts](file:///C:/Users/14L1/Desktop/互動創意設計/src/utils/audioDTW.ts) | 138 行 | 0% | 全 0 靜音陣列（長度 ≥ 15 時仍會算出 ~37% 假分數）、`NaN`/`Infinity` 傳染、`targetLen=1` 除以 0。 |
| [matsPhysics.ts](file:///C:/Users/14L1/Desktop/互動創意設計/src/core/matsPhysics.ts) | 89 行 | 0% | Sigmoid 字重映射、延音拉伸箝位、HNR 模糊度、爆麥閾值邊界。 |
| [useVoiceTuner.ts](file:///C:/Users/14L1/Desktop/互動創意設計/src/hooks/useVoiceTuner.ts) | 440 行 | 0% | Web Audio 回授迴路節點釋放、MIDI CC 預設映射、CC 互斥導覽、500ms 防連跳、`localStorage` 存取異常。 |
| [useAudioAnalyzer.ts](file:///C:/Users/14L1/Desktop/互動創意設計/src/hooks/useAudioAnalyzer.ts) | 1,008 行 | 0% | 85Hz 高通＋`1x~12x` 增益、15 秒環形緩衝邊界、16-bit WAV 封裝、Blob URL 釋放、自相關 F0 與 HNR。 |
| [useWebcamGesture.ts](file:///C:/Users/14L1/Desktop/互動創意設計/src/hooks/useWebcamGesture.ts) | 228 行 | 0% | 鏡像手腕速度閾值、`900ms` 揮手冷卻、`850ms` 舉手確認進度環、`allowSwipe` 選片頁鎖定、MediaStream 關閉。 |
| [useOmniInput.ts](file:///C:/Users/14L1/Desktop/互動創意設計/src/hooks/useOmniInput.ts) | 291 行 | 0% | `350ms` 狀態轉移互斥閥門、`event.repeat` 簡報筆連發攔截、BroadcastChannel 同步。 |
| [SeeHowYouSpeakApp.tsx](file:///C:/Users/14L1/Desktop/互動創意設計/src/components/SeeHowYouSpeakApp.tsx) | 3,379 行 | 0% | 單頁三階錄音室狀態機、2s 黑屏校準計時器、KTV 4 點倒數、雙軌接力配音、無開口原片試玩與 0% 計分隔離。 |
| [KineticTypography.tsx](file:///C:/Users/14L1/Desktop/互動創意設計/src/components/KineticTypography.tsx) | 653 行 | 0% | 字數自適應 `dynamicMaxScale`（防 20~27 字撞車）、IMPULSE SVG 濾鏡閘門、調音參數幾何映射。 |
| [content.js](file:///C:/Users/14L1/Desktop/互動創意設計/extension/content.js) | 530 行 | 0% | YouTube CC 逐字差集更新、4 秒有聲滑動標準化、`.ad-showing` 廣告隔離、特效完整生命週期（目前會跑一半被截斷）。 |

---

## 二、Audit 發現的 6 大真實隱性問題（Verified Hidden Pitfalls）

以下 **6 個問題皆為本次掃描程式碼實際抓到的現存缺陷**（附確切行號），在 2 小時展演或評審連續操作下極易爆發：

### 隱性問題 01：`useVoiceTuner.ts` 的 Web Audio 回授迴路（Cyclic Feedback Graph）永久記憶體與 DSP 洩漏
* **確切位置**：[useVoiceTuner.ts](file:///C:/Users/14L1/Desktop/互動創意設計/src/hooks/useVoiceTuner.ts#L224-L242) 與 [useVoiceTuner.ts](file:///C:/Users/14L1/Desktop/互動創意設計/src/hooks/useVoiceTuner.ts#L171-L185)
* **真實風險**：`playTunedUrl()` 每次重播時都會新建 `delay -> lpFilter -> feedback -> delay` 的閉環圖並連上 `ctx.destination`，但 `stopTunedAudio()` 與 `source.onended` **只斷開了 `source`**，未斷開 `feedback`、`delay`、`lpFilter` 與 `wetGain`。依 W3C Web Audio 規範，含有非零增益閉環且連向 `destination` 的子圖具有無限尾音生命週期，**永遠不會被 GC 回收**！在結算頁每 6 秒自動循環重播一次，展演 2 小時將累積超過 **6,000 個活躍音訊節點**，加上 `bufferCacheRef` 無上限快取舊 `blob:` 解碼後的 `AudioBuffer`，終將導致爆音破音與分頁崩潰。
* **防線與測試**：在 `stopTunedAudio()` 與 `onended` 完整 `disconnect()` 所有效果節點；對 `bufferCacheRef` 實施 LRU 上限（例如最多保留 6 筆，並在 `blob:` 失效時淘汰）；於 Unmount 時關閉 `audioCtxRef`；並用 Stress Test 連續呼叫 200 次驗證活躍節點與記憶體平穩。

### 隱性問題 02：`src/App.tsx` 違反 React Hooks 鐵律（現存 25 個 Oxlint Error）導致切換模式必崩潰
* **確切位置**：[App.tsx](file:///C:/Users/14L1/Desktop/互動創意設計/src/App.tsx#L51-L99)
* **真實風險**：`App()` 在第 51～61 行與第 74 行（`if (appMode === 'speak') return <SeeHowYouSpeakApp ... />`）提前 `return`，導致第 90～246 行的 24 個 Hooks 變成條件式呼叫。一旦觸發 `onSwitchMode` 切換至 `pulse` 模式，React 會立即拋出 `Rendered more hooks than during the previous render` 白屏死當。
* **防線與測試**：將 `PulseLabStationApp` 拆為獨立子元件，讓 `App.tsx` 成為純粹的頂層路由分發器，徹底消滅全部 25 個 `rules-of-hooks` 錯誤，並在 `.oxlintrc.json` 排除 `dist/**` 與 `public/models/wasm/**`，讓 `npm run lint` 真正成為 **0 errors** 硬門檻。

### 隱性問題 03：`START.` 黑屏 2 秒校準與 Toast 未納管計時器，快速連點／略過會把玩家從錄音室「抓回選片頁」
* **確切位置**：[SeeHowYouSpeakApp.tsx](file:///C:/Users/14L1/Desktop/互動創意設計/src/components/SeeHowYouSpeakApp.tsx#L1925-L1941)
* **真實風險**：按下 `START.` 後啟動了兩個裸 `window.setTimeout`（1000ms 與 2100ms），但 **ID 完全沒存入 Ref，按「略過直接選片 →」時也沒有 `clearTimeout`**！若玩家在 `0.3s` 點擊「略過」並迅速在 `1.5s` 點進某部影片開始看情境，到了 `2.1s` 殘留的 Timer 就會強制執行 `setSpeakState('PROMPT_VIDEO')`，把玩家莫名其妙踢回選片頁！連點兩次 `START.` 也會疊加雙倍 Timer。
* **防線與測試**：所有跨狀態計時器統一納入 `calibTimersRef` 與 Unmount 清理函式，點擊「略過」或離開 `LANDING` 時立即清除；新增 Playwright E2E「快速連點 START 與秒按略過進錄音室」回歸測試。

### 隱性問題 04：`compareVoiceDTW` 缺乏靜音能量檢查與 `NaN`/`Infinity` 防護，單元層級靜音仍拿 37% 分數
* **確切位置**：[audioDTW.ts](file:///C:/Users/14L1/Desktop/互動創意設計/src/utils/audioDTW.ts#L69-L108)
* **真實風險**：
  1. `compareVoiceDTW` 只檢查 `userVolume.length < 15`；若傳入 30 幀全為 `0` 的靜音 `Float32Array(30)`，因與參考曲線距離約 `30`，會算出 **`overallScore ≈ 37%`**！目前全靠 UI 層 `hasDetectedSpeech` 攔截，一旦 `micGain` 拉到 `12x` 讓某 1 幀突波誤觸 `hasDetectedSpeech = true`，沒說話的玩家仍會拿到 35%~45% 的假分數。
  2. 若輸入含 `NaN` 或 `Infinity`，`Math.min(Infinity, NaN)` 會回傳 `NaN`，直接讓結算頁出現 **`NaN%`**；`resampleArray(src, 1)` 亦會因除以 `0` 產生 `NaN`。
  3. **原片試玩與有效錄音邊界**：V3.1 新增「未偵測人聲時在 Step 3 播原片試玩調音」，必須在程式碼與測試中嚴格鎖死：試玩原片絕不可污染 `hasDetectedSpeech` 或 `userRecordedVolume`。
* **防線與測試**：在 `compareVoiceDTW` 內部加入有效能量佔比門檻（有聲幀不足直接 `0%`）與非有限數值清洗（`Number.isFinite`）；建立完整邊界值 Unit Test +「無開口進 Step 3 推 MIDI 試玩後按確定仍必須為 0%」Integration Test。

### 隱性問題 05：YouTube 擴充功能為封閉 IIFE 且缺乏完整動畫包絡線（造成 `@Luka` 待辦的「特效跑一半」問題）與 JSON Schema 驗證
* **確切位置**：[content.js](file:///C:/Users/14L1/Desktop/互動創意設計/extension/content.js#L1-L2) 與 [content.js](file:///C:/Users/14L1/Desktop/互動創意設計/extension/content.js#L420-L455)
* **真實風險**：
  1. `extension/content.js` 全寫在匿名 IIFE 內，無法被 Vitest 匯入測試；且與主站 `src/core/matsPhysics.ts` 並未真正共用計算函式。
  2. 爆炸特效 `spikeSvgEl` 缺乏獨立的 **進場（Attack）→ 維持（Sustain）→ 退場（Decay）時間包絡線**，只要下一幀音量低於閾值就瞬間 `opacity = 0`，換行時未跑完的字也被直接洗掉。
  3. 即將對接 `@妤安` 的「文字效果 JSON 檔」，目前尚無執行期 Schema 驗證器（若 JSON 缺欄位、型別錯誤或數值超界會直接弄壞樣式）。
* **防線與測試**：抽出可測試的純邏輯核心（字幕差集、有聲標準化、特效 ADSR 完整生命週期計時器、文字效果 JSON Validator & Clamp Parser），讓特效一旦觸發就保證跑完完整 `Attack -> Hold -> Release` 週期才退場，並用 Vitest + 本機 YouTube DOM Fixture E2E 雙重驗證。

### 隱性問題 06：無頭瀏覽器（Headless CI）的硬體權限模擬失真，以及與組員改版撞檔風險
* **真實風險**：
  1. GitHub Actions Linux Runner 沒有實體麥克風、Webcam、MIDI 控制器與 GPU（`poseDetector.ts:84` 指定 `delegate: 'GPU'` 在無 WebGL 環境會卡 3.5 秒超時才降級）。
  2. 若全域開啟 `--use-fake-ui-for-media-stream`，就會**測不到「使用者拒絕麥克風／拒絕 Webcam／Autoplay 被擋」**的錯誤處理分支！
  3. 組員正準備修改首頁文案與弧形選單，若 E2E 測試綁死中文文案或深層 CSS class，組員一改 UI 測試就會全碎；若我們大幅重寫 `SeeHowYouSpeakApp.tsx` 也會造成嚴重 Git 衝突。
* **防線與測試**：
  1. Playwright 拆分為兩個 Project：`chromium-granted`（注入可控 Web Audio 合成波形、虛擬 Web MIDI Bus、Fake MediaStream）與 `chromium-restricted`（明確拒絕 Mic/Cam 權限、阻擋有聲 Autoplay），兩套情境都自動化實測！
  2. 嚴守最小侵入原則：在現有互動元件補上語意穩定的 `data-testid`（如 `data-testid="landing-start-btn"`），**不改動組員負責的版面與文案**；並將 Mock 測試結果與實體硬體（`KORG nanoKONTROL2`、HDMI 大螢幕、現場麥克風）人工驗收清單明確分開記錄。

---

## 三、5 個關鍵 A/B 技術決策（請審閱拍板）

| 決策編號 | 決策主題 | 選項 A（推薦方案） | 選項 B（替代方案） | 推薦理由 |
| :--- | :--- | :--- | :--- | :--- |
| **決策 1** | **程式碼格式化工具（Format Check）** | **安裝標準 `prettier`**（設定 `.prettierrc` + `.prettierignore`），先以 `format:check` 驗證新增/修改檔案或一次性獨立 Commit 格式化 | 改用實驗性 `oxfmt` 或不裝 Formatter | 你的規格表指定 Prettier，生態最成熟、GitHub Actions 與 VS Code 零摩擦支援；注意須把全庫首次 Format 與邏輯修改拆開（或先鎖定 `tests/`、`docs/` 與異動檔），避免製造幾千行 diff 干擾組員合併。 |
| **決策 2** | **首次 Prettier 套用範圍（防組員 Git 衝突）** | **分階段啟用**：`.prettierrc` 立即建立，`format:check` 先強制檢查所有 `tests/**`、`docs/**`、`src/core/**`、`extension/**` 及新修改檔案；待組員今晚合完首頁/輪軸後再跑全庫 `prettier --write src/` | 現在立刻對 3,379 行的 `SeeHowYouSpeakApp.tsx` 全檔跑 `prettier --write` | 完美遵守 **規定 0.6「不得直接覆蓋/干擾組員正在開發的內容」**，避免 `@林科余` 與 `@妤安` 今晚合併時撞出上千行空白字元衝突。 |
| **決策 3** | **YouTube 擴充功能可測試性架構** | **同源雙用核心（Testable Core + MV3 Loader）**：在 `extension/` 建立零外部打包依賴、同時支援瀏覽器全域載入與 Vitest ESM `import` 的純邏輯模組（如 `extension/matsCaptionCore.js`），`manifest.json` 依序載入 `["matsCaptionCore.js", "content.js"]` | 為 `extension/` 另外引入 Webpack/Rollup 多重打包管線 | Chrome「載入未封裝項目」依然 **免編譯秒開即測**，同時 Vitest 可以 100% 直接單元測試 YouTube 字幕差集、自行標準化與完整特效生命週期！ |
| **決策 4** | **`verify` vs `verify:full` 與 `npm audit` 分層策略** | **`npm run verify`（日常必跑，< 45 秒）**：`lint` + `typecheck` + `format:check` + `test:unit` + `test:integration` + `build`<br>**`npm run verify:full`（提交/展前完整關卡）**：`verify` + `test:e2e` + `test:stress`（快速壓力批次）+ `test:performance` + `security:audit`（本機若遇網路策略 403 誠實標記 `BLOCKED_BY_NETWORK_POLICY`，於 GitHub Actions 強制執行） | 把耗時數分鐘的 E2E、Stress 與需連外網的 `npm audit` 全部塞進日常 `npm run verify` | 兼顧日常開發速度與發佈嚴謹度，且誠實面對本機 Sandbox/Proxy 對 npm audit endpoint 的 403 限制，絕不偽造 PASS。 |
| **決策 5** | **Second-Round Independent Code Review 執行機制** | **真實獨立 Sub-agent 審查**：每次完成第一輪測試後，啟動獨立的唯讀 `research` Sub-agent 扮演嚴格的 **QA / Security / Reliability Reviewer**，只讀 `git diff`、測試碼與需求規格來挑錯（Stale Closure、Race、Leak、假測試），主 Agent 修正完再出最終報告 | 同一個 Agent 在同一個 Context 自己寫完自己順便看一眼 | 本環境原生支援 `invoke_subagent(TypeName: "research")`，使用獨立 Context 的 Sub-agent 審查能真正做到「不看第一輪成功摘要、獨立抓漏」的 Double Verification！ |

---

## 四、預計新增的套件與檔案清單

### 1. 預計安裝的 `devDependencies`（不影響正式版 Bundle 大小）
* **單元／元件／整合測試與覆蓋率**：`vitest`、`@vitest/coverage-v8`、`jsdom`、`@testing-library/react`、`@testing-library/jest-dom`、`@testing-library/user-event`
* **端對端／壓力／RWD／效能測試**：`@playwright/test`
* **格式檢查**：`prettier`
*(註：因專案使用最新 `vite ^8.3.0`、`react ^19.2.8` 與 `typescript ~6.0.2`，安裝時將驗證 peerDependencies 相容性，並於 `vitest.config.ts` 獨立配置 `jsdom` 環境。)*

### 2. 預計建立／更新的目錄與檔案結構

```plaintext
互動創意設計/
├── AGENTS.md                              # [新增] 專案級永久 AI 開發與 Quality Gate 強制規則（Antigravity 自動載入）
├── .oxlintrc.json                         # [更新] 排除 dist / wasm 壓縮檔，強化 unused-vars、no-explicit-any、hooks 規則
├── .prettierrc.json                       # [新增] 統一格式規範
├── .prettierignore                        # [新增] 排除壓縮檔、模型與建置產物
├── vitest.config.ts                       # [新增] Unit / Integration / Coverage (v8) 設定
├── playwright.config.ts                   # [新增] Granted / Restricted 雙權限專案 + 6 組展演 RWD 解析度矩陣
├── package.json                           # [更新] 補齊 Section 10 統一 npm scripts (lint, typecheck, test:*, verify, verify:full)
├── .gitignore                             # [更新] 忽略 coverage/, playwright-report/, test-results/
├── src/
│   ├── App.tsx                            # [修正] 拆分 PulseLab 子元件，根除 25 個 Rules-of-Hooks 崩潰錯誤
│   ├── core/
│   │   ├── matsPhysics.ts                 # [強化] 補齊極端值/NaN 防護與字體變形上下限契約
│   │   └── textEffectSchema.ts            # [新增] 文字特效 JSON 解析、Schema 驗證、Clamp 與 ADSR 完整生命週期計算器
│   ├── utils/
│   │   └── audioDTW.ts                    # [修正] 補齊 NaN/Infinity 清洗、targetLen=1 防護、靜音能量 0% 硬門檻
│   └── hooks/ & components/               # [最小侵入修正] 修補 useVoiceTuner 回授節點洩漏、START 計時器清理與必要 data-testid
├── extension/
│   ├── matsCaptionCore.js                 # [新增] 可被 Vitest 直接測試的字幕差集、自行標準化與完整特效生命週期核心
│   ├── content.js                         # [更新] 串接 matsCaptionCore，修復特效「跑一半」截斷問題
│   └── manifest.json                      # [更新] content_scripts 載入順序 ["matsCaptionCore.js", "content.js"]
├── tests/
│   ├── setup.ts                           # Web Audio / Web MIDI / MediaStream / localStorage 可重現測試樁
│   ├── fixtures/
│   │   ├── audioCurves.ts                 # 標準人聲、全靜音、爆音、NaN 異常波形、雙軌接力測試資料
│   │   ├── effectPresets.json             # 合法與非法文字效果 JSON 測試樣本
│   │   └── youtubePlayerFixture.html      # 可控本機 YouTube 播放器 + CC 字幕 + .ad-showing 廣告狀態 DOM Fixture
│   ├── unit/
│   │   ├── audioDTW.test.ts               # 計分、0% 靜音、NaN/Infinity、極短/極長序列
│   │   ├── matsPhysics.test.ts            # 音量/音高/語速/混響/爆炸參數轉換與上下限
│   │   ├── voiceTunerMidi.test.ts         # MIDI CC 映射、Learn、localStorage 持久化、按鍵按下/放開/500ms 冷卻、節點釋放
│   │   ├── webcamGesture.test.ts          # 揮手速度、900ms 冷卻、850ms 舉手確認、選片頁鎖定
│   │   ├── timelineAndKtv.test.ts         # 字幕時間軸、scriptCues、KTV 4 顆倒數圓點狀態轉換
│   │   └── textEffectLifecycle.test.ts    # 文字特效 JSON 驗證與進場/維持/退場（不跑一半）完整週期
│   ├── integration/
│   │   ├── micToTypography.test.tsx       # 麥克風 -> AudioAnalyzer -> KineticTypography
│   │   ├── midiToTunerAndNav.test.tsx     # MIDI CC -> 調音引擎 & 字體變形；MIDI 導覽 -> OmniInput 切頁
│   │   ├── recordingAndFallback.test.tsx  # 錄音 -> WAV -> 結算回放；無開口原片試玩絕不誤判為有效錄音（仍為 0%）
│   │   └── youtubeCaptionEngine.test.ts   # YouTube 字幕連續更新、換行與廣告插播下的完整動畫播放
│   ├── regression/
│   │   └── historicalBugs.test.tsx        # 針對歷史 Bug（無聲有分、短片回放疊音、START 略過抓回、CC40~42 撞號、27 字重疊）專屬回歸保護
│   ├── e2e/
│   │   ├── fullFlowAndPermissions.spec.ts # 首頁->校準->選片->倒數->錄音->看效果->調音->結算->重玩 + 拒權限/擋 Autoplay/無說話
│   │   ├── rwdAndExhibition.spec.ts       # 6 種展演解析度（390×844 至 3840×2160 4K）不重疊、不裁切、HUD 不擋按鈕檢查
│   │   └── youtubeExtensionDom.spec.ts    # 本機 YouTube Fixture 測試字幕更新、換片、廣告與重整設定恢復
│   ├── stress/
│   │   └── interactiveSoak.spec.ts        # 切片 100 次、完整流程 30 次、高頻 MIDI CC 連發、多模態併發與可配置 30/60/120m Soak Test
│   └── performance/
│       └── baselineMetrics.spec.ts        # Playwright + Chrome CDP 實測 FPS / Frame Time / Long Tasks / JS Heap 成長率 / 載入耗時
├── docs/
│   ├── QUALITY_GATE_PROPOSAL.md           # 本企劃書正式入庫版
│   ├── QUALITY_GATE.md                    # 品質關卡標準、DoD 與禁止事項
│   ├── TESTING.md                         # 各層測試執行指南（含 Soak Test 與 Mock vs 實體硬體說明）
│   ├── REGRESSION_CHECKLIST.md            # 12 大受保護核心功能回歸清單
│   ├── EXHIBITION_CHECKLIST.md            # HDMI 大螢幕、KORG nanoKONTROL2、指向麥克風、現場燈光人工驗收表
│   └── QA_REPORT.md                       # 實測 Baseline 數據、覆蓋率、效能紀錄與未決問題追蹤報告
└── .github/
    └── workflows/
        └── ci.yml                         # Push/PR 自動跑 Install -> Lint -> Typecheck -> Unit -> Integration -> E2E -> Build (+ 手動 Stress workflow_dispatch)
```

---

## 五、分階段實作順序（Phased Implementation Roadmap）

核准後將嚴格依以下 **7 個階段** 循序執行，確保每一步皆可驗證且不干擾組員：

1. **Stage 1 — Static Gate 歸零與基礎建設**：
   * 安裝測試與格式套件；配置 `.oxlintrc.json`、`.prettierrc.json`、`vitest.config.ts`、`playwright.config.ts` 與 `package.json` 統一 scripts。
   * 修復 `src/App.tsx` 25 個 Rules-of-Hooks 錯誤，讓 `npm run lint` 與 `npm run typecheck` 達到真實 **0 errors**。
2. **Stage 2 — 關鍵隱性 Bug 修補與可測試核心抽取**：
   * 修補 `useVoiceTuner.ts` 回授節點洩漏與 `AudioBuffer` LRU 快取、`audioDTW.ts` 靜音能量門檻與 `NaN` 防護、`SeeHowYouSpeakApp.tsx` `START.` 計時器洩漏。
   * 建立 `src/core/textEffectSchema.ts` 與 `extension/matsCaptionCore.js`，修復 YouTube 字幕特效「跑一半被截斷」的生命週期問題（順便完成 `@Luka` 今晚的分工待辦！）。
3. **Stage 3 — Unit + Integration + Regression Tests 建置與覆蓋率達標**：
   * 完成 `tests/unit/*`、`tests/integration/*`、`tests/regression/*`，實測 `npm run test:coverage` 並驗證核心計分／時間軸／MIDI Mapping 模組覆蓋率 **≥ 90%**。
4. **Stage 4 — Playwright E2E + 6 解析度 RWD + YouTube Fixture 驗證**：
   * 完成雙權限環境（Granted / Restricted）E2E 測試、6 組解析度（含 `1366×768` 筆電與 `3840×2160` 4K 大螢幕）視覺邊界檢查與本機 YouTube DOM Fixture 自動化測試。
5. **Stage 5 — Stress / Memory Leak 壓力測試與 Performance Baseline 實測**：
   * 執行「連續切片 100 次」、「完整流程 30 次」、「高頻 MIDI CC 洪水 + 多輸入併發」，並透過 Chrome CDP `Performance.getMetrics` 實測真實 FPS、Frame Time、Long Tasks 與 JS Heap 變化，寫入 `docs/QA_REPORT.md`（附 30/60/120 分鐘 Soak Test 啟動參數）。
6. **Stage 6 — CI/CD 與永久專案規則落地**：
   * 建立 `.github/workflows/ci.yml`、`AGENTS.md` 與 `docs/*.md` 五份永久品質文件，提出 GitHub Branch Protection 與 Vercel 部署保護設定建議（不擅自改動遠端設定）。
7. **Stage 7 — Double Verification（獨立 Sub-agent 第二輪審查）與 12 項完整報告交付**：
   * 執行 `npm run verify:full` 取得第一輪實測紀錄。
   * 啟動獨立 `research` Sub-agent 對全部 `git diff` 與測試有效性進行嚴格 Code Review，修補第二輪發現的所有問題後重跑驗證，依 **Section 15 的 12 點格式** 輸出完整實測報告（**絕不自動 `git push`**）。

---

## 六、驗收標準與 Definition of Done 承諾

* `npm run lint`（Oxlint）與 `npm run typecheck`（`tsc -b`）真實 **0 errors**，且零新增無故 `@ts-ignore` / `eslint-disable`。
* 核心演算法／時間軸／MIDI Mapping 測試覆蓋率 **≥ 90%**；整體可測試邏輯模組達高覆蓋率並誠實公布 `v8` 實測報表。
* 所有歷史踩雷點（無聲拿分、原片試玩誤計分、短片疊音、START 略過抓回、MIDI 推桿與導覽撞號、YouTube 特效跑一半、2 小時音訊節點洩漏）皆有對應自動化測試保護。
* 嚴格區分 **「自動化 Mock 驗證 PASS」** 與 **「需現場實體硬體（HDMI 大螢幕、`KORG nanoKONTROL2`、指向麥克風）人工驗收項目」**，絕不虛報或捏造任何效能與測試數據。
* 完成前絕不執行 `git push` 或觸發正式環境部署。
