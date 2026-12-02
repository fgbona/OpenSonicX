import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodePreset, fromHex, parseSmartBoxPrst, writePocketMasterPrst, writeSmartBoxPrst } from '@pocket-master/core';
import { translateError } from '../lib/i18n.ts';
import { en, pt } from '../lib/messages.ts';
import { batchBackup, duplicateSlots, prstFileName, readPrstEntries, slotFromFileName } from '../lib/prstBatch.ts';
import { FakePedal } from '../../../packages/core/test/fake-pedal.ts';

const bytes = (name: string) => writeSmartBoxPrst(new FakePedal({ smartBox: true }).editBuffer, name);
const fileOf = (name: string, data: BlobPart) => new File([data], name);

test('prstFileName is "P31-Creamy OD.prst", with path characters replaced', () => {
  assert.equal(prstFileName(30, 'Creamy OD'), 'P31-Creamy OD.prst');
  assert.equal(prstFileName(0, ''), 'P01-preset.prst');
  assert.equal(prstFileName(48, 'a/b:c'), 'P49-a_b_c.prst');
});

test('slotFromFileName reads the slot an export names, nothing else', () => {
  assert.equal(slotFromFileName('P31-Creamy OD.prst'), 30);
  assert.equal(slotFromFileName('p01_x.prst'), 0);
  assert.equal(slotFromFileName('P50-x.prst'), 49);
  assert.equal(slotFromFileName('P51-x.prst'), null);
  assert.equal(slotFromFileName('F01-x.prst'), null);
  assert.equal(slotFromFileName('Creamy.prst'), null);
});

test('duplicateSlots names the slots chosen twice', () => {
  assert.deepEqual(duplicateSlots([30, 31, 30, null, null]), [30]);
  assert.deepEqual(duplicateSlots([1, 2, null]), []);
});

test('readPrstEntries reads several Smart Box files and names the file that fails', async () => {
  const ok = await readPrstEntries([fileOf('P31-A.prst', bytes('A')), fileOf('P32-B.prst', bytes('B'))], 'smart-box');
  assert.deepEqual(
    ok.map((e) => [e.fileName, e.preset.name, e.preset.pedal]),
    [
      ['P31-A.prst', 'A', 'smart-box'],
      ['P32-B.prst', 'B', 'smart-box'],
    ],
  );
  await assert.rejects(readPrstEntries([fileOf('P31-A.prst', bytes('A')), fileOf('junk.prst', new Uint8Array(10))], 'smart-box'), /junk\.prst: /);
});

test('batchBackup holds the chosen presets as one Smart Box slot file, named and labelled by slot', async () => {
  const [entry] = await readPrstEntries([fileOf('x.prst', bytes('Creamy OD'))], 'smart-box');
  const file = batchBackup([{ slot: 31, preset: entry!.preset }], 'smart-box');
  assert.equal(file.kind, 'slot');
  assert.deepEqual(
    file.slots.map((s) => [s.index, s.label, s.name, s.pedal]),
    [[31, 'P32', 'Creamy OD', 'smart-box']],
  );
  assert.doesNotThrow(() => decodePreset(fromHex(file.slots[0]!.payload), 'smart-box'));
});

test('a Smart Box .prst under a Pocket Master or no Smart Box has an English and a Portuguese refusal', () => {
  const raw = 'this is a Smart Box .prst file, but the connected pedal is not a Smart Box';
  assert.equal(translateError('en', raw), en['smartBox.prstWrongPedal']);
  assert.equal(translateError('pt', raw), pt['smartBox.prstWrongPedal']);
  assert.notEqual(en['smartBox.prstWrongPedal'], pt['smartBox.prstWrongPedal']);
  assert.ok(parseSmartBoxPrst(bytes('A')));
});

test('Pocket Master files batch the same way: read as Pocket Master, backed up without a pedal mark, wrong pedal refused', async () => {
  const pm = (name: string) => writePocketMasterPrst(new FakePedal().editBuffer, name);
  const [entry] = await readPrstEntries([fileOf('P02-Lead.prst', pm('Lead'))], 'pocket-master');
  assert.equal(entry!.preset.name, 'Lead');
  const file = batchBackup([{ slot: 1, preset: entry!.preset }], 'pocket-master');
  assert.deepEqual(
    file.slots.map((s) => [s.index, s.label, s.pedal]),
    [[1, 'P02', undefined]],
  );
  await assert.rejects(readPrstEntries([fileOf('x.prst', pm('Lead'))], 'smart-box'), /x\.prst: not a Smart Box \.prst file/);
  assert.deepEqual(prstFileName(1, 'Lead'), 'P02-Lead.prst');
});

test('the Pocket Master .prst refusals have English and Portuguese messages', () => {
  for (const [raw, key] of [
    ['the Pocket Master .prst file has the wrong size', 'pocketPrst.size'],
    ['the Pocket Master .prst file is damaged (checksum mismatch)', 'pocketPrst.checksum'],
  ] as const) {
    assert.equal(translateError('en', raw), en[key]);
    assert.equal(translateError('pt', raw), pt[key]);
    assert.notEqual(en[key], pt[key]);
  }
});
