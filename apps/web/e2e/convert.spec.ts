import { readFileSync } from 'node:fs';
import type { Download, Page } from '@playwright/test';
import { decodePreset, fromHex, MB_CATALOG, parseMatriboxPrst, parseMbPreset, parsePrstFile, parseSmartBoxPrst, resolveMbPreset, writeMatriboxPrst, writeSmartBoxPrst } from '@pocket-master/core';
import { FakePedal } from '../../../packages/core/test/fake-pedal.ts';
import { FakeMatribox } from '../../../packages/core/test/fake-matribox.ts';
import { connect, expect, test } from './fixtures.ts';
import { connectMatribox, test as mbTest } from './matribox-fixtures.ts';

const IRON_LEAD = new URL('../../../packages/core/test/fixtures/preset-files/v1-iron-lead.json', import.meta.url);
const MB_PICK = 'Choose a Matribox preset file (.prst)';
const modules = (prst: string) => resolveMbPreset(parseMatriboxPrst(prst), MB_CATALOG).chain.map((b) => `${b.module} ${b.model?.name}`);
const bytes = async (download: Promise<Download>) => new Uint8Array(readFileSync((await (await download).path())!));
const text = async (download: Promise<Download>) => readFileSync((await (await download).path())!, 'utf8');
const pmModels = (payload: Uint8Array, pedal?: 'smart-box') => Object.fromEntries(decodePreset(payload, pedal).chain.map((b) => [b.key, b.model]));

/** The simulated Matribox's own preset ("Drive AD") as a .prst: never a commercial one. */
const driveAd = () => ({ name: 'drive.prst', mimeType: 'application/octet-stream', buffer: Buffer.from(writeMatriboxPrst(parseMbPreset(new FakeMatribox().editBuffer))) });

/** The header's "Convert preset to…" menu, then the target pedal: opens that conversion's report. */
async function convertLoaded(page: Page, pedal: string) {
  await page.getByRole('button', { name: 'Convert preset to…' }).click();
  await page.locator('.act-convert-list').getByRole('button', { name: pedal, exact: true }).click();
  return page.getByRole('dialog', { name: `Convert to the ${pedal}` });
}

test('Pocket Master: the loaded preset converts to a Matribox .prst, with a report per block', async ({ page, pedal }) => {
  await connect(page, pedal);
  const dialog = await convertLoaded(page, 'Matribox II Pro');
  await expect(dialog.getByText('“IRON-LEAD” from the Pocket Master, rebuilt for the Matribox II Pro.')).toBeVisible();
  const report = dialog.getByRole('region', { name: 'What changed' });
  await expect(report.getByRole('listitem').filter({ hasText: 'AMP Brit 800 (Marshall JCM800)' })).toContainText('BRIT-LD · same gear');
  await expect(report.getByRole('listitem').filter({ hasText: 'AMP Brit 800 (Marshall JCM800)' }).locator('.changes-values')).toHaveClass(/outcome-exact/);
  await expect(dialog.getByRole('button', { name: 'Load into the edit buffer' })).toHaveCount(0); // the Matribox is not the connected pedal
  const download = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Download for the Matribox II Pro' }).click();
  expect((await download).suggestedFilename()).toBe('Converted IRON-LEAD.prst');
  const prst = await text(download);
  expect(parseMatriboxPrst(prst).name).toBe('IRON-LEAD');
  expect(modules(prst)).toContain('AMP BRIT-LD');
  await expect(dialog).toBeHidden(); // downloading closes the dialog
  expect(pedal.pedal.received.filter((r) => !r.startsWith('stored'))).toEqual([]); // nothing sent to the pedal
});

test('Pocket Master: a Matribox file picked in Import goes straight to the import dialog, converted, in one step', async ({ page, pedal }) => {
  await connect(page, pedal);
  await page.getByLabel('Choose a Pocket Master preset file (.json or .prst)').setInputFiles(driveAd());
  await expect(page.getByRole('dialog', { name: 'Convert to the Pocket Master' })).toHaveCount(0);
  const dialog = page.getByRole('dialog', { name: 'Import a preset' });
  await expect(dialog.getByText('Load “Drive AD” into the edit buffer?')).toBeVisible();
  await expect(dialog.getByRole('region', { name: 'What changes from the loaded preset' })).toBeVisible();
  const notice = dialog.locator('.convert-notice');
  await expect(notice).toContainText('“Drive AD” is a Matribox II Pro preset, converted for the Pocket Master');
  await expect(notice).toHaveAttribute('role', 'status');
  await expect(notice.getByText('Preset converted from Matribox II Pro → Pocket Master')).toBeVisible();
  const report = notice.getByRole('region', { name: 'What changed' });
  await expect(report).toBeHidden(); // collapsed until opened
  await notice.getByText(/converted for the Pocket Master/).click();
  await expect(report.getByRole('listitem').filter({ hasText: /^DRV CRSH-D/ })).toContainText('JP Dist · same gear');
  await expect(report.getByRole('listitem').filter({ hasText: /^VOL Volume/ })).toContainText('not converted: the Pocket Master has nothing like it');

  await dialog.getByRole('button', { name: 'Load into the pedal' }).click();
  await expect(dialog.getByText('“Drive AD” is loaded into the edit buffer')).toBeVisible();
  expect(pmModels(pedal.pedal.editBuffer)).toMatchObject({ drv: 'JP Dist', amp: 'Dark Twin', ir: 'Bog 4x12' });
  expect(pedal.pedal.received.some((r) => r.startsWith('save'))).toBe(false);
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(page.locator('section.block-amp').getByText('Dark Twin')).toBeVisible();
});

