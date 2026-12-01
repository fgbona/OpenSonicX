import type { Page } from '@playwright/test';
import { buildFrame, decodePreset } from '@pocket-master/core';
import { expect, loadedPreset, test } from './fixtures.ts';
import type { SysexPedal } from './sysex-pedal.ts';

/** A Smart Box plugged in (firmware V1.0.6 shape): live edits and preset loads, the rest blocked. */
test.use({ plugged: ['Smart Box'] });

const BLOCKED = 'Smart Box: live edits enabled for testing; save and the rest still blocked.';
const EDIT_BUFFER = 0x41;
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

test('a Smart Box is found by its port name; the notice says live edits are enabled and the rest blocked', async ({ page, pedal }) => {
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

test('save, copy, import, tuner, organize, chain order, volume and the unconfirmed switches stay disabled with the reason', async ({ page, pedal }) => {
  await open(page, pedal);
  for (const name of ['Save…', 'Copy…', 'Tuner']) {
    const button = page.getByRole('button', { name, exact: true });
    await expect(button).toBeDisabled();
    await expect(button).toHaveAttribute('title', BLOCKED);
  }
  await expect(page.getByRole('button', { name: 'Organize…' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Read', exact: true })).toBeEnabled();
  await expect(page.getByRole('slider', { name: 'Volume' })).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByRole('button', { name: /^Move .* earlier$/ })).toHaveCount(0);
  // The simulated preset's DLY is Flash: its Sync and Trail are not confirmed on the unit.
  await page.getByRole('button', { name: /^Edit DLY:/ }).click();
  const sync = page.locator('section.block-dly').getByRole('switch', { name: 'Sync' });
  await expect(sync).toBeDisabled();
  await expect(sync).toHaveAttribute('title', /not confirmed on the unit/);
  expect(pedal.writes).toEqual([]);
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
