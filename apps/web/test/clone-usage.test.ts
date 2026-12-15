import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clearCloneUsage, fromScan, loadCloneUsage, recordCloneScan, recordCloneUsage, sanitize, usersIn, withPreset } from '../lib/cloneUsage.ts';

const memory = () => {
  const data = new Map<string, string>();
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
};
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

test('a scan lists the users of each clone, sorted, and an entry update replaces one preset', () => {
  const u = fromScan(
    new Map([
      [38, [3, 3, 0]],
      [36, [3]],
      [5, []],
    ]),
    '2026-12-15T10:00:00.000Z',
  );
  assert.deepEqual(usersIn(u, 3), [36, 38]);
  assert.deepEqual(u.presets['38'], [0, 3]);
  assert.equal(u.presets['5'], undefined);
  const after = withPreset(u, 36, [4]);
  assert.deepEqual([usersIn(after, 3), usersIn(after, 4)], [[38], [36]]);
  assert.deepEqual(usersIn(u, 3), [36, 38]); // the old value is untouched
  assert.deepEqual(withPreset(u, 999, [1]), u);
});

test('stored bad entries are dropped on load', () => {
  const bad = { presets: { '1': [2, 99, 'x'], abc: [1], '300': [1], '2': 'no', '3': [4] }, scannedAt: 'not a date' };
  assert.deepEqual(sanitize(bad), { presets: { '1': [2], '3': [4] }, scannedAt: null });
  assert.deepEqual(sanitize(null), { presets: {}, scannedAt: null });
  assert.deepEqual(sanitize([1]), { presets: {}, scannedAt: null });
});

test('kept in localStorage; entry updates wait for a first scan; clear forgets', () => {
  withStorage(memory(), () => {
    recordCloneUsage(1, [2]);
    assert.equal(loadCloneUsage().scannedAt, null);
    assert.deepEqual(usersIn(loadCloneUsage(), 2), []);
    recordCloneScan(new Map([[7, [2]]]), '2026-12-15T10:00:00.000Z');
    recordCloneUsage(9, [2, 5]);
    assert.deepEqual(usersIn(loadCloneUsage(), 2), [7, 9]);
    recordCloneUsage(7, []);
    assert.deepEqual(usersIn(loadCloneUsage(), 2), [9]);
    assert.equal(loadCloneUsage().scannedAt, '2026-12-15T10:00:00.000Z');
    clearCloneUsage();
    assert.equal(loadCloneUsage().scannedAt, null);
  });
});

test('a broken or blocked storage never throws', () => {
  const blocked = {
    getItem: () => '{oops',
    setItem: () => {
      throw new Error('Quota');
    },
    removeItem: () => {
      throw new Error('x');
    },
  };
  withStorage(blocked, () => {
    assert.equal(loadCloneUsage().scannedAt, null);
    recordCloneScan(new Map(), 'x');
    clearCloneUsage();
  });
});
