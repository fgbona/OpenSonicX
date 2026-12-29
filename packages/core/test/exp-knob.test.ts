import { test } from 'node:test';
import assert from 'node:assert/strict';
import { modelsFor, smartBoxCatalog } from '../src/catalog.ts';
import type { Preset } from '../src/dump.ts';
import { smartBoxExpKnob } from '../src/exp-knob.ts';
import { EXP_TARGETS } from '../src/globals.ts';

type Target = (typeof EXP_TARGETS)[number];

function knob(target: Target, model: string, ampMode: Preset['ampMode'] = 'normal') {
  const key = target.toLowerCase();
  const spec = modelsFor(key, smartBoxCatalog).find((m) => m.name === model);
  assert.ok(spec, `${key} has no ${model}`);
  const module = smartBoxCatalog.blocks.find((b) => b.key === key)!.module;
  const chain = [{ key, label: target, module, on: true, model, code: spec.code, params: [] }];
  return smartBoxExpKnob({ volume: 50, bpm: 120, ampMode, chain, pedal: 'smart-box' }, target)?.knob;
}

test('the expression pedal moves the knob the manual lists for the loaded model', () => {
  const expected: [Target, string, string | null | undefined][] = [
    ['FX1', 'COMP 2', 'Vol'],
    ['FX1', 'C-Wah', 'Range'],
    ['FX1', 'Auto Wah', 'Rate'],
    ['FX1', 'AC G', null],
    ['FX2', 'Octave', 'Dry'],
    ['FX2', 'Pitch', 'High'],
    ['FX2', 'Flanger ST', 'Rate'],
    ['DRV', 'Scream', 'Gain'],
    ['DRV', 'Red Fuzz', 'Fuzz'],
    ['DRV', 'Bass Drive', undefined],
    ['AMP', 'Brit 800', 'Gain'],
    ['AMP', 'Jazz 120', 'Vol'],
    ['AMP', 'Brit 50JP', undefined],
    ['AMP', 'Supero 2 OD', undefined],
    ['IR', 'User IR 1', 'Vol'],
    ['DLY', 'Tube', 'Time'],
    ['DLY', 'Slap', 'F.Back'],
    ['DLY', 'Echo', 'F.Back'],
    ['RVB', 'Dream', 'Mix'],
  ];
  for (const [target, model, want] of expected) assert.equal(knob(target, model), want, `${target} ${model}`);
});

test('a capture in the AMP block and the VOL target name no knob', () => {
  assert.equal(knob('AMP', 'Brit 800', 'clone'), undefined);
  assert.equal(smartBoxExpKnob({ volume: 50, bpm: 120, ampMode: 'normal', chain: [], pedal: 'smart-box' }, 'VOL'), undefined);
});

test('only the models the manual leaves open have no knob', () => {
  const open = EXP_TARGETS.filter((t) => t !== 'VOL').flatMap((t) =>
    modelsFor(t.toLowerCase(), smartBoxCatalog)
      .filter((m) => knob(t, m.name) === undefined)
      .map((m) => m.name),
  );
  assert.deepEqual(open, ['Bass Drive', 'Brit 50JP', 'Supero 2 OD']);
});
