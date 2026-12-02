import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MIDI_IMPLEMENTATIONS } from '@pocket-master/core';
import { MESSAGES } from '../lib/i18n.ts';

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
