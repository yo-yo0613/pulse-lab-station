import { describe, expect, it } from 'vitest';
import '../../extension/acousticSync.js';
import '../../extension/matsCaptionCore.js';

const AcousticSync = (
  globalThis as unknown as {
    ShysAcousticSync: {
      measureVisualUnits?: (text: string) => number;
      paginateTextToPages?: (
        text: string,
        words?: Array<{ word: string; start: number; end: number }>,
        options?: { maxPageUnits?: number; segThSec?: number }
      ) => Array<{ text: string; words: Array<{ word: string; start: number; end: number }> }>;
      createAsrPhraseSegmenter: (options?: { maxPageUnits?: number; silenceClearMs?: number }) => {
        ingest: (
          frame: {
            type?: string;
            text: string;
            words?: Array<{ word: string; start: number; end: number }>;
            isFinal?: boolean;
            isChunkFinal?: boolean;
            speechFinal?: boolean;
            receivedAtMs?: number;
          },
          options?: { segThSec?: number }
        ) => {
          kind: 'noop' | 'grow' | 'replace' | 'clear';
          text: string;
          words: Array<{ word: string; start: number; end: number }>;
          preservedPrefixLen: number;
          utteranceEnded: boolean;
          pageIndex?: number;
        };
        shouldClearForSilence: (nowMs: number) => boolean;
        reset: () => void;
      };
    };
  }
).ShysAcousticSync;

const MatsCaptionCore = (
  globalThis as unknown as {
    MatsCaptionCore: {
      paginateCcLine?: (text: string, maxPageUnits?: number) => string[];
      extractActiveCcLine: (segments: string[], maxPageUnits?: number) => string;
      diffCaptionUpdate: (
        prevText: string,
        nextText: string,
        maxPageUnits?: number
      ) => { kind: 'clear' | 'noop' | 'append' | 'replace'; text: string; appended: string };
    };
  }
).MatsCaptionCore;

