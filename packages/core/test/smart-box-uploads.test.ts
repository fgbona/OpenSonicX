/**
 * Smart Box phase "IR and capture slots": the upload path's allowlist (isSmartBoxUpload) and the
 * link that uses it. Only the user IR / captured-profile upload (11 21 / 11 25) and rename
 * (11 22 / 11 26) blobs pass, in their exact shape, slots 0..4. Clears (11 23 / 11 27), the factory
 * reset (11 3F) and every other command stay refused. Every blob here is synthetic, built in-test.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crc16Modbus, profileClearBlob, profileRenameBlob, profileUploadBlob } from '../src/clo/codec.ts';
import { parseFrame } from '../src/frame.ts';
import { factoryReset } from '../src/globals.ts';
import { fromHex, toHex } from '../src/hex.ts';
import { chunkFrames, irClearBlob, irRenameBlob, irSamplesFromWav, irUploadBlob, UploadDomain } from '../src/ir-upload.ts';
import { PocketMasterLink } from '../src/link.ts';
import { clearUserIr, clearUserProfile, renameUserIr, renameUserProfile, uploadUserIr, uploadUserProfile } from '../src/pedal.ts';
import { isSmartBoxUpload, isSmartBoxWrite, SMART_BOX_WRITE_REFUSED } from '../src/profile.ts';
import { pedalPort, wav } from './upload-port.ts';

const { IR, PROFILE } = UploadDomain;
const SLOTS = [0, 1, 2, 3, 4];
const ARRAYS = { arrayA: new Float32Array(128).fill(0.01), arrayB: new Float32Array(2048).fill(-0.02), gains: [1, 0.5, 1, 0.25] as const };
const samples = () => Int32Array.from({ length: 512 }, (_, i) => (i % 7) * 1000 - 3000);
/** A copy of `blob` with `at` set to `value`. */
const poke = (blob: Uint8Array, at: number, value: number) => {
  const copy = blob.slice();
  copy[at] = value;
  return copy;
};
const grow = (blob: Uint8Array) => Uint8Array.from([...blob, 0]);

test('the four slot writes pass in their exact shape, slots 1..5 (0..4), each in its own domain', () => {
  for (const slot of SLOTS) {
    assert.equal(isSmartBoxUpload(irUploadBlob(slot, 'V30 Cab', samples()), IR), true, `IR upload ${slot}`);
    assert.equal(isSmartBoxUpload(irRenameBlob(slot, 'Mesa 4x12'), IR), true, `IR rename ${slot}`);
    assert.equal(isSmartBoxUpload(profileUploadBlob(slot, 'GK 250ML clone', ARRAYS), PROFILE), true, `capture upload ${slot}`);
    assert.equal(isSmartBoxUpload(profileRenameBlob(slot, 'Randall Lead'), PROFILE), true, `capture rename ${slot}`);
  }
  assert.equal(isSmartBoxUpload(irRenameBlob(0, 'ten chars!'), IR), true, 'a 10-character IR name');
  assert.equal(isSmartBoxUpload(profileRenameBlob(0, 'fifteen chars!!'), PROFILE), true, 'a 15-character capture name');
});

test('IR clear 11 23, capture clear 11 27 and factory reset 11 3F are refused on both paths, every slot', () => {
  for (const slot of SLOTS) {
    assert.equal(isSmartBoxUpload(irClearBlob(slot), IR), false, `IR clear ${slot}`);
    assert.equal(isSmartBoxUpload(profileClearBlob(slot), PROFILE), false, `capture clear ${slot}`);
    assert.equal(isSmartBoxWrite(chunkFrames(irClearBlob(slot))[0]!), false, `IR clear frame ${slot}`);
    assert.equal(isSmartBoxWrite(chunkFrames(profileClearBlob(slot))[0]!), false, `capture clear frame ${slot}`);
  }
  assert.equal(isSmartBoxWrite(factoryReset()), false, 'factory reset frame');
  assert.equal(toHex(factoryReset()), 'F0 04 0B 00 01 00 00 00 02 01 01 03 0F F7', 'the frame refused is the factory reset');
  assert.equal(isSmartBoxUpload(Uint8Array.from([0x11, 0x3f]), IR), false, 'factory reset as a blob');
  assert.equal(isSmartBoxUpload(Uint8Array.from([0x11, 0x3f]), PROFILE), false, 'factory reset as a blob');
});

