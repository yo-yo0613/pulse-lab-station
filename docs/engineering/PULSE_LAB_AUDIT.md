# PULSE_LAB_AUDIT.md — PULSE LAB（30 秒動能 Kiosk）33 項防護實作盤點

> 盤點日期：2026-12-24 ｜ 依實際原始碼逐檔核對（**未修改業務程式碼**）。  
> **重要原則：對話中討論過 ≠ 已寫進程式碼；已寫進程式碼 ≠ 已通過 8 小時實機驗證。**

---

## 1. 核心模組對應

| 模組 | 檔案路徑 | 主要責任 |
| --- | --- | --- |
| 入口與 Wake Lock | `src/App.tsx`（`PulseLabStationApp`） | FSM 狀態管理、`body.kiosk-locked`、Screen Wake Lock、Timer 清理 |
| 姿態偵測與硬體守護 | `src/services/poseDetector.ts` | MediaPipe 本地模型、超時降級、鏡頭記憶、心跳守門狗、主體鎖定 |
| 雙層 Canvas 與粒子池 | `src/components/DualKineticCanvas.tsx` | `Float32Array` 1000 粒子池、Clamped DPR、絕對時間戳倒數、快照緩衝 |
| 色彩查找表 | `src/utils/colorLut.ts` | 101 階（0–100）預烘焙 RGB/RGBA 查找表 |
| 原生音效合成引擎 | `src/services/soundEngine.ts` | Web Audio 壓限器、冷卻節流、`onended` 斷開、多頻段打擊與觸覺震動 |
| 海報離線合成 | `src/services/posterExporter.ts` | 單例 1080×1920 Canvas、`cover` 裁切、字體就緒、`toBlob()`、純白靜區 QR |
| 海報預覽與雲端雙軌 | `src/components/PosterModal.tsx` | 離線純文字 QR / Cloudinary 雲端同步、自動重置倒數、長按另存提示 |
| 事件封鎖與維護暗樁 | `src/utils/kioskLock.ts` | Event Jail、`Ctrl+Alt+Shift+Q` 與左上角連點 5 次解鎖 |

---

## 2. 逐項核對狀態（實際程式碼 vs 舊對話規格）

### ✅ 已實作於程式碼
| 項目 | 實際位置與實作細節 |
| --- | --- |
| 本地 MediaPipe WASM + 逾時備援 | `poseDetector.ts`：載入 `/models/wasm` 與 `/models/pose_landmarker_lite.task`，`Promise.race` 逾時切換游標模擬 |
| In-Flight 互斥鎖 | `poseDetector.ts`：`this.isDetecting` + `finally` 釋放 |
| 720p 軌道約束 + 鏡頭記憶 | `poseDetector.ts`：`1280×720`、`30fps`、`localStorage` (`pulse_preferred_camera_id`) |
| 軌道回收 + 冷卻重啟 | `poseDetector.ts`：`cleanTearDownStream()` 做 `track.stop()` + `setTimeout(..., 300)` |
| 主體黏著度 + 昏暗掉點緩衝 | `poseDetector.ts`：`1500ms` / `1.35x` 面積門檻、`DROPOUT_TOLERANCE_MS = 800` |
| 雙層 Canvas + `Float32Array` 粒子池 | `DualKineticCanvas.tsx`：`MAX_PARTICLES = 1000` Ring Buffer、無陣列 `splice`/`filter` |
| Color LUT | `colorLut.ts`：預先計算 101 階（0~100） |
| Clamped DPR ≤ 1.5 | `DualKineticCanvas.tsx`：`Math.min(window.devicePixelRatio || 1, 1.5)` |
| 絕對時間戳差分倒數 | `DualKineticCanvas.tsx`：`performance.now() - sessionStartTimeRef.current` |
| Web Audio 壓限器 + 冷卻 + `onended` disconnect | `soundEngine.ts`：`DynamicsCompressorNode`、`350ms` 冷卻、全節點 `onended` 斷開 |
| AudioContext 健康檢查與自癒 | `soundEngine.ts`：`suspended` → `resume()`、`closed` → 重建 |
| 雙頻段爆發打擊 + 震動 | `soundEngine.ts`：`85Hz→32Hz` Sine + `260Hz→50Hz` Triangle + `navigator.vibrate` |
| 單例 1080×1920 海報 Canvas | `posterExporter.ts`：`sharedCanvas` 靜態複用 + `clearRect()` |
| `object-fit: cover` 居中裁切 | `posterExporter.ts`：`getCoverCrop()` |
| `document.fonts.ready` 保全 | `posterExporter.ts`：繪製前 `await document.fonts.ready` |
| 非同步 `toBlob()` + `createObjectURL` | `posterExporter.ts`：`canvas.toBlob(..., 'image/png')` |
| QR 白色靜區 + Nearest-Neighbor | `posterExporter.ts`：`quietZone = 16` 白底 + `imageSmoothingEnabled = false` |
| Screen Wake Lock + `visibilitychange` 重拿 | `src/App.tsx`：監聽 `visibilitychange` 自動補掛 |
| Event Jail + 維護者暗樁 | `src/utils/kioskLock.ts`：攔截右鍵/雙指/快捷鍵；`Ctrl+Alt+Shift+Q` 或連點 5 次解鎖 |
| 海報無人自動重置 + 長按提示 | `PosterModal.tsx`：`inactivityResetSeconds` 倒數與右鍵/長按文字提示 |

