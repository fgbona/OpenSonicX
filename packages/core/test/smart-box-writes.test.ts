import { test } from 'node:test';
import assert from 'node:assert/strict';
import { smartBoxCatalog } from '../src/catalog.ts';
import { profileClearBlob, profileRenameBlob } from '../src/clo/codec.ts';
import { selectModel, setAmpMode, setBlockOn, setChain, setFootswitch, setParam } from '../src/commands.ts';
import { decodePreset } from '../src/dump.ts';
import { applyEdit, describeEdits, editsNotTaken, refusedEdit, type Edit } from '../src/edit.ts';
import { buildFrame, parseFrame } from '../src/frame.ts';
import { factoryReset, setExpFsTarget, setGlobal } from '../src/globals.ts';
import { toHex } from '../src/hex.ts';
import { chunkFrames, irClearBlob, irRenameBlob } from '../src/ir-upload.ts';
import { PocketMasterLink, type MidiPort } from '../src/link.ts';
import { isSmartBoxWrite, SMART_BOX_WRITE_REFUSED } from '../src/profile.ts';
import { copyPreset, savePreset, selectPreset, setPresetBpm, setPresetVolume } from '../src/slots.ts';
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
  'amp mode to normal 11 49 module 9': setAmpMode(false),
  'capture 1 model 11 47 module 9': selectModel(9, 0x07000000),
  'model 11 47': selectModel(7, SMART_BOX_DLY),
  'chain 11 44': setChain([8, 7, 6, 2, 3, 4, 5, 1, 0]),
  'preset volume 11 42 01': setPresetVolume(100),
  'BPM 11 42 02': setPresetBpm(120),
  'footswitch 11 4D': setFootswitch('fs1', 2, true),
  'global 11 11': setGlobal('masterVolume', 50),
  'EXP/FS target 11 17': setExpFsTarget('exp', 1),
};
const ALLOWED_PRESET_OPS = {
  'select 11 43': selectPreset(49),
  'save 11 4A': savePreset(49, 'Scratch'),
  'copy 11 4B': copyPreset(49, 3),
  'copy from a factory slot 11 4B': copyPreset(47, 99),
};

const REFUSED = {
  'global 11 11, an unidentified record 08 04': buildFrame([0x11, 0x11, 0x08, 0x04, 0, 0, 1, 0, 0, 0]),
  'global 11 11, master volume 101': buildFrame([0x11, 0x11, 0x02, 0x02, 0, 0, 101, 0, 0, 0]),
  'footswitch 11 4D, module 9': buildFrame([0x11, 0x4d, 0, 9, 1]),
  'factory reset 11 3F': factoryReset(),
  'IR clear 11 23': chunkFrames(irClearBlob(0))[0]!,
  'IR rename 11 22': chunkFrames(irRenameBlob(0, 'x'))[0]!,
  'capture clear 11 27': chunkFrames(profileClearBlob(0))[0]!,
  'capture rename 11 26': chunkFrames(profileRenameBlob(0, 'x'))[0]!,
  'amp mode 11 49 module 9, value 2': buildFrame([0x11, 0x49, 9, 0, 0, 0, 2, 0, 0, 0]),
  'amp mode 11 49 module 10': buildFrame([0x11, 0x49, 10, 0, 0, 0, 1, 0, 0, 0]),
  'model 11 47 module 9, a code that is no capture': selectModel(9, 0x07100000),
};

