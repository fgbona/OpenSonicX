/**
 * Moving and swapping CLONE captures on the simulated Matribox (never a real unit): the capture is
 * written to the new slot from this browser's copy (or a file given again), and only the presets
 * whose CLONE blocks play it are rewritten, each backed up first. Pictures go to test-results.
 */
import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';
import { encodeClo, mbClonesUsed, mbSelectPreset, parseMbPreset } from '@pocket-master/core';
import { pt } from '../lib/messages.ts';
import { MODELS, connectMatribox, expect, openCloneSlots, openDock, optionName, settled, test } from './matribox-fixtures.ts';

const SHOTS = 'test-results/clone-move';
const SCAN = { timeout: 90_000 }; // every one of the 240 presets is loaded and read
const clo = (seed: number) =>
  Buffer.from(
    encodeClo({
      arrayA: Float32Array.from({ length: 128 }, (_, i) => (i === 0 ? 1 : 0)),
      arrayB: Float32Array.from({ length: 2048 }, (_, i) => (i === 0 ? 1 : seed / 1000)),
      gains: [0.1, 0.1, 10, 10],
    }),
  );
const file = (name: string, buffer: Buffer) => ({ name, mimeType: 'application/octet-stream', buffer });
const clones = (page: Page) => page.getByRole('region', { name: 'Clones' });
const u32 = (d: Uint8Array, at: number) => new DataView(d.buffer, d.byteOffset).getUint32(at, true);
const uses = (unit: { stored(i: number): Uint8Array | undefined }, index: number) => mbClonesUsed(parseMbPreset(unit.stored(index) as Uint8Array));
const storedBackups = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('pocket-master-editor.matribox-backups.v1') ?? '[]') as { label: string }[]);
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test('Move CLONE 4 to CLONE 10: the capture from this browser, only the presets that play it rewritten', async ({ page, unit }) => {
  test.setTimeout(180_000);
  unit.fillCloneSlot(0, 'Uses four A', 3);
  unit.fillCloneSlot(1, 'Uses four B', 3);
  unit.fillCloneSlot(2, 'Uses eight', 7);
  unit.nameClone(9, 'Clone 10'); // empty
  await page.setViewportSize({ width: 1280, height: 900 });
  await connectMatribox(page);
  await openDock(page, 'Clones & IRs');
  // Written through the editor: it keeps its own copy.
  await clones(page)
    .getByLabel('Choose a capture file (.nam or .clo)')
    .setInputFiles(file('JCM800.clo', clo(1)));
  await clones(page).getByRole('combobox', { name: 'Slot' }).selectOption('3');
  await clones(page).getByRole('button', { name: 'Write to CLONE 4' }).click();
  const write = page.getByRole('dialog', { name: 'Write to CLONE 4' });
  await write.getByRole('checkbox').check();
  await write.getByRole('button', { name: 'Write to CLONE 4' }).click();
  await expect(clones(page).getByText('Written to CLONE 4 as “JCM800”.', { exact: false })).toBeVisible();
  expect(unit.cloneUploads).toHaveLength(1);
  const sheet = await openCloneSlots(page);
  await sheet.getByRole('combobox', { name: 'What CLONE 4 holds' }).selectOption('amp');
  await sheet.screenshot({ path: `${SHOTS}/slots.png` });

  const moveButton = sheet.getByRole('button', { name: 'Move CLONE 4…' });
  await moveButton.click();
  const dialog = page.getByRole('dialog', { name: 'Move CLONE 4' });
  await dialog.getByRole('combobox', { name: 'To' }).selectOption('9');
  await expect(dialog.getByText('Presets to rewrite: 2', { exact: true })).toBeVisible(SCAN);
  await expect(dialog.getByRole('list', { name: 'Presets to rewrite: 2' }).getByRole('listitem')).toHaveText(['1A Uses four ACLONE 4', '1B Uses four BCLONE 4']);
  await expect(dialog.getByText('CLONE 4 (“JCM800”): copy kept in this browser.')).toBeVisible();
  await expect(dialog.getByText('CLONE 4 (“JCM800”) is written to CLONE 10', { exact: false })).toBeVisible();
  const move = dialog.getByRole('button', { name: 'Move', exact: true });
  await expect(move).toBeDisabled();
  await page.screenshot({ path: `${SHOTS}/desktop-dark.png` });
  await dialog.getByRole('checkbox', { name: 'I understand: overwrite CLONE 10 and rewrite 2 presets' }).check();
  await move.click();
  await expect(dialog.getByText('Done: CLONE 10 holds “JCM800” and 2 presets follow it.')).toBeVisible({ timeout: 60_000 });

  expect(unit.cloneUploads).toHaveLength(2);
  const moved = unit.cloneUploads[1] as Uint8Array;
  expect(u32(moved, 0)).toBe(9);
  expect(Buffer.from(moved.subarray(32)).equals(clo(1))).toBe(true);
  expect(unit.presetWrites.map((w) => u32(w, 0))).toEqual([0, 1]);
  expect([uses(unit, 0), uses(unit, 1), uses(unit, 2)]).toEqual([[9], [9], [7]]);
  expect((await storedBackups(page)).map((b) => b.label).sort()).toEqual(['1A', '1B']);
  expect(unit.current).toBe(0x42);
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toBeHidden();
  await expect(moveButton).toBeFocused(); // a dialog opened from a dialog hands focus back to the button that opened it
  const ten = sheet.getByRole('row').filter({ hasText: 'CLONE 10' });
  await expect(ten).toContainText('JCM800');
  await expect(ten.getByRole('combobox', { name: 'What CLONE 10 holds' })).toHaveValue('amp');
});

