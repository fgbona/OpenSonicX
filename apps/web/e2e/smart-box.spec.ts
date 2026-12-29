import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import {
  applyEdit,
  buildFrame,
  chunkFrames,
  irClearBlob,
  profileClearBlob,
  selectModel,
  setParam,
  setAmpMode,
  decodeGlobals,
  smartBoxExpKnob,
  decodePreset,
  encodePreset,
  factoryReset,
  findModel,
  fromHex,
  parseFrame,
  parseMatriboxPrst,
  parsePrstFile,
  parseSmartBoxPrst,
  parseMbPreset,
  presetFile,
  smartBoxCatalog,
  toHex,
  writeMatriboxPrst,
  writePocketMasterPrst,
  writeSmartBoxPrst,
} from '@pocket-master/core';
import { FakeMatribox } from '../../../packages/core/test/fake-matribox.ts';
import { FakePedal } from '../../../packages/core/test/fake-pedal.ts';
import { expect, loadedPreset, openDock, openMore, test } from './fixtures.ts';
import type { SysexPedal } from './sysex-pedal.ts';

/** A Smart Box plugged in (firmware V1.0.6 shape): every write on its allowlist, plus the slot delete and factory reset behind their typed confirmation. */
test.use({ plugged: ['Smart Box'] });

const EDIT_BUFFER = 0x41;
const NAMES = 0x40;
const STORED = 0x4f;
const CURRENT_PRESET = 0x43;
const PICK = 'Choose a Pocket Master preset file (.json or .prst)';
const TWD_P_1X10 = 0x0a000002;
/** The IRON-LEAD fixture (a Pocket Master preset) with its IR set to TWD-P 1x10, which the Smart Box lacks. */
function twdPFile() {
  const json = JSON.parse(readFileSync(new URL('../../../packages/core/test/fixtures/preset-files/v1-iron-lead.json', import.meta.url), 'utf8'));
  const preset = applyEdit(decodePreset(fromHex(json.payload)), { kind: 'model', module: 4, code: TWD_P_1X10 });
  return { name: 'twd-lead.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(presetFile(encodePreset(preset), 'TWD LEAD'))) };
}
const storedBackups = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('pocket-master-editor.backups.v1') ?? '[]') as { kind: string; slots: { label: string; pedal?: string }[] }[]);
/** The saves the unit received, as "index name". */
const saves = (pedal: SysexPedal) => pedal.pedal.received.filter((r) => r.startsWith('save ')).map((r) => r.slice(5));
/** The dock's tabs (Controls…) show from this width up; below it every panel is stacked on the page. */
const WIDE = { width: 1440, height: 900 };
const amp = (page: Page) => page.locator('section.block-amp');
const fromUnit = (page: Page, payload: number[]) => page.evaluate((bytes) => window.__midi.receive('Smart Box', bytes), Array.from(buildFrame(payload)));
const f32 = (v: number) => Array.from(new Uint8Array(Float32Array.of(v).buffer));
/** What the simulated unit holds now, decoded. */
const onUnit = (pedal: SysexPedal) => decodePreset(pedal.pedal.editBuffer, 'smart-box');
const ampOnUnit = (pedal: SysexPedal) => onUnit(pedal).chain.find((b) => b.key === 'amp')!;
/** Edit-buffer reads after the first `since`: the read-back of an edit. */
const readBacks = (pedal: SysexPedal, since: number) => pedal.reads.slice(since).filter((k) => k === EDIT_BUFFER).length;

/**
 * The reads after the first `since`, without the link's idle probe: a lone current-preset read
 * (12 43) every 5 s (core link.ts, startHeartbeat), which on a slow machine falls inside the window a
 * test measures. A re-read caused by a notice also reads the edit buffer (0x41), so this hides none.
 */
const readsSince = (pedal: SysexPedal, since: number) => pedal.reads.slice(since).filter((k) => k !== CURRENT_PRESET);

async function open(page: Page, pedal: SysexPedal) {
  await page.goto('/');
  await expect(loadedPreset(page, pedal)).toBeVisible();
}

test('a Smart Box is found by its port name, with no test-phase notice', async ({ page, pedal }) => {
  await open(page, pedal);
  await expect(page.locator('.brand-pedal')).toContainText('Smart Box');
  await expect(page.getByText(/enabled for testing|still blocked|test version/)).toHaveCount(0);
  await expect(page.locator('main p.notice')).toHaveCount(0);
  await expect(page.getByText(/the editor was tested on/)).toHaveCount(0);
  expect(pedal.writes).toEqual([]);
});

test('the preset list, the chain and a Smart Box-only model are read', async ({ page, pedal }) => {
  await open(page, pedal);
  await expect(page.getByRole('button', { name: new RegExp(pedal.pedal.names[0]!) }).first()).toBeVisible();
  await expect(amp(page).getByText('Supero 2 OD')).toBeVisible();
  await expect(amp(page).getByRole('slider', { name: /gain1/i })).toBeVisible();
  await expect(page.getByText('Flash').first()).toBeVisible();
});

test('the editor follows the unit: a knob and a preset switch made on it', async ({ page, pedal }) => {
  await open(page, pedal);
  await fromUnit(page, [0x12, 0x48, 3, 0, 0, 0, 0, 0, 0, 0, ...f32(77)]);
  await expect(amp(page).getByRole('slider', { name: /gain1/i })).toHaveAttribute('aria-valuenow', '77');
  pedal.pedal.current = 3;
  pedal.pedal.editBuffer = pedal.pedal.slots[3]!.slice();
  await fromUnit(page, [0x12, 0x43, 3, 0, 0, 0]);
  await expect(page.getByRole('heading', { name: new RegExp(`P04\\s*${pedal.pedal.names[3]}`) })).toBeVisible();
  expect(pedal.writes).toEqual([]);
});

/** Lets the editor's settle timers (re-read 250 ms, read-back 400 ms) run out. */
const settle = (page: Page) => page.waitForTimeout(1200);
const knob = (value: number) => [0x12, 0x48, 3, 0, 0, 0, 0, 0, 0, 0, ...f32(value)];

test('a knob notice from the unit is followed with no read at all', async ({ page, pedal }) => {
  await open(page, pedal);
  await settle(page);
  const reads = pedal.reads.length;
  await fromUnit(page, knob(77));
  await expect(amp(page).getByRole('slider', { name: /gain1/i })).toHaveAttribute('aria-valuenow', '77');
  await settle(page);
  expect(readsSince(pedal, reads)).toEqual([]);
});

test('a block switch notice from the unit is followed with no read at all', async ({ page, pedal }) => {
  await open(page, pedal);
  await settle(page);
  const reads = pedal.reads.length;
  await fromUnit(page, [0x12, 0x49, 3, 0, 0, 0, 0, 0, 0, 0]);
  await expect(amp(page).getByRole('switch', { name: 'AMP off' })).toHaveAttribute('aria-checked', 'false');
  await fromUnit(page, [0x12, 0x45, 1]);
  await settle(page);
  expect(readsSince(pedal, reads)).toEqual([]);
});

test('ten knob notices in a burst cause no read', async ({ page, pedal }) => {
  await open(page, pedal);
  await settle(page);
  const reads = pedal.reads.length;
  for (let i = 1; i <= 10; i += 1) await fromUnit(page, knob(40 + i));
  await expect(amp(page).getByRole('slider', { name: /gain1/i })).toHaveAttribute('aria-valuenow', '50');
  await settle(page);
  expect(readsSince(pedal, reads)).toEqual([]);
});

test('a preset switch on the unit is re-read once, and a burst of them once', async ({ page, pedal }) => {
  await open(page, pedal);
  await settle(page);
  let reads = pedal.reads.length;
  pedal.pedal.current = 3;
  pedal.pedal.editBuffer = pedal.pedal.slots[3]!.slice();
  await fromUnit(page, [0x12, 0x43, 3, 0, 0, 0]);
  await expect(page.getByRole('heading', { name: new RegExp(`P04\\s*${pedal.pedal.names[3]}`) })).toBeVisible();
  await settle(page);
  expect(pedal.reads.slice(reads).filter((k) => k === EDIT_BUFFER)).toHaveLength(1);
  reads = pedal.reads.length;
  for (const i of [4, 5, 6, 7, 6]) {
    pedal.pedal.current = i;
    pedal.pedal.editBuffer = pedal.pedal.slots[i]!.slice();
    await fromUnit(page, [0x12, 0x43, i, 0, 0, 0]);
  }
  await expect(page.getByRole('heading', { name: new RegExp(`P07\\s*${pedal.pedal.names[6]}`) })).toBeVisible();
  await settle(page);
  expect(pedal.reads.slice(reads).filter((k) => k === EDIT_BUFFER)).toHaveLength(1);
  expect(pedal.reads.slice(reads).includes(STORED)).toBe(false);
});

const CHAIN_NOTICE = [0x12, 0x44, 1, 0, 2, 3, 4, 5, 6, 7, 8, 9];

test('a chain order notice (12 44) from the unit is re-read once after it settles, and a burst of five once', async ({ page, pedal }) => {
  await open(page, pedal);
  await settle(page);
  let reads = pedal.reads.length;
  await fromUnit(page, CHAIN_NOTICE);
  await settle(page);
  expect(pedal.reads.slice(reads).filter((k) => k === EDIT_BUFFER)).toHaveLength(1);
  reads = pedal.reads.length;
  for (let i = 0; i < 5; i += 1) await fromUnit(page, CHAIN_NOTICE);
  await settle(page);
  expect(pedal.reads.slice(reads).filter((k) => k === EDIT_BUFFER)).toHaveLength(1);
  expect(pedal.reads.slice(reads).includes(STORED)).toBe(false);
});

