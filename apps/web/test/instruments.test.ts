import { test } from 'node:test';
import assert from 'node:assert/strict';
import { instrumentLine, parseBackupFile, playerGearLine, type Instrument } from '@pocket-master/core';
import { GEAR_TEXT, gearFor, loadGearChoice, loadInstruments, restoreInstruments, saveGearChoice, saveInstruments, withInstruments } from '../lib/instruments.ts';

const withStorage = (storage: unknown, run: () => void) => {
  const had = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });
  try {
    run();
  } finally {
    if (had) Object.defineProperty(globalThis, 'localStorage', had);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
};
const memory = (initial: Record<string, string> = {}) => {
  const data = new Map(Object.entries(initial));
  return { data, storage: { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) } };
};

const tajima: Instrument = {
  id: 'a',
  name: 'Tajima superstrato',
  type: 'superstrat',
  strings: 6,
  pickups: { bridge: { model: 'Seymour Duncan JB', kind: 'humbucker', active: false }, neck: { model: 'Seymour Duncan 59', kind: 'humbucker', active: false } },
};
const strat: Instrument = { id: 'b', name: 'Strato Fishman', type: 'strat', strings: 6, pickups: { bridge: { model: 'Fishman Fluence', kind: 'single-coil', active: true } } };

test('instruments are kept per browser; junk and a throwing storage give an empty list', () => {
  const { storage } = memory();
  withStorage(storage, () => {
    assert.deepEqual(loadInstruments(), []);
    saveInstruments([tajima, strat]);
    assert.deepEqual(loadInstruments(), [tajima, strat]);
  });
  withStorage(memory({ 'mb.instruments': '{not json' }).storage, () => assert.deepEqual(loadInstruments(), []));
  withStorage(memory({ 'mb.instruments': JSON.stringify([tajima, { id: 'z', name: '<b>' }, 4]) }).storage, () =>
    assert.deepEqual(
      loadInstruments().map((i) => i.id),
      ['a', 'z'],
    ),
  );
  const boom = () => {
    throw new Error('blocked');
  };
  withStorage({ getItem: boom, setItem: boom }, () => {
    saveInstruments([tajima]);
    assert.deepEqual(loadInstruments(), []);
    assert.equal(loadGearChoice([]), '');
  });
});

test('migration: a saved "My gear" text becomes the "Type it" choice, so nothing is lost', () => {
  withStorage(memory({ 'mb.gear': 'Strat, neck single coil' }).storage, () => assert.equal(loadGearChoice([]), GEAR_TEXT));
  withStorage(memory().storage, () => assert.equal(loadGearChoice([]), ''));
  // An explicit choice wins over the old text; a choice for a deleted instrument is none.
  withStorage(memory({ 'mb.gear': 'old', 'mb.instrument': '' }).storage, () => assert.equal(loadGearChoice([]), ''));
  withStorage(memory({ 'mb.instrument': 'a' }).storage, () => {
    assert.equal(loadGearChoice([tajima]), 'a');
    assert.equal(loadGearChoice([strat]), '');
  });
  const { storage, data } = memory();
  withStorage(storage, () => {
    saveGearChoice('b');
    assert.equal(data.get('mb.instrument'), 'b');
  });
});

test('the gear sent: the instrument line, the typed text, or nothing', () => {
  assert.equal(gearFor([tajima, strat], 'a', 'typed'), instrumentLine(tajima));
  assert.equal(gearFor([tajima], GEAR_TEXT, 'typed'), 'typed');
  assert.equal(gearFor([tajima], '', 'typed'), '');
  assert.equal(gearFor([tajima], 'gone', 'typed'), '');
  assert.equal(playerGearLine(gearFor([tajima], 'a', '')), `Player's gear: ${instrumentLine(tajima)}`);
});

const backup = { format: 'pocket-master-backup', version: 1, kind: 'slot', createdAt: '2026-01-01T00:00:00.000Z', slots: [] };

test('backup round-trip: download adds the instruments, restore merges them by id', () => {
  const { storage } = memory();
  withStorage(storage, () => {
    saveInstruments([tajima, strat]);
    const file = withInstruments(backup as never) as { instruments?: Instrument[] };
    assert.deepEqual(file.instruments, [tajima, strat]);
    const text = JSON.stringify(file);
    saveInstruments([
      { ...tajima, name: 'Edited later' },
      { ...strat, id: 'c' },
    ]);
    restoreInstruments(parseBackupFile(text));
    assert.deepEqual(
      loadInstruments().map((i) => [i.id, i.name]),
      [
        ['a', 'Tajima superstrato'],
        ['c', 'Strato Fishman'],
        ['b', 'Strato Fishman'],
      ],
    );
  });
});

test('backups without the field: nothing added on download, nothing changed on restore', () => {
  withStorage(memory().storage, () => {
    assert.equal('instruments' in withInstruments(backup as never), false, 'no instruments saved: no field');
    saveInstruments([tajima]);
    restoreInstruments(parseBackupFile(JSON.stringify(backup)));
    assert.deepEqual(loadInstruments(), [tajima]);
  });
});
