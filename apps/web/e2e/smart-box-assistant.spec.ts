import type { Page, Route } from '@playwright/test';
import { decodePreset, fromHex, isSmartBoxWrite } from '@pocket-master/core';
import { expect, loadedPreset, openDock, test } from './fixtures.ts';
import type { SysexPedal } from './sysex-pedal.ts';

/** The tone assistant on a simulated Smart Box. Gemini is simulated too: no key is real and nothing leaves the machine. */
test.use({ plugged: ['Smart Box'] });

const KEY = 'fake-gemini-key-e2e-0000';
type Reply = { body: unknown };
const call = (name: string, args: unknown): Reply => ({ body: { status: 'requires_action', steps: [{ type: 'function_call', id: 'c1', name, arguments: args }] } });
const say = (text: string): Reply => ({ body: { status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'text', text }] }] } });

async function fakeGemini(page: Page, replies: Reply[]) {
  const requests: Record<string, unknown>[] = [];
  await page.route('https://generativelanguage.googleapis.com/**', async (route: Route) => {
    if (route.request().url().includes('/models')) return route.fulfill({ json: { models: [] } });
    requests.push(route.request().postDataJSON());
    return route.fulfill({ json: (replies.shift() ?? say('(no more scripted replies)')).body });
  });
  return requests;
}

const panel = (page: Page) => page.getByRole('region', { name: 'Tone assistant' });
const onUnit = (pedal: SysexPedal) => decodePreset(pedal.pedal.editBuffer, 'smart-box');

async function open(page: Page, pedal: SysexPedal) {
  await page.goto('/');
  await expect(loadedPreset(page, pedal)).toBeVisible();
  await openDock(page, 'AI');
  await panel(page).getByRole('region', { name: 'Google Gemini key' }).getByLabel('Gemini API key').fill(KEY);
  await panel(page).getByRole('region', { name: 'Google Gemini key' }).getByRole('button', { name: 'Save key' }).click();
  await expect(panel(page).getByRole('button', { name: 'Keys' })).toBeVisible();
}

const ask = async (page: Page, text: string) => {
  await panel(page).getByRole('textbox', { name: 'Message to the tone assistant' }).fill(text);
  await panel(page).getByRole('button', { name: 'Send' }).click();
};

test('the AI tab is enabled on a Smart Box and the first message lists only its models', async ({ page, pedal }) => {
  const requests = await fakeGemini(page, [say('Hello from the Smart Box.')]);
  await open(page, pedal);
  await expect(panel(page)).toBeVisible();
  await expect(panel(page).getByRole('textbox', { name: 'Message to the tone assistant' })).toBeEnabled();
  await ask(page, 'hi');
  await expect(panel(page).getByText('Hello from the Smart Box.')).toBeVisible();
  const first = JSON.stringify(requests[0]);
  expect(first).toContain('Sonicake Smart Box');
  expect(first).toContain('Supero 2 OD'); // a Smart Box-only amp
  expect(first).not.toContain('TWD-P 1x10'); // the Pocket Master's cabinet
});

test('applying an assistant result sends only allowed frames and reads the edit buffer back', async ({ page, pedal }) => {
  await fakeGemini(page, [
    call('edit_preset', {
      changes: [
        { kind: 'model', block: 'AMP', model: 'Brit 800' },
        { kind: 'block', block: 'DLY', on: false },
        { kind: 'volume', value: 61 },
      ],
    }),
    say('A Brit 800, delay off, volume 61.'),
  ]);
  await open(page, pedal);
  const reads = pedal.reads.length;
  await ask(page, 'a plain Marshall crunch');
  await expect(panel(page).getByText('A Brit 800, delay off, volume 61.')).toBeVisible();
  await expect.poll(() => onUnit(pedal).chain.find((b) => b.key === 'amp')?.model).toBe('Brit 800');
  expect(onUnit(pedal).volume).toBe(61);
  expect(onUnit(pedal).chain.find((b) => b.key === 'dly')?.on).toBe(false);
  // The unit's own buffer was read back after the write, and everything sent was on the Smart Box allowlist.
  await expect.poll(() => pedal.reads.slice(reads).filter((k) => k === 0x41).length).toBeGreaterThan(0);
  expect(pedal.writes.length).toBeGreaterThan(0);
  for (const hex of pedal.writes) expect(isSmartBoxWrite(fromHex(hex)), hex).toBe(true);
  await expect(page.locator('p.alert')).toHaveCount(0); // no "not taken" banner
});

test('a model the Smart Box lacks is refused by the assistant tool and nothing is sent', async ({ page, pedal }) => {
  const requests = await fakeGemini(page, [call('edit_preset', { changes: [{ kind: 'model', block: 'IR', model: 'TWD-P 1x10' }] }), say('That cabinet is not on this pedal.')]);
  await open(page, pedal);
  await ask(page, 'put the TWD cab');
  await expect(panel(page).getByText('That cabinet is not on this pedal.')).toBeVisible();
  expect(pedal.writes).toEqual([]);
  expect(JSON.stringify(requests[1])).toContain('No IR model');
});
