/**
 * A unit whose replies differ from firmware V1.2.2's (here the drum machine answers 12 bytes, not
 * 10) puts the editor in read-only mode: a notice, disabled controls, no write SysEx sent; "Allow
 * editing anyway" (confirmed, per session) turns editing on.
 */
import { fromHex, MB_WRITE, parseMbFrame } from '@pocket-master/core';
import { connectMatribox, expect, test } from './matribox-fixtures.ts';

test.use({ viewport: { width: 1280, height: 900 } });

const writes = (received: readonly string[]) => received.filter((hex) => parseMbFrame(fromHex(hex)).type === MB_WRITE);

test('an unknown firmware format turns editing off until the person allows it', async ({ page, unit }) => {
  unit.resizeReads = { drum: 12 };
  await connectMatribox(page);
  await expect(page.getByText('This Matribox firmware answers in a format this editor has not been tested with. Editing is off to protect your presets.')).toBeVisible();
  await expect(page.getByText('drum machine is 12 bytes, expected 10')).toBeHidden(); // folded in "What differs"

  const chain = page.getByRole('list', { name: 'Signal chain' });
  await expect(chain.getByRole('switch', { name: '2. DRV off' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Save…' })).toBeDisabled();
  expect(writes(unit.received), 'nothing was written').toEqual([]);

  await page.getByRole('button', { name: 'Allow editing anyway' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Allow editing', exact: true }).click();
  await expect(page.getByText('Editing is off to protect your presets.')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Save…' })).toBeEnabled();
  await chain.getByRole('switch', { name: '2. DRV off' }).click();
  await expect.poll(() => writes(unit.received).length).toBeGreaterThan(0);
});

test('a known format shows no notice', async ({ page }) => {
  await connectMatribox(page);
  await expect(page.getByRole('button', { name: 'Allow editing anyway' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Save…' })).toBeEnabled();
});
