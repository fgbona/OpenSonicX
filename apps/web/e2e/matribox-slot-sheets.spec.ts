/**
 * The CLONE and User IR slots live in sheets with two side by side tables (stacked on a phone), on the
 * simulated Matribox only. Pictures go to test-results/slot-sheets.
 */
import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';
import { pt } from '../lib/messages.ts';
import { connectMatribox, expect, openCloneSlots, openDock, openIrSlots, test } from './matribox-fixtures.ts';

const SHOTS = 'test-results/slot-sheets';
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const rows = (table: Locator) => table.locator('tbody tr');

const fill = (unit: { nameClone(i: number, n: string): void }) => {
  for (const [i, name] of ['JCM800', 'Twin Reverb', 'Plexi Lead', 'Rectifier', 'Fuzz Face', 'Klon Centaur', 'AC30 Top Boost'].entries()) unit.nameClone(i, name);
};

for (const kind of ['clone', 'ir'] as const) {
  test(`the ${kind} sheet opens with two tables of ${kind === 'clone' ? 5 : 10} rows, closes with Escape and gives focus back`, async ({ page, unit }) => {
    fill(unit);
    await connectMatribox(page);
    await openDock(page, 'Clones & IRs');
    const panel = page.getByRole('region', { name: kind === 'clone' ? 'Clones' : 'User IRs', exact: true });
    if (kind === 'clone') await expect(panel.getByText(/^CLONE slots: 7 of 10 in use$/)).toBeVisible();
    const sheet = kind === 'clone' ? await openCloneSlots(page) : await openIrSlots(page);
    const tables = sheet.getByRole('table');
    await expect(tables).toHaveCount(2);
    const n = kind === 'clone' ? 5 : 10;
    await expect(rows(tables.nth(0))).toHaveCount(n);
    await expect(rows(tables.nth(1))).toHaveCount(n);
    const label = kind === 'clone' ? 'CLONE' : 'IR';
    await expect(sheet.getByRole('table', { name: `${label} 1–${n}` })).toBeVisible();
    await expect(sheet.getByRole('table', { name: `${label} ${n + 1}–${n * 2}` })).toBeVisible();
    await expect(tables.nth(0).getByRole('columnheader', { name: 'Slot' })).toBeVisible();
    await expect(tables.nth(0).getByRole('columnheader', { name: 'Name' })).toBeVisible();
    if (kind === 'clone') {
      await expect(tables.nth(0).getByRole('columnheader', { name: 'Capture type' })).toBeVisible();
      await expect(rows(tables.nth(0)).nth(0)).toContainText('JCM800');
      await expect(rows(tables.nth(1)).nth(2)).toContainText('(empty)'); // CLONE 8
      await expect(rows(tables.nth(1)).nth(2).getByRole('combobox')).toHaveCount(0); // a type only for a filled slot
    }
    // Side by side on a desktop: the second table starts to the right of the first.
    const [a, b] = await Promise.all([tables.nth(0).boundingBox(), tables.nth(1).boundingBox()]);
    expect((b?.x ?? 0) >= (a?.x ?? 0) + (a?.width ?? 0) - 1).toBe(true);
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    await expect(panel.getByRole('button', { name: kind === 'clone' ? 'CLONE slots…' : 'User IR slots…' })).toBeFocused();
  });

  test(`the ${kind} sheet stacks its tables at 390 px without sideways scroll`, async ({ page, unit }) => {
    fill(unit);
    await page.setViewportSize({ width: 390, height: 844 });
    await connectMatribox(page);
    await openDock(page, 'Clones & IRs');
    const sheet = kind === 'clone' ? await openCloneSlots(page) : await openIrSlots(page);
    const tables = sheet.getByRole('table');
    const [a, b] = await Promise.all([tables.nth(0).boundingBox(), tables.nth(1).boundingBox()]);
    expect(b?.y ?? 0).toBeGreaterThanOrEqual((a?.y ?? 0) + (a?.height ?? 0) - 1);
    expect(Math.abs((b?.x ?? 0) - (a?.x ?? 1))).toBeLessThan(2);
    expect(await sideways(page)).toBeLessThanOrEqual(0);
    expect(await sheet.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
    await sheet.screenshot({ path: `${SHOTS}/${kind}-390.png` });
  });

  for (const theme of ['dark', 'light'] as const) {
    test(`the ${kind} sheet has no WCAG A/AA violations (${theme})`, async ({ page, unit }) => {
      test.slow();
      fill(unit);
      await page.setViewportSize({ width: 1440, height: 900 });
      await connectMatribox(page);
      if (theme === 'light') await page.getByRole('button', { name: 'Switch to light theme' }).click();
      await openDock(page, 'Clones & IRs');
      const sheet = kind === 'clone' ? await openCloneSlots(page) : await openIrSlots(page);
      const found = (await new AxeBuilder({ page }).include('dialog[open]').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations;
      expect(found.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
      await sheet.screenshot({ path: `${SHOTS}/${kind}-1440-${theme}.png` });
    });
  }
}

test.describe('in Portuguese', () => {
  test.use({ locale: 'pt-BR' });
  test('both sheets speak Portuguese', async ({ page, unit }) => {
    fill(unit);
    await connectMatribox(page);
    await openDock(page, pt['ws.rack.clones']);
    await expect(page.getByText('Slots de clone: 7 de 10 em uso')).toBeVisible();
    const clones = await openCloneSlots(page, pt['mbClone.open'], pt['mbClone.slots'], pt['mbClone.title']);
    await expect(clones.getByRole('table', { name: 'CLONE 1–5' })).toBeVisible();
    await expect(clones.getByRole('columnheader', { name: pt['mbSlots.kind'] })).toHaveCount(2);
    await page.keyboard.press('Escape');
    const irs = await openIrSlots(page, pt['mbIr.open'], pt['mbIr.title']);
    await expect(irs.getByRole('table', { name: 'IR 11–20' })).toBeVisible();
    await expect(irs.getByRole('columnheader', { name: pt['mbSlots.name'] })).toHaveCount(2);
  });
});
