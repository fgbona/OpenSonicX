import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalog, modelsFor } from '../src/catalog.ts';
import { validateChain } from '../src/commands.ts';
import { decodePreset, encodePreset, toParam, type Block, type Preset } from '../src/dump.ts';
import { MB_CATALOG } from '../src/matribox/catalog.ts';
import { mbBuildPreset, type MbBuildBlock } from '../src/matribox/build.ts';
import { parseMatriboxPrst, resolveMbPreset, writeMatriboxPrst, type MbPreset } from '../src/matribox/preset.ts';
import { convertPreset } from '../src/tone/convert.ts';
import { chooseModel, gearFamily, sameGear } from '../src/tone/match.ts';
import { matriboxTone } from '../src/tone/matribox.ts';
import { pocketMasterTone } from '../src/tone/pocket-master.ts';
import { type ConversionReport, convertParams, fromToneParam, semanticName, toToneParam, type PedalTone, type ToneBlock } from '../src/tone/tone.ts';
import { realP08 } from './fake-pedal.ts';

const p08 = decodePreset(realP08());

/** P08 with `key`'s block holding `model` (its defaults, `values` by parameter name over them), on. */
function pmWith(preset: Preset, key: string, model: string, values: Record<string, number> = {}): Preset {
  const spec = modelsFor(key).find((m) => m.name === model)!;
  const chain = preset.chain.map(
    (b): Block => (b.key === key ? { ...b, on: true, model: spec.name, code: spec.code, params: spec.params.map((p) => toParam(p, values[p.name] ?? p.default ?? 0)) } : b),
  );
  return { ...preset, chain };
}

/** A Matribox block of `module`/`model`: its defaults, `values` by parameter name over them. */
function mbBlock(module: string, model: string, values: Record<string, number> = {}, on = true): MbBuildBlock {
  const mod = MB_CATALOG.modules.find((m) => m.name === module)!;
  const spec = mod.models.find((m) => m.name === model)!;
  const byId = Array.from({ length: 15 }, (_, id) => {
    const p = spec.params.find((q) => q.id === id);
    return p ? (values[p.name] ?? p.defaultValue) : 0;
  });
  return { moduleIndex: mod.index, fxid: spec.fxid, on, values: byId };
}

const mb = (...chain: MbBuildBlock[]): MbPreset => mbBuildPreset({ name: 'Test', chain, volume: 60, tempo: 100 });
const mbChain = (preset: MbPreset) => resolveMbPreset(preset, MB_CATALOG).chain.map((b) => `${b.module} ${b.model?.name}`);
const mbValue = (preset: MbPreset, module: string, param: string) =>
  resolveMbPreset(preset, MB_CATALOG)
    .chain.find((b) => b.module === module)!
    .params.find((p) => p.name === param)!.value;
const pmBlock = (preset: Preset, key: string) => preset.chain.find((b) => b.key === key)!;
const pmValue = (preset: Preset, key: string, param: string) => pmBlock(preset, key).params.find((p) => p.name === param)!.value;
const reportFor = (report: ConversionReport, prefix: string) => report.blocks.find((b) => b.source.startsWith(prefix))!;

test('gear names match whatever their spelling; families group related gear', () => {
  assert.equal(sameGear('Ibanez TS808', 'Ibanez TS-808 Tube Screamer'), true);
  assert.equal(sameGear('Ibanez TS9', 'Ibanez TS-808 Tube Screamer'), false);
  assert.equal(sameGear('Sola Sound Tone Bender MkII', 'Sola Sound Tone Bender Mk II'), true);
  assert.equal(sameGear('Mesa/Boogie Lonestar 1x12 cabinet', 'Mesa/Boogie Lone Star 1x12'), true);
  assert.equal(sameGear('Boss', 'Boss DS-1'), false); // one word is not enough
  assert.equal(gearFamily('Ibanez TS9'), 'tube screamer');
  assert.equal(gearFamily('Mesa/Boogie Dual Rectifier, Modern mode'), 'mesa rectifier');
  assert.equal(gearFamily('Orange Rockerverb 100'), null);
});

