import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SMART_BOX_WRITE_REFUSED } from '@pocket-master/core';
import { findPedal } from '../lib/midi.ts';
import { convert, convertTargets, readOtherPedalFile } from '../lib/convertPreset.ts';
import { translateError } from '../lib/i18n.ts';
import { en } from '../lib/messages.ts';
import { decodePreset, forPedal, parseSmartBoxPrst, presetFile } from '@pocket-master/core';
import { FakePedal } from '../../../packages/core/test/fake-pedal.ts';

const SMART_BOX_PARTIAL = en['smartBox.readOnly'];

const port = (id: string, name: string) => ({ id, name, state: 'connected' }) as MIDIPort;

test('findPedal opens a Smart Box by its port name, after a Pocket Master', () => {
  const sb = findPedal([port('i1', 'Smart Box')], [port('o1', 'Smart Box')]);
  assert.deepEqual([sb?.kind, sb?.input.id], ['smart-box', 'i1']);
  assert.equal(findPedal([port('i1', 'Smart Box'), port('i2', 'Pocket Master')], [port('o1', 'Smart Box'), port('o2', 'Pocket Master')])?.kind, 'pocket-master');
});

test("the link's refusal, the notice and a read-back mismatch read in Portuguese", () => {
  assert.match(translateError('pt', SMART_BOX_WRITE_REFUSED), /^Smart Box: esta gravação ainda está bloqueada nesta versão de testes/);
  assert.equal(translateError('pt', `${SMART_BOX_WRITE_REFUSED} Refused: FX2 Sync.`), `${translateError('pt', SMART_BOX_WRITE_REFUSED)} Recusado: FX2 Sync.`);
  assert.equal(
    translateError('pt', SMART_BOX_PARTIAL),
    'Smart Box: edições ao vivo, salvar, renomear, copiar, ordem da cadeia, volume, BPM, footswitches, ajustes, EXP/FS, afinador, Organizar, importar, carregar ou renomear slots de IR e captura e instalar do TONE3000 liberados para teste; apagar slot, restaurar fábrica e o resto ainda bloqueados.',
  );
  assert.equal(
    translateError('pt', 'Smart Box: the unit did not take DLY Time, AMP model. The screen shows what it holds now; nothing was sent again.'),
    'Smart Box: a unidade não aceitou DLY Time, AMP model. A tela mostra o que ela tem agora; nada foi reenviado.',
  );
  assert.equal(translateError('pt', 'Smart Box: the unit did not load P50 (it is on P03). Nothing was sent again.'), 'Smart Box: a unidade não carregou P50 (está em P03). Nada foi reenviado.');
});

test('a settings read-back mismatch reads in Portuguese', () => {
  assert.equal(
    translateError('pt', 'Smart Box: not applied: Master, Backlight. The screen shows what the unit holds now; nothing was sent again.'),
    'Smart Box: não aplicado: Master, Backlight. A tela mostra o que a unidade tem agora; nada foi reenviado.',
  );
  assert.equal(
    translateError('pt', 'Smart Box: the unit also changed settings that were not written (08 04). The screen shows what it holds now.'),
    'Smart Box: a unidade também mudou ajustes que não foram gravados (08 04). A tela mostra o que ela tem agora.',
  );
});

test('Convert lists the Smart Box, and its own files convert to the other pedals', () => {
  assert.deepEqual(convertTargets('pocket-master'), ['matribox', 'smart-box']);
  assert.deepEqual(convertTargets('smart-box'), ['pocket-master', 'matribox']);
  const dump = new FakePedal({ smartBox: true }).editBuffer;
  const toSb = convert({ kind: 'pocket-master', preset: decodePreset(new FakePedal().editBuffer), name: 'P09' }, 'smart-box');
  assert.equal(parseSmartBoxPrst(toSb.file.text as Uint8Array).pedal, 'smart-box');
  assert.match(toSb.file.fileName, /^smart-box-converted-.*\.prst$/);
  const bytes = new TextEncoder().encode(JSON.stringify(forPedal(presetFile(dump, 'Creamy OD'), 'smart-box')));
  const source = readOtherPedalFile('pocket-master', bytes);
  assert.ok(source?.kind === 'smart-box');
  assert.equal(source.preset.chain.find((b) => b.key === 'amp')?.model, 'Supero 2 OD');
});

test('the storing errors read in Portuguese', () => {
  assert.equal(translateError('pt', 'saved, but P50 differs from what was edited'), 'Gravado, mas o P50 difere do que foi editado. A tela mostra o que a pedaleira tem agora.');
  assert.equal(
    translateError('pt', 'Smart Box: saved, but the stored P48 differs from the edit buffer (preset volume).'),
    'Smart Box: gravado, mas o P48 guardado difere do edit buffer (preset volume).',
  );
  assert.equal(translateError('pt', 'P48 is a backup of a Smart Box, not of this pedal; nothing was restored.'), 'O P48 é um backup de uma Smart Box, não desta pedaleira; nada foi restaurado.');
  assert.equal(
    translateError('pt', 'this is a Pocket Master preset; convert it to the Smart Box first (Convert preset to…)'),
    'Este preset é de uma Pocket Master; converta-o para a Smart Box antes (Converter preset para…).',
  );
  assert.equal(translateError('pt', en['smartBox.copyBackup']), 'Este navegador não guardou o backup do destino; nada foi copiado. Baixe um na aba Backups antes.');
});
