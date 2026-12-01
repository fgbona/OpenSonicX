/**
 * A list parameter (CHOR-WIDE's Mode) is only its menu: the catalog's labels 1..4 for the stored
 * steps 0..3, no phantom 0, and no second chip repeating the selected label.
 */
import { connectMatribox, expect, test } from './matribox-fixtures.ts';

test.use({ viewport: { width: 1280, height: 900 } });

test('a list parameter shows its catalog labels in a menu and nothing else', async ({ page }) => {
  await connectMatribox(page);
  await page.getByRole('button', { name: 'Add a block…' }).click();
  await page.getByRole('listbox').getByRole('option', { name: 'MOD', exact: true }).click();
  await page
    .getByRole('listbox')
    .getByRole('option', { name: /^✓?CHOR-WIDE/ })
    .click();
  const mode = page.locator('.editor-params').getByRole('combobox', { name: 'Mode', exact: true });
  await expect(mode).toBeVisible();
  await expect(mode.locator('option')).toHaveText(['1', '2', '3', '4']);
  await expect(mode.locator('option:checked')).toHaveText('1');
  const toggle = page.locator('.editor-toggle:has(select[aria-label="Mode"])');
  await expect(toggle.locator('.knob-value')).toHaveCount(0);
  // The unit's step is the index into the labels: "4" is stored as 3 (the catalog's range is 0..3).
  await mode.selectOption({ label: '4' });
  await expect(mode).toHaveValue('3');
  await expect(mode.locator('option:checked')).toHaveText('4');
});
