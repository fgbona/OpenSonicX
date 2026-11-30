import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MB_CATALOG, MODEL_INFO } from '@pocket-master/core';
import { contrast, gearHex, gearTints, pedalTint, TINT_BG, MIN_TINT_CONTRAST } from '../lib/pedalColors.ts';
import { rigIconSpec } from '../lib/rigIcon.ts';
import { GEAR_COLORS } from '../lib/pedalColorTable.ts';

const matriboxGear = new Set(MB_CATALOG.modules.flatMap((m) => m.models.map((x) => x.basedOn)));
const pocketGear = new Set(Object.values(MODEL_INFO).flatMap((t) => Object.values(t).map((i) => i.basedOn)));

test('every gear colour is a valid hex with a source and names a catalog model', () => {
  for (const [name, g] of Object.entries(GEAR_COLORS)) {
    assert.match(g.hex, /^#[0-9a-f]{6}$/, name);
    assert.match(g.src, /^https:\/\//, name);
    assert.ok(matriboxGear.has(name) || pocketGear.has(name), `${name} is no catalog model's basedOn`);
  }
});

test('every tint keeps 3:1 against the tile in both themes', () => {
  for (const name of Object.keys(GEAR_COLORS)) {
    const t = gearTints(name)!;
    for (const theme of ['dark', 'light'] as const) {
      assert.ok(contrast(t[theme], TINT_BG[theme]) >= MIN_TINT_CONTRAST, `${name} ${theme} ${t[theme]}`);
    }
  }
});

test('the TS808 is Tube Screamer green, black pedals get a light gray on dark, unknown gear nothing', () => {
  assert.match(pedalTint('Ibanez TS808')!, /^light-dark\(#[0-9a-f]{6}, #[0-9a-f]{6}\)$/);
  assert.equal(gearTints('Ibanez TS808')!.dark, '#3f9b3a');
  assert.equal(gearTints('Marshall Shred Master')!.dark, '#c4c7cc');
  assert.equal(pedalTint('TC Electronic 2290'), null);
  assert.equal(pedalTint(undefined), null);
});

test('the drawing wears the real enclosure colour; gear without one keeps its paint', () => {
  assert.equal(gearHex('Ibanez TS808'), GEAR_COLORS['Ibanez TS808']!.hex);
  assert.equal(gearHex('TC Electronic 2290'), undefined);
  assert.equal(rigIconSpec('drive', '1:2', 3, '', gearHex('Ibanez TS808')).body, GEAR_COLORS['Ibanez TS808']!.hex);
  assert.equal(rigIconSpec('drive', '1:2', 3, '', undefined).body, rigIconSpec('drive', '1:2', 3).body);
});
