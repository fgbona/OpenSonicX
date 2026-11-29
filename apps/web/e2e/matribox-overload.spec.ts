/**
 * The Matribox editor shows the unit's own "System overloaded" notice (the simulated unit sends it like
 * the unit, with every block switched off) and lets the person close it.
 */
import type { Page } from '@playwright/test';
import { connectMatribox, expect, test } from './matribox-fixtures.ts';

/** Adds a block of each type, with the type's first model, from the add tile's two-step menu. */
async function addBlocks(page: Page, types: readonly string[]) {
  const add = page.getByRole('button', { name: 'Add a block…' });
  for (const type of types) {
    await expect(add).toBeEnabled();
    await add.click();
    await page.getByRole('listbox', { name: 'Add a block: type' }).getByRole('option', { name: type, exact: true }).click();
    await page
      .getByRole('listbox', { name: `Add a block: ${type} model` })
      .getByRole('option')
      .nth(1)
      .click();
  }
}

test('the unit overload notice shows and can be closed', async ({ page, unit }) => {
  unit.cpuOverload = true;
  await connectMatribox(page);
  const alert = page.getByRole('alert').filter({ hasText: 'The pedal reported “System overloaded”' });
  await expect(alert).toHaveCount(0);

  await addBlocks(page, ['FREQ', 'DLY', 'MOD', 'RVB', 'EQ']); // "Drive AD" has 6 blocks: the 11th passes the simulated DSP
  await expect(alert).toBeVisible();
  await alert.getByRole('button', { name: 'Close' }).click();
  await expect(alert).toHaveCount(0);
});
