import { mbAssignments, mbSyncMs, parseMbPreset, wrapMbMessage } from '@pocket-master/core';
import { replyFrames } from '../../../packages/core/test/fake-matribox.ts';
import type { Page } from '@playwright/test';
import { connectMatribox, expect, MODELS, optionName, settled, test } from './matribox-fixtures.ts';

const fromUnit = (page: Page, frame: Uint8Array) => page.evaluate((bytes) => window.__midi.receive('Matribox II PRO', bytes), Array.from(frame));

/** Warm Analog (DLY 0x0b000001): Time is widget id 1, Sync id 3. The value the unit holds, by widget id. */
const stored = (unit: { editBuffer: Uint8Array }, id: number) => {
  const chain = parseMbPreset(unit.editBuffer).chain;
  return chain[chain.length - 1]!.values[id]!;
};

test('a delay with Sync on shows its tempo division and ms, follows the tempo, writes the index; Sync off brings the ms knob back', async ({ page, unit }) => {
  await connectMatribox(page);
  await page.getByRole('button', { name: 'Add a block…' }).click();
  await page.getByRole('listbox', { name: 'Add a block: type' }).getByRole('option', { name: 'DLY' }).click();
  await page
    .getByRole('listbox', { name: 'Add a block: DLY model' })
    .getByRole('option', { name: optionName(MODELS.echo) })
    .click();
  const echo = page.getByRole('region', { name: '7. DLY block' });
  const bpm = mbAssignments(parseMbPreset(unit.editBuffer)).tempo;

  // The simulated unit adds a block with zeroed values: set the Time the real unit's default would be (a knob turned on the unit).
  const slot = parseMbPreset(unit.editBuffer).chain.at(-1)!.slot;
  await fromUnit(page, unit.onUnit([0x01, 0x00, 0x05, 0x01, slot, 0, 0, 0, 1, 0, 0, 0, ...new Uint8Array(Float32Array.of(500).buffer)]));

  // Sync off: the ms knob, "500 ms".
  await expect(echo.getByRole('slider', { name: 'Time' })).toBeVisible();
  await expect(echo.getByRole('slider', { name: 'Time' })).toHaveAttribute('aria-valuetext', '500 ms');

  // Sync on: the unit sets 1/4 (index 4) and the editor shows what the unit holds.
  await echo.getByRole('switch', { name: 'Sync' }).click();
  const division = echo.getByRole('combobox', { name: 'Time, tempo division' });
  await expect(division).toBeVisible();
  await expect(echo.getByRole('slider', { name: 'Time' })).toHaveCount(0);
  await expect(division.locator('option:checked')).toHaveText(`1/4 · ${mbSyncMs(4, bpm)} ms`);
  await settled(unit);
  expect(stored(unit, 1)).toBe(4);
  expect(stored(unit, 3)).toBe(1);

  // A tempo notice (04 00 05 01 + u32 BPM) changes the ms, not the Time value the unit holds.
  await fromUnit(page, replyFrames(wrapMbMessage(1, 0x10, [0x04, 0x00, 0x05, 0x01, 0x2c, 0x01, 0, 0]))[0] as Uint8Array);
  await expect(division.locator('option:checked')).toHaveText('1/4 · 200 ms');
  expect(stored(unit, 1)).toBe(4);

  // Picking a division writes its index: 1/8D is index 8, 150 ms at 300 BPM.
  await division.selectOption({ label: '1/8D · 150 ms' });
  await expect(division.locator('option:checked')).toHaveText('1/8D · 150 ms');
  await settled(unit);
  expect(stored(unit, 1)).toBe(8);

  // Sync off: the unit restores the catalog default (500 ms) and the knob is back.
  await echo.getByRole('switch', { name: 'Sync' }).click();
  await expect(echo.getByRole('slider', { name: 'Time' })).toBeVisible();
  await expect(echo.getByRole('slider', { name: 'Time' })).toHaveAttribute('aria-valuetext', '500 ms');
  await settled(unit);
  expect(stored(unit, 1)).toBe(500);
});