test('control names map to semantic names', () => {
  assert.deepEqual(['Vol', 'Volume', 'Gain 1', 'Pres', 'F.Back', 'Middle', 'THRE', 'P.Delay'].map(semanticName), ['level', 'level', 'gain', 'presence', 'feedback', 'mid', 'threshold', 'pre-delay']);
});

test('numbers are normalized over each range and snapped to the target step', () => {
  const from = { name: 'Bass', min: 0, max: 100, step: 1, default: 50 };
  const to = { name: 'Bass', min: -50, max: 50, step: 1, default: 0 };
  assert.equal(fromToneParam(to, toToneParam(from, 25)), -25);
  assert.equal(fromToneParam({ name: 'Rate', min: 0.1, max: 10, step: 0.1, default: 0.5 }, toToneParam({ ...from, name: 'Rate' }, 50)), 5.1);
  // The same unit keeps the real value (350 ms is 350 ms on a wider range), clamped to the target's.
  const time = (max: number) => ({ name: 'Time', min: 20, max, step: 1, default: 500, unit: 'ms' });
  assert.equal(fromToneParam(time(4000), toToneParam(time(1000), 350)), 350);
  assert.equal(fromToneParam(time(1000), toToneParam(time(4000), 3000)), 1000);
  // Options carry over by name only.
  const onOff = { name: 'Bright', min: 0, max: 1, step: 1, default: 0, options: ['Off', 'On'] };
  assert.equal(fromToneParam(onOff, { option: 'on' }), 1);
  assert.equal(fromToneParam(onOff, { option: 'Jumbo' }), null);
  assert.equal(fromToneParam(onOff, { value: 1 }), null);
  const { values, defaults } = convertParams([from, onOff, { name: 'Mystery', min: 0, max: 10, step: 1, default: 7 }], { bass: { value: 0.3 } });
  assert.deepEqual(
    [...values],
    [
      ['Bass', 30],
      ['Bright', 0],
      ['Mystery', 7],
    ],
  );
  assert.deepEqual(defaults, ['Bright', 'Mystery']);
});

test('round trip: a real Pocket Master preset through a tone comes back with the same blocks, models and values', () => {
  const back = pocketMasterTone.fromTone(pocketMasterTone.toTone(p08, 'P08')).preset;
  const summary = (p: Preset) => p.chain.map((b) => [b.model, b.on, b.params.map((q) => [q.name, q.value])]);
  assert.deepEqual(summary(back), summary(p08));
  assert.equal(back.volume, p08.volume);
  assert.equal(back.bpm, p08.bpm);
  validateChain(back.chain.map((b) => b.module));
  assert.deepEqual(decodePreset(encodePreset(back)), back);
});

test('Pocket Master to Matribox: the same gear lands on the same gear', () => {
  const pairs: [string, string, string][] = [
    ['drv', 'Scream', 'SKR'], // Ibanez TS-808 / TS808
    ['drv', 'Dark Mouse', 'GRIT-D'], // ProCo Rat
    ['drv', 'Red Fuzz', 'FUZZ-G'], // Fuzz Face
    ['drv', 'Grey Fuzz', 'GRWL-F'], // Tone Bender: the gear wins over a code the Matribox uses for another fuzz
    ['drv', 'JP Dist', 'CRSH-D'], // no gear in the manual; the shared code says Boss DS-1
    ['amp', 'Brit 800', 'BRIT-LD'], // Marshall JCM800
    ['amp', 'Voks 30N', 'CHIME-30'], // VOX AC30: the code picks the clean voicing of the two AC30s
  ];
  for (const [key, model, expected] of pairs) {
    const { preset, report } = convertPreset('pocket-master', pmWith(p08, key, model), 'P08', 'matribox');
    const block = reportFor(report, `${key.toUpperCase()} ${model}`);
    assert.deepEqual(block.outcome, { kind: 'exact', target: expected }, model);
    assert.ok(
      mbChain(preset).some((b) => b.endsWith(` ${expected}`)),
      model,
    );
  }
});

