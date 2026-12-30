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

  function joinWordTokens(words) {
    let out = '';
    for (let i = 0; i < words.length; i++) {
      const token = words[i] && typeof words[i].word === 'string' ? words[i].word.trim() : '';
      if (!token) continue;
      if (out && /[A-Za-z0-9]$/.test(out) && /^[A-Za-z0-9]/.test(token)) {
        out += ' ' + token;
      } else {
        out += token;
      }
    }
    return out;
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
   * 去除 ASR chunk 交界重疊造成的重複字（如時間戳重疊的同字、或 "我 我就說" 的空白前綴口吃），
   * 同時嚴格保留講者真正說出的重複詞（如時間戳不重疊的 "不要不要"、"那個抱抱抱"）。
   */
  function deduplicateChunkOverlap(text, words) {
    let safeText = typeof text === 'string' ? text.trim() : '';
    let safeWords = Array.isArray(words)
      ? words.filter((w) => w && typeof w.word === 'string' && w.word.trim())
      : [];

    if (safeWords.length >= 2) {
      const deduped = [safeWords[0]];
      let removedOverlap = false;
      for (let i = 1; i < safeWords.length; i++) {
        const prev = deduped[deduped.length - 1];
        const curr = safeWords[i];
        const sameToken = prev.word.trim() === curr.word.trim();
        const hasTiming =
          typeof prev.end === 'number' &&
          typeof curr.start === 'number' &&
          Number.isFinite(prev.end) &&
          Number.isFinite(curr.start);
        // 僅在時間戳實際重疊（物理上不可能是講者分兩次唸出）時才視為 chunk 拼接重複
        if (sameToken && hasTiming && curr.start < prev.end - 0.02) {
          removedOverlap = true;
          continue;
        }
        deduped.push(curr);
      }
      if (removedOverlap) {
        safeWords = deduped;
        safeText = joinWordTokens(safeWords);
      }
    }

    // 處理無時間戳或純文字 chunk 交界空白口吃（例如 "我 我就說你媽" -> "我就說你媽"）
    if (safeWords.length === 0 && safeText) {
      const match = /^([\u4e00-\u9fffA-Za-z0-9]{1,2})\s+(.+)$/.exec(safeText);
      if (match && match[2].startsWith(match[1])) {
        safeText = match[2].trim();
      }
    }

    return { text: safeText, words: safeWords };
  }

  /**
   * 依「詞間停頓 >= segThSec」與標點切出當前獨立語句，並回傳對齊後的 words 子陣列，
   * 避免前句（如「2009年」）與下一句（「北科發生了巨大的變化」）黏在一起。
   */
  function extractCurrentUtterance(text, words, options) {
    const maxLen =
      options && typeof options.maxLen === 'number' && options.maxLen > 0 ? options.maxLen : 14;
    const segThSec =
      options && typeof options.segThSec === 'number' && Number.isFinite(options.segThSec)
        ? clamp(options.segThSec, 0.08, 2.0)
        : 0.25;

    const deduped = deduplicateChunkOverlap(text, words);
    const safeWords = deduped.words;

    let activeWords = safeWords;
    let sourceText = deduped.text;

    if (safeWords.length >= 2) {
      let splitIdx = 0;
      for (let i = 1; i < safeWords.length; i++) {
        const prevEnd = safeWords[i - 1].end;
        const currStart = safeWords[i].start;
        if (
          typeof prevEnd === 'number' &&
          typeof currStart === 'number' &&
          Number.isFinite(prevEnd) &&
          Number.isFinite(currStart) &&
          currStart - prevEnd >= segThSec
        ) {
          splitIdx = i;
        }
      }
      if (splitIdx > 0) {
        activeWords = safeWords.slice(splitIdx);
        sourceText = joinWordTokens(activeWords);
      }
    }

    const phrase = extractLatestPhrase(sourceText, maxLen);
    if (!phrase) {
      return { text: '', words: [] };
    }

    // 將 words 由尾端往回對齊至 phrase 長度，避免舊句字詞錯配到新短句
    if (activeWords.length > 0) {
      const targetCharCount = Array.from(phrase.replace(/\s+/g, '')).length;
      const aligned = [];
      let collected = 0;
      for (let i = activeWords.length - 1; i >= 0 && collected < targetCharCount; i--) {
        const cleanWord = activeWords[i].word.replace(/[，。！？、；;,.!?\s]+/g, '');
        if (!cleanWord) continue;
        aligned.unshift({ ...activeWords[i], word: cleanWord });
        collected += Array.from(cleanWord).length;
      }
      activeWords = aligned;
    }

    return { text: phrase, words: activeWords };
  }

  /**
   * ASR 串流斷句、去重與靜音清除狀態機：
   * - 區分 isChunkFinal (is_final) 與 speechFinal (speech_final / UtteranceEnd)，避免單塊截碎
   * - 漸進成長（interim -> final）保留前綴字數，不重設已定格字的 bornAt
   * - 重複幀回傳 noop；靜音逾時自動觸發清除
   */
  function createAsrPhraseSegmenter(options) {
    const maxLen =
      options && typeof options.maxLen === 'number' && options.maxLen > 0 ? options.maxLen : 14;
    const silenceClearMs =
      options && typeof options.silenceClearMs === 'number' && options.silenceClearMs >= 400
        ? options.silenceClearMs
        : 2000;

    let currentText = '';
    let currentIsFinal = false;
    let utteranceEnded = false;
    let lastCaptionAtMs = 0;

    return {
      ingest(frame, ingestOpts) {
        if (!frame || typeof frame !== 'object') {
          return {
            kind: 'noop',
            text: currentText,
            words: [],
            preservedPrefixLen: Array.from(currentText).length,
            utteranceEnded,
          };
        }
        const nowMs =
          typeof frame.receivedAtMs === 'number' && Number.isFinite(frame.receivedAtMs)
            ? frame.receivedAtMs
            : Date.now();

        if (frame.type === 'utterance_end') {
          utteranceEnded = true;
          return {
            kind: 'noop',
            text: currentText,
            words: [],
            preservedPrefixLen: Array.from(currentText).length,
            utteranceEnded: true,
          };
        }

        const rawText = typeof frame.text === 'string' ? frame.text.trim() : '';
        if (!rawText) {
          return {
            kind: 'noop',
            text: currentText,
            words: [],
            preservedPrefixLen: Array.from(currentText).length,
            utteranceEnded,
          };
        }

        const segThSec =
          ingestOpts && typeof ingestOpts.segThSec === 'number' ? ingestOpts.segThSec : 0.25;
        const extracted = extractCurrentUtterance(rawText, frame.words, { maxLen, segThSec });
        if (!extracted.text) {
          return {
            kind: 'noop',
            text: currentText,
            words: [],
            preservedPrefixLen: Array.from(currentText).length,
            utteranceEnded,
          };
        }

        const nextText = extracted.text;
        const isSpeechFinal = Boolean(
          frame.speechFinal || /[。！？!?]$/.test(rawText)
        );
        const isFinalFlag = Boolean(frame.isFinal || frame.isChunkFinal || frame.speechFinal);

        // 完全重複的字幕幀且沒有從 interim 升級為 final / speech_final -> 直接忽略（不重複、不重播動畫）
        if (
          nextText === currentText &&
          (currentIsFinal || !isFinalFlag) &&
          (!isSpeechFinal || utteranceEnded)
        ) {
          lastCaptionAtMs = nowMs;
          return {
            kind: 'noop',
            text: currentText,
            words: extracted.words,
            preservedPrefixLen: Array.from(currentText).length,
            utteranceEnded,
          };
        }

        let kind = 'replace';
        let preservedPrefixLen = 0;

        if (!utteranceEnded && currentText) {
          if (nextText === currentText) {
            kind = 'grow';
            preservedPrefixLen = Array.from(currentText).length;
          } else if (nextText.startsWith(currentText)) {
            kind = 'grow';
            preservedPrefixLen = Array.from(currentText).length;
          } else {
            const prevChars = Array.from(currentText);
            const nextChars = Array.from(nextText);
            let common = 0;
            while (
              common < prevChars.length &&
              common < nextChars.length &&
              prevChars[common] === nextChars[common]
            ) {
              common += 1;
            }
            kind = 'replace';
            preservedPrefixLen = common;
          }
        }

        currentText = nextText;
        currentIsFinal = isFinalFlag;
        utteranceEnded = isSpeechFinal;
        lastCaptionAtMs = nowMs;

        return {
          kind,
          text: nextText,
          words: extracted.words,
          preservedPrefixLen,
          utteranceEnded,
        };
      },

      shouldClearForSilence(nowMs) {
        if (!currentText || lastCaptionAtMs <= 0) return false;
        const ts = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : Date.now();
        return ts - lastCaptionAtMs >= silenceClearMs;
      },

      reset() {
        currentText = '';
        currentIsFinal = false;
        utteranceEnded = false;
        lastCaptionAtMs = 0;
      },
    };
  }

  /**
   * 雙階段字幕渲染規劃（決策 4A + 5A）：
   * - Interim（暫定字）：平穩純白出字，不觸發 spiky/ripple 避免閃爍抖動
   * - Final（確認字）：依詞級時間戳回查 5 秒聲學緩衝區，搭配可調 triggerThreshold + minBurstRms 雙重門檻，
   *   缺少可靠時間窗或尚未念到的未來字絕不誤套當下音量
   */
  function buildAsrCharPlan(frame, ringBuffer, avgRms, options) {
    if (!frame || typeof frame.text !== 'string') return [];

    const cfg = options?.config || null;
    const animCfg = cfg?.animation || null;
    const cohCfg = cfg?.coordination || null;
    const segThSec = cohCfg && typeof cohCfg.segTh === 'number' ? cohCfg.segTh : 0.25;

    const extracted = extractCurrentUtterance(frame.text, frame.words, { maxLen: 14, segThSec });
    const clippedText = extracted.text;
    if (!clippedText) return [];

    const rulesList = Array.isArray(cfg?.rules) ? cfg.rules : [];
    const findRule = (id) => rulesList.find((r) => r && r.id === id) || null;
    const crackRule = findRule('crack');
    const sxRule = findRule('sx');
    const weightRule = findRule('weight');
    const maxHighlights = cohCfg && typeof cohCfg.highlight === 'number' ? cohCfg.highlight : 2;
    const sxMaxScale = sxRule && sxRule.on ? clamp((sxRule.outMax || 220) / 100, 1.0, 2.5) : 1.0;
    const emphWeight = weightRule && weightRule.on ? clamp(weightRule.outMax || 900, 500, 900) : 900;
    const sensitivity = clamp(
      options?.sensitivity ?? animCfg?.sensitivity ?? 1.0,
      0.5,
      2.2
    );
    const triggerThreshold = clamp(
      options?.triggerThreshold ?? animCfg?.triggerThreshold ?? 1.85,
      1.05,
      2.2
    );
    const minBurstRms = clamp(
      options?.minBurstRms ?? animCfg?.minBurstRms ?? 0.16,
      0.04,
      0.45
    );
    const audioOffsetMs = clamp(
      options?.audioOffsetMs ?? animCfg?.audioOffsetMs ?? -80,
      -500,
      500
    );
    const animEnabled = animCfg ? animCfg.enabled !== false : true;
    const effectsAllowed = animCfg?.effects || { spiky: true, ripple: true, bulge: true };
    const primaryEffect = animCfg?.primaryEffect || 'auto';
    const scaleFactor = clamp((animCfg?.scalePct ?? 135) / 135, 0.74, 1.5);
    const baseFontWeight = clamp(cfg?.typography?.fontWeight ?? 600, 400, 900);
    const isDemo = (options?.dramaMode || 'demo') === 'demo';
    const gain = isDemo ? 1.0 : 0.65;
    const baseAvg = Math.max(0.02, typeof avgRms === 'number' && Number.isFinite(avgRms) ? avgRms : 0.06);
    const nowMs =
      typeof frame.receivedAtMs === 'number' && Number.isFinite(frame.receivedAtMs)
        ? frame.receivedAtMs
        : Date.now();

    const chars = Array.from(clippedText);
    const streamEpochMs =
      typeof options?.streamStartEpochMs === 'number' && Number.isFinite(options.streamStartEpochMs)
        ? options.streamStartEpochMs
        : null;
    const currentElapsedSec =
      streamEpochMs !== null ? (nowMs - streamEpochMs + audioOffsetMs) / 1000 : null;
    const neutralStats = { peakRms: baseAvg, avgRms: baseAvg, peakHighFreq: 0, sampleCount: 0 };

    const words = extracted.words;
    const hasWordTimestamps = words.length > 0;

    // 階段一：Interim 暫定字幕 — 若缺少可靠詞級時間戳或基準 epoch，維持完全平靜（絕不做假同步）
    if (!frame.isFinal && (!hasWordTimestamps || streamEpochMs === null || !ringBuffer)) {
      return chars.map((ch, idx) => ({
        ch,
        idx,
        sizeMul: 0.98,
        sx: 1.0,
        weight: baseFontWeight,
        yOff: 0,
        rot: 0,
        alpha: 0.9,
        blur: 0,
        fx: 'none',
        fxAmt: 0,
      }));
    }

    // 階段二：依詞級時間戳回查聲學峰值（Interim 僅針對已說完且有實測樣本的詞即時鎖定；未來詞維持平靜）
    const charMetrics = new Array(chars.length).fill(null);

    if (hasWordTimestamps && ringBuffer) {
      let cursor = 0;
      for (let wIdx = 0; wIdx < words.length && cursor < chars.length; wIdx++) {
        const w = words[wIdx];
        if (!w || typeof w.word !== 'string') continue;
        const wChars = Array.from(w.word.trim());
        if (wChars.length === 0) continue;

        const hasValidTiming =
          streamEpochMs !== null &&
          typeof w.start === 'number' &&
          typeof w.end === 'number' &&
          Number.isFinite(w.start) &&
          Number.isFinite(w.end);
        const isFuture =
          hasValidTiming &&
          currentElapsedSec !== null &&
          (w.start > currentElapsedSec + 0.08 ||
            (!frame.isFinal && w.end > currentElapsedSec + 0.08));

        let stats = neutralStats;
        if (hasValidTiming && !isFuture) {
          const sMs = streamEpochMs + w.start * 1000 + audioOffsetMs;
          const eMs = streamEpochMs + Math.max(w.end, w.start + 0.12) * 1000 + audioOffsetMs + 160;
          const queried = ringBuffer.queryWindow(sMs, eMs);
          if (queried && queried.sampleCount > 0) {
            stats = queried;
          }
        }

        const durationSec = hasValidTiming ? Math.max(0, w.end - w.start) : 0;

        for (let k = 0; k < wChars.length && cursor < chars.length; k++) {
          while (cursor < chars.length && /\s/.test(chars[cursor])) {
            cursor += 1;
          }
          if (cursor >= chars.length) break;
          charMetrics[cursor] = { stats, durationSec, isFuture };
          cursor += 1;
        }
      }
    }

    // 僅在完全沒有詞級時間戳（如無時間戳的本地 Whisper）時，才容許使用近期區間查詢
    const fallbackStats =
      !hasWordTimestamps && ringBuffer ? ringBuffer.queryRecent(nowMs, 750) : neutralStats;

    let peakCount = 0;
    let stretchCount = 0;
    let tenseCount = 0;
    return chars.map((ch, idx) => {
      const entry = charMetrics[idx] || { stats: fallbackStats, durationSec: 0, isFuture: false };
      const stats = entry.stats;
      const ratio = (stats.peakRms / baseAvg) * sensitivity;
      const isPunct = /[，。！？、,.!?…\s]/.test(ch);

      const isPeak =
        animEnabled &&
        !isPunct &&
        !entry.isFuture &&
        ratio > triggerThreshold &&
        stats.peakRms >= minBurstRms &&
        peakCount < maxHighlights;
      const isSustained =
        animEnabled &&
        !isPunct &&
        !entry.isFuture &&
        !isPeak &&
        stretchCount < 1 &&
        (entry.durationSec >= 0.45 ||
          (ratio > Math.max(1.25, triggerThreshold - 0.25) && stats.peakRms >= minBurstRms * 0.75));
      const isTense =
        animEnabled &&
        !isPunct &&
        !entry.isFuture &&
        !isPeak &&
        !isSustained &&
        tenseCount < 1 &&
        stats.peakHighFreq > 0.5 &&
        ratio > 1.25 &&
        stats.peakRms >= minBurstRms * 0.7;
      const isQuiet = !entry.isFuture && stats.sampleCount > 0 && ratio < 0.78;

      if (isPeak) {
        peakCount += 1;
        let peakFx = crackRule && !crackRule.on ? 'none' : 'spiky';
        let peakFxAmt = 0.48 + 0.16 * gain;
        if (primaryEffect !== 'auto') {
          peakFx = effectsAllowed[primaryEffect] ? primaryEffect : 'none';
          peakFxAmt = peakFx === 'ripple' ? 2.4 * gain : peakFx === 'bulge' ? 0.45 : peakFxAmt;
        } else if (!effectsAllowed.spiky) {
          peakFx = 'none';
        }
        return {
          ch,
          idx,
          sizeMul: (1.34 + clamp((ratio - 1.4) * 0.3, 0, 0.22) * gain) * scaleFactor,
          sx: 1.04,
          weight: emphWeight,
          yOff: -9 * gain,
          rot: (seededRnd(idx * 13 + 5) > 0.5 ? 1 : -1) * (4 + 2.5 * gain),
          alpha: 1,
          blur: 0,
          fx: peakFx,
          fxAmt: peakFx === 'none' ? 0 : peakFxAmt,
        };
      }
      if (isSustained) {
        stretchCount += 1;
        const allowBulge = effectsAllowed.bulge && isDemo && ratio > Math.max(1.18, triggerThreshold - 0.13);
        const stretchedSx = sxRule && !sxRule.on ? 1.0 : Math.min(sxMaxScale, 1.32 + 0.2 * gain);
        return {
          ch,
          idx,
          sizeMul: (1.14 + 0.14 * gain) * Math.max(1, scaleFactor * 0.95),
          sx: stretchedSx,
          weight: Math.min(emphWeight, 800),
          yOff: -4 * gain,
          rot: -3 * gain,
          alpha: 1,
          blur: 0,
          fx: allowBulge ? 'bulge' : 'none',
          fxAmt: allowBulge ? 0.38 : 0,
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
          fx: effectsAllowed.ripple ? 'ripple' : 'none',
          fxAmt: effectsAllowed.ripple ? 2.0 * gain : 0,
        };
      }
      if (isQuiet) {
        return {
          ch,
          idx,
          sizeMul: 0.88,
          sx: 1.0,
          weight: Math.max(400, baseFontWeight - 100),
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
        weight: baseFontWeight,
        yOff: 0,
        rot: 0,
        alpha: 0.96,
        blur: 0,
        fx: 'none',
        fxAmt: 0,
      };
    });
  }

  /**
   * 合併新舊 ASR 字元狀態（Hold 規格守護）：
   * - 同句前綴中已經 locked（已定格變形或已確認）的字元，嚴格保留其 fx/sizeMul/weight/bornAt，
   *   絕不被後續 interim/final 更新洗回普通字或重播淡入。
   */
  function mergeAsrCharStates(prevStates, nextPlan, preservedPrefixLen, nowMs, isFinalFrame) {
    const prevList = Array.isArray(prevStates) ? prevStates : [];
    const planList = Array.isArray(nextPlan) ? nextPlan : [];
    const prefixLimit =
      typeof preservedPrefixLen === 'number' && Number.isFinite(preservedPrefixLen)
        ? Math.max(0, Math.floor(preservedPrefixLen))
        : 0;
    const ts = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : Date.now();

    return planList.map((p, i) => {
      const prev = i < prefixLimit ? prevList[i] : null;
      if (prev && prev.ch === p.ch && prev.locked) {
        return {
          ...prev,
          idx: i,
        };
      }
      const keepBornAt = prev && prev.ch === p.ch && typeof prev.bornAt === 'number';
      const shouldLock = Boolean(isFinalFrame || (p.fx && p.fx !== 'none'));
      return {
        ch: p.ch,
        idx: i,
        locked: shouldLock,
        bornAt: keepBornAt ? prev.bornAt : ts,
        sizeMul: p.sizeMul,
        sx: p.sx,
        weight: p.weight,
        yOff: p.yOff,
        rot: p.rot,
        alpha: p.alpha,
        blur: p.blur,
        fx: p.fx,
        fxAmt: p.fxAmt,
      };
    });
  }

  const api = {
    extractLatestPhrase,
    extractCurrentUtterance,
    createAsrPhraseSegmenter,
    createAcousticRingBuffer,
    buildAsrCharPlan,
    mergeAsrCharStates,
  };

  globalScope.ShysAcousticSync = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
