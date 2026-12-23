import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setFootswitch } from '../src/commands.ts';
import { decodePreset } from '../src/dump.ts';
import { applyEdit, describeEdits, diffPresets, editToCommands, editsNotTaken, type Edit } from '../src/edit.ts';
import { buildFrame, parseFrame } from '../src/frame.ts';
import { decodeGlobals, factoryReset, FS_TARGETS, globalsNotTaken, setExpFsTarget, setGlobal, type GlobalSetting } from '../src/globals.ts';
import { fromHex, toHex } from '../src/hex.ts';
import { chunkFrames, irClearBlob } from '../src/ir-upload.ts';
import { PocketMasterLink, type MidiPort } from '../src/link.ts';
import { isSmartBoxWrite, SMART_BOX_WRITE_REFUSED } from '../src/profile.ts';
import { profileClearBlob } from '../src/clo/codec.ts';
import { POCKET_PRACTICE, practiceMessage, setPresetBpm, smartBoxControl, tunerMessage } from '../src/slots.ts';
import { applyGlobalWrite, SMART_BOX_GLOBALS } from './fake-globals.ts';
import { FakePedal } from './fake-pedal.ts';

const raw = (...payload: number[]) => buildFrame([0x11, ...payload]);
const u32 = (v: number) => [v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff];
const global = (a0: number, a1: number, value: number) => raw(0x11, a0, a1, 0, 0, ...u32(value));

test('BPM 11 42 02 passes only as 40..260 in its exact shape', () => {
  assert.equal(toHex(setPresetBpm(120)), toHex(raw(0x42, 0x02, 0x20, 0x01, 0x00, 120, 0)));
  for (const bpm of [40, 120, 260]) assert.ok(isSmartBoxWrite(setPresetBpm(bpm)), String(bpm));
  assert.throws(() => setPresetBpm(39));
  assert.throws(() => setPresetBpm(261));
  const refused: Record<string, Uint8Array> = {
    'bpm 39': raw(0x42, 0x02, 0x20, 0x01, 0x00, 39, 0),
    'bpm 261': raw(0x42, 0x02, 0x20, 0x01, 0x00, 5, 1),
    'bpm, one value byte': raw(0x42, 0x02, 0x20, 0x01, 0x00, 120),
    'bpm, four value bytes': raw(0x42, 0x02, 0x20, 0x01, 0x00, 120, 0, 0, 0),
    'bpm, other record tag': raw(0x42, 0x02, 0x21, 0x01, 0x00, 120, 0),
    'preset field 3': raw(0x42, 0x03, 0x20, 0x01, 0x00, 120, 0),
  };
  for (const [what, bytes] of Object.entries(refused)) assert.equal(isSmartBoxWrite(bytes), false, what);
});

test('global settings 11 11 pass for the identified records only, each in its range', () => {
  const ok: Record<string, Uint8Array> = {
    master: setGlobal('masterVolume', 100),
    input: setGlobal('inputLevel', -20),
    fxRec: setGlobal('fxRecLevel', 20),
    monitor: setGlobal('monitorLevel', 0),
    btRec: setGlobal('btRecLevel', -3),
    backlight: setGlobal('backlight', 10),
    boot: setGlobal('bootProtection', 1),
    mode: setGlobal('mode', 0),
    reamp: setGlobal('reamp', 1),
    eco: setGlobal('eco', 1),
    expFsType: setGlobal('expFsType', 2),
  };
  for (const [what, bytes] of Object.entries(ok)) assert.ok(isSmartBoxWrite(bytes), what);
  const refused: Record<string, Uint8Array> = {
    'master 101': global(0x02, 0x02, 101),
    'master -1': global(0x02, 0x02, -1),
    'level 21': global(0x01, 0x03, 21),
    'level -21': global(0x01, 0x03, -21),
    'backlight 11 (the unit reports 5 on a 0..10 scale)': global(0x03, 0x02, 11),
    'flag 2': global(0x05, 0x02, 2),
    'exp/fs type 3': global(0x01, 0x05, 3),
    'battery-only (06 02): not confirmed': setGlobal('battOnly', 1),
    'firmware record 01 01': global(0x01, 0x01, 1),
    'unknown record 08 04': global(0x08, 0x04, 1),
    'unknown record 09 04': global(0x09, 0x04, 1),
    'unknown record 02 01': global(0x02, 0x01, 1),
    'non-zero padding': raw(0x11, 0x02, 0x02, 1, 0, ...u32(50)),
    short: raw(0x11, 0x02, 0x02, 0, 0, 50),
    long: raw(0x11, 0x02, 0x02, 0, 0, ...u32(50), 0),
  };
  for (const [what, bytes] of Object.entries(refused)) assert.equal(isSmartBoxWrite(bytes), false, what);
});

