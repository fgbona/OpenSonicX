import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodeValue, selectModel, setParam } from '../src/commands.ts';
import { decodePreset, paramSpecFor, type Preset } from '../src/dump.ts';
import { applyEdit } from '../src/edit.ts';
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
