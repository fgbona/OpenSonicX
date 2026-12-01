import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalog, findModel, modelsFor, smartBoxCatalog } from '../src/catalog.ts';
import { decodePreset, encodePreset } from '../src/dump.ts';
import { applyEdit } from '../src/edit.ts';
import { buildFrame } from '../src/frame.ts';
import { toHex } from '../src/hex.ts';
import { irRenameBlob } from '../src/ir-upload.ts';
import { PocketMasterLink, type MidiPort } from '../src/link.ts';
import { decodeNotification } from '../src/notify.ts';
import { PEDAL_NAMES, pedalOfPort } from '../src/pedals.ts';
import { forPedal, parsePresetFile, presetFile } from '../src/preset-file.ts';
import { POCKET_PROFILES, SMART_BOX_READ_ONLY } from '../src/profile.ts';
import { selectPreset } from '../src/slots.ts';
import { convertPreset, TONE_ADAPTERS } from '../src/tone/convert.ts';
import { setBlockOn } from '../src/commands.ts';
import { FakePedal, SMART_BOX_AMP, SMART_BOX_DLY } from './fake-pedal.ts';

const sbDump = () => new FakePedal({ smartBox: true }).editBuffer;
const code = (key: string, name: string, from = smartBoxCatalog) => modelsFor(key, from).find((m) => m.name === name)?.code;
const params = (key: string, c: number, from = smartBoxCatalog) => findModel(key, c, from)?.params.map((p) => `${p.name}@${p.alg}`) ?? [];

test('the Smart Box is told by its USB and Bluetooth port names', () => {
  assert.equal(pedalOfPort('Smart Box'), 'smart-box');
  assert.equal(pedalOfPort('Smart Box BLE'), 'smart-box');
  assert.equal(pedalOfPort('SmartBox MIDI 1'), 'smart-box');
  assert.equal(pedalOfPort('Pocket Master'), 'pocket-master');
  assert.equal(PEDAL_NAMES['smart-box'], 'Smart Box');
});

test('the Smart Box catalog adds its own models to the Pocket Master catalog', () => {
  assert.equal(code('amp', 'Supero 2 OD'), 0x07000028);
  assert.equal(code('amp', 'Supero 2 OD', catalog), undefined);
  assert.equal(code('fx1', 'C-Wah'), 0x05000008);
  assert.equal(code('fx2', 'Phaser ST'), 0x0400001c);
  assert.equal(code('ir', 'Bass 4x10'), 0x0a00001e);
  assert.equal(code('dly', 'Flash'), 0x0b000018);
  const sizes = (from: typeof catalog) => Object.fromEntries(Object.entries(from.models).map(([k, v]) => [k, v.length]));
  assert.deepEqual(sizes(smartBoxCatalog), { ...sizes(catalog), fx1: 27, fx2: 29, amp: 38, ir: 20, dly: 16 });
});

test('where SonicMaster and the official QME-20 data disagree, the official data wins', () => {
  assert.equal(code('ir', 'TWD-P 1x10'), undefined, 'QME-20 replaces TWD-P 1x10 with Bass 4x10');
  assert.equal(code('ir', 'TWD-P 1x10', catalog), 0x0a000002);
  assert.equal(findModel('dly', 0x0b000001, smartBoxCatalog)?.name, 'Echo', 'confirmed on the unit: the QME-20 data mislabels 0x0B000001 as Analog');
  assert.equal(findModel('dly', 0x0b000014, smartBoxCatalog)?.name, 'Analog', 'confirmed on the unit: the Pocket Master Analog is there');
  assert.deepEqual(params('dly', 0x0b000001), ['Mix@0', 'Time@1', 'F.Back@2', 'Sync@3', 'Trail@4']);
  assert.deepEqual(params('dly', 0x0b000014), ['Mix@0', 'Time@1', 'F.Back@2', 'Sync@3', 'Trail@4']);
  assert.deepEqual(params('dly', 0x0b000006), ['Mix@0', 'Time@1', 'F.Back@2', 'S-Depth@3', 'S-Rate@4', 'S-Sync@5', 'D-Sync@6', 'Trail@7']);
  assert.deepEqual(params('rvb', 0x0c00000f), ['Mix@0', 'Decay@2', 'Damp@4', 'Trail@6'], 'reverbs have Trail');
});

test('Sync and Trail are Smart Box switches only; the Pocket Master catalog is unchanged', () => {
  const chorus = 0x04000000;
  assert.deepEqual(params('fx1', chorus), ['Depth@0', 'Rate@1', 'Tone@2', 'Sync@3']);
  assert.deepEqual(params('fx1', chorus, catalog), ['Depth@0', 'Rate@1', 'Tone@2']);
  assert.equal(findModel('fx1', chorus, smartBoxCatalog)?.params[3]?.type, 'switch');
  assert.deepEqual(params('dly', 0x0b000000), ['Mix@0', 'Time@1', 'F.Back@2', 'Sync@3', 'Trail@4']);
});

