/**
 * The Preset settings sheet against the simulated Matribox (never a real unit): CTRL and preset CTRL
 * tiles, footswitch tap / hold / pairs and Reset, each a live write the fake unit applies and the
 * editor reads back. Pictures of every tab, desktop and phone width, go to test-results.
 */
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { MB_PRESET_CTRL, mbAssignCtrl, mbAssignments, mbSetComboFunction, mbSetFootswitchFunction, parseMbPreset, toHex } from '@pocket-master/core';
import { connectMatribox, expect, openDock, openPresetSettings, settled, test } from './matribox-fixtures.ts';

const assigned = (unit: { editBuffer: Uint8Array }) => mbAssignments(parseMbPreset(unit.editBuffer));
const hex = (frame: Uint8Array) => toHex(frame).replaceAll(' ', '').toLowerCase();
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const TABS = ['CTRL', 'EXP 1 · mode A', 'EXP 1 · mode B', 'EXP 2', 'Quick knobs', 'Footswitches'] as const;
const SHOTS = 'test-results/preset-settings';

test('the header opens the sheet; the Controls tab keeps the tempo row and a button to it', async ({ page }) => {
  await connectMatribox(page);
  const settings = await openPresetSettings(page);
  await expect(settings.getByRole('tab')).toHaveText([...TABS]);
  await expect(settings.getByText('kept only when you save the preset')).toBeVisible();
  // Arrow keys move between the tabs.
  await settings.getByRole('tab', { name: 'CTRL', exact: true }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(settings.getByRole('tab', { name: 'EXP 1 · mode A' })).toBeFocused();
  await expect(settings.getByRole('tab', { name: 'EXP 1 · mode A' })).toHaveAttribute('aria-selected', 'true');
  // Each pedal mode says when it is active: A by just moving the pedal, B through the toe switch.
  await expect(settings.getByText('just rock it from heel to toe')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(settings.getByText('press the toe switch')).toBeVisible();
  await page.keyboard.press('End');
  await expect(settings.getByRole('tab', { name: 'Footswitches' })).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Escape');
  await expect(settings).toBeHidden();
  // The Controls tab keeps only what is not per preset: the dialog opens from the preset header alone.
  await openDock(page, 'Controls');
  await expect(page.getByRole('region', { name: 'Tempo' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Preset settings…' })).toHaveCount(1);
});

test('a CTRL checkbox and the preset CTRL reach the unit as 01 00 08 01 writes and read back', async ({ page, unit }) => {
  await connectMatribox(page);
  await settled(unit);
  const settings = await openPresetSettings(page);
  await settings.getByRole('radio', { name: 'CTRL 2' }).check();
  const rvb = settings.getByRole('checkbox', { name: 'CTRL 2 switches 5. RVB' });
  const was = await rvb.isChecked();
  await rvb.press('Space'); // keyboard: a native checkbox
  await expect(rvb).toBeChecked({ checked: !was });
  const slot = parseMbPreset(unit.editBuffer).chain[4]?.slot as number;
  expect(unit.received).toContain(hex(mbAssignCtrl(1, slot, !was)));
  expect(assigned(unit).ctrl[1]?.includes(slot)).toBe(!was);

  await settings.getByRole('radio', { name: 'Preset CTRL' }).check();
  await expect(settings.getByText('pressing the footswitch of the active preset again')).toBeVisible();
  const dyn = settings.getByRole('checkbox', { name: 'Preset CTRL switches 1. DYN' });
  const dynSlot = parseMbPreset(unit.editBuffer).chain[0]?.slot as number;
  const before = assigned(unit).presetCtrl.includes(dynSlot);
  await dyn.click();
  await expect(dyn).toBeChecked({ checked: !before });
  expect(unit.received).toContain(hex(mbAssignCtrl(MB_PRESET_CTRL, dynSlot, !before)));
  expect(assigned(unit).presetCtrl.includes(dynSlot)).toBe(!before);
});

test('footswitch tap, hold, a pair and Reset reach the unit and read back', async ({ page, unit }) => {
  await connectMatribox(page);
  await settled(unit);
  const settings = await openPresetSettings(page, 'Footswitches');
  await settings.getByRole('combobox', { name: 'Footswitch B hold' }).selectOption({ label: 'Tap tempo' });
  await expect.poll(() => assigned(unit).footswitches[1]?.hold).toBe(8);
  expect(unit.received).toContain(hex(mbSetFootswitchFunction(1, 8, true)));
  await expect(settings.getByRole('combobox', { name: 'Footswitch B hold' })).toHaveValue('8');
  // A live edit: unsaved until the preset is saved.
  await expect(page.getByText('Edited · not stored in 17C')).toBeVisible();

  const pair = settings.getByRole('combobox', { name: 'Footswitches B+C pressed together' });
  await expect(pair.getByRole('option')).toHaveText(['None', 'Tuner', 'Looper', 'Footswitch mode']);
  await pair.selectOption({ label: 'Footswitch mode' });
  await expect.poll(() => assigned(unit).combos).toEqual([7, 23, 5]);
  expect(unit.received).toContain(hex(mbSetComboFunction(1, 23)));
  await expect(pair).toHaveValue('23');

  await settings.getByRole('combobox', { name: 'Footswitch A tap' }).selectOption({ label: 'Looper' });
  await expect.poll(() => assigned(unit).footswitches[0]?.press).toBe(5);
  await settings.getByRole('button', { name: 'Reset' }).click();
  await expect.poll(() => assigned(unit).combos).toEqual([7, 0, 5]);
  expect(assigned(unit).footswitches).toEqual([1, 2, 3, 4].map((press) => ({ press, hold: 0 })));
  await expect(settings.getByRole('combobox', { name: 'Footswitch A tap' })).toHaveValue('1');
  await expect(pair).toHaveValue('0');
  // Back to what 17C stores: the sync chip says so again.
  await settings.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText('In sync with the pedal')).toBeVisible();
});

for (const theme of ['dark', 'light'] as const) {
  test(`every tab has no WCAG A/AA violations (${theme} theme), pictures at desktop width`, async ({ page, unit }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1280, height: 900 });
    await connectMatribox(page);
    await settled(unit);
    if (theme === 'light') await page.getByRole('button', { name: 'Switch to light theme' }).click();
    const settings = await openPresetSettings(page);
    for (const [i, tab] of TABS.entries()) {
      await settings.getByRole('tab', { name: tab, exact: true }).click();
      const found = (await new AxeBuilder({ page }).include('dialog[open]').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations;
      expect(found.map((v) => `${tab} ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
      await page.screenshot({ path: `${SHOTS}/desktop-${theme}-${i + 1}.png` });
    }
  });
}

test('at phone width (390 px) no tab scrolls sideways; pictures of each', async ({ page, unit }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await connectMatribox(page);
  await settled(unit);
  const settings = await openPresetSettings(page);
  for (const [i, tab] of TABS.entries()) {
    await settings.getByRole('tab', { name: tab, exact: true }).click();
    expect(await sideways(page), tab).toBeLessThanOrEqual(0);
    const box = (await settings.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, tab).toBeLessThanOrEqual(390);
    const inside = await settings.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(inside, tab).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `${SHOTS}/phone-dark-${i + 1}.png` });
  }
});