test('EXP/FS targets 11 16 / 11 17 pass in their register shapes and ranges', () => {
  for (const [slot, max] of [
    ['exp', 7],
    ['fs', 17],
    ['fs1', 17],
    ['fs2', 17],
  ] as const) {
    assert.ok(isSmartBoxWrite(setExpFsTarget(slot, 0)), `${slot} 0`);
    assert.ok(isSmartBoxWrite(setExpFsTarget(slot, max)), `${slot} ${max}`);
  }
  const refused: Record<string, Uint8Array> = {
    'exp 8': raw(0x17, 0x01, 8),
    'exp, other sub': raw(0x17, 0x00, 1),
    'fs 18': raw(0x16, 0x00, 18),
    'fs, sub 1': raw(0x16, 0x01, 1),
    'fs, sub 6': raw(0x16, 0x06, 1),
    'fs, long': raw(0x16, 0x00, 1, 0),
    'exp, short': raw(0x17, 0x01),
  };
  for (const [what, bytes] of Object.entries(refused)) assert.equal(isSmartBoxWrite(bytes), false, what);
});

test('the footswitch 11 4D passes over modules 0..8 only, FS1 or FS2, on or off', () => {
  assert.equal(toHex(setFootswitch('fs1', 2, true)), toHex(raw(0x4d, 0, 2, 1)));
  assert.equal(toHex(setFootswitch('fs2', 8, false)), toHex(raw(0x4d, 1, 8, 0)));
  for (const fs of ['fs1', 'fs2'] as const) for (const m of [0, 4, 8]) for (const on of [true, false]) assert.ok(isSmartBoxWrite(setFootswitch(fs, m, on)), `${fs} ${m} ${on}`);
  assert.throws(() => setFootswitch('fs1', 9, true));
  const refused: Record<string, Uint8Array> = {
    'module 9 (amp mode)': raw(0x4d, 0, 9, 1),
    'module 255': raw(0x4d, 0, 255, 1),
    'switch 2': raw(0x4d, 2, 2, 1),
    'on = 2': raw(0x4d, 0, 2, 2),
    short: raw(0x4d, 0, 2),
    long: raw(0x4d, 0, 2, 1, 0),
    'u32 fields (the old guess)': raw(0x4d, 0, 0, 0, 0, 7, 0, 0, 0, 1, 0, 0, 0),
  };
  for (const [what, bytes] of Object.entries(refused)) assert.equal(isSmartBoxWrite(bytes), false, what);
});

test('the tuner CC 58 passes as exactly 127 or 0 on channel 1; other Control Changes and bytes do not', () => {
  assert.ok(isSmartBoxWrite(tunerMessage(true)));
  assert.ok(isSmartBoxWrite(tunerMessage(false)));
  const refused: Record<string, Uint8Array> = {
    'other controller': Uint8Array.of(0xb0, 0x3d, 0x7f), // 61, the Matribox's auto record
    'other channel': Uint8Array.of(0xb1, 0x3a, 0x7f),
    'other value': Uint8Array.of(0xb0, 0x3a, 0x40),
    'program change': Uint8Array.of(0xc0, 0x03),
    'long CC': Uint8Array.of(0xb0, 0x3a, 0x7f, 0x00),
    empty: Uint8Array.of(),
  };
  for (const [what, bytes] of Object.entries(refused)) assert.equal(isSmartBoxWrite(bytes), false, what);
});

