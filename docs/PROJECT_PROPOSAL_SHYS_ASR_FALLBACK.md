# PROJECT_PROPOSAL_SHYS_ASR_FALLBACK.md
# SHYS — 無 CC 字幕影片支援（CC / ASR 雙模式）技術企劃書

> **文件狀態**：Draft — 待團隊／本人確認 A/B 技術決策（**尚未修改任何程式碼、設定檔、`manifest.json`、套件或部署版本**）  
> **基準版本**：`main` HEAD `09974bd`（2026-12-27）  
> **三大最高驗收紅線**：
> 1. **絕不破壞現有 CC 字幕模式**（向下相容 100%）。
> 2. **絕不因擷取分頁音訊導致 YouTube 靜音或回音疊音**。
> 3. **ASR 失敗／逾時／斷線／無權限時，絕不讓整個外掛崩潰**（必須優雅降級）。

---

## 1. 需求背景與現有架構盤點

### 1.1 需求背景
目前 SHYS Chrome Extension（Manifest V3）已升級為 **純白 Canvas 2D Demo 級特效引擎**（commit `09974bd`），具備 `spiky` 放射尖刺、`ripple` 顫抖、`bulge` 魚眼、橫向拉長 `sx`、斜切與大字級反差，但高度依賴 YouTube 影片本身的 **CC 字幕（`.ytp-caption-segment`）**。

當使用者開啟「完全沒有 CC 字幕」的 YouTube 影片或 Podcast（例如未上官方字幕、關閉自動字幕的頻道）時，外掛無法取得文字，動態字體不會出現。本次目標是在**完整保留現有 CC Mode** 的前提下，評估新增 **ASR Mode（自動語音辨識動態字幕）** 的可行性與架構。

### 1.2 現有專案架構盤點（實測現況）
| 檔案 | 目前責任 | 現況與可重用度 |
| --- | --- | --- |
| `extension/manifest.json` | MV3 宣告：`permissions: ["storage"]`、`host_permissions: ["https://www.youtube.com/*"]`，無 Background Service Worker、無 Offscreen Document | 需於確認實作後擴充 `tabCapture`、`offscreen` 與 `background.service_worker`（**目前未動**） |
| `extension/matsCaptionCore.js` | 無 DOM 共用核心：`createSelfNormalizer`、`diffCaptionUpdate`、`evaluateSpikeEnvelope`、`computeCharStyle`（已通過 Vitest 整合測試） | **可直接 100% 重用**於雙模式 |
| `extension/content.js` | 掛載 `#mats-yt-host` Shadow DOM、純白 Canvas 2D（`drawSpikyGlyph` / `drawRippleGlyph` / `drawBulgeGlyph`）、`MutationObserver` 讀 `.ytp-caption-segment`、Web Audio `createMediaElementSource(video)` 計算 RMS / `highFreqRatio`、右上膠囊（`z-index: 9999`） | **Canvas 2D 渲染層與聲學特效映射層可高度重用**；需抽象出 `CaptionSource` 介面與 `AcousticMetricsSource` 介面，避免 CC / ASR 兩套程式碼複製貼上 |
| `extension/popup.html` / `popup.js` | 控制 `chrome.storage.local.matsEnabled` 開關 | 可擴充為「啟用無 CC 語音辨識（ASR）」的手勢觸發入口（滿足 `tabCapture` 使用者手勢要求） |
| `tests/integration/youtubeCaptionEngine.test.ts` & `tests/e2e/youtubeExtensionDom.spec.ts` | 驗證 `MatsCaptionCore` 與本機 DOM Fixture（`.ch` 節點、廣告切換、SPA 導覽重置） | 必須維持全數通過，並新增雙模式切換與 ASR 失敗降級回歸測試 |

---

## 2. 技術可行性分析（區分官方規格 vs. 推估值）