test('12 1B 01 is re-read once; the flash-write notices 12 1B 03 and 04 cause no read', async ({ page, pedal }) => {
  await open(page, pedal);
  await settle(page);
  const reads = pedal.reads.length;
  await fromUnit(page, [0x12, 0x1b, 3, 0, 0, 0]);
  await fromUnit(page, [0x12, 0x1b, 4, 0, 0, 0]);
  await settle(page);
  expect(readsSince(pedal, reads)).toEqual([]);
  await fromUnit(page, [0x12, 0x1b, 1, 0, 0, 0]);
  await settle(page);
  expect(pedal.reads.slice(reads).filter((k) => k === EDIT_BUFFER)).toHaveLength(1);
});

test('a footswitch toggle in stomp mode (12 4E, on/off mask) is re-read once, and a burst of them once', async ({ page, pedal }) => {
  await open(page, pedal);
  await settle(page);
  let reads = pedal.reads.length;
  await fromUnit(page, [0x12, 0x4e, 0xbd, 0x01, 0, 0]);
  await settle(page);
  expect(pedal.reads.slice(reads).filter((k) => k === EDIT_BUFFER)).toHaveLength(1);
  reads = pedal.reads.length;
  for (let i = 0; i < 5; i += 1) await fromUnit(page, [0x12, 0x4e, 0x7d, 0, 0, 0]);
  await settle(page);
  expect(pedal.reads.slice(reads).filter((k) => k === EDIT_BUFFER)).toHaveLength(1);
  expect(pedal.reads.slice(reads).includes(STORED)).toBe(false);
});

test('a footswitch toggle shows at once, before the re-read, which then settles the screen', async ({ page, pedal }) => {
  await open(page, pedal);
  await settle(page);
  const ampSwitch = amp(page).getByRole('switch', { name: /^AMP (on|off)$/ });
  await expect(ampSwitch).toHaveAttribute('aria-checked', 'true');
  const reads = pedal.reads.length;
  // Off (bit 3 clear) and on again within the 250 ms the re-read waits: both must reach the screen.
  const seen = await page.evaluate(
    async (frames) => {
      const shown: (string | null)[] = [];
      for (const frame of frames) {
        window.__midi.receive('Smart Box', frame);
        await new Promise((done) => setTimeout(done, 60));
        shown.push(document.querySelector('section.block-amp [role="switch"]')?.getAttribute('aria-checked') ?? null);
      }
      return shown;
    },
    [0xb7, 0xbf, 0xb7].map((low) => Array.from(buildFrame([0x12, 0x4e, low, 0x01, 0, 0]))),
  );
  expect(seen).toEqual(['false', 'true', 'false']);
  // The simulated unit never switched it, so the re-read brings it back on.
  await settle(page);
  await expect(ampSwitch).toHaveAttribute('aria-checked', 'true');
  expect(pedal.reads.slice(reads).filter((k) => k === EDIT_BUFFER)).toHaveLength(1);
});

test('a knob turn is sent and read back', async ({ page, pedal }) => {
  await open(page, pedal);
  const gain = amp(page).getByRole('slider', { name: /gain1/i });
  const before = Number(await gain.getAttribute('aria-valuenow'));
  const reads = pedal.reads.length;
  await gain.focus();
  await page.keyboard.press('ArrowUp');
  await expect(gain).toHaveAttribute('aria-valuenow', String(before + 1));
  await expect.poll(() => readBacks(pedal, reads)).toBeGreaterThan(0);
  expect(ampOnUnit(pedal).params.find((p) => p.alg === 0)?.value).toBe(before + 1);
  await expect(page.locator('p.alert')).toHaveCount(0);
});

test('a block switched off is sent and read back', async ({ page, pedal }) => {
  await open(page, pedal);
  const reads = pedal.reads.length;
  await amp(page).getByRole('switch', { name: 'AMP on' }).click();
  await expect(amp(page).getByRole('switch', { name: 'AMP off' })).toHaveAttribute('aria-checked', 'false');
  await expect.poll(() => readBacks(pedal, reads)).toBeGreaterThan(0);
  expect(ampOnUnit(pedal).on).toBe(false);
  await expect(page.locator('p.alert')).toHaveCount(0);
});

test('a model swap is sent and read back', async ({ page, pedal }) => {
  await open(page, pedal);
  const reads = pedal.reads.length;
  await amp(page).locator('.picker-button').click();
  await page.getByRole('option', { name: /^Brit 800\b/ }).click();
  await expect(amp(page).getByText('Brit 800')).toBeVisible();
  await expect.poll(() => readBacks(pedal, reads)).toBeGreaterThan(0);
  expect(ampOnUnit(pedal).model).toBe('Brit 800');
  await expect(page.locator('p.alert')).toHaveCount(0);
  // Undo sends only allowed writes (the model back, then its parameters), read back too.
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(amp(page).getByText('Supero 2 OD')).toBeVisible();
  await expect.poll(() => ampOnUnit(pedal).model).toBe('Supero 2 OD');
});

test('a preset is selected after the discard question and checked against the unit', async ({ page, pedal }) => {
  await open(page, pedal);
  await amp(page).getByRole('switch', { name: 'AMP on' }).click();
  await page.getByRole('button', { name: /Load P10/ }).click();
  await page.getByRole('dialog', { name: 'Discard the changes?' }).getByRole('button', { name: 'Discard and load' }).click();
  await expect(page.getByRole('heading', { name: new RegExp(`P10\\s*${pedal.pedal.names[9]}`) })).toBeVisible();
  expect(pedal.pedal.current).toBe(9);
  expect(pedal.reads).toContain(0x4f); // the stored P10, compared with the loaded edit buffer
  await expect(page.locator('p.alert')).toHaveCount(0);
});

test('a write the unit did not take is named, and the screen shows what the unit holds', async ({ page, pedal }) => {
  await open(page, pedal);
  pedal.pedal.options.ignores = 0x48; // the unit acknowledges knob writes but keeps its value
  const gain = amp(page).getByRole('slider', { name: /gain1/i });
  const before = await gain.getAttribute('aria-valuenow');
  await gain.focus();
  await page.keyboard.press('ArrowUp');
  await expect(page.locator('p.alert').first()).toContainText('Smart Box: the unit did not take AMP Gain1.');
  await expect(gain).toHaveAttribute('aria-valuenow', before!);
  // Sent once, never again on its own.
  expect(pedal.writes).toHaveLength(1);
});

test('a preset load that lands elsewhere is named', async ({ page, pedal }) => {
  await open(page, pedal);
  pedal.pedal.options.wrongSelect = true; // loads P11 instead of P10
  await page.getByRole('button', { name: /Load P10/ }).click();
  await expect(page.locator('p.alert').first()).toContainText('Smart Box: the unit did not load P10 (it is on P11).');
  expect(pedal.writes).toHaveLength(1);
});

test('save, copy and Organize are enabled', async ({ page, pedal }) => {
  await open(page, pedal);
  for (const name of ['Save…', 'Copy…', 'Organize…', 'Tuner']) await expect(page.getByRole('button', { name, exact: true })).toBeEnabled();
  await expect(page.getByRole('slider', { name: 'Volume' })).not.toHaveAttribute('aria-disabled', 'true');
});

test('a delay Sync and Trail are toggled with 11 48 and read back', async ({ page, pedal }) => {
  await open(page, pedal);
  await page.getByRole('button', { name: /^Edit DLY:/ }).click();
  const dly = page.locator('section.block-dly');
  const unitDly = () => onUnit(pedal).chain.find((b) => b.key === 'dly')!;
  for (const name of ['Sync', 'Trail']) {
    const sw = dly.getByRole('switch', { name });
    await expect(sw).toBeEnabled();
    const before = (await sw.getAttribute('aria-checked')) === 'true';
    const alg = unitDly().params.find((p) => p.name === name)!.alg;
    const reads = pedal.reads.length;
    const writes = pedal.writes.length;
    await sw.click();
    await expect(sw).toHaveAttribute('aria-checked', String(!before));
    await expect.poll(() => readBacks(pedal, reads)).toBeGreaterThan(0);
    expect(pedal.writes.length).toBe(writes + 1);
    const payload = parseFrame(fromHex(pedal.writes[writes]!)).payload;
    expect(Array.from(payload.subarray(0, 2))).toEqual([0x11, 0x48]);
    expect(new DataView(payload.buffer, payload.byteOffset).getUint32(2, true)).toBe(7); // the DLY module
    expect(new DataView(payload.buffer, payload.byteOffset).getUint32(6, true)).toBe(alg);
    expect(unitDly().params.find((p) => p.alg === alg)!.value >= 0.5).toBe(!before);
  }
  await expect(page.locator('p.alert')).toHaveCount(0);
});

test('a delay Sync shows the division the unit stores in Time, writes an index, and the ms come back', async ({ page, pedal }) => {
  await pedal.pedal.sendEdits([setParam(7, 3, 0), setParam(7, 1, 650)]); // Sync off, Time 650 ms on the unit
  await open(page, pedal);
  await page.getByRole('button', { name: /^Edit DLY:/ }).click();
  const dly = page.locator('section.block-dly');
  const unitTime = () =>
    onUnit(pedal)
      .chain.find((b) => b.key === 'dly')!
      .params.find((p) => p.alg === 1)!.value;
  await expect(dly.getByRole('slider', { name: 'Time' })).toHaveAttribute('aria-valuetext', '650 ms');
  await dly.getByRole('switch', { name: 'Sync' }).click();
  // The unit stores 1/4 (index 4) in Time; the editor shows the division, not ms.
  const time = dly.getByRole('combobox', { name: 'Time (sync)' });
  await expect(time).toHaveText('1/4');
  expect(unitTime()).toBe(4);
  // The menu alone shows the division: no separate value label above it.
  await expect(
    dly
      .locator('.editor-toggle')
      .filter({ has: page.getByRole('combobox', { name: 'Time (sync)' }) })
      .locator('.knob-value'),
  ).toHaveCount(0);
  const writes = pedal.writes.length;
  await time.click();
  await dly.getByRole('option', { name: '1/8', exact: true }).click();
  await expect.poll(() => pedal.writes.length).toBe(writes + 1);
  const sent = parseFrame(fromHex(pedal.writes[writes]!)).payload;
  expect(new DataView(sent.buffer, sent.byteOffset).getFloat32(10, true)).toBe(7);
  expect(unitTime()).toBe(7);
  // Sync off: the unit brings its own ms back; the read-back puts them on screen.
  await dly.getByRole('switch', { name: 'Sync' }).click();
  await expect(dly.getByRole('slider', { name: 'Time' })).toHaveAttribute('aria-valuetext', '650 ms');
  await expect(page.locator('p.alert')).toHaveCount(0);
});

