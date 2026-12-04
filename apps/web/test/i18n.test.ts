import { mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PocketMasterLink } from '@pocket-master/core';
import { MESSAGES, translate, detectLang, translateError, progressText } from '../lib/i18n.ts';

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

test('Portuguese and English have the same keys', () => {
  assert.deepEqual(Object.keys(MESSAGES.pt).sort(), Object.keys(MESSAGES.en).sort());
});

test('every message uses the same placeholders in both languages', () => {
  for (const key of Object.keys(MESSAGES.en) as (keyof typeof MESSAGES.en)[]) {
    assert.deepEqual(placeholders(MESSAGES.pt[key]), placeholders(MESSAGES.en[key]), key);
  }
});

test('translate fills placeholders and leaves unknown ones visible', () => {
  assert.equal(translate('pt', 'save.submit', { slot: 'P03' }), 'Salvar em P03');
  assert.equal(translate('en', 'save.submit', { slot: 'P03' }), 'Save to P03');
  assert.equal(translate('en', 'save.submit', {}), 'Save to {slot}');
});

test('detectLang picks Portuguese for any pt locale and English otherwise', () => {
  assert.equal(detectLang(['pt-BR', 'en']), 'pt');
  assert.equal(detectLang(['pt']), 'pt');
  assert.equal(detectLang(['en-US', 'pt-BR']), 'en');
  assert.equal(detectLang(['fr-FR']), 'en');
  assert.equal(detectLang([]), 'en');
});

test("translateError maps the editor's own messages and keeps protocol errors as they are", () => {
  assert.equal(
    translateError('pt', 'MIDI access was blocked. Allow "MIDI devices" for this site in the browser settings, then try again.'),
    'O acesso MIDI foi bloqueado. Permita "Dispositivos MIDI" para este site nas configurações do navegador e tente de novo.',
  );
  assert.equal(translateError('pt', 'Could not open the ports: busy'), 'Não foi possível abrir as portas: busy');
  assert.equal(translateError('pt', 'record 0x3003 is too short'), 'record 0x3003 is too short');
  assert.equal(translateError('en', 'Could not open the ports: busy'), 'Could not open the ports: busy');
});

test('progressText translates the save steps', () => {
  assert.equal(progressText('pt', 'Backing up P03'), 'Fazendo backup do P03');
  assert.equal(progressText('pt', 'Saved P03'), 'P03 salvo');
  assert.equal(progressText('pt', 'Preparing'), 'Preparando');
  assert.equal(progressText('en', 'Saving P03'), 'Saving P03');
});

test('progressText translates every busy step the editor shows', () => {
  assert.equal(progressText('pt', 'Loading'), 'Carregando');
  assert.equal(progressText('pt', 'Renaming'), 'Renomeando');
  assert.equal(progressText('pt', 'Uploading'), 'Enviando');
  assert.equal(progressText('pt', 'Reading settings'), 'Lendo as opções');
  assert.equal(progressText('pt', 'Factory reset'), 'Restaurando os padrões de fábrica');
  assert.equal(progressText('en', 'Reading settings'), 'Reading settings');
});

test('translateError translates a factory reset that was not sent', () => {
  assert.equal(translateError('pt', 'Factory reset was not sent: timeout'), 'A restauração de fábrica não foi enviada: timeout');
});

test('translateError covers the preset file errors raised by core', () => {
  assert.equal(translateError('pt', 'not a Pocket Master preset file'), 'Este arquivo não é um preset da Pocket Master.');
  assert.equal(translateError('pt', 'not a Pocket Master preset file (invalid JSON)'), 'Este arquivo não é um preset da Pocket Master.');
  assert.equal(translateError('pt', 'the preset file is damaged and cannot be read'), 'O arquivo de preset está danificado e não pode ser lido.');
  assert.equal(translateError('pt', 'not a Pocket Master .prst file'), 'Este arquivo não é um preset da Pocket Master.');
  assert.equal(translateError('pt', 'the .prst file is damaged and cannot be read'), 'O arquivo de preset está danificado e não pode ser lido.');
});

test('a save whose name check failed is told in Portuguese, with the slot and both names', () => {
  assert.equal(
    translateError('pt', 'saved, but P38 is named "Noise Wall" instead of "QClean"'),
    'Gravado, mas a pedaleira informa que o P38 se chama “Noise Wall” em vez de “QClean”. Confira na pedaleira; se o nome estiver certo lá, está tudo bem.',
  );
});

