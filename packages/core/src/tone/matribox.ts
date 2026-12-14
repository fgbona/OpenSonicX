/**
 * The Matribox II Pro's tone adapter. Its chain is free: up to 12 blocks of any module in any order.
 * A converted preset keeps the tone's order, with at most one AMP and one CAB (an amp-and-cabinet
 * chain, like the Pocket Master's), and drops off blocks first when more than 12 remain.
 * User IRs and clone captures are the unit's own files and never convert; neither do the knob,
 * footswitch, CTRL and expression-pedal assignments (they name this unit's slots).
 */
import { MB_CATALOG, type MbCatalog, type MbModel, type MbModule, type MbParam } from '../matribox/catalog.ts';
import { mbBuildPreset, type MbBuildBlock } from '../matribox/build.ts';
import { mbAssignments } from '../matribox/assignments.ts';
import type { MbPreset } from '../matribox/preset.ts';
import { mbIsSynced } from '../matribox/sync.ts';
import { MB_SLOTS } from '../matribox/write.ts';
import { chooseModel, type Match, type ToneCandidate } from './match.ts';
import {
  blockLabel,
  convertParams,
  toneParams,
  type BlockReport,
  type ConversionReport,
  type AmpVoice,
  type ParamRange,
  type PedalTone,
  type ToneAdapter,
  type ToneBlock,
  type ToneDrop,
  type ToneRole,
} from './tone.ts';

const NAME = 'Matribox II Pro';
const VALUES = 15;
const VOLUME_MAX = 100;
const DEFAULT_VOLUME = 50;
const DEFAULT_TEMPO = 120;
const NAME_LENGTH = 16;
/** Modules whose blocks are the unit's own files (user IRs, clone captures): never converted. */
const LOCAL: Readonly<Record<string, ToneDrop['reason']>> = { IR: 'user-ir', CLONE: 'capture' };
const MODULE_ROLES: Readonly<Record<string, ToneRole>> = { AMP: 'amp', CAB: 'cab', EQ: 'eq', DLY: 'delay', RVB: 'reverb', VOL: 'volume', FXLOOP: 'fxloop', FXSND: 'fxloop', FXRTN: 'fxloop' };
const TYPE_ROLES: Readonly<Record<string, ToneRole>> = {
  Comp: 'comp',
  Boost: 'boost',
  Acoustic: 'acoustic',
  Gate: 'gate',
  Filter: 'filter',
  'Auto Filter': 'filter',
  Pitch: 'pitch',
  Special: 'special',
  Wah: 'wah',
  OD: 'overdrive',
  'Bass Drive': 'overdrive',
  Fuzz: 'fuzz',
  Distortion: 'distortion',
  Chorus: 'chorus',
  Flanger: 'flanger',
  Vibrato: 'vibrato',
  Phaser: 'phaser',
  Tremolo: 'tremolo',
};
/** One of each per chain. */
const SINGLE: readonly ToneRole[] = ['amp', 'cab'];
/** The model a role falls back to when nothing closer exists. */
const GENERIC: Partial<Record<ToneRole, string>> = {
  gate: 'GATE-STD',
  comp: 'STUDIO',
  overdrive: 'SKR',
  distortion: 'CRSH-D',
  fuzz: 'FUZZ-G',
  amp: 'BRIT-LD',
  cab: 'Green 4x12',
  eq: 'Graphic EQ',
  wah: 'QUAK-W',
  filter: 'AUTOWAH',
  chorus: 'CHOR-TRI',
  flanger: 'FLNG-JET',
  phaser: 'PHAS-PN',
  vibrato: 'VIB-WOBBLE',
  tremolo: 'TREM-SINE',
  delay: 'Pure Digital',
  reverb: 'Room',
};

const AMP_VOICES: Readonly<Record<string, AmpVoice>> = { Clean: 'clean', Drive: 'drive', 'Hi Gain': 'high-gain' };

