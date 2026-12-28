# SYSTEM_ARCHITECTURE.md — See How You Speak（SHYS）系統架構

> 盤點日期：2026-12-24 ｜ 分支：`main`（HEAD `6e7c9c1`，共 80 commits）  
> 本文件完全依據現有原始碼、Git History 與設定檔整理；未實作或未經硬體驗證項目已明確標註。

---

## 1. 系統定位與多模式入口

SHYS（`pulse-lab-interactive-station`）為純前端即時影音互動系統，透過 URL 查詢參數與路徑在 [src/App.tsx](file:///c:/Users/14L1/Desktop/%E4%BA%92%E5%8B%95%E5%89%B5%E6%84%8F%E8%A8%AD%E8%A8%88/src/App.tsx) 切換多個執行模式：

| 模式 / 入口 | 主要元件 | 狀態 |
| --- | --- | --- |
| 預設首頁（UI 2ver 展示站） | `ShysV2ShowcaseApp`（`src/components/shys-v2/ShysV2ShowcaseApp.tsx`） | 已實作、自動化驗證通過 |
| 互動配音體驗（`?mode=speak`） | `SeeHowYouSpeakApp`（`src/components/SeeHowYouSpeakApp.tsx`） | 已實作、自動化測試部分涵蓋；硬體待實測 |
| 手機遠端控制器（`/remote`） | `MobileWebRemote`（`src/components/MobileWebRemote.tsx`） | 已實作、尚未實機跨裝置完整驗證 |
| 分享頁（`/share` 等） | `SharePage` / `SpeakSharePage` | 已實作 |
| Pulse Lab Kiosk 主站 | `PulseLabStationApp`（`src/App.tsx`） | 已實作、保留既有展場模式 |
| YouTube 動態字幕外掛（獨立 MV3） | `extension/manifest.json`、`extension/matsCaptionCore.js`、`extension/content.js` | 已實作、本機 DOM Fixture 已驗證；真實 YouTube 實機待測 |

---

## 2. 系統架構圖與資料流

```mermaid
flowchart TD
  subgraph Inputs["輸入層 (Hardware / Browser APIs)"]
    MIC["麥克風 (getUserMedia)"]
    MIDI["KORG nanoKONTROL2 (Web MIDI API)"]
    CAM["Webcam (MediaPipe PoseLandmarker)"]
    KB["鍵盤 / 簡報筆 / 滑鼠"]
    REMOTE["手機 /remote (BroadcastChannel / Relay)"]
    YT["YouTube <video> + CC DOM"]
  end

  subgraph Core["分析與控制核心 (src/hooks, src/core, src/utils)"]
    AUDIO["useAudioAnalyzer\n(RMS / F0 自相關 / HNR / Gain)"]
    TUNER["useVoiceTuner\n(detune / playbackRate / Delay+LPF + MIDI Learn)"]
    GESTURE["useWebcamGesture\n(揮手 / 舉手確認 + 冷卻)"]
    OMNI["useOmniInput\n(Action Bus / 350ms Mutex / Watchdog)"]
    DTW["audioDTW.compareVoiceDTW\n(動態時間規整計分)"]
    EXACT["shysExactEngine\n(analyzeTakeExact / computeVisualExact / Liquify)"]
    PARAMS["shysParamsEngine\n(SHYS參數方案 v1)"]
    EXT_CORE["extension/matsCaptionCore.js\n(SelfNormalizer / diffCaption / ADSR)"]
  end

  subgraph Render["視覺與輸出層"]
    V2["ShysV2ShowcaseApp\n(8 區段展示 + ShysSpecPreviewStage Canvas 2D)"]
    SPEAK["SeeHowYouSpeakApp\n(KineticTypography / 雙軌回放 / 9:16 小卡)"]
    EXT_UI["extension/content.js\n(Shadow DOM 字幕疊層 + SVG 濾鏡)"]
    EXPORT["posterExporter / Cloudinary / QR Code"]
  end

  MIC --> AUDIO
  AUDIO --> SPEAK
  AUDIO --> DTW
  AUDIO --> OMNI
  MIDI --> TUNER
  TUNER --> SPEAK
  TUNER --> OMNI
  CAM --> GESTURE
  GESTURE --> OMNI
  KB --> OMNI
  REMOTE --> OMNI
  OMNI --> SPEAK
  EXACT --> V2
  PARAMS --> V2
  YT --> EXT_CORE
  EXT_CORE --> EXT_UI
  SPEAK --> EXPORT
```

---

## 3. 核心模組與責任

| 模組路徑 | 主要符號 / 函式 | 核心責任 | 驗證狀態 |
| --- | --- | --- | --- |
| `src/core/shysExactEngine.ts` | `analyzeTakeExact`, `computeVisualExact`, `applyWholeLineLiquify` | 完整移植組長《SHYS動態字幕原型.html》v5 的相對聲學分析、協調規則與整句液化 | 已實作、已通過 Golden 逐字測試（`tests/unit/shysExactEngine.test.ts`） |
| `src/core/shysCanvasRenderer.ts` | Canvas 2D glyph / spiky / ripple / bulge / liquify | 純白 `#FFFFFF` 特效繪製管線 | 已實作、已通過單元測試 |
| `src/core/shysParamsEngine.ts` | `SHYS參數方案.json` 映射引擎 | 11 條基礎規則 + 14 種事件特效 + `coh` 協調限制 | 已實作、已通過單元測試與回歸測試 |
| `src/core/textEffectSchema.ts` | Schema 驗證與型別防衛 | 外部文字特效 JSON 驗證 | 已實作、覆蓋率 `94.33% Stmts` |
| `src/core/matsPhysics.ts` | MATS 物理映射工具 | 聲學參數到視覺變形映射 | 已實作、覆蓋率 `100%` |
| `src/hooks/useAudioAnalyzer.ts` | `detectFundamentalPitch`, `useAudioAnalyzer` | Web Audio `AnalyserNode`、85Hz–350Hz 歸一化自相關 F0、2.8x 預設軟體增益、環形緩衝（900 槽位）、WAV 區段錄製 | 已實作；單元/整合部分覆蓋；實機麥克風待測 |
| `src/hooks/useVoiceTuner.ts` | `useVoiceTuner`, `MidiCcMap`, `MidiNavCommand` | Web Audio 變調/變速/回音圖（含 LRU 6 筆快取）、Web MIDI CC 映射、學習模式、`localStorage` 持久化、走帶鍵導覽 | 已實作、整合測試通過；實體 `nanoKONTROL2` 待測 |
| `src/hooks/useWebcamGesture.ts` | `useWebcamGesture` | 複用 MediaPipe `poseDetector`、左右揮手切卡、舉手 0.85s 確認、選片頁限定 `allowSwipe` | 已實作、單元測試通過；實機燈光/攝影機待測 |
| `src/hooks/useOmniInput.ts` | `useOmniInput`, `OMNI_BUS_CHANNEL_NAME` | 統一事件匯流排（鍵盤/簡報筆/VAD/遠端/MIDI）、`350ms` 互斥鎖、看門狗 | 已實作、覆蓋率 `93.28% Stmts` |
| `src/utils/audioDTW.ts` | `compareVoiceDTW`, `resampleArray`, `computeDTWDistance` | 一維 DTW 音量與音調曲線比對；靜音/短錄音/`NaN`/`Infinity` 回傳 `0%` | 已實作、覆蓋率 `92.47% Stmts` |
| `src/services/poseDetector.ts` | `poseDetector` | 封裝 `@mediapipe/tasks-vision` `/models/pose_landmarker_lite.task` 與 WASM 載入 | 已實作；實機效能待測 |
| `src/components/shys-v2/ShysSpecPreviewStage.tsx` | `SHYS_SPEC_PRESETS`, `ShysSpecPreviewStage` | 純白 Canvas 2D 舞台，含播放/暫停、倍速（`1×/0.5×/0.25×`）、時間軸拖曳、`loud / e1~e6 / flat` 預設句 | 已實作、通過 `npm run verify`（commit `6e7c9c1`） |
| `extension/matsCaptionCore.js` | `createSelfNormalizer`, `diffCaptionUpdate`, `evaluateSpikeEnvelope`, `computeCharStyle` | YouTube 外掛共用無 DOM 核心：有聲幀自適應標準化、CC 增量 diff、ADSR 爆炸包絡線 | 已實作、已通過 Node 整合測試 |
| `extension/content.js` | Shadow DOM 疊層與事件掛載 | 讀取 `<video>` 音訊與 `.ytp-caption-window-container`，以 `createElementNS` 建構純白動態字幕與 SVG 放射濾鏡 | 已實作、本機 DOM Fixture E2E 通過；真實 YouTube 實機待測 |

---

## 4. 四大外部 API 整合方式

### 4.1 Web Audio API
- **即時收音分析**（`src/hooks/useAudioAnalyzer.ts`）：透過 `getUserMedia` 取得麥克風串流，以時域資料做 85Hz–350Hz 歸一化自相關求基頻 F0，並計算 RMS 與 HNR。加入預設 `2.8x` 軟體增益（commit `9a4f9ec`）與 `85Hz` 高通濾波 / 最高 `12x` 推桿增益（commit `232e576`）。
- **即時調音變聲**（`src/hooks/useVoiceTuner.ts`）：使用 `AudioBufferSourceNode` 的 `detune` / `playbackRate` 搭配 `DelayNode` + `LowpassFilter` 建構 Dry/Wet 回音圖，卸載時無條件關閉 `AudioContext` 並以 `MAX_BUFFER_CACHE = 6` LRU 限制記憶體成長。

### 4.2 Web MIDI API
- 針對借用的 **KORG nanoKONTROL2**（`src/hooks/useVoiceTuner.ts`）：
  - 推桿/旋鈕預設 CC：`pitch (0,16,21,74)`、`speed (1,17,22,71)`、`echo (2,18,91)`、`micGain (7,23)`。
  - 走帶按鍵預設 CC：`PREV (43,58)`、`NEXT (44,45,59)`、`BACK (42,46)`。
  - 支援 **CC 互斥優先權**、**一鍵 CC 學習** 與 **`localStorage` 記憶**（`shys_midi_cc_map_v1`，commits `7ec0883`, `b4b3f7d`）。

### 4.3 MediaPipe PoseLandmarker
- 套件：`@mediapipe/tasks-vision ^1.0.1`（本地模型 `/models/pose_landmarker_lite.task` 與 `/models/wasm/*`）。
- 封裝於 `src/services/poseDetector.ts` 與 `src/hooks/useWebcamGesture.ts`；為避免演戲時誤觸跳頁，決策 `4A` 將左右揮手限定在選片頁（`allowSwipe`），其他頁僅保留舉手維持 `0.85s` 確認。

### 4.4 Chrome Extension（Manifest V3）
- 獨立於 `extension/` 目錄，無外部 CDN 依賴、最小權限 `["storage"]` 與 `host_permissions: ["https://www.youtube.com/*"]`。
- 邏輯拆分為無 DOM 核心（`matsCaptionCore.js`）與 UI 注入層（`content.js`），注入時使用 `Shadow DOM` 與 `document.createElementNS` 避開 YouTube `Trusted Types` CSP；並用 `WeakMap` / `WeakSet` 避免 SPA 導覽重複建立 `MediaElementSource` 或綁定 `play` listener。