test('a Sync the unit did not take shows the usual not-taken notice', async ({ page, pedal }) => {
  await open(page, pedal);
  pedal.pedal.options.ignores = 0x48;
  await page.getByRole('button', { name: /^Edit DLY:/ }).click();
  const sync = page.locator('section.block-dly').getByRole('switch', { name: 'Sync' });
  const before = await sync.getAttribute('aria-checked');
  await sync.click();
  await expect(page.locator('p.alert').first()).toContainText('Smart Box: the unit did not take DLY Sync.');
  await expect(sync).toHaveAttribute('aria-checked', before!);
});

/** The payload of a frame the unit received, as hex (the wire splits every byte into two nibbles). */
const payloadOf = (frame: string) => toHex(parseFrame(fromHex(frame)).payload);
const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');
const settings = (page: Page) => page.getByRole('region', { name: 'Global options' });
const openSettings = async (page: Page) => {
  await openMore(page);
  await page.getByRole('button', { name: 'Global options', exact: true }).click();
  await expect(settings(page).getByRole('slider', { name: 'Master' })).toBeVisible();
};

test('the tuner sends the Control Change 58 on and off and nothing else', async ({ page, pedal }) => {
  await open(page, pedal);
  const tuner = page.getByRole('button', { name: 'Tuner', exact: true });
  await tuner.click();
  await expect(tuner).toHaveAttribute('aria-pressed', 'true');
  await tuner.click();
  await expect(tuner).toHaveAttribute('aria-pressed', 'false');
  expect(pedal.controls).toEqual(['B0 3A 7F', 'B0 3A 00']);
  expect(pedal.writes).toEqual(['B0 3A 7F', 'B0 3A 00']);
});

test('the preset BPM is sent and read back; a BPM the unit kept is named', async ({ page, pedal }) => {
  await open(page, pedal);
  const bpm = page.getByRole('slider', { name: 'BPM' });
  const before = Number(await bpm.getAttribute('aria-valuenow'));
  const reads = pedal.reads.length;
  await bpm.focus();
  await page.keyboard.press('ArrowUp');
  await expect(bpm).toHaveAttribute('aria-valuenow', String(before + 1));
  await expect.poll(() => readBacks(pedal, reads)).toBeGreaterThan(0);
  expect(onUnit(pedal).bpm).toBe(before + 1);
  await expect(page.locator('p.alert')).toHaveCount(0);
  // A unit that acknowledges the write but keeps its BPM (as the Pocket Master's does).
  pedal.pedal.options.ignores = 0x42;
  await page.keyboard.press('ArrowUp');
  await expect(page.locator('p.alert').first()).toContainText('Smart Box: the unit did not take preset BPM.');
  await expect(bpm).toHaveAttribute('aria-valuenow', String(before + 1));
});

test('a tempo notice from the unit (tap tempo) moves the BPM knob with no read and no write', async ({ page, pedal }) => {
  await open(page, pedal);
  await settle(page);
  const bpm = page.getByRole('slider', { name: 'BPM' });
  const reads = pedal.reads.length;
  const writes = pedal.writes.length;
  // 12 42 02 20 04 00 <u32 LE>: 143, then 260.
  await fromUnit(page, [0x12, 0x42, 0x02, 0x20, 0x04, 0x00, 0x8f, 0, 0, 0]);
  await expect(bpm).toHaveAttribute('aria-valuenow', '143');
  await fromUnit(page, [0x12, 0x42, 0x02, 0x20, 0x04, 0x00, 0x04, 0x01, 0, 0]);
  await expect(bpm).toHaveAttribute('aria-valuenow', '260');
  await settle(page);
  expect(readsSince(pedal, reads)).toEqual([]);
  expect(pedal.writes.slice(writes)).toEqual([]);
});

test('a block is put on a footswitch and read back; a footswitch write the unit ignored is named', async ({ page, pedal }) => {
  await page.setViewportSize(WIDE);
  await open(page, pedal);
  await openDock(page, 'Controls');
  const fs1 = page.getByRole('button', { name: 'FS1 toggles DRV' });
  await expect(fs1).toHaveAttribute('aria-pressed', 'false');
  const reads = pedal.reads.length;
  await fs1.click();
  await expect(fs1).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => readBacks(pedal, reads)).toBeGreaterThan(0);
  expect(onUnit(pedal).footswitch).toEqual({ fs1: 1 << 2, fs2: 0 });
  await expect(page.locator('p.alert')).toHaveCount(0);
  // The unit acknowledges the next write and keeps its masks.
  pedal.pedal.options.ignores = 0x4d;
  const fs2 = page.getByRole('button', { name: 'FS2 toggles DLY' });
  await fs2.click();
  await expect(page.locator('p.alert').first()).toContainText('Smart Box: the unit did not take DLY FS2.');
  await expect(fs2).toHaveAttribute('aria-pressed', 'false');
  expect(onUnit(pedal).footswitch).toEqual({ fs1: 1 << 2, fs2: 0 });
});

test('Tap and the footswitch presses send CC 70, 71 and 72, and the screen follows what the unit reports', async ({ page, pedal }) => {
  await page.setViewportSize(WIDE);
  await open(page, pedal);
  await page.getByRole('button', { name: 'Tap', exact: true }).click();
  await expect.poll(() => pedal.controls).toEqual(['B0 46 7F']);
  await fromUnit(page, [0x12, 0x42, 0x02, 0x20, 0x04, 0x00, 0x8f, 0, 0, 0]);
  await expect(page.getByRole('slider', { name: 'BPM' })).toHaveAttribute('aria-valuenow', '143');
  await openDock(page, 'Controls');
  await page.getByRole('button', { name: 'Press FS1' }).click();
  await page.getByRole('button', { name: 'Press FS2' }).click();
  await expect.poll(() => pedal.controls).toEqual(['B0 46 7F', 'B0 47 7F', 'B0 48 7F']);
  await expect(page.locator('p.alert')).toHaveCount(0);
});

test('Preset mode and Stomp mode send CC 29 = 0 and 127, and neither shows as the current mode', async ({ page, pedal }) => {
  await page.setViewportSize(WIDE);
  await open(page, pedal);
  await openDock(page, 'Controls');
  const mode = page.getByRole('group', { name: 'Footswitch mode' });
  await mode.getByRole('button', { name: 'Stomp mode' }).click();
  await mode.getByRole('button', { name: 'Preset mode' }).click();
  await expect.poll(() => pedal.controls).toEqual(['B0 1D 7F', 'B0 1D 00']);
  await expect(mode.locator('[aria-pressed]')).toHaveCount(0);
  await expect(page.locator('p.alert')).toHaveCount(0);
});

test('a footswitch holds at most three blocks: the fourth toggle is disabled and sends nothing', async ({ page, pedal }) => {
  await page.setViewportSize(WIDE);
  await open(page, pedal);
  await openDock(page, 'Controls');
  for (const block of ['DRV', 'AMP', 'DLY']) {
    await page.getByRole('button', { name: `FS1 toggles ${block}` }).click();
    await expect(page.getByRole('button', { name: `FS1 toggles ${block}` })).toHaveAttribute('aria-pressed', 'true');
  }
  await expect(page.locator('p.alert')).toHaveCount(0);
  expect(onUnit(pedal).footswitch?.fs1).toBe((1 << 2) | (1 << 3) | (1 << 7));
  // The fourth block cannot be added to FS1 from the UI; FS2 is still free; a block on FS1 can be taken off.
  const full = page.getByRole('button', { name: 'FS1 toggles RVB' });
  await expect(full).toBeDisabled();
  await expect(full).toHaveAttribute('title', 'FS1 already controls 3 blocks (the Smart Box maximum)');
  await expect(page.getByRole('button', { name: 'FS2 toggles RVB' })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'FS1 toggles DLY' })).toBeEnabled();
  const writes = pedal.writes.length;
  await full.click({ force: true });
  expect(pedal.writes.length).toBe(writes);
  expect(onUnit(pedal).footswitch?.fs1).toBe((1 << 2) | (1 << 3) | (1 << 7));
});

test('Global options: a setting is written and read back, and a setting the unit kept is named', async ({ page, pedal }) => {
  await open(page, pedal);
  await openSettings(page);
  const region = settings(page);
  const master = region.getByRole('slider', { name: 'Master' });
  await expect(master).toHaveAttribute('aria-valuenow', '60');
  const reads = pedal.reads.length;
  await master.focus();
  await page.keyboard.press('ArrowUp');
  await expect(master).toHaveAttribute('aria-valuenow', '61');
  // Before the write the editor reads the settings, after it once more, and compares every record.
  await expect.poll(() => pedal.reads.slice(reads).filter((k) => k === 0x10).length).toBeGreaterThanOrEqual(2);
  expect(decodeGlobals(pedal.globals)!.masterVolume).toBe(61);
  await expect(page.locator('p.alert')).toHaveCount(0);
  // Backlight is 0..10 on the Smart Box (the unit reports 5).
  const backlight = region.getByRole('slider', { name: 'Backlight' });
  await expect(backlight).toHaveAttribute('aria-valuemax', '10');
  await expect(backlight).toHaveAttribute('aria-valuenow', '5');
  // A setting the unit acknowledges but keeps.
  pedal.ignoresGlobals = true;
  await master.focus();
  await page.keyboard.press('ArrowUp');
  await expect(page.locator('p.alert').first()).toContainText('Smart Box: not applied: Master.');
  await expect(master).toHaveAttribute('aria-valuenow', '61'); // the dialog read the unit again
  expect(pedal.writes.filter((w) => hex(factoryReset()) === w)).toEqual([]);
});

