import { expect, test } from '@playwright/test';

test.describe('SHYS Main Flow & Permissions', () => {
  test('UI 2ver homepage toggles hero dynamic captions, switches effects, and opens download modal', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/');
    const heroToggle = page.getByTestId('landing-start-btn');
    await expect(heroToggle).toBeVisible();
    await expect(heroToggle).toHaveAttribute('aria-pressed', 'true');

    await heroToggle.click();
    await expect(heroToggle).toHaveAttribute('aria-pressed', 'false');

    await page.getByRole('button', { name: 'Effect. 1' }).click();
    await page.getByRole('button', { name: '憤怒' }).click();

    await page.getByRole('button', { name: '下載' }).click();
    await expect(page.getByText('下載 YouTube 動態字幕擴充功能')).toBeVisible();
    await expect(page.getByRole('link', { name: /下載外掛/ })).toHaveAttribute(
      'href',
      '/downloads/shys-youtube-extension.zip'
    );
    await page.getByRole('button', { name: '關閉', exact: true }).click();

    expect(pageErrors).toEqual([]);
  });

  test('navigates cleanly to legacy studio (?mode=speak) and skips calibration without errors', async ({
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

    await expect(startBtn).toBeHidden({ timeout: 5000 });
    expect(pageErrors).toEqual([]);
  });
});
