import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodePreset, parseMbPreset, parsePrstFile, parseSmartBoxPrst, writeMatriboxPrst, writePocketMasterPrst, writeSmartBoxPrst, parseMatriboxPrst } from '@pocket-master/core';
import { convert, convertOtherPedalFile, pocketFile, readOtherPedalFile, type ConvertSource } from '../lib/convertPreset.ts';
import { FakePedal } from '../../../packages/core/test/fake-pedal.ts';
import { FakeMatribox } from '../../../packages/core/test/fake-matribox.ts';

const bytesOf = (text: BlobPart) => text as Uint8Array;
const pm: ConvertSource = { kind: 'pocket-master', preset: decodePreset(new FakePedal().editBuffer), name: 'IRON-LEAD' };
const sb: ConvertSource = { kind: 'smart-box', preset: decodePreset(new FakePedal({ smartBox: true }).editBuffer, 'smart-box'), name: 'Flicker' };
const mb = (): ConvertSource => {
  const preset = parseMbPreset(new FakeMatribox().editBuffer);
  return { kind: 'matribox', preset, name: preset.name };
};

test('Pocket Master to Smart Box, and Matribox to Smart Box, write the Smart Box .prst', () => {
  for (const source of [pm, mb()]) {
    const { file, target } = convert(source, 'smart-box');
    assert.match(file.fileName, /^smart-box-converted-.*\.prst$/);
    assert.equal(file.type, 'application/octet-stream');
    assert.equal(parseSmartBoxPrst(bytesOf(file.text)).name, target.name);
  }
});

test('Smart Box to Pocket Master writes the Pocket Master .prst, Smart Box to Matribox the Matribox one', () => {
  const toPm = convert(sb, 'pocket-master');
  assert.match(toPm.file.fileName, /^pocket-master-converted-Flicker\.prst$/);
  assert.equal(parsePrstFile(bytesOf(toPm.file.text)).name, 'Flicker');
  const toMb = convert(sb, 'matribox');
  assert.match(toMb.file.fileName, /\.prst$/);
  assert.ok(parseMatriboxPrst(toMb.file.text as string));
});

test('a converted file is read back by the other-pedal reader (both the official .prst and our .json)', () => {
  const sbPrst = writeSmartBoxPrst(new FakePedal({ smartBox: true }).editBuffer, 'Flicker');
  assert.deepEqual(readOtherPedalFile('matribox', sbPrst)?.kind, 'smart-box');
  const pmPrst = writePocketMasterPrst(new FakePedal().editBuffer, 'Lead');
  assert.deepEqual(readOtherPedalFile('matribox', pmPrst)?.kind, 'pocket-master');
  // The Pocket Master reader checks the CRC: a flipped byte is not offered as a conversion of a Pocket Master file.
  const bad = Uint8Array.from(pmPrst, (b, i) => (i === 0x100 ? b ^ 1 : b));
  assert.equal(readOtherPedalFile('matribox', bad), null);
  assert.equal(readOtherPedalFile('smart-box', pmPrst)?.kind, 'pocket-master');
});

test('a foreign file converts in memory for the editor, ready for the native import (no download in between)', () => {
  const sbPrst = writeSmartBoxPrst(new FakePedal({ smartBox: true }).editBuffer, 'Flicker');
  const mbPrst = new TextEncoder().encode(writeMatriboxPrst(parseMbPreset(new FakeMatribox().editBuffer)));
  const pmPrst = writePocketMasterPrst(new FakePedal().editBuffer, 'Lead');

  const intoSb = convertOtherPedalFile('smart-box', mbPrst)!;
  assert.equal(intoSb.target.kind, 'smart-box');
  assert.equal(pocketFile(intoSb.target.preset as never, intoSb.target.name).pedal, 'smart-box'); // what Import loads
  assert.equal(convertOtherPedalFile('smart-box', pmPrst)?.target.kind, 'smart-box');
  assert.equal(convertOtherPedalFile('pocket-master', sbPrst)?.target.kind, 'pocket-master');
  const intoMb = convertOtherPedalFile('matribox', sbPrst)!;
  assert.equal(intoMb.target.kind, 'matribox');
  assert.ok(intoMb.report.blocks.length > 0);
  assert.equal(convertOtherPedalFile('matribox', new Uint8Array([1, 2, 3])), null); // not a preset file: the editor reports it as usual
});
