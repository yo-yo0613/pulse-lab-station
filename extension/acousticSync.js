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
   * 5 秒聲學環形歷史緩衝區（Acoustic Ring Buffer + Prosody Step 2）
   * - 同時紀錄 RMS、真實高頻比例、F0 音高、有聲信心度，並維護說話者個人半音基準（Relative Pitch）
   */
  function createAcousticRingBuffer(maxDurationMs) {
    const windowMs =
      typeof maxDurationMs === 'number' && Number.isFinite(maxDurationMs) && maxDurationMs >= 500
        ? maxDurationMs
        : 5000;
    const samples = [];
    const voicedSemitones = [];

    function hzToSemitone(hz) {
      return 12 * Math.log2(hz / 100);
    }

    function computeMedian(arr) {
      if (!arr || arr.length === 0) return null;
      const sorted = arr.slice().sort((a, b) => a - b);
      const mid = Math.floor(sorted.length / 2);
      return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
    }

    return {
      push(tsMs, rms, highFreqRatio, prosody) {
        if (typeof tsMs !== 'number' || !Number.isFinite(tsMs)) return;
        const safeRms = typeof rms === 'number' && Number.isFinite(rms) ? Math.max(0, rms) : 0;
        const safeHf =
          typeof highFreqRatio === 'number' && Number.isFinite(highFreqRatio)
            ? clamp(highFreqRatio, 0, 1)
            : 0;
        const rawF0 =
          prosody && typeof prosody.f0 === 'number' && Number.isFinite(prosody.f0) && prosody.f0 >= 75 && prosody.f0 <= 420
            ? prosody.f0
            : null;
        const confidence =
          prosody && typeof prosody.confidence === 'number' && Number.isFinite(prosody.confidence)
            ? clamp(prosody.confidence, 0, 1)
            : 0;
        const voiced = Boolean(prosody && prosody.voiced && rawF0 !== null && confidence >= 0.72);

        samples.push({
          tsMs,
          rms: safeRms,
          highFreqRatio: safeHf,
          f0: voiced ? rawF0 : null,
          confidence,
          voiced,
        });

        if (voiced && rawF0 !== null) {
          voicedSemitones.push(hzToSemitone(rawF0));
          if (voicedSemitones.length > 150) voicedSemitones.shift();
        }

        const cutoff = tsMs - windowMs;
        while (samples.length > 0 && samples[0].tsMs < cutoff) {
          samples.shift();
        }
      },

      getBaselineSemitone() {
        return computeMedian(voicedSemitones);
      },

      queryWindow(startMs, endMs) {
        if (
          typeof startMs !== 'number' ||
          typeof endMs !== 'number' ||
          !Number.isFinite(startMs) ||
          !Number.isFinite(endMs) ||
          endMs < startMs
        ) {
          return {
            peakRms: 0,
            avgRms: 0,
            peakHighFreq: 0,
            avgHighFreq: 0,
            medianF0: null,
            pitchRangeSemitones: 0,
            voicedRatio: 0,
            onsetDelta: 0,
            sampleCount: 0,
          };
        }
        let peakRms = 0;
        let sumRms = 0;
        let peakHighFreq = 0;
        let sumHighFreq = 0;
        let onsetDelta = 0;
        let prevRms = null;
        let count = 0;
        const voicedF0s = [];
        for (let i = 0; i < samples.length; i++) {
          const s = samples[i];
          if (s.tsMs >= startMs && s.tsMs <= endMs) {
            if (s.rms > peakRms) peakRms = s.rms;
            if (s.highFreqRatio > peakHighFreq) peakHighFreq = s.highFreqRatio;
            if (prevRms !== null) {
              const delta = s.rms - prevRms;
              if (delta > onsetDelta) onsetDelta = delta;
            }
            prevRms = s.rms;
            sumRms += s.rms;
            sumHighFreq += s.highFreqRatio;
            count += 1;
            if (s.voiced && s.f0 !== null) {
              voicedF0s.push(s.f0);
            }
          }
        }
        const medianF0 = computeMedian(voicedF0s);
        let pitchRangeSemitones = 0;
        if (voicedF0s.length >= 2) {
          const minF0 = Math.min.apply(null, voicedF0s);
          const maxF0 = Math.max.apply(null, voicedF0s);
          if (minF0 > 0 && maxF0 > minF0) {
            pitchRangeSemitones = Math.round(12 * Math.log2(maxF0 / minF0) * 100) / 100;
          }
        }
        return {
          peakRms,
          avgRms: count > 0 ? sumRms / count : 0,
          peakHighFreq,
          avgHighFreq: count > 0 ? sumHighFreq / count : 0,
          medianF0,
          pitchRangeSemitones,
          voicedRatio: count > 0 ? voicedF0s.length / count : 0,
          onsetDelta,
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
        voicedSemitones.length = 0;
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

  const NARROW_LATIN_RE = /^[ilI1|.,!':;()[\]{}/\\`-]$/;
  const WIDE_LATIN_RE = /^[mwMW@%&#]$/;

  /**
   * 統一視覺寬度計算（與 Shared Core subtitleRules.ts 完全一致）：
   * - 優先委派給 ShysSubtitleRenderer.measureTextVisualUnits（單一真實來源）
   * - 全形中／日／韓字 = 1.0；空白 = 0.46；窄拉丁 = 0.34；寬拉丁 = 0.72；一般拉丁 = 0.56
   */
  function measureVisualUnits(text) {
    if (typeof text !== 'string' || !text) return 0;
    const sharedRenderer = globalScope.ShysSubtitleRenderer;
    if (sharedRenderer && typeof sharedRenderer.measureTextVisualUnits === 'function') {
      return sharedRenderer.measureTextVisualUnits(text);
    }
    let units = 0;
    const chars = Array.from(text);
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      if (/\s/.test(ch)) {
        units += 0.46;
      } else if (/^[\u0020-\u007E]$/.test(ch)) {
        if (NARROW_LATIN_RE.test(ch)) units += 0.34;
        else if (WIDE_LATIN_RE.test(ch)) units += 0.72;
        else units += 0.56;
      } else {
        units += 1.0;
      }
    }
    return Math.round(units * 100) / 100;
  }

  let zhWordSegmenter = null;
  function segmentCjkRun(runText) {
    if (!runText) return [];
    if (zhWordSegmenter === null) {
      try {
        if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
          zhWordSegmenter = new Intl.Segmenter('zh-Hant', { granularity: 'word' });
        } else {
          zhWordSegmenter = false;
        }
      } catch {
        zhWordSegmenter = false;
      }
    }
    if (zhWordSegmenter) {
      const out = [];
      for (const seg of zhWordSegmenter.segment(runText)) {
        if (seg.segment) out.push(seg.segment);
      }
      if (out.length > 0) return out;
    }
    return Array.from(runText);
  }

  const EN_PHRASE_GLUE_WORDS = new Set([
    'a',
    'an',
    'the',
    'my',
    'your',
    'his',
    'her',
    'its',
    'our',
    'their',
    'this',
    'that',
    'these',
    'those',
    'of',
    'in',
    'on',
    'to',
    'for',
    'with',
    'at',
    'by',
    'from',
    'between',
    'into',
    'about',
    'as',
    'and',
    'or',
    'but',
    'is',
    'are',
    'was',
    'were',
    'be',
    'software',
    'principal',
    'senior',
    'staff',
    'junior',
    'lead',
    'chief',
    'product',
    'frontend',
    'backend',
    'fullstack',
    'full-stack',
    'machine',
    'deep',
    'data',
    'system',
    'systems',
    'cloud',
    'web',
    'mobile',
    'computer',
    'very',
    'really',
    'super',
  ]);

  function isEnglishGlueWord(word) {
    if (typeof word !== 'string' || !word) return false;
    return EN_PHRASE_GLUE_WORDS.has(word.toLowerCase());
  }

  function tokenizeVisualChunks(text) {
    const tokens = [];
    // 保留英文完整單字（含連字號/縮寫/Node.js/C++）、句末標點（含句尾英文句點）、逗號、空白、連續中文詞段
    const re =
      /([A-Za-z0-9]+(?:[-'][A-Za-z0-9]+)*(?:\+\+|\.[A-Za-z0-9]+)?)|([。！？!?]|\.(?=\s|$))|([，、；;,])|(\s+)|([^\sA-Za-z0-9'。！？!?，、；;,.]+)/g;
    let m;
    while ((m = re.exec(text)) !== null) {
      if (m[1]) {
        tokens.push({ text: m[1], kind: 'latin', units: measureVisualUnits(m[1]) });
      } else if (m[2]) {
        tokens.push({ text: m[2], kind: 'terminal', units: 0.5 });
      } else if (m[3]) {
        tokens.push({ text: m[3], kind: 'soft', units: 0.5 });
      } else if (m[4]) {
        tokens.push({ text: ' ', kind: 'space', units: 0.46 });
      } else if (m[5]) {
        const words = segmentCjkRun(m[5]);
        for (let w = 0; w < words.length; w++) {
          const seg = words[w];
          tokens.push({ text: seg, kind: 'cjk', units: measureVisualUnits(seg) });
        }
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

  function pullTrailingGlueTokens(buf) {
    // 檢查頁尾是否有 1~2 個英文冠詞／介系詞／修飾詞（如 "a software" 或 "principal"），避免與後方核心名詞拆頁
    let endIdx = buf.length - 1;
    while (endIdx >= 0 && buf[endIdx].kind === 'space') endIdx -= 1;
    let glueStart = endIdx + 1;
    let pulledCount = 0;
    let scan = endIdx;
    while (scan >= 0 && pulledCount < 2) {
      if (buf[scan].kind === 'space') {
        scan -= 1;
        continue;
      }
      if (buf[scan].kind === 'latin' && isEnglishGlueWord(buf[scan].text)) {
        glueStart = scan;
        pulledCount += 1;
        scan -= 1;
      } else {
        break;
      }
    }
    if (pulledCount === 0 || glueStart <= 0) {
      return { head: buf, carried: [] };
    }
    const head = buf.slice(0, glueStart);
    const carried = buf.slice(glueStart).filter((t, idx) => !(idx === 0 && t.kind === 'space'));
    // 確認前段仍保有實質內容，才將修飾詞帶往下一頁
    if (!renderTokenSlice(head)) {
      return { head: buf, carried: [] };
    }
    return { head, carried };
  }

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

    const flipBeforeToken = (incomingTok) => {
      // 1. 英文詞組黏著保護：若頁尾是 "a software" / "principal" 且即將接上名詞，連同修飾詞一起換頁
      if (incomingTok && incomingTok.kind === 'latin') {
        const { head, carried } = pullTrailingGlueTokens(buf);
        if (carried.length > 0) {
          const headStr = renderTokenSlice(head);
          if (headStr) pages.push(headStr);
          buf = carried.slice();
          if (buf.length > 0 && buf[buf.length - 1].kind !== 'space') {
            buf.push({ text: ' ', kind: 'space', units: 0.46 });
          }
          bufUnits = buf.reduce((acc, t) => acc + t.units, 0);
          return;
        }
      }

      // 2. 中文語氣詞／逗號候選切點
      let splitAfter = -1;
      let scanUnits = 0;
      for (let k = 0; k < buf.length; k++) {
        scanUnits += buf[k].units;
        if (scanUnits >= Math.max(5.5, limit * 0.5)) {
          const tokText = buf[k].text;
          const lastChar = tokText ? tokText[tokText.length - 1] : '';
          if (buf[k].kind === 'soft' || SOFT_DISCOURSE_PARTICLES.has(lastChar)) {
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
        const nextTok = tokens[i + 1];
        if (nextTok && nextTok.kind !== 'terminal' && nextTok.kind !== 'soft') {
          if (bufUnits + tok.units + nextTok.units > limit) {
            flipBeforeToken(nextTok);
            continue;
          }
        }
        buf.push(tok);
        bufUnits += tok.units;
        continue;
      }

      if (buf.length > 0 && bufUnits + tok.units > limit) {
        flipBeforeToken(tok);
      }

      buf.push(tok);
      bufUnits += tok.units;
    }

    flushBuf();

    // 3. 孤立尾頁保護（僅在多頁切分時啟動；合法單字短句 pages.length === 1 絕不改動）
    if (pages.length >= 2) {
      const lastPage = pages[pages.length - 1];
      const prevPage = pages[pages.length - 2];
      const lastUnits = measureVisualUnits(lastPage);
      const isSingleLatinOrphan = /^[A-Za-z0-9'-]+$/.test(lastPage) && isEnglishGlueWord(lastPage);
      const isTinyCjkOrphan = lastUnits <= 1.05 && !/^[A-Za-z0-9]/.test(lastPage);
      if (isSingleLatinOrphan || isTinyCjkOrphan) {
        const joiner = /[A-Za-z0-9]$/.test(prevPage) && /^[A-Za-z0-9]/.test(lastPage) ? ' ' : '';
        const merged = `${prevPage}${joiner}${lastPage}`;
        if (measureVisualUnits(merged) <= limit * 1.18) {
          pages[pages.length - 2] = merged;
          pages.pop();
        }
      }
    }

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
    const mapRuleVal = (val, rule) => {
      if (!rule) return 0;
      const inMin = typeof rule.inMin === 'number' ? rule.inMin : 0;
      const inMax = typeof rule.inMax === 'number' ? rule.inMax : 1;
      const outMin = typeof rule.outMin === 'number' ? rule.outMin : 0;
      const outMax = typeof rule.outMax === 'number' ? rule.outMax : 0;
      const t = clamp((val - inMin) / (inMax - inMin || 1), 0, 1);
      return outMin + t * (outMax - outMin);
    };
    const yRule = findRule('y');
    const warpRule = findRule('warp');
    const crackRule = findRule('crack');
    const sxRule = findRule('sx');
    const gapRule = findRule('gap');
    const blurRule = findRule('blur');
    const fadeoutRule = findRule('fadeout');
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
    const neutralStats = {
      peakRms: baseAvg,
      avgRms: baseAvg,
      peakHighFreq: 0,
      avgHighFreq: 0,
      medianF0: null,
      pitchRangeSemitones: 0,
      voicedRatio: 0,
      onsetDelta: 0,
      sampleCount: 0,
    };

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
        ml: 0,
        rot: 0,
        alpha: 0.9,
        blur: 0,
        fx: 'none',
        fxAmt: 0,
        stRel: 0,
        warpStrength: 0,
      }));
    }

    // 階段二：依詞級時間戳回查聲學峰值＋Prosody Step 2（相對音高 stRel、字內起伏 warpStrength、相對字長 dRel、停頓 ml、氣音 blur、語尾 fadeout）
    const charMetrics = new Array(chars.length).fill(null);

    if (hasWordTimestamps && ringBuffer) {
      // 計算本句每字中位數時長（供 speaker-adaptive 相對字長 dRel 使用）
      const perCharDurs = [];
      for (let wIdx = 0; wIdx < words.length; wIdx++) {
        const w = words[wIdx];
        if (!w || typeof w.word !== 'string') continue;
        const len = Array.from(w.word.trim()).length;
        if (
          len > 0 &&
          typeof w.start === 'number' &&
          typeof w.end === 'number' &&
          Number.isFinite(w.start) &&
          Number.isFinite(w.end) &&
          w.end > w.start
        ) {
          perCharDurs.push((w.end - w.start) / len);
        }
      }
      const sortedDurs = perCharDurs.slice().sort((a, b) => a - b);
      const medianCharDurSec =
        sortedDurs.length > 0 ? sortedDurs[Math.floor(sortedDurs.length / 2)] : 0.22;

      const speakerBaselineSt =
        typeof ringBuffer.getBaselineSemitone === 'function'
          ? ringBuffer.getBaselineSemitone()
          : null;

      let cursor = 0;
      let prevWordEnd = null;
      let prevWordAvgRms = null;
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
        let pitchStats = neutralStats;
        if (hasValidTiming && !isFuture) {
          const sMs = streamEpochMs + w.start * 1000 + audioOffsetMs;
          const strictEndMs = streamEpochMs + Math.max(w.end, w.start + 0.08) * 1000 + audioOffsetMs;
          const eMs = streamEpochMs + Math.max(w.end, w.start + 0.12) * 1000 + audioOffsetMs + 160;
          const queried = ringBuffer.queryWindow(sMs, eMs);
          if (queried && queried.sampleCount > 0) {
            stats = queried;
          }
          // 音高與字內起伏嚴格限定在該詞自身時間窗 [w.start, w.end]，避免外溢吃到下一個詞的音高變化
          const strictQueried = ringBuffer.queryWindow(sMs, strictEndMs);
          if (strictQueried && strictQueried.sampleCount > 0) {
            pitchStats = strictQueried;
          } else {
            pitchStats = stats;
          }
        }

        const durationSec = hasValidTiming ? Math.max(0, w.end - w.start) : 0;
        const charDurSec = wChars.length > 0 ? durationSec / wChars.length : durationSec;
        const dRel = medianCharDurSec > 0.02 ? charDurSec / medianCharDurSec : 1.0;
        const gapSec =
          hasValidTiming && prevWordEnd !== null ? Math.max(0, w.start - prevWordEnd) : 0;
        const dbDropFromPrev =
          prevWordAvgRms !== null && prevWordAvgRms > 0.005 && stats.avgRms > 0.001
            ? 20 * Math.log10(stats.avgRms / prevWordAvgRms)
            : 0;
        const isFadeoutWord =
          Boolean(!fadeoutRule || fadeoutRule.on) &&
          prevWordAvgRms !== null &&
          gapSec < 0.25 &&
          dbDropFromPrev <= -4;

        let stRel = 0;
        if (
          typeof pitchStats.medianF0 === 'number' &&
          Number.isFinite(pitchStats.medianF0) &&
          pitchStats.medianF0 >= 75 &&
          speakerBaselineSt !== null
        ) {
          stRel =
            Math.round((12 * Math.log2(pitchStats.medianF0 / 100) - speakerBaselineSt) * 100) / 100;
        }
        const pr =
          typeof pitchStats.pitchRangeSemitones === 'number' &&
          Number.isFinite(pitchStats.pitchRangeSemitones)
            ? pitchStats.pitchRangeSemitones
            : 0;
        const warpInMin = warpRule && typeof warpRule.inMin === 'number' ? warpRule.inMin : 1.5;
        const warpStrength =
          warpRule && warpRule.on && pr >= warpInMin ? Math.round(mapRuleVal(pr, warpRule) * 100) / 100 : 0;

        if (hasValidTiming) {
          prevWordEnd = w.end;
          if (stats.sampleCount > 0) prevWordAvgRms = stats.avgRms;
        }

        for (let k = 0; k < wChars.length && cursor < chars.length; k++) {
          while (cursor < chars.length && /\s/.test(chars[cursor])) {
            cursor += 1;
          }
          if (cursor >= chars.length) break;
          charMetrics[cursor] = {
            stats,
            durationSec,
            dRel,
            gapSec: k === 0 ? gapSec : 0,
            isFadeoutWord,
            stRel,
            warpStrength,
            endSec: hasValidTiming ? w.end : undefined,
            isFuture,
          };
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
      const entry = charMetrics[idx] || {
        stats: fallbackStats,
        durationSec: 0,
        dRel: 1.0,
        gapSec: 0,
        isFadeoutWord: false,
        stRel: 0,
        warpStrength: 0,
        endSec: undefined,
        isFuture: false,
      };
      const stats = entry.stats;
      const ratio = (stats.peakRms / baseAvg) * sensitivity;
      const isPunct = /[，。！？、,.!?…\s]/.test(ch);

      // 依既有 Shared Core 39 規則計算真實語調映射（yOff / ml / blur / stRel / warpStrength / fadeout）
      const prosodyYOff =
        !entry.isFuture && yRule && yRule.on && Math.abs(entry.stRel) > 0.25
          ? -mapRuleVal(entry.stRel, yRule)
          : 0;
      const pauseMl =
        !entry.isFuture && gapRule && gapRule.on && entry.gapSec >= 0.08 && entry.gapSec < segThSec
          ? Math.round(mapRuleVal(entry.gapSec, gapRule) * 10) / 10
          : 0;
      const avgHf = typeof stats.avgHighFreq === 'number' ? stats.avgHighFreq : stats.peakHighFreq;
      const voicedRatio = typeof stats.voicedRatio === 'number' ? stats.voicedRatio : 1;
      const isBreathyQuiet =
        !entry.isFuture &&
        stats.sampleCount > 0 &&
        voicedRatio < 0.45 &&
        stats.avgRms < baseAvg * 0.8 &&
        avgHf > 0.45;
      const breathyBlur =
        isBreathyQuiet && blurRule && blurRule.on ? Math.round(mapRuleVal(avgHf, blurRule) * 100) / 100 : 0;
      const relativeStretchSx =
        !entry.isFuture && !isPunct && sxRule && sxRule.on && entry.dRel >= 1.35
          ? Math.min(sxMaxScale, Math.max(1.0, mapRuleVal(entry.dRel, sxRule) / 100))
          : 1.0;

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
          entry.dRel >= 1.45 ||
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
      const fadeoutAlphaMul = entry.isFadeoutWord ? 0.72 : 1;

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
          sx: Math.max(1.04, relativeStretchSx),
          weight: emphWeight,
          yOff: prosodyYOff !== 0 ? prosodyYOff - 4 * gain : -9 * gain,
          ml: pauseMl,
          rot: (seededRnd(idx * 13 + 5) > 0.5 ? 1 : -1) * (4 + 2.5 * gain),
          alpha: 1 * fadeoutAlphaMul,
          blur: 0,
          fx: peakFx,
          fxAmt: peakFx === 'none' ? 0 : peakFxAmt,
          stRel: entry.stRel,
          warpStrength: entry.warpStrength,
          endSec: entry.endSec,
        };
      }
      if (isSustained) {
        stretchCount += 1;
        const allowBulge = effectsAllowed.bulge && isDemo && ratio > Math.max(1.18, triggerThreshold - 0.13);
        const stretchedSx =
          sxRule && !sxRule.on
            ? 1.0
            : Math.min(sxMaxScale, Math.max(relativeStretchSx, 1.32 + 0.2 * gain));
        return {
          ch,
          idx,
          sizeMul: (1.14 + 0.14 * gain) * Math.max(1, scaleFactor * 0.95),
          sx: stretchedSx,
          weight: Math.min(emphWeight, 800),
          yOff: prosodyYOff !== 0 ? prosodyYOff : -4 * gain,
          ml: pauseMl,
          rot: -3 * gain,
          alpha: 1 * fadeoutAlphaMul,
          blur: breathyBlur,
          fx: allowBulge ? 'bulge' : 'none',
          fxAmt: allowBulge ? 0.38 : 0,
          stRel: entry.stRel,
          warpStrength: entry.warpStrength,
          endSec: entry.endSec,
        };
      }
      if (isTense) {
        tenseCount += 1;
        return {
          ch,
          idx,
          sizeMul: 1.06,
          sx: relativeStretchSx,
          weight: 700,
          yOff: prosodyYOff !== 0 ? prosodyYOff : -3 * gain,
          ml: pauseMl,
          rot: (seededRnd(idx * 7) - 0.5) * 7 * gain,
          alpha: 0.96 * fadeoutAlphaMul,
          blur: breathyBlur,
          fx: effectsAllowed.ripple ? 'ripple' : 'none',
          fxAmt: effectsAllowed.ripple ? 2.0 * gain : 0,
          stRel: entry.stRel,
          warpStrength: entry.warpStrength,
          endSec: entry.endSec,
        };
      }
      if (isQuiet || entry.isFadeoutWord) {
        return {
          ch,
          idx,
          sizeMul: entry.isFadeoutWord ? 0.84 : 0.88,
          sx: relativeStretchSx,
          weight: Math.max(400, baseFontWeight - 100),
          yOff: prosodyYOff !== 0 ? prosodyYOff : 3,
          ml: pauseMl,
          rot: 0,
          alpha: Math.min(0.82, 0.96 * fadeoutAlphaMul),
          blur: breathyBlur,
          fx: 'none',
          fxAmt: 0,
          stRel: entry.stRel,
          warpStrength: entry.warpStrength,
          endSec: entry.endSec,
        };
      }

      // 一般字嚴格維持方正清晰比例（sx = 1.0 或依相對字長拉伸），套用真實相對音高 yOff 與停頓留白 ml
      return {
        ch,
        idx,
        sizeMul: 1.0,
        sx: relativeStretchSx,
        weight: baseFontWeight,
        yOff: prosodyYOff,
        ml: pauseMl,
        rot: 0,
        alpha: 0.96,
        blur: breathyBlur,
        fx: 'none',
        fxAmt: 0,
        stRel: entry.stRel,
        warpStrength: entry.warpStrength,
        endSec: entry.endSec,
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
        ml: typeof p.ml === 'number' ? p.ml : 0,
        rot: p.rot,
        alpha: p.alpha,
        blur: p.blur,
        fx: p.fx,
        fxAmt: p.fxAmt,
        stRel: typeof p.stRel === 'number' ? p.stRel : 0,
        warpStrength: typeof p.warpStrength === 'number' ? p.warpStrength : 0,
        endSec: p.endSec,
      };
    });
  }

  function computePercentile(samples, p) {
    if (!samples || samples.length === 0) return 0;
    const sorted = samples.slice().sort((a, b) => a - b);
    const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
    return Math.round(sorted[idx] * 10) / 10;
  }

  function hasIncompleteTrailingPhrase(text) {
    if (typeof text !== 'string') return false;
    const trimmed = text.trim();
    if (!trimmed) return false;
    if (/[。！？!?]$|\.$/.test(trimmed)) return false;
    const words = trimmed.split(/\s+/);
    const lastWord = words[words.length - 1] || '';
    return isEnglishGlueWord(lastWord);
  }

  /**
   * v1.3.4 串流字幕控制器：
   * 1. 多頁佇列依序播放（取代直接取 pages[lastIdx] 跳頁）
   * 2. Adaptive Lookahead（可調 0 / 150 / 300ms；完整句與標點 0ms 即時釋出）
   * 3. Dynamic Hold（依閱讀長度與 playbackRate 縮放；暫停或 buffering 期間凍結計時）
   * 4. Backpressure（超載時優先合併相鄰短頁與縮短停留時間，最後才淘汰過期頁並記錄指標）
   * 5. Generation ID（嚴格丟棄舊世代封包，同時合法接受當前世代的遲到封包）
   */
  function createSubtitleStreamController(options) {
    const defaultMaxPageUnits =
      options && typeof options.maxPageUnits === 'number' && options.maxPageUnits >= 4
        ? options.maxPageUnits
        : 11.5;
    const lookaheadMs =
      options && typeof options.lookaheadMs === 'number' && Number.isFinite(options.lookaheadMs)
        ? clamp(options.lookaheadMs, 0, 500)
        : 150;
    const silenceClearMs =
      options && typeof options.silenceClearMs === 'number' && options.silenceClearMs >= 800
        ? options.silenceClearMs
        : 2800;
    const maxQueueSize =
      options && typeof options.maxQueueSize === 'number' && options.maxQueueSize >= 2
        ? Math.floor(options.maxQueueSize)
        : 4;
    const hardQueueLimit =
      options && typeof options.hardQueueLimit === 'number' && options.hardQueueLimit >= maxQueueSize
        ? Math.floor(options.hardQueueLimit)
        : Math.max(maxQueueSize + 2, 6);

    let currentGenerationId = 1;
    let activePage = null; // { text, words, displayedAtMs, holdMs, utteranceEnded }
    let pendingQueue = []; // [{ text, words, enqueuedAtMs, utteranceEnded }]
    let pendingLookahead = null; // { frame, opts, heldSinceMs }
    let lastCommittedUtteranceText = '';
    let lastActivityAtMs = 0;

    let isPaused = false;
    let isBuffering = false;
    let playbackRate = 1.0;
    let bufferingStartedAtMs = null;
    let pausedStartedAtMs = null;

    const metrics = {
      totalPagesDisplayed: 0,
      coalescedPages: 0,
      droppedStalePages: 0,
      stalePacketsDropped: 0,
      lateValidPackets: 0,
      videoBufferingMs: 0,
      asrLatencyMsSamples: [],
      lookaheadHoldMsSamples: [],
    };

    function resolveEffectivePageUnits(text) {
      if (options && typeof options.maxPageUnits === 'number' && options.maxPageUnits >= 4) {
        return defaultMaxPageUnits;
      }
      const asciiLetters = (text.match(/[A-Za-z]/g) || []).length;
      const nonSpaces = text.replace(/\s+/g, '').length;
      if (nonSpaces > 0 && asciiLetters / nonSpaces >= 0.7) {
        return 15.5;
      }
      return defaultMaxPageUnits;
    }

    function computeDynamicHoldMs(pageText, catchUpMode) {
      const units = measureVisualUnits(pageText);
      const baseMs = clamp(650 + units * 95, 700, 2400);
      const rateAdjusted = baseMs / clamp(playbackRate, 0.5, 2.5);
      return Math.round(catchUpMode ? rateAdjusted * 0.65 : rateAdjusted);
    }

    function applyBackpressure(limitUnits) {
      if (pendingQueue.length <= maxQueueSize) return;
      // 1. 優先合併相鄰短頁，盡可能不丟失任何文字
      let i = 0;
      while (pendingQueue.length > maxQueueSize && i < pendingQueue.length - 1) {
        const a = pendingQueue[i];
        const b = pendingQueue[i + 1];
        const joiner = /[A-Za-z0-9]$/.test(a.text) && /^[A-Za-z0-9]/.test(b.text) ? ' ' : '';
        const mergedText = `${a.text}${joiner}${b.text}`;
        if (measureVisualUnits(mergedText) <= limitUnits * 1.35) {
          pendingQueue[i] = {
            text: mergedText,
            words: a.words.concat(b.words),
            enqueuedAtMs: a.enqueuedAtMs,
            utteranceEnded: b.utteranceEnded,
          };
          pendingQueue.splice(i + 1, 1);
          metrics.coalescedPages += 1;
        } else {
          i += 1;
        }
      }

      // 2. 追趕模式：縮短當前頁剩餘停留時間
      if (activePage && pendingQueue.length >= maxQueueSize) {
        activePage.holdMs = Math.min(activePage.holdMs, computeDynamicHoldMs(activePage.text, true));
      }

      // 3. 最後手段：超過硬上限才淘汰最舊過期頁，並誠實記錄指標（絕不默默丟棄）
      while (pendingQueue.length > hardQueueLimit) {
        pendingQueue.shift();
        metrics.droppedStalePages += 1;
      }
    }

    function commitFrameImmediate(frame, opts, nowMs) {
      const segThSec =
        opts && typeof opts.segThSec === 'number' && Number.isFinite(opts.segThSec) ? opts.segThSec : 0.25;
      const rawText = typeof frame.text === 'string' ? frame.text.trim() : '';
      if (!rawText) {
        return {
          kind: 'noop',
          text: activePage ? activePage.text : '',
          words: activePage ? activePage.words : [],
          preservedPrefixLen: 0,
          utteranceEnded: false,
          queuedCount: pendingQueue.length,
        };
      }

      const limitUnits = resolveEffectivePageUnits(rawText);
      const pages = paginateTextToPages(rawText, frame.words, { maxPageUnits: limitUnits, segThSec });
      if (pages.length === 0) {
        return {
          kind: 'noop',
          text: activePage ? activePage.text : '',
          words: activePage ? activePage.words : [],
          preservedPrefixLen: 0,
          utteranceEnded: false,
          queuedCount: pendingQueue.length,
        };
      }

      const ended = Boolean(frame.speechFinal || /[。！？!?]$|\.$/.test(rawText));
      lastActivityAtMs = nowMs;

      // 情況 A：單頁即時成長／修正（不遺漏、不重播已鎖定字元）
      if (pages.length === 1 && pendingQueue.length === 0) {
        const only = pages[0];
        if (activePage && !activePage.utteranceEnded) {
          if (only.text === activePage.text && !ended) {
            return {
              kind: 'noop',
              text: activePage.text,
              words: activePage.words,
              preservedPrefixLen: Array.from(activePage.text).length,
              utteranceEnded: false,
              queuedCount: 0,
            };
          }
          let preserved = 0;
          const prevChars = Array.from(activePage.text);
          const nextChars = Array.from(only.text);
          while (
            preserved < prevChars.length &&
            preserved < nextChars.length &&
            prevChars[preserved] === nextChars[preserved]
          ) {
            preserved += 1;
          }
          const kind = preserved === prevChars.length && nextChars.length > prevChars.length ? 'grow' : 'replace';
          activePage = {
            text: only.text,
            words: only.words,
            displayedAtMs: kind === 'grow' ? activePage.displayedAtMs : nowMs,
            holdMs: computeDynamicHoldMs(only.text, false),
            utteranceEnded: ended,
          };
          if (kind === 'replace') metrics.totalPagesDisplayed += 1;
          lastCommittedUtteranceText = ended ? '' : rawText;
          return {
            kind,
            text: activePage.text,
            words: activePage.words,
            preservedPrefixLen: preserved,
            utteranceEnded: ended,
            queuedCount: 0,
          };
        }
      }

      // 情況 B：多頁封包或新語句 → 找出尚未排入的新頁，依序顯示 Page 1 並將 Page 2..N 排入佇列
      let startIdx = 0;
      if (activePage && !activePage.utteranceEnded && lastCommittedUtteranceText) {
        // 避免重複排入當前頁
        const matchIdx = pages.findIndex((p) => p.text === activePage.text);
        if (matchIdx >= 0) {
          startIdx = matchIdx + 1;
        }
      }

      const newPages = pages.slice(startIdx);
      if (newPages.length === 0) {
        if (activePage && ended) activePage.utteranceEnded = true;
        return {
          kind: 'noop',
          text: activePage ? activePage.text : '',
          words: activePage ? activePage.words : [],
          preservedPrefixLen: activePage ? Array.from(activePage.text).length : 0,
          utteranceEnded: ended,
          queuedCount: pendingQueue.length,
        };
      }

      for (let i = 0; i < newPages.length; i++) {
        const p = newPages[i];
        const isLast = i === newPages.length - 1;
        pendingQueue.push({
          text: p.text,
          words: p.words,
          enqueuedAtMs: nowMs,
          utteranceEnded: isLast ? ended : false,
        });
      }

      applyBackpressure(limitUnits);
      lastCommittedUtteranceText = ended ? '' : rawText;

      // 若目前無頁顯示、上一頁已結束，或即時串流自然跨入單一新頁（非多頁突發且前頁已呈現 >= 150ms），立即推出佇列第一頁（絕不跳到最後一頁）
      const isLiveSinglePageAdvance =
        Boolean(activePage) &&
        !activePage.utteranceEnded &&
        newPages.length === 1 &&
        pendingQueue.length === 1 &&
        nowMs - activePage.displayedAtMs >= 150;
      if (!activePage || activePage.utteranceEnded || isLiveSinglePageAdvance) {
        const first = pendingQueue.shift();
        if (first) {
          activePage = {
            text: first.text,
            words: first.words,
            displayedAtMs: nowMs,
            holdMs: computeDynamicHoldMs(first.text, pendingQueue.length >= maxQueueSize),
            utteranceEnded: first.utteranceEnded,
          };
          metrics.totalPagesDisplayed += 1;
          return {
            kind: 'replace',
            text: activePage.text,
            words: activePage.words,
            preservedPrefixLen: 0,
            utteranceEnded: activePage.utteranceEnded,
            queuedCount: pendingQueue.length,
          };
        }
      }

      return {
        kind: 'noop',
        text: activePage ? activePage.text : '',
        words: activePage ? activePage.words : [],
        preservedPrefixLen: activePage ? Array.from(activePage.text).length : 0,
        utteranceEnded: activePage ? activePage.utteranceEnded : false,
        queuedCount: pendingQueue.length,
      };
    }

    return {
      ingest(frame, opts) {
        if (!frame || typeof frame !== 'object') {
          return { kind: 'noop', text: '', words: [], preservedPrefixLen: 0, utteranceEnded: false, queuedCount: pendingQueue.length };
        }
        const nowMs =
          typeof frame.receivedAtMs === 'number' && Number.isFinite(frame.receivedAtMs)
            ? frame.receivedAtMs
            : Date.now();

        // 1. Generation ID 嚴格防護：丟棄舊世代殘留封包
        if (typeof frame.generationId === 'number' && Number.isFinite(frame.generationId)) {
          if (frame.generationId < currentGenerationId) {
            metrics.stalePacketsDropped += 1;
            return {
              kind: 'noop',
              text: activePage ? activePage.text : '',
              words: activePage ? activePage.words : [],
              preservedPrefixLen: 0,
              utteranceEnded: false,
              queuedCount: pendingQueue.length,
            };
          }
          if (frame.generationId > currentGenerationId) {
            currentGenerationId = frame.generationId;
          }
        }

        // 2. ASR 延遲量測與「有效遲到封包」區分
        const streamEpochMs =
          opts && typeof opts.streamStartEpochMs === 'number' && Number.isFinite(opts.streamStartEpochMs)
            ? opts.streamStartEpochMs
            : null;
        if (streamEpochMs !== null && Array.isArray(frame.words) && frame.words.length > 0) {
          const lastWord = frame.words[frame.words.length - 1];
          if (lastWord && typeof lastWord.end === 'number' && Number.isFinite(lastWord.end)) {
            const asrLatMs = Math.max(0, nowMs - (streamEpochMs + lastWord.end * 1000));
            metrics.asrLatencyMsSamples.push(asrLatMs);
            if (metrics.asrLatencyMsSamples.length > 200) metrics.asrLatencyMsSamples.shift();
            if (asrLatMs > 1200) {
              metrics.lateValidPackets += 1;
            }
          }
        }

        if (frame.type === 'utterance_end') {
          if (pendingLookahead) {
            const held = pendingLookahead;
            pendingLookahead = null;
            metrics.lookaheadHoldMsSamples.push(Math.max(0, nowMs - held.heldSinceMs));
            return commitFrameImmediate({ ...held.frame, speechFinal: true }, held.opts, nowMs);
          }
          if (activePage) activePage.utteranceEnded = true;
          return {
            kind: 'noop',
            text: activePage ? activePage.text : '',
            words: activePage ? activePage.words : [],
            preservedPrefixLen: 0,
            utteranceEnded: true,
            queuedCount: pendingQueue.length,
          };
        }

        // 3. Adaptive Lookahead：句末標點／speechFinal 0ms 即時釋出；僅在不完整詞組尾端短暫前瞻
        const rawText = typeof frame.text === 'string' ? frame.text.trim() : '';
        const shouldHoldForLookahead =
          lookaheadMs > 0 &&
          !frame.speechFinal &&
          !frame.isFinal &&
          hasIncompleteTrailingPhrase(rawText);

        if (shouldHoldForLookahead) {
          const heldSinceMs = pendingLookahead ? pendingLookahead.heldSinceMs : nowMs;
          if (nowMs - heldSinceMs < lookaheadMs) {
            pendingLookahead = { frame, opts, heldSinceMs };
            return {
              kind: 'noop',
              text: activePage ? activePage.text : '',
              words: activePage ? activePage.words : [],
              preservedPrefixLen: activePage ? Array.from(activePage.text).length : 0,
              utteranceEnded: false,
              queuedCount: pendingQueue.length,
            };
          }
        }

        if (pendingLookahead) {
          metrics.lookaheadHoldMsSamples.push(Math.max(0, nowMs - pendingLookahead.heldSinceMs));
          pendingLookahead = null;
        } else {
          metrics.lookaheadHoldMsSamples.push(0);
        }

        return commitFrameImmediate(frame, opts, nowMs);
      },

      tick(nowMs) {
        const ts = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : Date.now();
        if (isPaused || isBuffering) {
          return {
            kind: 'noop',
            text: activePage ? activePage.text : '',
            words: activePage ? activePage.words : [],
            preservedPrefixLen: 0,
            utteranceEnded: activePage ? activePage.utteranceEnded : false,
            queuedCount: pendingQueue.length,
          };
        }

        // 1. 若有前瞻緩衝逾時，釋出顯示
        if (pendingLookahead && ts - pendingLookahead.heldSinceMs >= lookaheadMs) {
          const held = pendingLookahead;
          pendingLookahead = null;
          metrics.lookaheadHoldMsSamples.push(Math.max(0, ts - held.heldSinceMs));
          const committed = commitFrameImmediate(held.frame, held.opts, ts);
          if (committed.kind !== 'noop') {
            return {
              kind: 'replace',
              text: committed.text,
              words: committed.words,
              preservedPrefixLen: committed.preservedPrefixLen,
              utteranceEnded: committed.utteranceEnded,
              queuedCount: committed.queuedCount,
            };
          }
        }

        // 2. 依 Dynamic Hold 推進佇列中的下一頁
        if (activePage && pendingQueue.length > 0) {
          if (ts - activePage.displayedAtMs >= activePage.holdMs) {
            const next = pendingQueue.shift();
            if (next) {
              activePage = {
                text: next.text,
                words: next.words,
                displayedAtMs: ts,
                holdMs: computeDynamicHoldMs(next.text, pendingQueue.length >= maxQueueSize),
                utteranceEnded: next.utteranceEnded,
              };
              lastActivityAtMs = ts;
              metrics.totalPagesDisplayed += 1;
              return {
                kind: 'replace',
                text: activePage.text,
                words: activePage.words,
                preservedPrefixLen: 0,
                utteranceEnded: activePage.utteranceEnded,
                queuedCount: pendingQueue.length,
              };
            }
          }
        }

        // 3. 靜音逾時清空（佇列已空且超過 silenceClearMs）
        if (activePage && pendingQueue.length === 0 && lastActivityAtMs > 0 && ts - lastActivityAtMs >= silenceClearMs) {
          activePage = null;
          lastCommittedUtteranceText = '';
          return {
            kind: 'clear',
            text: '',
            words: [],
            preservedPrefixLen: 0,
            utteranceEnded: true,
            queuedCount: 0,
          };
        }

        return {
          kind: 'noop',
          text: activePage ? activePage.text : '',
          words: activePage ? activePage.words : [],
          preservedPrefixLen: 0,
          utteranceEnded: activePage ? activePage.utteranceEnded : false,
          queuedCount: pendingQueue.length,
        };
      },

      setPlaybackState(state) {
        if (!state || typeof state !== 'object') return;
        const ts = typeof state.nowMs === 'number' && Number.isFinite(state.nowMs) ? state.nowMs : Date.now();

        if (typeof state.buffering === 'boolean' && state.buffering !== isBuffering) {
          if (state.buffering) {
            isBuffering = true;
            bufferingStartedAtMs = ts;
          } else {
            isBuffering = false;
            if (bufferingStartedAtMs !== null) {
              const delta = Math.max(0, ts - bufferingStartedAtMs);
              metrics.videoBufferingMs += delta;
              if (activePage) activePage.displayedAtMs += delta;
              if (lastActivityAtMs > 0) lastActivityAtMs += delta;
              bufferingStartedAtMs = null;
            }
          }
        }

        if (typeof state.paused === 'boolean' && state.paused !== isPaused) {
          if (state.paused) {
            isPaused = true;
            pausedStartedAtMs = ts;
          } else {
            isPaused = false;
            if (pausedStartedAtMs !== null) {
              const delta = Math.max(0, ts - pausedStartedAtMs);
              if (activePage) activePage.displayedAtMs += delta;
              if (lastActivityAtMs > 0) lastActivityAtMs += delta;
              pausedStartedAtMs = null;
            }
          }
        }

        if (typeof state.playbackRate === 'number' && Number.isFinite(state.playbackRate)) {
          playbackRate = clamp(state.playbackRate, 0.5, 2.5);
          if (activePage) {
            activePage.holdMs = computeDynamicHoldMs(activePage.text, pendingQueue.length >= maxQueueSize);
          }
        }
      },

      setGenerationId(genId) {
        if (typeof genId === 'number' && Number.isFinite(genId) && genId > 0) {
          currentGenerationId = Math.floor(genId);
        }
      },

      bumpGeneration() {
        currentGenerationId += 1;
        activePage = null;
        pendingQueue = [];
        pendingLookahead = null;
        lastCommittedUtteranceText = '';
        lastActivityAtMs = 0;
        return currentGenerationId;
      },

      getGenerationId() {
        return currentGenerationId;
      },

      getMetrics() {
        const asrAvg =
          metrics.asrLatencyMsSamples.length > 0
            ? Math.round(
                (metrics.asrLatencyMsSamples.reduce((a, b) => a + b, 0) / metrics.asrLatencyMsSamples.length) * 10
              ) / 10
            : 0;
        const lookAvg =
          metrics.lookaheadHoldMsSamples.length > 0
            ? Math.round(
                (metrics.lookaheadHoldMsSamples.reduce((a, b) => a + b, 0) /
                  metrics.lookaheadHoldMsSamples.length) *
                  10
              ) / 10
            : 0;
        return {
          totalPagesDisplayed: metrics.totalPagesDisplayed,
          coalescedPages: metrics.coalescedPages,
          droppedStalePages: metrics.droppedStalePages,
          stalePacketsDropped: metrics.stalePacketsDropped,
          lateValidPackets: metrics.lateValidPackets,
          videoBufferingMs: metrics.videoBufferingMs,
          asrLatencyAvgMs: asrAvg,
          asrLatencyP95Ms: computePercentile(metrics.asrLatencyMsSamples, 95),
          lookaheadAvgMs: lookAvg,
          lookaheadP95Ms: computePercentile(metrics.lookaheadHoldMsSamples, 95),
        };
      },

      reset() {
        activePage = null;
        pendingQueue = [];
        pendingLookahead = null;
        lastCommittedUtteranceText = '';
        lastActivityAtMs = 0;
      },
    };
  }

  const api = {
    measureVisualUnits,
    paginatePlainText,
    paginateTextToPages,
    extractLatestPhrase,
    extractCurrentUtterance,
    createAsrPhraseSegmenter,
    createSubtitleStreamController,
    createAcousticRingBuffer,
    buildAsrCharPlan,
    mergeAsrCharStates,
  };

  globalScope.ShysAcousticSync = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
