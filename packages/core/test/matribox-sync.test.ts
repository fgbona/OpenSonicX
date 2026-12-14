import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mbApplyParam, mbApplyParams, mbCheckParamValue } from '../src/matribox/edit.ts';
import { fakeCatalog, fakeModel, fakeParam } from './matribox-fake-catalog.ts';
import { MB_CATALOG } from '../src/matribox/catalog.ts';
import { mbFormatValue } from '../src/matribox/format.ts';
import { MB_SYNC_DIVISIONS, mbIsSynced, mbSyncFind, mbSyncIndex, mbSyncMs, mbSyncName, mbSyncToggleValues } from '../src/matribox/sync.ts';

const model = (module: string, fxid: number) => MB_CATALOG.modules.find((m) => m.name === module)!.models.find((m) => m.fxid === fxid)!;
const warm = model('DLY', 0x0b000001);
const time = warm.params.find((p) => p.name === 'Time')!;

test('the division table: 11 names, 0-based, with their beats', () => {
  assert.deepEqual(
    MB_SYNC_DIVISIONS.map((d) => d.name),
    ['1/1', '1/2', '1/2D', '1/2T', '1/4', '1/4D', '1/4T', '1/8', '1/8D', '1/8T', '1/16'],
  );
  assert.deepEqual(
    MB_SYNC_DIVISIONS.map((d) => Number(d.beats.toFixed(3))),
    [4, 2, 3, 1.333, 1, 1.5, 0.667, 0.5, 0.75, 0.333, 0.25],
  );
  assert.equal(mbSyncName(6), '1/4T'); // owner's unit: Warm Analog screen "1/4T" with Time = 6
});

test('the ms of a division at the preset tempo', () => {
  assert.equal(mbSyncMs(4, 120), 500);
  assert.equal(mbSyncMs(4, 300), 200);
  assert.equal(mbSyncMs(8, 300), 150);
  assert.equal(mbSyncMs(0, 120), 2000);
  assert.equal(mbSyncMs(3, 120), 667);
  assert.equal(mbSyncMs(4, 143), 419); // the beat is floor(60000 / 143)
});

test('a tempo outside 40..300 counts as 120', () => {
  for (const bpm of [0, 39, 301, 1000, Number.NaN]) assert.equal(mbSyncMs(4, bpm), 500);
  assert.equal(mbSyncMs(4, 40), 1500);
});

test('the index rounds and clamps to 0..10', () => {
  assert.deepEqual([-3, 0, 3.4, 3.6, 10, 11, 500, Number.NaN].map(mbSyncIndex), [0, 0, 3, 4, 10, 10, 10, 0]);
  assert.equal(mbSyncFind(' 1/8d '), 8);
  assert.equal(mbSyncFind('1/3'), undefined);
});

test('a parameter is synced when its switch is at 0.5 or more', () => {
  const values = Array.from({ length: 15 }, () => 0);
  assert.equal(time.syncId, 3);
  assert.equal(mbIsSynced(time, values), false);
  assert.equal(
    mbIsSynced(
      time,
      values.map((v, i) => (i === 3 ? 1 : v)),
    ),
    true,
  );
  assert.equal(
    mbIsSynced(
      time,
      values.map((v, i) => (i === 3 ? 0.4 : v)),
    ),
    false,
  );
  assert.equal(mbIsSynced({}, values), false);
  assert.equal(mbIsSynced(time, []), false);
});

test('the catalog knows the sync pairs (Lo-Fi Echo and Rack Mod from the brief, a rate, a slapback with none)', () => {
  const pair = (m: ReturnType<typeof model>, name: string) => {
    const p = m.params.find((x) => x.name === name)!;
    return [p.id, p.syncId];
  };
  assert.deepEqual(pair(model('DLY', 0x0b000026), 'Time'), [1, 6]);
  assert.deepEqual(pair(model('DLY', 0x0b000014), 'Time'), [2, 5]);
  assert.deepEqual(pair(model('DLY', 0x0b000004), 'Time'), [2, 3]);
  assert.equal(
    model('DLY', 0x0b000005).params.some((p) => p.syncId !== undefined),
    false,
  );
  assert.equal(time.unit, 'ms');
});

