import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromHex, MB_READ, mbSetGlobal, mbSetGlobalEqOn, parseMbFrame } from '@pocket-master/core';
import { call, connected } from './matribox-helpers.ts';

test('matribox_get_global_settings shows the general settings and the global EQ in words, and sends no write', async () => {
  const { client, fake } = await connected();
  const out = await call(client, 'matribox_get_global_settings');
  assert.match(out, /^Input: E\.GT, level 0 dB, AUX level 0$/m);
  assert.match(out, /^Footswitch mode: Preset; Bank Sel Mode: Wait; Auto CAB on$/m);
  assert.match(out, /^Global Tempo: off$/m);
  assert.match(out, /^MIDI in: TRS Omni, USB Omni, source Mixed$/m);
  assert.match(out, /^MIDI out: TRS Omni, USB Omni; clock source mixed, clock out off$/m);
  assert.match(out, /^USB audio: rec level 0 dB, monitor level 0 dB, AUX to USB on, rec L processed, rec R processed$/m);
  assert.match(out, /^EXP 2 jack: expression pedal$/m);
  assert.match(out, /^Screen brightness: 50 %$/m);
  assert.match(out, /^Global EQ: on, level 50; low cut 80 Hz; band 1 250 Hz -1 dB Q 1; band 2 500 Hz 0 dB Q 0\.71; band 3 1000 Hz 0 dB Q 0\.71; band 4 5000 Hz \+1 dB Q 1; high cut 8000 Hz$/m);
  assert.ok(fake.received.length > 0);
  for (const frame of fake.received) assert.equal(parseMbFrame(fromHex(frame)).type, MB_READ, 'only read requests go out');
});

test('matribox_get_global_settings follows the unit: tempo, external footswitches, EQ off', async () => {
  const { client, fake } = await connected();
  for (const frame of [mbSetGlobal('exp2Jack', 2), mbSetGlobal('extFs1', 7), mbSetGlobal('extFs2', 26), mbSetGlobal('midiInUsb', 3), mbSetGlobal('midiOutTrs', -1), mbSetGlobalEqOn(false)])
    fake.send(frame);
  const out = await call(client, 'matribox_get_global_settings');
  assert.match(out, /^EXP 2 jack: two footswitches \(1: tuner, 2: block in slot 3\)$/m);
  assert.match(out, /^MIDI in: TRS Omni, USB channel 3, source Mixed$/m);
  assert.match(out, /^MIDI out: TRS off, USB Omni/m);
  assert.match(out, /^Global EQ: off$/m);
});