test('tap tempo and the two footswitch presses pass as exactly CC 70, 71 and 72 = 127 on channel 1', () => {
  assert.deepEqual([...smartBoxControl('tap')], [0xb0, 70, 127]);
  assert.deepEqual([...smartBoxControl('fs1')], [0xb0, 71, 127]);
  assert.deepEqual([...smartBoxControl('fs2')], [0xb0, 72, 127]);
  for (const control of ['tap', 'fs1', 'fs2'] as const) assert.ok(isSmartBoxWrite(smartBoxControl(control)), control);
  // Neighbours, other values, other channels and a longer message stay blocked.
  for (const bytes of [
    [0xb0, 69, 127],
    [0xb0, 73, 127],
    [0xb0, 70, 0],
    [0xb0, 71, 64],
    [0xb1, 72, 127],
    [0xb0, 70, 127, 0],
  ])
    assert.equal(isSmartBoxWrite(Uint8Array.from(bytes)), false, bytes.join(' '));
});

test('the footswitch mode passes as exactly CC 29 = 0 (Preset) and 127 (Stomp) on channel 1', () => {
  assert.deepEqual([...smartBoxControl('presetMode')], [0xb0, 29, 0]);
  assert.deepEqual([...smartBoxControl('stompMode')], [0xb0, 29, 127]);
  for (const control of ['presetMode', 'stompMode'] as const) assert.ok(isSmartBoxWrite(smartBoxControl(control)), control);
  for (const bytes of [
    [0xb0, 29, 1],
    [0xb0, 29, 64],
    [0xb0, 28, 127],
    [0xb0, 30, 0],
    [0xb1, 29, 127],
    [0xb0, 29, 0, 0],
  ])
    assert.equal(isSmartBoxWrite(Uint8Array.from(bytes)), false, bytes.join(' '));
});

test('never allowed: factory reset 11 3F, IR clear 11 23, capture clear 11 27, and their neighbours', () => {
  const never: Record<string, Uint8Array> = {
    'factory reset 11 3F': factoryReset(),
    'factory reset with a payload': raw(0x3f, 1),
    'factory reset, global-shaped': raw(0x3f, 0x01, 0x05, 0, 0, 1, 0, 0, 0),
    'IR clear 11 23': chunkFrames(irClearBlob(0))[0]!,
    'IR clear, hand built': raw(0x23, 0),
    'capture clear 11 27': chunkFrames(profileClearBlob(0))[0]!,
    'capture clear, hand built': raw(0x27, 0),
    'IR upload 11 21': raw(0x21, 0),
    'IR rename 11 22': raw(0x22, 0),
    'capture upload 11 25': raw(0x25, 0),
    'capture rename 11 26': raw(0x26, 0),
    'session 11 30': raw(0x30, 1, 0),
  };
  for (const [what, bytes] of Object.entries(never)) assert.equal(isSmartBoxWrite(bytes), false, what);
  // The raw reset frame from the owner's notes.
  assert.equal(isSmartBoxWrite(Uint8Array.from([0xf0, 0x04, 0x0b, 0x00, 0x01, 0x00, 0x00, 0x00, 0x02, 0x01, 0x01, 0x03, 0x0f, 0xf7])), false);
});

/** A link over a port that records what it sends and acknowledges every write; 12 10 answers the simulated 107-byte reply. */
function link() {
  const sent: string[] = [];
  let receiver: ((b: Uint8Array) => void) | null = null;
  let globals = SMART_BOX_GLOBALS;
  const port: MidiPort = {
    send: (b) => {
      sent.push(toHex(b));
      if (b[0] !== 0xf0) return;
      const p = parseFrame(b).payload;
      if (p[0] === 0x11 && p[1] === 0x11) globals = applyGlobalWrite(globals, b);
      const reply = p[0] === 0x12 ? (p[1] === 0x10 ? Array.from(globals) : [0x12, p[1]!, 0]) : [0x14, 0x08, 0x00];
      setTimeout(() => receiver?.(buildFrame(reply)), 1);
    },
    listen: (r) => {
      receiver = r;
    },
  };
  return {
    sent,
    globals: () => globals,
    link: new PocketMasterLink(
      port,
      () => undefined,
      () => undefined,
      'smart-box',
    ),
  };
}

