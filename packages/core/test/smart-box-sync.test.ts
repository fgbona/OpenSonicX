import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodeValue, selectModel, setParam } from '../src/commands.ts';
import { decodePreset, paramSpecFor, type Preset } from '../src/dump.ts';
import { applyEdit, type Edit } from '../src/edit.ts';
import { toEdit } from '../src/assistant/change.ts';
import { smartBoxTone } from '../src/tone/pocket-master.ts';
import { FakePedal } from './fake-pedal.ts';

const DLY = 7;
const FX1 = 1;
const TIME = 1;
const SYNC = 3;
const A_CHORUS = 0x04000000; // fx1 A-Chorus: Rate alg 1, Sync alg 3 on the Smart Box

/** A Smart Box edit buffer (DLY Flash) after these writes, decoded. */
async function smartBox(...writes: Uint8Array[]): Promise<Preset> {
  const pedal = new FakePedal({ smartBox: true });
  await pedal.sendEdits(writes);
  return decodePreset(await pedal.readEditBuffer(), 'smart-box');
}

const dly = (p: Preset) => p.chain.find((b) => b.module === DLY)!;
const time = (p: Preset) => dly(p).params.find((x) => x.alg === TIME)!;

test('Smart Box: with Sync on a delay Time is the tempo division the unit stores (4.0 = 1/4)', async () => {
  const p = await smartBox(setParam(DLY, SYNC, 1), setParam(DLY, TIME, 4));
  assert.equal(time(p).kind, 'select');
  assert.equal(time(p).value, 4);
  assert.equal(time(p).display, '1/4');
});

test('Smart Box: with Sync off a delay Time is ms', async () => {
  const p = await smartBox(setParam(DLY, SYNC, 0), setParam(DLY, TIME, 500));
  assert.equal(time(p).kind, 'number');
  assert.equal(time(p).display, '500 ms');
});

test('Smart Box: a synced Time is written as a division index; ms are refused', async () => {
  const p = await smartBox(setParam(DLY, SYNC, 1), setParam(DLY, TIME, 4));
  const spec = paramSpecFor(p, dly(p), TIME)!;
  assert.deepEqual(spec.options, ['1/1', '1/2', '1/2D', '1/2T', '1/4', '1/4D', '1/4T', '1/8', '1/8D', '1/8T', '1/16']);
  assert.equal(encodeValue(spec, '1/8'), 7);
  assert.equal(encodeValue(spec, 10), 10);
  assert.throws(() => encodeValue(spec, 500));
  const edited = applyEdit(p, { kind: 'param', module: DLY, alg: TIME, value: 7 });
  assert.equal(time(edited).display, '1/8');
});

test('Smart Box: turning Sync on shows 1/4 at once, as the unit sets; off shows ms again', async () => {
  const off = await smartBox(setParam(DLY, SYNC, 0), setParam(DLY, TIME, 500));
  const on = applyEdit(off, { kind: 'param', module: DLY, alg: SYNC, value: 1 });
  assert.equal(time(on).kind, 'select');
  assert.equal(time(on).display, '1/4');
  const back = applyEdit(on, { kind: 'param', module: DLY, alg: SYNC, value: 0 });
  assert.equal(time(back).kind, 'number');
  assert.match(time(back).display, / ms$/);
});

test('Smart Box: a modulation Sync turns its Rate into a division', async () => {
  const p = await smartBox(selectModel(FX1, A_CHORUS), setParam(FX1, SYNC, 1), setParam(FX1, 1, 7));
  const rate = p.chain.find((b) => b.module === FX1)!.params.find((x) => x.name === 'Rate')!;
  assert.equal(rate.kind, 'select');
  assert.equal(rate.display, '1/8');
});

test('Pocket Master presets are unchanged: no Sync, Time stays ms', async () => {
  const pedal = new FakePedal();
  const p = decodePreset(await pedal.readEditBuffer());
  for (const b of p.chain) for (const x of b.params) if (x.name === 'Time' || x.name === 'Rate') assert.equal(x.kind, 'number');
});

// Changes named by the assistant (edit_preset) and the MCP server go through toEdit/resolveParam.
const FX2 = 6;
const BIAS_TREM = 0x04000028; // Depth 0, Rate 1, Vol 2, Sync 3, Bias 4
const PURE = 0x0b000000; // Mix 0, Time 1, F.Back 2, Sync 3, Trail 4
const SWEEP = 0x0b000006; // Mix 0, Time 1, F.Back 2, S-Depth 3, S-Rate 4, S-Sync 5, D-Sync 6, Trail 7
const NO_SLOTS = { irNames: null, profileNames: null };
const named = (p: Preset, block: string, parameter: string, value: number | string) => toEdit(p, { kind: 'parameter', block, parameter, value }, NO_SLOTS);
const sent = (e: Edit) => (e as { value: number }).value;

test('Smart Box: a mod with Sync on keeps every parameter addressable by name; Rate takes a division', async () => {
  const p = await smartBox(selectModel(FX2, BIAS_TREM), setParam(FX2, 3, 1), setParam(FX2, 1, 4));
  for (const name of ['Depth', 'Vol', 'Bias']) assert.equal(sent(named(p, 'FX2', name, 60)), 60);
  assert.equal(sent(named(p, 'FX2', 'Rate', '1/2D')), 2);
  assert.throws(() => named(p, 'FX2', 'Rate', 'fast'), /Rate options: 1\/1, /);
});

test('Smart Box: a delay with Sync on keeps Mix and F.Back; Time takes a division, never ms', async () => {
  const p = await smartBox(selectModel(DLY, PURE), setParam(DLY, SYNC, 1), setParam(DLY, TIME, 4));
  assert.equal(sent(named(p, 'DLY', 'Mix', 30)), 30);
  assert.equal(sent(named(p, 'DLY', 'F.Back', 40)), 40);
  assert.equal(sent(named(p, 'DLY', 'Time', '1/8')), 7);
  assert.throws(() => named(p, 'DLY', 'Time', 500), /Time options/);
});

test('Smart Box: Sweep S-Sync re-purposes S-Rate and D-Sync re-purposes Time, nothing else', async () => {
  const p = await smartBox(selectModel(DLY, SWEEP), setParam(DLY, 5, 1), setParam(DLY, 6, 1));
  assert.equal(sent(named(p, 'DLY', 'S-Rate', '1/4')), 4);
  assert.equal(sent(named(p, 'DLY', 'Time', '1/16')), 10);
  assert.equal(sent(named(p, 'DLY', 'S-Depth', 50)), 50);
  assert.equal(sent(named(p, 'DLY', 'F.Back', 20)), 20);
});

test('Smart Box: an unknown parameter after a model change names the block and model it was checked against', async () => {
  const p = await smartBox(selectModel(FX2, BIAS_TREM), setParam(FX2, 3, 1));
  const phaser = applyEdit(p, toEdit(p, { kind: 'model', block: 'FX2', model: 'Phaser' }, NO_SLOTS));
  assert.throws(() => named(phaser, 'FX2', 'Depth', 50), /FX2 Phaser has no parameter "Depth"\. Parameters: Rate, Sync/);
});

test('Smart Box: a tone read from a synced mod drops its division Rate (not Hz) and keeps the rest', async () => {
  const p = await smartBox(selectModel(FX2, BIAS_TREM), setParam(FX2, 3, 1), setParam(FX2, 1, 4));
  const trem = smartBoxTone.toTone(p, 'x').blocks.find((b) => b.model === 'Bias Trem')!;
  const names = Object.keys(trem.params).join(' ');
  assert.doesNotMatch(names, /rate/i);
  assert.match(names, /depth/i);
});
