/**
 * The README's screenshots (docs/media), only when README_SHOTS names a folder:
 * `README_SHOTS=/tmp/shots npx playwright test e2e/readme-shots.spec.ts`. Simulated pedals only.
 */
import { writeMatriboxPrst, parseMbPreset } from '@pocket-master/core';
import type { Page, Route } from '@playwright/test';
import { FakeMatribox } from '../../../packages/core/test/fake-matribox.ts';
import { blockPanel, connectMatribox, expectChain, MODELS, openPresetSettings, test } from './matribox-fixtures.ts';
import { connect, openDock, test as pmTest } from './fixtures.ts';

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
  await page.getByRole('tab', { name: 'Clones & IRs' }).click();
  await page.screenshot(jpg(`${dir}/matribox-clones.jpg`));
  // matribox-controls.jpg: the Preset settings window (the footswitch panels left the Controls tab).
  await openPresetSettings(page, 'Footswitches');
  await page.screenshot(jpg(`${dir}/matribox-controls.jpg`));
});

test('README: the Matribox AI tab with a conversation', async ({ page }) => {
  test.skip(!dir, 'README_SHOTS not set');
  await dark(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  // Groq is simulated: a made-up key, and every call is answered here, nothing leaves the machine.
  const call = {
    role: 'assistant',
    content: null,
    tool_calls: [
      {
        id: 'g1',
        type: 'function',
        function: {
          name: 'build_tone',
          arguments: JSON.stringify({
            blocks: [
              { module: 'DRV', model: MODELS.od.name, params: [{ name: 'Gain', value: 35 }] },
              { module: 'AMP', model: MODELS.amp.name, params: [{ name: 'Gain', value: 60 }] },
              { module: 'CAB', model: MODELS.cab.name },
              { module: 'RVB', model: MODELS.hall.name },
            ],
          }),
        },
      },
    ],
  };
  const answer = `A crunchy rhythm tone: ${MODELS.od.name} as a light boost, ${MODELS.amp.name} pushed to a medium-high gain, ${MODELS.cab.name} and a touch of ${MODELS.hall.name}.`;
  const replies = [call, { role: 'assistant', content: answer }];
  await page.route('https://api.groq.com/**', async (route: Route) => {
    if (route.request().url().endsWith('/models')) return route.fulfill({ json: { data: [] } });
    return route.fulfill({ json: { choices: [{ message: replies.shift() ?? { role: 'assistant', content: '(done)' } }] } });
  });
  await connectMatribox(page);
  await page.getByRole('tab', { name: 'AI' }).click();
  const panel = page.getByRole('region', { name: 'Tone assistant' });
  const setup = panel.getByRole('region', { name: 'Groq key' });
  await setup.getByLabel('Groq API key').fill('fake-groq-key-e2e-0000');
  await setup.getByRole('button', { name: 'Save key' }).click();
  await panel.getByRole('textbox', { name: 'Message to the tone assistant' }).fill('A crunchy Marshall rhythm tone');
  await panel.getByRole('button', { name: 'Send' }).click();
  await panel.getByText(answer).waitFor();
  await expectChain(page, 'DRV → AMP → CAB → RVB');
  await panel.getByText('A crunchy Marshall rhythm tone').first().scrollIntoViewIfNeeded();
  await page.screenshot(jpg(`${dir}/matribox-ai.jpg`));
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

const WIDE = { width: 1440, height: 900 };

pmTest('README: the MIDI tab with a 4-button controller set up', async ({ page, pedal }) => {
  pmTest.skip(!dir, 'README_SHOTS not set');
  await dark(page);
  await page.setViewportSize(WIDE);
  await connect(page, pedal);
  await openDock(page, 'MIDI');
  const setup = page.getByRole('region', { name: 'Set up my controller' });
  for (const [n, label] of [
    [1, 'Preset up'],
    [2, 'Preset down'],
    [3, 'FX1 on/off'],
    [4, 'FX2 on/off'],
  ] as const) {
    await setup.getByLabel(`Button ${n}`, { exact: true }).selectOption({ label });
  }
  await setup.scrollIntoViewIfNeeded();
  await page.screenshot(jpg(`${dir}/midi-controller.jpg`));
});

pmTest('README: the import dialog with the conversion callout', async ({ page, pedal }) => {
  pmTest.skip(!dir, 'README_SHOTS not set');
  await dark(page);
  await page.setViewportSize(WIDE);
  await connect(page, pedal);
  const prst = { name: 'drive.prst', mimeType: 'application/octet-stream', buffer: Buffer.from(writeMatriboxPrst(parseMbPreset(new FakeMatribox().editBuffer))) };
  await page.getByLabel('Choose a Pocket Master preset file (.json or .prst)').setInputFiles(prst);
  const dialog = page.getByRole('dialog', { name: 'Import a preset' });
  await dialog.getByText('Preset converted from Matribox II Pro → Pocket Master').waitFor();
  await page.screenshot(jpg(`${dir}/import-converted.jpg`));
});

pmTest('README: the Use Bluetooth button on a USB pedal', async ({ page, pedal }) => {
  pmTest.skip(!dir, 'README_SHOTS not set');
  await dark(page);
  await page.setViewportSize(WIDE);
  await connect(page, pedal);
  await page.getByRole('button', { name: /Use Bluetooth/ }).waitFor();
  await page.screenshot({ ...jpg(`${dir}/toolbar-bluetooth.jpg`), clip: { x: 0, y: 0, width: 1440, height: 160 } });
});

pmTest('README: the Pocket Master on a phone', async ({ page, pedal }) => {
  pmTest.skip(!dir, 'README_SHOTS not set');
  await dark(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await connect(page, pedal);
  await page.screenshot(jpg(`${dir}/pocket-master-phone.jpg`));
});

pmTest.describe('Smart Box', () => {
  pmTest.use({ plugged: ['Smart Box'] });

  pmTest('README: the Smart Box editor and its Controls tab', async ({ page, pedal }) => {
    pmTest.skip(!dir, 'README_SHOTS not set');
    await dark(page);
    await page.setViewportSize(WIDE);
    await connect(page, pedal);
    await page.getByText('In sync with the pedal').waitFor();
    await page.screenshot(jpg(`${dir}/smart-box.jpg`));
    await openDock(page, 'Controls');
    await page.getByRole('region', { name: 'EXP / FS jack' }).getByRole('radio', { name: 'EXP', exact: true }).waitFor();
    await page.screenshot(jpg(`${dir}/smart-box-controls.jpg`));
  });
});
