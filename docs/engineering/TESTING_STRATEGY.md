# TESTING_STRATEGY.md — 測試策略、覆蓋率與自動化規劃

> 盤點日期：2026-12-24 ｜ 依 `package.json`、`vitest.config.ts`、`playwright.config.ts`、`docs/QA_REPORT.md` 與最新執行結果整理。  
> **原則：Build 通過不等於功能測試通過；Mock 測試通過不等於實體硬體通過。**

---

## 1. 現有測試與驗證層級

| 層級 | 指令 | 工具 | 最新實際結果 | 狀態 |
| --- | --- | --- | --- | --- |
| Lint | `npm run lint` | Oxlint (`oxlint src extension`) | `0 errors, 30 warnings`（`6e7c9c1` 驗證） | PASS |
| Type Check | `npm run typecheck` | TypeScript (`tsc -b --pretty false`) | Exit 0 | PASS |
| Format Check | `npm run format:check` | Prettier (scoped paths) | All matched files formatted | PASS |
| Unit + Regression | `npm run test:unit` | Vitest (`jsdom`) | 11 檔 / **44 passed**（`6e7c9c1` 驗證） | PASS |
| Integration | `npm run test:integration` | Vitest (`jsdom`) | 4 檔 / **11 passed**（`6e7c9c1` 驗證） | PASS |
| Build | `npm run build` | `tsc -b && vite build` | 2.33s，`dist/assets/index-BVZ9bsA6.js` `820.99 kB` | PASS |
| Daily Quality Gate | `npm run verify` | 上述 6 項串接 | Exit 0 | PASS |
| Coverage | `npm run test:coverage` | Vitest v8 | 整體 **68.48% Stmts / 59.01% Branch / 71.08% Funcs / 69.95% Lines**（`docs/QA_REPORT.md` 紀錄；門檻 80% / 70%） | **FAIL（門檻未達）** |
| E2E | `npm run test:e2e` | Playwright（Chromium） | 歷史紀錄 **11 / 11 passed**（`6e7c9c1` 後尚未重跑） | 需重跑 |
| Stress | `npm run test:stress` | Playwright (`chromium-granted`) | 歷史紀錄 **1 / 1 passed**（100 次快速鍵盤切換，0 page errors） | 需重跑 |
| Performance | `npm run test:performance` | Playwright (`chromium-granted`) | 歷史紀錄 `domContentLoaded: 268ms`、`approxFps: 45.8`、`jsHeap: 9.54 MB`（headless Chromium） | 需重跑（非實體 GPU） |
| Security Audit | `npm run security:audit` | `npm audit --audit-level=high` | 2 個 dev/build 建議（`source-map-js` high、`vite` critical） | **WARN** |

---

## 2. 現有測試檔案盤點

### Unit（10 檔）+ Regression（1 檔）
- `tests/unit/audioDTW.test.ts` — DTW 演算法、靜音 `0%`、`NaN`/`Infinity` 防呆
- `tests/unit/matsPhysics.test.ts` — 覆蓋率 **100%**
- `tests/unit/textEffectLifecycle.test.ts` — 覆蓋率 **94.33% Stmts**
- `tests/unit/shysExactEngine.test.ts` — 組長原型 `takes.loud` **11/11 逐字 Golden Test**
- `tests/unit/shysParamsEngine.test.ts` — 參數映射與 Normal 模糊回歸測試
- `tests/unit/shysCanvasRenderer.test.ts` — Canvas 2D 特效邏輯
- `tests/unit/timelineAndKtv.test.ts` — 字幕時間軸與 KTV 四點進拍
- `tests/unit/voiceTunerMidi.test.ts` — MIDI CC 映射、學習與導覽防誤觸
- `tests/unit/webcamGesture.test.ts` — 揮手與舉手確認條件/冷卻
- `tests/unit/useOmniInput.test.ts` — 覆蓋率 **93.28% Stmts**
- `tests/regression/historicalBugs.test.tsx` — 歷史可重現 Bug 回歸防護

### Integration（4 檔）
- `tests/integration/micToTypography.test.tsx`
- `tests/integration/midiToTunerAndNav.test.tsx`
- `tests/integration/recordingAndFallback.test.tsx`
- `tests/integration/youtubeCaptionEngine.test.ts`（透過 Node `vm.runInNewContext` 測試 `extension/matsCaptionCore.js`）

### E2E / Stress / Performance（5 檔）
- `tests/e2e/fullFlowAndPermissions.spec.ts`
- `tests/e2e/rwdAndExhibition.spec.ts`（涵蓋 6 組解析度）
- `tests/e2e/youtubeExtensionDom.spec.ts`（使用 `tests/fixtures/youtubePlayerFixture.html`）
- `tests/stress/interactiveSoak.spec.ts`
- `tests/performance/baselineMetrics.spec.ts`

---

## 3. Coverage 缺口分析

| 檔案 | Stmts | Branch | Funcs | Lines | 缺口說明 |
| --- | ---: | ---: | ---: | ---: | --- |
| `src/core/matsPhysics.ts` | 100% | 100% | 100% | 100% | 已達標 |
| `src/core/textEffectSchema.ts` | 94.33% | 95.45% | 100% | 94.23% | 已達標 |
| `src/hooks/useOmniInput.ts` | 93.28% | 72.61% | 81.81% | 93.07% | 已達標 |
| `src/utils/audioDTW.ts` | 92.47% | 72.58% | 100% | 95.12% | 已達標 |
| `src/hooks/useWebcamGesture.ts` | 65.94% | 54.76% | 70% | 67.69% | 缺 MediaPipe 錯誤分支與卸載清理測試 |
| `src/hooks/useVoiceTuner.ts` | 57.14% | 47% | 74.07% | 58.73% | 缺 Web Audio 回放圖與熱插拔邊界測試 |
| `extension/matsCaptionCore.js` | 0%* | 0%* | 0%* | 0%* | 因使用 `vm.runInNewContext` 執行，v8 未插樁 |
| `src/hooks/useAudioAnalyzer.ts` | 未納入門檻 | — | — | — | 待拆出純函式（F0 自相關 / 增益 / 切片）後納入 |

---

## 4. Playwright 與 Regression 測試規劃

### 4.1 必須維持的 Regression 防護清單
1. 無人聲 / 全 0 / `NaN` 音訊必須回傳 `0%`。
2. `Normal` 模式不得殘留模糊（`blurPx === 0`）。
3. `takes.loud` 逐字預期結果不得漂移（Golden Test）。
4. `KORG nanoKONTROL2` 導覽鍵放開 `value=0` 不得 hijacking 滑桿學習。
5. `UI 2ver` 首頁與 P5 `ShysSpecPreviewStage` 在 `prefers-reduced-motion: reduce` 下仍能正常播放與捲動。
6. `extension/` 在無 `chrome.storage` 的 DOM Fixture 中不得拋出 `ReferenceError`。

### 4.2 尚未自動化 / 必須人工驗收項目
- **實體硬體**：`KORG nanoKONTROL2` 實體推桿/按鍵/熱插拔、真實麥克風底噪與 0% 靜音房驗證、HDMI 1080p/4K 大螢幕與展場燈光下 Webcam 手勢。
- **真實第三方環境**：Chrome/Edge 載入未封裝 `extension/` 實測 YouTube 官方 CC、自動字幕與廣告切換。
- **長時間 Soak Test**：CI 雖有 `workflow_dispatch` 的 `soak_minutes` 參數，但 **尚未實際跑完 30/60/120 分鐘 Soak Test**。
