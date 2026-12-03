import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildFrame, collapse, parseFrame } from '../src/frame.ts';
import { decodeNotification, describeChainNotice } from '../src/notify.ts';
import { decodePreset, type Preset } from '../src/dump.ts';
import { Reassembler } from '../src/reassembler.ts';
import { readCapture } from './capture.ts';
import { modelsFor } from '../src/catalog.ts';

const knobs = readCapture('knob-capture.txt').map((m) => parseFrame(m.bytes).payload);
function p08(): Preset {
  const r = new Reassembler();
  const rx = readCapture('p08-capture.txt')
    .filter((m) => m.dir === 'RX')
    .slice(1);
  return decodePreset(rx.map((m) => r.feed(parseFrame(m.bytes), 0)).at(-1)!.payload);
}

test('a knob turned on the pedal becomes a parameter edit', () => {
  const p = p08();
  assert.deepEqual(decodeNotification(knobs[0]!, p), { kind: 'param', module: 0, alg: 0, value: 16 });
  assert.deepEqual(decodeNotification(knobs[1]!, p), { kind: 'param', module: 1, alg: 0, value: 21 });
  assert.deepEqual(decodeNotification(knobs[2]!, p), { kind: 'param', module: 3, alg: 3, value: 52 });
});

test('a block switched on the pedal becomes an on/off edit', () => {
  const p = p08();
  assert.deepEqual(decodeNotification(knobs[3]!, p), { kind: 'on', module: 3, on: false });
  assert.deepEqual(decodeNotification(knobs[4]!, p), { kind: 'on', module: 3, on: true });
});

test('a captured-profile parameter (module 9) edits AMP when the preset is in clone mode', () => {
  const payload = Uint8Array.from([0x12, 0x48, 9, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0x48, 0x42]);
  const profile = modelsFor('clone')[0]!;
  const base = p08();
  const clone: Preset = { ...base, ampMode: 'clone', chain: base.chain.map((b) => (b.module === 3 ? { ...b, code: profile.code } : b)) };
  assert.deepEqual(decodeNotification(payload, clone), { kind: 'param', module: 3, alg: 1, value: 50 });
  assert.equal(decodeNotification(payload, p08()), null, 'ignored when the screen shows an amp model');
});

test('amp mode switched on the pedal is reported for a re-read, not applied', () => {
  const payload = Uint8Array.from([0x12, 0x49, 9, 0, 0, 0, 1, 0, 0, 0]);
  assert.deepEqual(decodeNotification(payload, p08()), { kind: 'reread' });
});

test('a model changed on the pedal (short 12 47 form) asks for a re-read', () => {
  const payload = Uint8Array.from([0x12, 0x47, 2, 0, 0, 0, 2, 0, 0, 3]);
  assert.deepEqual(decodeNotification(payload, p08()), { kind: 'reread' });
});

test('our own commands, acknowledges, flags and malformed frames are not notifications', () => {
  const p = p08();
  assert.equal(decodeNotification(knobs[5]!, p), null, 'TX 11 48 is ours');
  assert.equal(decodeNotification(knobs[6]!, p), null, '12 45 modified flag');
  assert.equal(decodeNotification(knobs[7]!, p), null, '14 08 acknowledge');
  assert.equal(decodeNotification(Uint8Array.from([0x12, 0x48, 3, 0]), p), null, 'truncated');
  assert.equal(decodeNotification(Uint8Array.from([0x12, 0x48, 3, 0, 0, 0, 7, 0, 0, 0, 0, 0, 0xc0, 0x7f]), p), null, 'NaN value');
  assert.equal(decodeNotification(Uint8Array.from([0x12, 0x48, 3, 0, 0, 0, 9, 0, 0, 0, 0, 0, 0x48, 0x42]), p), null, 'no such slot on the model');
});

test('a chain order change on the unit (12 44) asks for a re-read; its payload is described for the log', () => {
  const payload = Uint8Array.from([0x12, 0x44, 1, 0, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.deepEqual(decodeNotification(payload, p08()), { kind: 'reread' });
  assert.equal(describeChainNotice(payload), 'chain order 1 0 2 3 4 5 6 7 8 (terminator 9)');
  assert.equal(describeChainNotice(Uint8Array.from([0x12, 0x44, 1, 2])), 'chain notice, unexpected payload 12 44 01 02');
});

test('12 1B 01 and unknown 12 1B kinds ask for a re-read; the flash-write notices 02/03/04 do not', () => {
  for (const kind of [0x01, 0x00, 0x05]) assert.deepEqual(decodeNotification(Uint8Array.from([0x12, 0x1b, kind, 0, 0, 0]), p08()), { kind: 'reread' });
  for (const kind of [0x02, 0x03, 0x04]) assert.equal(decodeNotification(Uint8Array.from([0x12, 0x1b, kind, 0, 0, 0]), p08()), null);
});

// The Smart Box's tap-tempo notices: nibble-expanded on the wire (08 0F 00 00 … = 8F 00 00 00), a u32 LE after 12 42 02 20 04 00.
const bpmNotice = (...nibbles: number[]) => parseFrame(buildFrame([0x12, 0x42, 0x02, 0x20, 0x04, 0x00, ...Array.from(collapse(nibbles))])).payload;

test('a tempo change made on the unit (tap tempo) becomes a BPM edit', () => {
  const p = p08();
  assert.deepEqual(decodeNotification(bpmNotice(0x08, 0x0f, 0, 0, 0, 0, 0, 0), p), { kind: 'bpm', value: 143 });
  assert.deepEqual(decodeNotification(bpmNotice(0x07, 0x0d, 0, 0, 0, 0, 0, 0), p), { kind: 'bpm', value: 125 });
  assert.deepEqual(decodeNotification(bpmNotice(0x00, 0x04, 0x00, 0x01, 0, 0, 0, 0), p), { kind: 'bpm', value: 260 });
});

test('a BPM notice out of range, truncated, or for another preset field is ignored', () => {
  const p = p08();
  assert.equal(decodeNotification(bpmNotice(0x02, 0x07, 0, 0, 0, 0, 0, 0), p), null, '39 is below the floor');
  assert.deepEqual(decodeNotification(bpmNotice(0x02, 0x08, 0, 0, 0, 0, 0, 0), p), { kind: 'bpm', value: 40 });
  assert.equal(decodeNotification(Uint8Array.from([0x12, 0x42, 0x02, 0x20, 0x04, 0x00, 0x8f]), p), null, 'truncated');
  assert.equal(decodeNotification(Uint8Array.from([0x12, 0x42, 0x01, 0x20, 0x04, 0x00, 50, 0, 0, 0]), p), null, 'volume field');
  assert.equal(decodeNotification(Uint8Array.from([0x12, 0x42, 0x02, 0x20, 0x04, 0x00, 0x05, 0x01, 0, 0]), p), null, '261');
});
