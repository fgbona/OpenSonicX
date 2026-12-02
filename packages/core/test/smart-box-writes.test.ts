import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isUnconfirmedParam, findModel, smartBoxCatalog } from '../src/catalog.ts';
import { profileClearBlob, profileRenameBlob } from '../src/clo/codec.ts';
import { selectModel, setAmpMode, setBlockOn, setChain, setParam } from '../src/commands.ts';
import { decodePreset } from '../src/dump.ts';
import { applyEdit, describeEdits, editsNotTaken, type Edit } from '../src/edit.ts';
import { buildFrame, parseFrame } from '../src/frame.ts';
import { factoryReset, setExpFsTarget, setGlobal } from '../src/globals.ts';
import { toHex } from '../src/hex.ts';
import { chunkFrames, irClearBlob, irRenameBlob } from '../src/ir-upload.ts';
import { PocketMasterLink, type MidiPort } from '../src/link.ts';
import { isSmartBoxWrite, SMART_BOX_WRITE_REFUSED } from '../src/profile.ts';
import { copyPreset, savePreset, selectPreset, setPresetVolume, tunerMessage } from '../src/slots.ts';
import { FakePedal, SMART_BOX_DLY } from './fake-pedal.ts';

/** A link over a port that records what it sends and acknowledges every write with 14 08 00. */
function recordingLink(pedal?: 'smart-box') {
  const sent: string[] = [];
  let receiver: ((b: Uint8Array) => void) | null = null;
  const port: MidiPort = {
    send: (b) => {
      sent.push(toHex(b));
      if (b[0] !== 0xf0) return;
      const reply = parseFrame(b).payload[0] === 0x12 ? [0x12, 0x43, 1, 0] : [0x14, 0x08, 0x00]; // a read query or a write
      setTimeout(() => receiver?.(buildFrame(reply)), 1);
    },
    listen: (r) => {
      receiver = r;
    },
  };
  return {
    sent,
    link: new PocketMasterLink(
      port,
      () => undefined,
      () => undefined,
      pedal,
    ),
  };
}

const ALLOWED = {
  'param 11 48': setParam(3, 0, 55),
  'on/off 11 49': setBlockOn(7, false),
  'model 11 47': selectModel(7, SMART_BOX_DLY),
  'select 11 43': selectPreset(49),
};

const REFUSED = {
  'save 11 4A': savePreset(49, 'Scratch'),
  'copy 11 4B': copyPreset(49, 3),
  'chain 11 44': setChain([0, 1, 2, 3, 4, 5, 6, 7, 8]),
  'preset volume 11 42 01': setPresetVolume(50),
  'BPM 11 42 02': buildFrame([0x11, 0x42, 0x02, 0x20, 0x01, 0x00, 120, 0]),
  'footswitch 11 4D': buildFrame([0x11, 0x4d, 0, 0, 0, 0, 7, 0, 0, 0, 1, 0, 0, 0]),
  'global 11 11': setGlobal('masterVolume', 50),
  'EXP/FS target 11 17': setExpFsTarget('exp', 1),
  'factory reset 11 3F': factoryReset(),
  'IR clear 11 23': chunkFrames(irClearBlob(0))[0]!,
  'IR rename 11 22': chunkFrames(irRenameBlob(0, 'x'))[0]!,
  'capture clear 11 27': chunkFrames(profileClearBlob(0))[0]!,
  'capture rename 11 26': chunkFrames(profileRenameBlob(0, 'x'))[0]!,
  'amp mode 11 49 module 9': setAmpMode(true),
  'tuner CC 58': tunerMessage(true),
};

test('the Smart Box allowlist takes knob, on/off, model swap and preset select only', () => {
  for (const [what, bytes] of Object.entries(ALLOWED)) assert.ok(isSmartBoxWrite(bytes), what);
  for (const [what, bytes] of Object.entries(REFUSED)) assert.equal(isSmartBoxWrite(bytes), false, what);
});

test('the Smart Box allowlist refuses a malformed frame of an allowed type', () => {
  assert.equal(isSmartBoxWrite(buildFrame([0x11, 0x48, 3, 0, 0, 0])), false, 'short parameter frame');
  assert.equal(isSmartBoxWrite(buildFrame([0x11, 0x47, 3, 0, 0, 0, 4, 0, 0, 0, 1, 0, 0, 0])), false, 'model with two different modules');
  assert.equal(isSmartBoxWrite(buildFrame([0x11, 0x43, 100, 0, 0, 0])), false, 'preset index 100');
  const bad = setBlockOn(1, true).slice();
  bad[1] = (bad[1] ?? 0) ^ 0x01; // CRC no longer matches
  assert.equal(isSmartBoxWrite(bad), false, 'bad CRC');
});

test('a Smart Box link sends the allowed writes, each once', async () => {
  const { sent, link } = recordingLink('smart-box');
  link.edit(ALLOWED['param 11 48']);
  link.edit(ALLOWED['on/off 11 49']);
  link.edit(ALLOWED['model 11 47']);
  assert.equal(await link.presetOperation(ALLOWED['select 11 43']), true);
  assert.deepEqual(sent, Object.values(ALLOWED).map(toHex));
  link.close();
});