---

### ⚠️ 與舊對話規格的落差 / 實作 Bug / 未驗證項目
1. **【實作 Bug】最佳瞬間快照最後一秒會被覆寫**  
   - 位置：`src/components/DualKineticCanvas.tsx`（`exportFinalSnapshotBlob()`）  
   - 問題：進入 `FREEZE_CAPTURE` 時又呼叫了一次 `captureSnapshotToBuffer()`，把 `ACTIVE` 期間儲存的最高動能瞬間覆蓋成結束當下的畫面。  
   - 影響：面試講到 Peak Snapshot Buffer 時，必須誠實補充這個已發現待修的覆寫 Bug。
2. **【潛在效能風險】高頻 `playChargeTone()` 每幀建立振盪器**  
   - 位置：`src/components/DualKineticCanvas.tsx`  
   - 問題：只要 `kineticIndex > 30`，60fps 每一幀都會呼叫 `playChargeTone()`。雖然有 `onended` disconnect，但缺少冷卻節流，高動能下每秒仍會建立大量暫態 `OscillatorNode`。
3. **【參數差異】實際常數與舊對話描述不同**  
   - 模型初始化逾時：**`3500ms`**（舊對話曾提 3s / 5s）  
   - 視訊凍結心跳間隔：**`3000ms`**（舊對話曾提 2s）  
   - 中央 ROI 範圍：**`10% ~ 90%`**（舊對話曾提 20%~80% / 25%~75%），且中央無人時會退回 `landmarksList[0]`。
4. **【雙軌現況】「100% 離線」與 Cloudinary 並存**  
   - 位置：`src/components/PosterModal.tsx`  
   - 現況：保留純離線文字 QR 模式，但同時接上 `uploadToCloudinary`（開啟時會等照片上傳完再合成海報）。面試時應準確描述為 **「離線純文字模式 ＋ 雲端分享模式雙軌並存」**。
5. **【尚未驗證】**  
   - Pulse Lab **沒有** 專屬的自動化單元測試覆蓋（目前 Vitest 聚焦於 SHYS 核心）。  
   - **尚未** 在無網路展演筆電上完成連續 8 小時無人值守實機 Soak Test。

---

## 3. 建議修補優先順序（若未來回頭維護 Pulse Lab）
- **P1**：修正 `exportFinalSnapshotBlob()`，僅在 `bestSnapshotEnergyRef.current === 0`（完全未拍到快照）時才補抓當下畫面。
- **P1**：為 `playChargeTone()` 加上至少 `80–120ms` 冷卻節流。
- **P2**：為 `colorLut.ts`、`getCoverCrop()` 與 `kioskLock.ts` 補上單元測試。
