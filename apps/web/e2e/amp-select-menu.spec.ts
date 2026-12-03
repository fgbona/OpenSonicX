/**
 * A list parameter on a faceplate (Voks 30TB's CHAR: Cool/Hot) is ONE themed control: the current
 * choice sits inside it, its choices open as a menu under it, and nothing else repeats the value.
 */
import { decodePreset, smartBoxCatalog } from '@pocket-master/core';
import type { Page } from '@playwright/test';
import { expect, loadedPreset, test } from './fixtures.ts';

test.use({ plugged: ['Smart Box'] });

const amp = (page: Page) => page.locator('section.block-amp');
const VOKS = smartBoxCatalog.models.amp!.find((m) => m.name === 'Voks 30TB')!;
const CHAR_ALG = VOKS.params.findIndex((p) => p.name === 'Char');

test('a list parameter is a single themed menu: no value chip, and a pick sends the write', async ({ page, pedal }) => {
  await page.goto('/');
  await expect(loadedPreset(page, pedal)).toBeVisible();
  await amp(page).locator('.picker-button').click();
  await page.getByRole('option', { name: /^Voks 30TB\b/ }).click();
  await expect(amp(page).locator('.picker-button')).toContainText('Voks 30TB');

  const control = amp(page).getByRole('combobox', { name: 'Voicing', exact: true });
  await expect(control).toHaveText('Cool');
  // The toggle holds the control and its caption only: no readout above it.
  const toggle = amp(page)
    .locator('.editor-toggle')
    .filter({ has: page.getByRole('combobox', { name: 'Voicing', exact: true }) });
  await expect(toggle.locator('.knob-value')).toHaveCount(0);
  await expect(toggle.locator('.knob-label')).toHaveText('Voicing');
  // The caption says what is chosen (Voicing), never an abbreviation of the catalog name (CHAR).
  await expect(amp(page).getByText('Char', { exact: true })).toHaveCount(0);
  // "Cool" and "Hot" are drawn once each, inside the control and its menu, never on the plate beside them.
  await expect(amp(page).getByText('Cool', { exact: true })).toHaveCount(1);
  await expect(amp(page).getByText('Hot', { exact: true })).toHaveCount(0);

  const before = pedal.writes.length;
  await control.click();
  const menu = amp(page).getByRole('listbox', { name: 'Voicing' });
  await expect(menu.getByRole('option')).toHaveText(['Cool', 'Hot']);
  await expect(menu.getByRole('option', { name: 'Cool' })).toHaveAttribute('aria-selected', 'true');
  await menu.getByRole('option', { name: 'Hot' }).click();
  await expect(menu).toHaveCount(0);
  await expect(control).toHaveText('Hot');
  await expect(amp(page).getByText('Hot', { exact: true })).toHaveCount(1); // the control itself
  await expect.poll(() => pedal.writes.length).toBeGreaterThan(before);
  const sent = decodePreset(pedal.pedal.editBuffer, 'smart-box').chain.find((b) => b.key === 'amp')!;
  expect(sent.params.find((p) => p.alg === CHAR_ALG)?.value).toBe(1);

  // Keyboard: the combobox keeps focus; arrows move, Enter picks, Escape closes.
  await control.focus();
  await page.keyboard.press('ArrowDown');
  await expect(menu).toBeVisible();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await expect(control).toHaveText('Cool');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
});
