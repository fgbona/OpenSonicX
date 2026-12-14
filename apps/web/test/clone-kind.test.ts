import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cloneKindFromGear, cloneKindNote, cloneKinds, loadCloneKind, saveCloneKind } from '../lib/cloneKind.ts';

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
const memory = () => {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
};

test('TONE3000 gear maps to a capture type; anything else is unknown', () => {
  assert.equal(cloneKindFromGear('amp'), 'amp');
  assert.equal(cloneKindFromGear('full-rig'), 'full-rig');
  assert.equal(cloneKindFromGear('pedal'), 'pedal');
  assert.equal(cloneKindFromGear('outboard'), 'unknown');
  assert.equal(cloneKindFromGear(''), 'unknown');
  assert.equal(cloneKindFromGear(undefined), 'unknown');
});

test('the type is kept by slot and name: a renamed or replaced slot is unknown again, other slots are untouched', () => {
  withStorage(memory(), () => {
    assert.equal(loadCloneKind(3, 'JCM800'), 'unknown');
    saveCloneKind(3, ' JCM800 ', 'full-rig');
    saveCloneKind(4, 'Rat', 'pedal');
    assert.equal(loadCloneKind(3, 'JCM800'), 'full-rig');
    assert.equal(loadCloneKind(3, 'JCM800 2'), 'unknown', 'renamed');
    assert.equal(loadCloneKind(2, 'JCM800'), 'unknown', 'another slot');
    assert.equal(loadCloneKind(4, 'Rat'), 'pedal');
    saveCloneKind(3, 'JCM800', 'amp');
    assert.equal(loadCloneKind(3, 'JCM800'), 'amp', 'corrected');
    assert.deepEqual(cloneKinds(['a', 'b', 'c', 'JCM800', 'Rat']), ['unknown', 'unknown', 'unknown', 'amp', 'pedal']);
  });
});

test('a storage that throws or holds junk gives unknown without failing', () => {
  const boom = () => {
    throw new Error('blocked');
  };
  withStorage({ getItem: boom, setItem: boom }, () => {
    saveCloneKind(0, 'x', 'amp');
    assert.equal(loadCloneKind(0, 'x'), 'unknown');
  });
  withStorage({ getItem: () => '[1,2]', setItem: boom }, () => assert.equal(loadCloneKind(0, 'x'), 'unknown'));
  withStorage({ getItem: () => '{"0":{"name":"x","kind":"bogus"}}', setItem: boom }, () => assert.equal(loadCloneKind(0, 'x'), 'unknown'));
});

test('the note says what the type means; unknown says nothing', () => {
  assert.equal(cloneKindNote('full-rig'), 'full rig: includes a cab');
  assert.equal(cloneKindNote('amp'), 'amp only');
  assert.equal(cloneKindNote('pedal'), 'pedal');
  assert.equal(cloneKindNote('unknown'), '');
  assert.equal(cloneKindNote(undefined), '');
});
