/**
 * The dock's MIDI tab: the connected pedal's own MIDI table, the controller setup helper and the
 * read-only monitor. Simulated pedals only; nothing in the tab sends to the pedal.
 */
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { connect, expect, openDock, test as pmTest } from './fixtures.ts';
import { connectMatribox, test as mbTest } from './matribox-fixtures.ts';

const WIDE = { width: 1440, height: 900 };
const panel = (page: Page) => page.getByRole('tabpanel', { name: 'MIDI' });
/** The table is long: it starts folded, and its heading opens it. */
const openTable = async (page: Page) => {
  await expect(panel(page).getByRole('table')).toBeHidden();
  await panel(page)
    .getByRole('heading', { name: /^MIDI reference/ })
    .click();
  await expect(panel(page).getByRole('table')).toBeVisible();
};
const row = (page: Page, cc: number) =>
  panel(page)
    .getByRole('row')
    .filter({ has: page.getByRole('cell', { name: String(cc), exact: true }) });

pmTest.use({ viewport: WIDE });
mbTest.use({ viewport: WIDE });

pmTest('Pocket Master: its own table, and four buttons set up for preset ± and FX1/FX2', async ({ page, pedal }) => {
  await connect(page, pedal);
  const sent = { writes: pedal.writes.length, controls: pedal.controls.length };
  await openDock(page, 'MIDI');
  await expect(panel(page).getByRole('heading', { name: 'MIDI reference: Pocket Master' })).toBeVisible();
  await openTable(page);
  await expect(row(page, 44)).toContainText('FX1 on/off');
  await expect(row(page, 49)).toContainText('FX2 on/off');
  await expect(row(page, 58)).toContainText('Tuner on/off');
  // The Pocket Master lists no tap tempo, and no Program Change.
  await expect(row(page, 70)).toHaveCount(0);
  await expect(panel(page)).toContainText('No Program Change is documented');
  await expect(panel(page)).toContainText('nothing documented in the manual');
  await expect(panel(page)).toContainText('out of step');
  await expect(panel(page)).not.toContainText('Recommended for on/off on the Smart Box');

  await panel(page).getByLabel('Button 1', { exact: true }).selectOption({ label: 'Preset up' });
  await panel(page).getByLabel('Button 2', { exact: true }).selectOption({ label: 'Preset down' });
  await panel(page).getByLabel('Button 3', { exact: true }).selectOption({ label: 'FX1 on/off' });
  await panel(page).getByLabel('Button 4', { exact: true }).selectOption({ label: 'FX2 on/off' });
  const outputs = panel(page).locator('.midi-out');
  await expect(outputs.nth(0)).toContainText('Each press sends CC 25 = 127 · SysEx B0 19 7F');
  await expect(outputs.nth(0)).toContainText('CC 25 = 127');
  await expect(outputs.nth(0)).toContainText('B0 19 7F');
  await expect(outputs.nth(2)).toContainText('Each press toggles CC 44 127 on, then CC 44 0 off · SysEx on B0 2C 7F / off B0 2C 00');
  // Channel 3: the bytes follow.
  await panel(page).getByLabel('Controller channel').selectOption('3');
  await expect(outputs.nth(3)).toContainText('B2 31 7F');
  // Kept per pedal across a reload.
  await page.reload();
  await connect(page, pedal);
  await openDock(page, 'MIDI');
  await expect(panel(page).getByLabel('Button 4', { exact: true })).toHaveValue('cc:49');
  // Setting a controller up never talks to the pedal.
  expect(pedal.writes.slice(sent.writes)).toEqual([]);
  expect(pedal.controls.slice(sent.controls)).toEqual([]);
});

pmTest.describe('Smart Box', () => {
  pmTest.use({ plugged: ['Smart Box'] });
  pmTest('Smart Box: its table has tap tempo and CTRL, and the CC 7 doubt', async ({ page, pedal }) => {
    await connect(page, pedal);
    await openDock(page, 'MIDI');
    await expect(panel(page).getByRole('heading', { name: 'MIDI reference: Smart Box' })).toBeVisible();
    await openTable(page);
    await expect(row(page, 70)).toContainText('Tap tempo');
    await expect(row(page, 71)).toContainText('CTRL 1: presses FS1 of the pedal');
    await expect(row(page, 71)).toContainText('Checked on a unit');
    await expect(panel(page)).toContainText('Recommended for on/off on the Smart Box: CTRL 1/2');
    await expect(panel(page)).toContainText('out of step');
    await expect(panel(page)).toContainText('short press = CC n 127');
    await expect(row(page, 7)).toContainText('also lists EXP on CC 7');
  });
});

