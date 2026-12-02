/**
 * The Pocket Master's tone adapter. Its chain is fixed: nine blocks, one per module (NR, FX1, DRV,
 * AMP, IR, EQ, FX2, DLY, RVB), each always present and on or off; DRV-AMP-IR-EQ stay together in
 * that order, the others move. So a tone block lands in the module its model lives in, at most one
 * per module (two FX blocks fill FX1 then FX2), and a module no block reaches keeps its first model, off.
 */
import { catalog, catalogFor, modelsFor, type Catalog, type ModelSpec, type ParamSpec, type PocketPedal } from '../catalog.ts';
import { FIXED_GROUP } from '../commands.ts';
import { modelOf, specsFor, toParam, type Block, type Preset } from '../dump.ts';
import { modelInfo } from '../model-info.ts';
import { userIrSlot } from '../slots.ts';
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

const NAME = 'Pocket Master';
const VOLUME_MAX = 100;
const BPM = { min: 40, max: 260, fallback: 120 } as const;

/** Roles of the FX and DRV models; the other modules have one role each. */
const MODEL_ROLES: Readonly<Record<string, ToneRole>> = {
  'COMP 1': 'comp',
  'COMP 2': 'comp',
  Boost: 'boost',
  'Touch Wah': 'filter',
  'Auto Wah': 'filter',
  'A-Chorus': 'chorus',
  'B-Chorus': 'chorus',
  Flanger: 'flanger',
  Phaser: 'phaser',
  Vibe: 'phaser',
  Vibrato: 'vibrato',
  Tremolo: 'tremolo',
  'Sine Trem': 'tremolo',
  'Bias Trem': 'tremolo',
  Octave: 'pitch',
  Pitch: 'pitch',
  Detune: 'pitch',
  'AC G': 'acoustic',
  Scream: 'overdrive',
  'Butter OD': 'overdrive',
  'Bass Drive': 'overdrive',
  'JP Dist': 'distortion',
  Shark: 'distortion',
  'Dark Mouse': 'distortion',
  'Grey Fuzz': 'fuzz',
  'Red Fuzz': 'fuzz',
  // Smart Box only
  Fullchor: 'chorus',
  'Crystal Chorus': 'chorus',
  Whirlcho: 'chorus',
  'Phaser ST': 'phaser',
  'Phaser M': 'phaser',
  'BBD Phaser': 'phaser',
  Jet: 'flanger',
  Flanser: 'flanger',
  'Flanger ST': 'flanger',
  'Vibrato ST': 'vibrato',
  'Lofi Vibrato': 'vibrato',
  'C-Wah': 'wah',
};
const MODULE_ROLES: Readonly<Record<string, ToneRole>> = { nr: 'gate', amp: 'amp', ir: 'cab', eq: 'eq', dly: 'delay', rvb: 'reverb' };

/** An amp's voicing, from the manual's one-line description of it. */
function voiceOf(key: string, model: string): { voice?: AmpVoice } {
  const about = key === 'amp' ? (modelInfo(key, model)?.about ?? '') : '';
  const voice: AmpVoice | undefined = /high gain/i.test(about) ? 'high-gain' : /crunch/i.test(about) ? 'drive' : /clean/i.test(about) ? 'clean' : undefined;
  return voice ? { voice } : {};
}

const roleOf = (key: string, model: string): ToneRole | undefined => MODULE_ROLES[key] ?? MODEL_ROLES[model];

/** The model a role falls back to when nothing closer exists. */
const GENERIC: Partial<Record<ToneRole, string>> = {
  overdrive: 'Scream',
  distortion: 'JP Dist',
  fuzz: 'Red Fuzz',
  amp: 'Brit 800',
  cab: 'BritGN 4x12',
  filter: 'Touch Wah',
  wah: 'Auto Wah',
  pitch: 'Pitch',
  delay: 'Pure',
  reverb: 'Room',
};
/** The generic amp for a clean one (the role's generic is a drive amp). */
const CLEAN_AMP = 'Dark Twin';
/** The Pocket Master has no pedal wah: a wah lands on its auto wah, as a generic one (the Smart Box has C-Wah). */
const ROLE_STAND_IN: Readonly<Record<PocketPedal, Partial<Record<ToneRole, ToneRole>>>> = { 'pocket-master': { wah: 'filter' }, 'smart-box': {} };

