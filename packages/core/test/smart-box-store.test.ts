import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseBackupFile, restoreFromBackup, saveToSlot, type BackupFile } from '../src/backup.ts';
import { decodePreset, type Preset } from '../src/dump.ts';
import { loadIntoEditBuffer } from '../src/preset-file.ts';
import { FakePedal, SMART_BOX_AMP } from './fake-pedal.ts';

const pause = async () => undefined;
const IR_MODULE = 4;
const TWD_P_1X10 = 0x0a000002;
const smartBox = () => new FakePedal({ smartBox: true });
const onScreen = (pedal: FakePedal): Preset => decodePreset(pedal.editBuffer, pedal.pedal);

test('a Smart Box save backs the slot up (tagged Smart Box) first, then checks the names and the stored slot', async () => {
  const pedal = smartBox();
  const backups: BackupFile[] = [];
  const result = await saveToSlot(pedal, { target: 47, name: 'Scratch', edited: onScreen(pedal), onBackup: (f) => backups.push(f), pause });
  assert.deepEqual(
    pedal.received.filter((r) => !r.startsWith('edit')),
    ['stored 47', 'save 47 Scratch', 'select 47', 'stored 47'],
  );
  assert.equal(backups.length, 1);
  assert.equal(backups[0]!.slots[0]!.pedal, 'smart-box');
  assert.equal(result.saved.pedal, 'smart-box');
  assert.equal(result.saved.chain.find((b) => b.module === 3)!.code, SMART_BOX_AMP, 'decoded in the Smart Box catalog');
  // The backup survives a round trip through its file and keeps its pedal.
  assert.equal(parseBackupFile(JSON.stringify(backups[0])).slots[0]!.pedal, 'smart-box');
});

test('renaming is a save of the loaded slot under a new name, read back from the names', async () => {
  const pedal = smartBox();
  pedal.current = 48;
  pedal.editBuffer = pedal.slots[48]!.slice();
  await saveToSlot(pedal, { target: 48, name: 'Renamed', edited: onScreen(pedal), backup: false, pause });
  assert.equal(pedal.names[48], 'Renamed');
  const keeps = smartBox();
  keeps.options.saveKeepsName = true;
  await assert.rejects(saveToSlot(keeps, { target: 48, name: 'Renamed', edited: onScreen(keeps), backup: false, pause }), /named ".*" instead of "Renamed"/);
});

test('a Smart Box save whose slot does not hold the buffer is named', async () => {
  const pedal = new FakePedal({ smartBox: true, saveCorrupts: true });
  await assert.rejects(saveToSlot(pedal, { target: 49, name: 'Scratch', edited: onScreen(pedal), backup: false, pause }), /^Error: saved, but P50 differs from what was edited$/);
});

test('a backup only goes back into the pedal it came from', async () => {
  const box = smartBox();
  const pm = new FakePedal();
  const fromBox: BackupFile[] = [];
  const fromPm: BackupFile[] = [];
  await saveToSlot(box, { target: 47, name: 'Scratch', edited: onScreen(box), onBackup: (f) => fromBox.push(f), pause });
  await saveToSlot(pm, { target: 47, name: 'Scratch', edited: onScreen(pm), onBackup: (f) => fromPm.push(f), pause });
  assert.equal(fromPm[0]!.slots[0]!.pedal, undefined, 'the Pocket Master backup is unchanged');
  const pmReceived = pm.received.length;
  await assert.rejects(restoreFromBackup(pm, fromBox[0]!.slots[0]!, { pause }), /P48 is a backup of a Smart Box, not of this pedal; nothing was restored\./);
  await assert.rejects(restoreFromBackup(box, fromPm[0]!.slots[0]!, { pause }), /P48 is a backup of a Pocket Master, not of this pedal; nothing was restored\./);
  assert.equal(pm.received.length, pmReceived, 'nothing sent');
  await restoreFromBackup(box, fromBox[0]!.slots[0]!, { pause });
});

test('an import into a Smart Box refuses a Pocket Master preset and any model code its catalog lacks', async () => {
  const box = smartBox();
  const pmPreset = decodePreset(new FakePedal().editBuffer);
  await assert.rejects(loadIntoEditBuffer(box, pmPreset), /this is a Pocket Master preset; convert it to the Smart Box first/);
  const withTwdP: Preset = { ...onScreen(box), chain: onScreen(box).chain.map((b) => (b.module === IR_MODULE ? { ...b, code: TWD_P_1X10, model: 'TWD-P 1x10' } : b)) };
  await assert.rejects(loadIntoEditBuffer(box, withTwdP), /IR uses model 0x0A000002, which this editor does not know yet/);
  assert.deepEqual(box.received, [], 'nothing sent');
});
