import type { Page } from '@playwright/test';
import { en, pt } from '../lib/messages.ts';
import { connectMatribox, expect, openDock, test } from './matribox-fixtures.ts';

const panel = (page: Page, title: string) => page.getByRole('region', { name: title });

test('CLONE 4 is renamed in place, keeps its capture type, and a bad name is refused', async ({ page }) => {
  await connectMatribox(page);
  await openDock(page, 'Clones & IRs');
  const clones = panel(page, 'Clones');
  const item = clones.getByRole('listitem').filter({ hasText: 'CLONE 4' });
  await expect(clones.getByRole('button', { name: 'Rename CLONE 9' })).toHaveCount(0); // empty slots have no control
  await item.getByRole('combobox', { name: 'What CLONE 4 holds' }).selectOption('pedal');

  await clones.getByRole('button', { name: 'Rename CLONE 4' }).click();
  const field = clones.getByRole('textbox', { name: 'New name for CLONE 4' });
  await field.fill('seventeen chars!!');
  await expect(field).toHaveValue('seventeen chars!'); // maxLength 16
  await field.fill('Bad é name');
  await expect(clones.getByText('1 to 16 characters: letters without accents, digits, spaces and common symbols.')).toBeVisible();
  await expect(clones.getByRole('button', { name: 'Rename', exact: true })).toBeDisabled();
  await field.fill('');
  await expect(clones.getByRole('button', { name: 'Rename', exact: true })).toBeDisabled();

  await field.fill('Plexi Lead');
  await field.press('Enter');
  await expect(item).toContainText('Plexi Lead');
  await expect(item.getByRole('combobox', { name: 'What CLONE 4 holds' })).toHaveValue('pedal');
});

test('Escape cancels a rename and nothing changes', async ({ page }) => {
  await connectMatribox(page);
  await openDock(page, 'Clones & IRs');
  const clones = panel(page, 'Clones');
  const item = clones.getByRole('listitem').filter({ hasText: 'CLONE 4' });
  const before = await item.innerText();
  await clones.getByRole('button', { name: 'Rename CLONE 4' }).click();
  await clones.getByRole('textbox', { name: 'New name for CLONE 4' }).press('Escape');
  await expect(clones.getByRole('textbox', { name: 'New name for CLONE 4' })).toHaveCount(0);
  expect(await item.innerText()).toBe(before);
});

test.describe('in Portuguese', () => {
  test.use({ locale: 'pt-BR' });
  test('the rename control speaks Portuguese', async ({ page }) => {
    await connectMatribox(page);
    await openDock(page, pt['ws.rack.clones']);
    const clones = panel(page, pt['mbClone.title']);
    await clones.getByRole('button', { name: pt['mbClone.renameAria'].replace('{slot}', '4') }).click();
    const field = clones.getByRole('textbox', { name: pt['mbClone.renameField'].replace('{slot}', '4') });
    await field.fill('Amp é');
    await expect(clones.getByText(pt['mb.nameRule'])).toBeVisible();
    await field.fill('Plexi Lead');
    await clones.getByRole('button', { name: pt['mbClone.rename'], exact: true }).click();
    await expect(clones.getByRole('listitem').filter({ hasText: 'CLONE 4' })).toContainText('Plexi Lead');
    expect(en['mbClone.rename']).not.toBe(pt['mbClone.rename']);
  });
});