### 2.1 Chrome Manifest V3 `tabCapture` 取得分頁音訊且不影響播放
- **結論**：**可行，但有明確硬體／API 條件**（來源：Chrome for Developers 官方 `tabCapture` 與 `offscreen` 文件）。
- **官方行為事實**：
  1. 在 MV3 中，Background Service Worker 不能直接呼叫 `getUserMedia`，必須先在使用者手勢觸發（點擊 Extension Action / Popup）後呼叫 `chrome.tabCapture.getMediaStreamId({ targetTabId })`，將 `streamId` 傳給 **Offscreen Document**（reason: `USER_MEDIA`），再由 Offscreen Document 呼叫 `navigator.mediaDevices.getUserMedia({ audio: { mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId: streamId } } })`。
  2. **關鍵陷阱（官方文件明載）**：`chrome.tabCapture` 擷取分頁音訊時，**Chrome 會預設將原分頁本機播放靜音**（以防回音）。因此 Offscreen Document **必須**把擷取到的 `MediaStream` 透過 `AudioContext.createMediaStreamSource(stream)` 接回 `audioCtx.destination`，才能恢復使用者正常聽見 YouTube 聲音。
  3. **與現有 `content.js` 的音訊協調**：進入 ASR Mode 時，YouTube 分頁的聲音由 Offscreen Document 負責播放與分析，應避免與 `content.js` 既有 `<video>` 音訊處理衝突（見隱性問題 1）。

### 2.2 三大語音辨識（ASR）方案比較
> **數據標註說明**：價格與 API 能力取自各家官方文件；延遲、RAM/CPU 消耗與準確率為**工程推估值**（本專案尚未實際建立 PoC 實測，絕不捏造實測數據）。

| 評估項目 | 方案 A1：本地 Whisper（Transformers.js v3 WebGPU / WASM） | 方案 A2：本機 Python/Whisper.cpp Companion Server（localhost） | 方案 B1：雲端串流 Deepgram Nova-3（WebSocket） | 方案 B2：雲端串流 Google Cloud STT V2（StreamingRecognize） |
| --- | --- | --- | --- | --- |
| **中／英支援** | 支援多語（`whisper-tiny` / `base` / `small`），繁中常混出簡體需 OpenCC 轉繁 | 支援佳（可跑 `medium` / `large-v3-turbo`） | 官方原生支援 **繁體中文 `zh-TW` / `zh-Hant`** 與英文 | 官方原生支援 `zh-TW` 與英文（Chirp / standard） |
| **逐字／逐詞時間戳** | 支援 chunk/word-level（但瀏覽器端開 `return_timestamps: 'word'` 算力成本顯著增加） | 支援（`faster-whisper` / `whisper.cpp`） | **原生即時回傳每個詞 `start` / `end` 與信心值** | **原生支援 `enableWordTimeOffsets: true`（無額外收費）** |
| **預估端到端延遲（推估）** | **1.8s ～ 4.5s**（chunk 緩衝＋推論時間，非原生串流） | **0.8s ～ 2.0s**（視本機 GPU） | **0.3s ～ 0.8s**（真串流 WebSocket） | **0.4s ～ 1.0s**（真串流 gRPC/WebSocket） |
| **準確率（繁中＋中英混，推估）** | `tiny`/`base` 中等偏低（口語／專有名詞易錯）；`small` 較佳但模型龐大 | 高（但部署門檻高） | **高**（支援 Keyterm Prompting） | **高** |
| **用戶端資源消耗（推估）** | 模型下載 **75 MB ～ 450 MB**；RAM **+600 MB ～ 1.8 GB**；WebGPU/CPU 高負載（與 1080p YouTube＋Canvas 2D 搶資源） | 需使用者額外安裝本機背景程式（不適合一般擴充功能） | 用戶端極輕量（僅 AudioWorklet 轉 PCM 16kHz 送 WebSocket，RAM **< 30 MB**） | 用戶端極輕量（需後端代理 gRPC/Auth） |
| **是否需要 Backend / API Key** | **否**（純本機、零 API 費、無隱私外洩） | 否（但需安裝本機常駐程式） | **需要 API Key**（展演可 BYOK 存 `chrome.storage.local`；公開發布需薄型 Token Broker 後端） | **需要 GCP 認證與後端代理**（瀏覽器無法直接直連 gRPC） |
| **費用（官方定價）** | **$0** | **$0** | **~$0.0077 ～ $0.0092 / 分鐘**（官方註冊贈 $200 免費額度） | **~$0.016 / 分鐘**（以秒計費） |
| **Chrome MV3 額外權限** | `tabCapture`, `offscreen`, `web_accessible_resources`（本地 ONNX `.wasm`） | `tabCapture`, `offscreen`, `localhost` host permission | `tabCapture`, `offscreen`, `wss://api.deepgram.com/*`（或自建 Broker 網域） | `tabCapture`, `offscreen`, 自建後端網域 |