test('Matribox to Pocket Master: family, closest and generic fallbacks, each said in the report', () => {
  const { preset, report } = convertPreset('matribox', mb(mbBlock('DRV', 'SKR2'), mbBlock('AMP', 'EURO-D'), mbBlock('CAB', 'Vintage 1x6')), '', 'pocket-master');
  assert.deepEqual(reportFor(report, 'DRV SKR2').outcome, { kind: 'approximated', target: 'Scream', via: 'family' }); // TS9 → TS-808
  assert.deepEqual(reportFor(report, 'AMP EURO-D').outcome, { kind: 'approximated', target: 'Bog XT', via: 'family' }); // Bogner
  assert.deepEqual(reportFor(report, 'CAB Vintage 1x6').outcome, { kind: 'generic', target: 'BritGN 4x12' });
  assert.equal(pmBlock(preset, 'drv').model, 'Scream');
  const generic = convertPreset('matribox', mb(mbBlock('DRV', 'VELV-D'), mbBlock('AMP', 'PUNCH')), '', 'pocket-master').report;
  assert.deepEqual(reportFor(generic, 'DRV VELV-D').outcome, { kind: 'generic', target: 'Scream' });
  assert.deepEqual(reportFor(generic, 'AMP PUNCH').outcome, { kind: 'generic', target: 'Brit 800' });
});

test('what cannot convert is dropped and listed: user IRs, captures, an FX loop, an effect with no kin', () => {
  const source = mb(mbBlock('IR', 'IR 3'), mbBlock('CLONE', 'Clone 2'), mbBlock('FXLOOP', 'FX Loop'), mbBlock('FREQ', 'Ring Mod'), mbBlock('DRV', 'SKR'));
  const { preset, report } = convertPreset('matribox', source, 'x', 'pocket-master');
  assert.deepEqual(report.dropped, [
    { what: 'IR IR 3', reason: 'user-ir' },
    { what: 'CLONE Clone 2', reason: 'capture' },
  ]);
  assert.deepEqual(reportFor(report, 'FXLOOP').outcome, { kind: 'dropped', reason: 'no-equivalent' });
  assert.deepEqual(reportFor(report, 'FREQ Ring Mod').outcome, { kind: 'dropped', reason: 'no-equivalent' });
  assert.equal(pmBlock(preset, 'drv').model, 'Scream');
  // A Pocket Master user IR and a captured profile are dropped the same way.
  const clone = { ...pmWith(p08, 'ir', 'User IR 2'), ampMode: 'clone' as const };
  assert.deepEqual(
    pocketMasterTone.toTone(clone, 'x').dropped.map((d) => d.reason),
    ['capture', 'user-ir'],
  );
});

test('parameters convert by meaning: real units kept, other ranges rescaled, unmatched ones take the default', () => {
  const source = pmWith(pmWith(pmWith(p08, 'dly', 'Pure', { Time: 350, Mix: 40, 'F.Back': 60 }), 'drv', 'Scream', { Gain: 80, Tone: 30, Vol: 65 }), 'eq', 'GT EQ 1', { '125Hz': 20, Vol: 70 });
  const { preset, report } = convertPreset('pocket-master', source, 'x', 'matribox');
  assert.equal(mbValue(preset, 'DLY', 'Time'), 350);
  assert.equal(mbValue(preset, 'DLY', 'Feedback'), 60);
  assert.deepEqual(
    ['Gain', 'Tone', 'Volume'].map((p) => mbValue(preset, 'DRV', p)),
    [80, 30, 65],
  );
  assert.equal(mbValue(preset, 'EQ', '125Hz'), 20);
  assert.deepEqual(reportFor(report, 'DLY Pure').defaults, ['Sync', 'Trail']);
  // Back to the Pocket Master: the Matribox Time (20..4000 ms) is clamped to its 20..1000.
  const far = convertPreset('matribox', mb(mbBlock('DLY', 'Pure Digital', { Time: 2500, Feedback: 25 })), 'x', 'pocket-master').preset;
  assert.equal(pmValue(far, 'dly', 'Time'), 1000);
  assert.equal(pmValue(far, 'dly', 'F.Back'), 25);
});

