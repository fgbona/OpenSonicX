import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseMbNotice, type MbNotice } from '../src/matribox/notice.ts';
import { matriboxLink } from '../src/matribox/link.ts';
import { parseMbPreset } from '../src/matribox/preset.ts';
import { mbAddBlock } from '../src/matribox/write.ts';
import { FAKE_CPU_MAX_BLOCKS, FakeMatribox } from './fake-matribox.ts';

const tick = () => new Promise((resolve) => setImmediate(resolve));

test('the overload notice decodes its cause (zxmarcos/matribox-studio: 1 DSP, 2 memory)', () => {
  const overload = (cause: number) => parseMbNotice({ flag: 1, cmd: 0x11, data: Uint8Array.of(0, 7, 0, 0, cause, 0, 0, 0) });
  assert.deepEqual(overload(1), { kind: 'overload', cause: 'cpu' });
  assert.deepEqual(overload(2), { kind: 'overload', cause: 'memory' });
  assert.equal(overload(0), null); // the flag cleared
});

test('the simulated unit refuses a third CAB/IR/CLONE and switches everything off past the simulated DSP, with the notice', async () => {
  const fake = new FakeMatribox();
  fake.noise = [];
  fake.cpuOverload = true;
  const link = matriboxLink({ send: (b) => fake.send(b), listen: (r) => fake.listen(r ?? (() => undefined)) }, 1000);
  const seen: MbNotice[] = [];
  link.onNotice((n) => seen.push(n));
  const loaded = () => parseMbPreset(fake.editBuffer).chain;
  const start = loaded().length; // "Drive AD": one CAB
  await link.write(mbAddBlock(start, 6, 0x0a100000)); // an IR: two now
  await link.write(mbAddBlock(start + 1, 11, 0x0f000000)); // a CLONE: refused
  await tick();
  assert.equal(loaded().length, start + 1);
  assert.deepEqual(
    seen.filter((n) => n.kind === 'overload'),
    [{ kind: 'overload', cause: 'memory' }],
  );
  while (loaded().length <= FAKE_CPU_MAX_BLOCKS) await link.write(mbAddBlock(loaded().length, 1, 0x01000019)); // FREQ until past the simulated DSP
  await tick();
  assert.deepEqual(seen.filter((n) => n.kind === 'overload').at(-1), { kind: 'overload', cause: 'cpu' });
  assert.ok(loaded().every((b) => !b.on));
});
