/**
 * The README's screenshots (docs/media), only when README_SHOTS names a folder:
 * `README_SHOTS=/tmp/shots npx playwright test e2e/readme-shots.spec.ts`. Simulated pedals only.
 */
import type { Page } from '@playwright/test';
import { blockPanel, connectMatribox, test } from './matribox-fixtures.ts';
import { connect, test as pmTest } from './fixtures.ts';

const dir = process.env.README_SHOTS;
const dark = (page: Page) => page.addInitScript(() => localStorage.setItem('pocket-master-editor.theme', 'dark'));
const jpg = (path: string) => ({ path, type: 'jpeg' as const, quality: 88 });

test('README: the Matribox workstation', async ({ page }) => {
  test.skip(!dir, 'README_SHOTS not set');
  await dark(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await connectMatribox(page);
  const drive = await blockPanel(page, 2, 'DRV');
  await drive.getByRole('slider', { name: 'Gain' }).and(page.locator('[aria-disabled="false"]')).focus();
  await page.keyboard.press('ArrowUp');
  await page.getByText('Edited · not stored in 17C').waitFor();
  await page.screenshot(jpg(`${dir}/matribox.jpg`));
  for (const [tab, file] of [
    ['AI', 'ai'],
    ['Clones & IRs', 'clones'],
    ['Controls', 'controls'],
  ] as const) {
    await page.getByRole('tab', { name: tab }).click();
    await page.screenshot(jpg(`${dir}/matribox-${file}.jpg`));
  }
});

test('README: the Matribox on a phone', async ({ page }) => {
  test.skip(!dir, 'README_SHOTS not set');
  await dark(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await connectMatribox(page);
  await page.getByText('Reading from the pedal').waitFor({ state: 'hidden' });
  await page.screenshot(jpg(`${dir}/matribox-phone.jpg`));
});

pmTest('README: the Pocket Master workstation', async ({ page, pedal }) => {
  pmTest.skip(!dir, 'README_SHOTS not set');
  await dark(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await connect(page, pedal);
  await page.screenshot(jpg(`${dir}/pocket-master.jpg`));
});
