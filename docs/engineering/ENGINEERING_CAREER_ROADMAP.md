# ENGINEERING_CAREER_ROADMAP.md — SHYS 工程能力補強與實習競爭力提升計畫

> **盤點對象**：僅限本 Repository（**See How You Speak / SHYS**，`main` HEAD `09974bd`，共 83 commits）；不假設可存取魔術方塊計時器 Repository。  
> **文件狀態**：**已拍板（`1A / 2B / 3A / 4A`）** — 決策 2 採 **方案 B（完整實作無 CC 影片 ASR 雙模式）**，決策 4 採 **Level 3 蘇格拉底導師模式（Hint 1→3）**。  
> **求職定位**：2027 下學期申請 **QA / SWE / SDET / Frontend / Full Stack Intern**（近期優先對齊 **Appier QA / Ads Live Testing**，同時確保所有能力可轉移至其他科技公司）。  
> **時間約束**：每日工程總時間 1–2 小時由「SHYS + 魔術方塊計時器」**共享**；本計畫為 SHYS 分配 **每週 3–5 小時（6–8 週共約 24–36 小時）**，避免過載。

---

## 1. 目前 SHYS 專案架構與技術盤點

### 1.1 已實作與驗證現況（嚴格區分 `Planned` / `Implemented` / `Tested` / `Verified`）
| 模組 / 能力 | 對應路徑 | 目前狀態 | 實際證據 |
| --- | --- | --- | --- |
| UI 2ver 展示站 + 純白 Canvas 2D 原型移植 | `src/components/shys-v2/`, `src/core/shysExactEngine.ts`, `shysCanvasRenderer.ts` | **Verified（自動化）** | `npm run verify` PASS；`takes.loud` 11/11 Golden Test 通過 |
| 聲學分析、DTW 評分與靜音 `0%` 防呆 | `src/hooks/useAudioAnalyzer.ts`, `src/utils/audioDTW.ts` | **Tested（自動化）；實機待測** | `audioDTW.ts` 覆蓋率 `92.47% Stmts`；實機麥克風未簽核 |
| KORG nanoKONTROL2 Web MIDI + 統一事件匯流排 | `src/hooks/useVoiceTuner.ts`, `src/hooks/useOmniInput.ts` | **Tested（Mock）；硬體未驗** | `useOmniInput` `93.28%`、`useVoiceTuner` `57.14%`；實體器材未簽核 |
| MediaPipe Webcam 手勢控制 | `src/hooks/useWebcamGesture.ts`, `src/services/poseDetector.ts` | **Tested（Mock）；實機未驗** | `65.94% Stmts`；展場燈光未簽核 |
| YouTube Chrome Extension MV3（純白 Canvas 2D） | `extension/content.js`, `matsCaptionCore.js`, `popup.html`, `public/downloads/shys-youtube-extension.zip` | **Tested（DOM Fixture）；真實 YT 待測** | Commit `09974bd`；Playwright Fixture 1/1 PASS，真實 YouTube 頁待實測 |
| Quality Gate & GitHub Actions CI | `.github/workflows/ci.yml`, `vitest.config.ts`, `playwright.config.ts` | **Implemented；CI 覆蓋率未達標** | Commit `26a5bf4` 已修 `npm ci` 與 Node 22；但整體覆蓋率 `68.48% / 59.01%` 仍低於門檻 `80% / 70%` |
| Pulse Lab 30 秒 Kiosk 模式 | `src/components/DualKineticCanvas.tsx`, `src/services/soundEngine.ts`, `posterExporter.ts` | **Implemented（含 2 個已盤點未修 Bug）** | 詳見 `docs/engineering/PULSE_LAB_AUDIT.md`（快照覆寫、`playChargeTone` 缺節流） |
| 無 CC 影片 ASR 雙模式 | `docs/PROJECT_PROPOSAL_SHYS_ASR_FALLBACK.md` | **Planned** | 僅完成企劃書，尚未實作 |

