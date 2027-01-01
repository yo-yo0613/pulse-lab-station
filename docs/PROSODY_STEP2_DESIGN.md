# SHYS Prosody Step 2 — 即時語調聲學偵測技術設計（設計階段，尚未改碼）

> **狀態**：Technical Design Only（**未修改任何正式 YouTube 外掛程式碼**）。
> 待設計組員完成 `docs/prosody-lab/prosody-showcase.html` 7 種語調視覺驗收後，再決定是否開立獨立分支（例如 `feat/prosody-step2`）進入 TDD 實作，完整保留 `v1.3.4` 穩定版本、39 項規則、MIDI、管理後台與 Shared Core。

---

## 一、設計目標與嚴格紅線

1. **只處理真實聲學訊號**：
   - 嚴禁把無聲區間、背景噪音或低信心幀的 `f0` 當作有效音高（一律標記 `voiced: false, f0: null`）。
   - 嚴禁只憑單一 `highFreqRatio` 就判定「氣音」「緊張」或「生氣／開心」等高階情緒；氣音近似必須同時滿足「低相對能量 + 高頻譜傾斜／高過零率 + 低週期性信心」。
   - 嚴禁為了製造視覺變化而塞入假音高、假時間戳或隨機假重音。
2. **保留既有 39 項規則單一來源**：
   - 不改動 `src/shared/subtitleRules.ts` 現有 25 條對應規則與 14 條協調規則的 Schema 與預設值；只把目前標記為 `step2` 的 4 項規則（`y`、`gap`、`blur`、`fadeout`）與相對化特徵接上真實即時訊號。

---

## 二、即時聲學特徵管線設計（`offscreen.js` → `acousticSync.js`）

### 1. 即時 F0 音高偵測與有聲／無聲門檻（`offscreen.js`）
- **演算法**：輕量時域 **Normalized Difference Function (YIN 簡化版 / Normalized Autocorrelation)**，在 16kHz 降採樣後的 512–1024 樣本視窗（32–64ms）計算，搜尋範圍鎖定人聲基頻 `75 Hz – 420 Hz`（lag `38 – 213`）。
- **有聲／無聲與信心門檻**：
  - `rms < noiseFloor * 1.4`（或 `< 0.015`）→ 直接判定 `voiced = false, f0 = null, confidence = 0`。
  - 正規化自相關峰值 `confidence < 0.72` → 判定為無聲／氣音／雜訊幀，`f0 = null`（絕不輸出跳動假音高）。
  - 加上 3 幀中位數濾波（Median-of-3）去除八度跳躍（octave jump）。

### 2. Relative Pitch 個人音高基準（`acousticSync.js`）
- 維護滑動 20 秒內的 **有聲幀半音基準（`baselineSemitone`）**：
  - `st = 12 * Math.log2(f0 / 100)`，只納入 `voiced === true && confidence >= 0.72` 的幀。
  - 採滑動中位數或慢速 EMA（`alpha = 0.04`）追蹤說話者自然聲線，計算 `stRel = st - baselineSemitone`。
  - 避免男聲（~110Hz）與女聲（~220Hz）因絕對音高不同而產生觸發門檻偏差。

### 3. Pitch Contour 升降趨勢
- 在每個詞的時間窗 `[word.start, word.end]`（回查 5 秒 `acousticRingBuffer` 的有效有聲樣本）計算起訖半音差 `deltaSt = stEnd - stStart` 與線性斜率 `slopeStPerSec`：
  - `deltaSt >= +2.5` 半音且 `voicedRatio >= 0.4` → 標記上揚趨勢（疑問／強調語尾），推升尾字 `yOff` 並維持平滑。
  - `deltaSt <= -2.5` 半音 → 標記下降趨勢（陳述／收尾）。
  - 若該詞有效有聲樣本數 `< 2` → 維持 `stRel = 0`，不做猜測。

