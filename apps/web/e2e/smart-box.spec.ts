import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { applyEdit, buildFrame, decodePreset, encodePreset, findModel, fromHex, presetFile, smartBoxCatalog } from '@pocket-master/core';
import { expect, loadedPreset, test } from './fixtures.ts';
import type { SysexPedal } from './sysex-pedal.ts';

/** A Smart Box plugged in (firmware V1.0.6 shape): live edits, chain, volume, loads, save, copy, Organize, import; the rest blocked. */
test.use({ plugged: ['Smart Box'] });

const BLOCKED = 'Smart Box: live edits, save, rename, copy, chain order, volume, Organize and import enabled for testing; settings, tuner, IR and capture slots and the rest still blocked.';
const EDIT_BUFFER = 0x41;
const NAMES = 0x40;
const STORED = 0x4f;
const PICK = 'Choose a Pocket Master preset file (.json or .prst)';
const TWD_P_1X10 = 0x0a000002;
/** The IRON-LEAD fixture (a Pocket Master preset) with its IR set to TWD-P 1x10, which the Smart Box lacks. */
function twdPFile() {
  const json = JSON.parse(readFileSync(new URL('../../../packages/core/test/fixtures/preset-files/v1-iron-lead.json', import.meta.url), 'utf8'));
  const preset = applyEdit(decodePreset(fromHex(json.payload)), { kind: 'model', module: 4, code: TWD_P_1X10 });
  return { name: 'twd-lead.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(presetFile(encodePreset(preset), 'TWD LEAD'))) };
}
const storedBackups = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('pocket-master-editor.backups.v1') ?? '[]') as { kind: string; slots: { label: string; pedal?: string }[] }[]);
/** The saves the unit received, as "index name". */
const saves = (pedal: SysexPedal) => pedal.pedal.received.filter((r) => r.startsWith('save ')).map((r) => r.slice(5));
const amp = (page: Page) => page.locator('section.block-amp');
const fromUnit = (page: Page, payload: number[]) => page.evaluate((bytes) => window.__midi.receive('Smart Box', bytes), Array.from(buildFrame(payload)));
const f32 = (v: number) => Array.from(new Uint8Array(Float32Array.of(v).buffer));
/** What the simulated unit holds now, decoded. */
const onUnit = (pedal: SysexPedal) => decodePreset(pedal.pedal.editBuffer, 'smart-box');
const ampOnUnit = (pedal: SysexPedal) => onUnit(pedal).chain.find((b) => b.key === 'amp')!;
/** Edit-buffer reads after the first `since`: the read-back of an edit. */
const readBacks = (pedal: SysexPedal, since: number) => pedal.reads.slice(since).filter((k) => k === EDIT_BUFFER).length;

async function open(page: Page, pedal: SysexPedal) {
  await page.goto('/');
  await expect(loadedPreset(page, pedal)).toBeVisible();
}

test('a Smart Box is found by its port name; the notice says what is enabled and what is still blocked', async ({ page, pedal }) => {
  await open(page, pedal);
  await expect(page.locator('.brand-pedal')).toContainText('Smart Box');
  await expect(page.getByRole('status').filter({ hasText: BLOCKED }).first()).toBeVisible();
  await expect(page.getByText(/the editor was tested on/)).toHaveCount(0);
  expect(pedal.writes).toEqual([]);
});

test('the preset list, the chain and a Smart Box-only model are read', async ({ page, pedal }) => {
  await open(page, pedal);
  await expect(page.getByRole('button', { name: new RegExp(pedal.pedal.names[0]!) }).first()).toBeVisible();
  await expect(amp(page).getByText('Supero 2 OD')).toBeVisible();
  await expect(amp(page).getByRole('slider', { name: /gain1/i })).toBeVisible();
  await expect(page.getByText('Flash').first()).toBeVisible();
});

test('the editor follows the unit: a knob and a preset switch made on it', async ({ page, pedal }) => {
  await open(page, pedal);
  await fromUnit(page, [0x12, 0x48, 3, 0, 0, 0, 0, 0, 0, 0, ...f32(77)]);
  await expect(amp(page).getByRole('slider', { name: /gain1/i })).toHaveAttribute('aria-valuenow', '77');
  pedal.pedal.current = 3;
  pedal.pedal.editBuffer = pedal.pedal.slots[3]!.slice();
  await fromUnit(page, [0x12, 0x43, 3, 0, 0, 0]);
  await expect(page.getByRole('heading', { name: new RegExp(`P04\\s*${pedal.pedal.names[3]}`) })).toBeVisible();
  expect(pedal.writes).toEqual([]);
});