### 1.2 現有工程文件盤點（`docs/engineering/`）
- **已建立（9 份）**：`SYSTEM_ARCHITECTURE.md`、`ENGINEERING_GAP_ANALYSIS.md`、`TECHNICAL_DECISIONS.md`、`TROUBLESHOOTING_LOG.md`、`TESTING_STRATEGY.md`、`RELIABILITY_AND_SECURITY.md`、`DEPLOYMENT_AND_CICD.md`、`INTERVIEW_PREPARATION.md`、`PULSE_LAB_AUDIT.md`。
- **尚未建立（對照需求第 10 節，待後續依實際證據產出）**：`QA_TEST_PLAN.md`、`TEST_CASES.md`、`TEST_RESULTS.md`、`BUG_REPORTS.md`、`PERFORMANCE_REPORT.md`、`SKILL_MATRIX.md`、`LEARNING_PROGRESS.md`、`INTERVIEW_PREPARATION_SWE.md`、`INTERVIEW_PREPARATION_QA.md`、`INTERVIEW_PREPARATION_SDET.md`。

---

## 2. QA / SWE / SDET 與 Appier 專項能力對照（Skill Gap Matrix）

| 職位維度 | 核心能力項目 | SHYS 現況 | 缺口說明 |
| --- | --- | --- | --- |
| **QA** | Test Case Design（BVA / EP）、Regression、Exploratory | **部分具備** | 有自動化測試，但缺正式「人寫的」`QA_TEST_PLAN.md`、`TEST_CASES.md`（邊界值／等價類）與標準 Bug Report（含重現步驟、Log、Network 證據） |
| **QA（Appier 專項）** | HTTP / DevTools Network / Charles / Postman / 廣告追蹤驗證（Impression / Click / Landing Page / VAST / MRAID / OpenRTB 概念） | **尚未具備** | SHYS 是純前端影音，幾乎沒有 HTTP Tracking、Webhook、Mock API 驗證經驗；需建立輕量「本機 Ad Tracking Sandbox」補足 |
| **SWE** | 架構分離、非同步競態、資源清理、錯誤處理、Git Workflow | **已具備基礎** | 需強化 Code-splitting（主 bundle `822 kB`）、`npm audit` 處理、以及**本人獨立不靠 AI 修改與解說**（Level 3） |
| **SDET** | Unit / Integration / Playwright E2E / Mocking / Coverage / CI | **已具備雛形** | Coverage `68.48%` 尚卡住 CI；`matsCaptionCore.js` 未入 v8 插樁；缺 Flaky Test 分析與穩定 Performance Baseline |

---

## 3. 已具備 vs. 尚未具備的工程能力

- **已具備（Implemented / Tested）**：前端模組分層、Web Audio / Web MIDI / MediaPipe / Chrome MV3 整合、防禦性程式設計（350ms mutex、靜音 0% 門檻、Shadow DOM + `createElementNS` CSP、`WeakMap`/`WeakSet` 防重綁）、Vitest + Playwright + GitHub Actions CI 雛形。
- **尚未具備（Gap）**：
  1. **CI 全綠達標能力**：尚未讓 `npm run test:coverage` 在**不降門檻**下實質超過 `80% / 70%`。
  2. **QA 專業產出物**：尚未建立結構化 Test Plan、BVA/EP Test Cases、標準化 Bug Ticket 與跨瀏覽器手動測試紀錄表。
  3. **網路／API／追蹤封包除錯**：尚未在專案中實作可觀察的 HTTP Request / Response、Mock API、Tracking Beacon 驗證與 Postman/DevTools 封包分析。
  4. **效能與記憶體實測證據**：尚未在實體機器用 Chrome DevTools 做 Heap Snapshot、Long Task 與真實 GPU FPS Profiling（目前僅有 Headless 數據）。
  5. **個人 Level 3 獨立驗證**：多數程式碼由 AI 協作完成，尚未完成「無提示獨立排查陌生故障＋模擬面試」的系統化驗收。

---

