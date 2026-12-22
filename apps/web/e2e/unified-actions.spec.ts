/**
 * The same action layout on every pedal: the header's actions and the dock's tabs are the same, in
 * the same order, on the Pocket Master and the Matribox II Pro (an action a pedal lacks stays in
 * its place, disabled, and says why). Simulated pedals only.
 */
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { parseMbPreset, toHex } from '@pocket-master/core';
import { connect, expect, openDock, openMore, test as pmTest } from './fixtures.ts';
import { blockPanel, connectMatribox, test as mbTest, turnKnob } from './matribox-fixtures.ts';

/** The preset actions, in order; the first five stay in the row, the rest fold on a phone and on the workstation shell. */
const ACTIONS = ['Undo', 'Redo', 'Read', 'Revert', 'Save…', 'Copy…', 'Export preset', 'Import preset…', 'Convert preset to…', 'Tuner', 'Global options'];
const ALWAYS = ACTIONS.slice(0, 5);
const TABS = ['Clones & IRs', 'Controls', 'MIDI', 'AI', 'Backups', 'Global & EQ'];
const KEPT = [2, 3, 4, 5, 7, 9];
const kept = (data: Uint8Array) =>
  parseMbPreset(data)
    .sections.filter((s) => KEPT.includes(s.id))
    .map((s) => toHex(s.body));

/** The dock's tabs show from 1280 x 800 up; below that every panel is stacked on the page. */
const WIDE = { width: 1440, height: 900 };
const NARROW = { width: 390, height: 844 };

const group = (page: Page) => page.getByRole('group', { name: 'Preset actions' });
/** The accessible names of the visible buttons of the preset actions, in DOM order. */
const names = (page: Page) =>
  group(page)
    .getByRole('button')
    .evaluateAll((els) => els.map((e) => (e.getAttribute('aria-label') ?? e.textContent ?? '').replace('▾', '').trim()));
const tabs = (page: Page) =>
  page
    .locator('.ws-dock-tabs')
    .getByRole('tab')
    .evaluateAll((els) => els.map((e) => (e.textContent ?? '').trim()));

pmTest.use({ viewport: WIDE });
mbTest.use({ viewport: WIDE });

pmTest('Pocket Master: the header actions and the dock tabs are in the shared order', async ({ page, pedal }) => {
  await connect(page, pedal);
  expect(await names(page)).toEqual([...ALWAYS, 'More actions']);
  await openMore(page);
  expect(await names(page)).toEqual([...ALWAYS, 'More actions', ...ACTIONS.slice(5)]);
  expect(await tabs(page)).toEqual(TABS);
  // Controls has nothing here: it keeps its place, disabled, and says why.
  const controls = page.locator('.ws-dock-tabs').getByRole('tab', { name: 'Controls' });
  await expect(controls).toBeDisabled();
  await expect(controls).toHaveAttribute('title', /Pocket Master has nothing to set here.*Smart Box/);
});

mbTest('Matribox: the header actions and the dock tabs are in the shared order', async ({ page }) => {
  await connectMatribox(page);
  expect(await names(page)).toEqual([...ALWAYS, 'More actions']);
  await openMore(page);
  expect(await names(page)).toEqual([...ALWAYS, 'More actions', ...ACTIONS.slice(5)]);
  expect(await tabs(page)).toEqual(TABS.map((name) => (name === 'Controls' ? 'Practice' : name)));
  await expect(page.locator('.ws-dock-tabs').getByRole('tab', { name: 'Practice' })).toBeEnabled();
  // Every action is real on the Matribox: none is left disabled by the pedal.
  for (const name of ['Revert', 'Copy…', 'Tuner']) await expect(group(page).getByRole('button', { name, exact: true })).toBeEnabled({ enabled: name !== 'Revert' });
});

pmTest.describe('narrow', () => {
  pmTest.use({ viewport: NARROW });
  pmTest('Pocket Master: everything after Save… folds into one More actions menu', async ({ page, pedal }) => {
    await connect(page, pedal);
    expect(await names(page)).toEqual([...ALWAYS, 'More actions']);
    await group(page).getByRole('button', { name: 'More actions' }).click();
    expect(await names(page)).toEqual([...ALWAYS, 'More actions', ...ACTIONS.slice(5)]);
  });
});