test('a failed Matribox write and its rollback read in Portuguese, the reason too', () => {
  const failure =
    'Block 3 (CAB Marshall 4x12), Low Cut = 80: Matribox II PRO did not confirm the write (flag 1, cmd 0x10) within 3000 ms. Is it on, and is the official editor closed? Nothing was applied: the Matribox is back as it was.';
  assert.equal(
    translateError('pt', failure),
    'Bloco 3 (CAB Marshall 4x12), Low Cut = 80: A Matribox II PRO não confirmou a gravação (flag 1, cmd 0x10) em 3000 ms. Ela está ligada, com o editor oficial fechado? Nada foi aplicado: a Matribox voltou a ser como era.',
  );
  assert.equal(translateError('en', failure), failure);
  assert.equal(
    translateError(
      'pt',
      "Block 2 (AMP Plexi), on: Matribox II PRO took the write for parameter 0 instead of 5 (slot 2): the block's model has no such parameter. The change stopped part way and could not be undone (boom): the screen shows what the Matribox holds now.",
    ),
    'Bloco 2 (AMP Plexi), ligar: A Matribox II PRO aplicou a gravação ao parâmetro 0 em vez do 5 (slot 2): o modelo do bloco não tem esse parâmetro. A mudança parou no meio e não pôde ser desfeita (boom): a tela mostra o que a Matribox tem agora.',
  );
  assert.equal(translateError('pt', 'Block 4 (DLY Echo), move to 2: x'), 'Bloco 4 (DLY Echo), mover para 2: x');
});

test('translateError translates the edit-check errors of both pedals, also inside a rollback', () => {
  assert.equal(translateError('pt', 'The Matribox did not take every edit (CAB model).'), 'A Matribox não aceitou todas as edições (CAB model).');
  assert.equal(
    translateError('pt', 'The Matribox did not take every edit (CAB model). Nothing was applied: the Matribox is back as it was.'),
    'A Matribox não aceitou todas as edições (CAB model). Nada foi aplicado: a Matribox voltou a ser como era.',
  );
  assert.equal(translateError('pt', 'the pedal did not take every edit (preset volume); nothing was saved'), 'O pedal não aceitou todas as edições (preset volume); nada foi salvo.');
  assert.equal(translateError('en', 'The Matribox did not take every edit (CAB model).'), 'The Matribox did not take every edit (CAB model).');
});

test('translateError translates the copy and footswitch-limit errors of the core', () => {
  assert.equal(translateError('pt', 'copied, but P32 does not hold the same preset as P01'), 'Copiado, mas o P32 não tem o mesmo preset que o P01.');
  assert.equal(translateError('pt', 'the pedal reported that the copy failed; P32 was not changed'), 'O pedal informou que a cópia falhou; o P32 não foi alterado.');
  assert.equal(translateError('pt', 'FS1 already controls 3 blocks (the Smart Box maximum); nothing was sent'), 'FS1 já controla 3 blocos (máximo da Smart Box); nada foi enviado.');
  assert.equal(translateError('en', 'copied, but P32 does not hold the same preset as P01'), 'Copied, but P32 does not hold the same preset as P01.');
});

/** Connection, status and error text in the USB, Bluetooth and connection code; a sample stands for each ${…}. */
function connectionMessages(): string[] {
  const files = ['../lib/usePocketMaster.ts', '../lib/useMatribox.ts', '../lib/ble.ts', '../lib/midi.ts'];
  const found = files.flatMap((file) => {
    const source = readFileSync(new URL(file, import.meta.url), 'utf8');
    return [...source.matchAll(/(?:error:\s*|Error\(\s*|return\s+|\?\s*)(['`])((?:(?!\1)[^\n])+)\1/g)].map((m) => m[2]!);
  });
  // Sentences only: a capital letter and a space; keys, ids and tags are not shown text.
  // A device name is not a message.
  const names = new Set(['Bluetooth MIDI']);
  return found.filter((s) => /^[A-Z]/.test(s) && s.includes(' ') && !names.has(s)).map((s) => s.replace(/\$\{[^}]*\}/g, 'P01'));
}

test('every English connection, status and error message in the USB/BLE code goes through i18n', () => {
  const messages = connectionMessages();
  assert.ok(messages.length > 5, 'the scan found the messages');
  const untranslated = messages.filter((text) => translateError('pt', text) === text);
  assert.deepEqual(untranslated, []);
});

test('the Bluetooth disconnect and connect failures read in Portuguese', () => {
  assert.equal(translateError('pt', 'The pedal disconnected from Bluetooth.'), 'A pedaleira se desconectou do Bluetooth.');
  assert.equal(
    translateError('pt', 'Could not connect over Bluetooth: This browser has no Web Bluetooth. Use Chrome or Edge.'),
    'Não foi possível conectar por Bluetooth: Este navegador não tem Web Bluetooth. Use Chrome ou Edge.',
  );
});

test('translateError translates the link timeout a query reports when the pedal stays silent', async () => {
  // The exact text the core link throws after its retries (a port that never answers).
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const link = new PocketMasterLink({ send: () => undefined, listen: () => undefined }, () => undefined);
    const failed = link.request(0x40).then(
      () => assert.fail('the silent pedal answered'),
      (e: Error) => e.message,
    );
    for (let i = 0; i < 3; i++) {
      mock.timers.tick(1500);
      await new Promise((r) => setImmediate(r));
    }
    const raw = await failed;
    assert.equal(translateError('en', raw), 'The pedal did not answer query 12 40 after 3 tries.');
    assert.equal(translateError('pt', raw), 'A pedaleira não respondeu à consulta 12 40 depois de 3 tentativas.');
  } finally {
    mock.timers.reset();
  }
});
