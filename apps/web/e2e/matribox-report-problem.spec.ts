import { connectMatribox, expect, test } from './matribox-fixtures.ts';

test('Report a problem shows the Matribox report, copies it and links to the issue form', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.addInitScript(() => localStorage.setItem('opensonicx.fake-settings', JSON.stringify({ apiKey: 'sk-FAKE-SECRET-999' })));
  await connectMatribox(page);

  await page.getByRole('button', { name: 'Report a problem' }).click();
  const text = page.getByRole('textbox', { name: 'Diagnostic report' });
  await expect(text).toContainText('Pedal: Matribox II Pro');
  await expect(text).toContainText('Preset name: Drive AD');
  await expect(text).toContainText('Connection: USB');
  await expect(text).toContainText(/ (TX|RX) F0/);
  await expect(text).not.toContainText('sk-FAKE-SECRET-999');

  await page.getByRole('dialog').getByRole('button', { name: 'Copy' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('Pedal: Matribox II Pro');

  const issue = page.getByRole('link', { name: 'Open a GitHub issue' });
  await expect(issue).toHaveAttribute('href', 'https://github.com/fgbona/OpenSonicX/issues/new?template=bug.yml&title=%5BMatribox%20II%20Pro%5D%20');
  await expect(issue).toHaveAttribute('target', '_blank');
});
