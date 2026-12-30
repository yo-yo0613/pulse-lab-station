# AGENTS.md — SHYS (SEE HOW YOU SPEAK) Development & Quality Gate Rules

## Core Mandates
- Follow `docs/QUALITY_GATE.md` and `docs/TESTING.md` on every code change.
- **Never** treat `npm run build` alone as proof that features work.
- **Never** add `eslint-disable`, `@ts-ignore`, `@ts-nocheck`, or lower thresholds to force a pass.
- **Never** delete or `.skip` failing tests to hide failures.
- **Never** fabricate test results, coverage numbers, or performance metrics.
- **Never** claim mock/automated tests prove physical hardware (`KORG nanoKONTROL2`, mic, HDMI big screen, venue lighting) works. Separate automated vs. hardware status explicitly.
- **Never** run `git push` or deploy to production without explicit user confirmation.
- **Never** overwrite teammates' work (`@林科余` home/arc menu, `@妤安` text-effect JSON/intro/carousel, `@耶穌養在地球的魚` copy).

## Quality Gate Workflow
1. Run `npm run verify` during daily development (`lint`, `typecheck`, `format:check`, `test`, `build`).
2. Run `npm run verify:full` before milestones (`verify` + `test:coverage` + `test:e2e` + `test:stress` + `test:performance`).
3. Perform **Double Verification**:
   - **Round 1**: Implementation verification (run actual checks).
   - **Round 2**: Independent code review (`git diff`, race conditions, stale closures, memory leaks, test effectiveness, scope creep).
4. Record outcomes honestly as `PASS`, `FAIL`, `SKIPPED`, or `NOT RUN` in `docs/QA_REPORT.md`.

## Definition of Done (DoD)
A task is complete only when:
- Requirement implemented without out-of-scope edits.
- `lint`, `typecheck`, relevant tests, regression tests, and `build` pass.
- Round-2 review completed and real findings fixed.
- Known limitations and manual hardware checks are documented.

## 開發與自動化測試規範（TDD & Regression）
- **修復 Bug 前**：先新增能重現問題的失敗回歸測試（RED），再修改程式碼通過測試（GREEN）。
- **新增功能時**：同步補上單元測試、整合測試及必要的 Playwright E2E 測試（驗證真實座標、透明度、DOM 或畫布像素變化，不只檢查設定值）。
- **修改共用核心時**：確認官網、獨立網頁管理後台與 Chrome 外掛三端均無回歸問題。
- **不降低標準**：不得為求通過而跳過測試、刪除有效斷言或放寬門檻。
- **CI 可重現性**：使用固定測試資料與模擬音訊時間軸，避免 CI 依賴 YouTube 網路環境或付費 ASR API；誠實區分模擬測試與真實環境測試涵蓋範圍。

## 品質檢查清單
每次功能開發完成後，自動執行以下適用項目：
- Lint（`npm run lint`）
- Formatting Check（`npm run format:check`）
- Type Check（`npm run typecheck`）
- Unit Test（`npm run test:unit`）
- Integration Test（`npm run test:integration`）
- Playwright E2E（`npm run test:e2e`）
- Coverage（`npm run test:coverage`）
- Production Build（`npm run build`）
- Extension Build & ZIP Packaging（`npm run sync:ext-core` + 乾淨 ZIP，驗證 `manifest.json` 合規）
- Secret Scan（確認無 API Key、`.env` 或私密資訊）

## Git 與 CI/CD 規範
- 檢查 `git diff`，確認沒有無關修改。
- 測試通過後 commit 並 push 至對應功能分支（禁止 force push、禁止未經確認合併或推送 `main`）。
- 由 GitHub Actions 執行遠端品質檢查；測試失敗時保留錯誤日誌、畫面截圖及 Playwright trace。
- 正式合併前確認 CI 全綠與必要的人工視覺抽樣驗收。

## 交付報告格式
每次交付簡潔回報以下 6 項（已由自動化測試充分覆蓋的功能，不要求使用者重複逐項人工驗收）：
1. 完成的功能。
2. 新增或修改的測試。
3. 測試結果及 Coverage 變化。
4. Commit Hash 與分支。
5. 尚未驗證的項目及已知限制。
6. 需要人工確認的視覺效果。
