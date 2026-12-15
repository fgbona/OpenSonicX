/**
 * Moving a capture to another CLONE slot: the presets whose CLONE blocks select it are pointed at
 * the new slot (mbRepointClones, pure), and mbMoveClone writes the captures, then those presets,
 * each backed up first and read back, against the simulated unit.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { encodeClo } from '../src/clo/codec.ts';
import { fromHex } from '../src/hex.ts';
import { mbClonesUsed, mbMoveClone, mbRepointClones } from '../src/matribox/clone-move.ts';
import { matriboxLink } from '../src/matribox/link.ts';
import { mbPresetBody, parseMbPreset } from '../src/matribox/preset.ts';
import { FakeMatribox } from './fake-matribox.ts';

// The owner's own unit: "Drive AD" (DRV, DYN, AMP, CAB, ...), decompressed device reply.
const DRIVE_AD = fromHex(
  readFileSync(new URL('./fixtures/matribox-preset-drive-ad.txt', import.meta.url), 'utf8')
    .split('\n')
    .filter((l) => l && !l.startsWith('#'))
    .join(''),
);
/** Section 4's body starts here in a 1211-byte device read (u32 number, 4 sections of tag + length + body before it). */
const SEC4 = 185;
const AMP_SLOT = 2; // Drive AD stores its AMP in storage slot 2
/** Drive AD with its AMP turned into a CLONE block playing capture `clone`, as a preset that uses one stores it. */
function withClone(clone: number, slot = AMP_SLOT): Uint8Array {
  const out = Uint8Array.from(DRIVE_AD);
  out[SEC4 + 16 + slot] = 11;
  new DataView(out.buffer).setUint32(SEC4 + 28 + 4 * slot, 0x0f000000 | clone, true);
  return out;
}
const clo = (seed: number) =>
  encodeClo({
    arrayA: Float32Array.from({ length: 128 }, (_, i) => (i === 0 ? 0.5 : 0)),
    arrayB: Float32Array.from({ length: 2048 }, (_, i) => (0.9 - seed / 100) ** i),
    gains: [0.0858, 0.0863, 747, 753],
  });
const link = (fake: FakeMatribox) => matriboxLink({ send: (b) => fake.send(b), listen: (r) => fake.listen(r ?? (() => undefined)) }, 1000);
const quiet = () => {
  const fake = new FakeMatribox();
  fake.noise = [];
  return fake;
};
const u32 = (d: Uint8Array, at: number) => new DataView(d.buffer, d.byteOffset).getUint32(at, true);

test('mbClonesUsed names the CLONE slots a preset plays (none in Drive AD as read)', () => {
  assert.deepEqual(mbClonesUsed(parseMbPreset(DRIVE_AD)), []);
  assert.deepEqual(mbClonesUsed(parseMbPreset(withClone(3))), [3]);
});

test('mbRepointClones changes only the fxid of the CLONE blocks the map names', () => {
  const preset = parseMbPreset(withClone(3));
  const moved = mbRepointClones(preset, new Map([[3, 9]]));
  assert.ok(moved);
  assert.equal(moved.chain.find((b) => b.moduleIndex === 11)?.fxid, 0x0f000009);
  assert.equal(moved.number, preset.number);
  const [before, after] = [mbPresetBody(preset), mbPresetBody(moved)];
  const changed = Array.from(after.keys()).filter((i) => after[i] !== before[i]);
  assert.equal(changed.length, 1, 'one byte: the capture number');
  assert.equal(mbRepointClones(preset, new Map([[4, 9]])), null, 'another capture: nothing to write');
  assert.equal(mbRepointClones(parseMbPreset(DRIVE_AD), new Map([[3, 9]])), null, 'no CLONE block');
  // A swap in one pass: each block takes the other's slot, not both the same.
  const two = withClone(3);
  two[SEC4 + 16 + 3] = 11;
  new DataView(two.buffer).setUint32(SEC4 + 28 + 12, 0x0f000009, true);
  const swapped = mbRepointClones(
    parseMbPreset(two),
    new Map([
      [3, 9],
      [9, 3],
    ]),
  );
  assert.deepEqual(swapped && mbClonesUsed(swapped), [9, 3]);
  assert.throws(() => mbRepointClones(preset, new Map([[3, 10]])), RangeError);
});

