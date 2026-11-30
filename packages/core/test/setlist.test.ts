import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applySetlist, moveSlot, planSetlist, swapSlots, type SetlistAdapter, type SlotWrite } from '../src/setlist.ts';
import { reorderPresets, type BackupFile } from '../src/backup.ts';
import { mbReorderPresets } from '../src/matribox/backup-all.ts';
import { matriboxLink } from '../src/matribox/link.ts';
import { parseMbPreset } from '../src/matribox/preset.ts';
import { FakePedal } from './fake-pedal.ts';
import { FakeMatribox } from './fake-matribox.ts';

const identity = (n: number) => Array.from({ length: n }, (_, i) => i);

/** Runs the writes the way the runner does (every changed slot read first) and checks at most one preset is ever held only in memory. */
function simulate<T>(start: readonly T[], writes: readonly SlotWrite[]): T[] {
  const held = new Map(writes.map((w) => [w.slot, start[w.slot] as T]));
  const slots = [...start];
  for (const w of writes) {
    slots[w.slot] = held.get(w.from) as T;
    const onlyInMemory = [...held.values()].filter((id) => !slots.includes(id));
    assert.ok(onlyInMemory.length <= 1, `after writing ${w.slot}, ${onlyInMemory.length} presets are only in memory`);
  }
  return slots;
}

test('planSetlist: the same order writes nothing', () => {
  assert.deepEqual(planSetlist(identity(5), identity(5)), []);
  assert.deepEqual(planSetlist([], []), []);
});

test('planSetlist: a swap writes the two slots, the second from the first one held in memory', () => {
  const writes = planSetlist(['a', 'b', 'c', 'd'], ['a', 'd', 'c', 'b']);
  assert.deepEqual(writes, [
    { slot: 1, from: 3 },
    { slot: 3, from: 1 },
  ]);
  assert.deepEqual(simulate(['a', 'b', 'c', 'd'], writes), ['a', 'd', 'c', 'b']);
});

test('planSetlist: a move shifts the slots between and writes only those', () => {
  const start = identity(8);
  const desired = moveSlot(start, 5, 2); // 0 1 5 2 3 4 6 7
  assert.deepEqual(desired, [0, 1, 5, 2, 3, 4, 6, 7]);
  const writes = planSetlist(start, desired);
  assert.deepEqual(
    writes.map((w) => w.slot).sort((a, b) => a - b),
    [2, 3, 4, 5],
  );
  assert.deepEqual(simulate(start, writes), desired);
  // A move down shifts the other way.
  const down = moveSlot(start, 1, 6);
  assert.deepEqual(down, [0, 2, 3, 4, 5, 6, 1, 7]);
  assert.deepEqual(simulate(start, planSetlist(start, down)), down);
});

test('planSetlist: a rotation is one cycle, each slot written once', () => {
  const start = ['a', 'b', 'c', 'd', 'e'];
  const desired = ['e', 'a', 'b', 'c', 'd'];
  const writes = planSetlist(start, desired);
  assert.equal(writes.length, 5);
  assert.equal(new Set(writes.map((w) => w.slot)).size, 5);
  assert.deepEqual(simulate(start, writes), desired);
});

test('planSetlist: several cycles at once, and any shuffle, come out right with one preset in memory at most', () => {
  const start = identity(12);
  const desired = [1, 0, 2, 5, 3, 4, 6, 7, 11, 10, 9, 8];
  assert.deepEqual(simulate(start, planSetlist(start, desired)), desired);
  let seed = 7;
  const random = () => {
    seed = (seed * 1103515245 + 12345) % 2 ** 31;
    return seed / 2 ** 31;
  };
  for (let round = 0; round < 50; round++) {
    const shuffled = [...identity(40)].sort(() => random() - 0.5);
    const writes = planSetlist(identity(40), shuffled);
    assert.equal(writes.length, shuffled.filter((id, i) => id !== i).length, 'only the slots whose content changes');
    assert.deepEqual(simulate(identity(40), writes), shuffled);
  }
});

test('planSetlist refuses duplicates, unknown presets and another length', () => {
  assert.throws(() => planSetlist([0, 1, 2], [0, 1, 1]), /appears twice/);
  assert.throws(() => planSetlist([0, 1, 2], [0, 1, 9]), /not on the pedal/);
  assert.throws(() => planSetlist([0, 0, 2], [0, 0, 2]), /two slots/);
  assert.throws(() => planSetlist([0, 1, 2], [0, 1]), /2 slots; the pedal has 3/);
});

