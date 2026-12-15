import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toHex } from '../src/hex.ts';
import { parseMbFrame } from '../src/matribox/frame.ts';
import { mbRenameClone, mbWriteCloneName } from '../src/matribox/clone.ts';
import { matriboxLink } from '../src/matribox/link.ts';
import { unwrapMbMessage } from '../src/matribox/message.ts';
import { FakeMatribox } from './fake-matribox.ts';

test('the clone rename is flag 2, cmd 0x18: u32 slot + 20-byte name', () => {
  const m = unwrapMbMessage(parseMbFrame(mbRenameClone(3, 'JCM 800')).payload);
  assert.deepEqual([m.flag, m.cmd], [2, 0x18]);
  assert.equal(toHex(m.data), `03 00 00 00 4A 43 4D 20 38 30 30${' 00'.repeat(13)}`);
});

test('mbWriteCloneName renames the slot, checks the names read back, and refuses bad input', async () => {
  const fake = new FakeMatribox();
  const link = matriboxLink({ send: (b) => fake.send(b), listen: (r) => fake.listen(r ?? (() => undefined)) }, 500);
  const names = await mbWriteCloneName(link, 3, 'Plexi Lead');
  assert.equal(names[3], 'Plexi Lead');
  await assert.rejects(mbWriteCloneName(link, 10, 'x'), RangeError);
  await assert.rejects(mbWriteCloneName(link, 3, ''), RangeError);
  await assert.rejects(mbWriteCloneName(link, 3, 'seventeen chars!!'), RangeError);
  fake.send = () => undefined; // a unit that drops it
  await assert.rejects(mbWriteCloneName(link, 4, 'Gone'), /did not answer|after the rename/);
});