test('chain limits: one block per Pocket Master module, one AMP and CAB and 12 blocks on the Matribox', () => {
  const twoDrives = mb(mbBlock('DRV', 'SKR'), mbBlock('DRV', 'CRSH-D'), mbBlock('MOD', 'CHOR-B'), mbBlock('MOD', 'PHAS-A'), mbBlock('MOD', 'TREM-D'));
  const { preset, report } = convertPreset('matribox', twoDrives, 'x', 'pocket-master');
  assert.deepEqual(reportFor(report, 'DRV CRSH-D').outcome, { kind: 'dropped', reason: 'no-slot' });
  assert.deepEqual(reportFor(report, 'MOD TREM-D').outcome, { kind: 'dropped', reason: 'no-slot' }); // FX1 and FX2 are taken
  assert.deepEqual([pmBlock(preset, 'fx1').model, pmBlock(preset, 'fx2').model], ['B-Chorus', 'Phaser']);
  validateChain(preset.chain.map((b) => b.module));

  const amp = (model: string, on: boolean): ToneBlock => ({ role: 'amp', slot: 'AMP', model, on, params: {} });
  const tone: PedalTone = {
    name: 'x',
    volume: 0.5,
    bpm: 120,
    blocks: [amp('Off amp', false), amp('On amp', true), ...Array.from({ length: 12 }, (_, i) => ({ role: 'delay' as const, slot: 'DLY', model: `Delay ${i}`, on: i % 2 === 0, params: {} }))],
    dropped: [],
  };
  const many = matriboxTone.fromTone(tone);
  assert.equal(many.preset.chain.length, 12);
  assert.deepEqual(reportFor(many.report, 'AMP Off amp').outcome, { kind: 'dropped', reason: 'no-slot' }); // the on AMP stays
  assert.equal(many.report.blocks.filter((b) => b.outcome.kind === 'dropped').length, 2);
  assert.ok(many.report.blocks.filter((b) => b.outcome.kind === 'dropped' && b.source.startsWith('DLY')).every((b) => /Delay (1|3|5|7|9|11)$/.test(b.source))); // off ones go first
});

test('a converted chain keeps the signal order; the DRV-AMP-IR-EQ group stays together', () => {
  const { preset } = convertPreset('matribox', mb(mbBlock('RVB', 'Hall'), mbBlock('AMP', 'BRIT-LD'), mbBlock('DLY', 'Tape Echo'), mbBlock('DRV', 'SKR')), 'x', 'pocket-master');
  const on = preset.chain.filter((b) => b.on).map((b) => b.label);
  assert.deepEqual(on, ['RVB', 'DRV', 'AMP', 'DLY']);
  validateChain(preset.chain.map((b) => b.module));
  // And the other way: the Pocket Master's nine blocks in its order, one Matribox block each.
  const back = mbChain(convertPreset('pocket-master', p08, 'P08', 'matribox').preset).map((b) => b.split(' ')[0]);
  const at = (module: string) => back.indexOf(module);
  assert.equal(back.length, p08.chain.length);
  assert.deepEqual([p08.chain.findIndex((b) => b.key === 'drv'), p08.chain.findIndex((b) => b.key === 'rvb')], [at('DRV'), at('RVB')]);
});

test('converted presets are files the other pedal format reads back; conversions are deterministic', () => {
  const a = convertPreset('pocket-master', p08, 'Iron Lead!', 'matribox');
  const parsed = parseMatriboxPrst(writeMatriboxPrst(a.preset));
  assert.equal(parsed.name, 'Iron Lead!');
  assert.deepEqual(mbChain(parsed), mbChain(a.preset));
  assert.deepEqual(convertPreset('pocket-master', p08, 'Iron Lead!', 'matribox'), a);
  const b = convertPreset('matribox', a.preset, '', 'pocket-master');
  assert.deepEqual(decodePreset(encodePreset(b.preset)), b.preset);
  assert.equal(catalog.blocks.length, b.preset.chain.length);
});

test('chooseModel returns null when the target has nothing of that role', () => {
  assert.equal(chooseModel({ role: 'fxloop', model: 'FX Loop' }, []), null);
});

