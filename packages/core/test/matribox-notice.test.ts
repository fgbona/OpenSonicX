import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseMbFrame } from '../src/matribox/frame.ts';
import { mbReadCurrentPresetNumber, unwrapMbMessage } from '../src/matribox/message.ts';
import { parseMbNotice } from '../src/matribox/notice.ts';
import { matriboxLink } from '../src/matribox/link.ts';
import { mbSelectPreset } from '../src/matribox/write.ts';
import { FakeMatribox } from './fake-matribox.ts';

const FRAMES = new Map(
  readFileSync(new URL('./fixtures/matribox-notices.txt', import.meta.url), 'utf8')
    .split('\n')
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => {
      const [kind, , ...bytes] = l.split(' ');
      return [kind as string, Uint8Array.from(bytes.map((h) => parseInt(h, 16)))] as const;
    }),
);
const frame = (kind: string) => FRAMES.get(kind) as Uint8Array;
const notice = (kind: string) => parseMbNotice(unwrapMbMessage(parseMbFrame(frame(kind)).payload));
const tick = () => new Promise((resolve) => setImmediate(resolve));

test('the notices the unit sent on its own decode to what was done on the unit', () => {
  assert.deepEqual(notice('preset'), { kind: 'preset', index: 0x43 }); // footswitch to 17D "Cry&Cry"
  assert.deepEqual(notice('blocksOn'), { kind: 'blocksOn', on: [false, true, true, true, true, true, true, true, false, false, false, false] });
  assert.deepEqual(notice('param'), { kind: 'param', slot: 0, id: 0, value: 35 }); // knob 1
  assert.deepEqual(notice('volume'), { kind: 'volume', value: 42 }); // knob 3
  assert.deepEqual(notice('edited'), { kind: 'edited', edited: true });
  assert.deepEqual(notice('blockOn'), { kind: 'blockOn', slot: 1, on: false });
  assert.deepEqual(notice('unknown'), { kind: 'expression' }); // 08 00 05 01: the expression pedal moved (no position)
});

test("the unit's own changes of 2026-11-25 decode: a global setting, the global tempo, a chain, a save", () => {
  assert.deepEqual(notice('global'), { kind: 'global', setting: 'currentMode', value: 1 }); // capture 2
  assert.deepEqual(notice('tempo'), { kind: 'global', setting: 'tempoBpm', value: 100 }); // mb-37
  assert.deepEqual(notice('chain'), { kind: 'chain' }); // mb-42: the model knob of a block screen
  assert.deepEqual(notice('saved'), { kind: 'saved', index: 239, name: 'TESTE OSX' }); // mb-44: saved to 60D
  // Unknown global ids stay dropped; the expression pedal's message (mb-43: the same bytes for every move) only says it moved.
  assert.equal(parseMbNotice({ flag: 1, cmd: 0x11, data: Uint8Array.of(0, 0x99, 0, 0, 1, 0, 0, 0) }), null);
  assert.deepEqual(parseMbNotice({ flag: 1, cmd: 0x10, data: Uint8Array.of(8, 0, 5, 1, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, ...new Uint8Array(12)) }), { kind: 'expression' });
  assert.equal(parseMbNotice({ flag: 1, cmd: 0x05, data: Uint8Array.of(0xef, 0, 0, 0) }), null);
  assert.equal(parseMbNotice({ flag: 1, cmd: 0x10, data: Uint8Array.of(0, 0, 4, 1, 0xff) }), null);
});

test('the preset tempo tapped on the unit decodes to its BPM (mb-47: tap tempo on FS D, 50 → 63 → 142)', () => {
  const tempo = (bpm: number) => parseMbNotice({ flag: 1, cmd: 0x10, data: Uint8Array.of(4, 0, 5, 1, bpm, 0, 0, 0) });
  assert.deepEqual(tempo(0x32), { kind: 'tempo', bpm: 50 });
  assert.deepEqual(tempo(0x3f), { kind: 'tempo', bpm: 63 });
  assert.deepEqual(tempo(0x8e), { kind: 'tempo', bpm: 142 });
  assert.equal(parseMbNotice({ flag: 1, cmd: 0x10, data: Uint8Array.of(4, 0, 5, 1, 0x8e) }), null); // short: not a tempo
});

test('the drum machine state (cmd 0x13, 10 bytes) decodes', () => {
  // The connect read's reply in every capture (mb-30 … mb-39).
  const data = Uint8Array.of(0x00, 0x00, 0x07, 0x00, 0x00, 0x00, 0x3c, 0x00, 0x00, 0x5d);
  assert.deepEqual(parseMbNotice({ flag: 0, cmd: 0x13, data }), { kind: 'drum', playing: false, genre: 7, pattern: 0, bpm: 60, follow: false, volume: 93 });
  assert.equal(parseMbNotice({ flag: 0, cmd: 0x13, data: data.subarray(0, 9) }), null);
});

test('replies, other flags and short data are not notices', () => {
  assert.equal(parseMbNotice({ flag: 0, cmd: 0x11, data: Uint8Array.of(0, 0x52, 0, 0, 1, 0, 0, 0) }), null);
  assert.equal(parseMbNotice({ flag: 1, cmd: 0x10, data: Uint8Array.of(1, 0, 0x0a, 1) }), null);
});

test('the link hands notices to onNotice between and during requests, never its own answers', async () => {
  const fake = new FakeMatribox();
  const link = matriboxLink({ send: (b) => fake.send(b), listen: (r) => fake.listen(r ?? (() => undefined)) }, 1000);
  const seen: unknown[] = [];
  link.onNotice((n) => seen.push(n));
  fake.emit(frame('preset')); // between requests
  await tick();
  fake.noise = [frame('blockOn')]; // arrives before each answer
  await link.write(mbSelectPreset(5)); // its echo has the preset notice's bytes: the write takes it
  await link.read(mbReadCurrentPresetNumber()); // so does this reply
  const blockOff = { kind: 'blockOn', slot: 1, on: false };
  assert.deepEqual(seen, [{ kind: 'preset', index: 0x43 }, blockOff, blockOff]);
  link.onNotice(null);
  fake.emit(frame('preset'));
  await tick();
  assert.equal(seen.length, 3);
});
