(function (globalScope) {
  'use strict';

  function clamp(val, min, max) {
    if (typeof val !== 'number' || !Number.isFinite(val)) return min;
    return Math.max(min, Math.min(max, val));
  }

  /**
   * SHYS 8 大環境音效字幕規格（對應組員字帖特效與評審展示清單）
   */
  const SOUND_EVENT_SPECS = Object.freeze({
    wind: {
      id: 'wind',
      label: '風聲',
      ccText: '【風聲】',
      effectName: '波浪飄移',
      durationMs: 1800,
      cooldownMs: 2200,
      priority: 3,
      patterns: [
        /\bwind\b/i,
        /wind noise/i,
        /whoosh|swoosh|swish/i,
        /\bsigh\b/i,
        /\bgasp\b/i,
        /blowing/i,
        /rustling leaves/i,
        /air conditioning/i,
        /pant/i,
      ],
    },
    explosion: {
      id: 'explosion',
      label: '爆裂聲',
      ccText: '【爆裂聲】',
      effectName: '炸裂尖刺',
      durationMs: 1650,
      cooldownMs: 1500,
      priority: 9,
      patterns: [
        /explosion/i,
        /burst,\s*pop/i,
        /\bboom\b/i,
        /gunshot|gunfire/i,
        /firework|firecracker/i,
        /\bblast\b/i,
        /eruption/i,
        /thunder/i,
        /artillery/i,
      ],
    },
    collision: {
      id: 'collision',
      label: '撞擊聲',
      ccText: '【撞擊聲】',
      effectName: '擠壓回彈',
      durationMs: 1550,
      cooldownMs: 1400,
      priority: 8,
      patterns: [
        /smash|crash/i,
        /\bslam\b/i,
        /thump|thud/i,
        /\bbang\b/i,
        /breaking/i,
        /shatter/i,
        /skidding|tire squeal/i,
        /collision/i,
        /whack|smack|slap/i,
        /knock/i,
      ],
    },
    clicking: {
      id: 'clicking',
      label: '咔嚓聲',
      ccText: '【咔嚓聲】',
      effectName: '瞬間斷切跳動',
      durationMs: 1350,
      cooldownMs: 1300,
      priority: 6,
      patterns: [
        /camera/i,
        /click/i,
        /\bsnap\b/i,
        /clack/i,
        /tick/i,
        /shutter/i,
        /typewriter|typing|computer keyboard/i,
        /switch/i,
        /scissors/i,
      ],
    },
    siren: {
      id: 'siren',
      label: '警笛聲',
      ccText: '【警笛聲】',
      effectName: '週期高低波動',
      durationMs: 2100,
      cooldownMs: 2000,
      priority: 9,
      patterns: [
        /siren/i,
        /ambulance/i,
        /police car/i,
        /fire engine|fire truck/i,
        /emergency vehicle/i,
        /alarm/i,
        /wail/i,
        /car horn|honking/i,
      ],
    },
    cheering: {
      id: 'cheering',
      label: '歡呼聲',
      ccText: '【歡呼聲】',
      effectName: '放大震動',
      durationMs: 1900,
      cooldownMs: 2000,
      priority: 7,
      patterns: [
        /cheering/i,
        /applause/i,
        /crowd/i,
        /\bchant\b/i,
        /\bwhoop\b/i,
        /clapping/i,
        /\broar\b/i,
        /laughter|giggle/i,
      ],
    },
    buzzing: {
      id: 'buzzing',
      label: '嗡嗡聲',
      ccText: '【嗡嗡聲】',
      effectName: '高頻震動膨脹',
      durationMs: 1750,
      cooldownMs: 1800,
      priority: 5,
      patterns: [
        /\bbuzz/i,
        /\bbee\b|wasp|insect|mosquito|fly,\s*housefly/i,
        /\bhum\b/i,
        /vibrat/i,
        /telephone|ringtone/i,
        /electric shaver|drill|chainsaw/i,
      ],
    },
    rattling: {
      id: 'rattling',
      label: '搖晃聲',
      ccText: '【搖晃聲】',
      effectName: '左右搖晃擺盪',
      durationMs: 1700,
      cooldownMs: 1800,
      priority: 5,
      patterns: [
        /rattle/i,
        /shake|shaking/i,
        /maraca/i,
        /clatter/i,
        /jingle|tambourine|bell/i,
        /rustle/i,
        /coins/i,
      ],
    },
  });

  const IGNORED_AUDIOSET_RE =
    /^(speech|male speech|female speech|conversation|narration|monologue|music|singing|silence|inside,|outside,|background|television|radio)/i;

  const SPEC_LIST = Object.values(SOUND_EVENT_SPECS);

  /**
   * 將 AI 模型（AST AudioSet 527 類）Top-K 輸出對應至 SHYS 8 大環境音效分類
   */
  function mapAudioSetPredictionsToEvent(predictions, options) {
    if (!Array.isArray(predictions) || predictions.length === 0) return null;
    const minScore =
      options && typeof options.minScore === 'number' && Number.isFinite(options.minScore)
        ? clamp(options.minScore, 0.05, 0.95)
        : 0.22;
    const nowMs =
      options && typeof options.nowMs === 'number' && Number.isFinite(options.nowMs)
        ? options.nowMs
        : Date.now();

    let speechScore = 0;
    for (let i = 0; i < predictions.length; i++) {
      const p = predictions[i];
      if (!p || typeof p.label !== 'string' || typeof p.score !== 'number') continue;
      if (/^(speech|male speech|female speech|conversation|narration)/i.test(p.label.trim())) {
        if (p.score > speechScore) speechScore = p.score;
      }
    }

    // 若純人聲極度佔優，略微拉高門檻避免誤把普通講話當環境音效
    const effectiveMinScore = speechScore > 0.82 ? Math.max(minScore, 0.28) : minScore;

    let bestMatch = null;
    for (let i = 0; i < predictions.length; i++) {
      const pred = predictions[i];
      if (!pred || typeof pred.label !== 'string' || typeof pred.score !== 'number') continue;
      const rawLabel = pred.label.trim();
      if (!rawLabel || pred.score < effectiveMinScore) continue;
      if (IGNORED_AUDIOSET_RE.test(rawLabel)) continue;

      for (let s = 0; s < SPEC_LIST.length; s++) {
        const spec = SPEC_LIST[s];
        const matched = spec.patterns.some((re) => re.test(rawLabel));
        if (!matched) continue;

        const weightedRank = pred.score + spec.priority * 0.015;
        if (!bestMatch || weightedRank > bestMatch._rank) {
          bestMatch = {
            type: spec.id,
            ccText: spec.ccText,
            label: spec.label,
            source: 'ai-ast',
            confidence: Math.round(pred.score * 1000) / 1000,
            rawLabel,
            durationMs: spec.durationMs,
            detectedAtMs: nowMs,
            _rank: weightedRank,
          };
        }
        break;
      }
    }

    if (!bestMatch) return null;
    return {
      type: bestMatch.type,
      ccText: bestMatch.ccText,
      label: bestMatch.label,
      source: bestMatch.source,
      confidence: bestMatch.confidence,
      rawLabel: bestMatch.rawLabel,
      durationMs: bestMatch.durationMs,
      detectedAtMs: bestMatch.detectedAtMs,
    };
  }

  function estimateDominantFreqInRange(slice, sampleRate, minHz, maxHz) {
    const n = slice.length;
    if (n < 128) return { freq: null, corr: 0 };
    const minLag = Math.max(8, Math.floor(sampleRate / maxHz));
    const maxLag = Math.min(Math.floor(n / 2) - 1, Math.ceil(sampleRate / minHz));
    if (maxLag <= minLag) return { freq: null, corr: 0 };

    const win = n - maxLag;
    let bestLag = -1;
    let bestCorr = -1;
    for (let lag = minLag; lag <= maxLag; lag++) {
      let num = 0;
      let e1 = 0;
      let e2 = 0;
      for (let i = 0; i < win; i++) {
        const a = slice[i];
        const b = slice[i + lag];
        num += a * b;
        e1 += a * a;
        e2 += b * b;
      }
      const denom = Math.sqrt(e1 * e2);
      const r = denom > 1e-9 ? num / denom : 0;
      if (r > bestCorr) {
        bestCorr = r;
        bestLag = lag;
      }
    }
    if (bestLag < minLag || bestCorr < 0.72) return { freq: null, corr: Math.max(0, bestCorr) };
    return { freq: sampleRate / bestLag, corr: bestCorr };
  }

  /**
   * 零下載即時 DSP 環境音效備援分類器（在 AST AI 模型載入中、離線或 CI 測試環境即時運作）
   */
  function classifySoundEventDsp(float32Samples, sampleRate, options) {
    if (!float32Samples || float32Samples.length < 512) return null;
    const sr =
      typeof sampleRate === 'number' && Number.isFinite(sampleRate) && sampleRate > 0
        ? sampleRate
        : 16000;
    const nowMs =
      options && typeof options.nowMs === 'number' && Number.isFinite(options.nowMs)
        ? options.nowMs
        : Date.now();
    const baselineRms =
      options && typeof options.baselineRms === 'number' && Number.isFinite(options.baselineRms)
        ? Math.max(0.02, options.baselineRms)
        : 0.05;

    const n = float32Samples.length;
    let sumSq = 0;
    let diffSq = 0;
    let peak = 0;
    let activeSamples = 0;
    for (let i = 0; i < n; i++) {
      const v = Number.isFinite(float32Samples[i]) ? float32Samples[i] : 0;
      const av = Math.abs(v);
      if (av > peak) peak = av;
      if (av > 0.08) activeSamples += 1;
      sumSq += v * v;
      if (i > 0) {
        const d = v - (Number.isFinite(float32Samples[i - 1]) ? float32Samples[i - 1] : 0);
        diffSq += d * d;
      }
    }
    const rms = Math.sqrt(sumSq / n);
    if (rms < 0.015 || peak < 0.04) return null;

    const crest = peak / Math.max(1e-6, rms);
    const hfRatio = sumSq > 1e-9 ? clamp(diffSq / (4 * sumSq), 0, 1) : 0;
    const activeMs = (activeSamples / sr) * 1000;

    const makeEvent = (type, confidence, rawLabel) => {
      const spec = SOUND_EVENT_SPECS[type];
      return {
        type: spec.id,
        ccText: spec.ccText,
        label: spec.label,
        source: 'dsp-fallback',
        confidence: Math.round(clamp(confidence, 0.3, 0.99) * 1000) / 1000,
        rawLabel,
        durationMs: spec.durationMs,
        detectedAtMs: nowMs,
      };
    };

    // 1. 極短尖銳瞬態脈衝（< 35ms，高波峰因數）-> 咔嚓聲 (Clicking)
    if (peak >= 0.35 && crest >= 7.2 && activeMs <= 38) {
      return makeEvent('clicking', clamp((crest - 6) / 6, 0.5, 0.92), 'dsp:sharp-click');
    }

    // 2. 強烈突發爆裂／撞擊（高峰值 + 顯著高於背景音量）
    if (peak >= 0.45 && rms >= Math.max(0.12, baselineRms * 2.4) && crest >= 2.8) {
      if (hfRatio < 0.28 && activeMs >= 55) {
        return makeEvent('explosion', clamp(peak, 0.55, 0.95), 'dsp:sub-bass-blast');
      }
      return makeEvent('collision', clamp(peak, 0.5, 0.92), 'dsp:impact-crash');
    }

    // 3. 警笛週期掃頻（420–1600 Hz 高週期性且頻率起伏 >= 150 Hz）
    if (n >= sr * 0.5) {
      const step = Math.floor(n / 6);
      const subLen = Math.min(1024, step);
      const freqs = [];
      let corrSum = 0;
      for (let k = 0; k < 6; k++) {
        const start = k * step;
        const slice = float32Samples.subarray(start, start + subLen);
        const est = estimateDominantFreqInRange(slice, sr, 420, 1600);
        if (est.freq !== null) {
          freqs.push(est.freq);
          corrSum += est.corr;
        }
      }
      if (freqs.length >= 4) {
        const fMin = Math.min.apply(null, freqs);
        const fMax = Math.max.apply(null, freqs);
        if (fMax - fMin >= 150) {
          return makeEvent('siren', clamp(corrSum / freqs.length, 0.6, 0.95), 'dsp:fm-siren');
        }
      }
    }

    // 4. 連續平滑寬頻氣流／風聲（非週期、低波峰因數、平穩包絡）
    if (n >= sr * 0.4 && rms >= 0.025 && rms <= 0.28 && crest < 4.8) {
      const midSlice = float32Samples.subarray(0, Math.min(1024, n));
      const tonalCheck = estimateDominantFreqInRange(midSlice, sr, 90, 900);
      if (tonalCheck.corr < 0.55 && hfRatio >= 0.04 && hfRatio <= 0.48) {
        // 檢查各子區塊能量平穩度（排除節奏性說話停頓）
        const subCount = 4;
        const subSize = Math.floor(n / subCount);
        let minSub = 1e9;
        let maxSub = 0;
        for (let b = 0; b < subCount; b++) {
          let s2 = 0;
          const off = b * subSize;
          for (let i = 0; i < subSize; i++) {
            const x = float32Samples[off + i] || 0;
            s2 += x * x;
          }
          const r = Math.sqrt(s2 / subSize);
          if (r < minSub) minSub = r;
          if (r > maxSub) maxSub = r;
        }
        if (minSub > 0.015 && maxSub / Math.max(1e-6, minSub) < 2.2) {
          return makeEvent('wind', 0.62, 'dsp:steady-wind');
        }
      }
    }

    return null;
  }

  /**
   * 音效事件冷卻（Cooldown）與存活週期追蹤器，防止每幀重複洗版閃爍
   */
  function createSoundEventTracker(options) {
    const defaultCooldownMs =
      options && typeof options.defaultCooldownMs === 'number' && options.defaultCooldownMs >= 200
        ? options.defaultCooldownMs
        : 1600;
    const lastFiredByType = new Map();
    let activeEvent = null;
    let activeExpiresAtMs = 0;
    const metrics = {
      totalDetected: 0,
      suppressedByCooldown: 0,
      byType: {},
    };

    return {
      ingest(event, nowMs) {
        if (!event || !event.type) return null;
        const ts =
          typeof nowMs === 'number' && Number.isFinite(nowMs)
            ? nowMs
            : typeof event.detectedAtMs === 'number'
              ? event.detectedAtMs
              : Date.now();
        const spec = SOUND_EVENT_SPECS[event.type];
        const cooldownMs = spec ? Math.min(spec.cooldownMs, defaultCooldownMs) : defaultCooldownMs;
        const lastAt = lastFiredByType.get(event.type);
        if (typeof lastAt === 'number' && ts - lastAt < cooldownMs) {
          metrics.suppressedByCooldown += 1;
          return null;
        }

        const durationMs =
          typeof event.durationMs === 'number' && event.durationMs >= 400
            ? event.durationMs
            : spec
              ? spec.durationMs
              : 1500;
        const accepted = { ...event, detectedAtMs: ts, durationMs };
        lastFiredByType.set(event.type, ts);
        activeEvent = accepted;
        activeExpiresAtMs = ts + durationMs;
        metrics.totalDetected += 1;
        metrics.byType[event.type] = (metrics.byType[event.type] || 0) + 1;
        return accepted;
      },

      getActiveEvent(nowMs) {
        if (!activeEvent) return null;
        const ts = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : Date.now();
        if (ts > activeExpiresAtMs) {
          activeEvent = null;
          activeExpiresAtMs = 0;
          return null;
        }
        return activeEvent;
      },

      getMetrics() {
        return {
          totalDetected: metrics.totalDetected,
          suppressedByCooldown: metrics.suppressedByCooldown,
          byType: { ...metrics.byType },
        };
      },

      reset() {
        lastFiredByType.clear();
        activeEvent = null;
        activeExpiresAtMs = 0;
      },
    };
  }

  /**
   * 依音效事件類型將對應視覺特效疊加至字元狀態陣列（保留原有文字內容與 39 項預設參數）
   */
  function applySoundEventToChars(charStates, event, nowMs, config) {
    if (!Array.isArray(charStates) || charStates.length === 0 || !event) return charStates || [];
    const ts = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : performance.now();
    const intensityScale =
      config && config.animation && typeof config.animation.intensityPct === 'number'
        ? clamp(config.animation.intensityPct / 100, 0.5, 1.6)
        : 1.0;

    return charStates.map((st, idx) => {
      const next = { ...st, idx, bornAt: st.bornAt || ts, keepMotion: true };
      const isBracket = st.ch === '【' || st.ch === '】' || st.ch === '[' || st.ch === ']';
      const contentIdx = Math.max(0, idx - (charStates[0] && charStates[0].ch === '【' ? 1 : 0));

      switch (event.type) {
        case 'wind':
          next.skewDeg = -16 * intensityScale;
          next.txOff = (next.txOff || 0) + (8 + contentIdx * 3) * intensityScale;
          next.yOff = (next.yOff || 0) + Math.sin(contentIdx * 1.1) * 7 * intensityScale;
          next.blur = Math.max(next.blur || 0, isBracket ? 0.6 : 1.4 * intensityScale);
          next.alpha = Math.min(next.alpha ?? 0.96, 0.88);
          next.stRel = Math.sin(contentIdx * 1.2) * 2.4;
          next.warpStrength = 6 * intensityScale;
          break;

        case 'explosion':
          next.sizeMul = Math.max(next.sizeMul || 1, isBracket ? 1.1 : 1.42 * Math.min(1.2, intensityScale));
          next.weight = 900;
          next.fx = isBracket ? 'none' : 'spiky';
          next.fxAmt = isBracket ? 0 : 0.88 * intensityScale;
          next.explodeSpread = isBracket ? 0 : 18 * intensityScale;
          next.shakePx = Math.max(next.shakePx || 0, 5.5 * intensityScale);
          next.alpha = 1;
          break;

        case 'collision':
          next.sizeMul = Math.max(next.sizeMul || 1, isBracket ? 1.05 : 1.28);
          next.sx = Math.max(next.sx || 1, isBracket ? 1.0 : 1.32);
          next.sy = isBracket ? 1.0 : 0.78;
          next.weight = 900;
          next.shakePx = Math.max(next.shakePx || 0, 7 * intensityScale);
          next.yOff = (next.yOff || 0) + (isBracket ? 0 : 5);
          next.alpha = 1;
          break;

        case 'clicking':
          next.sizeMul = Math.max(next.sizeMul || 1, isBracket ? 0.95 : 1.18);
          next.weight = 800;
          next.splitOffsetPx = isBracket ? 0 : 6.5 * intensityScale;
          next.yOff = (next.yOff || 0) + (contentIdx % 2 === 0 ? -6 : 5);
          next.alpha = 1;
          break;

        case 'siren':
          next.sizeMul = Math.max(next.sizeMul || 1, isBracket ? 1.0 : 1.18);
          next.weight = 800;
          next.yOff = (next.yOff || 0) + (contentIdx % 2 === 0 ? -12 : 10) * intensityScale;
          next.echoPx = isBracket ? 0 : 14 * intensityScale;
          next.swayDeg = isBracket ? 0 : 6 * intensityScale;
          next.stRel = contentIdx % 2 === 0 ? 4.2 : -3.6;
          next.warpStrength = 9 * intensityScale;
          next.alpha = 0.98;
          break;

        case 'cheering':
          next.sizeMul = Math.max(next.sizeMul || 1, isBracket ? 1.08 : 1.36);
          next.weight = 900;
          next.yOff = (next.yOff || 0) - (isBracket ? 2 : 8) * intensityScale;
          next.shakePx = Math.max(next.shakePx || 0, 4.8 * intensityScale);
          next.alpha = 1;
          break;

        case 'buzzing':
          next.sizeMul = Math.max(next.sizeMul || 1, isBracket ? 1.0 : 1.14);
          next.weight = 800;
          next.fx = isBracket ? 'none' : 'bulge';
          next.fxAmt = isBracket ? 0 : 0.48 * intensityScale;
          next.vibPx = Math.max(next.vibPx || 0, 5.5 * intensityScale);
          next.alpha = 0.98;
          break;

        case 'rattling':
          next.sizeMul = Math.max(next.sizeMul || 1, isBracket ? 1.0 : 1.16);
          next.weight = 800;
          next.swayDeg = isBracket ? 0 : 11 * intensityScale;
          next.shakePx = Math.max(next.shakePx || 0, 3.2 * intensityScale);
          next.txOff = (next.txOff || 0) + (contentIdx % 2 === 0 ? -3 : 3);
          next.alpha = 0.98;
          break;
      }
      return next;
    });
  }

  /**
   * 沒人說話時建立獨立 CC 風格音效字幕（如【風聲】、【爆裂聲】、【撞擊聲】）
   */
  function buildStandaloneSfxChars(event, nowMs, config) {
    if (!event) return [];
    const spec = SOUND_EVENT_SPECS[event.type];
    const text = event.ccText || (spec ? spec.ccText : '');
    if (!text) return [];
    const ts = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : performance.now();
    const baseWeight =
      config && config.typography && typeof config.typography.fontWeight === 'number'
        ? config.typography.fontWeight
        : 600;

    const baseChars = Array.from(text).map((ch, idx) => ({
      ch,
      idx,
      locked: true,
      bornAt: ts + idx * 35,
      sizeMul: 1.0,
      sx: 1.0,
      sy: 1.0,
      weight: baseWeight,
      yOff: 0,
      txOff: 0,
      ml: 0,
      rot: 0,
      alpha: 0.96,
      blur: 0,
      fx: 'none',
      fxAmt: 0,
    }));

    return applySoundEventToChars(baseChars, event, ts, config);
  }

  const api = {
    SOUND_EVENT_SPECS,
    mapAudioSetPredictionsToEvent,
    classifySoundEventDsp,
    createSoundEventTracker,
    applySoundEventToChars,
    buildStandaloneSfxChars,
  };

  globalScope.ShysSoundEventDetector = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