test('a Smart Box link sends the new writes and never the clears (on the upload path) or an unlisted record', async () => {
  const { sent, link: l } = link();
  const ok = [setPresetBpm(90), setGlobal('masterVolume', 40), setExpFsTarget('exp', 3), setFootswitch('fs1', 3, true)];
  for (const bytes of ok) l.edit(bytes);
  await l.setTuner(true);
  await l.drained();
  assert.deepEqual(sent, [...ok.map(toHex), toHex(tunerMessage(true))]);
  assert.throws(() => l.edit(global(0x08, 0x04, 1)), { message: SMART_BOX_WRITE_REFUSED });
  await assert.rejects(l.upload(irClearBlob(0), 4), { message: SMART_BOX_WRITE_REFUSED });
  await assert.rejects(l.upload(profileClearBlob(0), 3), { message: SMART_BOX_WRITE_REFUSED });
  assert.equal(sent.length, ok.length + 1);
  l.close();
});

test('press goes out after the queued edits on a Smart Box link, and never on a Pocket Master link', async () => {
  const { sent, link: l } = link();
  l.edit(setPresetBpm(90));
  await l.press('fs2');
  assert.deepEqual(sent, [toHex(setPresetBpm(90)), toHex(smartBoxControl('fs2'))]);
  l.close();
  await assert.rejects(l.press('tap'));
  const out: string[] = [];
  const pocket = new PocketMasterLink(
    { send: (b) => void out.push(toHex(b)), listen: () => undefined },
    () => undefined,
    () => undefined,
  );
  await assert.rejects(pocket.press('tap'), /Smart Box/);
  assert.deepEqual(out, []);
  pocket.close();
});

test('the Pocket Master link still refuses the footswitch 11 4D as an edit', () => {
  const port: MidiPort = { send: () => undefined, listen: () => undefined };
  const l = new PocketMasterLink(
    port,
    () => undefined,
    () => undefined,
  );
  assert.throws(() => l.edit(setFootswitch('fs1', 2, true)));
  l.close();
});

const SETTINGS: readonly [GlobalSetting, number][] = [
  ['masterVolume', 77],
  ['inputLevel', -6],
  ['fxRecLevel', 4],
  ['monitorLevel', -20],
  ['btRecLevel', 20],
  ['backlight', 9],
  ['bootProtection', 0],
  ['mode', 0],
  ['reamp', 1],
  ['eco', 1],
  ['expFsType', 1],
];

test('the 107-byte globals reply round-trips unchanged except the field written', () => {
  assert.equal(SMART_BOX_GLOBALS.length, 107);
  const base = decodeGlobals(SMART_BOX_GLOBALS)!;
  assert.deepEqual([base.masterVolume, base.backlight, base.expFsType, base.firmware], [60, 5, 0, 'V1.0.6']);
  for (const [setting, value] of SETTINGS) {
    const frame = setGlobal(setting, value);
    const after = applyGlobalWrite(SMART_BOX_GLOBALS, frame);
    assert.equal(after.length, 107, setting);
    assert.deepEqual(globalsNotTaken(SMART_BOX_GLOBALS, after, [frame]), { notTaken: [], changedElsewhere: [] }, setting);
    assert.equal((decodeGlobals(after) as unknown as Record<string, number>)[setting], value, setting);
    // Byte for byte: only the written record differs.
    const changed = Array.from(after, (b, i) => (b === SMART_BOX_GLOBALS[i] ? -1 : i)).filter((i) => i >= 0);
    assert.ok(changed.length <= 4, `${setting}: ${changed.length} bytes changed`);
  }
});