test('Pocket Master: the converted file stays one optional link away in the import dialog', async ({ page, pedal }) => {
  await connect(page, pedal);
  await page.getByLabel('Choose a Pocket Master preset file (.json or .prst)').setInputFiles(driveAd());
  const dialog = page.getByRole('dialog', { name: 'Import a preset' });
  const download = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Download converted (.prst)' }).click();
  const file = parsePrstFile(await bytes(download));
  expect(file.name).toBe('Drive AD');
  expect(pmModels(fromHex(file.payload)).drv).toBe('JP Dist');
  await expect(dialog).toBeVisible(); // the import stays open
});

test('Pocket Master: a Smart Box .prst picked in Import loads in one step', async ({ page, pedal }) => {
  await connect(page, pedal);
  const sb = writeSmartBoxPrst(new FakePedal({ smartBox: true }).editBuffer, 'Flicker');
  await page.getByLabel('Choose a Pocket Master preset file (.json or .prst)').setInputFiles({ name: 'sb.prst', mimeType: 'application/octet-stream', buffer: Buffer.from(sb) });
  const dialog = page.getByRole('dialog', { name: 'Import a preset' });
  await expect(dialog.locator('.convert-notice')).toContainText('Smart Box preset, converted for the Pocket Master');
  await dialog.getByRole('button', { name: 'Load into the pedal' }).click();
  await expect(dialog.getByText('“Flicker” is loaded into the edit buffer')).toBeVisible();
  expect(pedal.pedal.received.some((r) => r.startsWith('save'))).toBe(false);
});

mbTest('Matribox: the loaded preset converts to a Pocket Master preset file', async ({ page, unit }) => {
  await connectMatribox(page);
  const dialog = await convertLoaded(page, 'Pocket Master');
  await expect(
    dialog
      .getByRole('region', { name: 'What changed' })
      .getByRole('listitem')
      .filter({ hasText: /^AMP EURO-C/ }),
  ).toContainText('Dark Twin · generic'); // a clean Bogner never lands on the driven Bog XT;
  await expect(dialog.getByRole('button', { name: 'Load into the edit buffer' })).toHaveCount(0);
  const download = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Download for the Pocket Master' }).click();
  expect((await download).suggestedFilename()).toBe('pocket-master-converted-Drive_AD.prst');
  const file = parsePrstFile(await bytes(download)); // the official .prst, CRC checked
  expect(pmModels(fromHex(file.payload))).toMatchObject({ nr: 'Gate', drv: 'JP Dist', amp: 'Dark Twin' });
  expect(unit.presetWrites).toHaveLength(0);
});

mbTest('Matribox: a Pocket Master file picked in Import goes to the import dialog, converted, in one step', async ({ page, unit }) => {
  await connectMatribox(page);
  await page.getByLabel(MB_PICK).setInputFiles({ name: 'iron.json', mimeType: 'application/json', buffer: readFileSync(IRON_LEAD) });
  await expect(page.getByRole('dialog', { name: 'Convert to the Matribox II Pro' })).toHaveCount(0);
  const dialog = page.getByRole('dialog', { name: 'Import a preset file' });
  await expect(dialog.locator('.convert-notice')).toContainText('“IRON-LEAD” is a Pocket Master preset, converted for the Matribox II Pro');
  await dialog.getByRole('checkbox', { name: /Replace / }).check();
  await dialog.getByRole('button', { name: /^Import into / }).click();
  await expect(dialog.getByText(/Imported into .* as “IRON-LEAD”/)).toBeVisible();
  expect(unit.presetWrites.length).toBeGreaterThan(0); // the native import: stored in the chosen slot, after its backup
});

mbTest('Matribox: a Smart Box .prst picked in Import goes to the import dialog, converted', async ({ page }) => {
  await connectMatribox(page);
  const sb = writeSmartBoxPrst(new FakePedal({ smartBox: true }).editBuffer, 'Flicker');
  await page.getByLabel(MB_PICK).setInputFiles({ name: 'sb.prst', mimeType: 'application/octet-stream', buffer: Buffer.from(sb) });
  const dialog = page.getByRole('dialog', { name: 'Import a preset file' });
  await expect(dialog.locator('.convert-notice')).toContainText('Smart Box preset, converted for the Matribox II Pro');
  await expect(dialog.getByRole('button', { name: /^Import into / })).toBeDisabled(); // until confirmed, like a native file
});

test('Pocket Master: the loaded preset converts to a Smart Box .prst (SonicLink), nothing sent to the pedal', async ({ page, pedal }) => {
  await connect(page, pedal);
  const dialog = await convertLoaded(page, 'Smart Box');
  const download = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Download for the Smart Box' }).click();
  expect((await download).suggestedFilename()).toBe('smart-box-converted-IRON-LEAD.prst');
  const file = parseSmartBoxPrst(await bytes(download)); // checks size, magic and CRC
  expect(file.name).toBe('IRON-LEAD');
  expect(file.pedal).toBe('smart-box');
  expect(pedal.pedal.received.filter((r) => !r.startsWith('stored'))).toEqual([]);
});

mbTest('Matribox: the loaded preset converts to a Smart Box .prst', async ({ page, unit }) => {
  await connectMatribox(page);
  const dialog = await convertLoaded(page, 'Smart Box');
  const download = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Download for the Smart Box' }).click();
  expect((await download).suggestedFilename()).toBe('smart-box-converted-Drive_AD.prst');
  const file = parseSmartBoxPrst(await bytes(download));
  expect(file.name).toBe('Drive AD');
  expect(unit.presetWrites).toHaveLength(0);
});