### 2.3 是否能重用現有 SHYS 動態文字引擎？
**可以，重用度預估 80%+**：
- `extension/matsCaptionCore.js`（`createSelfNormalizer`、`diffCaptionUpdate`、`evaluateSpikeEnvelope`）完全不依賴 DOM，可直接沿用。
- `extension/content.js` 的純白 Canvas 2D 渲染器（`drawSpikyGlyph` / `drawRippleGlyph` / `drawBulgeGlyph` / `renderCanvasStage`）只需將文字輸入來源抽象為統一的 `CaptionFrame`（包含 `mode: 'cc' | 'asr'`、`text`、`words?: [{ word, start, end, isFinal }]`、`acoustic: { rms, highFreqRatio }`），即可讓 **CC Mode** 與 **ASR Mode** 共用同一套動態字體引擎。

---

## 3. CC / ASR 雙模式系統架構

### 3.1 Mermaid 系統架構與資料流圖

```mermaid
flowchart TD
  USER["使用者點擊 Popup / 膠囊按鈕\n(提供 tabCapture 必要手勢)"]

  subgraph YT_TAB["YouTube 分頁 (extension/content.js)"]
    VIDEO["YouTube &lt;video&gt;"]
    CC_DOM[".ytp-caption-segment\n(MutationObserver)"]
    ROUTER["DualModeCaptionRouter\n(CC Mode 優先 / ASR Mode 備援)"]
    CORE["MatsCaptionCore\n(SelfNormalizer / ADSR / Diff)"]
    CANVAS["純白 Canvas 2D 引擎\n(spiky / ripple / bulge / sx / rot)"]
    CAPSULE["右上控制膠囊\n(模式指示 / 敏感度 / 測試爆炸)"]
  end

  subgraph MV3_BG["MV3 Background Service Worker"]
    SW["service_worker.js\n(tabCapture.getMediaStreamId\n+ Offscreen 生命週期管理)"]
  end

  subgraph OFFSCREEN["MV3 Offscreen Document (USER_MEDIA)"]
    CAPTURE["getUserMedia(chromeMediaSource:'tab')"]
    PLAYBACK["AudioContext -> destination\n(強制直通防靜音!)"]
    WORKLET["AudioWorklet\n(16kHz PCM 下採樣 + RMS/高頻分析)"]
    ASR_ENG["ASR Adapter\n(本地 Whisper WebGPU/WASM\n或 雲端 Streaming WebSocket)"]
  end

  VIDEO -->|CC Mode 音訊分析| ROUTER
  CC_DOM -->|CC 字幕事件| ROUTER
  USER -->|同意啟用 ASR| SW
  SW -->|streamId| CAPTURE
  CAPTURE --> PLAYBACK
  CAPTURE --> WORKLET
  WORKLET -->|PCM 音訊流| ASR_ENG
  WORKLET -->|即時 RMS / 高頻特徵| ROUTER
  ASR_ENG -->|CaptionFrame: interim/final + timestamps| ROUTER
  ROUTER --> CORE
  CORE --> CANVAS
  CAPSULE --> ROUTER
```

### 3.2 模組責任分配
| 模組 | 責任 |
| --- | --- |
| `extension/service_worker.js`（新增） | 管理 `tabCapture.getMediaStreamId()`、建立／關閉 Offscreen Document、監聽分頁關閉／切換自動釋放資源。 |
| `extension/offscreen.html` + `offscreen.js`（新增） | 持有擷取的 `MediaStream`、**強制直通 `AudioContext.destination` 確保原片不靜音**、以 `AudioWorklet` 轉 16kHz PCM 與即時 RMS、驅動 ASR Adapter，並將結果透過 `chrome.runtime.sendMessage` 回傳至目標分頁。 |
| `extension/asrAdapter.js`（新增） | 隔離本地 Whisper 與雲端 STT 實作差異，統一輸出 `CaptionFrame` 與錯誤代碼（失敗時回報給 Router 安全降級）。 |
| `extension/content.js`（擴充，保留 CC 路徑） | `DualModeCaptionRouter`：CC Mode 維持現有零改動邏輯；ASR Mode 接收來自 Offscreen 的字幕與聲學指標，餵進同一個純白 Canvas 2D 渲染管線。 |
| `extension/matsCaptionCore.js`（維持相容） | 繼續負責自適應音量標準化、ADSR 爆炸包絡線與字行 diff。 |