test('Global options: the factory reset needs RESET typed, then sends exactly the 11 3F frame, once', async ({ page, pedal }) => {
  await open(page, pedal);
  await openSettings(page);
  const region = settings(page);
  // Folded under Advanced: the red button shows only once that group is opened.
  await expect(region.getByRole('button', { name: 'Factory reset' })).toBeHidden();
  await region.locator('summary', { hasText: 'Advanced' }).click();
  await region.getByRole('button', { name: 'Factory reset' }).click();
  await expect(region.getByText('Smart Box: do this over USB, not Bluetooth.', { exact: false })).toBeVisible();
  const confirm = region.getByRole('button', { name: 'Reset the pedal' });
  const word = region.getByRole('textbox', { name: 'Type RESET to confirm' });
  await expect(confirm).toBeDisabled();
  await word.fill('reset');
  await expect(confirm).toBeDisabled();
  await word.fill('RESE');
  await expect(confirm).toBeDisabled();
  expect(pedal.writes).toEqual([]);
  await word.fill('RESET');
  await confirm.click();
  await expect.poll(() => pedal.writes.length).toBe(1);
  expect(pedal.writes).toEqual(['F0 04 0B 00 01 00 00 00 02 01 01 03 0F F7']);
});

test('Global options: USB recording and re-amp are written as settings 11 11, each read back', async ({ page, pedal }) => {
  await open(page, pedal);
  await openSettings(page);
  const region = settings(page);
  await region.getByRole('radio', { name: 'Dry', exact: true }).click();
  await expect.poll(() => decodeGlobals(pedal.globals)!.mode).toBe(0);
  await region.getByRole('radiogroup', { name: 'Re-amp' }).getByRole('radio', { name: 'On' }).click();
  await expect.poll(() => decodeGlobals(pedal.globals)!.reamp).toBe(1);
  await expect(page.locator('p.alert')).toHaveCount(0);
  // Exactly two writes went out, both settings; nothing else, no reset.
  await expect.poll(() => pedal.writes.length).toBe(2);
  expect(pedal.writes.every((w) => payloadOf(w).startsWith('11 11 '))).toBe(true);
  expect(pedal.writes).not.toContain(hex(factoryReset()));
});

test('EXP/FS: the type and the footswitch targets are read back and survive a reload; the EXP target is not reported', async ({ page, pedal }) => {
  await page.setViewportSize(WIDE);
  await open(page, pedal);
  await openDock(page, 'Controls');
  const region = page.getByRole('region', { name: 'EXP / FS jack' });
  await expect(region.getByRole('radio', { name: 'EXP', exact: true })).toBeVisible();
  await expect(region.getByText(/does not report the expression pedal target/)).toBeVisible();
  // Each block target names the knob the pedal moves in the loaded preset; VOL has none.
  const targets = region.getByLabel('Target').locator('option');
  await expect(targets.filter({ hasText: /^VOL$/ })).toHaveCount(1);
  for (const target of ['DRV', 'RVB'] as const) {
    const { knob, model } = smartBoxExpKnob(onUnit(pedal), target)!;
    await expect(targets.filter({ hasText: `${target}: ${knob} (${model})` })).toHaveCount(1);
  }
  await region.getByRole('radio', { name: 'Dual FS' }).click();
  await expect.poll(() => decodeGlobals(pedal.globals)!.expFsType).toBe(2);
  // What the unit holds (08 04 of its reply), not "Not set".
  await expect(region.getByLabel('Function 1').locator('option:checked')).toHaveText('CTRL 1');
  await expect(region.getByLabel('Function 2').locator('option:checked')).toHaveText('CTRL 2');
  await expect(region.getByText(/does not report/)).toHaveCount(0);
  await region.getByLabel('Function 1').selectOption({ label: 'Tuner' });
  await region.getByLabel('Function 2').selectOption({ label: 'DLY' });
  await expect.poll(() => pedal.targets.length).toBe(2);
  expect(pedal.targets.map(payloadOf)).toEqual(['11 16 02 11', '11 16 04 0A']);
  await expect(page.locator('p.alert')).toHaveCount(0);
  await region.getByRole('radio', { name: 'Single FS' }).click();
  await expect(region.getByLabel('Target').locator('option:checked')).toHaveText('Tap Tempo');
  await region.getByRole('radio', { name: 'Dual FS' }).click();
  await expect(region.getByLabel('Function 1').locator('option:checked')).toHaveText('Tuner');

  await page.reload();
  await expect(loadedPreset(page, pedal)).toBeVisible();
  await openDock(page, 'Controls');
  const again = page.getByRole('region', { name: 'EXP / FS jack' });
  await expect(again.getByRole('radio', { name: 'Dual FS' })).toHaveAttribute('aria-checked', 'true');
  await expect(again.getByLabel('Function 1').locator('option:checked')).toHaveText('Tuner');
  await expect(again.getByLabel('Function 2').locator('option:checked')).toHaveText('DLY');
  expect(pedal.writes.filter((w) => payloadOf(w).startsWith('11 3F'))).toEqual([]);
});

test('a save backs the target up first, writes it and reads the names and the stored slot back', async ({ page, pedal }) => {
  await open(page, pedal);
  await amp(page).getByRole('switch', { name: 'AMP on' }).click();
  await page.getByRole('button', { name: 'Save…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Save to a preset slot' });
  await expect(dialog.getByLabel('Slot').locator('option')).toHaveCount(50); // P01..P50: no factory slot
  await dialog.getByLabel('Slot').selectOption('47');
  await dialog.getByLabel('Name').fill('SB SCRATCH');
  const reads = pedal.reads.length;
  await dialog.getByRole('button', { name: 'Save to P48' }).click();
  await expect(page.getByText('Saved to P48 as “SB SCRATCH” and checked on the pedal.')).toBeVisible();
  expect(pedal.pedal.names[47]).toBe('SB SCRATCH');
  expect(decodePreset(pedal.pedal.slots[47]!, 'smart-box').chain.find((b) => b.key === 'amp')!.on).toBe(false);
  // The backup reads the stored slot (12 4F); after the save the names (12 40), the loaded slot (12 41) and the stored slot again.
  const after = pedal.reads.slice(reads);
  expect(after.filter((k) => k === STORED).length).toBeGreaterThanOrEqual(2);
  expect(after.lastIndexOf(STORED)).toBeGreaterThan(after.lastIndexOf(EDIT_BUFFER));
  expect(after.lastIndexOf(NAMES)).toBeGreaterThan(after.indexOf(STORED));
  const backups = await storedBackups(page);
  expect(backups[0]?.slots.map((x) => [x.label, x.pedal])).toEqual([['P48', 'smart-box']]);
  expect(saves(pedal)).toEqual(['47 SB SCRATCH']);
});

test('a rename is a save of the loaded slot under a new name, read back from the names', async ({ page, pedal }) => {
  await open(page, pedal);
  await page.getByRole('button', { name: 'Save…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Save to a preset slot' });
  await dialog.getByLabel('Name').fill('RENAMED');
  await dialog.getByRole('button', { name: 'Save to P09' }).click();
  await expect(page.getByText('Saved to P09 as “RENAMED” and checked on the pedal.')).toBeVisible();
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('heading', { name: /P09\s*RENAMED/ })).toBeVisible();
});

test('a copy backs the destination up first, then reads both slots back', async ({ page, pedal }) => {
  await open(page, pedal);
  await page.getByRole('button', { name: 'Copy…' }).click();
  const copy = page.getByRole('dialog', { name: 'Copy a preset' });
  await expect(copy.getByLabel('Over').locator('option')).toHaveCount(50); // no factory destination
  await copy.getByLabel('Over').selectOption('48');
  await copy.getByRole('button', { name: 'Copy to P49' }).click();
  await expect(copy.getByText(/P49 now holds P09 .*, checked on the pedal\./)).toBeVisible();
  expect(Array.from(pedal.pedal.slots[48]!)).toEqual(Array.from(pedal.pedal.slots[8]!));
  const backups = await storedBackups(page);
  expect(backups[0]?.slots.map((x) => [x.label, x.pedal])).toEqual([['P49', 'smart-box']]);
});

test('the chain order moves with the arrows and is read back', async ({ page, pedal }) => {
  await open(page, pedal);
  const before = onUnit(pedal).chain.map((b) => b.label);
  const reads = pedal.reads.length;
  await page.getByRole('button', { name: 'Move FX2 earlier' }).click();
  await expect.poll(() => readBacks(pedal, reads)).toBeGreaterThan(0);
  expect(onUnit(pedal).chain.map((b) => b.label)).not.toEqual(before);
  await expect(page.locator('p.alert')).toHaveCount(0);
});

test('the preset volume is sent and read back', async ({ page, pedal }) => {
  await open(page, pedal);
  const volume = page.getByRole('slider', { name: 'Volume' });
  const before = Number(await volume.getAttribute('aria-valuenow'));
  const reads = pedal.reads.length;
  await volume.focus();
  await page.keyboard.press('ArrowUp');
  await expect.poll(() => readBacks(pedal, reads)).toBeGreaterThan(0);
  expect(onUnit(pedal).volume).toBe(before + 1);
  await expect(page.locator('p.alert')).toHaveCount(0);
});

test('Organize swaps two slots, each backed up first and read back', async ({ page, pedal }) => {
  test.slow();
  await open(page, pedal);
  const before = pedal.pedal.slots.map((x) => x.slice());
  await page.getByRole('button', { name: 'Organize…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Organize presets' });
  await dialog.getByRole('button', { name: /^Swap P48 .* with another slot$/ }).click();
  await dialog.getByRole('button', { name: /^Swap P48 with P49 / }).click();
  await dialog.getByRole('button', { name: 'Apply…' }).click();
  await dialog.getByRole('button', { name: 'Write 2 slots' }).click();
  await expect(dialog.getByText('Done: 2 slots written.', { exact: false })).toBeVisible({ timeout: 30_000 });
  expect(pedal.pedal.slots[47]).toEqual(before[48]);
  expect(pedal.pedal.slots[48]).toEqual(before[47]);
  const backups = await storedBackups(page);
  expect(backups[0]?.slots.map((x) => [x.label, x.pedal])).toEqual([
    ['P48', 'smart-box'],
    ['P49', 'smart-box'],
  ]);
});

