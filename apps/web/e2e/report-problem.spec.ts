import { connect, expect, test } from './fixtures.ts';

test('Report a problem shows the report, copies it and links to the issue form', async ({ page, context, pedal }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  // Settings the report must never carry.
  await page.addInitScript(() => localStorage.setItem('opensonicx.fake-settings', JSON.stringify({ apiKey: 'sk-FAKE-SECRET-999' })));
  await connect(page, pedal);

  await page.getByRole('button', { name: 'Report a problem' }).click();
  const text = page.getByRole('textbox', { name: 'Diagnostic report' });
  await expect(text).toContainText('Pedal: Pocket Master');
  await expect(text).toContainText(`Preset name: ${pedal.pedal.names[8]}`);
  await expect(text).toContainText('App version: ');
  await expect(text).not.toContainText('sk-FAKE-SECRET-999');

  await page.getByRole('dialog').getByRole('button', { name: 'Copy' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('# OpenSonicX diagnostic report');

  const issue = page.getByRole('link', { name: 'Open a GitHub issue' });
  await expect(issue).toHaveAttribute('href', 'https://github.com/fgbona/OpenSonicX/issues/new?template=bug.yml&title=%5BPocket%20Master%5D%20');
  await expect(issue).toHaveAttribute('target', '_blank');
});

test('on a wide screen the Pocket Master log link and Report a problem show under the editor, with no dock tab open', async ({ page, pedal }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await connect(page, pedal);
  await expect(page.getByRole('button', { name: 'Report a problem' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Show the SysEx log (troubleshooting)' })).toBeVisible();
});
