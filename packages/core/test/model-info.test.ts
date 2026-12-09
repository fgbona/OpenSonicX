import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalog, modelsFor, smartBoxCatalog } from '../src/catalog.ts';
import { ampVoice, ampVoiceRange, MODEL_INFO, modelInfo } from '../src/model-info.ts';
import { modelChoices, resolveModel } from '../src/resolve.ts';

const none = { irNames: null, profileNames: null };

test('every model of every block is described, so an assistant knows the whole pedal', () => {
  for (const { key } of catalog.blocks) {
    for (const model of modelsFor(key)) {
      if (/^User IR \d$/.test(model.name)) continue;
      assert.ok(modelInfo(key, model.name)?.about, `${key}: ${model.name} has no description`);
    }
  }
});

test('every description names a model that exists in the catalog', () => {
  for (const [block, models] of Object.entries(MODEL_INFO)) {
    const names = [...modelsFor(block), ...modelsFor(block, smartBoxCatalog)].map((m) => m.name);
    for (const model of Object.keys(models)) assert.ok(names.includes(model), `${block}: ${model} is not in the catalog`);
  }
});

test('a model says which real gear it is based on, from the manual', () => {
  assert.match(modelInfo('amp', 'Calif DualM')?.basedOn ?? '', /Mesa\/Boogie Dual Rectifier.*Modern/);
  assert.match(modelInfo('amp', 'Brit 800')?.basedOn ?? '', /JCM800/);
  assert.match(modelInfo('ir', 'Dual 4x12')?.basedOn ?? '', /Rectifier 4x12/);
  assert.match(modelInfo('fx2', 'COMP 2')?.basedOn ?? '', /Keeley C4/);
  assert.equal(modelInfo('drv', 'Bass Drive')?.basedOn, undefined, 'in no manual: no guess');
});

test('model choices carry what each model is based on', () => {
  const choice = modelChoices('amp', none).find((c) => c.name === 'Calif DualM');
  assert.match(choice?.basedOn ?? '', /Dual Rectifier/);
});

test('a model can be named by the gear it is based on', () => {
  assert.equal(resolveModel('amp', 'Dual Rectifier Modern', none).name, 'Calif DualM');
  assert.equal(resolveModel('amp', 'jcm800', none).name, 'Brit 800');
  assert.equal(resolveModel('amp', 'peavey 5150', none).name, 'Halen 51');
  assert.equal(resolveModel('drv', 'tube screamer', none).name, 'Scream');
  assert.throws(() => resolveModel('amp', 'Dual Rectifier', none), /matches several AMP models: .*Calif DualV.*Calif DualM/);
});

test('catalog names still win over gear words', () => {
  assert.equal(resolveModel('ir', 'Dual 4x12', none).name, 'Dual 4x12');
  assert.equal(resolveModel('amp', 'brit 800', none).name, 'Brit 800');
});

test('AC G is the acoustic simulator of the V1.3.0 manual; a model no manual describes makes no guess', () => {
  assert.match(modelInfo('fx1', 'AC G')?.about ?? '', /acoustic guitar simulator/i);
  assert.match(modelInfo('drv', 'Bass Drive')?.about ?? '', /after firmware V1\.3\.0/);
  assert.equal(modelInfo('drv', 'Bass Drive')?.basedOn, undefined);
});

test('every guitar amp on both pedals has a gain character (clean, crunch or high gain) the assistant can stage gain by', () => {
  const amps = [...modelsFor('amp'), ...modelsFor('amp', smartBoxCatalog)].map((m) => m.name);
  const bass = new Set(['A BassVT', 'Voks Bass', 'Calif Bass']);
  for (const name of amps) {
    if (bass.has(name)) assert.equal(ampVoice(name), undefined, `${name} is a bass amp`);
    else assert.ok(ampVoice(name), `${name} has no gain character`);
  }
  assert.equal(ampVoice('Halen 51'), 'high-gain');
  assert.equal(ampVoice('Brit 50JP'), 'drive');
  assert.equal(ampVoice('Dark Twin'), 'clean');
  assert.equal(ampVoice('Brit 50'), 'drive');
  assert.equal(ampVoice('Brit 900'), 'high-gain');
  assert.equal(ampVoice('Doctor CL'), 'clean');
  assert.equal(ampVoice('Scream'), undefined, 'only amps');
});

test('amps whose description spans two gain levels say so: crunch to high gain', () => {
  for (const name of ['Brit 800', 'Sol 100 OD', 'Tanger R100', 'Brit 50JP']) assert.deepEqual(ampVoiceRange(name), ['drive', 'high-gain'], name);
  assert.deepEqual(ampVoiceRange('Brit 50'), ['drive', 'drive']);
  assert.equal(ampVoice('Brit 800'), 'drive', 'the converters match on the base class');
  const rank = { clean: 0, drive: 1, 'high-gain': 2 } as const;
  assert.ok(rank[ampVoiceRange('Brit 900')![1]] >= rank[ampVoiceRange('Brit 800')![1]], 'Brit 900 is at least as high as Brit 800');
});

/** Smart Box models the Smart Box (QME-20) manual names no real gear for: they keep a description only. */
const FX_NO_GEAR = ['Fullchor', 'Phaser ST', 'Crystal Chorus', 'Whirlcho', 'Jet', 'Flanser', 'Vibrato ST', 'BBD Phaser', 'Lofi Vibrato', 'Flanger ST'];
const SMART_BOX_NO_GEAR: Readonly<Record<string, readonly string[]>> = {
  fx1: FX_NO_GEAR,
  fx2: FX_NO_GEAR,
  dly: ['Flash', 'Damage', 'Flutter', 'Glost', 'Dark', 'Shiny', 'Echo'],
};

test('every Smart Box-only model is described, and names its real gear when the Smart Box manual does', () => {
  for (const { key } of smartBoxCatalog.blocks) {
    const smartOnly = modelsFor(key, smartBoxCatalog).filter((m) => !modelsFor(key).some((p) => p.code === m.code));
    for (const m of smartOnly) {
      const info = modelInfo(key, m.name);
      assert.ok(info?.about, `${key}: ${m.name} has no description`);
      if (SMART_BOX_NO_GEAR[key]?.includes(m.name)) assert.equal(info.basedOn, undefined, `${key}: ${m.name} has no gear in the manual`);
      else assert.ok(info.basedOn, `${key}: ${m.name} has no basedOn`);
    }
  }
});

test('every amp on both pedals names the real gear it is based on', () => {
  for (const m of modelsFor('amp', smartBoxCatalog)) assert.ok(modelInfo('amp', m.name)?.basedOn, `${m.name} has no basedOn`);
  assert.match(modelInfo('amp', 'Doctor CL')?.basedOn ?? '', /Dr\. Z Maz 38/);
  assert.match(modelInfo('amp', 'Flyman B1')?.basedOn ?? '', /Friedman "Brown Eye" BE-100, BE channel/);
  assert.match(modelInfo('amp', 'Brit 900')?.basedOn ?? '', /Marshall JCM900/);
  assert.match(modelInfo('amp', 'Tanger R100')?.basedOn ?? '', /Orange Rockerverb 100/);
  assert.match(modelInfo('amp', 'Calif Bass')?.basedOn ?? '', /Mesa\/Boogie Bass 400/);
  assert.match(modelInfo('amp', 'A BassVT')?.basedOn ?? '', /Ampeg SVT/);
  assert.match(modelInfo('fx1', 'C-Wah')?.basedOn ?? '', /Cry Baby/);
  assert.match(modelInfo('ir', 'Bass 4x10')?.basedOn ?? '', /Bassman 4x10/);
});
