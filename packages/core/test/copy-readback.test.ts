import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyStoredPreset } from '../src/pedal.ts';
import type { PocketMasterLink } from '../src/link.ts';
import { Query } from '../src/queries.ts';
import { FakePedal } from './fake-pedal.ts';

const GET = 0x12;
const SOURCE = 0;
const DESTINATION = 31;

/** A link whose 12 4F answers come from `slots`, and whose destination reads can be made stale. */
function fakeLink(stored: (index: number, read: number) => Uint8Array, copyOk = true) {
  const reads = new Map<number, number>();
  const link = {
    profile: { pedal: 'smart-box' },
    presetOperation: async () => copyOk,
    request: async (query: number, args: number[]) => {
      assert.equal(query, Query.STORED_PRESET);
      const index = args[0]!;
      const n = (reads.get(index) ?? 0) + 1;
      reads.set(index, n);
      return { payload: stored(index, n) };
    },
  } as unknown as PocketMasterLink;
  return { link, reads };
}

const pedal = new FakePedal({ smartBox: true });
const storedReply = (slot: Uint8Array) => Uint8Array.from([GET, 0x4f, 0xff, 0xff, 0xff, 0xff, ...new Array(16).fill(0), ...slot.subarray(2)]);
const copied = storedReply(pedal.slots[SOURCE]!);
const stale = storedReply(pedal.slots[DESTINATION]!);
const noPause = async () => undefined;

test('a destination read that is still stale is read again, and the copy is accepted once it holds the source', async () => {
  const { link, reads } = fakeLink((index, read) => (index === SOURCE || read > 1 ? copied : stale));
  const pauses: number[] = [];
  await copyStoredPreset(link, DESTINATION, SOURCE, async (ms) => void pauses.push(ms));
  assert.equal(reads.get(DESTINATION), 2);
  assert.equal(reads.get(SOURCE), 1, 'only the destination is read again');
  assert.deepEqual(pauses, [300]);
});

test('a destination that never holds the source is named after three more reads', async () => {
  const { link, reads } = fakeLink((index) => (index === SOURCE ? copied : stale));
  await assert.rejects(copyStoredPreset(link, DESTINATION, SOURCE, noPause), /^Error: copied, but P32 does not hold the same preset as P01$/);
  assert.equal(reads.get(DESTINATION), 4);
});

test('a copy the pedal reports as failed is not read back', async () => {
  const { link, reads } = fakeLink(() => copied, false);
  await assert.rejects(copyStoredPreset(link, DESTINATION, SOURCE, noPause), /^Error: the pedal reported that the copy failed; P32 was not changed$/);
  assert.equal(reads.size, 0);
});