test('Swap CLONE 4 and CLONE 5 with the files given again: both written, presets repointed both ways', async ({ page, unit }) => {
  test.setTimeout(180_000);
  unit.fillCloneSlot(0, 'Uses four', 3);
  unit.fillCloneSlot(1, 'Uses five', 4);
  unit.nameClone(3, 'JCM800');
  unit.nameClone(4, 'Twin');
  await connectMatribox(page);
  await openDock(page, 'Clones & IRs');
  const sheet = await openCloneSlots(page);
  await sheet.getByRole('button', { name: 'Move CLONE 4…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Move CLONE 4' });
  await dialog.getByRole('combobox', { name: 'To' }).selectOption('4');
  await expect(dialog.getByText('swap places', { exact: false })).toBeVisible();
  await expect(dialog.getByText('CLONE 4 (“JCM800”): this browser has no copy of it', { exact: false })).toBeVisible();
  await expect(dialog.getByText('Presets to rewrite: 2', { exact: true })).toBeVisible(SCAN);
  await dialog.getByLabel('Choose the capture of CLONE 4 (.nam or .clo)').setInputFiles(file('jcm.clo', clo(1)));
  await dialog.getByLabel('Choose the capture of CLONE 5 (.nam or .clo)').setInputFiles(file('twin.clo', clo(2)));
  await expect(dialog.getByText('CLONE 5 (“Twin”): file ready.')).toBeVisible();
  await dialog.getByRole('checkbox', { name: 'I understand: overwrite CLONE 5 and CLONE 4 and rewrite 2 presets' }).check();
  await dialog.getByRole('button', { name: 'Swap', exact: true }).click();
  await expect(dialog.getByText('Done: CLONE 5 holds “JCM800”', { exact: false })).toBeVisible({ timeout: 60_000 });
  expect(unit.cloneUploads.map((d) => u32(d, 0))).toEqual([4, 3]);
  expect(Buffer.from((unit.cloneUploads[0] as Uint8Array).subarray(32)).equals(clo(1))).toBe(true);
  expect([uses(unit, 0), uses(unit, 1)]).toEqual([[4], [3]]);
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(sheet.getByRole('row').filter({ hasText: 'CLONE 5' })).toContainText('JCM800');
  await expect(sheet.getByRole('row').filter({ hasText: 'CLONE 4' })).toContainText('Twin');
});