test('a knob turn is sent and read back', async ({ page, pedal }) => {
  await open(page, pedal);
  const gain = amp(page).getByRole('slider', { name: /gain1/i });
  const before = Number(await gain.getAttribute('aria-valuenow'));
  const reads = pedal.reads.length;
  await gain.focus();
  await page.keyboard.press('ArrowUp');
  await expect(gain).toHaveAttribute('aria-valuenow', String(before + 1));
  await expect.poll(() => readBacks(pedal, reads)).toBeGreaterThan(0);
  expect(ampOnUnit(pedal).params.find((p) => p.alg === 0)?.value).toBe(before + 1);
  await expect(page.locator('p.alert')).toHaveCount(0);
});

test('a block switched off is sent and read back', async ({ page, pedal }) => {
  await open(page, pedal);
  const reads = pedal.reads.length;
  await amp(page).getByRole('switch', { name: 'AMP on' }).click();
  await expect(amp(page).getByRole('switch', { name: 'AMP off' })).toHaveAttribute('aria-checked', 'false');
  await expect.poll(() => readBacks(pedal, reads)).toBeGreaterThan(0);
  expect(ampOnUnit(pedal).on).toBe(false);
  await expect(page.locator('p.alert')).toHaveCount(0);
});

test('a model swap is sent and read back', async ({ page, pedal }) => {
  await open(page, pedal);
  const reads = pedal.reads.length;
  await amp(page).locator('.picker-button').click();
  await page.getByRole('option', { name: /^Brit 800\b/ }).click();
  await expect(amp(page).getByText('Brit 800')).toBeVisible();
  await expect.poll(() => readBacks(pedal, reads)).toBeGreaterThan(0);
  expect(ampOnUnit(pedal).model).toBe('Brit 800');
  await expect(page.locator('p.alert')).toHaveCount(0);
  // Undo sends only allowed writes (the model back, then its parameters), read back too.
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(amp(page).getByText('Supero 2 OD')).toBeVisible();
  await expect.poll(() => ampOnUnit(pedal).model).toBe('Supero 2 OD');
});

test('a preset is selected after the discard question and checked against the unit', async ({ page, pedal }) => {
  await open(page, pedal);
  await amp(page).getByRole('switch', { name: 'AMP on' }).click();
  await page.getByRole('button', { name: /Load P10/ }).click();
  await page.getByRole('dialog', { name: 'Discard the changes?' }).getByRole('button', { name: 'Discard and load' }).click();
  await expect(page.getByRole('heading', { name: new RegExp(`P10\\s*${pedal.pedal.names[9]}`) })).toBeVisible();
  expect(pedal.pedal.current).toBe(9);
  expect(pedal.reads).toContain(0x4f); // the stored P10, compared with the loaded edit buffer
  await expect(page.locator('p.alert')).toHaveCount(0);
});

test('a write the unit did not take is named, and the screen shows what the unit holds', async ({ page, pedal }) => {
  await open(page, pedal);
  pedal.pedal.options.ignores = 0x48; // the unit acknowledges knob writes but keeps its value
  const gain = amp(page).getByRole('slider', { name: /gain1/i });
  const before = await gain.getAttribute('aria-valuenow');
  await gain.focus();
  await page.keyboard.press('ArrowUp');
  await expect(page.locator('p.alert').first()).toContainText('Smart Box: the unit did not take AMP Gain1.');
  await expect(gain).toHaveAttribute('aria-valuenow', before!);
  // Sent once, never again on its own.
  expect(pedal.writes).toHaveLength(1);
});

test('a preset load that lands elsewhere is named', async ({ page, pedal }) => {
  await open(page, pedal);
  pedal.pedal.options.wrongSelect = true; // loads P11 instead of P10
  await page.getByRole('button', { name: /Load P10/ }).click();
  await expect(page.locator('p.alert').first()).toContainText('Smart Box: the unit did not load P10 (it is on P11).');
  expect(pedal.writes).toHaveLength(1);
});

test('the tuner, the settings and the unconfirmed switches stay disabled with the reason', async ({ page, pedal }) => {
  await open(page, pedal);
  const tuner = page.getByRole('button', { name: 'Tuner', exact: true });
  await expect(tuner).toBeDisabled();
  await expect(tuner).toHaveAttribute('title', BLOCKED);
  for (const name of ['Save…', 'Copy…', 'Organize…']) await expect(page.getByRole('button', { name, exact: true })).toBeEnabled();
  await expect(page.getByRole('slider', { name: 'Volume' })).not.toHaveAttribute('aria-disabled', 'true');
  // The simulated preset's DLY is Flash: its Sync and Trail are not confirmed on the unit.
  await page.getByRole('button', { name: /^Edit DLY:/ }).click();
  const sync = page.locator('section.block-dly').getByRole('switch', { name: 'Sync' });
  await expect(sync).toBeDisabled();
  await expect(sync).toHaveAttribute('title', /not confirmed on the unit/);
  expect(pedal.writes).toEqual([]);
});