test('globalsNotTaken names a setting the unit kept and a record that changed on its own', () => {
  const frame = setGlobal('inputLevel', -6);
  // Not taken: the reply is as before.
  assert.deepEqual(globalsNotTaken(SMART_BOX_GLOBALS, SMART_BOX_GLOBALS, [frame]), { notTaken: ['inputLevel'], changedElsewhere: [] });
  // Taken, but an unidentified record (08 04) moved as well.
  const after = applyGlobalWrite(SMART_BOX_GLOBALS, frame);
  const idx = Array.from(after).findIndex((_, i) => after[i] === 0x08 && after[i + 1] === 0x04 && after[i + 2] === 0x06);
  const moved = after.slice();
  moved[idx + 4] = 0x7f;
  assert.deepEqual(globalsNotTaken(SMART_BOX_GLOBALS, moved, [frame]), { notTaken: [], changedElsewhere: ['08 04'] });
  // A shorter reply fails every written record and the rest.
  assert.deepEqual(globalsNotTaken(SMART_BOX_GLOBALS, after.slice(0, 60), [frame]).notTaken.length, 0);
  assert.ok(globalsNotTaken(SMART_BOX_GLOBALS, after.slice(0, 60), [frame]).changedElsewhere.length > 0);
  // Two writes to the same setting: the later one is what is checked.
  const two = [setGlobal('inputLevel', 3), frame];
  assert.deepEqual(globalsNotTaken(SMART_BOX_GLOBALS, after, two), { notTaken: [], changedElsewhere: [] });
});

const smart = () => decodePreset(new FakePedal({ smartBox: true }).editBuffer, 'smart-box');

test('the edit buffer record 0x0003 decodes as the FS1 and FS2 masks on the Smart Box only', () => {
  assert.deepEqual(smart().footswitch, { fs1: 0, fs2: 0 });
  assert.equal(decodePreset(new FakePedal().editBuffer).footswitch, undefined, 'the Pocket Master has none');
  // P02 on the unit: FS1 = DRV (bit 2), FS2 = DLY + RVB (bits 7 and 8).
  const buffer = new FakePedal({ smartBox: true }).editBuffer;
  const masks = new DataView(buffer.buffer, buffer.byteOffset);
  let o = 6 + masks.getUint16(4, true);
  while (masks.getUint16(o, true) !== 3) o += 4 + masks.getUint16(o + 2, true);
  masks.setUint32(o + 4, 0x4, true);
  masks.setUint32(o + 8, 0x180, true);
  assert.deepEqual(decodePreset(buffer, 'smart-box').footswitch, { fs1: 0x4, fs2: 0x180 });
});

test('footswitch and BPM edits apply, build their frames, diff and are checked on readback', () => {
  const before = smart();
  const edits: Edit[] = [
    { kind: 'footswitch', footswitch: 'fs1', module: 2, on: true },
    { kind: 'footswitch', footswitch: 'fs2', module: 7, on: true },
    { kind: 'footswitch', footswitch: 'fs2', module: 8, on: true },
    { kind: 'bpm', value: 96 },
  ];
  const after = edits.reduce(applyEdit, before);
  assert.deepEqual(after.footswitch, { fs1: 0x4, fs2: 0x180 });
  assert.equal(after.bpm, 96);
  assert.deepEqual(before.footswitch, { fs1: 0, fs2: 0 }, 'the input is not changed');
  assert.deepEqual(editToCommands(before, edits[0]!).map(toHex), [toHex(setFootswitch('fs1', 2, true))]);
  assert.deepEqual(editToCommands(before, edits[3]!).map(toHex), [toHex(setPresetBpm(96))]);
  assert.ok(editToCommands(before, edits[0]!).every(isSmartBoxWrite));
  // Off again clears the bit.
  assert.deepEqual(applyEdit(after, { kind: 'footswitch', footswitch: 'fs2', module: 7, on: false }).footswitch, { fs1: 0x4, fs2: 0x100 });
  // diffPresets turns one preset into the other, only for a Smart Box preset.
  assert.deepEqual(
    diffPresets(before, after).filter((e) => e.kind === 'footswitch' || e.kind === 'bpm'),
    [edits[3], edits[0], edits[1], edits[2]],
  );
  assert.deepEqual(diffPresets(after, after), []);
  // Readback: taken, then not taken.
  assert.deepEqual(editsNotTaken(after, edits), []);
  assert.deepEqual(editsNotTaken(before, edits), edits);
  assert.equal(describeEdits(editsNotTaken(before, edits), before), 'DRV FS1, DLY FS2, RVB FS2, preset BPM');
  // A module outside 0..8 or a BPM outside 40..260 is no edit.
  assert.throws(() => applyEdit(before, { kind: 'footswitch', footswitch: 'fs1', module: 9, on: true }));
  assert.throws(() => applyEdit(before, { kind: 'bpm', value: 300 }));
});