## 4. 五個最重要的隱性問題（Hidden Pitfalls）

1. **「AI 寫完 ≠ 本人到達 Level 3」的履歷反噬風險**  
   - **風險**：履歷寫滿 Web Audio、DTW、MV3、Playwright，但面試官針對其中一行（例如 `useVoiceTuner` 的閉包競態或 `tabCapture` 靜音原因）追問 3 層就答不出來。  
   - **解法**：每週至少 1 次「無提示故障注入練習（Fault Injection）」，由我刻意給出不完整線索（Hint 1→3），你獨立定位並修復。
2. **SHYS 缺少「HTTP / API / Tracking」經驗，直接衝擊 Appier QA 面試**  
   - **風險**：Appier QA / Ads Live Testing 必考 DevTools Network、Status Code、Query Params、Pixel/Beacon 觸發時機、Redirect Chain 與重現證據；純前端影音專案本身涵蓋不到這塊。  
   - **解法**：建立純本機、無第三方侵權風險的「**Local Ad & Telemetry Test Sandbox**」（自有測試頁 + 本機 Mock Endpoint + Postman Collection + Playwright Network Interception 驗證）。
3. **CI 紅燈常態化（Coverage `68.48% < 80%`）會讓面試官質疑你的工程紀律**  
   - **風險**：GitHub Actions 頁面上掛著一整排紅叉叉，即使是因為門檻高，外人第一眼會以為測試壞了或沒維護。  
   - **解法**：優先補齊 `useVoiceTuner.ts`、`useWebcamGesture.ts` 與 `matsCaptionCore.js` 的有效測試（不寫假斷言），把 `ci.yml` 拉成真正的全綠。
4. **過度發散（SHYS + ASR + 魔方計時器 + 考研四頭燒）導致全部做一半**  
   - **風險**：每日只有 1–2 小時工程時間，若同時硬做大型 ASR 系統、重構全部 SHYS 頁面又開發魔方計時器，6 週後可能一個都沒達到「可面試驗收標準」。  
   - **解法**：嚴格執行 P0 → P1 → P2；**先把 SHYS 既有品質（CI 全綠 + QA 產出物 + 實機驗證 + 本機 Ad Sandbox）收斂成滿分作品**，ASR 視餘裕只做輕量 PoC 或保留為「架構設計與 ADR 案例」。
5. **自動化測試與真實硬體／真實環境脫節**  
   - **風險**：`extension/` 在本機 Fixture 過了，但還沒留下真實 YouTube 影片、真實 `nanoKONTROL2` 與真實筆電 DevTools Profiling 證據。  
   - **解法**：執行一次完整手動驗收並留存結構化 `TEST_RESULTS.md`、`BUG_REPORTS.md` 與 `PERFORMANCE_REPORT.md`。

---

## 5. 四個關鍵 A/B 技術決策（與 Trade-off，等待本人拍板）

### 決策 1：Appier QA 專項「本機 Ad Tracking Sandbox」放哪裡？
- **方案 A**：在 SHYS Repo 內新增獨立隔離目錄（如 `sandbox/ad-qa-lab/`），不影響主站建置，共用現有 Playwright 與 GitHub Actions。
- **方案 B**：另開一個獨立小 Repo 專門放 Ad QA Sandbox。
- **Trade-off**：A 省下環境設定、能直接用現有 Playwright 練 Network Interception 與 API 測試；B 職責更乾淨但多維護一套設定。
- **建議**：**方案 A**（低維護成本，寒假每週 3–5 小時最務實）。