test('the Smart Box allowlist takes live edits, chain, volume, BPM, footswitch, settings, select, save and copy only', () => {
  for (const [what, bytes] of Object.entries({ ...ALLOWED, ...ALLOWED_PRESET_OPS })) assert.ok(isSmartBoxWrite(bytes), what);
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

/** A set frame built by hand (the builders refuse these shapes). */
const raw = (...payload: number[]) => buildFrame([0x11, ...payload]);
const u32 = (v: number) => [v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff];
const name10 = (s: string) => Array.from({ length: 10 }, (_, i) => s.charCodeAt(i) || 0);

test('save, copy, chain and volume pass only in their exact shape; factory slots are never written', () => {
  const malformed: Record<string, Uint8Array> = {
    'save to F01 (index 50)': raw(0x4a, ...u32(50), ...name10('Scratch'), 0, 0, 0),
    'save to F50 (index 99)': raw(0x4a, ...u32(99), ...name10('Scratch'), 0, 0, 0),
    'save, empty name': raw(0x4a, ...u32(49), ...name10(''), 0, 0, 0),
    'save, name with a control byte': raw(0x4a, ...u32(49), 0x41, 0x07, ...name10('').slice(2), 0, 0, 0),
    'save, name with a byte after its end': raw(0x4a, ...u32(49), 0x41, 0, 0x42, ...name10('').slice(3), 0, 0, 0),
    'save, leading space': raw(0x4a, ...u32(49), ...name10(' Lead'), 0, 0, 0),
    'save, non-zero tail': raw(0x4a, ...u32(49), ...name10('Scratch'), 0, 0, 1),
    'save, one byte short': raw(0x4a, ...u32(49), ...name10('Scratch'), 0, 0),
    'copy over F01': raw(0x4b, 50, 0, 3, 0),
    'copy from index 100': raw(0x4b, 49, 0, 100, 0),
    'copy onto itself': raw(0x4b, 49, 0, 49, 0),
    'copy, one byte long': raw(0x4b, 49, 0, 3, 0, 0),
    'chain without a module': raw(0x44, 0, 1, 2, 3, 4, 5, 6, 7, 7, 9),
    'chain with DRV-AMP-IR-EQ split': raw(0x44, 0, 2, 1, 3, 4, 5, 6, 7, 8, 9),
    'chain without its terminator': raw(0x44, 0, 1, 2, 3, 4, 5, 6, 7, 8, 0),
    'chain, short': raw(0x44, 0, 1, 2, 3, 4, 5, 6, 7, 8),
    'volume 101': raw(0x42, 0x01, 0x20, 0x01, 0x00, 101),
    'volume with a two-byte value': raw(0x42, 0x01, 0x20, 0x01, 0x00, 50, 0),
    'volume, other record tag': raw(0x42, 0x01, 0x21, 0x01, 0x00, 50),
  };
  for (const [what, bytes] of Object.entries(malformed)) assert.equal(isSmartBoxWrite(bytes), false, what);
  // The builders refuse a factory slot before a frame exists at all.
  assert.throws(() => savePreset(50, 'Scratch'), /only user presets/);
  assert.throws(() => copyPreset(50, 3), /destination must be a user preset/);
});

test('the amp-mode switch, a capture model and a capture knob pass on the Smart Box', () => {
  assert.ok(isSmartBoxWrite(setParam(9, 0, 55)), 'capture knob 11 48 module 9');
  assert.equal(isSmartBoxWrite(setParam(10, 0, 55)), false, 'module 10');
  assert.equal(isSmartBoxWrite(setParam(9, 8, 55)), false, 'alg 8');
  assert.ok(isSmartBoxWrite(setAmpMode(true)), 'capture mode');
  assert.ok(isSmartBoxWrite(setAmpMode(false)), 'normal mode');
  assert.ok(isSmartBoxWrite(selectModel(9, 0x0f000001)), 'capture 2');
});

test('a model swap passes only to a code the Smart Box catalog lists for that block', () => {
  const TWD_P_1X10 = 0x0a000002; // the Pocket Master's IR, absent on the Smart Box
  const BASS_4X10 = 0x0a00001e;
  assert.ok(isSmartBoxWrite(selectModel(4, BASS_4X10)), 'Bass 4x10');
  assert.ok(isSmartBoxWrite(selectModel(4, 0x0a100000)), 'user IR 1');
  assert.equal(isSmartBoxWrite(selectModel(4, TWD_P_1X10)), false, 'TWD-P 1x10');
  assert.equal(isSmartBoxWrite(selectModel(4, 0x0a0000ff)), false, 'unknown IR code');
  assert.equal(isSmartBoxWrite(selectModel(7, 0x07000028)), false, 'an AMP code in the DLY module');
  assert.equal(isSmartBoxWrite(selectModel(0, 0x12345678)), false, 'NR has one model and no other code');
});

test('a Smart Box link sends the allowed writes, each once', async () => {
  const { sent, link } = recordingLink('smart-box');
  for (const bytes of Object.values(ALLOWED)) link.edit(bytes);
  for (const bytes of Object.values(ALLOWED_PRESET_OPS)) assert.equal(await link.presetOperation(bytes), true);
  assert.deepEqual(sent, [...Object.values(ALLOWED), ...Object.values(ALLOWED_PRESET_OPS)].map(toHex));
  link.close();
});

test('a Smart Box link refuses every other write, before anything is queued, and sends nothing', async () => {
  const { sent, link } = recordingLink('smart-box');
  for (const what of ['global 11 11, an unidentified record 08 04', 'footswitch 11 4D, module 9', 'amp mode 11 49 module 9, value 2'] as const) {
    assert.throws(() => link.edit(REFUSED[what]), { message: SMART_BOX_WRITE_REFUSED }, what);
  }
  await assert.rejects(link.presetOperation(raw(0x4a, ...u32(50), ...name10('Scratch'), 0, 0, 0)), { message: SMART_BOX_WRITE_REFUSED }, 'save to F01');
  await assert.rejects(link.presetOperation(raw(0x4b, 50, 0, 3, 0)), { message: SMART_BOX_WRITE_REFUSED }, 'copy over F01');
  await assert.rejects(link.upload(irRenameBlob(0, 'x'), 3), { message: SMART_BOX_WRITE_REFUSED }, 'an IR rename in the capture domain');
  await assert.rejects(link.upload(irClearBlob(0), 4), { message: SMART_BOX_WRITE_REFUSED });
  await assert.rejects(link.upload(profileClearBlob(0), 3), { message: SMART_BOX_WRITE_REFUSED });
  assert.deepEqual(sent, []);
  assert.equal(toHex((await link.request(0x43)).payload), '12 43 01 00', 'reads still work');
  assert.equal(link.allows(REFUSED['global 11 11, an unidentified record 08 04']), false);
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

test('every Sync/Trail switch the Smart Box overlay lists is on the allowlist; an alg past the listed ones is refused', () => {
  const switches = Object.entries(smartBoxCatalog.models).flatMap(([key, models]) =>
    models.flatMap((m) => m.params.filter((p) => p.type === 'switch' && /sync|trail/i.test(p.name)).map((p) => ({ key, code: m.code, name: p.name, alg: p.alg }))),
  );
  const module = (key: string) => smartBoxCatalog.blocks.find((b) => b.key === key)!.module;
  assert.ok(switches.length > 30, `expected the overlay's Sync/Trail switches, got ${switches.length}`);
  assert.ok(switches.some((s) => s.key === 'dly' && s.code === 0x0b000014 && s.name === 'Sync'));
  assert.ok(switches.some((s) => s.key === 'fx1'));
  for (const s of switches) {
    assert.equal(isSmartBoxWrite(setParam(module(s.key), s.alg, 1)), true, `${s.key} ${s.code.toString(16)} ${s.name}`);
    assert.equal(isSmartBoxWrite(setParam(module(s.key), s.alg, 0)), true);
  }
  assert.equal(isSmartBoxWrite(setParam(module('dly'), 8, 1)), false);
  assert.equal(isSmartBoxWrite(setParam(10, 5, 1)), false);
});

test('a capture the unit reports as 0x0F00000N is the capture the editor sent as 0x07000000', () => {
  const before = decodePreset(new FakePedal({ smartBox: true }).editBuffer, 'smart-box');
  const pick: Edit = { kind: 'model', module: 3, code: 0x07000000, clone: true };
  const echoed = (code: number) => {
    const after = applyEdit(before, pick);
    return { ...after, chain: after.chain.map((b) => (b.module === 3 ? { ...b, code } : b)) };
  };
  assert.deepEqual(editsNotTaken(echoed(0x0f000000), [pick]), [], 'capture 1 echoed as 0x0F000000');
  assert.deepEqual(editsNotTaken(echoed(0x0f000001), [pick]), [pick], 'another capture is still not taken');
  assert.deepEqual(editsNotTaken(echoed(0x07000003), [{ ...pick, clone: false }]), [{ ...pick, clone: false }], 'a normal amp is compared whole');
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

test('refusedEdit names the first edit with a write the pedal refuses, so the assistant can drop just that one', () => {
  const before = decodePreset(new FakePedal({ smartBox: true }).editBuffer, 'smart-box');
  const dly = before.chain.find((b) => b.module === 7)!;
  const knob: Edit = { kind: 'param', module: 7, alg: dly.params[0]!.alg, value: 30 };
  const off: Edit = { kind: 'on', module: 7, on: !dly.on };
  const blocked = toHex(setParam(7, dly.params[0]!.alg, 30));
  const allows = (bytes: Uint8Array) => toHex(bytes) !== blocked;
  assert.equal(refusedEdit(before, [off], allows), null);
  assert.equal(refusedEdit(before, [off, knob], allows), `DLY ${dly.params[0]!.name}`);
});

test('the final allowlist: only its listed 11 xx commands pass; every other command id and message type is refused (firmware and bootloader included)', () => {
  const listed = new Set([0x11, 0x16, 0x17, 0x42, 0x43, 0x44, 0x47, 0x48, 0x49, 0x4a, 0x4b, 0x4d]);
  for (let cmd = 0; cmd <= 0xff; cmd++) {
    if (listed.has(cmd)) continue;
    for (const length of [0, 1, 4, 8, 12, 17]) assert.equal(isSmartBoxWrite(buildFrame([0x11, cmd, ...new Array<number>(length).fill(0)])), false, `11 ${cmd.toString(16)} +${length}`);
  }
  // Any message type but a set (11), whatever follows: the official app's firmware / bootloader traffic is not a listed set.
  for (let type = 0; type <= 0xff; type++) if (type !== 0x11) assert.equal(isSmartBoxWrite(buildFrame([type, 0x48, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0x80, 0x3f])), false, `type ${type.toString(16)}`);
  assert.equal(isSmartBoxWrite(factoryReset()), false, 'factory reset: only link.factoryReset sends it');
  assert.equal(isSmartBoxWrite(chunkFrames(irClearBlob(0))[0]!), false, 'IR clear: only link.clearSlot sends it');
  assert.equal(isSmartBoxWrite(chunkFrames(profileClearBlob(0))[0]!), false, 'capture clear: only link.clearSlot sends it');
});
