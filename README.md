# See How You Speak (SHYS)

**See How You Speak（SHYS）** 是一套將語音情緒與聲學特徵即時轉譯為動態中文字幕的互動專題系統，包含：

- **官網展示頁（`/`）**：情境展示、效果預覽、字形製作與 KORG nanoKONTROL2 MIDI / 麥克風互動。
- **獨立網頁管理後台（`/?mode=admin`）**：完整控制 25 項對應規則、14 項協調規則、文字／描邊／陰影／動態特效參數、Preset 管理與 JSON 匯入／匯出，並支援同機即時同步至 YouTube Chrome 外掛。
- **YouTube Chrome 外掛（`extension/`，v1.3.2）**：支援原生 CC 字幕與無 CC 影片雙引擎 AI 語音辨識（Deepgram Nova-3 / 本地 Whisper）、右側常駐 Side Panel 調參、平衡模式 / Demo 強效切換，以及 `One-shot + Hold` 變形後定格動畫。

## 線上正式站與外掛下載

- 官網首頁：https://pulse-lab-station.vercel.app/
- 獨立網頁管理後台：https://pulse-lab-station.vercel.app/?mode=admin
- Chrome 外掛打包檔：[public/downloads/shys-youtube-extension.zip](public/downloads/shys-youtube-extension.zip)（v1.3.2）
- 設計組員操作指南：[docs/DESIGNER_SUBTITLE_STUDIO_GUIDE.md](docs/DESIGNER_SUBTITLE_STUDIO_GUIDE.md)
- 版本更新紀錄：[CHANGELOG.md](CHANGELOG.md)

## 架構重點（Single Source of Truth）

- 共用核心（`src/shared/`）：統一維護字形變形演算法（`glyphFxCore.ts`）、39 項規則與 Schema（`subtitleRules.ts`）、設定規格與上下限（`subtitleConfig.ts`）以及共用 Canvas 渲染器（`subtitleRenderer.ts`）。
- 執行 `npm run sync:ext-core` 自動編譯並同步至 `extension/subtitleConfig.js` 與 `extension/subtitleRenderer.js`，避免網頁端與外掛端重複維護。

## 開發與品質檢查指令

```bash
npm install
npm run dev              # 啟動本機開發伺服器（http://localhost:5173）
npm run sync:ext-core    # 同步 Shared Core 至 Chrome 外掛
npm run verify           # 執行 lint + typecheck + format:check + unit + integration + build
npm run test:coverage    # 執行 Vitest 覆蓋率檢查
npm run test:e2e         # 執行 Playwright E2E 測試
```

## KORG nanoKONTROL2 MIDI 控制對照表（出廠預設 CC Mode）

| 硬體元件 | MIDI CC | 對應功能（配音體驗 `/?mode=speak` & 官網 `/`） | 驗收狀態 |
| :--- | :---: | :--- | :---: |
| 倒轉 `◀◀` / 快轉 `▶▶` | `43` / `44` | 上一張／下一張卡片（選卡頁純翻卡，放開不重觸） | 自動化 PASS / **Pending Hardware Validation** |
| 播放 `▶` / 錄音 `●` | `41` / `45` | `▶` 噪音校正／重播範本與配音；`●` 開始／停止錄音 | 自動化 PASS / **Pending Hardware Validation** |
| 停止 `■` / `CYCLE` / `TRACK ◀▶` | `42` / `46` / `58,59` | 保留原返回／上下一步設定 | 自動化 PASS / **Pending Hardware Validation** |
| 第 5～8 組滑桿（Fader 5–8） | `4, 5, 6, 7` | 音高（Pitch）、語速（Speed）、回音（Echo）、麥克風增益（Mic Gain） | 自動化 PASS / **Pending Hardware Validation** |
| 第 5～8 組 `R` 按鍵 | `68, 69, 70, 71` | 單項重設該參數回預設值（`S/M` 鍵攔截防誤觸） | 自動化 PASS / **Pending Hardware Validation** |
| 最右上旋鈕（Knob 8） | `23` | 搖桿式網頁上下捲動（`58～69` 死區停止，嚴格防上下溢出） | 自動化 PASS / **Pending Hardware Validation** |

## 已知限制與後續待確認項目

- **實體 MIDI 控制器驗收（Pending Hardware Validation）**：所有 MIDI Unit / Integration / Playwright E2E 均以模擬 Web MIDI 驗證邏輯與 DOM 行為；展演前需接上實體 KORG nanoKONTROL2 實測按鍵、推桿、旋鈕手感與出廠 CC 編號。

- **ASR 延遲**：Deepgram 串流受網路與語音端點判定影響，約有 0.3～0.8 秒物理延遲；本地 Whisper 分塊推論約 2.5～4 秒。
- **YouTube CC 逐字同步**：YouTube 原生 CC DOM 不提供逐字時間戳，CC Mode 採保守語速近似推進。
- **英文字幕排版**：目前核心針對中文逐字斷句與特效最佳化，英文單字偶有拆字母與字距偏寬情形，列為後續改善項目。
- **混合音軌背景音樂**：YouTube 混合音軌包含背景配樂與人聲，極大聲鼓點仍可能偶發觸發特效；可透過後台調整「爆發觸發閾值」與「爆發絕對音量底線 (RMS)」或切換至「平衡模式」抑制。
- **內嵌硬字幕影片**：外掛無法移除影片畫面內建的硬字幕，展覽建議優先挑選無硬字幕影片。
- **實體硬體與視覺 UAT**：自動化測試涵蓋邏輯、DOM、畫布像素定格與本機模擬同步；最終展覽視覺參數、平衡模式／Demo 強效選擇及現場麥克風／MIDI／大螢幕狀態需由設計組員實機確認。
