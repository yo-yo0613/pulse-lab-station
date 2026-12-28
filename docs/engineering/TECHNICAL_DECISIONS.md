# TECHNICAL_DECISIONS.md — 技術選型與 A/B 決策紀錄

> 盤點日期：2026-12-24 ｜ 依實際 Git History、原始碼與企劃決策整理。  
> 凡屬歷史會議中未留存原始書面記錄之動機，均標記「**待本人確認**」。

---

## 1. 核心技術選型總覽

| 領域 | 採用技術 | 主要理由 | Trade-off / 限制 |
| --- | --- | --- | --- |
| 前端框架與建置 | React `19.2.8` + TypeScript `~6.0.2` + Vite `8.3.0` + Tailwind CSS `4.3.3` | 元件化與型別安全佳，Vite 熱重載與靜態部署適合展演迭代 | SPA 打包單檔偏大（`dist/assets/index-*.js` 約 `821 kB`，尚未 code-splitting） |
| 動態字幕渲染（P4/P5） | 原生 **Canvas 2D**（`shysCanvasRenderer.ts` + `shysExactEngine.ts`） | 精準實現 `spiky` 爆裂、`liquify` 整句液化、`bulge` 魚眼、`ripple` 顫抖，與組長原型像素一致 | 需自行管理 `devicePixelRatio`、快取與 `rAF` 迴圈；無原生 DOM 選取文字能力 |
| 聲學比對演算法 | 一維 **DTW**（`src/utils/audioDTW.ts`） | 允許講話快慢局部伸縮，比逐幀歐氏距離更貼合真人模仿 | 未做語音辨識（ASR），無法驗證是否念對字詞；僅比較音量與音高曲線 |
| 音訊處理 | 原生 **Web Audio API** | 零後端成本、低延遲、可直接在瀏覽器做 F0 自相關與 Dry/Wet 回音 | 受瀏覽器 Autoplay 政策、系統麥克風鎖定與 `AudioContext` `suspended` 狀態限制 |
| 展演硬體控制 | **Web MIDI API**（`KORG nanoKONTROL2`）+ **MediaPipe** 雙支援 | 實體控制器不受現場燈光與人潮干擾；保留 Webcam 手勢展示互動感 | Web MIDI 主要支援 Chromium 系瀏覽器（Chrome/Edge），iOS Safari 不支援 |
| YouTube 串接 | **Chrome Extension Manifest V3**（純 JS，Shadow DOM） | 繞開 iframe 限制，直接掛載在有 CC 字幕的 YouTube 影片上 | 受限於 YouTube `Trusted Types` CSP 與 SPA DOM 變動，需持續維護選擇器 |
| 自動化驗證 | **Oxlint** + **Prettier (scoped)** + **Vitest v8** + **Playwright** | 速度快、零冗餘工具鏈，能覆蓋演算法、整合與本機 DOM Fixture E2E | 本機軟體渲染（SwiftShader）FPS 不可代表實體 GPU；自動化無法取代實體硬體測試 |

---

## 2. 關鍵 A/B 技術決策對照表

| 編號 | 問題情境 | A 方案（採用） | B 方案（未採用） | 選擇原因與 Trade-off | 對應 Commit |
| --- | --- | --- | --- | --- | --- |
| D1 | 動態字幕爆炸視覺 | **純白 `#FFFFFF` 放射尖刺 / 液化**（貼合組長規格） | 橘黃色強調 / 多邊形碎片 | 統一黑白極簡美學，避免色彩搶戲；但失去色彩情緒維度 | `4344975`, `e966786` |
| D2 | YouTube 中文字爆麥位移 | **限制 `scale 1.12~1.24` 與 1~2 焦點字 + `margin`** | 大幅位移（`14~22`）與整句爆裂 | 繁體中文筆畫密，過度位移會變成無法辨識的黑塊 | `232e576`, `7ec0883` |
| D3 | 筆電收音偏小 | **85Hz 高通濾波 + 最高 `12.0x` 推桿軟體增益** | 完全依賴 OS 系統麥克風設定 | 展場借用筆電硬體常被鎖在 50%，軟體補償可救回即時互動；但增益過高可能放大底噪 | `9a4f9ec`, `232e576` |
| D4 | 調音試玩無錄音時 | **自動退回原片音軌即時變聲** | 禁用推桿直到完成錄音 | 評審或 Demo 現場插上 MIDI 推桿可立即聽到變化，不必多按切換鍵 | `232e576` |
| D5 | Webcam 手勢誤觸 | **僅在選片頁允許左右揮手，其餘頁只留舉手確認** | 全站啟用左右揮手 | 避免演戲或看結算時肢體動作太大誤觸跳頁 | `232e576` |
| D6 | 借用 MIDI CC 撞號（`40/41/42`） | **CC 互斥優先權 + Button Learn + `localStorage` 記憶** | 寫死出廠預設 CC | 借用器材常被前人改鍵位，互斥 + 持久化可避免推滑桿誤觸導覽 | `7ec0883`, `b4b3f7d` |
| D7 | `■ STOP` 鍵行為 | **一般頁返回上一頁；錄音中結束錄音** | 直接整局重設（`RESTART`） | 展演操作快時誤按風險高，返回比清空音檔安全 | `b4b3f7d` |
| D8 | 動態字幕引擎實作 | **完整移植組長 HTML 原碼（`shysExactEngine.ts`）+ Golden Test** | 依概念自行簡化重寫 | 避免「看起來差不多但數值不對」，以 `takes.loud` 11 字逐字驗證鎖死一致性 | `b92f32d`, `6e7c9c1` |
| D9 | 展演前品質治理 | **Quality Gate（Oxlint + Vitest + Playwright + Round-2 Review）** | 僅依賴 `npm run build` | Build 成功無法證明無 Hooks 錯誤、靜音計分 Bug 或 MIDI 誤綁 | `dd99de8` |
| D10 | 動態展示循環方式 | **保留 `seg` 分句進場 + 實體播放/暫停/拖曳列** | 毛毛蟲式正弦波持續蠕動 | 組長明確否定正弦波蠕動感，改回清晰分句與手動播放控制 | `f192aa3`, `6e7c9c1` |

---

## 3. 曾考慮但未採用 / 已移除的方案

- **上傳錄音 / 多人白板 / 匯出參數 JSON UI**：組長明確表示「只要文字漂亮」，因此未將這些原型工具 UI 搬入 `ShysV2ShowcaseApp`。
- **Netflix / 原生 Podcast App 直接串接**：因平台封閉與 DRM 限制無法直接掛載，改以「有 YouTube 影片版的 Podcast（搭配 CC 字幕）+ Chrome MV3 擴充功能」替代。
- **語音辨識（ASR）自動逐字對齊**：目前專案未接入 Whisper / Web Speech ASR（**待本人確認**是否因延遲、離線穩定度或配額成本放棄）；現行網頁採「台詞預設文字 + 真實音量/音高分析」。
- **在 CI 中對真實 YouTube 壓測**：改用 `tests/fixtures/youtubePlayerFixture.html` 本機 DOM Fixture，避免違反平台條款與網路波動導致假紅燈。
- **後端資料庫／即時多人同步伺服器**：純前端靜態部署（Vercel）降低展演維運與斷網風險；遠端控制改採 `BroadcastChannel` 與輕量 `remoteRelay`（跨網路同步架構細節：**待本人確認**）。