---

## 4. 五個隱性問題（Hidden Pitfalls）深度分析

### 隱性問題 1：音訊擷取與播放衝突（靜音、回音、疊音）
- **發生原因**：Chrome `tabCapture` 擷取分頁後會自動把原分頁靜音；若未在 Offscreen 接回 `AudioContext.destination` 會整部影片沒聲音；反之若未妥善管理 `content.js` 既有 `createMediaElementSource(video)` 或重複開啟兩個 Offscreen `AudioContext`，會造成雙重播放回音或爆音。
- **影響範圍**：所有啟用 ASR Mode 的 YouTube 影片播放體驗（直接踩到驗收紅線 #2）。
- **風險等級**：**CRITICAL**
- **建議解法**：
  1. Offscreen 取得 `MediaStream` 後**第一時間**先接 `MediaStreamAudioSourceNode -> AudioContext.destination`（直通低延遲，不經過 ASR 緩衝）。
  2. 全域單例鎖（`activeCapturedTabId`）：同時只允許一個分頁進行 `tabCapture`，重複請求先執行舊軌道 `track.stop()` 與 `audioCtx.close()`。
  3. 進入 ASR Mode 時，`content.js` 暫停自身 `video` 端重覆分析，改吃 Offscreen 傳回的即時 RMS/高頻指標。
- **備援方案**：若 Offscreen `AudioContext` 狀態異常或 `tabCapture` 失敗，立即執行 `stream.getTracks().forEach(t => t.stop())` 釋放擷取——Chrome 會自動恢復原分頁聲音，同時切回閒置／提示狀態。
- **驗收方式**：實機開啟 YouTube 影片啟用 ASR → 確認聲音不中斷、無回音 → 關閉 ASR → 確認原分頁聲音無縫接回。

### 隱性問題 2：辨識延遲與字幕／特效同步漂移
- **發生原因**：語音辨識必然落後真實聲音（雲端約 0.3–0.8s；本地 Whisper chunk 約 1.8–4.5s）。當文字到達時，那個瞬間的「爆麥高音量」已經過去了，若拿「當下即時 RMS」去套「1 秒前的字」，會出現「人已經安靜了字才爆炸」或「吼叫字變小字」的錯位。
- **影響範圍**：所有 ASR 動態字體的視聽對齊感。
- **風險等級**：**HIGH**
- **建議解法**：
  1. 在 Offscreen / Content 端維護一個 **5 秒聲學環形歷史緩衝區（Acoustic Ring Buffer）**，每 20ms 記錄 `(videoTime / captureTime, rms, highFreqRatio)`。
  2. 當 ASR 回傳帶 `(start, end)` 時間戳的字詞時，**回查該時間區間內的真實峰值 RMS 與持續時間**，再交給 Canvas 2D 渲染對應的 `spiky` / `sx` / `ripple`！
- **備援方案**：若該 ASR 引擎無法回傳逐詞時間戳，退回「最近 600ms 視窗峰值能量」映射整句焦點字。
- **驗收方式**：使用固定時間點帶尖峰音訊的測試音檔，驗證回查出的峰值時間與字詞時間戳誤差在容許範圍內（單元測試 + 實機體感）。

### 隱性問題 3：中文辨識錯誤、中英混合與暫定字幕（Interim）劇烈抖動
- **發生原因**：串流 ASR 的 `interim` 暫定結果會在 1 秒內改寫數次（例：「我想去」→「我先去」→「我先去設計館」），若每次字一變就重算全部字體的 `spiky` / `sx` / `rot`，畫面會像壞掉一樣瘋狂閃爍；本地 Whisper 還常輸出簡體中文與幻覺字幕（靜音時輸出「謝謝觀看」）。
- **影響範圍**：繁體中文可讀性與視覺美感。
- **風險等級**：**HIGH**
- **建議解法**：
  1. **雙層鎖定渲染**：`interim` 暫定字先以輕量平穩樣式顯示（低動畫幅度、不觸發 `spiky`），**僅在字詞標記為 `isFinal`（或穩定超過 300ms）時鎖定並觸發高張力 Canvas 2D 特效**。
  2. **VAD 靜音閘門**：進 ASR 前先以能量門檻過濾純靜音，避免 Whisper 產生靜音幻覺字幕。
  3. 若採本地 Whisper，整合輕量簡轉繁字典（或優先選支援 `zh-TW` 的模型）。