mbTest.describe('narrow', () => {
  mbTest.use({ viewport: NARROW });
  mbTest('Matribox: everything after Save… folds into one More actions menu', async ({ page }) => {
    await connectMatribox(page);
    expect(await names(page)).toEqual([...ALWAYS, 'More actions']);
    await group(page).getByRole('button', { name: 'More actions' }).click();
    expect(await names(page)).toEqual([...ALWAYS, 'More actions', ...ACTIONS.slice(5)]);
  });
});

const targets = (page: Page) => page.locator('.act-convert-list').getByRole('button').allTextContents();

pmTest('Pocket Master: Convert preset to… lists every other pedal and opens that conversion', async ({ page, pedal }) => {
  await connect(page, pedal);
  await openMore(page);
  await group(page).getByRole('button', { name: 'Convert preset to…' }).click();
  expect(await targets(page)).toEqual(['Matribox II Pro', 'Smart Box']);
  await page.locator('.act-convert-list').getByRole('button', { name: 'Matribox II Pro' }).click();
  await expect(page.getByRole('dialog', { name: 'Convert to the Matribox II Pro' })).toBeVisible();
});

mbTest('Matribox: Convert preset to… lists every other pedal and opens that conversion', async ({ page }) => {
  await connectMatribox(page);
  await openMore(page);
  await group(page).getByRole('button', { name: 'Convert preset to…' }).click();
  expect(await targets(page)).toEqual(['Pocket Master', 'Smart Box']);
  await page.locator('.act-convert-list').getByRole('button', { name: 'Pocket Master' }).click();
  await expect(page.getByRole('dialog', { name: 'Convert to the Pocket Master' })).toBeVisible();
});

mbTest('Matribox: Revert discards unsaved edits by loading the slot again', async ({ page, unit }) => {
  await connectMatribox(page);
  const revert = group(page).getByRole('button', { name: 'Revert', exact: true });
  await expect(revert).toBeDisabled();
  await expect(revert).toHaveAttribute('title', 'Nothing to revert: the preset has no unsaved edits.');
  await turnKnob((await blockPanel(page, 2, 'DRV')).getByRole('slider', { name: 'Gain' }), 16);
  await expect(revert).toBeEnabled();
  const stored = kept(unit.stored(66)!);
  expect(kept(unit.editBuffer)).not.toEqual(stored);
  await revert.click();
  await expect(revert).toBeDisabled();
  expect(kept(unit.editBuffer)).toEqual(stored);
  expect(unit.current).toBe(66);
  expect(unit.presetWrites).toHaveLength(0); // nothing was stored: the slot was only loaded again
});