/** A synthetic SonicLink-style file: the simulated unit's loaded preset under `name`. */
const prstFile = (pedal: SysexPedal, fileName: string, name: string) => ({
  name: fileName,
  mimeType: 'application/octet-stream',
  buffer: Buffer.from(writeSmartBoxPrst(pedal.pedal.editBuffer, name)),
});
const backupsRegion = (page: Page) => page.getByRole('region', { name: 'Backups' });

// F3: each backup names its pedal; the list shows the connected pedal's, the others behind All pedals, never restorable here.
test.describe('backups of several pedals', () => {
  const hexOf = (bytes: Uint8Array) => toHex(bytes).replace(/ /g, '');
  const slot = (payload: string, name: string, pedal?: 'smart-box') => ({ index: 30, label: 'P31', name, payload, ...(pedal ? { pedal } : {}) });
  const seed = (page: Page, sb: Uint8Array) => {
    const pm = hexOf(new FakePedal().slots[30]!);
    const list = [
      { format: 'pocket-master-backup', version: 1, kind: 'slot', createdAt: '2026-12-01T10:00:00.000Z', slots: [slot(hexOf(sb), 'SB New', 'smart-box')] },
      // An older Smart Box backup, from before the pedal field: inferred from its models.
      { format: 'pocket-master-backup', version: 1, kind: 'slot', createdAt: '2026-11-30T10:00:00.000Z', slots: [slot(hexOf(sb), 'SB Old')] },
      { format: 'pocket-master-backup', version: 1, kind: 'session', createdAt: '2026-11-29T10:00:00.000Z', slots: [slot(pm, 'PM One'), { ...slot(pm, 'PM Two'), index: 31, label: 'P32' }] },
    ];
    return page.addInitScript((json) => {
      if (!sessionStorage.getItem('seeded')) localStorage.setItem('pocket-master-editor.backups.v1', json);
      sessionStorage.setItem('seeded', '1');
    }, JSON.stringify(list));
  };

  test('each entry has its pedal badge; This pedal is the default and All pedals shows the rest, which cannot be restored', async ({ page, pedal }) => {
    await seed(page, pedal.pedal.slots[30]!);
    await open(page, pedal);
    await openDock(page, 'Backups');
    const region = backupsRegion(page);
    const entries = region.locator('li.backup');
    await expect(region.getByRole('radio', { name: 'This pedal (Smart Box)' })).toHaveAttribute('aria-checked', 'true');
    await expect(entries).toHaveCount(2);
    await expect(entries.filter({ hasText: 'SB New' }).locator('.pedal-badge')).toHaveText('Smart Box');
    await expect(entries.filter({ hasText: 'SB Old' }).locator('.pedal-badge')).toHaveText('Smart Box');
    await expect(entries.filter({ hasText: 'SB Old' }).getByRole('button', { name: 'Restore to P31' })).toBeEnabled();
    await expect(region.getByText('1 of other pedals hidden')).toBeVisible();
    await region.getByRole('radio', { name: 'All pedals' }).click();
    await expect(entries).toHaveCount(3);
    const pm = entries.filter({ hasText: 'All user presets' });
    await expect(pm.locator('.pedal-badge')).toHaveText('Pocket Master');
    await expect(pm.getByRole('button', { name: 'Restore all' })).toBeDisabled();
    await expect(pm.getByText('Made on the Pocket Master: it cannot be restored into the Smart Box', { exact: false })).toBeVisible();
    await pm.locator('summary').click();
    await expect(pm.getByRole('button', { name: 'Restore to P31' })).toBeDisabled();
    // The download names the pedal.
    const download = page.waitForEvent('download');
    await entries.filter({ hasText: 'SB Old' }).getByRole('button', { name: 'Download file' }).click();
    expect((await download).suggestedFilename()).toMatch(/^smart-box-backup-P31-/);
    expect(pedal.writes).toEqual([]);
  });

  test.describe('in Portuguese', () => {
    test.use({ locale: 'pt-BR' });
    test('the badge and the filter read in Portuguese', async ({ page, pedal }) => {
      await seed(page, pedal.pedal.slots[30]!);
      await open(page, pedal);
      await openDock(page, 'Backups');
      const region = backupsRegion(page);
      await expect(region.getByRole('radio', { name: 'Este pedal (Smart Box)' })).toHaveAttribute('aria-checked', 'true');
      await region.getByRole('radio', { name: 'Todos os pedais' }).click();
      const pm = region.locator('li.backup').filter({ hasText: 'Todos os presets de usuário' });
      await expect(pm.locator('.pedal-badge')).toHaveText('Pocket Master');
      await expect(pm.getByText('Feito na Pocket Master: não pode ser restaurado na Smart Box', { exact: false })).toBeVisible();
    });
  });
});

test('a Smart Box .prst picked in Backups opens as a preset import instead of "not a Pocket Master .prst"', async ({ page, pedal }) => {
  await open(page, pedal);
  await openDock(page, 'Backups');
  await backupsRegion(page)
    .locator('input[type=file]')
    .setInputFiles(prstFile(pedal, 'P31-Creamy OD.prst', 'Creamy OD'));
  await expect(page.getByRole('dialog', { name: 'Import a preset' })).toBeVisible();
  await expect(backupsRegion(page).getByText(/“Creamy OD” is a preset file, not a backup/)).toBeVisible();
  await expect(backupsRegion(page).getByRole('alert')).toHaveCount(0);
});

test('P31..P33 are exported together as one .prst each, named like SonicLink, read without loading and nothing written', async ({ page, pedal }) => {
  await open(page, pedal);
  await openDock(page, 'Backups');
  await backupsRegion(page).getByRole('button', { name: 'Export .prst…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Export presets as .prst' });
  await expect(dialog.getByRole('checkbox')).toHaveCount(50);
  const export3 = dialog.getByRole('button', { name: 'Export 3 presets' });
  await expect(dialog.getByRole('button', { name: 'Export 0 presets' })).toBeDisabled();
  for (const slot of ['P31', 'P32', 'P33']) await dialog.getByRole('checkbox', { name: new RegExp(`^${slot} `) }).check();
  const downloads: string[] = [];
  page.on('download', (d) => downloads.push(d.suggestedFilename()));
  const writes = pedal.writes.length;
  await export3.click();
  await expect.poll(() => downloads.length).toBe(3);
  const names = pedal.pedal.names;
  expect(downloads.sort()).toEqual([30, 31, 32].map((i) => `P${i + 1}-${names[i]!.trim() || 'preset'}.prst`).sort());
  expect(pedal.writes.length).toBe(writes);
});

test('two .prst files are imported into chosen slots: each slot is backed up first, then written and read back', async ({ page, pedal }) => {
  test.slow();
  await open(page, pedal);
  await openDock(page, 'Backups');
  const first = prstFile(pedal, 'P31-Creamy OD.prst', 'Creamy OD');
  const second = prstFile(pedal, 'lead.prst', 'Lead Two');
  await backupsRegion(page).locator('input[type=file]').setInputFiles([first, second]);
  const dialog = page.getByRole('dialog', { name: 'Import 2 .prst files' });
  // The file named like an export goes back to its slot; the other waits for a choice.
  await expect(dialog.getByLabel('Slot for P31-Creamy OD.prst')).toHaveValue('30');
  await expect(dialog.getByRole('button', { name: 'Import 2 presets' })).toBeDisabled();
  await dialog.getByLabel('Slot for lead.prst').selectOption('30');
  await expect(dialog.getByRole('alert')).toContainText('same slot: P31');
  await expect(dialog.getByRole('button', { name: 'Import 2 presets' })).toBeDisabled();
  await dialog.getByLabel('Slot for lead.prst').selectOption('31');
  await dialog.getByRole('button', { name: 'Import 2 presets' }).click();
  await expect(dialog.getByText('2 presets written, each checked on the pedal.')).toBeVisible({ timeout: 30_000 });
  expect(pedal.pedal.names[30]).toBe('Creamy OD');
  expect(pedal.pedal.names[31]).toBe('Lead Two');
  expect(saves(pedal)).toEqual(['30 Creamy OD', '31 Lead Two']);
  const backups = await storedBackups(page);
  expect(backups[0]?.slots.map((x) => [x.label, x.pedal])).toEqual([
    ['P31', 'smart-box'],
    ['P32', 'smart-box'],
  ]);
});

test('a Pocket Master file picked in Import converts in one step: TWD-P 1x10 is mapped, never sent, then saved to a slot', async ({ page, pedal }) => {
  await open(page, pedal);
  await page.getByLabel(PICK).setInputFiles(twdPFile());
  const dialog = page.getByRole('dialog', { name: 'Import a preset' });
  await dialog.locator('.convert-notice summary').click();
  await expect(dialog.getByRole('listitem').filter({ hasText: /^IR TWD-P 1x10/ })).toBeVisible();
  await dialog.getByRole('button', { name: 'Load into the pedal' }).click();
  await expect(dialog.getByText(/is loaded into the edit buffer/)).toBeVisible();
  const ir = onUnit(pedal).chain.find((b) => b.key === 'ir')!;
  expect(ir.code).not.toBe(TWD_P_1X10);
  expect(findModel('ir', ir.code, smartBoxCatalog)?.code).toBe(ir.code);
  // Every model frame sent names a Smart Box model: TWD-P 1x10 never went out.
  expect(pedal.writes.filter((w) => w.includes(' 11 47 ')).some((w) => w.includes('02 00 00 0A'))).toBe(false);
  await dialog.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: 'Save…' }).click();
  const save = page.getByRole('dialog', { name: 'Save to a preset slot' });
  await save.getByLabel('Slot').selectOption('49');
  await save.getByLabel('Name').fill('TWD LEAD');
  await save.getByRole('button', { name: 'Save to P50' }).click();
  await expect(page.getByText('Saved to P50 as “TWD LEAD” and checked on the pedal.')).toBeVisible();
  expect(decodePreset(pedal.pedal.slots[49]!, 'smart-box').chain.find((b) => b.key === 'ir')!.code).toBe(ir.code);
});

