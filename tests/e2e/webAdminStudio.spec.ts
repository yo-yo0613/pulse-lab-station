import { expect, test } from '@playwright/test';

test.describe('Web Admin Studio Interactive QA (?mode=admin)', () => {
  test('supports independent right-panel scroll, real mouse slider drag without text selection, scrollTop reset on tab switch, and live preview updates', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/?mode=admin');

    const rightPanel = page.getByTestId('admin-right-panel');
    await expect(rightPanel).toBeVisible();

    // 1. Switch to Coordination Rules and physically drag the smooth slider with mouse
    await page.getByRole('button', { name: /協調規則 \(14\)/ }).click();
    const smoothCard = page.getByTestId('coh-rule-smooth');
    const smoothRange = smoothCard.locator('input[type="range"]');
    const smoothNum = smoothCard.locator('input[type="number"]');
    await expect(smoothNum).toHaveValue('0.55');

    const box = await smoothRange.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      await page.mouse.move(box.x + box.width * 0.55, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * 0.85, box.y + box.height / 2, { steps: 6 });
      await page.mouse.up();
    }

    const updatedSmooth = Number(await smoothNum.inputValue());
    expect(updatedSmooth).toBeGreaterThan(0.65);

    // Ensure dragging did NOT trigger blue text selection
    const selectedText = await page.evaluate(() => window.getSelection()?.toString() ?? '');
    expect(selectedText).toBe('');

    // 2. Scroll the right panel independently using mouse wheel
    const panelBox = await rightPanel.boundingBox();
    expect(panelBox).not.toBeNull();
    if (panelBox) {
      await page.mouse.move(panelBox.x + panelBox.width / 2, panelBox.y + 200);
      await page.mouse.wheel(0, 500);
      await page.waitForTimeout(150);
    }
    const scrollInfo = await rightPanel.evaluate((el) => ({
      panelScrollTop: el.scrollTop,
      windowScrollY: window.scrollY,
    }));
    expect(scrollInfo.panelScrollTop).toBeGreaterThan(0);
    expect(scrollInfo.windowScrollY).toBe(0);

    // 3. Switch tab -> right panel scrollTop MUST reset to 0
    await page.getByRole('button', { name: /對應規則 \(25\)/ }).click();
    await page.waitForTimeout(100);
    const afterSwitchScrollTop = await rightPanel.evaluate((el) => el.scrollTop);
    expect(afterSwitchScrollTop).toBe(0);

    // 4. Switch to Typography, update stroke width, and confirm preview canvas filter updates live
    await page.getByRole('button', { name: /文字與描邊/ }).click();
    const previewCanvas = page.getByTestId('admin-preview-canvas');
    const beforeFilter = await previewCanvas.evaluate((el) => (el as HTMLElement).style.filter);

    const strokeToggle = page.getByLabel('啟用黑框／描邊');
    await strokeToggle.uncheck();
    await page.waitForTimeout(100);
    const afterFilter = await previewCanvas.evaluate((el) => (el as HTMLElement).style.filter);
    expect(afterFilter).not.toBe(beforeFilter);

    // 5. Switch preset to Event Showcase (14 events) and verify preview + event badges update live
    const presetSelect = page.getByTestId('admin-preset-select');
    await presetSelect.selectOption('events');
    await expect(page.getByText('ev:explode')).toBeVisible();
    await expect(page.getByText('ev:fisheye')).toBeVisible();
    await expect(page.getByText('ev:kaiti')).toBeVisible();
    await expect(page.getByText('ev:surprise')).toBeVisible();

    // 6. Verify One-shot + Hold is default, freezes canvas pixels bit-for-bit after morph completes, and can switch to continuous
    await page.getByRole('button', { name: /動態特效與音訊/ }).click();
    const playbackSelect = page.getByTestId('admin-playback-mode');
    await expect(playbackSelect).toHaveValue('hold');

    // Wait for all staggered chars to complete their one-shot morph (~1.6s), then compare two snapshots 1.2s apart
    await page.waitForTimeout(1800);
    const holdFrame1 = await previewCanvas.evaluate((el) => (el as HTMLCanvasElement).toDataURL());
    await page.waitForTimeout(1200);
    const holdFrame2 = await previewCanvas.evaluate((el) => (el as HTMLCanvasElement).toDataURL());
    expect(holdFrame2).toBe(holdFrame1);

    // Switch to continuous mode and verify canvas pixels keep animating
    await playbackSelect.selectOption('continuous');
    await expect(playbackSelect).toHaveValue('continuous');
    await page.waitForTimeout(250);
    const contFrame1 = await previewCanvas.evaluate((el) => (el as HTMLCanvasElement).toDataURL());
    await page.waitForTimeout(350);
    const contFrame2 = await previewCanvas.evaluate((el) => (el as HTMLCanvasElement).toDataURL());
    expect(contFrame2).not.toBe(contFrame1);

    // 7. Verify configurable minBurstRms slider updates & syncs via Option A Bridge postMessage
    const syncMessages: Array<{
      type?: string;
      config?: { animation?: { minBurstRms?: number } };
    }> = [];
    await page.exposeFunction('__recordSyncMsg', (msg: unknown) => {
      syncMessages.push(
        msg as { type?: string; config?: { animation?: { minBurstRms?: number } } }
      );
    });
    await page.evaluate(() => {
      window.addEventListener('message', (ev) => {
        if (
          ev.data?.channel === 'shys-admin-bridge-v1' &&
          ev.data?.type === 'SHYS_ADMIN_SYNC_CONFIG'
        ) {
          (window as unknown as { __recordSyncMsg: (m: unknown) => void }).__recordSyncMsg(ev.data);
        }
      });
      window.postMessage(
        {
          channel: 'shys-admin-bridge-v1',
          type: 'SHYS_EXT_BRIDGE_READY',
          version: '1.3.2',
          config: null,
        },
        window.location.origin
      );
    });
    await expect(page.getByTestId('admin-ext-status')).toContainText(
      '已連線 YouTube 外掛 (v1.3.2)'
    );

    const rmsField = page.locator('div.space-y-1\\.5', { hasText: '爆發絕對音量底線 (RMS)' });
    const rmsNumInput = rmsField.locator('input[type="number"]');
    await expect(rmsNumInput).toHaveValue('0.16');
    await rmsNumInput.fill('0.22');
    await rmsNumInput.dispatchEvent('change');
    await page.waitForTimeout(150);
    expect(syncMessages.some((m) => m.config?.animation?.minBurstRms === 0.22)).toBe(true);

    expect(pageErrors).toEqual([]);
  });

  test('homepage hero showcase enters via pure opacity fade-in (no vertical bounce) and holds frozen without fading out or looping', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    await expect(page.getByTestId('hero-playback-toggle')).toContainText('變形後定格');
    const lastChar = page.getByTestId('hero-char-15');
    await expect(lastChar).toBeVisible();

    // Sample vertical translateY during entrance vs after settled -> zero extra vertical bounce
    const earlySnap = await lastChar.evaluate((el) => {
      const cs = window.getComputedStyle(el);
      return { transform: cs.transform, opacity: cs.opacity };
    });

    // Wait for one-shot sequence to complete (3.2s holdEndSec), then verify styles stay 100% frozen with no fade-out/restart
    await page.waitForTimeout(3500);
    const snap1 = await lastChar.evaluate((el) => {
      const cs = window.getComputedStyle(el);
      return { transform: cs.transform, opacity: cs.opacity, fontSize: cs.fontSize };
    });
    expect(snap1.transform).toBe(earlySnap.transform);
    expect(Number(snap1.opacity)).toBeGreaterThan(0.5);

    await page.waitForTimeout(1500);
    const snap2 = await lastChar.evaluate((el) => {
      const cs = window.getComputedStyle(el);
      return { transform: cs.transform, opacity: cs.opacity, fontSize: cs.fontSize };
    });
    expect(snap2).toEqual(snap1);
    expect(pageErrors).toEqual([]);
  });
});