test('mbMoveClone backs up the presets, writes the capture, then each preset (read back); only those', async () => {
  const fake = quiet();
  fake.fillCloneSlot(5, 'Uses four', 3);
  fake.fillCloneSlot(10, 'Also four', 3);
  fake.fillCloneSlot(20, 'Uses eight', 7);
  const kept: number[][] = [];
  const steps: string[] = [];
  const result = await mbMoveClone(
    link(fake),
    { uploads: [{ slot: 9, name: 'JCM800', clo: clo(0) }], map: new Map([[3, 9]]), presets: [5, 10] },
    {
      keep: (held) => {
        assert.equal(fake.cloneUploads.length + fake.presetWrites.length, 0, 'kept before anything is written');
        kept.push([...held.keys()]);
      },
      onProgress: (p) => steps.push(p.step),
    },
  );
  assert.deepEqual(kept, [[5, 10]]);
  assert.deepEqual(result.written, ['CLONE 10', '2B', '3C']);
  assert.equal(fake.cloneUploads.length, 1);
  assert.equal(u32(fake.cloneUploads[0] as Uint8Array, 0), 9);
  assert.deepEqual(
    fake.presetWrites.map((w) => u32(w, 0)),
    [5, 10],
  );
  for (const i of [5, 10]) assert.deepEqual(mbClonesUsed(parseMbPreset(fake.stored(i) as Uint8Array)), [9]);
  assert.deepEqual(mbClonesUsed(parseMbPreset(fake.stored(20) as Uint8Array)), [7], 'another capture: untouched');
  assert.equal(fake.current, 0x42, 'the preset that was loaded is loaded again');
  assert.deepEqual(steps, ['Backing up 2B', 'Backing up 3C', 'Writing CLONE 10', 'Writing 2B', 'Writing 3C', 'Loading']);
});

test('mbMoveClone stops at the first preset the unit did not store and says what was written', async () => {
  const fake = quiet();
  fake.fillCloneSlot(5, 'Uses four', 3);
  fake.fillCloneSlot(10, 'Also four', 3);
  fake.dropsPresetWriteTo = 10;
  await assert.rejects(
    mbMoveClone(link(fake), { uploads: [{ slot: 9, name: 'JCM800', clo: clo(0) }], map: new Map([[3, 9]]), presets: [5, 10] }, { keep: () => undefined }),
    /Move stopped at 3C: .*Already written: CLONE 10, 2B\. .*restore them from Backups/,
  );
  assert.equal(fake.current, 0x42);
});

test('mbMoveClone writes nothing when the backups cannot be kept, or a preset cannot be read', async () => {
  const fake = quiet();
  fake.fillCloneSlot(5, 'Uses four', 3);
  const move = { uploads: [{ slot: 9, name: 'JCM800', clo: clo(0) }], map: new Map([[3, 9]]), presets: [5] };
  await assert.rejects(
    mbMoveClone(link(fake), move, {
      keep: () => {
        throw new Error('storage full');
      },
    }),
    /backups could not be kept \(storage full\)\. Nothing was written/,
  );
  assert.equal(fake.cloneUploads.length + fake.presetWrites.length, 0);
  await assert.rejects(mbMoveClone(link(fake), { ...move, presets: [240] }, { keep: () => undefined }), RangeError);
  await assert.rejects(mbMoveClone(link(fake), { ...move, map: new Map([[3, 3]]) }, { keep: () => undefined }), /to itself/);
});

test('a swap writes both captures, then repoints both ways in one pass', async () => {
  const fake = quiet();
  fake.fillCloneSlot(5, 'Uses four', 3);
  fake.fillCloneSlot(6, 'Uses ten', 9);
  await mbMoveClone(
    link(fake),
    {
      uploads: [
        { slot: 9, name: 'JCM800', clo: clo(0) },
        { slot: 3, name: 'Twin', clo: clo(1) },
      ],
      map: new Map([
        [3, 9],
        [9, 3],
      ]),
      presets: [5, 6],
    },
    { keep: () => undefined },
  );
  assert.deepEqual(
    fake.cloneUploads.map((d) => u32(d, 0)),
    [9, 3],
  );
  assert.deepEqual(mbClonesUsed(parseMbPreset(fake.stored(5) as Uint8Array)), [9]);
  assert.deepEqual(mbClonesUsed(parseMbPreset(fake.stored(6) as Uint8Array)), [3]);
});
