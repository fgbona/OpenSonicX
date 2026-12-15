import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { connectMatribox, expect, test, openDock } from './matribox-fixtures.ts';

const NAM = new URL('../../../packages/core/test/fixtures/clo/ref_input.nam', import.meta.url);
const WAV = new URL('../../../packages/core/test/fixtures/matribox-ir/teste-impulso.wav', import.meta.url);
const API = 'https://www.tone3000.com/api/v1';

const tone = (id: number, title: string, format: string, extra: Record<string, unknown> = {}) => ({
  id,
  title,
  gear: format === 'ir' ? 'ir' : 'amp',
  format,
  makes: [],
  user: { username: 'tester' },
  models_count: 2,
  downloads_count: 1234,
  url: `https://www.tone3000.com/tones/${id}`,
  images: [],
  description: '',
  ...extra,
});

/** The TONE3000 API, answered here: nothing leaves the machine and no real token exists. */
async function mockTone3000(page: Page, searches: string[]) {
  await page.addInitScript(() => {
    localStorage.setItem('pocket-master-editor.tone3000', JSON.stringify({ accessToken: 'mock-token', refreshToken: null, expiresAt: Date.now() + 3_600_000 }));
  });
  await page.route(`${API}/tones/search**`, (route) => {
    const q = new URL(route.request().url()).searchParams;
    searches.push(`${q.get('query')}|${q.get('format')}|${q.get('gears') ?? ''}`);
    const tones = q.get('format') === 'ir' ? [tone(7, 'Big Cab IR', 'ir')] : [tone(1, 'Mock Plexi ★ Lead', 'nam')];
    return route.fulfill({ json: { data: tones, page: 1, total_pages: 1, total: tones.length } });
  });
  await page.route(`${API}/models**`, (route) =>
    route.fulfill({
      json: {
        data: [
          { id: 11, name: 'Clean', size: 'standard', model_url: 'https://www.tone3000.com/files/clean.nam', architecture_version: '1' },
          { id: 12, name: 'Crunch', size: 'standard', model_url: 'https://www.tone3000.com/files/crunch.nam', architecture_version: '1' },
        ],
      },
    }),
  );
  await page.route('https://www.tone3000.com/files/**', (route) => route.fulfill({ body: readFileSync(NAM) }));
  await page.route('https://raw.githubusercontent.com/skyggedans/SonicMaster/**', (route) => route.fulfill({ status: 404, body: 'not found' }));
}

test('searches TONE3000, picks a model and hands the capture to the Clones panel, sending nothing to the pedal', async ({ page, unit }) => {
  const searches: string[] = [];
  await mockTone3000(page, searches);
  await connectMatribox(page);
  await openDock(page, 'Clones & IRs');
  const search = page.getByRole('region', { name: 'Search TONE3000' });

  await search.getByRole('searchbox', { name: 'Search TONE3000' }).fill('plexi');
  await search.getByRole('combobox', { name: 'Gear type' }).selectOption('amp');
  await search.getByRole('button', { name: 'Search', exact: true }).click();
  const result = search.getByRole('listitem').filter({ hasText: 'Mock Plexi' });
  await expect(result).toContainText('by tester');
  await expect(result).toContainText('amp');
  await expect(result).toContainText('1234 downloads');
  expect(searches).toEqual(['plexi|nam|amp']);

  await result.getByRole('button', { name: /^Load Mock Plexi/ }).click();
  await result
    .getByRole('group', { name: 'Choose a model' })
    .getByRole('button', { name: /Crunch/ })
    .click();

  const clones = page.getByRole('region', { name: 'Clones', exact: true });
  await expect(clones.getByRole('textbox', { name: 'Name' })).toHaveValue('Mock Plexi Lead');
  await expect(clones.getByRole('combobox', { name: 'Slot' })).toHaveValue('5'); // the first empty CLONE slot of the simulated unit (CLONE 6)
  // The reference signal is blocked above, so the conversion stops here: still nothing written.
  await expect(clones.getByRole('alert')).toContainText('Could not download the reference DI');
  expect(unit.cloneUploads).toHaveLength(0);
});

test('with every CLONE slot in use, the person picks which one a TONE3000 capture overwrites', async ({ page, unit }) => {
  for (let slot = 0; slot < 10; slot++) unit.nameClone(slot, `Amp ${slot + 1}`);
  await mockTone3000(page, []);
  await connectMatribox(page);
  await openDock(page, 'Clones & IRs');
  const search = page.getByRole('region', { name: 'Search TONE3000' });
  await search.getByRole('searchbox', { name: 'Search TONE3000' }).fill('plexi');
  await search.getByRole('button', { name: 'Search', exact: true }).click();
  const result = search.getByRole('listitem').filter({ hasText: 'Mock Plexi' });
  await result.getByRole('button', { name: /^Load Mock Plexi/ }).click();
  await result
    .getByRole('group', { name: 'Choose a model' })
    .getByRole('button', { name: /Crunch/ })
    .click();

  const clones = page.getByRole('region', { name: 'Clones', exact: true });
  // No slot is chosen for the person: not CLONE 1 by default.
  const slot = clones.getByRole('combobox', { name: 'Slot' });
  await expect(slot).toHaveValue('');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // The slot can be picked while the capture converts (here the conversion stops: the reference DI is blocked).
  await slot.selectOption('4');
  await expect(slot).toHaveValue('4');
  expect(unit.cloneUploads).toHaveLength(0);
});

