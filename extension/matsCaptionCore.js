(function (globalScope) {
  'use strict';

  function clamp(val, min, max) {
    if (typeof val !== 'number' || !Number.isFinite(val)) return min;
    return Math.max(min, Math.min(max, val));
  }

  /**
   * 僅採樣有聲幀的滑動自行標準化基準窗（排除靜音換氣與冷啟動誤差）
   */
  function createSelfNormalizer(maxSamples) {
    const capacity = Math.max(15, Number.isFinite(maxSamples) ? Math.floor(maxSamples) : 240);
    const ring = [];
    return {
      push(rms) {
        if (typeof rms === 'number' && Number.isFinite(rms) && rms > 0.015) {
          ring.push(rms);
          if (ring.length > capacity) ring.shift();
        }
      },
      getAverage() {
        if (ring.length < 15) return 0.06;
        let sum = 0;
        for (let i = 0; i < ring.length; i++) sum += ring[i];
        return Math.max(0.02, sum / ring.length);
      },
      getSampleCount() {
        return ring.length;
      },
      reset() {
        ring.length = 0;
      },
    };
  }

  /**
   * 從 YouTube 雙行滾動 CC DOM（.ytp-caption-segment[]）只抽取當前活躍短句，
   * 避免把上一句尾巴與下一句開頭硬黏在同一行。
   */
  function extractActiveCcLine(segments, maxLength) {
    const limit = typeof maxLength === 'number' && maxLength > 0 ? maxLength : 14;
    if (!Array.isArray(segments) || segments.length === 0) return '';
    const cleaned = segments.map((s) => (typeof s === 'string' ? s.trim() : '')).filter(Boolean);
    if (cleaned.length === 0) return '';

    let candidate = cleaned[cleaned.length - 1];
    if (cleaned.length >= 2) {
      const prev = cleaned[cleaned.length - 2];
      const latestChars = Array.from(candidate);
      const prevEndsSentence = /[。！？!?]$/.test(prev);
      if (latestChars.length <= 2 && !prevEndsSentence) {
        const joined = `${prev}${candidate}`;
        if (Array.from(joined).length <= limit) {
          candidate = joined;
        }
      }
    }

    const clauses = candidate
      .split(/[，。！？、；;,.!?]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const latestClause = clauses.length > 0 ? clauses[clauses.length - 1] : candidate;
    const chars = Array.from(latestClause);
    return chars.length > limit ? chars.slice(-limit).join('') : latestClause;
  }

  /**
   * 比對 YouTube CC 字幕更新是否屬於自動字幕往後追加（避免重置整行定格動畫）
   */
  function diffCaptionUpdate(prevText, nextText, maxLength) {
    const limit = maxLength || 28;
    const prev = typeof prevText === 'string' ? prevText.trim() : '';
    const next = typeof nextText === 'string' ? nextText.trim() : '';

    if (!next) return { kind: 'clear', text: '', appended: '' };
    if (next === prev) return { kind: 'noop', text: prev, appended: '' };
    if (prev && next.startsWith(prev) && next.length <= limit) {
      return { kind: 'append', text: next, appended: next.slice(prev.length) };
    }
    const clipped = next.length > limit ? next.slice(-limit) : next;
    return { kind: 'replace', text: clipped, appended: '' };
  }

  /**
   * 完整爆炸特效 ADSR 生命週期（Attack -> Hold -> Release）
   * 解決特效只閃一幀就被下一幀音量掉回截斷（跑一半）的問題
   */
  function evaluateSpikeEnvelope(triggeredAtMs, nowMs, timing) {
    if (
      triggeredAtMs === null ||
      typeof triggeredAtMs !== 'number' ||
      !Number.isFinite(triggeredAtMs) ||
      typeof nowMs !== 'number' ||
      !Number.isFinite(nowMs) ||
      nowMs < triggeredAtMs
    ) {
      return { active: false, phase: 'idle', amplitude: 0 };
    }
    const attackMs = Math.max(10, timing?.attackMs ?? 70);
    const holdMs = Math.max(0, timing?.holdMs ?? 200);
    const releaseMs = Math.max(10, timing?.releaseMs ?? 240);
    const elapsed = nowMs - triggeredAtMs;

    if (elapsed < attackMs) {
      const t = elapsed / attackMs;
      return { active: true, phase: 'attack', amplitude: 1 - Math.pow(1 - t, 3) };
    }
    if (elapsed < attackMs + holdMs) {
      return { active: true, phase: 'hold', amplitude: 1 };
    }
    const rel = elapsed - attackMs - holdMs;
    if (rel < releaseMs) {
      const t = rel / releaseMs;
      return { active: true, phase: 'release', amplitude: Math.max(0, 1 - t * t) };
    }
    return { active: false, phase: 'idle', amplitude: 0 };
  }

  function computeCharStyle(ratio, normRel, isFocalPeak) {
    const safeRatio = typeof ratio === 'number' && Number.isFinite(ratio) ? ratio : 1;
    const safeNorm = clamp(normRel, 0, 100);
    const yOff = clamp(-(safeRatio - 1.0) * 14, -10, 6);
    const scale = isFocalPeak
      ? clamp(1.12 + (safeNorm / 100) * 0.12, 1.12, 1.24)
      : clamp(0.95 + (safeNorm / 100) * 0.14, 0.94, 1.1);
    const weight = isFocalPeak ? 900 : clamp(Math.round(500 + (safeNorm / 100) * 300), 500, 800);
    return { yOff, scale, weight };
  }

  const api = {
    clamp,
    createSelfNormalizer,
    extractActiveCcLine,
    diffCaptionUpdate,
    evaluateSpikeEnvelope,
    computeCharStyle,
  };

  globalScope.MatsCaptionCore = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