test('no other command passes the upload path: every 11 xx but 21/22/25/26 is refused, and so is any other type', () => {
  const rename = irRenameBlob(1, 'Mesa 4x12');
  for (let cmd = 0; cmd <= 0xff; cmd++) {
    if ([0x21, 0x22, 0x25, 0x26].includes(cmd)) continue;
    assert.equal(isSmartBoxUpload(poke(rename, 1, cmd), IR), false, `11 ${cmd.toString(16)} (IR)`);
    assert.equal(isSmartBoxUpload(poke(rename, 1, cmd), PROFILE), false, `11 ${cmd.toString(16)} (capture)`);
  }
  for (const type of [0x00, 0x12, 0x14, 0x80, 0xf0]) assert.equal(isSmartBoxUpload(poke(rename, 0, type), IR), false, `type ${type}`);
  // The Matribox's clone delete (cmd 0x11, sub 0x9000 | n) in any shape: never a Pocket-family blob.
  for (const n of SLOTS) assert.equal(isSmartBoxUpload(Uint8Array.from([0x11, 0x00, 0x90 | n, 0x00, 0x00, 0x0f]), PROFILE), false, `0x9000|${n}`);
  assert.equal(isSmartBoxUpload(new Uint8Array(0), IR), false, 'empty');
});

test('out-of-range slots are refused (5, 0x7F, 0xFF), in every blob', () => {
  const cases: [string, Uint8Array, number, UploadDomain][] = [
    ['IR upload', irUploadBlob(0, 'V30 Cab', samples()), 6, IR],
    ['IR rename', irRenameBlob(0, 'Mesa 4x12'), 2, IR],
    ['capture upload', profileUploadBlob(0, 'GK 250ML clone', ARRAYS), 6, PROFILE],
    ['capture rename', profileRenameBlob(0, 'Randall Lead'), 2, PROFILE],
  ];
  for (const [what, blob, at, domain] of cases) {
    for (const slot of [5, 6, 0x7f, 0xff]) assert.equal(isSmartBoxUpload(poke(blob, at, slot), domain), false, `${what} slot ${slot}`);
  }
  assert.throws(() => irRenameBlob(5, 'x'), /slot/);
  assert.throws(() => profileRenameBlob(5, 'x'), /slot/);
});

test('a slot write in the wrong domain, of the wrong length or with a wrong header byte is refused', () => {
  const ir = irUploadBlob(2, 'V30 Cab', samples());
  const irName = irRenameBlob(2, 'Mesa 4x12');
  const clone = profileUploadBlob(2, 'GK 250ML clone', ARRAYS);
  const cloneName = profileRenameBlob(2, 'Randall Lead');
  assert.equal(isSmartBoxUpload(ir, PROFILE), false);
  assert.equal(isSmartBoxUpload(irName, PROFILE), false);
  assert.equal(isSmartBoxUpload(clone, IR), false);
  assert.equal(isSmartBoxUpload(cloneName, IR), false);
  assert.equal(isSmartBoxUpload(ir, 0x01 as UploadDomain), false, 'preset domain');
  for (const [blob, domain] of [
    [ir, IR],
    [irName, IR],
    [clone, PROFILE],
    [cloneName, PROFILE],
  ] as const) {
    assert.equal(isSmartBoxUpload(grow(blob), domain), false, 'one byte longer');
    assert.equal(isSmartBoxUpload(blob.subarray(0, blob.length - 1), domain), false, 'one byte shorter');
  }
  // The fixed header bytes: reserved zeros, the 0x10 flag (IR), the name capacity 0x0A / 0x0F.
  for (const at of [2, 3, 4, 5, 7, 8, 9]) assert.equal(isSmartBoxUpload(poke(ir, at, ir[at]! ^ 0x01), IR), false, `IR upload byte ${at}`);
  for (const at of [3, 4, 5]) assert.equal(isSmartBoxUpload(poke(irName, at, irName[at]! ^ 0x01), IR), false, `IR rename byte ${at}`);
  for (const at of [2, 3, 4, 5, 7, 8, 9]) assert.equal(isSmartBoxUpload(poke(clone, at, clone[at]! ^ 0x01), PROFILE), false, `capture upload byte ${at}`);
  for (const at of [3, 4, 5]) assert.equal(isSmartBoxUpload(poke(cloneName, at, cloneName[at]! ^ 0x01), PROFILE), false, `capture rename byte ${at}`);
});