describe('TDD: Paged Segmentation (Replaces slice(-14) Marquee Across ASR & CC)', () => {
  it('1. paginates long unpunctuated Chinese sentence into complete non-overlapping pages with zero dropped chars and zero marquee sliding', () => {
    expect(typeof AcousticSync.paginateTextToPages).toBe('function');
    const longSentence = '我真的不想再說第二遍了你到底有沒有聽懂';
    const pages = AcousticSync.paginateTextToPages!(longSentence, [], { maxPageUnits: 11.5 });

    expect(pages.length).toBeGreaterThanOrEqual(2);
    // Rejoining all pages MUST recover the complete original text with ZERO dropped or duplicated chars
    expect(pages.map((p) => p.text).join('')).toBe(longSentence);
    // Every page fits comfortably within visual capacity
    for (const p of pages) {
      expect(AcousticSync.measureVisualUnits!(p.text)).toBeLessThanOrEqual(12);
    }
  });

  it('2. rapid continuous speech turns to a fresh page instead of sliding left by 1 char like a marquee', () => {
    const seg = AcousticSync.createAsrPhraseSegmenter({ maxPageUnits: 11.5, silenceClearMs: 2000 });

    // Grow page 0 cleanly up to 11 chars
    const f1 = seg.ingest({ text: '我真的不想再說第二遍了', isFinal: false, receivedAtMs: 1000 });
    expect(f1.text).toBe('我真的不想再說第二遍了');
    expect(f1.pageIndex).toBe(0);

    // Next word pushes past page capacity -> MUST flip cleanly to page 1 starting with '你', NOT slice(-14) marquee '真的不想再說第二遍了你'!
    const f2 = seg.ingest({
      text: '我真的不想再說第二遍了你到底',
      isFinal: false,
      receivedAtMs: 1300,
    });
    expect(f2.kind).toBe('replace');
    expect(f2.pageIndex).toBe(1);
    expect(f2.text).toBe('你到底');
    expect(f2.text).not.toContain('第二遍');
  });

  it('3. treats commas as candidate breaks (does NOT shatter tiny phrases, DOES break once page >= 5 units)', () => {
    const tiny = AcousticSync.paginateTextToPages!('好，走吧', [], { maxPageUnits: 11.5 });
    // Tiny 3-char phrase with comma should stay together as 1 readable page instead of flashing '好' then '走吧'
    expect(tiny).toHaveLength(1);
    expect(tiny[0].text).toBe('好，走吧');

    const mediumWithComma = AcousticSync.paginateTextToPages!(
      '我們今天要先討論，接下來怎麼做比較好',
      [],
      { maxPageUnits: 11.5 }
    );
    expect(mediumWithComma.length).toBeGreaterThanOrEqual(2);
    expect(mediumWithComma[0].text).toBe('我們今天要先討論');
    expect(mediumWithComma[1].text).toBe('接下來怎麼做比較好');
  });

  it('4. prevents ASR interim jitter/correction from jumping backward to replay an already-completed previous page', () => {
    const seg = AcousticSync.createAsrPhraseSegmenter({ maxPageUnits: 11.5, silenceClearMs: 2000 });

    // Advance to page 1
    seg.ingest({ text: '我真的不想再說第二遍了', isFinal: false, receivedAtMs: 1000 });
    const onPage1 = seg.ingest({
      text: '我真的不想再說第二遍了你到底',
      isFinal: false,
      receivedAtMs: 1400,
    });
    expect(onPage1.pageIndex).toBe(1);
    expect(onPage1.text).toBe('你到底');

    // Noisy interim momentarily drops back to only page 0 text -> MUST NOT replay page 0!
    const jitterBack = seg.ingest({
      text: '我真的不想再說第二遍',
      isFinal: false,
      receivedAtMs: 1550,
    });
    expect(jitterBack.kind).toBe('noop');

    // After reset() (e.g., seek / new video), page cursor resets cleanly to page 0
    seg.reset();
    const fresh = seg.ingest({ text: '新影片第一句', isFinal: false, receivedAtMs: 2000 });
    expect(fresh.kind).toBe('replace');
    expect(fresh.pageIndex).toBe(0);
    expect(fresh.text).toBe('新影片第一句');
  });

  it('5. handles mixed Chinese + English using visual width and NEVER splits inside English words (questions, particular)', () => {
    const mixed = 'What are your particular questions about this project';
    const pages = AcousticSync.paginateTextToPages!(mixed, [], { maxPageUnits: 11.5 });

    expect(pages.length).toBeGreaterThanOrEqual(2);
    // Every page must preserve whole English words (no truncated 'questio' or 'particul')
    for (const p of pages) {
      expect(p.text.trim().length).toBeGreaterThan(0);
    }
    const rejoined = pages.map((p) => p.text.trim()).join(' ');
    expect(rejoined).toBe(mixed);
    expect(pages.some((p) => p.text.includes('particular'))).toBe(true);
    expect(pages.some((p) => p.text.includes('questions'))).toBe(true);
  });

  it('6. YouTube CC Mode paginates long unpunctuated lines cleanly without slice(-14) marquee or mid-word English cuts', () => {
    expect(typeof MatsCaptionCore.paginateCcLine).toBe('function');

    const ccChinesePages = MatsCaptionCore.paginateCcLine!(
      '我真的不想再說第二遍了你到底有沒有聽懂',
      11.5
    );
    expect(ccChinesePages.length).toBeGreaterThanOrEqual(2);
    expect(ccChinesePages.join('')).toBe('我真的不想再說第二遍了你到底有沒有聽懂');

    // Active CC line returns ONLY the latest clean page (no marquee glue)
    const active = MatsCaptionCore.extractActiveCcLine(
      ['我真的不想再說第二遍了你到底有沒有聽懂'],
      11.5
    );
    expect(active).toBe(ccChinesePages[ccChinesePages.length - 1]);
    expect(active).not.toContain('不想再說');

    // English CC line never splits mid-word
    const ccEngPages = MatsCaptionCore.paginateCcLine!(
      'These particular questions require careful attention',
      11.5
    );
    expect(ccEngPages.join(' ')).toBe('These particular questions require careful attention');
    expect(ccEngPages.some((p) => p.includes('particular'))).toBe(true);
    expect(ccEngPages.some((p) => p.includes('questions'))).toBe(true);
  });
});
