import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MB_CATALOG, mbAssignments, parseMbPreset, withMbTempo, withMbVolume } from '@pocket-master/core';
import { FakeMatribox } from '../../../packages/core/test/fake-matribox.ts';
import { FAKE_CATALOG } from '../../../packages/core/test/matribox-fake-catalog.ts';
import { editChain } from '../lib/matriboxPlan.ts';
import { mbCatalogText, mbChanges, mbModelsText, mbPresetText, type MbCatalogOptions } from '../lib/matriboxText.ts';

const catalog = FAKE_CATALOG;
const preset = () => parseMbPreset(new FakeMatribox().editBuffer);

const OPTIONS: MbCatalogOptions = { detail: 'full', rig: 'full', filledClones: [], filledIrs: [], instrument: 'guitar' };
/** A module's line of the catalog (for AMP its heading: the amps follow, one line a gain class). */
const lineOf = (text: string, module: string) => text.split('\n').find((l) => new RegExp(`^${module}[ :,]`).test(l)) ?? '';

test('the catalog for the first message: one line a module, models with the gear they are based on', () => {
  const compact = mbCatalogText(catalog, { ...OPTIONS, detail: 'compact' });
  assert.match(compact, /^Models by module/);
  assert.match(compact, /^DRV: Fake Drive \(Imaginary Overdrive 808\); Fake Fuzz \(Imaginary Fuzz Face\)$/m);
  assert.match(compact, /^RVB: Fake Hall$/m);
  assert.match(compact, /^AMP, by gain class:\n- high gain: Fake Plexi \(Imaginary Plexi 50W\)$/m, 'the amps go by gain class');
  assert.match(compact, /^VOL: Volume$/m, 'gear that only repeats the name is not said twice');
  assert.doesNotMatch(compact, /Gain|\[/);
  const full = mbCatalogText(catalog, OPTIONS);
  assert.match(full, /^DLY: Fake Echo \(Imaginary Tape Echo\) \[Mix, Time 20\.\.2000\]$/m);
  assert.match(full, /^AMP, by gain class:\n- high gain: Fake Plexi \(Imaginary Plexi 50W\) \[Gain, Master, Bright off\/on\]$/m);
  assert.match(full, /0\.\.100 unless/);
});

test("playing into an amp's FX return, the catalog has no CAB or IR module", () => {
  const irs = [{ model: 'IR 4', name: 'V30 4x12' }];
  for (const detail of ['compact', 'full'] as const) {
    const full = mbCatalogText(MB_CATALOG, { ...OPTIONS, detail, filledIrs: irs });
    assert.match(full, /^CAB[ :]/m, detail);
    assert.match(full, /^IR[ :]/m, detail);
    const intoAmp = mbCatalogText(MB_CATALOG, { ...OPTIONS, detail, rig: 'amp-return', filledIrs: irs });
    assert.doesNotMatch(intoAmp, /^(CAB|IR)[ :]/m, detail);
    assert.doesNotMatch(intoAmp, /4x12|Low Cut 19|High Cut 20001/, `${detail}: no cabinet model and no cabinet note`);
    assert.match(intoAmp, /^AMP[ ,]/m, detail);
  }
});

test('CLONE and IR list only the filled slots, by the name the person gave; with none filled the module is left out', () => {
  const none = mbCatalogText(MB_CATALOG, OPTIONS);
  assert.doesNotMatch(none, /^(CLONE|IR)[ :]/m);
  assert.doesNotMatch(none, /Clone \d|IR \d/);
  const some = mbCatalogText(MB_CATALOG, { ...OPTIONS, filledClones: [{ model: 'Clone 2', name: 'JCM800 2203' }], filledIrs: [{ model: 'IR 4', name: 'V30 4x12' }] });
  assert.equal(lineOf(some, 'CLONE'), 'CLONE (the person\'s own captures): Clone 2 "JCM800 2203" [Gain, Volume, Bass, Middle, Treble]');
  assert.equal(lineOf(some, 'IR'), 'IR (the person\'s own IR files; parameters as CAB): IR 4 "V30 4x12"');
  assert.doesNotMatch(some, /Clone 1\b|Clone 3\b|IR 1\b|IR 5\b/, 'empty slots are not listed');
  const two = mbCatalogText(MB_CATALOG, {
    ...OPTIONS,
    filledClones: [
      { model: 'Clone 2', name: 'JCM800 2203' },
      { model: 'clone 9', name: 'Rat' },
    ],
  });
  assert.equal(lineOf(two, 'CLONE'), 'CLONE (the person\'s own captures; parameters: Gain, Volume, Bass, Middle, Treble): Clone 2 "JCM800 2203"; Clone 9 "Rat"');
  assert.match(mbCatalogText(MB_CATALOG, { ...OPTIONS, detail: 'compact', filledClones: [{ model: 'Clone 2', name: 'JCM800 2203' }] }), /^CLONE: Clone 2 "JCM800 2203"$/m);
});

test('bass and acoustic models are left out unless asked for, with one line saying list_models has them', () => {
  const HIDDEN = ['BASS-HD', 'ACO-A', 'Fridge 8x10', 'Dreadnought A', 'Bass Wide EQ', 'BASS-OD', 'BASS-W', 'FLNG-BASS'];
  for (const detail of ['compact', 'full'] as const) {
    const guitar = mbCatalogText(MB_CATALOG, { ...OPTIONS, detail });
    for (const name of HIDDEN) assert.ok(!guitar.includes(name), `${detail}: ${name} is left out`);
    assert.match(guitar, /Bass and acoustic-instrument models are left out: list_models has them\.\)$/, detail);
    assert.match(guitar, /AC SIM/, 'an acoustic simulator for the electric guitar stays');
    const all = mbCatalogText(MB_CATALOG, { ...OPTIONS, detail, instrument: 'all' });
    for (const name of HIDDEN) assert.ok(all.includes(name), `${detail}: ${name} is listed for every instrument`);
    assert.match(all, /^- bass and acoustic: BASS-HD \(Ampeg SVT\)/m, 'an amp with no guitar gain class has a line of its own');
    assert.doesNotMatch(all, /are left out/);
  }
  const amps = mbModelsText(MB_CATALOG, ['AMP']);
  assert.match(amps, /^- BASS-HD \(based on Ampeg SVT\)/m, 'list_models still gives them');
  assert.match(amps, /^- ACO-A /m);
});