test('Smart Box: a Matribox .prst picked in Import loads in one step, converted, never saved', async ({ page, pedal }) => {
  await open(page, pedal);
  const mb = Buffer.from(writeMatriboxPrst(parseMbPreset(new FakeMatribox().editBuffer)));
  await page.getByLabel(PICK).setInputFiles({ name: 'mb.prst', mimeType: 'application/octet-stream', buffer: mb });
  const dialog = page.getByRole('dialog', { name: 'Import a preset' });
  await expect(page.getByRole('dialog', { name: 'Convert to the Smart Box' })).toHaveCount(0);
  await expect(dialog.locator('.convert-notice')).toContainText('Matribox II Pro preset, converted for the Smart Box');
  await expect(dialog.getByRole('button', { name: 'Download converted (.prst)' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Load into the pedal' }).click();
  await expect(dialog.getByText(/is loaded into the edit buffer/)).toBeVisible();
  expect(saves(pedal)).toEqual([]);
});

test('Smart Box: a Pocket Master .prst picked in Import loads in one step, converted', async ({ page, pedal }) => {
  await open(page, pedal);
  const pm = Buffer.from(writePocketMasterPrst(new FakePedal().editBuffer, 'Lead'));
  await page.getByLabel(PICK).setInputFiles({ name: 'pm.prst', mimeType: 'application/octet-stream', buffer: pm });
  const dialog = page.getByRole('dialog', { name: 'Import a preset' });
  await expect(dialog.locator('.convert-notice')).toContainText('Pocket Master preset, converted for the Smart Box');
  await dialog.getByRole('button', { name: 'Load into the pedal' }).click();
  await expect(dialog.getByText('“Lead” is loaded into the edit buffer')).toBeVisible();
  expect(saves(pedal)).toEqual([]);
});

test('Smart Box: a Pocket Master .prst dropped on Backups opens the same converted import dialog', async ({ page, pedal }) => {
  await open(page, pedal);
  await openDock(page, 'Backups');
  const pm = Buffer.from(writePocketMasterPrst(new FakePedal().editBuffer, 'Lead'));
  await backupsRegion(page).locator('input[type=file]').setInputFiles({ name: 'pm.prst', mimeType: 'application/octet-stream', buffer: pm });
  const dialog = page.getByRole('dialog', { name: 'Import a preset' });
  await expect(dialog.locator('.convert-notice')).toContainText('Pocket Master preset, converted for the Smart Box');
});

test('a save the unit did not store as edited is named, in English', async ({ page, pedal }) => {
  await open(page, pedal);
  pedal.pedal.options.saveCorrupts = true;
  await page.getByRole('button', { name: 'Save…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Save to a preset slot' });
  await dialog.getByLabel('Slot').selectOption('49');
  await dialog.getByLabel('Name').fill('SB SCRATCH');
  await dialog.getByRole('button', { name: 'Save to P50' }).click();
  await expect(page.getByText('Saved, but P50 differs from what was edited. The screen shows what the pedal holds now.').first()).toBeVisible();
  expect(saves(pedal)).toEqual(['49 SB SCRATCH']); // sent once, never again
});

test.describe('in Portuguese', () => {
  test.use({ locale: 'pt-BR' });
  test('a save the unit did not store as edited is named', async ({ page, pedal }) => {
    await open(page, pedal);
    pedal.pedal.options.saveCorrupts = true;
    await page.getByRole('button', { name: 'Salvar…' }).click();
    const dialog = page.getByRole('dialog', { name: 'Salvar em um slot' });
    await dialog.getByLabel('Slot').selectOption('49');
    await dialog.getByLabel('Nome').fill('SB SCRATCH');
    await dialog.getByRole('button', { name: 'Salvar em P50' }).click();
    await expect(page.getByText('Gravado, mas o P50 difere do que foi editado. A tela mostra o que a pedaleira tem agora.').first()).toBeVisible();
  });
});

test.describe('settings in Portuguese', () => {
  test.use({ locale: 'pt-BR' });
  test('a setting the unit kept is named as not applied', async ({ page, pedal }) => {
    await open(page, pedal);
    await page.getByRole('button', { name: 'Opções globais', exact: true }).click();
    const master = page.getByRole('region', { name: 'Opções globais' }).getByRole('slider', { name: 'Master' });
    await expect(master).toBeVisible();
    pedal.ignoresGlobals = true;
    await master.focus();
    await page.keyboard.press('ArrowUp');
    await expect(page.locator('p.alert').first()).toContainText('Smart Box: não aplicado: Master.');
  });

  // F2: the typed RESET, Cancel and the red button stay inside the card, at desktop and phone width, in both themes.
  for (const [name, size] of [
    ['desktop', WIDE],
    ['phone', { width: 375, height: 812 }],
  ] as const) {
    for (const theme of ['dark', 'light'] as const) {
      test(`the factory reset controls stay inside their card (${name}, ${theme})`, async ({ page, pedal }) => {
        await page.setViewportSize(size);
        await page.addInitScript((t) => localStorage.setItem('pocket-master-editor.theme', t), theme);
        await open(page, pedal);
        const region = page.getByRole('region', { name: 'Opções globais' });
        await openMore(page); // the toolbar button opens the Global tab, at both widths
        await page.getByRole('button', { name: 'Opções globais', exact: true }).click();
        await region.locator('summary', { hasText: 'Avançado' }).click();
        await region.getByRole('button', { name: /^restaurar fábrica$/i }).click();
        const card = region.locator('.settings-danger');
        const controls = [region.getByRole('textbox', { name: /RESET/ }), region.getByRole('button', { name: /^cancelar$/i }), region.getByRole('button', { name: /^restaurar o pedal$/i })];
        await card.scrollIntoViewIfNeeded();
        const box = (await card.boundingBox())!;
        for (const control of controls) {
          await expect(control).toBeVisible();
          const b = (await control.boundingBox())!;
          expect(b.x).toBeGreaterThanOrEqual(box.x - 0.5);
          expect(b.x + b.width).toBeLessThanOrEqual(box.x + box.width + 0.5);
          expect(b.y + b.height).toBeLessThanOrEqual(box.y + box.height + 0.5);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      });
    }
  }
});

test('the loaded preset converts from the Smart Box to the Pocket Master, download only', async ({ page, pedal }) => {
  await open(page, pedal);
  await page.getByRole('button', { name: 'Convert preset to…' }).click();
  await page.locator('.act-convert-list').getByRole('button', { name: 'Pocket Master', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Convert to the Pocket Master' });
  await expect(dialog.getByRole('listitem').filter({ hasText: 'AMP Supero 2 OD' })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Load into the edit buffer' })).toHaveCount(0);
  const download = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Download for the Pocket Master' }).click();
  expect((await download).suggestedFilename()).toMatch(/^pocket-master-converted-.*\.prst$/);
  const file = parsePrstFile(new Uint8Array(readFileSync((await (await download).path())!))); // the official .prst, CRC checked
  expect(file.pedal).toBeUndefined();
  expect(pedal.writes).toEqual([]);
});

test('the loaded preset converts from the Smart Box to a Matribox .prst, download only', async ({ page, pedal }) => {
  await open(page, pedal);
  await page.getByRole('button', { name: 'Convert preset to…' }).click();
  await page.locator('.act-convert-list').getByRole('button', { name: 'Matribox II Pro', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Convert to the Matribox II Pro' });
  const download = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Download for the Matribox II Pro' }).click();
  expect((await download).suggestedFilename()).toMatch(/^Converted .*\.prst$/);
  expect(parseMatriboxPrst(readFileSync((await (await download).path())!, 'utf8')).name).toBeTruthy();
  expect(pedal.writes).toEqual([]);
});

test('the header has one Export preset: it downloads the official .prst, and the separate Export .prst button is gone', async ({ page, pedal }) => {
  await open(page, pedal);
  await expect(page.getByRole('button', { name: 'Export .prst', exact: true })).toHaveCount(0);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export preset' }).click();
  const saved = await download;
  expect(saved.suggestedFilename()).toMatch(/^P\d\d-.*\.prst$/);
  expect(parseSmartBoxPrst(new Uint8Array(readFileSync((await saved.path())!))).pedal).toBe('smart-box');
});

/** A synthetic 16-bit mono 44.1 kHz WAV: a decaying click, generated here (no user file). */
function syntheticWav(name: string) {
  const samples = Int16Array.from({ length: 64 }, (_, i) => Math.round(20000 * 0.8 ** i));
  const buf = Buffer.alloc(44 + samples.byteLength);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + samples.byteLength, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(44100, 24);
  buf.writeUInt32LE(88200, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(samples.byteLength, 40);
  Buffer.from(samples.buffer).copy(buf, 44);
  return { name, mimeType: 'audio/wav', buffer: buf };
}
/** Every single-packet set command the unit received (chunks of an upload are not commands). */
const commands = (pedal: SysexPedal) =>
  pedal.writes
    .filter((h) => h.startsWith('F0'))
    .map((h) => parseFrame(fromHex(h)))
    .filter((f) => f.total === 1 && f.payload[0] === 0x11)
    .map((f) => toHex(f.payload.subarray(0, 2)));

test('a WAV goes into a user IR slot: an occupied slot needs the confirmation, and the names are read back', async ({ page, pedal }) => {
  await open(page, pedal);
  await openDock(page, 'Clones & IRs');
  const slots = page.getByRole('region', { name: 'Pedal slots' });
  await expect(slots.getByText('Marshal 80')).toBeVisible();
  await expect(slots.locator('label', { hasText: 'Load WAV' })).not.toHaveClass(/is-disabled/);
  await expect(slots.locator('label', { hasText: 'Load .nam' })).not.toHaveClass(/is-disabled/);
  await slots.locator('label', { hasText: 'Load WAV' }).locator('input[type=file]').setInputFiles(syntheticWav('Test Cab.wav'));
  const dialog = page.getByRole('dialog', { name: 'Install on the pedal' });
  await dialog.getByLabel('User IR slot').selectOption({ label: 'Slot 1: Marshal 80' });
  const install = dialog.getByRole('button', { name: 'Install' });
  await expect(install).toBeDisabled(); // occupied: nothing goes out until the overwrite is confirmed
  await dialog.getByLabel(/Replace “Marshal 80”/).check();
  const readsBefore = pedal.reads.length;
  await install.click();
  await expect(dialog.getByText('“Test Cab” is in user IR slot 1. Pick it on the IR block.')).toBeVisible({ timeout: 20_000 });
  expect(pedal.uploads).toEqual(['11 21 0 Test Cab']);
  expect(pedal.irNames[0]).toBe('Test Cab');
  // Session, the names before, the chunks, the names after (the readback).
  expect(pedal.reads.slice(readsBefore).slice(0, 2)).toEqual([0x30, 0x20]);
  expect(pedal.reads.slice(readsBefore)).toContain(0x24);
  expect(pedal.writes.filter((h) => parseFrame(fromHex(h)).total > 1)).toHaveLength(112);
  expect(commands(pedal)).toEqual([]);
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(slots.getByText('Test Cab')).toBeVisible();
});

// A11: Delete sits next to Rename on every filled slot, inside the panel, in Portuguese (the longest labels) at desktop and phone width.
test.describe('slots in Portuguese', () => {
  test.use({ locale: 'pt-BR' });
  for (const [name, size] of [
    ['desktop', WIDE],
    ['phone', { width: 375, height: 812 }],
  ] as const) {
    test(`a slot loaded with a WAV shows Apagar next to Renomear; empty slots show it disabled with the hint (${name})`, async ({ page, pedal }) => {
      await page.setViewportSize(size);
      await open(page, pedal);
      await openDock(page, 'Clones e IRs');
      const slots = page.getByRole('region', { name: 'Slots da pedaleira' });
      await slots.locator('label', { hasText: 'Carregar WAV' }).locator('input[type=file]').setInputFiles(syntheticWav('Test Cab.wav'));
      const dialog = page.getByRole('dialog', { name: 'Instalar na pedaleira' });
      await dialog.getByLabel('Slot de IR').selectOption({ label: 'Slot 5: vazio' });
      await dialog.getByRole('button', { name: 'Instalar' }).click();
      await expect(dialog.getByText('“Test Cab” está no slot de IR 5.', { exact: false })).toBeVisible({ timeout: 20_000 });
      await dialog.getByRole('button', { name: 'Concluído' }).click();
      const loaded = slots.locator('li', { hasText: 'Test Cab' });
      const remove = loaded.getByRole('button', { name: 'Apagar' });
      await expect(loaded.getByRole('button', { name: 'Renomear' })).toBeVisible();
      await expect(remove).toBeVisible();
      await expect(remove).toBeEnabled();
      // Not clipped by the panel: the whole button is inside it.
      const panel = (await slots.boundingBox())!;
      const b = (await remove.boundingBox())!;
      expect(b.x + b.width).toBeLessThanOrEqual(panel.x + panel.width + 0.5);
      expect(b.x).toBeGreaterThanOrEqual(panel.x - 0.5);
      // An empty slot: the action is there, disabled, and the hint says why.
      const empty = slots.locator('li', { hasText: 'Vazio' }).first();
      await expect(empty.getByRole('button', { name: 'Apagar' })).toBeDisabled();
      await expect(slots.getByText('Um slot vazio não tem o que apagar.', { exact: false })).toBeVisible();
      await remove.click();
      const confirm = page.getByRole('dialog', { name: 'Apagar “Test Cab”?' });
      await expect(confirm.getByRole('textbox', { name: 'Digite IR5 para confirmar' })).toBeVisible();
      await confirm.getByRole('button', { name: 'Cancelar' }).click();
      expect(pedal.irNames[4]).toBe('Test Cab'); // nothing deleted
    });
  }
});

test('an IR slot and a capture slot are deleted only after their label is typed, each with exactly one 11 23 / 11 27 frame, and read back', async ({ page, pedal }) => {
  await open(page, pedal);
  await openDock(page, 'Clones & IRs');
  const slots = page.getByRole('region', { name: 'Pedal slots' });
  await slots.locator('li', { hasText: 'Brutal Pri' }).getByRole('button', { name: 'Delete' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete “Brutal Pri”?' });
  const submit = dialog.getByRole('button', { name: 'Delete' });
  const word = dialog.getByRole('textbox', { name: 'Type IR2 to confirm' });
  await expect(submit).toBeDisabled();
  await word.fill('IR1'); // another slot's label
  await expect(submit).toBeDisabled();
  await word.fill('ir2');
  await expect(submit).toBeDisabled();
  expect(commands(pedal)).toEqual([]);
  await word.fill('IR2');
  await submit.click();
  await expect(dialog).toBeHidden();
  await expect(slots.getByText('Brutal Pri')).toBeHidden();
  expect(pedal.irNames[1]).toBe('');
  // The only write is the one clear packet; the session and the names around it are reads.
  expect(commands(pedal)).toEqual(['11 23']);
  expect(pedal.writes).toEqual([toHex(chunkFrames(irClearBlob(1))[0]!)]);
  await slots.locator('li', { hasText: 'Randall SA' }).getByRole('button', { name: 'Delete' }).click();
  const second = page.getByRole('dialog', { name: 'Delete “Randall SA”?' });
  await second.getByRole('textbox', { name: 'Type PROFILE1 to confirm' }).fill('PROFILE1');
  await second.getByRole('button', { name: 'Delete' }).click();
  await expect(second).toBeHidden();
  expect(pedal.profileNames[0]).toBe('');
  expect(commands(pedal)).toEqual(['11 23', '11 27']);
  expect(pedal.writes).toEqual([toHex(chunkFrames(irClearBlob(1))[0]!), toHex(chunkFrames(profileClearBlob(0))[0]!)]);
  expect(pedal.writes).not.toContain(hex(factoryReset()));
});

test('a capture slot and an IR slot are renamed and read back', async ({ page, pedal }) => {
  await open(page, pedal);
  await openDock(page, 'Clones & IRs');
  const slots = page.getByRole('region', { name: 'Pedal slots' });
  await slots.locator('li', { hasText: 'Randall SA' }).getByRole('button', { name: 'Rename' }).click();
  const dialog = page.getByRole('dialog', { name: 'Rename the slot' });
  await dialog.getByLabel('Name on the pedal').fill('Randall Lead');
  await dialog.getByRole('button', { name: 'Rename' }).click();
  await expect(dialog).toBeHidden();
  await expect(slots.getByText('Randall Lead')).toBeVisible();
  await slots.locator('li', { hasText: 'Brutal Pri' }).getByRole('button', { name: 'Rename' }).click();
  await dialog.getByLabel('Name on the pedal').fill('Brutal 2');
  await dialog.getByRole('button', { name: 'Rename' }).click();
  await expect(slots.getByText('Brutal 2')).toBeVisible();
  expect(pedal.uploads).toEqual(['11 26 0 Randall Lead', '11 22 1 Brutal 2']);
  expect([pedal.profileNames[0], pedal.irNames[1]]).toEqual(['Randall Lead', 'Brutal 2']);
  expect(commands(pedal)).toEqual([]); // a rename is an upload: no single-packet set at all
});

test('capture mode: the unit switches the AMP, the picker names the capture and the switch is sent both ways', async ({ page, pedal }) => {
  await open(page, pedal);
  await settle(page);
  // The unit's AMP block page switched to capture 1 (mask bit 9, module 9 = 0x0F000000) and says so: 12 49 module 9 = 1.
  await pedal.pedal.sendEdits([setAmpMode(true), selectModel(9, 0x0f000000)]);
  await expect(page.locator('.tile.block-amp svg.rig-icon:not([data-category="clone"])')).toHaveCount(1); // a normal amp is no capture drawing
  await fromUnit(page, [0x12, 0x49, 9, 0, 0, 0, 1, 0, 0, 0]);
  const picker = amp(page).locator('.picker-button');
  await expect(picker).toContainText('Randall SA');
  await expect(picker).not.toContainText('clone:');
  await expect(amp(page).locator('.editor-head svg.rig-icon[data-category="clone"]')).toHaveCount(1); // the capture icon, as on the tile
  await expect(page.locator('.tile.block-amp svg.rig-icon[data-category="clone"]')).toHaveCount(1);
  await picker.click();
  await expect(page.getByRole('option', { name: /Randall SA/ })).toHaveAttribute('aria-selected', 'true');
  expect(pedal.writes).toEqual([]);
  // A normal amp switches the AMP back to normal mode (11 49 module 9 = 0), then picks the model; read back.
  const payloads = () => pedal.writes.filter((h) => h.startsWith('F0')).map((h) => toHex(parseFrame(fromHex(h)).payload));
  await page.getByRole('option', { name: /^Brit 800\b/ }).click();
  await expect(amp(page).getByText('Brit 800')).toBeVisible();
  expect(payloads()[0]).toBe('11 49 09 00 00 00 00 00 00 00');
  expect(ampOnUnit(pedal).model).toBe('Brit 800');
  // And a capture again: capture mode (11 49 module 9 = 1), then the capture's code in module 9.
  const before = payloads().length;
  await picker.click();
  await page.getByRole('option', { name: /Randall SA/ }).click();
  await expect.poll(() => payloads().slice(before)[0]).toBe('11 49 09 00 00 00 01 00 00 00');
  await expect.poll(() => payloads().slice(before)[1]).toBe('11 47 09 00 00 00 09 00 00 00 00 00 00 07');
  await expect.poll(() => onUnit(pedal).ampMode).toBe('clone');
  expect(ampOnUnit(pedal).code).toBe(0x0f000000); // the unit echoes its own code for capture 1
  await settle(page);
  await expect(page.locator('p.alert')).toHaveCount(0); // no "the unit did not take it" banner
  // A capture knob is the same 11 48 frame, in module 9.
  const knobs = payloads().length;
  const slider = amp(page).getByRole('slider').first();
  await slider.focus();
  await page.keyboard.press('ArrowUp');
  await expect.poll(() => payloads().slice(knobs)[0]?.startsWith('11 48 09 00 00 00')).toBe(true);
  await expect(page.locator('p.alert')).toHaveCount(0);
});

const API = 'https://www.tone3000.com/api/v1';
const REFERENCE_DI_SHA = '301399b1faba968f9e9e5d63056bea9bafddcbc1700f3f68bc9ca9c8f39a453a';
/** A tiny WaveNet capture (the shape of the core's ref_input fixture, 131 made-up weights), built here so no .nam file is needed. */
const TINY_NAM = JSON.stringify({
  version: '0.5.4',
  architecture: 'WaveNet',
  sample_rate: 48000,
  metadata: { name: 'Tiny' },
  config: {
    layers: [
      { input_size: 1, condition_size: 1, head_size: 2, channels: 3, kernel_size: 3, dilations: [1, 2], activation: 'Tanh', gated: false, head_bias: false },
      { input_size: 3, condition_size: 1, head_size: 1, channels: 2, kernel_size: 3, dilations: [8], activation: 'Tanh', gated: false, head_bias: true },
    ],
    head: null,
    head_scale: 0.02,
  },
  weights: Array.from({ length: 131 }, () => 0.01),
});

const tone = (id: number, title: string, format: string) => ({
  id,
  title,
  gear: format === 'ir' ? 'ir' : 'amp',
  format,
  makes: [],
  user: { username: 'tester' },
  models_count: 2,
  downloads_count: 7,
  url: `https://www.tone3000.com/tones/${id}`,
  images: [],
  description: '',
});

/**
 * The TONE3000 API answered here (nothing leaves the machine, no real token). The capture
 * conversion's 12 MB reference signal and its web workers are replaced too: a 16-byte signal that
 * passes the checksum, and a worker that answers each pass with fixed arrays of the right size.
 */
async function mockTone3000(page: Page) {
  await page.addInitScript(
    ({ sha }) => {
      localStorage.setItem('pocket-master-editor.tone3000', JSON.stringify({ accessToken: 'mock-token', refreshToken: null, expiresAt: Date.now() + 3_600_000 }));
      const digest = crypto.subtle.digest.bind(crypto.subtle);
      crypto.subtle.digest = ((algorithm: AlgorithmIdentifier, data: BufferSource) =>
        data.byteLength === 16 ? Promise.resolve(Uint8Array.from(sha.match(/../g)!.map((h) => parseInt(h, 16))).buffer) : digest(algorithm, data)) as typeof crypto.subtle.digest;
      class FakeWorker {
        onmessage: ((e: { data: unknown }) => void) | null = null;
        onerror: (() => void) | null = null;
        postMessage(job: { kind: string }) {
          const reply =
            job.kind === 'resample'
              ? { ok: true, di48: new Float64Array(4) }
              : job.kind === 'probe'
                ? { ok: true, response: new Float64Array(4) }
                : { ok: true, arrays: { arrayA: new Float32Array(128).fill(0.01), arrayB: new Float32Array(2048).fill(0.001), gains: [1, 1, 1, 1] } };
          setTimeout(() => this.onmessage?.({ data: reply }), 0);
        }
        terminate() {}
      }
      (window as unknown as { Worker: unknown }).Worker = FakeWorker;
    },
    { sha: REFERENCE_DI_SHA },
  );
  await page.route(`${API}/tones/search**`, (route) => {
    const ir = new URL(route.request().url()).searchParams.get('format') === 'ir';
    const tones = ir ? [tone(7, 'Big Cab IR', 'ir')] : [tone(1, 'Mock Plexi Lead', 'nam')];
    return route.fulfill({ json: { data: tones, page: 1, total_pages: 1, total: tones.length } });
  });
  await page.route(`${API}/models**`, (route) =>
    route.fulfill({
      json: {
        data: [
          { id: 11, name: 'Clean', size: 'standard', model_url: 'https://www.tone3000.com/files/clean', architecture_version: '1' },
          { id: 12, name: 'Crunch', size: 'standard', model_url: 'https://www.tone3000.com/files/crunch', architecture_version: '1' },
        ],
      },
    }),
  );
  await page.route('https://raw.githubusercontent.com/skyggedans/SonicMaster/**', (route) => route.fulfill({ body: Buffer.alloc(16) }));
}

async function searchTone3000(page: Page, format: 'Amp captures (NAM)' | 'Cabinet IRs', query: string) {
  const panel = page.getByRole('region', { name: 'TONE3000' });
  await panel.getByRole('combobox').selectOption({ label: format });
  await panel.getByRole('searchbox', { name: 'Search' }).fill(query);
  await panel.getByRole('button', { name: 'Search', exact: true }).click();
  return panel.getByRole('listitem').first();
}

test('TONE3000: Install is enabled on the Smart Box; an IR goes into an occupied slot after the confirmation, over 11 21 and the 12 30 session only', async ({ page, pedal }) => {
  await mockTone3000(page);
  await page.route('https://www.tone3000.com/files/**', (route) => route.fulfill({ body: syntheticWav('cab.wav').buffer }));
  await open(page, pedal);
  await openDock(page, 'Clones & IRs');
  const result = await searchTone3000(page, 'Cabinet IRs', 'cab');
  await expect(result).toContainText('Big Cab IR');
  await expect(result.getByRole('button', { name: 'Install' })).toBeEnabled();
  await result.getByRole('button', { name: 'Install' }).click();
  const dialog = page.getByRole('dialog', { name: 'Install on the pedal' });
  await dialog.getByLabel('Model').selectOption({ label: 'Crunch (standard)' });
  await dialog.getByLabel('User IR slot').selectOption({ label: 'Slot 1: Marshal 80' });
  const install = dialog.getByRole('button', { name: 'Install' });
  await expect(install).toBeDisabled(); // occupied: nothing goes out until the overwrite is confirmed
  await dialog.getByLabel(/Replace “Marshal 80”/).check();
  const readsBefore = pedal.reads.length;
  await install.click();
  await expect(dialog.getByText('“Crunch” is in user IR slot 1. Pick it on the IR block.')).toBeVisible({ timeout: 20_000 });
  expect(pedal.uploads).toEqual(['11 21 0 Crunch']);
  expect(pedal.irNames[0]).toBe('Crunch');
  expect(pedal.reads.slice(readsBefore).slice(0, 2)).toEqual([0x30, 0x20]); // session, then the names
  expect(pedal.writes.filter((h) => parseFrame(fromHex(h)).total > 1)).toHaveLength(112);
  expect(commands(pedal)).toEqual([]);
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('region', { name: 'Pedal slots' }).getByText('Crunch')).toBeVisible();
});

test('TONE3000: a capture is converted and installed into an empty capture slot over 11 25; an occupied one needs the confirmation', async ({ page, pedal }) => {
  await mockTone3000(page);
  await page.route('https://www.tone3000.com/files/**', (route) => route.fulfill({ body: TINY_NAM }));
  await open(page, pedal);
  await openDock(page, 'Clones & IRs');
  const result = await searchTone3000(page, 'Amp captures (NAM)', 'plexi');
  await result.getByRole('button', { name: 'Install' }).click();
  const dialog = page.getByRole('dialog', { name: 'Install on the pedal' });
  await dialog.getByLabel('Model').selectOption({ label: 'Clean (standard)' });
  const install = dialog.getByRole('button', { name: 'Install' });
  await dialog.getByLabel('Profile slot').selectOption({ label: 'Slot 1: Randall SA' });
  await expect(install).toBeDisabled(); // occupied
  await dialog.getByLabel('Profile slot').selectOption({ label: 'Slot 3: empty' });
  await expect(install).toBeEnabled();
  await install.click();
  await expect(dialog.getByText('“Clean” is in profile slot 3. Pick it on the AMP block.')).toBeVisible({ timeout: 30_000 });
  expect(pedal.uploads).toEqual(['11 25 2 Clean']);
  expect(pedal.profileNames[2]).toBe('Clean');
  expect(pedal.writes.filter((h) => parseFrame(fromHex(h)).total > 1)).toHaveLength(146);
  expect(commands(pedal)).toEqual([]); // no mode switch or model pick is sent: the capture is picked on the AMP block
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('region', { name: 'Pedal slots' }).getByText('Clean')).toBeVisible();
});

test('Controls tab: enabled on the Smart Box, holds the footswitch blocks and the EXP/FS jack, and they are gone from the old places', async ({ page, pedal }) => {
  await page.setViewportSize(WIDE);
  await open(page, pedal);
  await expect(page.getByRole('tab', { name: 'Controls', exact: true })).toBeEnabled();
  // The block panel no longer carries the FS1/FS2 buttons, and Global options no longer the jack.
  await page.getByRole('button', { name: /^Edit DRV:/ }).click();
  await expect(page.locator('.editor-end').getByRole('button', { name: /^FS[12] toggles/ })).toHaveCount(0);
  await openSettings(page);
  await expect(settings(page).getByRole('radio', { name: 'Dual FS' })).toHaveCount(0);
  await openDock(page, 'Controls');
  const group = page.getByRole('group', { name: 'Footswitch FS1' });
  await expect(group.getByRole('button', { name: 'FS1 toggles DRV' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'EXP / FS jack' })).toBeVisible();
});