- **備援方案**：右上膠囊提供「平衡模式／Demo強效」切換，吵雜影片可一鍵降敏。
- **驗收方式**：建立含中英混合、背景音樂、快速修改 `interim` 字串的整合測試，確認 `spiky` 不會在暫定階段重複誤觸閃爍。

### 隱性問題 4：YouTube SPA 生命週期、廣告、快轉與資源洩漏
- **發生原因**：YouTube 是複雜 SPA，使用者隨時可能暫停、拖曳進度條（`seeking`）、播廣告（`.ad-showing`）、切換下支影片（`yt-navigate-finish`）、進入全螢幕或直接關閉分頁。若未清空緩衝並關閉 Offscreen / WebSocket / `MediaStream`，會造成舊影片字幕飄到新影片、廣告被送去計費、或記憶體持續暴增。
- **影響範圍**：長時間使用穩定性、API 費用控制與瀏覽器記憶體。
- **風險等級**：**HIGH**
- **建議解法**：
  1. 監聽 `video` 的 `pause` / `seeking` / `ended`、`ad-showing` 狀態、以及 `yt-navigate-finish`：暫停或廣告期間**暫停送音訊到 ASR**（省 CPU 與 API 費）並清空當前字列；快轉或換片時重置 Ring Buffer 與字列。
  2. 監聽 `chrome.tabs.onRemoved` 與 `chrome.tabs.onUpdated`（離開 `youtube.com/watch`）：立即停止 `MediaStream` track、關閉 WebSocket、銷毀 Offscreen Document。
- **備援方案**：Offscreen Document 設 15 秒心跳檢查（Heartbeat），若原分頁失聯即自動自我清理並關閉。
- **驗收方式**：於 Playwright Fixture 模擬連續切換影片、廣告插播、暫停與分頁關閉，確認無殘留 timer、無記憶體洩漏與 0 console error。

### 隱性問題 5：低階筆電效能瓶頸、API 成本與隱私安全
- **發生原因**：
  - **本地端**：同時跑「1080p YouTube 解碼 + Whisper WebGPU/WASM + 60fps Canvas 2D `spiky` 運算」，無獨立顯卡的筆電容易掉幀或 OOM 分頁崩潰。
  - **雲端**：若把 API Key 寫死在前端外掛裡，任何人解壓 `.zip` 就能偷走 Key 盜刷；且長時間掛著看 Podcast 若沒自動停用機制會累積費用。
  - **隱私**：分頁音訊傳往外部雲端必須經使用者明確同意。
- **影響範圍**：展演穩定度、資安風險與用戶信任。
- **風險等級**：**HIGH**
- **建議解法**：
  1. **明確使用者同意（Opt-in）**：絕不自動偷錄分頁音訊，必須由使用者點擊「啟用 AI 語音字幕」才啟動，並顯示清晰「收音辨識中」狀態燈。
  2. **金鑰保護**：展演／內部測試期採「使用者於 Popup 自行貼上 Key（僅存本機 `chrome.storage.local`，絕不進 Git）」；若對外發布則加一層 Vercel Serverless Token Broker 簽發短效臨時 Token + 每分鐘上限。
  3. **效能降級**：若採本地模型，偵測不到 WebGPU（`!navigator.gpu`）時提示改用雲端或降低 Canvas 繪製上限（30fps / `balanced` 模式）。
- **備援方案**：任一模式發生 OOM、WebSocket 斷線或額度用盡時，外掛僅顯示單行非阻塞提示並自動退回待命，**CC Mode 100% 不受影響**。
- **驗收方式**：檢視打包後 `.zip` 確認零硬編碼金鑰；模擬斷網／無效 Key 確認外掛不崩潰且 CC Mode 依然正常。

---

## 5. 五個關鍵 A/B 技術決策（請你拍板後才動工）