mbTest('Matribox: Tuner in the header sends the tuner Control Change, and the button follows it', async ({ page, unit }) => {
  await connectMatribox(page);
  const tuner = group(page).getByRole('button', { name: 'Tuner', exact: true });
  const more = group(page).getByRole('button', { name: 'More actions' });
  await openMore(page);
  await expect(tuner).toHaveAttribute('aria-pressed', 'false');
  const idle = await more.evaluate((el) => getComputedStyle(el).outlineStyle);
  await tuner.click();
  // The choice closes the menu: the ⋯ button stays lit while the tuner it hides is on.
  await expect(tuner).toBeHidden();
  await expect.poll(() => more.evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe(idle);
  await openMore(page);
  await expect(tuner).toHaveAttribute('aria-pressed', 'true');
  await tuner.click();
  await openMore(page);
  await expect(tuner).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(() => unit.controls).toEqual(['b03a7f', 'b03a00']);
});

mbTest('Matribox: Copy… copies one slot over another, backing the target up first', async ({ page, unit }) => {
  unit.fillSlot(5, 'Old One');
  await connectMatribox(page);
  await openMore(page);
  await group(page).getByRole('button', { name: 'Copy…', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Copy a preset' });
  await dialog.getByRole('combobox', { name: 'Copy' }).selectOption('66');
  await dialog.getByRole('combobox', { name: 'Over' }).selectOption('5');
  await expect(dialog.getByText('2B “Old One” will be overwritten.')).toBeVisible();
  await dialog.getByRole('button', { name: 'Copy to 2B' }).click();
  await expect(dialog.getByText(/^2B now holds 17C/)).toBeVisible();
  expect(kept(unit.stored(5)!)).toEqual(kept(unit.stored(66)!));
  expect(unit.presetWrites).toHaveLength(1);
  const backups = await page.evaluate(() => JSON.parse(localStorage.getItem('pocket-master-editor.matribox-backups.v1') ?? '[]'));
  expect(backups.map((b: { label: string; name: string }) => [b.label, b.name])).toEqual([['2B', 'Old One']]);
});

mbTest('Matribox: the Backups tab lists the slot backups to restore or delete, beside back up all and restore all', async ({ page, unit }) => {
  unit.fillSlot(5, 'Old One');
  await connectMatribox(page);
  await openMore(page);
  await group(page).getByRole('button', { name: 'Copy…', exact: true }).click();
  const copy = page.getByRole('dialog', { name: 'Copy a preset' });
  await copy.getByRole('combobox', { name: 'Copy' }).selectOption('66');
  await copy.getByRole('combobox', { name: 'Over' }).selectOption('5');
  await copy.getByRole('button', { name: 'Copy to 2B' }).click();
  await copy.getByRole('button', { name: 'Done' }).click();

  await openDock(page, 'Backups');
  const list = page.getByRole('region', { name: 'Backups' });
  await expect(list.getByText('2B “Old One”')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Back up all presets' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Restore all…' })).toBeVisible();

  await list.getByRole('button', { name: 'Restore to 2B' }).click();
  const restore = page.getByRole('dialog', { name: 'Restore 2B' });
  await restore.getByRole('button', { name: 'Restore', exact: true }).click();
  await expect(restore.getByText(/^2B is back to “Old One”/)).toBeVisible();
  expect(parseMbPreset(unit.stored(5)!).name).toBe('Old One');
  await restore.getByRole('button', { name: 'Done' }).click();

  // The restore took a backup of what it replaced: two now; deleting one leaves the other.
  await expect(list.getByRole('listitem')).toHaveCount(2);
  await list.getByRole('button', { name: 'Delete' }).first().click();
  await page.getByRole('dialog', { name: 'Delete this backup?' }).getByRole('button', { name: 'Delete' }).click();
  await expect(list.getByRole('listitem')).toHaveCount(1);
});

pmTest('Pocket Master: the Backups tab has the per-backup list and back up all presets', async ({ page, pedal }) => {
  await connect(page, pedal);
  await openDock(page, 'Backups');
  const list = page.getByRole('region', { name: 'Backups' });
  await expect(list.getByRole('button', { name: 'Back up all presets' })).toBeVisible();
  await expect(list.getByText('Back up all presets keeps the 50 user presets')).toBeVisible();
});

const violations = async (page: Page) =>
  (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
const light = (page: Page) => page.getByRole('button', { name: 'Switch to light theme' }).click();

for (const theme of ['dark', 'light'] as const) {
  pmTest(`Pocket Master: the shared header, its Convert menu and the dock have no WCAG A/AA violations (${theme} theme)`, async ({ page, pedal }) => {
    pmTest.slow();
    await connect(page, pedal);
    if (theme === 'light') await light(page);
    await openMore(page);
    await group(page).getByRole('button', { name: 'Convert preset to…' }).click();
    await expect(page.locator('.act-convert-list')).toBeVisible();
    expect(await violations(page)).toEqual([]);
  });

  mbTest(`Matribox: the shared header, its Convert menu, Copy dialog and Backups list have no WCAG A/AA violations (${theme} theme)`, async ({ page, unit }) => {
    mbTest.slow();
    unit.fillSlot(5, 'Old One');
    await connectMatribox(page);
    if (theme === 'light') await light(page);
    await openMore(page);
    await group(page).getByRole('button', { name: 'Copy…', exact: true }).click();
    const copy = page.getByRole('dialog', { name: 'Copy a preset' });
    await copy.getByRole('combobox', { name: 'Copy' }).selectOption('66');
    await copy.getByRole('combobox', { name: 'Over' }).selectOption('5');
    expect(await violations(page)).toEqual([]);
    await copy.getByRole('button', { name: 'Copy to 2B' }).click();
    await copy.getByRole('button', { name: 'Done' }).click();
    await openDock(page, 'Backups');
    await expect(page.getByRole('region', { name: 'Backups' }).getByRole('listitem')).toHaveCount(1);
    await openMore(page);
    await group(page).getByRole('button', { name: 'Convert preset to…' }).click();
    expect(await violations(page)).toEqual([]);
  });
}