test('names must be 1..10 (IR) or 1..15 (capture) printable characters, zero padded', () => {
  const irName = irRenameBlob(0, 'Mesa');
  const cloneName = profileRenameBlob(0, 'Randall');
  assert.equal(isSmartBoxUpload(poke(irName, 6, 0), IR), false, 'empty IR name');
  assert.equal(isSmartBoxUpload(poke(irName, 16, 0x41), IR), false, '11-character IR name');
  assert.equal(isSmartBoxUpload(poke(irName, 7, 0x07), IR), false, 'control character');
  assert.equal(isSmartBoxUpload(poke(irName, 7, 0xc3), IR), false, 'non-ASCII');
  assert.equal(isSmartBoxUpload(poke(irName, 12, 0x41), IR), false, 'a byte after the terminating zero');
  assert.equal(isSmartBoxUpload(poke(cloneName, 21, 0x41), PROFILE), false, '16-character capture name');
  assert.equal(isSmartBoxUpload(poke(cloneName, 6, 0), PROFILE), false, 'empty capture name');
  const ir = irUploadBlob(0, 'V30', samples());
  assert.equal(isSmartBoxUpload(poke(ir, 20, 0x41), IR), false, '11-character name in the 64-byte field');
  assert.equal(isSmartBoxUpload(poke(ir, 73, 0x41), IR), false, 'a byte at the end of the name field');
  const clone = profileUploadBlob(0, 'GK', ARRAYS);
  assert.equal(isSmartBoxUpload(poke(clone, 25, 0x41), PROFILE), false, '16-character name in the 64-byte field');
});

test('the IR samples must be 512 int24 values; the capture must be a 512-tap upload .clo with a good CRC', () => {
  const ir = irUploadBlob(0, 'V30', samples());
  const view = new DataView(ir.buffer.slice(0));
  view.setInt32(74 + 4 * 100, 1 << 23, true); // one past int24 full scale
  assert.equal(isSmartBoxUpload(new Uint8Array(view.buffer), IR), false, 'a sample outside int24');
  const clone = profileUploadBlob(0, 'GK', ARRAYS);
  assert.equal(isSmartBoxUpload(poke(clone, 74, 0x00), PROFILE), false, 'bad magic');
  assert.equal(isSmartBoxUpload(poke(clone, 74 + 600, clone[74 + 600]! ^ 0xff), PROFILE), false, 'bad CRC');
  // A .clo whose header claims 2048 taps but carries 512 (CRC fixed up): refused by its header.
  const bad = clone.slice();
  const cv = new DataView(bad.buffer, 74);
  cv.setUint32(132, 2048, true);
  cv.setUint16(8, crc16Modbus(bad.subarray(74 + 12)), false);
  assert.equal(isSmartBoxUpload(bad, PROFILE), false, 'arrayB length other than 512');
});

test('a Smart Box link uploads and renames IRs and captures, reads the names back, and sends only vetted chunks', async () => {
  const pedal = pedalPort();
  const tx: string[] = [];
  const link = new PocketMasterLink(pedal.port, (e) => e.dir === 'TX' && tx.push(e.hex), undefined, 'smart-box');
  const irs = await uploadUserIr(link, 4, 'V30 Cab', wav());
  assert.equal(irs[4]?.name, 'V30 Cab');
  assert.equal((await renameUserIr(link, 4, 'V30 Mix')).at(4)?.name, 'V30 Mix');
  assert.equal((await uploadUserProfile(link, 1, 'GK 250ML clone', ARRAYS)).at(1)?.name, 'GK 250ML clone');
  assert.equal((await renameUserProfile(link, 1, 'GK Lead')).at(1)?.name, 'GK Lead');
  link.close();
  const chunks = pedal.log.filter((l) => l.startsWith('chunk'));
  assert.equal(chunks.length, 112 + 2 + 146 + 2);
  // Each operation: session, names before, chunks, names after (the readback).
  assert.deepEqual(
    pedal.log.filter((l) => !l.startsWith('chunk')),
    ['session', 'names', 'names', 'session', 'names', 'names', 'session', 'profiles', 'profiles', 'session', 'profiles', 'profiles'],
  );
  // Every TX is a read query (12 xx) or a chunk of one of the four vetted blobs: nothing else went out.
  const vetted = new Set(
    [irUploadBlob(4, 'V30 Cab', irSamplesFromWav(wav())), irRenameBlob(4, 'V30 Mix'), profileUploadBlob(1, 'GK 250ML clone', ARRAYS), profileRenameBlob(1, 'GK Lead')].flatMap((blob) =>
      chunkFrames(blob).map(toHex),
    ),
  );
  const writes = tx.filter((hex) => parseFrame(fromHex(hex)).payload[0] !== 0x12);
  assert.equal(writes.length, 112 + 2 + 146 + 2);
  for (const hex of writes) assert.ok(vetted.has(hex), `unvetted frame ${hex}`);
});