function range(p: ParamSpec): ParamRange {
  const options = p.type === 'switch' ? ['Off', 'On'] : p.options;
  if (options) return { name: p.name, min: 0, max: options.length - 1, step: 1, default: p.default ?? 0, options };
  return { name: p.name, min: p.min ?? 0, max: p.max ?? 100, step: p.step ?? 1, default: p.default ?? p.min ?? 0, ...(p.unit ? { unit: p.unit } : {}) };
}

function toBlock(preset: Preset, block: Block): ToneBlock | ToneDrop {
  const what = `${block.label} ${block.model}`;
  if (block.key === 'amp' && preset.ampMode === 'clone') return { what, reason: 'capture' };
  if (block.key === 'ir' && userIrSlot(block.code) !== null) return { what, reason: 'user-ir' };
  const spec = modelOf(preset, block);
  const role = spec && roleOf(block.key, spec.name);
  if (!spec || !role) return { what, reason: 'unknown-model' };
  const gear = modelInfo(block.key, spec.name)?.basedOn;
  const valueAt = (alg: number) => block.params.find((q) => q.alg === alg)?.value;
  // A synced Rate or Time is a tempo division, not Hz or ms: it does not carry over (as on the Matribox).
  const live = specsFor(spec, valueAt);
  const values = spec.params.filter((p, i) => live[i] === p).map((p) => [range(p), valueAt(p.alg) ?? Number.NaN] as const);
  return { role, slot: block.label, model: spec.name, ...(gear ? { gear } : {}), code: spec.code, ...voiceOf(block.key, spec.name), on: block.on, params: toneParams(values) };
}

const isDrop = (x: ToneBlock | ToneDrop): x is ToneDrop => 'reason' in x;

function toTone(preset: Preset, name: string): PedalTone {
  const read = preset.chain.map((b) => toBlock(preset, b));
  return {
    name,
    volume: preset.volume === null ? null : preset.volume / VOLUME_MAX,
    bpm: preset.bpm,
    blocks: read.filter((x): x is ToneBlock => !isDrop(x)),
    dropped: read.filter(isDrop),
  };
}

type Ref = { readonly key: string; readonly spec: ModelSpec };

/** The models a module can hold, as match candidates (user IRs are the unit's own files: never a target). */
function candidates(key: string, models: Catalog): ToneCandidate<Ref>[] {
  return modelsFor(key, models).flatMap((spec) => {
    const role = roleOf(key, spec.name);
    if (!role || (key === 'ir' && userIrSlot(spec.code) !== null)) return [];
    const gear = modelInfo(key, spec.name)?.basedOn;
    return [{ role, model: spec.name, ...(gear ? { gear } : {}), code: spec.code, ...voiceOf(key, spec.name), ref: { key, spec } }];
  });
}

const RANK = { exact: 0, approximated: 1, generic: 2 } as const;
const MODULE_KEYS = catalog.blocks.map((b) => b.key);

/** The best model in any free module for `block` (FX1 before FX2 on a tie). */
function place(block: ToneBlock, free: readonly string[], pedal: PocketPedal): Match<Ref> | null {
  const role = ROLE_STAND_IN[pedal][block.role] ?? block.role;
  const wanted = { ...block, role };
  const matches = free.flatMap((key) => {
    const list = candidates(key, catalogFor(pedal));
    const generic = (r: ToneRole, voice?: AmpVoice) => list.find((c) => c.model === (r === 'amp' && voice === 'clean' ? CLEAN_AMP : GENERIC[r]));
    const m = chooseModel(wanted, list, generic);
    return m ? [m.kind === 'exact' && role !== block.role ? { ...m, kind: 'generic' as const } : m] : [];
  });
  return matches.reduce<Match<Ref> | null>((top, m) => (top === null || RANK[m.kind] < RANK[top.kind] ? m : top), null);
}

const outcome = (m: Match<Ref>) => (m.kind === 'approximated' ? { kind: m.kind, target: m.candidate.model, via: m.via } : { kind: m.kind, target: m.candidate.model });

interface Placed {
  readonly key: string;
  readonly spec: ModelSpec;
  readonly block: ToneBlock;
  readonly index: number;
}