test('a Smart Box link refuses every other write, before anything is queued, and sends nothing', async () => {
  const { sent, link } = recordingLink('smart-box');
  for (const what of ['chain 11 44', 'preset volume 11 42 01', 'BPM 11 42 02', 'global 11 11', 'EXP/FS target 11 17', 'amp mode 11 49 module 9'] as const) {
    assert.throws(() => link.edit(REFUSED[what]), { message: SMART_BOX_WRITE_REFUSED }, what);
  }
  for (const what of ['save 11 4A', 'copy 11 4B'] as const) {
    await assert.rejects(link.presetOperation(REFUSED[what]), { message: SMART_BOX_WRITE_REFUSED }, what);
  }
  await assert.rejects(link.setTuner(true), { message: SMART_BOX_WRITE_REFUSED });
  await assert.rejects(link.factoryReset(), { message: SMART_BOX_WRITE_REFUSED });
  await assert.rejects(link.upload(irRenameBlob(0, 'x'), 4), { message: SMART_BOX_WRITE_REFUSED });
  await assert.rejects(link.upload(irClearBlob(0), 4), { message: SMART_BOX_WRITE_REFUSED });
  await assert.rejects(link.upload(profileClearBlob(0), 3), { message: SMART_BOX_WRITE_REFUSED });
  assert.deepEqual(sent, []);
  assert.equal(toHex((await link.request(0x43)).payload), '12 43 01 00', 'reads still work');
  assert.equal(link.allows(REFUSED['save 11 4A']), false);
  assert.equal(link.allows(ALLOWED['param 11 48']), true);
  link.close();
});

test('the Pocket Master link is unchanged: no allowlist, its own guards only', async () => {
  const { sent, link } = recordingLink();
  assert.equal(link.profile.writes, null);
  link.edit(setChain([0, 1, 2, 3, 4, 5, 6, 7, 8]));
  link.edit(setPresetVolume(50));
  link.edit(setGlobal('masterVolume', 50));
  assert.equal(await link.presetOperation(savePreset(49, 'Scratch')), true);
  assert.equal(sent.length, 4);
  for (const bytes of Object.values(REFUSED)) assert.equal(link.allows(bytes), true);
  link.close();
});

test('only the Smart Box Sync/Trail switches not checked on the unit are unconfirmed', () => {
  const spec = (key: string, code: number, name: string) => findModel(key, code, smartBoxCatalog)!.params.find((p) => p.name === name)!;
  const ANALOG = 0x0b000014;
  const SWEEP = 0x0b000006;
  const HALL = 0x0c000001;
  assert.ok(isUnconfirmedParam('smart-box', 'dly', ANALOG, spec('dly', ANALOG, 'Sync')));
  assert.ok(isUnconfirmedParam('smart-box', 'dly', ANALOG, spec('dly', ANALOG, 'Trail')));
  assert.ok(isUnconfirmedParam('smart-box', 'dly', SMART_BOX_DLY, spec('dly', SMART_BOX_DLY, 'Trail')));
  assert.equal(isUnconfirmedParam('smart-box', 'dly', SWEEP, spec('dly', SWEEP, 'Trail')), false);
  assert.equal(isUnconfirmedParam('smart-box', 'dly', SWEEP, spec('dly', SWEEP, 'S-Sync')), false);
  assert.equal(isUnconfirmedParam('smart-box', 'rvb', HALL, spec('rvb', HALL, 'Trail')), false);
  assert.equal(isUnconfirmedParam('smart-box', 'dly', ANALOG, spec('dly', ANALOG, 'Time')), false);
  assert.equal(isUnconfirmedParam(undefined, 'dly', ANALOG, spec('dly', ANALOG, 'Sync')), false);
});

test('editsNotTaken names what the read-back edit buffer does not hold', () => {
  const before = decodePreset(new FakePedal({ smartBox: true }).editBuffer, 'smart-box');
  const dly = before.chain.find((b) => b.module === 7)!;
  const knob: Edit = { kind: 'param', module: 7, alg: dly.params[0]!.alg, value: dly.params[0]!.value === 10 ? 20 : 10 };
  const off: Edit = { kind: 'on', module: 7, on: !dly.on };
  const model: Edit = { kind: 'model', module: 7, code: 0x0b000014 };
  // Every edit taken: nothing left, even though the unit's defaults for the new model are not checked.
  const taken = [knob, off].reduce(applyEdit, before);
  assert.deepEqual(editsNotTaken(taken, [knob, off]), []);
  assert.deepEqual(editsNotTaken(applyEdit(before, model), [model]), []);
  // None taken: each is named.
  const left = editsNotTaken(before, [knob, off, model]);
  assert.deepEqual(left, [knob, off, model]);
  assert.equal(describeEdits(left, taken), `DLY ${dly.params[0]!.name}, DLY on/off, DLY model`);
});