test('moveSlot and swapSlots check the bounds and leave the input alone', () => {
  const order = Object.freeze(identity(4));
  assert.deepEqual(swapSlots(order, 0, 3), [3, 1, 2, 0]);
  assert.deepEqual(swapSlots(order, 2, 2), [0, 1, 2, 3]);
  assert.deepEqual(moveSlot(order, 0, 3), [1, 2, 3, 0]);
  assert.deepEqual(moveSlot(order, 3, 0), [3, 0, 1, 2]);
  assert.throws(() => moveSlot(order, -1, 0), /outside 0..3/);
  assert.throws(() => moveSlot(order, 0, 4), /outside/);
  assert.throws(() => swapSlots(order, 0, 1.5), /outside/);
  assert.deepEqual(order, [0, 1, 2, 3]);
});

/** An in-memory pedal behind the adapter: slots of strings, a write that can fail. */
function memoryPedal(start: string[], failAt: number | null = null) {
  const slots = [...start];
  const log: string[] = [];
  let kept: ReadonlyMap<number, string> | null = null;
  const adapter: SetlistAdapter<string> = {
    label: (i) => `S${i}`,
    read: async (i) => {
      log.push(`read ${i}`);
      return slots[i] as string;
    },
    check: (raw) => {
      if (raw === 'bad') throw new Error('cannot write it back');
    },
    keep: (backups) => {
      kept = backups;
    },
    write: async (i, raw) => {
      log.push(`write ${i}`);
      if (i === failAt) throw new Error('the slot did not take it');
      slots[i] = raw;
    },
  };
  return { slots, log, adapter, kept: () => kept };
}

test('applySetlist reads and keeps every changed slot before the first write', async () => {
  const pedal = memoryPedal(['a', 'b', 'c']);
  const steps: string[] = [];
  const { written } = await applySetlist(pedal.adapter, planSetlist(['a', 'b', 'c'], ['c', 'b', 'a']), (p) => steps.push(p.step));
  assert.deepEqual(pedal.slots, ['c', 'b', 'a']);
  assert.deepEqual(written, ['S0', 'S2']);
  assert.deepEqual(pedal.log, ['read 0', 'read 2', 'write 0', 'write 2']);
  assert.deepEqual(
    [...(pedal.kept() ?? [])],
    [
      [0, 'a'],
      [2, 'c'],
    ],
  );
  assert.deepEqual(steps, ['Backing up S0', 'Backing up S2', 'Writing S0', 'Writing S2', 'Loading']);
});

test('applySetlist stops at the first failed write and says which slots were written', async () => {
  const pedal = memoryPedal(['a', 'b', 'c', 'd'], 2);
  const writes = planSetlist(['a', 'b', 'c', 'd'], ['b', 'c', 'd', 'a']);
  await assert.rejects(applySetlist(pedal.adapter, writes), /Organize stopped at S2: the slot did not take it\. Already written: S0, S1\. .*backed up first/);
  assert.deepEqual(pedal.slots, ['b', 'c', 'c', 'd'], 'S3 not written after the failure');
  assert.equal(pedal.kept()?.size, 4);
});

test('applySetlist writes nothing when a slot cannot be read back or the backups cannot be kept', async () => {
  const bad = memoryPedal(['a', 'bad']);
  await assert.rejects(applySetlist(bad.adapter, planSetlist(['a', 'bad'], ['bad', 'a'])), /backing up S1: cannot write it back\. Nothing was written/);
  assert.deepEqual(bad.slots, ['a', 'bad']);
  const full = memoryPedal(['a', 'b']);
  const adapter = {
    ...full.adapter,
    keep: () => {
      throw new Error('storage full');
    },
  };
  await assert.rejects(applySetlist(adapter, planSetlist(['a', 'b'], ['b', 'a'])), /backups could not be kept \(storage full\)\. Nothing was written/);
  assert.deepEqual(full.slots, ['a', 'b']);
});

const noPause = async () => undefined;
const userOrder = () => identity(50);

