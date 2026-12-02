import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crc8 } from '../src/frame.ts';
import { isSmartBoxPrst, parseSmartBoxPrst, SMART_BOX_PRST_LENGTH, writeSmartBoxPrst } from '../src/smart-box-prst.ts';
import { decodePreset } from '../src/dump.ts';
import { fromHex } from '../src/hex.ts';
import { FakePedal } from './fake-pedal.ts';

/** A synthetic Smart Box edit-buffer dump (476 bytes starting 12 41). */
const payload = () => new FakePedal({ smartBox: true }).editBuffer;

test('crc8 (poly 0x07, init 0, no reflection), as the .prst check byte, matches the hand-computed values', () => {
  assert.equal(crc8(new Uint8Array([])), 0x00);
  assert.equal(crc8(new Uint8Array([0x01])), 0x07);
  assert.equal(crc8(new Uint8Array([0x01, 0x02])), 0x1b);
  // The standard CRC-8 check value for "123456789".
  assert.equal(crc8(new TextEncoder().encode('123456789')), 0xf4);
});

test('writeSmartBoxPrst lays the file out: magic, check byte, FF x4, name, body', () => {
  const file = writeSmartBoxPrst(payload(), 'Flicker');
  assert.equal(file.length, SMART_BOX_PRST_LENGTH);
  assert.equal(String.fromCharCode(...file.subarray(0, 9)), 'Smart Box');
  assert.deepEqual([...file.subarray(0x10, 0x14)], [0, 0, 1, 0]);
  assert.equal(file[0x14], crc8(file.subarray(0x15)));
  assert.deepEqual([...file.subarray(0x15, 0x19)], [0xff, 0xff, 0xff, 0xff]);
  assert.equal(String.fromCharCode(...file.subarray(0x19, 0x20)), 'Flicker');
  assert.deepEqual(file.subarray(0x29, 0x29 + 474), payload().subarray(2));
});

test('a written .prst reads back to the same payload and name', () => {
  const read = parseSmartBoxPrst(writeSmartBoxPrst(payload(), 'Flicker'));
  assert.equal(read.name, 'Flicker');
  assert.equal(read.pedal, 'smart-box');
  assert.deepEqual(fromHex(read.payload), payload());
  decodePreset(fromHex(read.payload), 'smart-box');
});

test('an unnamed preset round-trips with an empty name', () => {
  assert.equal(parseSmartBoxPrst(writeSmartBoxPrst(payload(), '')).name, '');
});

test('a wrong check byte is refused', () => {
  const file = writeSmartBoxPrst(payload(), 'Flicker');
  file[0x14] = (file[0x14]! + 1) & 0xff;
  assert.throws(() => parseSmartBoxPrst(file), /checksum/);
});

test('a changed body byte fails the check byte', () => {
  const file = writeSmartBoxPrst(payload(), 'Flicker');
  file[0x100] = file[0x100]! ^ 0x01;
  assert.throws(() => parseSmartBoxPrst(file), /checksum/);
});

test('a wrong size is refused', () => {
  const file = writeSmartBoxPrst(payload(), 'Flicker');
  assert.throws(() => parseSmartBoxPrst(file.subarray(0, 526)), /wrong size/);
  assert.throws(() => parseSmartBoxPrst(new Uint8Array([...file, 0])), /wrong size/);
});

test("another pedal's .prst is refused as not a Smart Box file", () => {
  const other = new Uint8Array(SMART_BOX_PRST_LENGTH);
  other.set(new TextEncoder().encode('Pocket Master'));
  assert.throws(() => parseSmartBoxPrst(other), /not a Smart Box \.prst file/);
  assert.throws(() => parseSmartBoxPrst(new TextEncoder().encode('{"device":"Sonicake Matribox II Pro"}')), /not a Smart Box \.prst file/);
});

test('a name the pedal cannot store is refused on export', () => {
  assert.throws(() => writeSmartBoxPrst(payload(), 'A name that is far too long'));
});

test('isSmartBoxPrst recognises the magic by itself, whatever the size, and nothing else', () => {
  const file = writeSmartBoxPrst(payload(), 'Flicker');
  assert.equal(isSmartBoxPrst(file), true);
  assert.equal(isSmartBoxPrst(file.subarray(0, 20)), true);
  assert.equal(isSmartBoxPrst(new Uint8Array(0)), false);
  assert.equal(isSmartBoxPrst(new TextEncoder().encode('Pocket Master'.padEnd(20, '\0'))), false);
});

test('a stored-preset body carries its own tail into the file; an edit buffer gets the constant', () => {
  const extra = [0x04, 0x00, 0x08, 0x00, 0x09, 0x00, 0x00, 0x00, 0x07, 0x00, 0x00, 0x00];
  const stored = Uint8Array.from([...payload(), ...extra]);
  assert.deepEqual([...writeSmartBoxPrst(stored, 'A').subarray(0x203)], extra);
  assert.deepEqual([...writeSmartBoxPrst(payload(), 'A').subarray(0x203)], [4, 0, 8, 0, 1, 0, 0, 0, 1, 0, 0, 0]);
});
