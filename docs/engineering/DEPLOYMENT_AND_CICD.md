# DEPLOYMENT_AND_CICD.md — Git 工作流、建置與 CI/CD

> 盤點日期：2026-12-24 ｜ 依 `.github/workflows/ci.yml`、`vercel.json`、`package.json` 與 `git log` 整理。

---

## 1. Repository 與分支現況

- **Remote**：`https://github.com/yo-yo0613/pulse-lab-station.git`
- **分支**：僅有單一主幹 `main`（共 **80 commits**，最新 commit `6e7c9c1`）
- **Commit 風格**：後半段採用 Conventional Commits（`feat:`、`fix:`、`docs:`、`style:`、`chore:`、`perf:`）；早期部分 commit 訊息較簡短（如 `fix voice`、`add something`）。
- **團隊協作界線**（依 `AGENTS.md`）：不得任意覆蓋組員負責區域（首頁/弧形選單、文案、文字效果 JSON 規格）。

---

## 2. Build 與 Vercel 部署流程

設定檔：[vercel.json](file:///c:/Users/14L1/Desktop/%E4%BA%92%E5%8B%95%E5%89%B5%E6%84%8F%E8%A8%AD%E8%A8%88/vercel.json)

```json
{
  "buildCommand": "npm run build",
  "outputDirectory": "dist",
  "framework": "vite",
  "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]
}
```

- **線上網址**：`https://pulse-lab-station.vercel.app/`
- **部署觸發**：推送到 GitHub `origin/main` 後由 Vercel 自動拉取並執行 `npm run build`（`tsc -b && vite build`），輸出 `dist/`。
- **SPA 路由重寫**：所有路徑重導向 `/index.html`，確保 `/remote`、`/share` 等路由重整不回 404。
- **Chrome Extension 發布**：`extension/` 尚未上架 Chrome Web Store，目前採開發者模式「載入未封裝項目」本機測試與展演（未打包 ZIP release workflow）。

---

## 3. GitHub Actions CI/CD 機制

設定檔：[ci.yml](file:///c:/Users/14L1/Desktop/%E4%BA%92%E5%8B%95%E5%89%B5%E6%84%8F%E8%A8%AD%E8%A8%88/.github/workflows/ci.yml)

| Job | 觸發條件 | 執行步驟 |
| --- | --- | --- |
| `verify` | `push` / `pull_request` 到 `main`，或手動 `workflow_dispatch` | `npm ci` → `lint` → `typecheck` → `format:check` → `test:coverage` → `build` → 安裝 Playwright Chromium → `test:e2e` → `security:audit || true` → 上傳 `coverage/`、`playwright-report/`、`test-results/`（保留 14 天） |
| `stress-soak` | 僅限 `workflow_dispatch`（依賴 `verify`） | 可帶入 `soak_minutes` 執行 `test:stress` 與 `test:performance` |

---

## 4. 現有 CI/CD 缺口與改善建議

1. **`test:coverage` 門檻會卡住 CI**：目前 `vitest.config.ts` 設定全域 `80% / 70%`，但實際整體覆蓋率為 `68.48% / 59.01%`；在補齊 `useVoiceTuner.ts` / `useWebcamGesture.ts` 測試與修正 `matsCaptionCore.js` 插樁前，`ci.yml` 的 `test:coverage` 步驟會失敗。
2. **尚未驗證 GitHub Branch Protection**：目前採單一 `main` 直接推送，尚未確認遠端是否開啟 PR 必須通過 CI 才能合併（**待本人確認**）。
3. **缺少 `security:audit` 阻斷策略**：目前設定 `|| true` 僅作為報告，尚未針對 `vite` 與 `source-map-js` 告警做升級或白名單管理。
4. **缺少 `extension/` 自動打包 Artifact**：建議未來新增步驟將 `extension/` 打包為可下載 ZIP Artifact。
5. **Vercel Preview 部署門檻**：`vercel.json` 僅跑 `npm run build`（不包含測試）；建議依賴 GitHub Checks 通過後再合併至 `main`。