test('a Smart Box dump decodes with its own models; the Pocket Master catalog would not know them', () => {
  const preset = decodePreset(sbDump(), 'smart-box');
  const amp = preset.chain.find((b) => b.key === 'amp')!;
  assert.equal(preset.pedal, 'smart-box');
  assert.equal(amp.model, 'Supero 2 OD');
  assert.deepEqual(
    amp.params.map((p) => p.name),
    ['Gain1', 'Tone1', 'Gain2', 'Tone2', 'Vol'],
  );
  assert.equal(preset.chain.find((b) => b.key === 'dly')!.model, 'Flash');
  const asPocket = decodePreset(sbDump());
  assert.equal(asPocket.pedal, undefined);
  assert.equal(asPocket.chain.find((b) => b.key === 'amp')!.model, `0x0${SMART_BOX_AMP.toString(16).toUpperCase()}`);
  assert.equal(asPocket.chain.find((b) => b.key === 'dly')!.model, `0x0${SMART_BOX_DLY.toString(16).toUpperCase()}`);
});

test('a knob turned on the Smart Box follows on a Smart Box-only model', () => {
  const preset = decodePreset(sbDump(), 'smart-box');
  const knob = Uint8Array.from([0x12, 0x48, 3, 0, 0, 0, 3, 0, 0, 0, ...new Uint8Array(Float32Array.of(77).buffer)]);
  const change = decodeNotification(knob, preset);
  assert.deepEqual(change, { kind: 'param', module: 3, alg: 3, value: 77 });
  const next = applyEdit(preset, change as never);
  assert.equal(next.chain.find((b) => b.key === 'amp')!.params.find((p) => p.name === 'Gain2')?.value, 77);
  assert.equal(next.pedal, 'smart-box');
});

function recordingLink(pedal?: 'smart-box') {
  const sent: string[] = [];
  let receiver: ((b: Uint8Array) => void) | null = null;
  const port: MidiPort = {
    send: (b) => {
      sent.push(toHex(b));
      if (b[0] === 0xf0) setTimeout(() => receiver?.(buildFrame([0x12, 0x43, 1, 0])), 1);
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

test('the link refuses every write to a Smart Box and sends nothing; reads still work', async () => {
  const { sent, link } = recordingLink('smart-box');
  assert.equal(link.profile, POCKET_PROFILES['smart-box']);
  assert.equal(toHex((await link.request(0x43)).payload), '12 43 01 00');
  assert.throws(() => link.edit(setBlockOn(1, true)), { message: SMART_BOX_READ_ONLY });
  await assert.rejects(link.presetOperation(selectPreset(4)), { message: SMART_BOX_READ_ONLY });
  await assert.rejects(link.setTuner(true), { message: SMART_BOX_READ_ONLY });
  await assert.rejects(link.factoryReset(), { message: SMART_BOX_READ_ONLY });
  await assert.rejects(link.upload(irRenameBlob(0, 'x'), 4), { message: SMART_BOX_READ_ONLY });
  assert.equal(sent.length, 1, 'only the read query went out');
  link.close();
});

test('the Pocket Master link still sends edits', () => {
  const { sent, link } = recordingLink();
  assert.equal(link.profile.readOnly, null);
  link.edit(setBlockOn(1, true));
  assert.equal(sent.length, 1);
  link.close();
});

test('a preset converts from the Smart Box to the other pedals, and to it', () => {
  assert.equal(TONE_ADAPTERS['smart-box'].name, 'Smart Box');
  const sb = decodePreset(sbDump(), 'smart-box');
  const toPocket = convertPreset('smart-box', sb, 'Creamy', 'pocket-master');
  assert.equal(toPocket.report.from, 'Smart Box');
  assert.equal(toPocket.preset.pedal, undefined);
  assert.ok(
    toPocket.preset.chain.every((b) => !b.model.startsWith('0x')),
    'every block lands on a Pocket Master model',
  );
  const back = convertPreset('pocket-master', decodePreset(new FakePedal().editBuffer), 'P09', 'smart-box');
  assert.equal(back.preset.pedal, 'smart-box');
  assert.equal(back.report.to, 'Smart Box');
  assert.ok(encodePreset(back.preset).length > 0);
  assert.ok(convertPreset('smart-box', sb, 'Creamy', 'matribox').preset);
});

test("a Smart Box preset file says so, and each pedal refuses the other one's file", () => {
  const sbFile = forPedal(presetFile(sbDump(), 'Creamy OD'), 'smart-box');
  const text = JSON.stringify(sbFile);
  assert.equal(parsePresetFile(text, 'smart-box').pedal, 'smart-box');
  assert.throws(() => parsePresetFile(text), { message: 'not a Pocket Master preset file' });
  const pmText = JSON.stringify(presetFile(new FakePedal().editBuffer, 'P09'));
  assert.equal(parsePresetFile(pmText).pedal, undefined);
  assert.throws(() => parsePresetFile(pmText, 'smart-box'), { message: 'not a Smart Box preset file' });
});
