import { expect, test } from '@playwright/test';

test.describe('Stress & Interactive Stability', () => {
  test('survives rapid START/Skip cycles and 100 keyboard card-switch events without errors', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/?mode=speak');
    const startBtn = page.getByTestId('landing-start-btn');
    await expect(startBtn).toBeVisible();
    await startBtn.click();

    const skipBtn = page.getByTestId('calib-skip-btn');
    if (await skipBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
      await skipBtn.click();
    }

    // Dispatch 100 rapid navigation key events
    for (let i = 0; i < 100; i++) {
      await page.keyboard.press(i % 2 === 0 ? 'ArrowRight' : 'ArrowLeft');
    }

    // Optional configurable soak wait (defaults to 0ms for normal stress runs)
    const soakMinutes = Number(process.env.SOAK_MINUTES || '0');
    if (Number.isFinite(soakMinutes) && soakMinutes > 0) {
      const soakMs = Math.min(soakMinutes, 120) * 60 * 1000;
      await page.waitForTimeout(soakMs);
    }

    expect(pageErrors).toEqual([]);
  });
});