test('with unsaved edits nothing is read or written', async ({ page, unit }) => {
  unit.nameClone(3, 'JCM800');
  await connectMatribox(page);
  await page.getByRole('button', { name: 'Add a block…' }).click();
  await page.getByRole('listbox').getByRole('option', { name: 'DLY', exact: true }).click();
  await page
    .getByRole('listbox')
    .getByRole('option', { name: optionName(MODELS.echo) })
    .click();
  await expect(page.getByRole('button', { name: 'Save…', exact: true })).toHaveClass(/is-unsaved/);
  await settled(unit);
  const before = unit.received.length;
  await openDock(page, 'Clones & IRs');
  await (await openCloneSlots(page)).getByRole('button', { name: 'Move CLONE 4…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Move CLONE 4' });
  await expect(dialog.getByText('Save or revert the edits of the loaded preset first', { exact: false })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Move', exact: true })).toBeDisabled();
  await settled(unit);
  expect(unit.received.length).toBe(before);
  expect(unit.cloneUploads.length + unit.presetWrites.length).toBe(0);
});

test.describe('in Portuguese', () => {
  test.use({ locale: 'pt-BR' });
  for (const theme of ['dark', 'light'] as const) {
    test(`the dialog speaks Portuguese and has no WCAG A/AA violations (${theme}); 390 px without sideways scroll`, async ({ page, unit }) => {
      test.setTimeout(180_000);
      unit.fillCloneSlot(0, 'Usa o quatro', 3);
      unit.nameClone(3, 'JCM800');
      unit.nameClone(9, 'Clone 10');
      await page.setViewportSize({ width: 390, height: 844 });
      await connectMatribox(page);
      if (theme === 'light') await page.getByRole('button', { name: 'Mudar para o tema claro' }).click();
      await openDock(page, pt['ws.rack.clones']);
      const sheet = await openCloneSlots(page, pt['mbClone.open'], pt['mbClone.slots'], pt['mbClone.title']);
      await sheet.getByRole('button', { name: pt['mbMove.aria'].replace('{slot}', '4') }).click();
      const dialog = page.getByRole('dialog', { name: pt['mbMove.title'].replace('{slot}', '4') });
      await dialog.getByRole('combobox', { name: pt['mbMove.target'] }).selectOption('9');
      await expect(dialog.getByText('Presets a regravar: 1', { exact: true })).toBeVisible(SCAN);
      await expect(dialog.getByText('este navegador não tem uma cópia dela', { exact: false })).toBeVisible();
      await expect(dialog.getByRole('button', { name: pt['mbMove.move'], exact: true })).toBeDisabled();
      expect(await sideways(page)).toBeLessThanOrEqual(0);
      const box = (await dialog.boundingBox()) as { x: number; width: number };
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(390);
      expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
      const found = (await new AxeBuilder({ page }).include('dialog[open]').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations;
      expect(found.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
      await page.screenshot({ path: `${SHOTS}/phone-${theme}-pt.png` });
    });
  }
});

// The index of which preset plays which CLONE (lib/cloneUsage.ts): the first ⇄ reads every preset, later ones do not.
const LOADS = new Set(Array.from({ length: 240 }, (_, i) => Buffer.from(mbSelectPreset(i)).toString('hex')));
const loads = (unit: { received: string[] }) => unit.received.filter((r) => LOADS.has(r)).length;
const openMove = async (page: Page, sheet: Locator) => {
  await sheet.getByRole('button', { name: 'Move CLONE 4…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Move CLONE 4' });
  await dialog.getByRole('combobox', { name: 'To' }).selectOption('9');
  return dialog;
};

test('the first ⇄ reads every preset; opening it again uses the kept list, and Scan again reads them all again', async ({ page, unit }) => {
  test.setTimeout(180_000);
  unit.fillCloneSlot(0, 'Uses four A', 3);
  unit.fillCloneSlot(1, 'Uses four B', 3);
  unit.nameClone(3, 'JCM800');
  unit.nameClone(9, 'Clone 10');
  await connectMatribox(page);
  await openDock(page, 'Clones & IRs');
  const sheet = await openCloneSlots(page);
  await settled(unit);
  const start = loads(unit);
  let dialog = await openMove(page, sheet);
  await expect(dialog.getByText('Presets to rewrite: 2', { exact: true })).toBeVisible(SCAN);
  await expect(dialog.getByText(/^Presets found by the scan of .+; changes made on the unit or in another editor since then are not seen\.$/)).toBeVisible();
  await settled(unit);
  expect(loads(unit) - start).toBeGreaterThanOrEqual(240);
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();

  const before = loads(unit);
  dialog = await openMove(page, sheet);
  await expect(dialog.getByText('Presets to rewrite: 2', { exact: true })).toBeVisible();
  await settled(unit);
  expect(loads(unit) - before).toBe(0); // from the kept list

  unit.fillCloneSlot(2, 'Added later', 3); // changed on the unit: not seen until a new scan
  await expect(dialog.getByText('Presets to rewrite: 2', { exact: true })).toBeVisible();
  const again = loads(unit);
  await dialog.getByRole('button', { name: 'Scan again' }).click();
  await expect(dialog.getByText('Presets to rewrite: 3', { exact: true })).toBeVisible(SCAN);
  await settled(unit);
  expect(loads(unit) - again).toBeGreaterThanOrEqual(240);
});

test('saving a preset that adds a CLONE block updates the list without a scan', async ({ page, unit }) => {
  test.setTimeout(180_000);
  unit.fillCloneSlot(0, 'Uses four', 3);
  unit.nameClone(3, 'JCM800');
  unit.nameClone(9, 'Clone 10');
  await connectMatribox(page);
  await openDock(page, 'Clones & IRs');
  const sheet = await openCloneSlots(page);
  const first = await openMove(page, sheet);
  await expect(first.getByText('Presets to rewrite: 1', { exact: true })).toBeVisible(SCAN);
  await first.getByRole('button', { name: 'Cancel' }).click();
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();

  await page.getByRole('button', { name: 'Add a block…' }).click();
  await page.getByRole('listbox').getByRole('option', { name: 'CLONE', exact: true }).click();
  await page
    .getByRole('listbox')
    .getByRole('option', { name: /JCM800/ })
    .click();
  await page.getByRole('button', { name: 'Save…', exact: true }).click();
  const save = page.getByRole('dialog', { name: 'Save to the Matribox' });
  await save.getByRole('combobox', { name: 'Slot' }).selectOption({ index: 5 });
  await save.getByRole('textbox', { name: 'Name' }).fill('With clone');
  await save.getByRole('button', { name: 'Save to 2B' }).click();
  await expect(save.getByText('Saved to 2B “With clone”.')).toBeVisible();
  await save.getByRole('button', { name: 'Done' }).click();
  await settled(unit);

  const before = loads(unit);
  const sheet2 = await openCloneSlots(page);
  const dialog = await openMove(page, sheet2);
  await expect(dialog.getByRole('list', { name: 'Presets to rewrite: 2' }).getByRole('listitem')).toHaveText(['1A Uses fourCLONE 4', '2B With cloneCLONE 4']);
  await settled(unit);
  expect(loads(unit) - before).toBe(0);
});

test('a preset changed behind the editor’s back is skipped by the move, and the result says so', async ({ page, unit }) => {
  test.setTimeout(180_000);
  unit.fillCloneSlot(0, 'Uses four A', 3);
  unit.fillCloneSlot(1, 'Uses four B', 3);
  unit.nameClone(3, 'JCM800');
  unit.nameClone(9, 'Clone 10');
  await connectMatribox(page);
  await openDock(page, 'Clones & IRs');
  const sheet = await openCloneSlots(page);
  let dialog = await openMove(page, sheet);
  await expect(dialog.getByText('Presets to rewrite: 2', { exact: true })).toBeVisible(SCAN);
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  unit.fillSlot(1, 'Uses four B'); // no CLONE block any more, on the unit
  dialog = await openMove(page, sheet);
  await expect(dialog.getByText('Presets to rewrite: 2', { exact: true })).toBeVisible(); // the kept list is stale
  await dialog.getByLabel('Choose the capture of CLONE 4 (.nam or .clo)').setInputFiles(file('jcm.clo', clo(1)));
  await dialog.getByRole('checkbox', { name: 'I understand: overwrite CLONE 10 and rewrite 2 presets' }).check();
  await dialog.getByRole('button', { name: 'Move', exact: true }).click();
  await expect(dialog.getByText('Done: CLONE 10 holds “JCM800” and 1 presets follow it.')).toBeVisible({ timeout: 60_000 });
  await expect(dialog.getByText('Left alone: 1B. They no longer played this capture when read.')).toBeVisible();
  expect(unit.presetWrites.map((w) => u32(w, 0))).toEqual([0]);
  expect(uses(unit, 0)).toEqual([9]);
});
