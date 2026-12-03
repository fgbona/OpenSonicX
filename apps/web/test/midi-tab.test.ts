import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MIDI_IMPLEMENTATIONS, readControllerMessage } from '@pocket-master/core';
import { MESSAGES, translate } from '../lib/i18n.ts';
import { monitorLine } from '../lib/midiMonitorLine.ts';

test('every function, group, state and doubt in the MIDI tables has its words in both languages', () => {
  const keys = new Set<string>();
  for (const impl of Object.values(MIDI_IMPLEMENTATIONS)) {
    for (const e of impl.ccs) {
      keys.add(`midi.fn.${e.fn}`);
      keys.add(`midi.group.${e.group}`);
      for (const s of e.states ?? []) keys.add(`midi.state.${s}`);
      if (e.doubt) keys.add(`midi.doubt.${e.doubt}`);
    }
  }
  for (const lang of ['en', 'pt'] as const) for (const k of keys) assert.ok(k in MESSAGES[lang], `${lang}: ${k}`);
});

test('a monitor row is words made from the raw message, in whichever language is asked for', () => {
  const impl = MIDI_IMPLEMENTATIONS['smart-box'];
  const raw = readControllerMessage(impl, [0xb0, 58, 127])!;
  const unlisted = readControllerMessage(impl, [0xb0, 99, 1])!;
  const line = (lang: 'en' | 'pt', r = raw) => monitorLine((k, v) => translate(lang, k, v), 'Chocolate', r);
  // The same stored row, rendered once per language, in both directions.
  assert.equal(line('pt'), 'Chocolate · canal 1 · CC 58 = 127 → Afinador liga/desliga');
  assert.equal(line('en'), 'Chocolate · ch 1 · CC 58 = 127 → Tuner on/off');
  assert.equal(line('pt'), 'Chocolate · canal 1 · CC 58 = 127 → Afinador liga/desliga');
  assert.match(line('en', unlisted), /not in this pedal/);
  assert.match(line('pt', unlisted), /fora da lista/);
});