test('a Pocket Master preset never gets footswitch or BPM edits from a diff (the unit ignores them)', () => {
  const pm = decodePreset(new FakePedal().editBuffer);
  const other = { ...pm, bpm: 77 };
  assert.deepEqual(diffPresets(pm, other), []);
});

/**
 * Packet 5 of 6 of the owner's globals replies (Smart Box V1.0.6, 2026-12-01 logs): its payload is
 * bytes 76..94 of the 107-byte reply, holding 01 05 (EXP/FS type) and 08 04 (the footswitch targets).
 * Packets 1-4 and 6 were the same in every capture, so they come from SMART_BOX_GLOBALS.
 */
const OWNER_PACKET_5 = {
  before: 'F0 05 09 00 06 00 04 01 03 00 01 00 05 00 01 00 00 00 00 00 08 00 04 00 06 00 00 00 02 00 00 00 0C 00 00 00 0D 00 00 00 09 00 04 00 02 00 00 F7',
  singleFs: 'F0 0E 0C 00 06 00 04 01 03 00 01 00 05 00 01 00 00 00 01 00 08 00 04 00 06 00 00 00 02 00 00 00 0C 00 00 00 0D 00 00 00 09 00 04 00 02 00 00 F7',
  dualFx1Fx2: 'F0 00 08 00 06 00 04 01 03 00 01 00 05 00 01 00 00 00 02 00 08 00 04 00 06 00 00 00 02 00 00 00 04 00 00 00 09 00 00 00 09 00 04 00 02 00 00 F7',
};
const withPacket5 = (hex: string) => {
  const frame = parseFrame(fromHex(hex));
  assert.ok(frame.crcOk && frame.total === 6 && frame.index === 4);
  const reply = SMART_BOX_GLOBALS.slice();
  reply.set(frame.payload, 76);
  return reply;
};
const fsNames = (g: ReturnType<typeof decodeGlobals>) => g?.fsTargets && [FS_TARGETS[g.fsTargets.fs], FS_TARGETS[g.fsTargets.fs1], FS_TARGETS[g.fsTargets.fs2]];

test('the globals reply carries the EXP/FS type (01 05) and the footswitch targets (08 04, u16 at the 11 16 sub-addresses)', () => {
  const before = decodeGlobals(withPacket5(OWNER_PACKET_5.before))!;
  assert.equal(before.expFsType, 0);
  assert.deepEqual(fsNames(before), ['Tap Tempo', 'CTRL 1', 'CTRL 2']);
  assert.equal(decodeGlobals(withPacket5(OWNER_PACKET_5.singleFs))!.expFsType, 1);
  // The owner set Dual FS, Function 1 = FX1 and Function 2 = FX2, then refreshed.
  const after = decodeGlobals(withPacket5(OWNER_PACKET_5.dualFx1Fx2))!;
  assert.equal(after.expFsType, 2);
  assert.deepEqual(fsNames(after), ['Tap Tempo', 'FX1', 'FX2']);
});

