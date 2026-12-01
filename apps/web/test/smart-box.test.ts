import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SMART_BOX_READ_ONLY } from '@pocket-master/core';
import { findPedal } from '../lib/midi.ts';
import { convert, convertTargets, readOtherPedalFile } from '../lib/convertPreset.ts';
import { translateError } from '../lib/i18n.ts';
import { decodePreset, forPedal, presetFile } from '@pocket-master/core';
import { FakePedal } from '../../../packages/core/test/fake-pedal.ts';

const port = (id: string, name: string) => ({ id, name, state: 'connected' }) as MIDIPort;

test('findPedal opens a Smart Box by its port name, after a Pocket Master', () => {
  const sb = findPedal([port('i1', 'Smart Box')], [port('o1', 'Smart Box')]);
  assert.deepEqual([sb?.kind, sb?.input.id], ['smart-box', 'i1']);
  assert.equal(findPedal([port('i1', 'Smart Box'), port('i2', 'Pocket Master')], [port('o1', 'Smart Box'), port('o2', 'Pocket Master')])?.kind, 'pocket-master');
});

test("the link's refusal reads in Portuguese as the owner asked", () => {
  assert.match(translateError('pt', SMART_BOX_READ_ONLY), /^Smart Box: leitura apenas nesta versão de testes\./);
});

test('Convert lists the Smart Box, and its own files convert to the other pedals', () => {
  assert.deepEqual(convertTargets('pocket-master'), ['matribox', 'smart-box']);
  assert.deepEqual(convertTargets('smart-box'), ['pocket-master', 'matribox']);
  const dump = new FakePedal({ smartBox: true }).editBuffer;
  const toSb = convert({ kind: 'pocket-master', preset: decodePreset(new FakePedal().editBuffer), name: 'P09' }, 'smart-box');
  assert.equal(JSON.parse(toSb.file.text).pedal, 'smart-box');
  assert.match(toSb.file.fileName, /^smart-box-converted-/);
  const bytes = new TextEncoder().encode(JSON.stringify(forPedal(presetFile(dump, 'Creamy OD'), 'smart-box')));
  const source = readOtherPedalFile('pocket-master', bytes);
  assert.ok(source?.kind === 'smart-box');
  assert.equal(source.preset.chain.find((b) => b.key === 'amp')?.model, 'Supero 2 OD');
});