### 決策一：本地語音辨識 vs. 雲端語音辨識
| 維度 | 方案 A：本地 Whisper（Transformers.js WebGPU / WASM） | 方案 B：雲端串流 STT（優先 Deepgram Nova-3 `zh-TW`） |
| --- | --- | --- |
| **優點** | 零 API 費用、完全離線可跑、音訊不離機（隱私滿分） | 延遲極低（~0.3–0.8s）、原生繁中準確率高、內建逐詞時間戳、低階筆電完全不卡 |
| **缺點** | 首次需下載 75–450 MB 模型、延遲 2–4s、舊筆電容易卡頓、繁中常混簡體 | 需要網路與 API Key（展演可 BYOK；註冊有 $200 免費額度約可跑 20,000+ 分鐘） |
| **開發成本** | 高（需處理 MV3 WASM 打包、WebGPU fallback、簡轉繁、靜音幻覺過濾） | 中低（Offscreen AudioWorklet → WebSocket，架構乾淨） |
| **技術風險** | 高（MV3 Offscreen 記憶體上限、不同筆電 WebGPU 驅動相容性） | 中低（需妥善處理網路斷線重連與 BYOK 金鑰介面） |
| **對現有架構影響** | 需將 `extension/` 改為打包建置流程（引入 bundler 複製 ONNX `.wasm`） | `extension/` 可維持純 JS 輕量結構，`.zip` 體積維持幾十 KB |
| **建議方案** | — | **✅ 建議選方案 B（Deepgram Nova-3 BYOK + 預留 `AsrAdapter` 介面）**：展演與實際 YouTube 體驗遠勝本地小模型，且直接解決逐詞時間戳與繁中準確率；未來若需離線再透過同一個 Adapter 掛接本地 Whisper。 |

### 決策二：串流即時辨識 vs. 分段緩衝辨識（Chunking）
| 維度 | 方案 A：串流即時辨識（WebSocket Streaming） | 方案 B：分段緩衝辨識（每 3～5 秒切一段送出） |
| --- | --- | --- |
| **優點** | 延遲低（< 1 秒）、字幕跟著講話節奏走 | 實作簡單、相容非串流 API（如 Whisper REST / 本地 Whisper） |
| **缺點** | 僅支援串流引擎（如 Deepgram / Google STT） | 字幕每次晚 3–5 秒整坨跳出、容易切斷句中單詞 |
| **效能與體驗** | 最適合看 Podcast／影片的即時字幕節奏 | 體感延遲明顯，會失去「跟著聲音變形」的即時感 |
| **建議方案** | **✅ 建議選方案 A（若決策一選 B）**；若決策一選本地 Whisper 則必然退回方案 B（並搭配 VAD 斷句切分減少切字）。 |

### 決策三：自動偵測無 CC 後提示啟用 ASR vs. 使用者手動選擇模式
| 維度 | 方案 A：自動偵測無 CC → 膠囊顯示柔和提示「無 CC，點此啟用 AI 字幕」 | 方案 B：完全由使用者手動到 Popup 切換 CC / ASR |
| --- | --- | --- |
| **優點** | 使用者零學習成本，**且仍須點擊一下**（同時滿足 Chrome `tabCapture` 手勢限制與隱私同意） | 不會在頁面跳任何提示，實作最單純 |
| **缺點** | 需偵測影片播放 3–5 秒內是否出現 `.ytp-caption-segment` | 一般人開無 CC 影片沒看到字，可能以為外掛壞了 |
| **對現有架構影響** | 極小（僅在膠囊加一顆狀態按鈕與提示標籤） | 幾乎為零 |
| **建議方案** | **✅ 建議選方案 A**：有 CC 時完全靜默走現有 CC Mode；無 CC 時主動提醒但不自動偷錄，兼顧體驗、隱私與 Chrome 手勢規定。 |

### 決策四：立即顯示暫定字幕（Interim）vs. 等待確認字幕（Final）後顯示
| 維度 | 方案 A：雙階段顯示（Interim 輕量即時出字 → Final 鎖定觸發強特效） | 方案 B：僅顯示 Final 確認字幕 |
| --- | --- | --- |
| **優點** | 視覺即時性最好，同時避免暫定字反覆改寫時 `spiky` 狂閃 | 畫面最乾淨、文字不會跳改 |
| **缺點** | 需維護 `interim` vs `final` 兩段字列狀態 | 遇到長句不換氣時，可能等 2–3 秒才一次出現整行 |
| **建議方案** | **✅ 建議選方案 A**：暫定字以平穩純白字預先出現，一旦確認即套用回查到的聲學峰值觸發 Demo 級特效。 |

