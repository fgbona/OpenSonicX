import type { Page } from '@playwright/test';
import { parseMbPreset } from '@pocket-master/core';
import { connectMatribox, expect, test } from './matribox-fixtures.ts';

/** Organize presets on the simulated Matribox: a swap and a drag, checked in the unit's slots and the backups. */

const openOrganize = async (page: Page) => {
  await page.getByRole('button', { name: 'Organize…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Organize presets' });
  await expect(dialog).toBeVisible();
  return dialog;
};
const storedBackups = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('pocket-master-editor.matribox-backups.v1') ?? '[]') as { label: string; name: string }[]);
const nameIn = (unit: { stored(i: number): Uint8Array | undefined }, index: number) => parseMbPreset(unit.stored(index) as Uint8Array).name;

test('a swap and a drag are written slot by slot, each slot backed up first', async ({ page, unit }) => {
  test.slow();
  ['Clean', 'Crunch', 'Lead'].forEach((name, i) => unit.fillSlot(i, name));
  await connectMatribox(page);
  const dialog = await openOrganize(page);
  // Swap 1A and 1C: Lead, Crunch, Clean.
  await dialog.getByRole('button', { name: 'Swap 1A Clean with another slot' }).click();
  await dialog.getByRole('button', { name: 'Swap 1A with 1C Lead' }).click();
  // Drag 1B (Crunch) onto 1A: Crunch, Lead, Clean.
  const rows = dialog.locator('.organize-row');
  await rows.nth(1).dragTo(rows.nth(0));
  await expect(rows.nth(0)).toContainText('Crunch');
  await expect(dialog.getByText('3 slots change')).toBeVisible();
  await dialog.getByRole('button', { name: 'Apply…' }).click();
  await expect(dialog.getByRole('list', { name: 'Slot changes' }).getByRole('listitem')).toHaveCount(3);
  await dialog.getByRole('button', { name: 'Write 3 slots' }).click();
  await expect(dialog.getByText('Done: 3 slots written.', { exact: false })).toBeVisible({ timeout: 30_000 }); // each slot is selected, written and read back

  expect([0, 1, 2].map((i) => nameIn(unit, i))).toEqual(['Crunch', 'Lead', 'Clean']);
  expect(nameIn(unit, 0x42)).toBe('Drive AD');
  expect(unit.current).toBe(0x42);
  const backups = await storedBackups(page);
  expect(backups.map((b) => `${b.label} ${b.name}`).sort()).toEqual(['1A Clean', '1B Crunch', '1C Lead']);
  // The list shows the new order, with nothing pending.
  await expect(rows.nth(0)).toContainText('Crunch');
  await expect(dialog.getByText('No changes yet.')).toBeVisible();
});

test('a write the unit does not keep stops Organize and says which slots were written', async ({ page, unit }) => {
  test.slow();
  ['Clean', 'Crunch'].forEach((name, i) => unit.fillSlot(i, name));
  unit.dropsPresetWriteTo = 1;
  await connectMatribox(page);
  const dialog = await openOrganize(page);
  const up = dialog.getByRole('button', { name: 'Move 1B Crunch up' });
  await expect(up).toBeEnabled(); // the list waits while the editor still reads the unit
  await up.press('Alt+ArrowUp');
  await expect(dialog.getByText('2 slots change')).toBeVisible();
  await dialog.getByRole('button', { name: 'Apply…' }).click();
  await dialog.getByRole('button', { name: 'Write 2 slots' }).click();
  await expect(dialog.getByRole('alert')).toContainText(/Organize stopped at 1B: .*Already written: 1A\..*restore them from Backups/, { timeout: 30_000 }); // each slot is selected, written and read back
  expect(nameIn(unit, 0)).toBe('Crunch');
  expect(nameIn(unit, 1)).toBe('Crunch');
  expect((await storedBackups(page)).map((b) => b.label).sort()).toEqual(['1A', '1B']);
  expect(unit.current).toBe(0x42);
});

test('Organize cannot write while the unit is read-only (unknown firmware format)', async ({ page, unit }) => {
  unit.resizeReads = { drum: 12 };
  await connectMatribox(page);
  const dialog = await openOrganize(page);
  await expect(dialog.getByRole('status')).toContainText('Editing is off to protect your presets');
  await dialog.getByRole('button', { name: /^Move 1B .* up$/ }).click();
  await expect(dialog.getByText('2 slots change')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Apply…' })).toBeDisabled();
  expect(unit.presetWrites).toEqual([]);
});