/**
 * An AMP module model's gain character, [lowest, highest] class it reaches: our own `gain` when the
 * model has one (model-text.json), else its type (Clean, Drive or Hi Gain); none for other modules
 * and for bass and acoustic amps.
 */
export function mbAmpVoiceRange(module: MbModule, model: MbModel): readonly [AmpVoice, AmpVoice] | undefined {
  if (module.name !== 'AMP') return undefined;
  const [lo, hi = lo] = model.gain ?? [AMP_VOICES[model.type]];
  return lo && hi ? [lo, hi] : undefined;
}

/** An amp's base gain class (the lowest of its range), which the tone converters match on. */
export const mbAmpVoice = (module: MbModule, model: MbModel): AmpVoice | undefined => mbAmpVoiceRange(module, model)?.[0];

const voiceOf = (module: MbModule, model: MbModel): { voice?: AmpVoice } => {
  const voice = mbAmpVoice(module, model);
  return voice ? { voice } : {};
};

/** The generic amp for a clean one (the role's generic is a drive amp). */
const CLEAN_AMP = 'BLK-BIG';

const roleOf = (module: MbModule, model: MbModel): ToneRole | undefined => MODULE_ROLES[module.name] ?? TYPE_ROLES[model.type];

const range = (p: MbParam): ParamRange => ({
  name: p.name,
  min: p.min,
  max: p.max,
  step: p.step,
  default: p.defaultValue,
  ...(p.options ? { options: p.options } : {}),
  ...(p.unit ? { unit: p.unit } : {}),
});

function assignmentsDrop(preset: MbPreset): ToneDrop[] {
  const a = mbAssignments(preset);
  const used = a.ctrl.some((slots) => slots.length > 0) || a.quickKnobs.some((k) => k.target !== null && k.knob < 2) || a.expression.some((e) => e.slot !== null);
  return used ? [{ what: 'assignments', reason: 'assignments' }] : [];
}

function makeToTone(cat: MbCatalog) {
  return (preset: MbPreset, name: string): PedalTone => {
    const read = preset.chain.map((block): ToneBlock | ToneDrop => {
      const module = cat.modules.find((m) => m.index === block.moduleIndex);
      const model = module?.models.find((m) => m.fxid === block.fxid);
      const what = `${module?.name ?? `module ${block.moduleIndex}`} ${model?.name ?? `0x${block.fxid.toString(16)}`}`;
      const local = module && LOCAL[module.name];
      if (local) return { what, reason: local };
      const role = module && model && roleOf(module, model);
      if (!module || !model || !role) return { what, reason: 'unknown-model' };
      // A synced time or rate is a tempo division, not ms or Hz: it does not carry over.
      const values = model.params.filter((p) => !mbIsSynced(p, block.values)).map((p) => [range(p), block.values[p.id] ?? Number.NaN] as const);
      return { role, slot: module.name, model: model.name, ...(model.basedOn ? { gear: model.basedOn } : {}), code: model.fxid, ...voiceOf(module, model), on: block.on, params: toneParams(values) };
    });
    const { volume, tempo } = mbAssignments(preset);
    return {
      name: name || preset.name,
      volume: volume / VOLUME_MAX,
      bpm: tempo,
      blocks: read.filter((x): x is ToneBlock => !('reason' in x)),
      dropped: [...read.filter((x): x is ToneDrop => 'reason' in x), ...assignmentsDrop(preset)],
    };
  };
}

type Ref = { readonly module: MbModule; readonly model: MbModel };

function candidatesOf(cat: MbCatalog): ToneCandidate<Ref>[] {
  return cat.modules.flatMap((module) =>
    LOCAL[module.name]
      ? []
      : module.models.flatMap((model) => {
          const role = roleOf(module, model);
          return role ? [{ role, model: model.name, ...(model.basedOn ? { gear: model.basedOn } : {}), code: model.fxid, ...voiceOf(module, model), ref: { module, model } }] : [];
        }),
  );
}

