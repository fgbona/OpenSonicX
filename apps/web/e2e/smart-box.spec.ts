import type { Page } from '@playwright/test';
import { buildFrame } from '@pocket-master/core';
import { expect, loadedPreset, test } from './fixtures.ts';

/** A Smart Box plugged in (firmware V1.0.6 shape): the editor opens it read-only. */
test.use({ plugged: ['Smart Box'] });

const READ_ONLY = 'Smart Box: read-only in this test version. Nothing was sent to the pedal.';
const amp = (page: Page) => page.locator('section.block-amp');
const fromUnit = (page: Page, payload: number[]) => page.evaluate((bytes) => window.__midi.receive('Smart Box', bytes), Array.from(buildFrame(payload)));
const f32 = (v: number) => Array.from(new Uint8Array(Float32Array.of(v).buffer));

test('a Smart Box is found by its port name and opened read-only', async ({ page, pedal }) => {
  await page.goto('/');
  await expect(loadedPreset(page, pedal)).toBeVisible();
  await expect(page.locator('.brand-pedal')).toContainText('Smart Box');
  await expect(page.getByRole('status').filter({ hasText: 'Smart Box: read-only in this test version.' }).first()).toBeVisible();
  // No "untested firmware" warning on top of it: the read-only notice says what matters.
  await expect(page.getByText(/the editor was tested on/)).toHaveCount(0);
});

test('the preset list, the chain and a Smart Box-only model are read', async ({ page, pedal }) => {
  await page.goto('/');
  await expect(loadedPreset(page, pedal)).toBeVisible();
  await expect(page.getByRole('button', { name: new RegExp(pedal.pedal.names[0]!) }).first()).toBeVisible();
  await expect(amp(page).getByText('Supero 2 OD')).toBeVisible();
  await expect(amp(page).getByRole('slider', { name: /gain1/i })).toBeVisible();
  await expect(page.getByText('Flash').first()).toBeVisible();
});

test('the editor follows the unit: a knob and a preset switch made on it', async ({ page, pedal }) => {
  await page.goto('/');
  await expect(loadedPreset(page, pedal)).toBeVisible();
  // 12 48: AMP (module 3) slot 0 (Gain1) turned to 77 on the unit.
  await fromUnit(page, [0x12, 0x48, 3, 0, 0, 0, 0, 0, 0, 0, ...f32(77)]);
  await expect(amp(page).getByRole('slider', { name: /gain1/i })).toHaveAttribute('aria-valuenow', '77');
  // 12 43: the unit switched to P04.
  pedal.pedal.current = 3;
  pedal.pedal.editBuffer = pedal.pedal.slots[3]!.slice();
  await fromUnit(page, [0x12, 0x43, 3, 0, 0, 0]);
  await expect(page.getByRole('heading', { name: new RegExp(`P04\\s*${pedal.pedal.names[3]}`) })).toBeVisible();
  expect(pedal.writes).toEqual([]);
});

test('every write action is disabled in place with the reason, and nothing is written', async ({ page, pedal }) => {
  await page.goto('/');
  await expect(loadedPreset(page, pedal)).toBeVisible();
  for (const name of ['Undo', 'Redo', 'Revert', 'Save…']) {
    const button = page.getByRole('button', { name, exact: true });
    await expect(button).toBeDisabled();
    await expect(button).toHaveAttribute('title', READ_ONLY);
  }
  await expect(page.getByRole('button', { name: 'Read', exact: true })).toBeEnabled();
  await expect(amp(page).getByRole('slider', { name: /gain1/i })).toHaveAttribute('aria-disabled', 'true');
  await page.getByRole('button', { name: 'Read', exact: true }).click();
  await expect(loadedPreset(page, pedal)).toBeVisible();
  expect(pedal.writes).toEqual([]);
  expect(pedal.pedal.received.filter((r) => !r.startsWith('stored'))).toEqual([]);
});

test('the loaded preset converts from the Smart Box to the Pocket Master, download only', async ({ page, pedal }) => {
  await page.goto('/');
  await expect(loadedPreset(page, pedal)).toBeVisible();
  await page.getByRole('button', { name: 'Convert preset to…' }).click();
  await page.locator('.act-convert-list').getByRole('button', { name: 'Pocket Master', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Convert to the Pocket Master' });
  await expect(dialog.getByRole('listitem').filter({ hasText: 'AMP Supero 2 OD' })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Load into the edit buffer' })).toHaveCount(0);
  const download = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Download for the Pocket Master' }).click();
  expect((await download).suggestedFilename()).toMatch(/^pocket-master-converted-/);
  expect(pedal.writes).toEqual([]);
});
