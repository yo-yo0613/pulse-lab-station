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

  /**
   * 視覺寬度計算（不對所有語言寫死字數）：
   * - 全形中／日／韓字 = 1.0 單位
   * - 半形英數字 = 0.55 單位；空白 = 0.35 單位
   */
  function measureVisualUnits(text) {
    if (typeof text !== 'string' || !text) return 0;
    let units = 0;
    const chars = Array.from(text);
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      if (/\s/.test(ch)) {
        units += 0.35;
      } else if (/^[\u0020-\u007E]$/.test(ch)) {
        units += 0.55;
      } else {
        units += 1.0;
      }
    }
    return Math.round(units * 100) / 100;
  }

  function tokenizeVisualChunks(text) {
    const tokens = [];
    const re = /([A-Za-z0-9']+)|([。！？!?])|([，、；;,])|(\s+)|([^\sA-Za-z0-9'。！？!?，、；;,])/g;
    let m;
    while ((m = re.exec(text)) !== null) {
      if (m[1]) {
        tokens.push({ text: m[1], kind: 'latin', units: measureVisualUnits(m[1]) });
      } else if (m[2]) {
        tokens.push({ text: m[2], kind: 'terminal', units: 0.5 });
      } else if (m[3]) {
        tokens.push({ text: m[3], kind: 'soft', units: 0.5 });
      } else if (m[4]) {
        tokens.push({ text: ' ', kind: 'space', units: 0.35 });
      } else if (m[5]) {
        tokens.push({ text: m[5], kind: 'cjk', units: 1.0 });
      }
    }
    return tokens;
  }

  function renderTokenSlice(tokens) {
    return tokens
      .map((t) => t.text)
      .join('')
      .replace(/\s+/g, ' ')
      .trim();
  }

  const SOFT_DISCOURSE_PARTICLES = new Set(['了', '啊', '啦', '喔', '嘛', '呢', '吧']);

  function paginatePlainText(text, maxPageUnits) {
    const limit =
      typeof maxPageUnits === 'number' && Number.isFinite(maxPageUnits) && maxPageUnits >= 4
        ? maxPageUnits
        : 11.5;
    const minCommaUnits = Math.min(5.0, limit * 0.45);
    const trimmed = typeof text === 'string' ? text.trim() : '';
    if (!trimmed) return [];

    const tokens = tokenizeVisualChunks(trimmed);
    const pages = [];
    let buf = [];
    let bufUnits = 0;

    const flushBuf = () => {
      const str = renderTokenSlice(buf);
      if (str) pages.push(str);
      buf = [];
      bufUnits = 0;
    };

    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];

      if (tok.kind === 'terminal') {
        flushBuf();
        continue;
      }

      if (tok.kind === 'soft') {
        if (bufUnits >= minCommaUnits) {
          flushBuf();
        } else if (buf.length > 0) {
          buf.push(tok);
          bufUnits += tok.units;
        }
        continue;
      }

      if (tok.kind === 'space') {
        if (buf.length === 0) continue;
        // 若下一個 token 會超頁，先翻頁而不把空白塞在頁尾
        const nextTok = tokens[i + 1];
        if (nextTok && nextTok.kind !== 'terminal' && nextTok.kind !== 'soft') {
          if (bufUnits + tok.units + nextTok.units > limit) {
            flushBuf();
            continue;
          }
        }
        buf.push(tok);
        bufUnits += tok.units;
        continue;
      }

      if (buf.length > 0 && bufUnits + tok.units > limit) {
        // 超頁前先回頭找本頁後半段（>= 6.0 單位）的語氣詞／逗號候選切點，避免硬切語意
        let splitAfter = -1;
        let scanUnits = 0;
        for (let k = 0; k < buf.length; k++) {
          scanUnits += buf[k].units;
          if (scanUnits >= Math.max(5.5, limit * 0.5)) {
            if (buf[k].kind === 'soft' || SOFT_DISCOURSE_PARTICLES.has(buf[k].text)) {
              splitAfter = k;
            }
          }
        }

        if (splitAfter >= 0 && splitAfter < buf.length - 1) {
          const head = buf.slice(0, splitAfter + 1);
          const tail = buf.slice(splitAfter + 1);
          const headStr = renderTokenSlice(head);
          if (headStr) pages.push(headStr);
          buf = tail.filter((t, idx) => !(idx === 0 && t.kind === 'space'));
          bufUnits = buf.reduce((acc, t) => acc + t.units, 0);
        } else {
          flushBuf();
        }
      }

      buf.push(tok);
      bufUnits += tok.units;
    }

    flushBuf();
    return pages;
  }

  /**
   * 將語句正向整頁切分為非重疊頁面陣列（完全取代 slice(-14) 滑動跑馬燈）：
   * - 依序考量：詞間停頓 >= segThSec -> 句末標點 -> 逗號候選切點 (>=5單位) -> 視覺寬度整頁換頁
   * - 英文單字與 Deepgram 詞彙絕不從中間硬切；不遺漏、不重複文字
   */
  function paginateTextToPages(text, words, options) {
    const maxPageUnits =
      options && typeof options.maxPageUnits === 'number' && options.maxPageUnits >= 4
        ? options.maxPageUnits
        : options && typeof options.maxLen === 'number' && options.maxLen >= 4
          ? options.maxLen
          : 11.5;
    const segThSec =
      options && typeof options.segThSec === 'number' && Number.isFinite(options.segThSec)
        ? clamp(options.segThSec, 0.08, 2.0)
        : 0.25;

    const deduped = deduplicateChunkOverlap(text, words);
    const safeWords = deduped.words;
    const sourceText = deduped.text;
    if (!sourceText) return [];

    // 若有詞級時間戳，先依停頓 >= segThSec 拆出自然語句群組
    const wordGroups = [];
    if (safeWords.length > 0) {
      let currentGroup = [safeWords[0]];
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
          wordGroups.push(currentGroup);
          currentGroup = [safeWords[i]];
        } else {
          currentGroup.push(safeWords[i]);
        }
      }
      wordGroups.push(currentGroup);
    }

    const pages = [];
    if (wordGroups.length > 1) {
      for (let g = 0; g < wordGroups.length; g++) {
        const groupWords = wordGroups[g];
        const groupText = joinWordTokens(groupWords);
        const subPages = paginatePlainText(groupText, maxPageUnits);
        let wordCursor = 0;
        for (let p = 0; p < subPages.length; p++) {
          const pText = subPages[p];
          const pCharLen = Array.from(pText.replace(/\s+/g, '')).length;
          const pWords = [];
          let collected = 0;
          while (wordCursor < groupWords.length && collected < pCharLen) {
            const cleanW = groupWords[wordCursor].word.replace(/[，。！？、；;,.!?\s]+/g, '');
            if (cleanW) {
              pWords.push({ ...groupWords[wordCursor], word: cleanW });
              collected += Array.from(cleanW).length;
            }
            wordCursor += 1;
          }
          pages.push({ text: pText, words: pWords });
        }
      }
      return pages;
    }

    const subPages = paginatePlainText(sourceText, maxPageUnits);
    let wordCursor = 0;
    for (let p = 0; p < subPages.length; p++) {
      const pText = subPages[p];
      const pCharLen = Array.from(pText.replace(/\s+/g, '')).length;
      const pWords = [];
      let collected = 0;
      while (wordCursor < safeWords.length && collected < pCharLen) {
        const cleanW = safeWords[wordCursor].word.replace(/[，。！？、；;,.!?\s]+/g, '');
        if (cleanW) {
          pWords.push({ ...safeWords[wordCursor], word: cleanW });
          collected += Array.from(cleanW).length;
        }
        wordCursor += 1;
      }
      pages.push({ text: pText, words: pWords });
    }
    return pages;
  }

  function extractLatestPhrase(text, maxLen) {
    const limit = typeof maxLen === 'number' && maxLen > 0 ? maxLen : 11.5;
    const pages = paginatePlainText(text, limit);
    return pages.length > 0 ? pages[pages.length - 1] : '';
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
   * 依「詞間停頓 >= segThSec」、標點與視覺寬度整頁分頁，回傳當前最新一頁與對齊後的 words 子陣列。
   */
  function extractCurrentUtterance(text, words, options) {
    const pages = paginateTextToPages(text, words, options);
    if (pages.length === 0) {
      return { text: '', words: [], pageIndex: 0, totalPages: 0 };
    }
    const lastIdx = pages.length - 1;
    return {
      text: pages[lastIdx].text,
      words: pages[lastIdx].words,
      pageIndex: lastIdx,
      totalPages: pages.length,
    };
  }

  /**
   * ASR 串流整頁斷句、去重與靜音清除狀態機：
   * - 單調 Page Cursor：同一句一旦翻到下一頁，ASR interim 雜訊回縮絕不跳回重播舊頁
   * - 區分 isChunkFinal (is_final) 與 speechFinal (speech_final / UtteranceEnd)，避免單塊截碎
   * - 漸進成長（interim -> final）保留前綴字數，不重設已定格字的 bornAt
   * - 重複幀回傳 noop；靜音逾時自動觸發清除
   */
  function createAsrPhraseSegmenter(options) {
    const maxPageUnits =
      options && typeof options.maxPageUnits === 'number' && options.maxPageUnits >= 4
        ? options.maxPageUnits
        : options && typeof options.maxLen === 'number' && options.maxLen >= 4
          ? options.maxLen
          : 11.5;
    const silenceClearMs =
      options && typeof options.silenceClearMs === 'number' && options.silenceClearMs >= 400
        ? options.silenceClearMs
        : 2000;

    let currentText = '';
    let currentIsFinal = false;
    let utteranceEnded = false;
    let lastCaptionAtMs = 0;
    let activePageIndex = 0;

    return {
      ingest(frame, ingestOpts) {
        if (!frame || typeof frame !== 'object') {
          return {
            kind: 'noop',
            text: currentText,
            words: [],
            preservedPrefixLen: Array.from(currentText).length,
            utteranceEnded,
            pageIndex: activePageIndex,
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
            pageIndex: activePageIndex,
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
            pageIndex: activePageIndex,
          };
        }

        const segThSec =
          ingestOpts && typeof ingestOpts.segThSec === 'number' ? ingestOpts.segThSec : 0.25;
        const extracted = extractCurrentUtterance(rawText, frame.words, { maxPageUnits, segThSec });
        if (!extracted.text) {
          return {
            kind: 'noop',
            text: currentText,
            words: [],
            preservedPrefixLen: Array.from(currentText).length,
            utteranceEnded,
            pageIndex: activePageIndex,
          };
        }

        const nextText = extracted.text;
        const nextPageIdx = extracted.pageIndex;
        const isSpeechFinal = Boolean(
          frame.speechFinal || /[。！？!?]$/.test(rawText)
        );
        const isFinalFlag = Boolean(frame.isFinal || frame.isChunkFinal || frame.speechFinal);

        // 防止 ASR interim 雜訊往回跳頁重播已完成頁面
        if (!utteranceEnded && !isFinalFlag && nextPageIdx < activePageIndex) {
          return {
            kind: 'noop',
            text: currentText,
            words: [],
            preservedPrefixLen: Array.from(currentText).length,
            utteranceEnded,
            pageIndex: activePageIndex,
          };
        }

        // 完全重複的字幕幀且沒有從 interim 升級為 final / speech_final -> 直接忽略
        if (
          nextText === currentText &&
          nextPageIdx === activePageIndex &&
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
            pageIndex: activePageIndex,
          };
        }

        let kind = 'replace';
        let preservedPrefixLen = 0;
        const turnedToNewPage = !utteranceEnded && nextPageIdx > activePageIndex;

        if (!utteranceEnded && !turnedToNewPage && currentText) {
          if (nextText === currentText || nextText.startsWith(currentText)) {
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

        const resolvedPageIdx = utteranceEnded ? 0 : nextPageIdx;
        currentText = nextText;
        currentIsFinal = isFinalFlag;
        utteranceEnded = isSpeechFinal;
        activePageIndex = isSpeechFinal ? 0 : resolvedPageIdx;
        lastCaptionAtMs = nowMs;

        return {
          kind,
          text: nextText,
          words: extracted.words,
          preservedPrefixLen,
          utteranceEnded,
          pageIndex: resolvedPageIdx,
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
        activePageIndex = 0;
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
    measureVisualUnits,
    paginateTextToPages,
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