test('a save backs the target up first, writes it and reads the names and the stored slot back', async ({ page, pedal }) => {
  await open(page, pedal);
  await amp(page).getByRole('switch', { name: 'AMP on' }).click();
  await page.getByRole('button', { name: 'Save…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Save to a preset slot' });
  await expect(dialog.getByLabel('Slot').locator('option')).toHaveCount(50); // P01..P50: no factory slot
  await dialog.getByLabel('Slot').selectOption('47');
  await dialog.getByLabel('Name').fill('SB SCRATCH');
  const reads = pedal.reads.length;
  await dialog.getByRole('button', { name: 'Save to P48' }).click();
  await expect(page.getByText('Saved to P48 as “SB SCRATCH” and checked on the pedal.')).toBeVisible();
  expect(pedal.pedal.names[47]).toBe('SB SCRATCH');
  expect(decodePreset(pedal.pedal.slots[47]!, 'smart-box').chain.find((b) => b.key === 'amp')!.on).toBe(false);
  // The backup reads the stored slot (12 4F); after the save the names (12 40), the loaded slot (12 41) and the stored slot again.
  const after = pedal.reads.slice(reads);
  expect(after.filter((k) => k === STORED).length).toBeGreaterThanOrEqual(2);
  expect(after.lastIndexOf(STORED)).toBeGreaterThan(after.lastIndexOf(EDIT_BUFFER));
  expect(after.lastIndexOf(NAMES)).toBeGreaterThan(after.indexOf(STORED));
  const backups = await storedBackups(page);
  expect(backups[0]?.slots.map((x) => [x.label, x.pedal])).toEqual([['P48', 'smart-box']]);
  expect(saves(pedal)).toEqual(['47 SB SCRATCH']);
});

test('a rename is a save of the loaded slot under a new name, read back from the names', async ({ page, pedal }) => {
  await open(page, pedal);
  await page.getByRole('button', { name: 'Save…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Save to a preset slot' });
  await dialog.getByLabel('Name').fill('RENAMED');
  await dialog.getByRole('button', { name: 'Save to P09' }).click();
  await expect(page.getByText('Saved to P09 as “RENAMED” and checked on the pedal.')).toBeVisible();
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('heading', { name: /P09\s*RENAMED/ })).toBeVisible();
});

test('a copy backs the destination up first, then reads both slots back', async ({ page, pedal }) => {
  await open(page, pedal);
  await page.getByRole('button', { name: 'Copy…' }).click();
  const copy = page.getByRole('dialog', { name: 'Copy a preset' });
  await expect(copy.getByLabel('Over').locator('option')).toHaveCount(50); // no factory destination
  await copy.getByLabel('Over').selectOption('48');
  await copy.getByRole('button', { name: 'Copy to P49' }).click();
  await expect(copy.getByText(/P49 now holds P09 .*, checked on the pedal\./)).toBeVisible();
  expect(Array.from(pedal.pedal.slots[48]!)).toEqual(Array.from(pedal.pedal.slots[8]!));
  const backups = await storedBackups(page);
  expect(backups[0]?.slots.map((x) => [x.label, x.pedal])).toEqual([['P49', 'smart-box']]);
});

test('the chain order moves with the arrows and is read back', async ({ page, pedal }) => {
  await open(page, pedal);
  const before = onUnit(pedal).chain.map((b) => b.label);
  const reads = pedal.reads.length;
  await page.getByRole('button', { name: 'Move FX2 earlier' }).click();
  await expect.poll(() => readBacks(pedal, reads)).toBeGreaterThan(0);
  expect(onUnit(pedal).chain.map((b) => b.label)).not.toEqual(before);
  await expect(page.locator('p.alert')).toHaveCount(0);
});

test('the preset volume is sent and read back', async ({ page, pedal }) => {
  await open(page, pedal);
  const volume = page.getByRole('slider', { name: 'Volume' });
  const before = Number(await volume.getAttribute('aria-valuenow'));
  const reads = pedal.reads.length;
  await volume.focus();
  await page.keyboard.press('ArrowUp');
  await expect.poll(() => readBacks(pedal, reads)).toBeGreaterThan(0);
  expect(onUnit(pedal).volume).toBe(before + 1);
  await expect(page.locator('p.alert')).toHaveCount(0);
});

