import { en, pt } from '../lib/messages.ts';
import { connectMatribox, expect, openCloneSlots, openDock, test } from './matribox-fixtures.ts';

test('CLONE 4 is renamed in place, keeps its capture type, and a bad name is refused', async ({ page }) => {
  await connectMatribox(page);
  await openDock(page, 'Clones & IRs');
  const sheet = await openCloneSlots(page);
  const row = sheet.getByRole('row').filter({ hasText: 'CLONE 4' });
  await expect(sheet.getByRole('button', { name: 'Rename CLONE 9' })).toHaveCount(0); // empty slots have no control
  await row.getByRole('combobox', { name: 'What CLONE 4 holds' }).selectOption('pedal');

  await sheet.getByRole('button', { name: 'Rename CLONE 4' }).click();
  const field = sheet.getByRole('textbox', { name: 'New name for CLONE 4' });
  await field.fill('seventeen chars!!');
  await expect(field).toHaveValue('seventeen chars!'); // maxLength 16
  await field.fill('Bad é name');
  await expect(sheet.getByText('1 to 16 characters: letters without accents, digits, spaces and common symbols.')).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Rename', exact: true })).toBeDisabled();
  await field.fill('');
  await expect(sheet.getByRole('button', { name: 'Rename', exact: true })).toBeDisabled();

  await field.fill('Plexi Lead');
  await field.press('Enter');
  await expect(row).toContainText('Plexi Lead');
  await expect(row.getByRole('combobox', { name: 'What CLONE 4 holds' })).toHaveValue('pedal');
});

test('Escape cancels a rename and nothing changes, then the next Escape closes the sheet', async ({ page }) => {
  await connectMatribox(page);
  await openDock(page, 'Clones & IRs');
  const sheet = await openCloneSlots(page);
  const row = sheet.getByRole('row').filter({ hasText: 'CLONE 4' });
  const before = await row.innerText();
  await sheet.getByRole('button', { name: 'Rename CLONE 4' }).click();
  await sheet.getByRole('textbox', { name: 'New name for CLONE 4' }).press('Escape');
  await expect(sheet.getByRole('textbox', { name: 'New name for CLONE 4' })).toHaveCount(0);
  await expect(sheet).toBeVisible(); // the first Escape only left the field
  expect(await row.innerText()).toBe(before);
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
});

test.describe('in Portuguese', () => {
  test.use({ locale: 'pt-BR' });
  test('the rename control speaks Portuguese', async ({ page }) => {
    await connectMatribox(page);
    await openDock(page, pt['ws.rack.clones']);
    const sheet = await openCloneSlots(page, pt['mbClone.open'], pt['mbClone.slots'], pt['mbClone.title']);
    await sheet.getByRole('button', { name: pt['mbClone.renameAria'].replace('{slot}', '4') }).click();
    const field = sheet.getByRole('textbox', { name: pt['mbClone.renameField'].replace('{slot}', '4') });
    await field.fill('Amp é');
    await expect(sheet.getByText(pt['mb.nameRule'])).toBeVisible();
    await field.fill('Plexi Lead');
    await sheet.getByRole('button', { name: pt['mbClone.rename'], exact: true }).click();
    await expect(sheet.getByRole('row').filter({ hasText: 'CLONE 4' })).toContainText('Plexi Lead');
    expect(en['mbClone.rename']).not.toBe(pt['mbClone.rename']);
  });
});