mbTest('Matribox: its table, go to a preset with bank select and Program Change, and the monitor reads a controller', async ({ page, unit }) => {
  await connectMatribox(page);
  await openDock(page, 'MIDI');
  await expect(panel(page).getByRole('heading', { name: 'MIDI reference: Matribox II Pro' })).toBeVisible();
  await openTable(page);
  await expect(row(page, 54)).toContainText('Block 12 on/off');
  await expect(row(page, 58)).toContainText('Checked on a unit');
  await panel(page).getByLabel('Button 1', { exact: true }).selectOption({ label: 'Go to a preset' });
  await panel(page).getByLabel('Preset for button 1').selectOption({ label: '31A' });
  await expect(panel(page).locator('.midi-out').first()).toContainText('B0 00 01 · C0 00');

  // A controller plugged in: the monitor names what it sends; nothing goes to the unit.
  await page.evaluate(() => window.__midi.plug('Chocolate'));
  await panel(page).getByRole('heading', { name: 'Monitor a controller' }).click();
  await panel(page).getByRole('button', { name: 'Listen' }).click();
  await expect(panel(page).getByRole('status')).toContainText('Listening to: Chocolate');
  await page.evaluate(() => window.__midi.receive('Chocolate', [0xb0, 58, 127]));
  await expect(panel(page).getByRole('list', { name: 'Monitor a controller' })).toContainText('CC 58 = 127 → Tuner on/off');
  expect(unit.controls).toEqual([]);
});

const monitorList = (page: Page) => panel(page).getByRole('list', { name: /Monitor a controller|Monitorar um controlador/ });
const langButton = (page: Page, code: 'PT' | 'EN') => page.getByRole('button', { name: code, exact: true });

mbTest('the monitor rows follow the language of the page, PT to EN and back', async ({ page }) => {
  await connectMatribox(page);
  await langButton(page, 'PT').click();
  await openDock(page, 'MIDI');
  await page.evaluate(() => window.__midi.plug('Chocolate'));
  await panel(page).getByRole('heading', { name: 'Monitorar um controlador' }).click();
  await panel(page).getByRole('button', { name: 'Escutar' }).click();
  await page.evaluate(() => window.__midi.receive('Chocolate', [0xb0, 58, 127]));
  await expect(monitorList(page)).toContainText('Chocolate · canal 1 · CC 58 = 127 → Afinador liga/desliga');
  await langButton(page, 'EN').click();
  await expect(monitorList(page)).toContainText('Chocolate · ch 1 · CC 58 = 127 → Tuner on/off');
  await expect(monitorList(page)).not.toContainText('canal');
  await page.evaluate(() => window.__midi.receive('Chocolate', [0xb0, 99, 1]));
  await langButton(page, 'PT').click();
  await expect(monitorList(page)).toContainText('CC 58 = 127 → Afinador liga/desliga');
  await expect(monitorList(page)).toContainText('CC 99 = 1 → fora da lista desta pedaleira');
});

pmTest.describe('phone', () => {
  pmTest.use({ viewport: { width: 390, height: 844 } });
  pmTest('at phone width the MIDI panel fits without sideways scroll and has no WCAG A/AA violations', async ({ page, pedal }) => {
    await connect(page, pedal);
    await openDock(page, 'MIDI');
    const setup = page.getByRole('region', { name: 'Set up my controller' });
    await setup.getByLabel('Button 1', { exact: true }).selectOption({ label: 'FX1 on/off' });
    await setup.getByLabel('Button 1', { exact: true }).scrollIntoViewIfNeeded();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const found = await new AxeBuilder({ page }).include('.midi').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(found.violations.map((v) => v.id)).toEqual([]);
  });
});
