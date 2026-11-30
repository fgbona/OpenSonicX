import type { Page } from '@playwright/test';
import { parseMbPreset } from '@pocket-master/core';
import { blockPanel, connectMatribox, expect, settled, test } from './matribox-fixtures.ts';

const fromUnit = (page: Page, frame: Uint8Array) => page.evaluate((bytes) => window.__midi.receive('Matribox II PRO', bytes), Array.from(frame));

test('the SysEx log shows the Matribox traffic in both directions', async ({ page, unit }) => {
  await connectMatribox(page);
  const drive = await blockPanel(page, 2, 'DRV');
  await settled(unit);

  await page.getByRole('button', { name: 'Show the SysEx log (troubleshooting)' }).click();
  const log = page.getByRole('region', { name: 'SysEx log' });
  await expect(log).toBeVisible();
  await log.getByRole('button', { name: 'Clear' }).click();
  await expect(log.locator('.log-line')).toHaveCount(0);

  // An edit from the editor: a line going out (TX).
  await drive.getByRole('switch', { name: '2. DRV off' }).click();
  await expect(log.locator('.log-tx').first()).toBeVisible();

  // A pedal notice the unit sends by itself: a line coming in (RX).
  const slot = parseMbPreset(unit.editBuffer).chain[1]!.slot;
  await fromUnit(page, unit.onUnit([0x02, 0x00, 0x05, 0x01, slot, 0, 0, 0, 0, 0, 0, 0]));
  await expect(log.locator('.log-rx').last()).toContainText('F0');
});
