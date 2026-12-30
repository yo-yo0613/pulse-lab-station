# Changelog

All notable changes to **See How You Speak (SHYS)** are documented in this file.

## [1.3.3] - 2026-12-30

### Added
- **KORG nanoKONTROL2 MIDI 控制映射更新**（配音體驗 `/?mode=speak` 與官網 `/` 同步套用）：
  - `CC 43 / 44`（Rewind / Fast Forward）翻書／翻卡片，選卡頁純翻卡且放開不重觸。
  - `CC 41`（Play）執行噪音校正／重播範本與配音；`CC 45`（Record）開始／停止錄音。
  - 第 5～8 組推桿（`CC 4–7`）控制音高、語速、回音與麥克風增益；`R5–R8`（`CC 68–71`）單項重設；`S5–S8 / M5–M8` 防誤觸攔截。
  - 最右上第 8 軌旋鈕（`CC 23`）改為搖桿式網頁上下捲動（`58～69` 死區停止，嚴格上下邊界限制，拔除裝置／卸載自動停止 `rAF` 與清理 Listener）。
  - 舊版 `localStorage`（`shys_midi_cc_map_v1`）自動遷移清除衝突保留 CC。
- **MIDI TDD 自動化測試**：新增 5 項 Unit Test、1 項 Integration Test 與 2 項 Playwright E2E（[tests/e2e/midiControlMapping.spec.ts](tests/e2e/midiControlMapping.spec.ts)）。實體 nanoKONTROL2 標記為 **Pending Hardware Validation**。

## [1.3.2] - 2026-12-30

### Added
- **字幕斷句、去重與靜音清除**：
  - `extension/asrAdapter.js` 區分 Deepgram `is_final`（chunk）與 `speech_final`（句尾）並解析 `UtteranceEnd`，設定 `endpointing=250`、`utterance_end_ms=1000`。
  - `extension/acousticSync.js` 新增 `extractCurrentUtterance()` 與 `createAsrPhraseSegmenter()`，依詞間停頓 `>= segTh` 與標點斷句、過濾重複幀、漸進更新保留既有字元 `bornAt`，並支援靜音逾時自動清除。
  - `extension/matsCaptionCore.js` 新增 `extractActiveCcLine()`，分離 YouTube 雙行滾動 CC，避免上下句黏連。
- **可調爆發絕對音量底線（`animation.minBurstRms`）**：
  - 於 Shared Core `subtitleConfig.ts` 新增可調參數 `minBurstRms`（預設 `0.16`，範圍 `0.04 ~ 0.45`），同步顯示於網頁管理後台與 Chrome Side Panel，並調高預設 `triggerThreshold` 至 `1.85`、`sensitivity` 至 `1.0`。
- **TDD 自動化回歸與 E2E 測試**：新增 `tests/unit/subtitleSegmentationAndTiming.test.ts`（涵蓋斷句、去重、純淡入、4 種音訊情境、無提前觸發與長時耐久）及擴充 Playwright E2E 畫布像素定格與零彈跳測試。
- **工程規範**：於 `AGENTS.md` 補齊 TDD 回歸規範、品質檢查清單、Git/CI 規範與 6 點交付報告格式。

### Changed
- **純透明度淡入（移除逐字垂直彈跳）**：`src/shared/subtitleRenderer.ts`（`enterY = 0`）與 `src/components/shys-v2/ShysV2ShowcaseApp.tsx`（移除 `slideY`/`popScale` 並修正 `hold` 模式相位微浮動）。
- **防止未念到字提早觸發**：`extension/acousticSync.js` 缺少詞級時間窗或未來時間戳時維持平靜，不再誤用近期音量覆蓋整句；CC Mode 調降 `cursorFloat` 推進速率。

### Fixed
- **Chrome MV3 `manifest.json` Match Pattern 修正**（PR #3）：移除不合法的 `https://pulse-lab-station-*.vercel.app/*`，改為確切主機名稱清單並加入單元測試防呆。

## [1.3.1] - 2026-12-30

### Added
- **One-shot + Hold 動畫模式**（預設 `playbackMode: 'hold'`）：每個字依聲音完成一次變形後定格，停止持續浮動與抖動；保留 `continuous` 模式可切換。
- **Option A 同機雙向即時同步**：透過 `extension/adminBridge.js` 連接獨立網頁管理後台與 Chrome 外掛，支援無重整即時調參。

### Fixed
- 修正官網首頁展示區無限循環淡出問題，完整支援 `playbackMode: 'hold'`。
- 預設關閉 `coordination.curve`（語調輔助虛線），保留音高垂直位移 `yOff` 與手動開啟能力。

## [1.3.0] - 2026-12-29

### Added
- **Shared Core 共用核心**（`src/shared/`）：整合網頁端與 YouTube 外掛的字形特效、39 項規則（25 對應＋14 協調）、設定 Schema 與共用渲染器。
- **獨立網頁管理後台（`/?mode=admin`）**：提供完整 39 項規則調整、離線精確引擎即時預覽、Preset 管理與 JSON 匯入／匯出。
- **Chrome Side Panel 視覺樣式面板**：支援邊看 YouTube 邊調參與即時套用。

### Fixed
- 修復 `tabCapture` 生命週期（`active stream` 重複捕捉、`activeTab` 授權）與停止捕捉／重載外掛時的殘留字幕清理。
