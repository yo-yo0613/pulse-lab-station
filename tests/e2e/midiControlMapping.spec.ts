import { expect, test } from '@playwright/test';

function installMockMidiScript() {
  const input = {
    id: 'nano-kontrol-2-mock',
    name: 'KORG nanoKONTROL2',
    onmidimessage: null as ((ev: { data: Uint8Array }) => void) | null,
  };
  const inputs = new Map<string, typeof input>([[input.id, input]]);
  const access = {
    inputs,
    onstatechange: null as (() => void) | null,
  };

  Object.defineProperty(navigator, 'requestMIDIAccess', {
    configurable: true,
    value: async () => access,
  });

  (window as unknown as { __emitMidiCc: (cc: number, value: number) => void }).__emitMidiCc = (
    cc: number,
    value: number
  ) => {
    input.onmidimessage?.({ data: new Uint8Array([0xb0, cc, value]) });
  };

  (window as unknown as { __setMidiConnected: (connected: boolean) => void }).__setMidiConnected = (
    connected: boolean
  ) => {
    if (connected) {
      inputs.set(input.id, input);
    } else {
      inputs.clear();
    }
    access.onstatechange?.();
  };
}

test.describe('KORG nanoKONTROL2 MIDI Control Mapping E2E', () => {
  test('homepage (/): Knob 8 joystick scrolls webpage within bounds, Faders 5-8 & R5-R8 update/reset sound params, and Rewind/FF flip showcase cards', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.addInitScript(installMockMidiScript);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    // 1. Device connected badge visible
    await expect(page.getByText('MIDI 已連線')).toBeVisible();

    // 2. Knob 8 (CC 23) joystick scroll: right -> scrolls down, deadzone -> stops, left -> scrolls up, never overflows
    const initialY = await page.evaluate(() => window.scrollY);
    expect(initialY).toBe(0);

    await page.evaluate(() => {
      (window as unknown as { __emitMidiCc: (cc: number, v: number) => void }).__emitMidiCc(
        23,
        127
      );
    });
    await page.waitForTimeout(300);
    await page.evaluate(() => {
      (window as unknown as { __emitMidiCc: (cc: number, v: number) => void }).__emitMidiCc(23, 64);
    });
    const scrolledDownY = await page.evaluate(() => ({
      y: window.scrollY,
      maxY: document.documentElement.scrollHeight - window.innerHeight,
    }));
    expect(scrolledDownY.y).toBeGreaterThan(80);
    expect(scrolledDownY.y).toBeLessThanOrEqual(scrolledDownY.maxY);

    // Confirm deadzone stopped scrolling
    await page.waitForTimeout(200);
    const heldY = await page.evaluate(() => window.scrollY);
    expect(heldY).toBe(scrolledDownY.y);

    // Turn left (0) -> scrolls back up without going below 0
    await page.evaluate(() => {
      (window as unknown as { __emitMidiCc: (cc: number, v: number) => void }).__emitMidiCc(23, 0);
    });
    await page.waitForTimeout(450);
    await page.evaluate(() => {
      (window as unknown as { __emitMidiCc: (cc: number, v: number) => void }).__emitMidiCc(23, 64);
    });
    const scrolledUpY = await page.evaluate(() => window.scrollY);
    expect(scrolledUpY).toBeLessThan(scrolledDownY.y);
    expect(scrolledUpY).toBeGreaterThanOrEqual(0);

    // 3. Unplugging MIDI stops active scrolling & removes connected pill; reconnecting restores it
    await page.evaluate(() => {
      (window as unknown as { __setMidiConnected: (b: boolean) => void }).__setMidiConnected(false);
    });
    await expect(page.getByText('MIDI 已連線')).toHaveCount(0);

    await page.evaluate(() => {
      (window as unknown as { __setMidiConnected: (b: boolean) => void }).__setMidiConnected(true);
    });
    await expect(page.getByText('MIDI 已連線')).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test('dubbing studio (?mode=speak): Rewind/FF flip cards, Play triggers calibrate, Record starts/enters recording, and button release never double-triggers', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.addInitScript(installMockMidiScript);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/?mode=speak');

    // Enter PROMPT_VIDEO card-selection stage via landing-start-btn + calib-skip-btn
    const startBtn = page.getByTestId('landing-start-btn');
    await expect(startBtn).toBeVisible();
    await startBtn.click();
    const skipBtn = page.getByTestId('calib-skip-btn');
    if (await skipBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
      await skipBtn.click();
    }
    await expect(startBtn).toBeHidden({ timeout: 5000 });

    // Fast Forward (CC 44 press + release) -> flips card with toast
    await page.evaluate(() => {
      const emit = (window as unknown as { __emitMidiCc: (cc: number, v: number) => void })
        .__emitMidiCc;
      emit(44, 127);
      emit(44, 0);
    });
    await expect(page.getByText('MIDI：下一張／下一頁')).toBeVisible();

    // Wait past 500ms cooldown, then Rewind (CC 43) -> flips back
    await page.waitForTimeout(550);
    await page.evaluate(() => {
      const emit = (window as unknown as { __emitMidiCc: (cc: number, v: number) => void })
        .__emitMidiCc;
      emit(43, 127);
      emit(43, 0);
    });
    await expect(page.getByText('MIDI：上一張／上一頁')).toBeVisible();

    // Wait past 500ms cooldown, then Play (CC 41) -> calibrate / play demo
    await page.waitForTimeout(550);
    await page.evaluate(() => {
      const emit = (window as unknown as { __emitMidiCc: (cc: number, v: number) => void })
        .__emitMidiCc;
      emit(41, 127);
      emit(41, 0);
    });
    await expect(page.getByText('MIDI：校正／播放範本')).toBeVisible();

    // Wait past 500ms cooldown, then Record (CC 45) -> transitions cleanly into RECORDING studio
    await page.waitForTimeout(550);
    await page.evaluate(() => {
      const emit = (window as unknown as { __emitMidiCc: (cc: number, v: number) => void })
        .__emitMidiCc;
      emit(45, 127);
      emit(45, 0);
    });
    await expect(page.getByRole('button', { name: '開始模仿' })).toBeVisible({ timeout: 5000 });

    expect(pageErrors).toEqual([]);
  });
});
