import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadCloneCopy, renameCloneCopy, saveCloneCopy } from '../lib/cloneCopies.ts';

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
const memory = (limit = Number.POSITIVE_INFINITY) => {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (v.length > limit) throw new Error('QuotaExceededError');
      data.set(k, v);
    },
  };
};
const clo = Uint8Array.from({ length: 8840 }, (_, i) => (i * 7) & 0xff);

test('a copy is offered for the slot and name it was written under, byte for byte', () => {
  withStorage(memory(), () => {
    assert.equal(loadCloneCopy(3, 'JCM800'), null);
    assert.equal(saveCloneCopy(3, ' JCM800 ', clo, { toneId: 12, modelId: 34 }), true);
    const copy = loadCloneCopy(3, 'JCM800');
    assert.deepEqual(copy?.clo, clo);
    assert.deepEqual(copy?.tone, { toneId: 12, modelId: 34 });
    assert.equal(loadCloneCopy(3, 'Other'), null, 'renamed or overwritten outside the editor');
    assert.equal(loadCloneCopy(4, 'JCM800'), null, 'another slot');
  });
});

test('a rename carries the copy over; a rename from another name does not', () => {
  withStorage(memory(), () => {
    saveCloneCopy(3, 'JCM800', clo);
    renameCloneCopy(3, 'Wrong', 'Plexi');
    assert.equal(loadCloneCopy(3, 'Plexi'), null);
    renameCloneCopy(3, 'JCM800', 'Plexi');
    assert.deepEqual(loadCloneCopy(3, 'Plexi')?.clo, clo);
    assert.equal(loadCloneCopy(3, 'JCM800'), null);
  });
});

test('a damaged copy is not offered as the capture, but its TONE3000 origin is', () => {
  const storage = memory();
  withStorage(storage, () => {
    saveCloneCopy(3, 'JCM800', clo, { toneId: 12 });
    const stored = JSON.parse(storage.data.get('mb.cloneCopies') as string);
    stored['3'].sum += 1;
    storage.setItem('mb.cloneCopies', JSON.stringify(stored));
    assert.deepEqual(loadCloneCopy(3, 'JCM800'), { clo: null, tone: { toneId: 12 } });
    storage.setItem('mb.cloneCopies', '{not json');
    assert.equal(loadCloneCopy(3, 'JCM800'), null);
  });
});

test('a full storage keeps the origin without the bytes; no storage at all keeps nothing and does not throw', () => {
  withStorage(memory(2000), () => {
    assert.equal(saveCloneCopy(3, 'JCM800', clo, { toneId: 12 }), false);
    assert.deepEqual(loadCloneCopy(3, 'JCM800'), { clo: null, tone: { toneId: 12 } });
  });
  withStorage(undefined, () => {
    assert.equal(saveCloneCopy(3, 'JCM800', clo), false);
    assert.equal(loadCloneCopy(3, 'JCM800'), null);
  });
});
