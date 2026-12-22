import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MB_CC } from '../src/matribox/cc.ts';
import { controllerActions, controllerButton, midiBytes, midiPresetLabel, MIDI_IMPLEMENTATIONS, presetMessages, readControllerMessage } from '../src/midi-implementation.ts';
import { toHex } from '../src/hex.ts';

const pm = MIDI_IMPLEMENTATIONS['pocket-master'];
const sb = MIDI_IMPLEMENTATIONS['smart-box'];
const mb = MIDI_IMPLEMENTATIONS.matribox;
const all = Object.values(MIDI_IMPLEMENTATIONS);

test('every table: one entry per CC, valid numbers and ranges, a manual page, not verified unless checked', () => {
  for (const impl of all) {
    const ccs = impl.ccs.map((e) => e.cc);
    assert.equal(new Set(ccs).size, ccs.length, `${impl.pedal}: duplicate CC`);
    for (const e of impl.ccs) {
      assert.ok(Number.isInteger(e.cc) && e.cc >= 0 && e.cc <= 127, `${impl.pedal} CC ${e.cc}`);
      assert.ok(e.min >= 0 && e.min <= e.max && e.max <= 127, `${impl.pedal} CC ${e.cc} range`);
      assert.ok(e.page > 0, `${impl.pedal} CC ${e.cc} page`);
      if (e.kind === 'switch' || e.kind === 'trigger' || e.kind === 'step') assert.deepEqual([e.min, e.max], [0, 127]);
    }
    assert.equal(impl.sends, null);
  }
  // Verified: the Matribox entries checked from the app (2026-11-24) and what the owner's M-Vave Chocolate sent (2026-12-02).
  const verifiedCcs = (impl: typeof pm) => impl.ccs.filter((e) => e.verified).map((e) => e.cc);
  assert.deepEqual(verifiedCcs(pm), [24, 25, 44, 49, 59, 60, 62, 64, 65, 66, 67, 92, 93, 94, 95]);
  assert.deepEqual(verifiedCcs(sb), [7, 24, 25, 29, 44, 49, 58, 59, 60, 62, 64, 65, 66, 67, 68, 69, 70, 71, 72, 92, 93, 94, 95]);
  assert.ok(![...pm.ccs, ...sb.ccs].some((e) => e.doubt === 'order'), 'CC 22-25 order is confirmed there');
  assert.ok(mb.ccs.filter((e) => e.cc >= 22 && e.cc <= 25).every((e) => e.doubt === 'order' && !e.verified));
  assert.ok(mb.ccs.find((e) => e.cc === 58)?.verified);
  assert.ok(!mb.ccs.find((e) => e.cc === 44)?.verified);
});

test('the manuals’ facts: Pocket Master FX1/FX2 at 44/49, tuner 58, preset ± at 25/24; Smart Box adds tap tempo and CTRL; Matribox matches MB_CC', () => {
  const fn = (impl: typeof pm, n: number) => impl.ccs.find((e) => e.cc === n);
  assert.equal(fn(pm, 44)?.arg, 'FX1');
  assert.equal(fn(pm, 49)?.arg, 'FX2');
  assert.equal(fn(pm, 58)?.fn, 'tuner');
  assert.equal(fn(pm, 25)?.fn, 'presetUp');
  assert.equal(fn(pm, 24)?.fn, 'presetDown');
  assert.equal(fn(pm, 70), undefined);
  assert.equal(fn(sb, 70)?.fn, 'tapTempo');
  assert.equal(fn(sb, 7)?.doubt, 'cc7');
  assert.equal(fn(mb, MB_CC.presetUp)?.fn, 'presetUp');
  assert.equal(fn(mb, 54)?.arg, '12');
  assert.equal(fn(mb, 94)?.max, 99);
});

test('controller buttons: a block is a toggle 127/0, preset ± and tap tempo a momentary 127, a knob step down 0 / up 127', () => {
  assert.deepEqual(controllerButton(pm, 'cc:44'), { mode: 'toggle', press: [{ type: 'cc', cc: 44, value: 127 }], release: [{ type: 'cc', cc: 44, value: 0 }] });
  assert.deepEqual(controllerButton(pm, 'cc:25'), { mode: 'momentary', press: [{ type: 'cc', cc: 25, value: 127 }], release: [] });
  assert.deepEqual(controllerButton(sb, 'cc:70')?.press, [{ type: 'cc', cc: 70, value: 127 }]);
  assert.deepEqual(controllerButton(mb, 'cc:17:down')?.press, [{ type: 'cc', cc: 17, value: 0 }]);
  assert.deepEqual(controllerButton(mb, 'cc:17:up')?.press, [{ type: 'cc', cc: 17, value: 127 }]);
  // Volumes and other continuous values are not button functions.
  assert.equal(controllerButton(pm, 'cc:7'), null);
  assert.equal(controllerButton(pm, 'cc:70'), null);
  assert.ok(!controllerActions(pm).some((a) => a.id === 'cc:1'));
  assert.equal(controllerActions(mb)[0]?.id, 'preset');
});

test('go to preset: CC 1 = 1..100 on the Pocket Master and Smart Box; bank CC 0 then Program Change on the Matribox', () => {
  assert.deepEqual(presetMessages(pm, 30), [{ type: 'cc', cc: 1, value: 31 }]);
  assert.deepEqual(presetMessages(sb, 99), [{ type: 'cc', cc: 1, value: 100 }]);
  assert.deepEqual(presetMessages(mb, 0), [
    { type: 'cc', cc: 0, value: 0 },
    { type: 'pc', program: 0 },
  ]);
  assert.deepEqual(presetMessages(mb, 120), [
    { type: 'cc', cc: 0, value: 1 },
    { type: 'pc', program: 0 },
  ]);
  assert.deepEqual(presetMessages(mb, 239), [
    { type: 'cc', cc: 0, value: 1 },
    { type: 'pc', program: 119 },
  ]);
  assert.equal(midiPresetLabel(pm, 30), 'P31');
  assert.equal(midiPresetLabel(mb, 120), '31A');
  assert.throws(() => presetMessages(pm, 100), RangeError);
  assert.deepEqual(controllerButton(mb, 'preset', 120)?.press, presetMessages(mb, 120));
});

test('bytes on a channel, and reading a controller’s message back against the table', () => {
  assert.equal(toHex(midiBytes(1, { type: 'cc', cc: 58, value: 127 })), 'B0 3A 7F');
  assert.equal(toHex(midiBytes(16, { type: 'pc', program: 5 })), 'CF 05');
  assert.throws(() => midiBytes(0, { type: 'pc', program: 0 }), RangeError);
  const read = readControllerMessage(pm, [0xb2, 49, 127]);
  assert.equal(read?.channel, 3);
  assert.equal(read?.entry?.arg, 'FX2');
  assert.equal(readControllerMessage(pm, [0xb0, 100, 0])?.entry, null);
  assert.deepEqual(readControllerMessage(mb, [0xc0, 7])?.message, { type: 'pc', program: 7 });
  assert.equal(readControllerMessage(pm, [0x90, 60, 100]), null);
  assert.equal(readControllerMessage(pm, [0xf8]), null);
});
