import { expect, test } from '@playwright/test';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const FIXTURE_URL = pathToFileURL(
  path.resolve(process.cwd(), 'tests/fixtures/youtubePlayerFixture.html')
).href;

test.describe('YouTube Extension Local DOM Fixture', () => {
  test('injects matsCaptionCore + content.js and handles caption updates, ad reset, and navigation reset', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto(FIXTURE_URL);
    await page.addScriptTag({ path: path.resolve(process.cwd(), 'extension/matsCaptionCore.js') });
    await page.addScriptTag({ path: path.resolve(process.cwd(), 'extension/content.js') });

    // Wait for content.js delayed initForPlayer() (600ms) and confirm overlay mounted
    await page.waitForTimeout(800);

    const hasCore = await page.evaluate(() =>
      Boolean((window as unknown as { MatsCaptionCore?: unknown }).MatsCaptionCore)
    );
    expect(hasCore).toBe(true);

    const stageHost = page.locator('#mats-yt-host');
    await expect(stageHost).toHaveCount(1);

    // Trigger caption append and verify char spans render inside shadow root
    await page.evaluate(() => {
      const api = (
        window as unknown as {
          __shysFixture: {
            setCaption: (t: string) => void;
            setAdShowing: (b: boolean) => void;
            triggerNavigate: () => void;
          };
        }
      ).__shysFixture;
      api.setCaption('我真的不想再聽一遍了！真的！');
    });
    await page.waitForTimeout(250);

    const charCount = await page.evaluate(() => {
      const host = document.getElementById('mats-yt-host');
      return host?.shadowRoot?.querySelectorAll('.ch').length ?? 0;
    });
    expect(charCount).toBeGreaterThan(0);

    // Trigger ad state reset
    await page.evaluate(() => {
      const api = (
        window as unknown as {
          __shysFixture: { setAdShowing: (b: boolean) => void };
        }
      ).__shysFixture;
      api.setAdShowing(true);
    });
    await page.waitForTimeout(200);
    await page.evaluate(() => {
      const api = (
        window as unknown as {
          __shysFixture: { setAdShowing: (b: boolean) => void };
        }
      ).__shysFixture;
      api.setAdShowing(false);
    });

    // Trigger YouTube SPA navigation event and confirm captions clear
    await page.evaluate(() => {
      const api = (
        window as unknown as {
          __shysFixture: { triggerNavigate: () => void };
        }
      ).__shysFixture;
      api.triggerNavigate();
    });
    await page.waitForTimeout(200);

    const afterNavCharCount = await page.evaluate(() => {
      const host = document.getElementById('mats-yt-host');
      return host?.shadowRoot?.querySelectorAll('.ch').length ?? 0;
    });
    expect(afterNavCharCount).toBe(0);

    expect(pageErrors).toEqual([]);
  });
});
