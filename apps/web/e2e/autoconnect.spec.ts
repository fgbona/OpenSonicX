import type { Page } from '@playwright/test';
import { test, expect, loadedPreset, wireMidi } from './fixtures.ts';
import { answer, loadedMatribox, quietMatribox } from './matribox-fixtures.ts';
import { SysexPedal } from './sysex-pedal.ts';

const plug = (page: Page, name: string) => page.evaluate((n) => window.__midi.plug(n), name);
const unplug = (page: Page, name: string) => page.evaluate((n) => window.__midi.unplug(n), name);
const chip = (page: Page) => page.getByRole('status').filter({ has: page.locator('.status-dot') });
const waiting = (page: Page) => page.getByRole('heading', { name: 'Plug in your pedal' });

test('the plugged-in pedal is found and read on load, with no ports or connect buttons', async ({ page, pedal }) => {
  await page.goto('/');
  await expect(loadedPreset(page, pedal)).toBeVisible();
  await expect(chip(page)).toHaveText('Pocket Master · USB');
  await expect(page.locator('.brand')).toHaveText(/OpenSonicX\s*·\s*Pocket Master/);
  await expect(page).toHaveTitle('OpenSonicX · Pocket Master');
  for (const name of ['Connect', 'Disconnect', 'Allow MIDI access']) await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: 'Input' })).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: 'Output' })).toHaveCount(0);
});

test('a USB pedal can be switched to Bluetooth from the toolbar, USB staying the default', async ({ page, pedal }) => {
  await page.goto('/');
  await expect(loadedPreset(page, pedal)).toBeVisible();
  await expect(chip(page)).toHaveText('Pocket Master · USB');
  await page.getByRole('button', { name: /Use Bluetooth/ }).click();
  await expect(chip(page)).toHaveText('Pocket Master · Bluetooth');
  await expect(loadedPreset(page, pedal)).toBeVisible();
  await expect(page.getByRole('button', { name: /Use Bluetooth/ })).toHaveCount(0);
});

test.describe('with no pedal plugged in', () => {
  test.use({ plugged: [] });

  test('waits calmly, then follows the pedal being plugged in, out, and in again', async ({ page, pedal }) => {
    await page.goto('/');
    await expect(waiting(page)).toBeVisible();
    await expect(chip(page)).toHaveText('Waiting for a pedal');
    await expect(page.locator('.brand')).toHaveText(/OpenSonicX$/);

    await plug(page, 'Pocket Master');
    await expect(loadedPreset(page, pedal)).toBeVisible();

    await unplug(page, 'Pocket Master');
    await expect(waiting(page)).toBeVisible();
    await expect(chip(page)).toHaveText('Waiting for a pedal');
    await expect(page.locator('main > p.alert')).toHaveCount(0);

    // A power cycle: new port objects; the old ones are dead.
    await plug(page, 'Pocket Master');
    await expect(loadedPreset(page, pedal)).toBeVisible();
    await expect(chip(page)).toHaveText('Pocket Master · USB');
  });

  test('the Bluetooth button still connects the Pocket Master', async ({ page, pedal }) => {
    await page.goto('/');
    await expect(waiting(page)).toBeVisible();
    await page.getByRole('button', { name: 'Connect via Bluetooth' }).click();
    await expect(loadedPreset(page, pedal)).toBeVisible();
    await expect(chip(page)).toHaveText('Pocket Master · Bluetooth');
  });
});

test.describe('a Bluetooth pedal switched off', () => {
  test.use({ plugged: [] });

  test('returns to the start screen, with the reason shown', async ({ page, pedal }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Connect via Bluetooth' }).click();
    await expect(loadedPreset(page, pedal)).toBeVisible();
    await page.evaluate(() => window.__bleDrop());
    await expect(waiting(page)).toBeVisible();
    await expect(loadedPreset(page, pedal)).toHaveCount(0);
    await expect(chip(page)).toHaveText('Waiting for a pedal');
    await expect(page.locator('main > p.alert')).toHaveText('The pedal disconnected from Bluetooth.');
  });
});

test.describe('when MIDI access is refused', () => {
  test.use({ denials: 1 });

  test('says so and offers one button to ask again', async ({ page, pedal }) => {
    await page.goto('/');
    await expect(page.locator('main > p.alert')).toHaveText(/MIDI access was blocked/);
    await page.getByRole('button', { name: 'Allow MIDI access' }).click();
    await expect(loadedPreset(page, pedal)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Allow MIDI access' })).toHaveCount(0);
  });
});

test.describe('with both pedals', () => {
  test.use({ plugged: [] });

  test('the Pocket Master comes first; a live connection is kept until its pedal goes', async ({ browser }) => {
    const page = await browser.newPage();
    const pedal = new SysexPedal();
    const unit = quietMatribox();
    await wireMidi(page, { 'Pocket Master': (b) => pedal.receive(b), 'Matribox II PRO': (b) => answer(unit, b) }, { plugged: ['Matribox II PRO', 'Pocket Master'], denials: 0 });
    await page.goto('/');
    await expect(loadedPreset(page, pedal)).toBeVisible();

    await unplug(page, 'Pocket Master');
    await expect(loadedMatribox(page)).toBeVisible();
    await expect(chip(page)).toHaveText('Matribox II Pro · USB');
    await expect(page.locator('.brand')).toHaveText(/OpenSonicX\s*·\s*Matribox II Pro/);

    // Plugging the Pocket Master back does not pull the Matribox's editor away.
    await plug(page, 'Pocket Master');
    await page.waitForTimeout(300);
    await expect(loadedMatribox(page)).toBeVisible();

    await unplug(page, 'Matribox II PRO');
    await expect(loadedPreset(page, pedal)).toBeVisible();
    await page.close();
  });
});

test.describe('a Smart Box already plugged in when the app opens', () => {
  test.use({ plugged: ['Smart Box'] });
  const alert = (page: Page) => page.locator('main > p.alert');

  test('that does not answer at first is read once it does, with no replug', async ({ page, pedal }) => {
    test.setTimeout(60_000);
    pedal.silent = true;
    await page.goto('/');
    await expect(alert(page)).toHaveText(/The pedal did not answer query 12/, { timeout: 20_000 });
    pedal.silent = false;
    await expect(loadedPreset(page, pedal)).toBeVisible({ timeout: 20_000 });
    await expect(alert(page)).toHaveCount(0);
    await expect(chip(page)).toHaveText('Smart Box · USB');
  });

  test.describe('on a port that hears nothing until it is reopened (a replug reads it)', () => {
    test.use({ deaf: ['Smart Box'] });

    test('the ports are closed and opened again by themselves, and the pedal is read', async ({ page, pedal }) => {
      test.setTimeout(60_000);
      await page.goto('/');
      await expect(loadedPreset(page, pedal)).toBeVisible({ timeout: 30_000 });
      await expect(alert(page)).toHaveCount(0);
      await expect(chip(page)).toHaveText('Smart Box · USB');
    });
  });

  test('that stays silent until the link is given up is opened again by itself, with no replug', async ({ page, pedal }) => {
    test.setTimeout(150_000);
    pedal.silent = true;
    await page.goto('/');
    await expect(alert(page)).toHaveText(/The pedal stopped answering/, { timeout: 90_000 });
    pedal.silent = false;
    await expect(loadedPreset(page, pedal)).toBeVisible({ timeout: 40_000 });
    await expect(alert(page)).toHaveCount(0);
    await expect(chip(page)).toHaveText('Smart Box · USB');
  });
});