test('reorderPresets (Pocket Master): a swap through the restore path, backed up first, the loaded preset followed', async () => {
  const pedal = new FakePedal({}, 2); // P03 loaded
  const before = pedal.slots.map((s) => s.slice());
  const names = [...pedal.names];
  const backups: BackupFile[] = [];
  const result = await reorderPresets(pedal, planSetlist(userOrder(), swapSlots(userOrder(), 2, 9)), { onBackup: (f) => void backups.push(f), pause: noPause });
  assert.deepEqual(pedal.slots[9], before[2]);
  assert.deepEqual(pedal.slots[2], before[9]);
  assert.equal(pedal.names[9], names[2]);
  assert.equal(pedal.names[2], names[9]);
  assert.deepEqual(result, { written: ['P03', 'P10'], loaded: 9 });
  assert.equal(pedal.current, 9, 'P03 moved to P10, so P10 is loaded');
  assert.equal(backups.length, 1);
  assert.deepEqual(
    backups[0]?.slots.map((s) => s.label),
    ['P03', 'P10'],
  );
  pedal.slots.forEach((s, i) => {
    if (i !== 2 && i !== 9) assert.deepEqual(s, before[i], `P${i + 1} untouched`);
  });
});

test('reorderPresets (Pocket Master): a move with shift, and a failure midway stops with the slots written', async () => {
  const pedal = new FakePedal({}, 0);
  const before = pedal.slots.map((s) => s.slice());
  const desired = moveSlot(userOrder(), 4, 1); // P05 to P02, P02..P04 shift down
  await reorderPresets(pedal, planSetlist(userOrder(), desired), { onBackup: () => undefined, pause: noPause });
  desired.forEach((from, i) => assert.deepEqual(pedal.slots[i], before[from], `P${i + 1}`));

  const failing = new FakePedal({ nackSaveTo: 3 }, 0);
  const kept: BackupFile[] = [];
  await assert.rejects(
    reorderPresets(failing, planSetlist(userOrder(), moveSlot(userOrder(), 4, 1)), { onBackup: (f) => void kept.push(f), pause: noPause }),
    /Organize stopped at P04: .*Already written: P02, P05\./,
  );
  assert.equal(kept[0]?.slots.length, 4, 'all four changing slots were backed up');
});

test('reorderPresets refuses factory slots before anything is sent', async () => {
  const pedal = new FakePedal();
  await assert.rejects(reorderPresets(pedal, [{ slot: 50, from: 1 }], { onBackup: () => undefined }), /only user presets/);
  assert.deepEqual(pedal.received, []);
});

const mbLink = (fake: FakeMatribox) => matriboxLink({ send: (b) => fake.send(b), listen: (r) => fake.listen(r ?? (() => undefined)) }, 1000);
const mbOrder = () => identity(240);
const LOADED = 0x42; // 17C "Drive AD"

test('mbReorderPresets (Matribox): a swap backs up both slots, writes them whole and follows the loaded preset', async () => {
  const fake = new FakeMatribox();
  fake.noise = [];
  fake.fillSlot(8, 'Clean');
  const kept: ReadonlyMap<number, Uint8Array>[] = [];
  const result = await mbReorderPresets(mbLink(fake), planSetlist(mbOrder(), swapSlots(mbOrder(), LOADED, 8)), { keep: (b) => void kept.push(b) });
  assert.equal(parseMbPreset(fake.stored(8) as Uint8Array).name, 'Drive AD');
  assert.equal(parseMbPreset(fake.stored(LOADED) as Uint8Array).name, 'Clean');
  assert.deepEqual([...(kept[0]?.keys() ?? [])], [8, LOADED]);
  assert.equal(parseMbPreset(kept[0]?.get(8) as Uint8Array).name, 'Clean');
  assert.deepEqual(result, { written: ['3A', '17C'], loaded: 8 });
  assert.equal(fake.current, 8, 'the loaded "Drive AD" is loaded from 3A');
});

test('mbReorderPresets (Matribox): a write the unit does not keep stops it, the original preset loaded again', async () => {
  const fake = new FakeMatribox();
  fake.noise = [];
  ['A', 'B', 'C'].forEach((name, i) => fake.fillSlot(i, name));
  fake.dropsPresetWriteTo = 1;
  await assert.rejects(mbReorderPresets(mbLink(fake), planSetlist(mbOrder(), moveSlot(mbOrder(), 2, 0)), { keep: () => undefined }), /Organize stopped at 1B: .*section 5.*Already written: 1A, 1C\./s);
  assert.equal(parseMbPreset(fake.stored(0) as Uint8Array).name, 'C');
  assert.equal(parseMbPreset(fake.stored(2) as Uint8Array).name, 'B');
  assert.equal(parseMbPreset(fake.stored(1) as Uint8Array).name, 'B', '1B kept what it held: the write was dropped');
  assert.equal(fake.current, LOADED);
  await assert.rejects(mbReorderPresets(mbLink(fake), [{ slot: 240, from: 0 }], { keep: () => undefined }), /./);
});