/** Printable ASCII, 1..16 characters (the unit's name field). */
function presetName(name: string): string {
  const clean = name
    .replace(/[^\x20-\x7e]/g, '')
    .trim()
    .slice(0, NAME_LENGTH)
    .trim();
  return clean || 'Converted';
}

const outcome = (m: Match<Ref>) => (m.kind === 'approximated' ? { kind: m.kind, target: m.candidate.model, via: m.via } : { kind: m.kind, target: m.candidate.model });

interface Chosen {
  readonly index: number;
  readonly block: ToneBlock;
  readonly match: Match<Ref> | null;
}

/** Which chosen blocks stay: one AMP and one CAB (on ones first), then at most 12 (off ones go first, from the end). */
function keep(chosen: readonly Chosen[]): ReadonlySet<number> {
  const priority = [...chosen].filter((c) => c.match).sort((a, b) => Number(b.block.on) - Number(a.block.on) || a.index - b.index);
  const singles = priority.reduce<{ kept: Chosen[]; seen: ToneRole[] }>(
    (acc, c) => {
      const role = c.match!.candidate.role;
      if (SINGLE.includes(role) && acc.seen.includes(role)) return acc;
      return { kept: [...acc.kept, c], seen: [...acc.seen, role] };
    },
    { kept: [], seen: [] },
  ).kept;
  return new Set(singles.slice(0, MB_SLOTS).map((c) => c.index));
}

function makeFromTone(cat: MbCatalog) {
  const candidates = candidatesOf(cat);
  const generic = (role: ToneRole, voice?: AmpVoice) => candidates.find((c) => c.role === role && c.model === (role === 'amp' && voice === 'clean' ? CLEAN_AMP : GENERIC[role]));
  return (tone: PedalTone): { preset: MbPreset; report: ConversionReport } => {
    const chosen = tone.blocks.map((block, index): Chosen => ({ index, block, match: chooseModel(block, candidates, generic) }));
    const kept = keep(chosen);
    const results = chosen.map(({ index, block, match }): { report: BlockReport; built?: MbBuildBlock } => {
      const source = blockLabel(block.slot, block.model, block.gear);
      if (!match) return { report: { source, role: block.role, outcome: { kind: 'dropped', reason: 'no-equivalent' }, defaults: [] } };
      if (!kept.has(index)) return { report: { source, role: block.role, outcome: { kind: 'dropped', reason: 'no-slot' }, defaults: [] } };
      const { module, model } = match.candidate.ref;
      const { values, defaults } = convertParams(model.params.map(range), block.params);
      const byId = Array.from({ length: VALUES }, (_, id) => {
        const p = model.params.find((q) => q.id === id);
        return p ? (values.get(p.name) ?? p.defaultValue) : 0;
      });
      return { report: { source, role: block.role, outcome: outcome(match), defaults }, built: { moduleIndex: module.index, fxid: model.fxid, on: block.on, values: byId } };
    });
    const blocks = results.flatMap((r) => (r.built ? [r.built] : []));
    const reports = results.map((r) => r.report);
    const volume = tone.volume === null ? DEFAULT_VOLUME : Math.round(Math.min(1, Math.max(0, tone.volume)) * VOLUME_MAX);
    const preset = mbBuildPreset({ name: presetName(tone.name), chain: blocks, volume, tempo: tone.bpm ?? DEFAULT_TEMPO });
    return { preset, report: { from: '', to: NAME, blocks: reports, dropped: tone.dropped } };
  };
}

/** The adapter for a catalog (the built-in one by default; tests may pass a smaller one). */
export function matriboxToneAdapter(cat: MbCatalog = MB_CATALOG): ToneAdapter<MbPreset> {
  return { name: NAME, toTone: makeToTone(cat), fromTone: makeFromTone(cat) };
}

export const matriboxTone: ToneAdapter<MbPreset> = matriboxToneAdapter();
