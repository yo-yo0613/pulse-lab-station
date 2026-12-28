# ENGINEERING_GAP_ANALYSIS.md — 工程成熟度盤點與改善計畫

> 盤點日期：2026-12-24 ｜ 區分 **已具備 / 進行中 / 未完成**，提供後續 P0 / P1 / P2 優先順序。

---

## 1. 已具備的工程實踐

- **模組化架構與職責分離**：將演算法（`src/core/`、`src/utils/`）、硬體控制（`src/hooks/`）、UI 展示（`src/components/`）與瀏覽器外掛無 DOM 核心（`extension/matsCaptionCore.js`）拆開。
- **品質關卡基礎設施**：建立 `npm run verify`（Oxlint + TypeScript + scoped Prettier + Vitest unit/integration + Vite build）與 GitHub Actions `ci.yml`。
- **防禦性程式設計與回歸測試**：靜音 `0%`、`NaN`/`Infinity` 清洗、`350ms` 事件互斥、MIDI CC 互斥與持久化、`WeakMap`/`WeakSet` 去重、`Shadow DOM` + `createElementNS` CSP 防護。
- **誠實的驗證界線**：`AGENTS.md` 與 `docs/QA_REPORT.md` 明確區隔自動化測試與實體硬體（`KORG nanoKONTROL2`、麥克風、HDMI 大螢幕）驗收狀態。

---

## 2. 尚未完成的工程能力與缺口

- **Vitest 覆蓋率未達標**：`68.48% Stmts / 59.01% Branch`（低於 `vitest.config.ts` 設定的 `80% / 70%` 門檻），導致 CI `test:coverage` 會失敗。
- **外掛核心測試未納入 v8 插樁**：`extension/matsCaptionCore.js` 以 `vm.runInNewContext` 載入，報表顯示 `0%`。
- **最新 commit（`6e7c9c1`）尚未重跑 Playwright E2E / Stress / Performance**。
- **`npm audit` 存在 2 項告警**：`source-map-js`（high）與 `vite`（critical，dev-server 相關）。
- **Bundle 體積與大型靜態影音未最佳化**：`dist/assets/index-*.js` 約 `821 kB`；`public/video/` 含多支大型 `.mov`。
- **實體硬體彩排與長時 Soak Test 尚未完成**。
- **GitHub Branch Protection 與 Vercel checks 綁定尚未設定**（**待本人確認**遠端權限）。

---

## 3. P0 / P1 / P2 改善優先順序

| 優先級 | 項目 | 預估成本 | 驗收標準 |
| --- | --- | --- | --- |
| **P0** | 重跑 `test:e2e` / `test:stress` 驗證最新 `6e7c9c1`（含 P5 播放列） | 15–30 分鐘 | `npm run test:e2e`、`test:stress` 全數 PASS 並更新 `docs/QA_REPORT.md` |
| **P0** | 實機硬體彩排（依 `docs/EXHIBITION_CHECKLIST.md`） | 1–2 小時 | 實體 `nanoKONTROL2`、麥克風、HDMI 1080p/4K、真實 YouTube CC 外掛逐項簽核 |
| **P1** | 補齊 `useVoiceTuner.ts` / `useWebcamGesture.ts` 測試並讓 `matsCaptionCore.js` 改走 ESM/v8 可插樁路徑 | 2–4 小時 | `npm run test:coverage` 整體 ≥ `80% Stmts / 70% Branch`（不降門檻） |
| **P1** | 檢視並執行 `npm audit` 升級（`vite` / `source-map-js`） | 30–60 分鐘 | `npm run security:audit` 無 high/critical，且 `verify` + `test:e2e` 全數 PASS |
| **P1** | 將 `extension/` 打包成可下載 ZIP Artifact 加入 GitHub Actions | 30 分鐘 | CI workflow 產出可直接解壓載入 Chrome 的 ZIP |
| **P2** | `React.lazy` Code-Splitting（拆出 `SeeHowYouSpeakApp`、`MobileWebRemote`） | 1–2 小時 | 主入口 JS chunk 明顯低於 `500 kB`（無 Vite 警告） |
| **P2** | 清理／壓縮 `public/video/` 中過大的 `.mov`（45–63 MB） | 1–2 小時 | Repository 與首次載入體積顯著下降，且所有影片在 Chrome/Safari 正常播放 |
| **P2** | 執行 30–60 分鐘 Soak Test 與實體 GPU DevTools Profiling | 1–2 小時 | 留存 JS Heap 趨勢曲線與真實 FPS 數據（無持續記憶體成長） |
| **P2** | 啟用 GitHub Branch Protection（PR 必過 `verify` 才能合併） | 15 分鐘 | `main` 禁止未通過 CI 的直接合併 |

---

## 4. 給本人的面試收尾建議

1. **先核對**：瀏覽這 8 份文件，確認标記「**待本人確認**」的決策（ASR 放棄原因、遠端 Relay 細節、Cloudinary preset、Branch Protection）符合你的真實印象。
2. **精熟 5–10 個問題**：優先把 `TROUBLESHOOTING_LOG.md` 的案例 A～F 背成「問題 → 原因 → 解法 → 取捨」。
3. **不看文件講一遍**：確認能用自己的話流暢走完 `INTERVIEW_PREPARATION.md` 第 5 節列的 7 段核心程式碼。
