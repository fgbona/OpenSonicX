import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect, connect } from './fixtures.ts';

/** Organize presets on the simulated Pocket Master: a swap and a move, checked in the pedal's slots and the backups. */

const openOrganize = async (page: Page) => {
  await page.getByRole('button', { name: 'Organize…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Organize presets' });
  await expect(dialog).toBeVisible();
  return dialog;
};
const storedBackups = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('pocket-master-editor.backups.v1') ?? '[]') as { kind: string; slots: { label: string }[] }[]);

test('a swap and a move are applied slot by slot, backed up first, and the loaded preset is followed', async ({ page, pedal }) => {
  test.slow();
  await connect(page, pedal);
  const before = pedal.pedal.slots.map((s) => s.slice());
  const names = [...pedal.pedal.names];
  const dialog = await openOrganize(page);
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations.map((v) => v.id)).toEqual([]);

  // Swap P02 and P05, then move P09 (loaded) down one with Alt+Down.
  await dialog.getByRole('button', { name: /^Swap P02 .* with another slot$/ }).click();
  await dialog.getByRole('button', { name: /^Swap P02 with P05 / }).click();
  const down = dialog.getByRole('button', { name: /^Move P09 .* down$/ });
  await expect(down).toBeEnabled();
  await down.press('Alt+ArrowDown');
  await expect(dialog.getByText('4 slots change')).toBeVisible();
  await expect(dialog.locator('.organize-row.is-pending')).toHaveCount(4);

  await dialog.getByRole('button', { name: 'Apply…' }).click();
  const changes = dialog.getByRole('list', { name: 'Slot changes' });
  await expect(changes.getByRole('listitem')).toHaveCount(4);
  await expect(changes).toContainText(`P05 ${names[4]?.trim()}→ P02`);
  await dialog.getByRole('button', { name: 'Write 4 slots' }).click();
  await expect(dialog.getByText('Done: 4 slots written.', { exact: false })).toBeVisible({ timeout: 30_000 }); // each slot is loaded, saved and read back: slow on a busy CI runner

  const expected = [0, 4, 2, 3, 1, 5, 6, 7, 9, 8, 10];
  expected.forEach((from, slot) => expect(pedal.pedal.slots[slot], `P${slot + 1}`).toEqual(before[from]));
  expect(pedal.pedal.names[1]).toBe(names[4]);
  expect(pedal.pedal.names[9]).toBe(names[8]);
  // The loaded P09 moved to P10: the editor follows it.
  expect(pedal.pedal.current).toBe(9);
  const backups = await storedBackups(page);
  expect(backups[0]?.kind).toBe('slot');
  expect(backups[0]?.slots.map((s) => s.label)).toEqual(['P02', 'P05', 'P09', 'P10']);
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('heading', { name: new RegExp(`P10\\s*${names[8]}`) })).toBeVisible();
});

test('a write that fails stops Organize and says which slots were already written', async ({ page, pedal }) => {
  test.slow();
  await connect(page, pedal);
  const before = pedal.pedal.slots.map((s) => s.slice());
  pedal.pedal.options.nackSaveTo = 4;
  const dialog = await openOrganize(page);
  await dialog.getByRole('button', { name: /^Swap P02 .* with another slot$/ }).click();
  await dialog.getByRole('button', { name: /^Swap P02 with P05 / }).click();
  await dialog.getByRole('button', { name: 'Apply…' }).click();
  await dialog.getByRole('button', { name: 'Write 2 slots' }).click();
  // Two slots loaded, saved and read back, then the name checks of the failed save (about 3.7 s on an idle machine): slow on a busy CI runner.
  await expect(dialog.getByRole('alert')).toContainText(/Organize stopped at P05: .*Already written: P02\..*restore them from Backups/, { timeout: 30_000 });
  expect(pedal.pedal.slots[1]).toEqual(before[4]);
  expect(pedal.pedal.slots[4]).toEqual(before[4]);
  expect((await storedBackups(page))[0]?.slots.map((s) => s.label)).toEqual(['P02', 'P05']);
});

test('Organize is refused while the loaded preset has unsaved edits', async ({ page, pedal }) => {
  await connect(page, pedal);
  const gain = page.locator('section.block-amp').getByRole('slider', { name: /gain/i });
  const before = Number(await gain.getAttribute('aria-valuenow'));
  await gain.focus();
  await page.keyboard.press('ArrowUp');
  await expect(gain).toHaveAttribute('aria-valuenow', String(before + 1));
  await expect.poll(() => pedal.pedal.received).toContain('edit 48');
  const dialog = await openOrganize(page);
  await expect(dialog.getByRole('status')).toContainText('Save or revert the edits of the loaded preset first');
  await dialog.getByRole('button', { name: /^Swap P02 .* with another slot$/ }).click();
  await dialog.getByRole('button', { name: /^Swap P02 with P05 / }).click();
  await expect(dialog.getByRole('button', { name: 'Apply…' })).toBeDisabled();
});
