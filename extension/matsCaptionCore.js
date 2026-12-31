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

  function measureVisualUnits(text) {
    if (typeof text !== 'string' || !text) return 0;
    let units = 0;
    const chars = Array.from(text);
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      if (/\s/.test(ch)) units += 0.35;
      else if (/^[\u0020-\u007E]$/.test(ch)) units += 0.55;
      else units += 1.0;
    }
    return Math.round(units * 100) / 100;
  }

  const CC_SOFT_PARTICLES = new Set(['了', '啊', '啦', '喔', '嘛', '呢', '吧']);

  /**
   * 將 YouTube CC 字幕正向整頁分頁（完全取代 slice(-14) 滑動跑馬燈）：
   * 保護完整英文單字、依句末標點與候選逗號切分，並回傳非重疊頁面陣列。
   */
  function paginateCcLine(text, maxPageUnits) {
    // 若已載入共用分頁核心 ShysAcousticSync，直接委派以確保 CC 與 ASR 分頁規則 100% 一致
    if (
      globalScope.ShysAcousticSync &&
      typeof globalScope.ShysAcousticSync.paginatePlainText === 'function'
    ) {
      return globalScope.ShysAcousticSync.paginatePlainText(text, maxPageUnits);
    }
    const limit =
      typeof maxPageUnits === 'number' && Number.isFinite(maxPageUnits) && maxPageUnits >= 4
        ? maxPageUnits
        : 11.5;
    const minCommaUnits = Math.min(5.0, limit * 0.45);
    const trimmed = typeof text === 'string' ? text.trim() : '';
    if (!trimmed) return [];

    const tokens = [];
    const re = /([A-Za-z0-9']+)|([。！？!?])|([，、；;,])|(\s+)|([^\sA-Za-z0-9'。！？!?，、；;,])/g;
    let m;
    while ((m = re.exec(trimmed)) !== null) {
      if (m[1]) tokens.push({ text: m[1], kind: 'latin', units: measureVisualUnits(m[1]) });
      else if (m[2]) tokens.push({ text: m[2], kind: 'terminal', units: 0.5 });
      else if (m[3]) tokens.push({ text: m[3], kind: 'soft', units: 0.5 });
      else if (m[4]) tokens.push({ text: ' ', kind: 'space', units: 0.35 });
      else if (m[5]) tokens.push({ text: m[5], kind: 'cjk', units: 1.0 });
    }

    const pages = [];
    let buf = [];
    let bufUnits = 0;

    const flush = () => {
      const str = buf
        .map((t) => t.text)
        .join('')
        .replace(/\s+/g, ' ')
        .trim();
      if (str) pages.push(str);
      buf = [];
      bufUnits = 0;
    };

    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (tok.kind === 'terminal') {
        flush();
        continue;
      }
      if (tok.kind === 'soft') {
        if (bufUnits >= minCommaUnits) flush();
        else if (buf.length > 0) {
          buf.push(tok);
          bufUnits += tok.units;
        }
        continue;
      }
      if (tok.kind === 'space') {
        if (buf.length === 0) continue;
        const nextTok = tokens[i + 1];
        if (
          nextTok &&
          nextTok.kind !== 'terminal' &&
          nextTok.kind !== 'soft' &&
          bufUnits + tok.units + nextTok.units > limit
        ) {
          flush();
          continue;
        }
        buf.push(tok);
        bufUnits += tok.units;
        continue;
      }
      if (buf.length > 0 && bufUnits + tok.units > limit) {
        let splitAfter = -1;
        let scanUnits = 0;
        for (let k = 0; k < buf.length; k++) {
          scanUnits += buf[k].units;
          if (
            scanUnits >= Math.max(5.5, limit * 0.5) &&
            (buf[k].kind === 'soft' || CC_SOFT_PARTICLES.has(buf[k].text))
          ) {
            splitAfter = k;
          }
        }
        if (splitAfter >= 0 && splitAfter < buf.length - 1) {
          const headStr = buf
            .slice(0, splitAfter + 1)
            .map((t) => t.text)
            .join('')
            .replace(/\s+/g, ' ')
            .trim();
          if (headStr) pages.push(headStr);
          buf = buf.slice(splitAfter + 1).filter((t, idx) => !(idx === 0 && t.kind === 'space'));
          bufUnits = buf.reduce((acc, t) => acc + t.units, 0);
        } else {
          flush();
        }
      }
      buf.push(tok);
      bufUnits += tok.units;
    }
    flush();
    return pages;
  }

  /**
   * 從 YouTube 雙行滾動 CC DOM（.ytp-caption-segment[]）只抽取當前活躍頁，
   * 避免把上一句尾巴與下一句開頭硬黏在同一行或滑動硬砍。
   */
  function extractActiveCcLine(segments, maxPageUnits) {
    const limit =
      typeof maxPageUnits === 'number' && Number.isFinite(maxPageUnits) && maxPageUnits >= 4
        ? maxPageUnits
        : 11.5;
    if (!Array.isArray(segments) || segments.length === 0) return '';
    const cleaned = segments.map((s) => (typeof s === 'string' ? s.trim() : '')).filter(Boolean);
    if (cleaned.length === 0) return '';

    let candidate = cleaned[cleaned.length - 1];
    if (cleaned.length >= 2) {
      const prev = cleaned[cleaned.length - 2];
      const latestUnits = measureVisualUnits(candidate);
      const prevEndsSentence = /[。！？!?]$/.test(prev);
      if (latestUnits <= 2 && !prevEndsSentence) {
        const joined = `${prev}${candidate}`;
        if (measureVisualUnits(joined) <= limit) {
          candidate = joined;
        }
      }
    }

    const pages = paginateCcLine(candidate, limit);
    return pages.length > 0 ? pages[pages.length - 1] : '';
  }

  /**
   * 比對 YouTube CC 字幕更新是否屬於自動字幕往後追加（避免重置整行定格動畫）
   */
  function diffCaptionUpdate(prevText, nextText, maxPageUnits) {
    const limit =
      typeof maxPageUnits === 'number' && Number.isFinite(maxPageUnits) && maxPageUnits >= 4
        ? maxPageUnits
        : 28;
    const prev = typeof prevText === 'string' ? prevText.trim() : '';
    const next = typeof nextText === 'string' ? nextText.trim() : '';

    if (!next) return { kind: 'clear', text: '', appended: '' };
    if (next === prev) return { kind: 'noop', text: prev, appended: '' };
    if (prev && next.startsWith(prev) && measureVisualUnits(next) <= limit) {
      return { kind: 'append', text: next, appended: next.slice(prev.length) };
    }
    const pages = paginateCcLine(next, limit);
    const paged = pages.length > 0 ? pages[pages.length - 1] : next;
    if (paged === prev) return { kind: 'noop', text: prev, appended: '' };
    return { kind: 'replace', text: paged, appended: '' };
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
    measureVisualUnits,
    paginateCcLine,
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