test('Organize swaps two slots, each backed up first and read back', async ({ page, pedal }) => {
  test.slow();
  await open(page, pedal);
  const before = pedal.pedal.slots.map((x) => x.slice());
  await page.getByRole('button', { name: 'Organize…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Organize presets' });
  await dialog.getByRole('button', { name: /^Swap P48 .* with another slot$/ }).click();
  await dialog.getByRole('button', { name: /^Swap P48 with P49 / }).click();
  await dialog.getByRole('button', { name: 'Apply…' }).click();
  await dialog.getByRole('button', { name: 'Write 2 slots' }).click();
  await expect(dialog.getByText('Done: 2 slots written.', { exact: false })).toBeVisible({ timeout: 30_000 });
  expect(pedal.pedal.slots[47]).toEqual(before[48]);
  expect(pedal.pedal.slots[48]).toEqual(before[47]);
  const backups = await storedBackups(page);
  expect(backups[0]?.slots.map((x) => [x.label, x.pedal])).toEqual([
    ['P48', 'smart-box'],
    ['P49', 'smart-box'],
  ]);
});

test('a Pocket Master file goes through the conversion: TWD-P 1x10 is mapped, never sent, then saved to a slot', async ({ page, pedal }) => {
  await open(page, pedal);
  await page.getByLabel(PICK).setInputFiles(twdPFile());
  const dialog = page.getByRole('dialog', { name: 'Convert to the Smart Box' });
  await expect(dialog.getByRole('listitem').filter({ hasText: /^IR TWD-P 1x10/ })).toBeVisible();
  await dialog.getByRole('button', { name: 'Load into the edit buffer' }).click();
  await expect(dialog.getByRole('status')).toHaveText('Loaded into the Smart Box’s edit buffer, not saved: save it as usual to keep it.');
  const ir = onUnit(pedal).chain.find((b) => b.key === 'ir')!;
  expect(ir.code).not.toBe(TWD_P_1X10);
  expect(findModel('ir', ir.code, smartBoxCatalog)?.code).toBe(ir.code);
  // Every model frame sent names a Smart Box model: TWD-P 1x10 never went out.
  expect(pedal.writes.filter((w) => w.includes(' 11 47 ')).some((w) => w.includes('02 00 00 0A'))).toBe(false);
  await dialog.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: 'Save…' }).click();
  const save = page.getByRole('dialog', { name: 'Save to a preset slot' });
  await save.getByLabel('Slot').selectOption('49');
  await save.getByLabel('Name').fill('TWD LEAD');
  await save.getByRole('button', { name: 'Save to P50' }).click();
  await expect(page.getByText('Saved to P50 as “TWD LEAD” and checked on the pedal.')).toBeVisible();
  expect(decodePreset(pedal.pedal.slots[49]!, 'smart-box').chain.find((b) => b.key === 'ir')!.code).toBe(ir.code);
});

test('a save the unit did not store as edited is named, in English', async ({ page, pedal }) => {
  await open(page, pedal);
  pedal.pedal.options.saveCorrupts = true;
  await page.getByRole('button', { name: 'Save…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Save to a preset slot' });
  await dialog.getByLabel('Slot').selectOption('49');
  await dialog.getByLabel('Name').fill('SB SCRATCH');
  await dialog.getByRole('button', { name: 'Save to P50' }).click();
  await expect(page.getByText('Saved, but P50 differs from what was edited. The screen shows what the pedal holds now.').first()).toBeVisible();
  expect(saves(pedal)).toEqual(['49 SB SCRATCH']); // sent once, never again
});

test.describe('in Portuguese', () => {
  test.use({ locale: 'pt-BR' });
  test('a save the unit did not store as edited is named', async ({ page, pedal }) => {
    await open(page, pedal);
    pedal.pedal.options.saveCorrupts = true;
    await page.getByRole('button', { name: 'Salvar…' }).click();
    const dialog = page.getByRole('dialog', { name: 'Salvar em um slot' });
    await dialog.getByLabel('Slot').selectOption('49');
    await dialog.getByLabel('Nome').fill('SB SCRATCH');
    await dialog.getByRole('button', { name: 'Salvar em P50' }).click();
    await expect(page.getByText('Gravado, mas o P50 difere do que foi editado. A tela mostra o que a pedaleira tem agora.').first()).toBeVisible();
  });
});

test('the loaded preset converts from the Smart Box to the Pocket Master, download only', async ({ page, pedal }) => {
  await open(page, pedal);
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