/** Each block in a module, in signal order; on blocks claim modules before off ones. */
function assign(tone: PedalTone, pedal: PocketPedal): { placed: readonly Placed[]; reports: readonly (BlockReport & { index: number })[] } {
  const order = tone.blocks.map((block, index) => ({ block, index })).sort((a, b) => Number(b.block.on) - Number(a.block.on) || a.index - b.index);
  const ampAt = tone.blocks.findIndex((b) => b.role === 'amp');
  const { placed, reports } = order.reduce<{ placed: Placed[]; reports: (BlockReport & { index: number })[] }>(
    (acc, { block, index }) => {
      const source = blockLabel(block.slot, block.model, block.gear);
      const open = MODULE_KEYS.filter((k) => !acc.placed.some((p) => p.key === k));
      // A block after the amp prefers FX2 on a tie, one before it FX1 (the default order).
      const free = ampAt >= 0 && index > ampAt ? [...open].sort((a, b) => Number(b === 'fx2') - Number(a === 'fx2')) : open;
      const match = place(block, free, pedal);
      if (!match) {
        const anywhere = place(block, MODULE_KEYS, pedal);
        const reason = anywhere ? 'no-slot' : 'no-equivalent';
        // biome-ignore lint/performance/noAccumulatingSpread: a tone has a dozen blocks at most, and each step returns new arrays
        return { ...acc, reports: [...acc.reports, { index, source, role: block.role, outcome: { kind: 'dropped', reason }, defaults: [] }] };
      }
      const { key, spec } = match.candidate.ref;
      const { defaults } = convertParams(spec.params.map(range), block.params);
      return {
        placed: [...acc.placed, { key, spec, block, index }],
        reports: [...acc.reports, { index, source, role: block.role, outcome: outcome(match), defaults }],
      };
    },
    { placed: [], reports: [] },
  );
  return { placed, reports: [...reports].sort((a, b) => a.index - b.index) };
}

function toPmBlock(key: string, spec: ModelSpec, on: boolean, params: ToneBlock['params']): Block {
  const meta = catalog.blocks.find((b) => b.key === key)!;
  const { values } = convertParams(spec.params.map(range), params);
  return { key, label: meta.label, module: meta.module, on, model: spec.name, code: spec.code, params: spec.params.map((p) => toParam(p, values.get(p.name) ?? p.default ?? 0)) };
}

/**
 * Module order: start from the usual one. Used units (the DRV-AMP-IR-EQ group counts as one) take the
 * positions used units have there, in source order; unused modules stay where they normally are.
 */
function chainOrder(placed: readonly Placed[]): number[] {
  const at = (key: string) => placed.find((p) => p.key === key)?.index;
  const group = FIXED_GROUP.map((m) => catalog.blocks.find((b) => b.module === m)!.key);
  const units = catalog.blocks
    .filter((b) => !group.slice(1).includes(b.key))
    .map((b) => {
      const keys = b.key === group[0] ? group : [b.key];
      const used = keys.map(at).filter((i): i is number => i !== undefined);
      return { keys, sort: used.length > 0 ? Math.min(...used) : null };
    });
  const bySource = units.filter((u) => u.sort !== null).sort((a, b) => (a.sort as number) - (b.sort as number));
  const queue = [...bySource];
  const ordered = units.map((u) => (u.sort === null ? u : (queue.shift() as (typeof units)[number])));
  return ordered.flatMap((u) => u.keys.map((k) => catalog.blocks.find((b) => b.key === k)!.module));
}

function fromTone(tone: PedalTone, pedal: PocketPedal, name: string): { preset: Preset; report: ConversionReport } {
  const { placed, reports } = assign(tone, pedal);
  const chain = chainOrder(placed).map((module) => {
    const key = catalog.blocks.find((b) => b.module === module)!.key;
    const hit = placed.find((p) => p.key === key);
    if (hit) return toPmBlock(key, hit.spec, hit.block.on, hit.block.params);
    return toPmBlock(key, candidates(key, catalogFor(pedal))[0]!.ref.spec, false, {});
  });
  const volume = tone.volume === null ? null : Math.round(Math.min(1, Math.max(0, tone.volume)) * VOLUME_MAX);
  const bpm = tone.bpm === null ? BPM.fallback : Math.round(Math.min(BPM.max, Math.max(BPM.min, tone.bpm)));
  return {
    preset: { volume, bpm, ampMode: 'normal', chain, ...(pedal === 'smart-box' ? { pedal } : {}) },
    report: { from: '', to: name, blocks: reports.map(({ index: _, ...r }) => r), dropped: tone.dropped },
  };
}

export const pocketMasterTone: ToneAdapter<Preset> = { name: NAME, toTone, fromTone: (tone) => fromTone(tone, 'pocket-master', NAME) };

/** The Smart Box's: the same adapter over its own catalog (more models, Sync/Trail switches, C-Wah for a wah). */
export const smartBoxTone: ToneAdapter<Preset> = { name: 'Smart Box', toTone, fromTone: (tone) => fromTone(tone, 'smart-box', 'Smart Box') };