test('the footswitch targets are null when 08 04 is missing, short or out of range', () => {
  const reply = SMART_BOX_GLOBALS.slice();
  assert.ok(decodeGlobals(reply)!.fsTargets);
  reply[76 + 5 + 4 + 2] = FS_TARGETS.length; // fs1 past the last target
  assert.equal(decodeGlobals(reply)!.fsTargets, null);
  // The Pocket Master's reply has no 08 04 record.
  assert.equal(decodeGlobals(SMART_BOX_GLOBALS.slice(0, 81))?.fsTargets ?? null, null);
});

test('a footswitch target write lands in 08 04 of the simulated unit', () => {
  let reply = SMART_BOX_GLOBALS;
  for (const [slot, v] of [
    ['fs', 15],
    ['fs1', 17],
    ['fs2', 10],
  ] as const)
    reply = applyGlobalWrite(reply, setExpFsTarget(slot, v));
  assert.deepEqual(decodeGlobals(reply)!.fsTargets, { fs: 15, fs1: 17, fs2: 10 });
});

test('a footswitch target written with a setting is not reported as 08 04 changing on its own', () => {
  const type = setGlobal('expFsType', 2);
  const target = setExpFsTarget('fs1', 4);
  const after = applyGlobalWrite(applyGlobalWrite(SMART_BOX_GLOBALS, type), target);
  assert.deepEqual(globalsNotTaken(SMART_BOX_GLOBALS, after, [type, target]), { notTaken: [], changedElsewhere: [] });
  assert.deepEqual(globalsNotTaken(SMART_BOX_GLOBALS, after, [type]).changedElsewhere, ['08 04']);
});

test('the looper and metronome messages: exact Control Changes, each in its range', () => {
  assert.equal(toHex(practiceMessage('looper', 127)), 'B0 3B 7F');
  assert.equal(toHex(practiceMessage('looperPlay', 0)), 'B0 3E 00');
  assert.equal(toHex(practiceMessage('looperPlaybackVolume', 100)), 'B0 42 64');
  assert.equal(toHex(practiceMessage('drumRhythm', 9)), 'B0 5E 09');
  for (const [control, value] of [
    ['looper', 64],
    ['looperRecord', 0],
    ['looperDelete', 0],
    ['looperRecordVolume', 101],
    ['drumRhythm', 10],
    ['drumVolume', 1.5],
  ] as const)
    assert.throws(() => practiceMessage(control, value), RangeError, `${control} ${value}`);
});

test('the Smart Box allowlist takes the practice messages and nothing near them', () => {
  for (const [control, { cc, values }] of Object.entries(POCKET_PRACTICE)) {
    for (const v of values) assert.ok(isSmartBoxWrite(Uint8Array.of(0xb0, cc, v)), `${control} ${v}`);
    assert.ok(!isSmartBoxWrite(Uint8Array.of(0xb1, cc, values[0]!)), `${control}: another channel`);
  }
  // Auto record, undo and the drum menu are not sent; delete goes out only as 127; no rhythm past 9.
  for (const b of [
    [61, 127],
    [63, 127],
    [92, 127],
    [64, 0],
    [60, 1],
    [65, 101],
    [94, 10],
  ])
    assert.ok(!isSmartBoxWrite(Uint8Array.of(0xb0, b[0]!, b[1]!)), b.join());
});

test('practice goes out after the queued edits, on both pedals', async () => {
  const { sent, link: l } = link();
  l.edit(setPresetBpm(90));
  await l.practice('looperRecord', 127);
  assert.deepEqual(sent, [toHex(setPresetBpm(90)), 'B0 3C 7F']);
  l.close();
  const out: string[] = [];
  const pocket = new PocketMasterLink(
    { send: (b) => void out.push(toHex(b)), listen: () => undefined },
    () => undefined,
    () => undefined,
  );
  await pocket.practice('drumPlay', 127);
  await assert.rejects(pocket.practice('drumRhythm', 10), RangeError);
  assert.deepEqual(out, ['B0 5D 7F']);
  pocket.close();
});