test('turning the switch: on sets 1/4, off the catalog default', () => {
  assert.deepEqual(mbSyncToggleValues(warm, 3, true), [{ id: 1, value: 4 }]);
  assert.deepEqual(mbSyncToggleValues(warm, 3, false), [{ id: 1, value: 500 }]);
  assert.deepEqual(mbSyncToggleValues(warm, 2, true), []);
});

test('formatting: ms when off, division with ms for a time, division alone for a rate', () => {
  assert.equal(mbFormatValue(500, time), '500 ms');
  assert.equal(mbFormatValue(4, time, { bpm: 300 }), '1/4 · 200 ms');
  assert.equal(mbFormatValue(8, time, { bpm: 300 }), '1/8D · 150 ms');
  assert.equal(mbFormatValue(6, { unit: undefined }, { bpm: 120 }), '1/4T');
});

test('AI-style edits: a division by name, never ms while synced, the switch first', () => {
  const values = warm.params.reduce<number[]>((v, p) => v.map((x, i) => (i === p.id ? p.defaultValue : x)), Array(15).fill(0));
  assert.throws(() => mbApplyParam(warm, values, 'Time', '1/8'), /turn Sync on first/);
  // Time given before Sync still ends on the division: the switch goes first, then 1/8 = index 7.
  const on = mbApplyParams(warm, values, [
    { name: 'Time', value: '1/8' },
    { name: 'Sync', value: 1 },
  ]);
  assert.deepEqual([on[1], on[3]], [7, 1]);
  assert.equal(mbApplyParam(warm, values, 'Sync', 1)[1], 4); // the unit's own 1/4
  assert.throws(() => mbApplyParam(warm, on, 'Time', 500), /tempo division while Sync is on/);
  assert.equal(mbApplyParam(warm, on, 'Time', 2)[1], 2);
  assert.equal(mbApplyParam(warm, on, 'Sync', 0)[1], 500); // the ms is lost: the default
  assert.equal(mbApplyParam(warm, values, 'Time', 800)[1], 800);
});

test('named values: booleans, on/off and option names map to the number the unit takes', () => {
  const list = { ...fakeParam('Voicing', 7, 1, 3), options: ['Clean', 'Crunch', 'Lead'] };
  const sw = { ...fakeParam('Bright', 6, 0, 1), options: ['Off', 'On'] };
  const plexi = fakeCatalog([['AMP', 4, [fakeModel(0x0700001a, 'Fake Plexi', '', [fakeParam('Gain', 0), sw, list])]]]).modules[0]!.models[0]!;
  const val = (name: string, v: number | boolean | string) => mbCheckParamValue(plexi, name, v).value;
  assert.equal(val('Bright', true), 1);
  assert.equal(val('Bright', false), 0);
  assert.equal(val('Bright', 'On'), 1);
  assert.equal(val('Bright', ' off '), 0);
  assert.equal(val('Voicing', ' LEAD '), 3); // index = min + position
  assert.equal(val('Voicing', 'clean'), 1);
  assert.equal(val('Gain', 'on'), 1); // no options: on/off still 1/0
  assert.throws(() => val('Voicing', 'Heavy'), /Voicing options: Clean, Crunch, Lead, got "Heavy"/);
  assert.throws(() => val('Bright', 2), /Bright must be 0\.\.1/);
});

test('named values leave tempo divisions alone', () => {
  assert.equal(
    mbCheckParamValue(
      warm,
      'Time',
      '1/8',
      Array.from({ length: 15 }, (_, i) => (i === time.syncId ? 1 : 0)),
    ).value,
    7,
  );
  assert.equal(mbCheckParamValue(warm, 'Sync', true).value, 1);
});
