import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodePreset, fromHex, parseMatriboxPrst, parsePresetFile, presetFile } from '@pocket-master/core';
import { realP08 } from '../../../packages/core/test/fake-pedal.ts';
import { convertPresetFile } from '../src/preset-convert.ts';

test('convert_preset turns a Pocket Master preset file into a Matribox .prst and back, with a report', () => {
  const pocket = JSON.stringify(presetFile(realP08(), 'IRON-LEAD', () => new Date(0)));
  const toMatribox = convertPresetFile('pocket-master', pocket);
  assert.equal(toMatribox.to, 'matribox');
  const prst = parseMatriboxPrst(toMatribox.content);
  assert.equal(prst.name, 'IRON-LEAD');
  assert.equal(toMatribox.report.from, 'Pocket Master');
  assert.equal(toMatribox.report.blocks.length, decodePreset(realP08()).chain.length);

  const back = convertPresetFile('matribox', toMatribox.content, 'Iron lead converted');
  const file = parsePresetFile(back.content);
  assert.equal(file.name, 'Iron lead'); // the Pocket Master stores 10 characters
  const models = (p: ReturnType<typeof decodePreset>) => p.chain.filter((b) => b.on).map((b) => b.model);
  assert.deepEqual(models(decodePreset(fromHex(file.payload))), models(decodePreset(realP08())));
});

test('convert_preset refuses a file that is not a preset of the pedal named', () => {
  assert.throws(() => convertPresetFile('pocket-master', 'hello'), /not a Pocket Master preset file/);
  assert.throws(() => convertPresetFile('matribox', '{"preset":"00"}'), /not a Matribox/);
});