test("the full catalog says a module's usual parameters once, and a model only what differs", () => {
  const text = mbCatalogText(MB_CATALOG, OPTIONS);
  assert.equal(lineOf(text, 'AMP'), 'AMP (parameters: Gain, Presence, Volume, Bass, Middle, Treble), by gain class:');
  assert.equal(text.split('Gain, Presence, Volume, Bass, Middle, Treble').length - 1, 1, 'the usual parameters are said once');
  assert.match(text, /; BRIT-HG \(Marshall JCM900\); /, 'a model with exactly those shows none');
  assert.match(text, /; TEX-D \(Mesa\/Boogie Lone Star CH2\) \[\+ Input\]; /, 'more than the usual ones');
  assert.match(text, /; BLK-BIG \(Fender '65 Blackface Twin Reverb\) \[no Presence; \+ Bright off\/on\]; /, 'one less, one more');
  assert.match(text, /TWEED-S \(Fender Tweed Deluxe 5E3\) \[Gain, Tone, Volume\]; /, 'the whole list when that is shorter');
  assert.match(text, /Stereo BBD \(FAS BBD Stereo\) \[\+ Feedback -100\.\.100, /, "another range than the heading's is said again");
  assert.equal(text.split('Low Cut 19..2000').length - 1, 1, 'the cabinet parameters are said once, not on 40 models');
  assert.match(text, /^DYN: SUSTN \(Ross Compressor\) \[Sustain, Volume\]; /m, 'no heading list where most models have their own');
  assert.match(text, /No \[\.\.\.\]: the module's parameters\. \[no A; \+ B\]: those without A, plus B/);
});

test('the full catalog names the options of a switch or list and gives the units we know', () => {
  const text = mbCatalogText(MB_CATALOG, OPTIONS);
  assert.match(text, /Bright off\/on/);
  assert.match(text, /Low Cut off\/100Hz\/200Hz\/400Hz/);
  assert.match(text, /Mode Standard\/Jumbo\/Enhanced\/Piezo/);
  assert.match(text, /\+3dB & Bright off\/on/, 'neighbours with the same options share them');
  assert.match(text, /125Hz & 400Hz & 800Hz & 1\.6kHz & 4kHz -50\.\.50, Volume\]/);
  assert.match(text, /Time 20\.\.300 ms/, 'a range that differs from the heading is on the model');
  assert.match(text, /Detune -50\.\.50 cents/);
  assert.doesNotMatch(text, /\b0\.\.1\b/, 'no switch is shown as 0..1');
  assert.match(text, /CHOR-WIDE \(Boss DC-2\) \[Mode 0\.\.3\]/, 'options that are numbers stay a range: the number 1 would be read as the second one');
  assert.match(lineOf(text, 'DLY'), /^DLY \(parameters: Mix, Time 20\.\.4000 ms, Feedback, Sync & Trail off\/on\): /);
});

test('the full catalog carries the range notes that apply to what it lists', () => {
  const text = mbCatalogText(MB_CATALOG, OPTIONS);
  assert.match(text, /Feedback -100\.\.100: positive is normal repeats/);
  assert.match(text, /EQ bands -50\.\.50: ±12 is a gentle move/);
  assert.match(lineOf(text, 'CAB'), /^CAB \(cuts in Hz: Low Cut 19 = off, High Cut 20001 = off; parameters: /);
  assert.match(text, /With Sync on/);
  const compact = mbCatalogText(MB_CATALOG, { ...OPTIONS, detail: 'compact' });
  assert.doesNotMatch(compact, /Feedback|EQ bands|Low Cut|With Sync on|\[/, 'no parameters, so no notes about them');
});

test('a model with no gear says what it is in a few words, and models of the same gear are told apart', () => {
  for (const detail of ['compact', 'full'] as const) {
    const text = mbCatalogText(MB_CATALOG, { ...OPTIONS, detail });
    assert.match(text, /Plate \(dense, bright plate\)/, detail);
    assert.match(text, /Power Amp Sat \(cranked power-amp squash\)/, detail);
    assert.match(text, /LD2-A \(Mesa\/Boogie Mark II C\+\)/, detail);
    assert.match(text, /LD2-B \(as LD2-A, 2nd voicing\)/, detail);
    assert.match(text, /LD2-C \(as LD2-A, 3rd voicing\)/, detail);
    assert.match(text, /MTL-4S2 \(as MTL-4S, alt voicing\)/, `${detail}: by name, not by place in the list`);
    assert.match(text, /Brit Lead 4x12 \(Marshall 1960A\)/, `${detail}: a cabinet's gear does not repeat its speakers`);
  }
});

test("the amps go by gain class, ours where the unit's own category understates it", () => {
  const text = mbCatalogText(MB_CATALOG, { ...OPTIONS, detail: 'compact' });
  const classes = [...text.matchAll(/^- ([a-z ]+): (.*)$/gm)].map((m) => [m[1], m[2]] as const);
  assert.deepEqual(
    classes.map(([name]) => name),
    ['clean', 'crunch', 'crunch to high gain', 'high gain'],
  );
  const of = (name: string) => classes.find(([n]) => n === name)?.[1] ?? '';
  assert.equal(of('crunch to high gain'), 'BRIT-LD (Marshall JCM800)');
  assert.match(of('high gain'), /HOT-A \(Friedman BE100 \(BE ch\)\); HOT-B \(as HOT-A, alt voicing\)/);
  assert.match(of('high gain'), /LD2-A /);
  assert.match(of('crunch'), /BRT50-N \(Marshall JMP50 Norm\)/, 'the others keep the class of their category');
  assert.match(of('clean'), /^TWEED-S \(Fender Tweed Deluxe 5E3\); /);
});

test('list_models gives the parameters with ranges and defaults, for the modules asked', () => {
  const text = mbModelsText(catalog, ['dly']);
  assert.equal(text, 'DLY\n- Fake Echo (based on Imaginary Tape Echo): Mix 0..100 (default 0), Time 20..2000 (default 20)');
  assert.match(mbModelsText(catalog, ['amp']), /Bright off\/on \(default off\)/, 'a switch by its option names');
  assert.match(mbModelsText(MB_CATALOG, ['DLY'], 'en', { models: ['Slapback'] }), /Time 20\.\.300 ms \(default \d+\)/, 'a unit we know');
  assert.throws(() => mbModelsText(catalog, ['XYZ']), /No module "XYZ"/);
  assert.match(mbModelsText(catalog), /^DYN\n/);
});

test('list_models describes each model in the language of the UI', () => {
  assert.match(mbModelsText(catalog, ['drv']), /Volume 0\.\.100 \(default 0\)\n {2}A mid-boost overdrive\.\n/);
  assert.match(mbModelsText(catalog, ['drv'], 'pt'), /\n {2}Um overdrive com médios\.\n/);
});

test('the loaded preset: chain in signal order, each block with its gear, on/off and values in range', () => {
  const text = mbPresetText(preset(), catalog);
  assert.match(text, /^Name: Drive AD$/m);
  assert.match(text, /^Chain: DYN → DRV → AMP → CAB → RVB → VOL$/m);
  assert.match(text, /^2\. DRV off Fake Drive \(based on Imaginary Overdrive 808\): Gain 15 \(0\.\.100\), Tone 50 \(0\.\.100\), Volume 14 \(0\.\.100\)$/m);
  assert.match(text, /^4\. CAB on unknown model 0x0a000006$/m);
});

test('the loaded preset also says its patch volume and BPM, the names of its CLONE and IR slots, and the Global EQ', () => {
  const p = withMbTempo(withMbVolume(preset(), 73), 132);
  assert.equal(mbAssignments(p).volume, 73);
  const clone = { ...p.chain[0]!, moduleIndex: 11, fxid: 0x0f000000, on: true };
  const withClone = { ...p, chain: [...p.chain, clone] };
  const slots = [{ model: 'Clone 1', name: 'JCM800 2203' }];
  const text = mbPresetText(withClone, catalog, { slots });
  assert.match(text, /^Patch Volume: 73$/m);
  assert.match(text, /^BPM: 132$/m);
  assert.match(text, /^\d+\. CLONE on Clone 1 "JCM800 2203":/m, 'the real name of the capture on the block line');
  assert.doesNotMatch(mbPresetText(withClone, catalog), /JCM800/, 'no slot names given: the model name only');
  assert.doesNotMatch(mbPresetText(withClone, catalog), /Global EQ/, 'no host global EQ: no line');
  const band = (on: boolean, frequency: number, gain = 0) => ({ on, frequency, q: 1, gain });
  const eq = {
    level: 50,
    lowCut: band(true, 80),
    lowShelf: band(false, 100),
    bands: [band(true, 800, 3), band(false, 1000), band(false, 2000), band(false, 4000)],
    highShelf: band(false, 8000),
    highCut: band(true, 20001),
  };
  assert.match(mbPresetText(p, catalog, { globalEq: { eq, eqOn: true } }), /^Global EQ: on \(level 50, Low Cut 80 Hz, band 800 Hz \+3 dB Q1\)$/m);
  assert.match(mbPresetText(p, catalog, { globalEq: { eq, eqOn: false } }), /^Global EQ: off$/m);
});

test('the BPM line says when Global Tempo is off on the unit', () => {
  const p = withMbTempo(preset(), 100);
  const g = (tempoOn: number) => ({ globalEq: { eq: {} as never, eqOn: false, general: { tempoOn } as never } });
  assert.match(mbPresetText(p, catalog, g(0)), /^BPM: 100 \(Global Tempo off: BPM changes are not possible\)$/m);
  assert.match(mbPresetText(p, catalog, g(1)), /^BPM: 100$/m);
  assert.match(mbPresetText(p, catalog), /^BPM: 100$/m, 'globals unknown: no note');
});

test('what changed: order, models with their new values, switches and values, by block', () => {
  const before = preset();
  const after = {
    ...before,
    chain: editChain(catalog, before.chain, [
      { kind: 'parameter', block: 'AMP', parameter: 'Gain', value: 70 },
      { kind: 'model', block: 'DRV', model: 'Fake Fuzz' },
      { kind: 'block', block: 'RVB', on: false },
      { kind: 'remove', block: 'VOL' },
    ]).map((b, i) => ({ ...b, slot: i })),
  };
  assert.deepEqual(mbChanges(before, after, catalog, 'off'), [
    { what: 'order', from: 'DYN DRV AMP CAB RVB VOL', to: 'DYN DRV AMP CAB RVB' },
    { block: 'DRV', what: 'model', from: 'Fake Drive', to: 'Fake Fuzz' },
    { block: 'DRV · Fake Fuzz (off)', what: 'param', name: 'Fuzz', from: '–', to: '0' },
    { block: 'DRV · Fake Fuzz (off)', what: 'param', name: 'Level', from: '–', to: '0' },
    { block: 'AMP · Fake Plexi', what: 'param', name: 'Gain', from: '30', to: '70' },
    { block: 'RVB', what: 'on', from: 'on', to: 'off' },
  ]);
});

test('a filled clone with a type says it in the catalog; unknown adds nothing', () => {
  const text = mbCatalogText(MB_CATALOG, {
    ...OPTIONS,
    filledClones: [
      { model: 'Clone 2', name: 'JCM800 2203', kind: 'full-rig' },
      { model: 'Clone 3', name: 'Rat', kind: 'unknown' },
    ],
  });
  assert.match(text, /Clone 2 "JCM800 2203" \(full rig: includes a cab\); Clone 3 "Rat"$/m);
});