### 4. Onset（瞬間重音）與 Hysteresis（遲滯觸發）
- **Onset 偵測**：計算相鄰 33ms 幀的能量上升斜率 `onsetDelta = rms[t] - rms[t-1]`（或 `dB[t] - dB[t-1]`），區分「突然爆音重音」與「持續大聲說話」。
- **Schmitt-Trigger Hysteresis**：
  - 進入重音門檻：`triggerThreshold`（例如 `1.95`）
  - 退出重音門檻：`triggerThreshold * 0.82`（例如 `1.60`）
  - 防止臨界音量附近反覆開關特效。

### 5. 相對發音時長（Relative Duration `dRel`）
- 維護說話者近 20 個詞的中位數單字時長 `medianCharDurSec`（排除停頓與異常長詞）。
- 計算 `dRel = wordCharDurSec / medianCharDurSec`，直接套用既有 Shared Core 規則 `rules[id="sx"]`（`inMin: 0.65, inMax: 2.2 → outMin: 80%, outMax: 200%`），取代目前寫死的 `durationSec >= 0.45`。

### 6. 真實頻譜特徵（取代寫死的 `highFreqRatio = 0.25`）
- 在 `offscreen.js` 同步計算真實 **Zero-Crossing Rate (ZCR)** 與簡易高低頻能量比（一階差分高通濾波 `y[n] = x[n] - x[n-1]` 的能量佔比，零 FFT 開銷）。
- **氣音近似條件**（多指標聯集，絕不單憑高頻判定）：
  - `voiced === false || confidence < 0.55`（低週期性）
  - 且 `rms` 位於低相對區間（`-12 dB ~ -3 dB`）
  - 且 `hfEnergyRatio > 0.48`
  - 僅驅動既有規則 `rules[id="blur"]`，不宣稱辨識情緒。

### 7. 停頓留白（`gap → ml`）與語尾漸弱（`fadeout`）
- **停頓留白**：當 Deepgram 詞級時間戳 `word[i].start - word[i-1].end > 0.08s` 且 `< coh.segTh`（未達換頁門檻）時，套用既有 `rules[id="gap"]` 輸出 `ml`（px）。
- **語尾漸弱**：比對相鄰詞平均相對音量，若 `wordDb[i] <= wordDb[i-1] - 4` 且間隔 `< 0.2s`、且 `rules[id="fadeout"].on === true`，遞減透明度與字級。

---

## 三、效能、延遲、同步與回歸風險評估

| 評估面向 | 預估影響 | 緩解策略 |
| :--- | :--- | :--- |
| **CPU 負載** | YIN / Autocorrelation（16kHz、512 樣本、每 33ms 一次、lag 38–213）約 `~85,000` 次浮點乘加／幀（`< 0.3ms / frame`，單核 CPU `< 1%`）。 | 採固定大小 `Float32Array` 零 GC 配置；低能量幀（`rms < 0.015`）直接短路跳過 lag 搜尋。 |
| **音訊處理延遲** | 32ms 分析窗與現有 33ms `SHYS_ASR_ACOUSTIC` 推送節奏重疊，不增加額外端到端字幕延遲；不影響 `sourceNode.connect(audioCtx.destination)` 直通喇叭。 | 保持 AudioWorklet 獨立音訊執行緒，不阻塞主線程渲染。 |
| **字幕時間戳同步** | `acousticRingBuffer` 每筆紀錄從 `{ tsMs, rms, highFreqRatio }` 擴充為 `{ tsMs, rms, hfRatio, f0, confidence, onsetDelta }`，仍沿用詞級 `[word.start, word.end]` 回查，不引入假同步。 | CC 模式無詞級時間戳，仍誠實維持近似策略，不宣稱精準逐字同步。 |
| **既有功能回歸** | 可能影響既有 `acousticSync.test.ts` 與 `subtitleStreamV134.test.ts` 之預設無 `f0` 測試輸入。 | 缺省 `f0 = null` 時退回 `yOff = 0` 與既有行為；開立獨立 `feat/prosody-step2` 分支，保留 `v1.3.4` 穩定基線與全部 136+ 自動化測試 + CI/CD。 |
