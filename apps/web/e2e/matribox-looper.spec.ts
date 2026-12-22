/** The Matribox's Practice tab: the looper, sent as the manual's Control Changes (59..67). Simulated unit only. */
import type { Page } from '@playwright/test';
import { connectMatribox, expect, openDock, test } from './matribox-fixtures.ts';

test.use({ viewport: { width: 1440, height: 900 } });

async function openLooper(page: Page) {
  await connectMatribox(page);
  await openDock(page, 'Practice');
  return page.getByRole('region', { name: 'Looper' });
}

test('the Practice tab shows the looper, the tempo and the drum machine, all open', async ({ page }) => {
  await openLooper(page);
  const tab = page.getByRole('tabpanel', { name: 'Practice' });
  for (const name of ['Looper', 'Tempo', 'Drum machine']) await expect(tab.getByRole('region', { name }).locator('details')).toHaveAttribute('open', '');
});

test('each looper button sends its Control Change; the two that record open the looper first', async ({ page, unit }) => {
  const looper = await openLooper(page);
  const sent: string[] = [];
  for (const [name, frames] of [
    ['Open looper', ['b03b7f']],
    // The unit records with its looper closed too, and then shows nothing (owner's unit, 2026-12-22).
    ['Record', ['b03b7f', 'b03c7f']],
    ['Auto record', ['b03b7f', 'b03d7f']],
    ['Play', ['b03e7f']],
    ['Stop', ['b03e00']],
    ['Remove/restore overdub', ['b03f7f']],
    ['With effects (Post)', ['b04300']],
    ['Without effects (Pre)', ['b0437f']],
    ['Close looper', ['b03b00']],
  ] as const) {
    await looper.getByRole('button', { name, exact: true }).click();
    sent.push(...frames);
    await expect.poll(() => unit.controls).toEqual(sent);
  }
});

test('the loop is deleted only after a confirmation', async ({ page, unit }) => {
  const looper = await openLooper(page);
  await looper.getByRole('button', { name: 'Delete loop…' }).click();
  await looper.getByRole('button', { name: 'Keep it' }).click();
  await expect(looper.getByRole('button', { name: 'Delete loop…' })).toBeFocused();
  await looper.getByRole('button', { name: 'Delete loop…' }).click();
  await expect(looper.getByRole('button', { name: 'Keep it' })).toBeFocused();
  expect(unit.controls).toEqual([]);
  await looper.getByRole('button', { name: 'Delete the loop' }).click();
  await expect.poll(() => unit.controls).toEqual(['b0407f']);
});

test('the looper levels start empty (the unit does not report them) and take 0 to 100 only', async ({ page, unit }) => {
  const looper = await openLooper(page);
  const level = looper.getByRole('spinbutton', { name: 'Recording level' });
  const set = looper.getByRole('button', { name: 'Set recording level' });
  await expect(level).toHaveValue('');
  await expect(set).toBeDisabled();
  await level.fill('101');
  await expect(set).toBeDisabled();
  await level.fill('80');
  await set.click();
  await expect.poll(() => unit.controls).toEqual(['b04150']);
  await looper.getByRole('spinbutton', { name: 'Playback level' }).fill('0');
  await looper.getByRole('button', { name: 'Set playback level' }).click();
  await expect.poll(() => unit.controls).toEqual(['b04150', 'b04200']);
});