### 決策五：整句動態效果 vs. 依時間戳記的逐字／逐詞動態效果
| 維度 | 方案 A：依詞級時間戳回查聲學緩衝，驅動「逐詞／焦點字」強特效 | 方案 B：套用整句單一動態效果 |
| --- | --- | --- |
| **優點** | **最貼近 Demo 視覺**（同一句裡有大小字反差、特定爆麥字長尖刺、長音字橫向拉長），且直接修掉原本「對不準」的痛點 | 演算法極簡單 |
| **缺點** | 需實作 5 秒聲學 Ring Buffer 與時間軸對齊邏輯 | 整句一起變大或一起抖，視覺單調且像普通字幕 |
| **建議方案** | **✅ 建議選方案 A**：這正是你們專題（聲音情緒 → 動態字體）與一般字幕工具最核心的差異化賣點。 |

---

## 6. 五階段開發與測試規劃

| 階段 | 目標與交付物 | 預估工時 | 測試案例與驗收標準 | 失敗備援機制 |
| --- | --- | --- | --- | --- |
| **Phase 1：PoC** | 驗證 MV3 `tabCapture` + Offscreen 直通播放不靜音 + 取得 16kHz PCM | 0.5 天 | 實機 Chrome 連續開關 10 次擷取，確認無靜音、無回音、無殘留軌道 | 若特定機器 `tabCapture` 異常，保留純 CC Mode 並顯示不支援提示 |
| **Phase 2：ASR 整合** | 實作 `AsrAdapter`（依決策一結果）+ VAD + BYOK 設定 UI | 1～1.5 天 | 單元測試（無效 Key / 斷網 / 逾時 / 靜音過濾）全過；實機測無 CC 中文影片出字 | 錯誤 3 秒內自動切回待命，絕不拋未捕獲例外 |
| **Phase 3：時間軸與特效對齊** | 5 秒聲學 Ring Buffer + 詞級時間戳回查 + 雙階段 `interim/final` 渲染 | 1 天 | 單元測試驗證固定尖峰音訊對應正確焦點字；確認 `interim` 不誤觸 `spiky` | 無時間戳時退回最近 600ms 視窗峰值 |
| **Phase 4：CC / ASR 雙模式整合** | `DualModeCaptionRouter`、自動偵測無 CC 提示、廣告/快轉/換片/關分頁清理 | 1 天 | 既有 `youtubeCaptionEngine.test.ts` + `youtubeExtensionDom.spec.ts` 全過；新增雙模式切換回歸測試 | 偵測到 CC 時強制優先 CC Mode，零影響舊流程 |
| **Phase 5：效能、相容性與回歸** | 長時間（15–30 分鐘）播放記憶體觀察、`npm run verify` + Playwright + 重新打包 `.zip` | 0.5～1 天 | 0 errors、所有回歸測試通過、打包檔不含任何 API Key | 效能不足時自動降級至 `balanced` 模式 |

---

## 7. 展演現場備援方案
1. **第一備援（最穩）**：準備 2 支**已有官方 CC 字幕**的 YouTube 影片，即使現場網路斷線或雲端額度耗盡，CC Mode 依然 100% 離線級運作。
2. **第二備援**：若選用雲端 ASR，展演前先用免費額度實測 1 支無 CC 影片並預先錄好備用展示影片；現場只靠一鍵切換，絕不把整場 Demo 賭在單一外部服務上。
3. **第三備援**：外掛右上角保留 `💥 測試爆炸` 按鈕，5 秒內即可向評審直接示範純白 Canvas 2D 特效引擎。

---

## 8. 官方技術參考來源
- Chrome for Developers — `chrome.tabCapture` API & Audio Playback Routing (`AudioContext.destination`): https://developer.chrome.com/docs/extensions/reference/api/tabCapture
- Chrome for Developers — Manifest V3 Offscreen Documents (`chrome.offscreen`): https://developer.chrome.com/docs/extensions/reference/api/offscreen
- Hugging Face Transformers.js v3 — Whisper WebGPU / ONNX Runtime Web WASM in Chrome Extensions: https://huggingface.co/docs/transformers.js
- Deepgram Official Docs — Nova-3 Streaming WebSocket, `zh-TW` Traditional Chinese, Word Timestamps & Pricing: https://developers.deepgram.com/docs/live-streaming-audio
- Google Cloud Speech-to-Text V2 Official Docs — Streaming Recognition, `enableWordTimeOffsets` & Pricing: https://cloud.google.com/speech-to-text/v2/docs