test('an amp keeps its channel: an overdrive channel lands on the high-gain voicing, a crunch on the drive one', () => {
  const pairs: [string, string][] = [
    ['Sol 100 LD', 'SPIKE-HG'], // Soldano SLO-100 overdrive channel, not its clean SPIKE-C
    ['Sol 100 OD', 'SPIKE-D'], // Soldano SLO-100 crunch channel
  ];
  for (const [model, expected] of pairs) {
    const { report } = convertPreset('pocket-master', pmWith(p08, 'amp', model), 'P08', 'matribox');
    assert.deepEqual(reportFor(report, `AMP ${model}`).outcome, { kind: 'exact', target: expected }, model);
  }
  const back = convertPreset('matribox', mb(mbBlock('AMP', 'SPIKE-HG')), '', 'pocket-master').report;
  assert.deepEqual(reportFor(back, 'AMP SPIKE-HG').outcome, { kind: 'exact', target: 'Sol 100 LD' });
});

test('a clean amp never lands on a high-gain one: no same-gear clean goes to the generic clean amp', () => {
  const cases: [string, string][] = [
    ['EURO-C', 'Dark Twin'], // clean Bogner: the Pocket Master's only Bogner is high gain
    ['DUAL-C', 'Dark Twin'], // clean Supro: no longer the closest Rectifier
    ['BOUT-C', 'Dark Twin'], // clean Matchless: no kin at all
  ];
  for (const [model, expected] of cases) {
    const { report } = convertPreset('matribox', mb(mbBlock('AMP', model)), '', 'pocket-master');
    assert.deepEqual(reportFor(report, `AMP ${model}`).outcome, { kind: 'generic', target: expected }, model);
  }
  assert.deepEqual(reportFor(convertPreset('matribox', mb(mbBlock('AMP', 'PUNCH')), '', 'pocket-master').report, 'AMP PUNCH').outcome, { kind: 'generic', target: 'Brit 800' });
});

test('modules no block reaches keep their usual place in the Pocket Master chain', () => {
  const { preset } = convertPreset('matribox', mb(mbBlock('DRV', 'SKR'), mbBlock('AMP', 'BRIT-LD'), mbBlock('CAB', 'Green 4x12')), '', 'pocket-master');
  assert.deepEqual(
    preset.chain.map((b) => b.key),
    catalog.blocks.map((b) => b.key),
  );
});

const PM_USUAL = ['nr', 'fx1', 'drv', 'amp', 'ir', 'eq', 'fx2', 'dly', 'rvb'];

test('a modulation after the amp takes FX2, so the usual Pocket Master order holds', () => {
  const { preset } = convertPreset('matribox', mb(mbBlock('AMP', 'EURO-C'), mbBlock('CAB', 'Green 4x12'), mbBlock('MOD', 'CHOR-WIDE'), mbBlock('DLY', 'Pure Digital')), '', 'pocket-master');
  assert.deepEqual(
    preset.chain.map((b) => b.key),
    PM_USUAL,
  );
  assert.equal(pmBlock(preset, 'fx2').on, true);
  assert.equal(pmBlock(preset, 'fx1').on, false);
});

test('a modulation before the amp takes FX1', () => {
  const { preset } = convertPreset('matribox', mb(mbBlock('MOD', 'CHOR-WIDE'), mbBlock('AMP', 'EURO-C')), '', 'pocket-master');
  assert.equal(pmBlock(preset, 'fx1').on, true);
});

test('blocks that cannot follow the usual order still leave unused modules in place', () => {
  const { preset } = convertPreset('matribox', mb(mbBlock('DLY', 'Pure Digital'), mbBlock('AMP', 'BRIT-LD')), '', 'pocket-master');
  const keys = preset.chain.map((b) => b.key);
  assert.equal(keys[0], 'nr');
  assert.equal(keys.at(-1), 'rvb');
  assert.ok(keys.indexOf('dly') < keys.indexOf('amp'));
  assert.deepEqual([...keys].sort(), [...PM_USUAL].sort());
});
