import { mbReadPresetTempo, parseMbPreset, toHex, wrapMbMessage } from '@pocket-master/core';
import { type FakeMatribox, replyFrames } from '../../../packages/core/test/fake-matribox.ts';
import type { Page } from '@playwright/test';
import { blockPanel, connectMatribox, expect, MODELS, openDock, optionName, settled, test, openTempo } from './matribox-fixtures.ts';

/** Delivers a frame the simulated unit sends on its own (no request from the editor). */
const fromUnit = (page: Page, frame: Uint8Array) => page.evaluate((bytes) => window.__midi.receive('Matribox II PRO', bytes), Array.from(frame));

test('the editor follows what is done on the unit: a block toggled, another preset loaded', async ({ page, unit }) => {
  await connectMatribox(page);
  const drive = await blockPanel(page, 2, 'DRV');
  await expect(drive.getByRole('switch', { name: '2. DRV off' })).toBeVisible();

  // A footswitch on the unit turns the drive on: the editor shows it without reading.
  const slot = parseMbPreset(unit.editBuffer).chain[1]!.slot;
  await settled(unit);
  const reads = unit.received.length;
  await fromUnit(page, unit.onUnit([0x02, 0x00, 0x05, 0x01, slot, 0, 0, 0, 1, 0, 0, 0]));
  await expect(drive.getByRole('switch', { name: '2. DRV on' })).toBeVisible();
  expect(unit.received.length).toBe(reads);

  // The unit loads 17D by itself, and says so twice: the editor reads the new preset once.
  const notice = unit.onUnit([0x01, 0x00, 0x0a, 0x01, 0x43, 0, 0, 0]);
  await fromUnit(page, notice);
  await fromUnit(page, notice);
  await expect(page.getByRole('heading', { name: /^17D/ })).toBeVisible();
  expect(unit.received.length).toBe(reads + 2); // current-preset number, then the preset
});

test('the editor follows a model changed and a preset saved on the unit', async ({ page, unit }) => {
  await connectMatribox(page);
  // The model knob of a block screen: a chain notice per model passed; the editor reads the preset again.
  await settled(unit);
  const reads = unit.received.length;
  const chain = replyFrames(wrapMbMessage(1, 0x10, [0x00, 0x00, 0x04, 0x01, ...new Uint8Array(85)]))[0] as Uint8Array;
  await fromUnit(page, chain);
  await settled(unit);
  expect(unit.received.length).toBe(reads + 2); // current-preset number, then the preset

  // Saved on the unit to 17C under another name: the header shows it.
  const name = [...'SAVED ON UNIT'].map((c) => c.charCodeAt(0));
  await fromUnit(page, replyFrames(wrapMbMessage(1, 0x05, [0x42, 0, 0, 0, ...name, ...new Uint8Array(17 - name.length)]))[0] as Uint8Array);
  await expect(page.getByRole('heading', { name: '17C SAVED ON UNIT' })).toBeVisible();
});

test('a knob turned on the unit shows before the held-notice delay, and the editor lets held knob notices out until it stops', async ({ page, unit }) => {
  await connectMatribox(page);
  const drive = await blockPanel(page, 2, 'DRV');
  const slot = parseMbPreset(unit.editBuffer).chain[1]!.slot;
  await settled(unit);
  const before = unit.received.length;
  const gain = [...new Uint8Array(Float32Array.of(58).buffer)];
  const notice = Array.from(unit.onUnit([0x01, 0x00, 0x05, 0x01, slot, 0, 0, 0, 0, 0, 0, 0, ...gain]));
  // The notice must reach the knob before the firmware's held-notice delay (0.4 s before the flush
  // reads, #238) would have: race the knob against a timer set to that delay, and assert who won.
  // Not a frame count: a notice lands at a random phase of the 60 Hz frame, so "frames until shown"
  // is 1 to 3 on an idle machine and more under CI load, while the ordering does not move with load.
  const shown = await page.evaluate(async (bytes) => {
    const knob = '[role="slider"][aria-valuenow="58"]';
    const start = performance.now();
    let seen!: MutationObserver;
    const shownFirst = new Promise<string>((resolve) => {
      seen = new MutationObserver(() => document.querySelector(knob) && resolve('knob'));
      seen.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['aria-valuenow'] });
    });
    const delayed = new Promise<string>((resolve) => setTimeout(() => resolve('timer'), 400));
    window.__midi.receive('Matribox II PRO', bytes);
    const winner = await Promise.race([shownFirst, delayed]);
    seen.disconnect();
    return { winner, ms: performance.now() - start };
  }, notice);
  console.log(`knob notice to the knob's DOM: ${shown.ms.toFixed(1)} ms (${shown.winner} first)`);
  expect(shown.winner, 'the knob shows the unit value before the 0.4 s held-notice delay').toBe('knob');
  await expect(drive.locator('[role="slider"][aria-valuenow="58"]')).toBeVisible();

  // Then only preset-tempo reads (no preset read), a few, and none once the knob stopped.
  await expectOnlyFlushReads(unit, before);
});

test('the patch-volume knob turned on the unit shows in the header, with the same bounded flush', async ({ page, unit }) => {
  await connectMatribox(page);
  await settled(unit);
  const before = unit.received.length;
  await fromUnit(page, unit.onUnit([0x03, 0x00, 0x05, 0x01, 37, 0, 0, 0]));
  await expect(page.getByRole('slider', { name: 'Patch volume' })).toHaveAttribute('aria-valuenow', '37');
  await expectOnlyFlushReads(unit, before);
});