test('a Smart Box link refuses clears, out-of-range slots and malformed slot writes before anything is sent', async () => {
  const pedal = pedalPort();
  const link = new PocketMasterLink(pedal.port, () => undefined, undefined, 'smart-box');
  for (const slot of SLOTS) {
    await assert.rejects(link.upload(irClearBlob(slot), IR), { message: SMART_BOX_WRITE_REFUSED }, `IR clear ${slot}`);
    await assert.rejects(link.upload(profileClearBlob(slot), PROFILE), { message: SMART_BOX_WRITE_REFUSED }, `capture clear ${slot}`);
  }
  await assert.rejects(link.upload(poke(irRenameBlob(0, 'x'), 2, 5), IR), { message: SMART_BOX_WRITE_REFUSED }, 'IR slot 6');
  await assert.rejects(link.upload(poke(profileRenameBlob(0, 'x'), 2, 5), PROFILE), { message: SMART_BOX_WRITE_REFUSED }, 'capture slot 6');
  await assert.rejects(link.upload(irRenameBlob(0, 'x'), PROFILE), { message: SMART_BOX_WRITE_REFUSED }, 'wrong domain');
  assert.deepEqual(pedal.log, [], 'nothing reached the pedal');
  link.close();
});

test('the Pocket Master keeps its upload path unchanged: every slot write, its clears included', async () => {
  const pedal = pedalPort();
  const link = new PocketMasterLink(pedal.port, () => undefined);
  assert.equal(link.profile.writes, null);
  await link.upload(irClearBlob(0), IR);
  await link.upload(profileClearBlob(0), PROFILE);
  assert.deepEqual(pedal.names[0], null);
  assert.deepEqual(pedal.profiles[0], null);
  link.close();
});

/** pedalPort with every frame it receives recorded as hex. */
function recordedPort() {
  const pedal = pedalPort();
  const sent: string[] = [];
  return {
    pedal,
    sent,
    port: {
      ...pedal.port,
      send: (b: Uint8Array) => {
        sent.push(toHex(b));
        pedal.port.send(b);
      },
    },
  };
}
const setCommands = (sent: string[]) => sent.filter((hex) => parseFrame(fromHex(hex)).payload[0] === 0x11);

test('Smart Box: clearUserIr / clearUserProfile send exactly one 11 23 / 11 27 frame through link.clearSlot, and read the names back', async () => {
  const { pedal, sent, port } = recordedPort();
  const link = new PocketMasterLink(port, () => undefined, undefined, 'smart-box');
  const names = await clearUserIr(link, 0);
  assert.equal(names[0]?.empty, true);
  await clearUserProfile(link, 0);
  assert.deepEqual(setCommands(sent), [toHex(chunkFrames(irClearBlob(0))[0]!), toHex(chunkFrames(profileClearBlob(0))[0]!)]);
  assert.ok(
    setCommands(sent).every((hex) => parseFrame(fromHex(hex)).total === 1),
    'one packet each',
  );
  assert.deepEqual([pedal.names[0], pedal.profiles[0]], [null, null]);
  // An out-of-range slot or another domain is refused before anything is sent.
  const before = sent.length;
  await assert.rejects(clearUserIr(link, 5), /slot must be 0\.\.4/);
  await assert.rejects(link.clearSlot(UploadDomain.PRESET as never, 0), /only a user IR or capture slot/);
  assert.equal(sent.length, before);
  link.close();
});

test('Smart Box: link.factoryReset sends exactly the 11 3F frame once; edit, presetOperation and upload still refuse it', async () => {
  const sent: string[] = [];
  const link = new PocketMasterLink({ send: (b) => void sent.push(toHex(b)), listen: () => undefined }, () => undefined, undefined, 'smart-box');
  assert.throws(() => link.edit(factoryReset()), { message: SMART_BOX_WRITE_REFUSED });
  await assert.rejects(link.presetOperation(factoryReset()), { message: SMART_BOX_WRITE_REFUSED });
  await assert.rejects(link.upload(Uint8Array.from([0x11, 0x3f]), IR), { message: SMART_BOX_WRITE_REFUSED });
  assert.deepEqual(sent, []);
  await link.factoryReset();
  assert.deepEqual(sent, ['F0 04 0B 00 01 00 00 00 02 01 01 03 0F F7']);
  assert.equal(link.allows(factoryReset()), false, 'still not on the allowlist');
  assert.throws(() => link.edit(factoryReset()), { message: SMART_BOX_WRITE_REFUSED }, 'and not let through afterwards');
  link.close();
});
