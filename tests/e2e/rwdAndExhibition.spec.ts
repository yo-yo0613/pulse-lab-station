import { expect, test } from '@playwright/test';

const VIEWPORTS = [
  { width: 390, height: 844, label: 'mobile-390x844' },
  { width: 768, height: 1024, label: 'tablet-768x1024' },
  { width: 1366, height: 768, label: 'laptop-1366x768' },
  { width: 1920, height: 1080, label: 'fhd-1920x1080' },
  { width: 2560, height: 1440, label: 'qhd-2560x1440' },
  { width: 3840, height: 2160, label: 'uhd-3840x2160' },
];

test.describe('RWD & Exhibition Viewports', () => {
  for (const vp of VIEWPORTS) {
    test(`landing page fits cleanly without horizontal overflow at ${vp.label}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/');

      const startBtn = page.getByTestId('landing-start-btn');
      await expect(startBtn).toBeVisible();

      const overflowX = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      );
      expect(overflowX).toBeLessThanOrEqual(4);

      const box = await startBtn.boundingBox();
      expect(box).not.toBeNull();
      if (box) {
        expect(box.x).toBeGreaterThanOrEqual(-1);
        expect(box.x + box.width).toBeLessThanOrEqual(vp.width + 1);
        expect(box.y).toBeGreaterThanOrEqual(-1);
        expect(box.y + box.height).toBeLessThanOrEqual(vp.height + 1);
      }
    });
  }
});