/** What the editor sent since `before`, once quiet: a few preset-tempo reads and nothing else. */
async function expectOnlyFlushReads(unit: FakeMatribox, before: number) {
  await settled(unit);
  const sent = unit.received.slice(before);
  const flush = toHex(mbReadPresetTempo()).replaceAll(' ', '').toLowerCase();
  expect(sent.length).toBeGreaterThan(0);
  expect(sent.length).toBeLessThanOrEqual(12);
  expect(sent.every((frame) => frame === flush)).toBe(true);
}

test('the expression pedal moves: a burst of its notices makes the editor read the preset once, showing the value it drives', async ({ page, unit }) => {
  await connectMatribox(page);
  const drive = await blockPanel(page, 2, 'DRV');
  const slot = parseMbPreset(unit.editBuffer).chain[1]!.slot;
  await settled(unit);
  expect(await drive.locator('[role="slider"][aria-valuenow="58"]').count()).toBe(0);

  // The pedal drives Drive's first knob: the unit's edit buffer holds 58, but its notices carry no position.
  const gain = [...new Uint8Array(Float32Array.of(58).buffer)];
  unit.onUnit([0x01, 0x00, 0x05, 0x01, slot, 0, 0, 0, 0, 0, 0, 0, ...gain]); // applied to the unit, notice not delivered
  await settled(unit);
  const reads = unit.received.length;
  const pedal = replyFrames(wrapMbMessage(1, 0x10, [0x08, 0x00, 0x05, 0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, ...new Uint8Array(12)]))[0] as Uint8Array;
  for (let i = 0; i < 8; i++) {
    await fromUnit(page, pedal);
    await page.waitForTimeout(50);
  }
  await expect(drive.locator('[role="slider"][aria-valuenow="58"]')).toBeVisible();
  await settled(unit);
  expect(unit.received.length).toBe(reads + 2); // one read for the whole burst: current-preset number, then the preset
});

test('the tempo tapped on the unit shows in the editor (mb-47: 04 00 05 01 + u32 BPM, 50 → 63 → 142)', async ({ page, unit }) => {
  await connectMatribox(page);
  await openDock(page, 'Controls');
  await settled(unit); // reads from connecting are answered, so none lands after a tap with the old tempo
  await openTempo(page);
  const bpm = page.getByRole('spinbutton', { name: 'BPM' });
  await expect(bpm).not.toHaveValue('142');
  for (const tapped of [50, 63, 142]) {
    await fromUnit(page, unit.tapTempo(tapped)); // the unit keeps the tapped tempo: the editor's flush reads see it too
    await expect(bpm).toHaveValue(String(tapped));
  }
});

test('a CTRL card checks what it holds and lights those of them that are on, following a press on the unit', async ({ page, unit }) => {
  await connectMatribox(page);
  await openDock(page, 'Controls');
  const card = page.getByRole('region', { name: 'Footswitches and CTRL (stomp mode)' }).getByRole('group', { name: 'CTRL 1' });
  const chain = parseMbPreset(unit.editBuffer).chain;
  const chips = card.getByRole('switch');
  const lit = () => chips.evaluateAll((els) => els.map((el) => el.classList.contains('is-lit')));
  const holds = async () => await chips.evaluateAll((els) => els.map((el) => el.getAttribute('aria-checked') === 'true'));
  // Only a block CTRL 1 holds is lit, and only while it is on.
  const heldNow = await holds();
  await expect.poll(lit).toEqual(chain.map((b, i) => heldNow[i]! && b.on));
  // A CTRL press on the unit flips every block it holds: the lights follow, what CTRL 1 holds does not change.
  const held = await chips.evaluateAll((els) => els.map((el) => el.getAttribute('aria-checked')));
  const flipped = chain.map((b) => !b.on);
  const states = Array.from({ length: 12 }, (_, slot) => (flipped[chain.findIndex((b) => b.slot === slot)] ? 1 : 0));
  await settled(unit);
  await fromUnit(page, unit.footswitchPress(states));
  await expect.poll(lit).toEqual(flipped.map((on, i) => heldNow[i]! && on));
  expect(await chips.evaluateAll((els) => els.map((el) => el.getAttribute('aria-checked')))).toEqual(held);
});

test('a model chosen from a menu opened before a reload began is changed once the reload ends, not dropped', async ({ page, unit }) => {
  await connectMatribox(page);
  const drive = await blockPanel(page, 2, 'DRV');
  await settled(unit);
  const model = drive.getByRole('button', { name: '2. DRV model' });
  await model.click();

  // The unit's replies are held, so the reload the expression pedal causes stays in flight (busy).
  await page.evaluate(() => {
    const send = window.__pedalSend;
    const held = new Promise<void>((release) => Object.assign(window, { __release: release }));
    window.__pedalSend = async (port, bytes) => {
      await held;
      return send(port, bytes);
    };
  });
  await fromUnit(page, replyFrames(wrapMbMessage(1, 0x10, [0x08, 0x00, 0x05, 0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, ...new Uint8Array(12)]))[0] as Uint8Array);
  await expect(drive.getByRole('switch', { name: '2. DRV off' })).toBeDisabled();
  await page.getByRole('option', { name: optionName(MODELS.od) }).click();

  await page.evaluate(() => (window as unknown as { __release: () => void }).__release());
  await expect(model).toContainText(MODELS.od.name);
  expect(parseMbPreset(unit.editBuffer).chain[1]!.fxid).toBe(MODELS.od.fxid);
  await expect(model).toBeEnabled();
});