### 決策 2：SHYS 的「無 CC 影片 ASR 雙模式」在寒假的投入程度？
- **方案 A（只做 Phase 1 PoC + 完整 ADR 文件）**：花 1 週驗證 MV3 `tabCapture` 不靜音與音訊管線，其餘保留架構與 Trade-off 供面試討論，把時間留給 CI 全綠、QA 實戰與魔術方塊計時器。
- **方案 B（完整實作 Phase 1–5 上線）**：投入 3–4 週把 Deepgram Nova-3 完整接進 `extension/`。
- **Trade-off**：A 能確保 Appier QA + CI 全綠 + Level 3 獨立練習都扎實落地；B 履歷多一個 AI 功能，但會嚴重擠壓 QA 實戰與魔方計時器時間。
- **建議**：**方案 A**（對 2027 實習而言，「CI 全綠＋扎實 QA 證據＋講得透的架構取捨」比多一個趕工功能更有說服力）。

### 決策 3：Vitest Coverage 拉過 `80% / 70%` 的方式
- **方案 A**：將 `extension/matsCaptionCore.js` 改為可被 v8 直接插樁的匯入方式，並針對 `useVoiceTuner.ts` / `useWebcamGesture.ts` 補實質邊界與異常測試（不動門檻）。
- **方案 B**：維持現狀，只把 CI 的 `test:coverage` 改為非阻斷警告。
- **Trade-off**：A 需花 2–4 小時補測試，但換來 GitHub Actions 真全綠與極佳 SDET 履歷證據；B 省事但失去 Quality Gate 意義。
- **建議**：**方案 A**。

### 決策 4：Level 3 工程導師互動模式
- **方案 A（嚴格 Hint 1→3 蘇格拉底模式）**：除錯與測試設計先由你分析、寫測試案例或找 Root Cause，我只給 Hint 1→3，最後才一起 Review。
- **方案 B（AI 先做完你再看）**：速度快但容易停留在 Level 1。
- **Trade-off**：A 前期較花腦力，但面試時你真的講得出來。
- **建議**：**方案 A**。

---

## 6. P0 / P1 / P2 優先順序排序（對齊 Appier QA + SWE/SDET）

| 優先級 | 項目 | 對應職缺 | 預估 SHYS 工時 |
| --- | --- | --- | --- |
| **P0** | 拉綠 GitHub Actions CI（補 `useVoiceTuner` / `useWebcamGesture` / `matsCaptionCore` 覆蓋率至 ≥ 80% / 70% + 檢視 `npm audit`） | SDET / SWE | 3–4 小時 |
| **P0** | 建立正式 QA 產出物：`QA_TEST_PLAN.md`、`TEST_CASES.md`（BVA/EP）、`TEST_RESULTS.md`、`BUG_REPORTS.md`（含 SHYS 實機 YouTube/跨瀏覽器測試與 Pulse Lab 2 個已發現 Bug 開票） | QA（Appier 核心） | 4–5 小時 |
| **P0** | 建立本機 **Ad & Tracking QA Sandbox**（Mock API + Impression/Click/Redirect 驗證 + DevTools Network + Postman + Playwright Route Interception） | QA（Appier 專項）/ SDET | 5–6 小時 |
| **P1** | 實體瀏覽器 Chrome DevTools Performance & Memory Profiling，產出真實數據的 `PERFORMANCE_REPORT.md` | SWE / QA / SDET | 3–4 小時 |
| **P1** | 分職位面試準備拆分：`INTERVIEW_PREPARATION_SWE.md` / `_QA.md` / `_SDET.md` + `SKILL_MATRIX.md` + `LEARNING_PROGRESS.md` + 3 次陌生故障注入演練 | 全部職缺 | 4–5 小時 |
| **P1** | 修復已知小 Bug（如 Pulse Lab 快照覆寫、`playChargeTone` 節流）並完整走一次「10 欄位證據流程」＋寫回歸測試 | SWE / QA | 2–3 小時 |
| **P2** | SHYS Bundle Code-Splitting（`React.lazy` 降破 `500 kB`）與 `extension/` CI ZIP Artifact 自動打包 | SWE / DevOps | 2–3 小時 |
| **P2** | 無 CC 影片 ASR Phase 1 PoC（`tabCapture` 不靜音驗證） | SWE / AI 整合 | 3–4 小時 |

---

## 7. 寒假 8 週 SHYS 執行計畫（每週 3–5 小時，與魔方計時器共享每日 1–2 小時）

