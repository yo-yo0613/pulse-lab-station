(function (globalScope) {
  'use strict';

  function clamp(val, min, max) {
    if (typeof val !== 'number' || !Number.isFinite(val)) return min;
    return Math.max(min, Math.min(max, val));
  }

  function seededRnd(n) {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  /**
   * 5 秒聲學環形歷史緩衝區（Acoustic Ring Buffer）
   * 解決 ASR 回傳延遲（0.3s ~ 3s）導致「人已安靜字才爆」的視聽錯位問題
   */
  function createAcousticRingBuffer(maxDurationMs) {
    const windowMs =
      typeof maxDurationMs === 'number' && Number.isFinite(maxDurationMs) && maxDurationMs >= 500
        ? maxDurationMs
        : 5000;
    const samples = [];

    return {
      push(tsMs, rms, highFreqRatio) {
        if (typeof tsMs !== 'number' || !Number.isFinite(tsMs)) return;
        const safeRms = typeof rms === 'number' && Number.isFinite(rms) ? Math.max(0, rms) : 0;
        const safeHf =
          typeof highFreqRatio === 'number' && Number.isFinite(highFreqRatio)
            ? clamp(highFreqRatio, 0, 1)
            : 0;
        samples.push({ tsMs, rms: safeRms, highFreqRatio: safeHf });

        const cutoff = tsMs - windowMs;
        while (samples.length > 0 && samples[0].tsMs < cutoff) {
          samples.shift();
        }
      },

      queryWindow(startMs, endMs) {
        if (
          typeof startMs !== 'number' ||
          typeof endMs !== 'number' ||
          !Number.isFinite(startMs) ||
          !Number.isFinite(endMs) ||
          endMs < startMs
        ) {
          return { peakRms: 0, avgRms: 0, peakHighFreq: 0, sampleCount: 0 };
        }
        let peakRms = 0;
        let sumRms = 0;
        let peakHighFreq = 0;
        let count = 0;
        for (let i = 0; i < samples.length; i++) {
          const s = samples[i];
          if (s.tsMs >= startMs && s.tsMs <= endMs) {
            if (s.rms > peakRms) peakRms = s.rms;
            if (s.highFreqRatio > peakHighFreq) peakHighFreq = s.highFreqRatio;
            sumRms += s.rms;
            count += 1;
          }
        }
        return {
          peakRms,
          avgRms: count > 0 ? sumRms / count : 0,
          peakHighFreq,
          sampleCount: count,
        };
      },

      queryRecent(nowMs, lookbackMs) {
        const back =
          typeof lookbackMs === 'number' && Number.isFinite(lookbackMs) && lookbackMs > 0
            ? lookbackMs
            : 650;
        return this.queryWindow(nowMs - back, nowMs);
      },

      size() {
        return samples.length;
      },

      reset() {
        samples.length = 0;
      },
    };
  }

  function extractLatestPhrase(text, maxLen) {
    const limit = typeof maxLen === 'number' && maxLen > 0 ? maxLen : 14;
    const trimmed = typeof text === 'string' ? text.trim() : '';
    if (!trimmed) return '';
    // 依中英文標點切分，只留最新一句短句（像 SRT 字幕節奏）
    const parts = trimmed
      .split(/[，。！？、；;,.!?]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const latest = parts.length > 0 ? parts[parts.length - 1] : trimmed;
    const chars = Array.from(latest);
    return chars.length > limit ? chars.slice(-limit).join('') : latest;
  }

  /**
   * 雙階段字幕渲染規劃（決策 4A + 5A）：
   * - Interim（暫定字）：平穩純白出字，不觸發 spiky/ripple 避免閃爍抖動
   * - Final（確認字）：依詞級時間戳回查 5 秒聲學緩衝區，僅對 1~2 個焦點字套用 Demo 級強特效，其餘保持正常方正比例
   */
  function buildAsrCharPlan(frame, ringBuffer, avgRms, options) {
    if (!frame || typeof frame.text !== 'string') return [];
    const clippedText = extractLatestPhrase(frame.text, 14);
    if (!clippedText) return [];

    const sensitivity = clamp(options?.sensitivity ?? 1.15, 0.5, 2.2);
    const isDemo = (options?.dramaMode || 'demo') === 'demo';
    const gain = isDemo ? 1.0 : 0.65;
    const baseAvg = Math.max(0.02, typeof avgRms === 'number' && Number.isFinite(avgRms) ? avgRms : 0.06);
    const nowMs =
      typeof frame.receivedAtMs === 'number' && Number.isFinite(frame.receivedAtMs)
        ? frame.receivedAtMs
        : Date.now();

    const chars = Array.from(clippedText);

    // 階段一：Interim 暫定字幕 — 最後 1~2 字即時吃最新音量微幅放大／變粗（不觸發尖刺防閃爍）
    if (!frame.isFinal) {
      const liveStats = ringBuffer ? ringBuffer.queryRecent(nowMs, 260) : null;
      const liveRatio = liveStats ? (liveStats.peakRms / baseAvg) * sensitivity : 1;
      const tailBoost = clamp((liveRatio - 1.0) * 0.35 * gain, 0, 0.28);
      return chars.map((ch, idx) => {
        const isTail = idx >= chars.length - 2 && !/[，。！？、,.!?…\s]/.test(ch);
        return {
          ch,
          idx,
          sizeMul: isTail ? 1.0 + tailBoost : 0.96,
          sx: 1.0,
          weight: isTail && liveRatio > 1.15 ? 800 : 600,
          yOff: isTail ? -tailBoost * 16 : 0,
          rot: 0,
          alpha: isTail ? 0.96 : 0.86,
          blur: 0,
          fx: 'none',
          fxAmt: 0,
        };
      });
    }

    // 階段二：Final 確認字幕 — 依詞級時間戳回查聲學峰值
    const streamEpochMs =
      typeof options?.streamStartEpochMs === 'number' && Number.isFinite(options.streamStartEpochMs)
        ? options.streamStartEpochMs
        : null;

    // 將 words 的時間區間對應到每個字元索引
    const charMetrics = new Array(chars.length).fill(null);
    const words = Array.isArray(frame.words) ? frame.words : [];

    if (words.length > 0 && ringBuffer) {
      let cursor = 0;
      for (let wIdx = 0; wIdx < words.length && cursor < chars.length; wIdx++) {
        const w = words[wIdx];
        if (!w || typeof w.word !== 'string') continue;
        const wChars = Array.from(w.word.trim());
        if (wChars.length === 0) continue;

        let stats;
        if (streamEpochMs !== null && typeof w.start === 'number' && typeof w.end === 'number') {
          const sMs = streamEpochMs + w.start * 1000 - 80;
          const eMs = streamEpochMs + Math.max(w.end, w.start + 0.12) * 1000 + 80;
          stats = ringBuffer.queryWindow(sMs, eMs);
        }
        if (!stats || stats.sampleCount === 0) {
          stats = ringBuffer.queryRecent(nowMs, 750);
        }

        const durationSec =
          typeof w.start === 'number' && typeof w.end === 'number' ? Math.max(0, w.end - w.start) : 0;

        for (let k = 0; k < wChars.length && cursor < chars.length; k++) {
          charMetrics[cursor] = { stats, durationSec };
          cursor += 1;
        }
      }
    }

    const fallbackStats = ringBuffer
      ? ringBuffer.queryRecent(nowMs, 750)
      : { peakRms: baseAvg, avgRms: baseAvg, peakHighFreq: 0, sampleCount: 0 };

    let peakCount = 0;
    let stretchCount = 0;
    let tenseCount = 0;
    return chars.map((ch, idx) => {
      const entry = charMetrics[idx] || { stats: fallbackStats, durationSec: 0 };
      const stats = entry.stats;
      const ratio = (stats.peakRms / baseAvg) * sensitivity;
      const isPunct = /[，。！？、,.!?…\s]/.test(ch);

      const isPeak = !isPunct && ratio > 1.45 && peakCount < 2;
      const isSustained =
        !isPunct && !isPeak && stretchCount < 1 && (entry.durationSec >= 0.45 || ratio > 1.28);
      const isTense =
        !isPunct && !isPeak && !isSustained && tenseCount < 1 && stats.peakHighFreq > 0.5 && ratio > 1.12;
      const isQuiet = ratio < 0.78;

      if (isPeak) {
        peakCount += 1;
        return {
          ch,
          idx,
          sizeMul: 1.34 + clamp((ratio - 1.4) * 0.3, 0, 0.22) * gain,
          sx: 1.04,
          weight: 900,
          yOff: -9 * gain,
          rot: (seededRnd(idx * 13 + 5) > 0.5 ? 1 : -1) * (4 + 2.5 * gain),
          alpha: 1,
          blur: 0,
          fx: 'spiky',
          fxAmt: 0.48 + 0.16 * gain,
        };
      }
      if (isSustained) {
        stretchCount += 1;
        return {
          ch,
          idx,
          sizeMul: 1.14 + 0.14 * gain,
          sx: 1.32 + 0.2 * gain,
          weight: 800,
          yOff: -4 * gain,
          rot: -3 * gain,
          alpha: 1,
          blur: 0,
          fx: isDemo && ratio > 1.32 ? 'bulge' : 'none',
          fxAmt: 0.38,
        };
      }
      if (isTense) {
        tenseCount += 1;
        return {
          ch,
          idx,
          sizeMul: 1.06,
          sx: 1.0,
          weight: 700,
          yOff: -3 * gain,
          rot: (seededRnd(idx * 7) - 0.5) * 7 * gain,
          alpha: 0.96,
          blur: 0,
          fx: 'ripple',
          fxAmt: 2.0 * gain,
        };
      }
      if (isQuiet) {
        return {
          ch,
          idx,
          sizeMul: 0.88,
          sx: 1.0,
          weight: 500,
          yOff: 3,
          rot: 0,
          alpha: 0.82,
          blur: 0,
          fx: 'none',
          fxAmt: 0,
        };
      }

      // 一般字嚴格維持方正清晰比例（sx = 1.0），突顯焦點字反差且絕不壓扁
      return {
        ch,
        idx,
        sizeMul: 1.0,
        sx: 1.0,
        weight: 600,
        yOff: 0,
        rot: 0,
        alpha: 0.96,
        blur: 0,
        fx: 'none',
        fxAmt: 0,
      };
    });
  }

  const api = {
    extractLatestPhrase,
    createAcousticRingBuffer,
    buildAsrCharPlan,
  };

  globalScope.ShysAcousticSync = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