test('without a TONE3000 session the panel asks to sign in', async ({ page }) => {
  await page.route(`${API}/**`, (route) => route.fulfill({ status: 401, json: {} }));
  await connectMatribox(page);
  await openDock(page, 'Clones & IRs');
  const search = page.getByRole('region', { name: 'Search TONE3000' });
  await expect(search).toContainText('Sign in to TONE3000 to search its captures and IRs.');
  await expect(search.getByRole('button', { name: 'Sign in to TONE3000' })).toBeVisible();
  await expect(search.getByRole('searchbox')).toHaveCount(0);
});

test('loads an IR result into a user IR slot, confirming the overwrite of an occupied one', async ({ page, unit }) => {
  const searches: string[] = [];
  await mockTone3000(page, searches);
  await page.route('https://www.tone3000.com/files/**', (route) => route.fulfill({ body: readFileSync(WAV) }));
  await connectMatribox(page);
  await openDock(page, 'Clones & IRs');
  const search = page.getByRole('region', { name: 'Search TONE3000' });
  await search.getByRole('combobox', { name: 'Platform' }).selectOption('ir');
  await search.getByRole('searchbox', { name: 'Search TONE3000' }).fill('cab');
  await search.getByRole('button', { name: 'Search', exact: true }).click();
  const result = search.getByRole('listitem').filter({ hasText: 'Big Cab IR' });
  await result.getByRole('button', { name: /^Load Big Cab IR into a user IR slot/ }).click();
  await result
    .getByRole('group', { name: 'Choose a model' })
    .getByRole('button', { name: /Crunch/ })
    .click();

  const dialog = page.getByRole('dialog', { name: 'Load into an IR slot' });
  await expect(dialog.getByRole('textbox', { name: 'IR name' })).toHaveValue('Big Cab IR');
  const slot = dialog.getByRole('combobox', { name: 'IR slot' });
  const first = Number(await slot.inputValue());
  await dialog.getByRole('button', { name: /^Write to IR/ }).click();
  await expect(search.getByRole('status').filter({ hasText: 'Loaded' })).toContainText('Big Cab IR');
  expect(unit.irUploads).toHaveLength(1);

  // The slot is occupied now: writing it again needs the checkbox.
  await result.getByRole('button', { name: /^Load Big Cab IR into a user IR slot/ }).click();
  await result.getByRole('group', { name: 'Choose a model' }).getByRole('button', { name: /Clean/ }).click();
  await slot.selectOption(String(first));
  const write = dialog.getByRole('button', { name: /^Write to IR/ });
  await expect(write).toBeDisabled();
  await dialog.getByRole('checkbox').check();
  await write.click();
  await expect(search.getByRole('status').filter({ hasText: 'Loaded' })).toBeVisible();
  expect(unit.irUploads).toHaveLength(2);
});

/** A 16-bit mono WAV of 200 frames at `rate` with a click at frame 10. */
function clickWav(rate: number): Buffer {
  const frames = 200;
  const buf = Buffer.alloc(44 + frames * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + frames * 2, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(frames * 2, 40);
  buf.writeInt16LE(30000, 44 + 10 * 2);
  return buf;
}

async function pickBigCab(page: Page) {
  await connectMatribox(page);
  await openDock(page, 'Clones & IRs');
  const search = page.getByRole('region', { name: 'Search TONE3000' });
  await search.getByRole('combobox', { name: 'Platform' }).selectOption('ir');
  await search.getByRole('searchbox', { name: 'Search TONE3000' }).fill('cab');
  await search.getByRole('button', { name: 'Search', exact: true }).click();
  const result = search.getByRole('listitem').filter({ hasText: 'Big Cab IR' });
  await result.getByRole('button', { name: /^Load Big Cab IR into a user IR slot/ }).click();
  await result
    .getByRole('group', { name: 'Choose a model' })
    .getByRole('button', { name: /Crunch/ })
    .click();
  return search;
}

test('a 96 kHz IR is resampled and uploaded instead of refused', async ({ page, unit }) => {
  await mockTone3000(page, []);
  await page.route('https://www.tone3000.com/files/**', (route) => route.fulfill({ body: clickWav(96000) }));
  const search = await pickBigCab(page);
  const dialog = page.getByRole('dialog', { name: 'Load into an IR slot' });
  await dialog.getByRole('button', { name: /^Write to IR/ }).click();
  await expect(search.getByRole('status').filter({ hasText: 'Loaded' })).toContainText('Big Cab IR');
  expect(unit.irUploads).toHaveLength(1);
});

test("an IR WAV that cannot be read is refused with the editor's own message", async ({ page, unit }) => {
  await mockTone3000(page, []);
  await page.route('https://www.tone3000.com/files/**', (route) => route.fulfill({ body: clickWav(4000) }));
  const search = await pickBigCab(page);
  await expect(search).toContainText('unsupported sample rate (4000 Hz)');
  expect(unit.irUploads).toHaveLength(0);
});