| 週次 | 主題（P0→P2） | 每週可驗證產出（必附 10 欄位證據） |
| --- | --- | --- |
| **W1** | **SDET 基礎：讓 GitHub Actions 全綠** | 補齊覆蓋率缺口，`npm run test:coverage` ≥ `80% / 70%`，GitHub Actions `verify` 全綠截圖/紀錄。 |
| **W2** | **QA 專業化：Test Plan / BVA / Bug Report** | 完成 `QA_TEST_PLAN.md`、`TEST_CASES.md`（至少 25 條含 BVA/EP）、`BUG_REPORTS.md`（實機測真實 YouTube 外掛＋跨瀏覽器）。 |
| **W3** | **Appier 專項 Part 1：網路與本機 Ad Sandbox** | 建立本機 Ad/Tracking 測試頁與 Mock API；用 Chrome DevTools Network + Postman 驗證 HTTP 狀態碼、Query Params、Redirect、Beacon。 |
| **W4** | **Appier 專項 Part 2：Playwright Network 測試 + 廣告術語** | 用 Playwright `page.route` 自動化驗證 Impression/Click Tracking；整理 DSP/SSP/VAST/MRAID/OpenRTB 筆記並用自己話講解。 |
| **W5** | **無 CC 影片 ASR（Phase 1–2）** | 完成 MV3 `tabCapture` + Offscreen 直通不靜音 PoC + `AsrAdapter` 串接與斷線降級測試。 |
| **W6** | **無 CC 影片 ASR（Phase 3–4）** | 完成 5 秒聲學 Ring Buffer 時間戳回查 + CC/ASR 雙模式整合 + 廣告/換片/關分頁清理 + 回歸測試。 |
| **W7** | **SWE 修真 Bug + 實機 DevTools Profiling** | 依 Hint 1→3 修掉 Pulse Lab 快照覆寫與 `playChargeTone` 節流；產出實機 `PERFORMANCE_REPORT.md` 與新 `.zip`。 |
| **W8** | **Level 3 總驗收與三職位模擬面試** | 完成 `INTERVIEW_PREPARATION_SWE/QA/SDET.md`、`SKILL_MATRIX.md`、`LEARNING_PROGRESS.md` 與 3 場陌生故障／模擬面試。 |

---

## 8. 每次工程改善的 10 欄位證據規範（套用於 W1–W8）

每次完成一項改善，統一於對應文件記錄：
1. **Problem**（原始問題）  
2. **Requirement**（需求與驗收標準）  
3. **Analysis**（根因分析）  
4. **Alternatives**（備選方案）  
5. **Trade-off**（選擇理由與限制）  
6. **Implementation**（實際檔案與函式）  
7. **Testing**（測試方式與結果）  
8. **Measurement**（實際量測數據，絕不捏造）  
9. **Commit**（對應 Git Commit Hash）  
10. **Lesson Learned**（經驗與後續改善）

---

## 9. Level 3 獨立工程能力驗收標準

每一項核心主題必須走完 6 步，且**獨立通過最後兩步**才算達到 Level 3（寫進 `LEARNING_PROGRESS.md`）：

1. **核心觀念**：能不看筆記說出原理與使用時機（例：為什麼 MV3 `tabCapture` 會靜音？為什麼 DTW 要加能量門檻？）。
2. **真實專案案例**：能直接指出 SHYS 對應檔案與函式。
3. **AI 輔助實作**：先自己提設計／測試案例，必要時只看 Hint 1→3。
4. **本人獨立驗證**：自己跑測試、看 DevTools Network / Performance / Console 判讀紅綠燈。
5. **陌生故障情境（Blind Fault Injection）**：我丟一個新的 Bug 症狀（未給答案），你在 15–20 分鐘內能提出正確假設、驗證方法與修法。
6. **模擬技術面試**：針對該主題連續接受 3 層追問（What → Why → What if / Trade-off）不卡殼。
