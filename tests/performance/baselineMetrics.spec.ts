import { expect, test } from '@playwright/test';

test.describe('Performance Baseline Metrics', () => {
  test('captures load timing, JS heap, and FPS baseline on landing page', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('landing-start-btn')).toBeVisible();

    const metrics = await page.evaluate(async () => {
      const nav = performance.getEntriesByType('navigation')[0] as
        PerformanceNavigationTiming | undefined;
      let frames = 0;
      const start = performance.now();
      await new Promise<void>((resolve) => {
        const tick = () => {
          frames += 1;
          if (performance.now() - start >= 600) {
            resolve();
          } else {
            requestAnimationFrame(tick);
          }
        };
        requestAnimationFrame(tick);
      });
      const elapsedSec = Math.max(0.001, (performance.now() - start) / 1000);
      const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
      return {
        domContentLoadedMs: nav ? Math.round(nav.domContentLoadedEventEnd) : null,
        loadEventMs: nav ? Math.round(nav.loadEventEnd) : null,
        approxFps: Number((frames / elapsedSec).toFixed(1)),
        jsHeapMb: mem ? Number((mem.usedJSHeapSize / (1024 * 1024)).toFixed(2)) : null,
      };
    });

    console.log('[PERF_BASELINE]', JSON.stringify(metrics));
    expect(metrics.approxFps).toBeGreaterThanOrEqual(15);
  });
});
