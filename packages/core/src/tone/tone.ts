/**
 * A pedal-agnostic tone: what a preset sounds like, without any one pedal's slots, codes or ranges.
 * Each pedal has an adapter (`ToneAdapter`) that reads its presets into a tone and builds one of
 * its presets from a tone, with a report of what had to change. Converting a preset from one pedal
 * to another is `toTone` on the first and `fromTone` on the second; supporting a new pedal means
 * writing its adapter only (tone/pocket-master.ts and tone/matribox.ts are the two so far).
 */

/** What a block does in the signal chain; the unit of "same kind of effect". */
export type ToneRole =
  | 'gate'
  | 'comp'
  | 'boost'
  | 'overdrive'
  | 'distortion'
  | 'fuzz'
  | 'amp'
  | 'cab'
  | 'eq'
  | 'wah'
  | 'filter'
  | 'chorus'
  | 'flanger'
  | 'phaser'
  | 'vibrato'
  | 'tremolo'
  | 'pitch'
  | 'acoustic'
  | 'special'
  | 'delay'
  | 'reverb'
  | 'volume'
  | 'fxloop';

/** An amp channel's voicing. */
export type AmpVoice = 'clean' | 'drive' | 'high-gain';

/**
 * One parameter. A number is `value` 0..1 over the model's own range, plus its real value when the
 * unit is known (a delay's 350 ms stays 350 ms on a pedal whose range is wider). A switch or list
 * is its option name ("On", "Jumbo"); it only carries over to a model with an option of that name.
 */
export type ToneParam = { readonly value: number; readonly real?: number; readonly unit?: string } | { readonly option: string };

export interface ToneBlock {
  readonly role: ToneRole;
  /** Where the block sat on the source pedal ("DRV", "FX1"), for the report. */
  readonly slot: string;
  /** The source model's name, for the report. */
  readonly model: string;
  /** The real gear the model is based on; absent when the source names none. */
  readonly gear?: string;
  /**
   * The effect code on pedals of the Sonicake / Valeton DSP platform, which share their algorithms
   * (a Pocket Master code and a Matribox fxid name the same model). Pedals of other platforms leave it out.
   */
  readonly code?: number;
  /** An amp's channel voicing, when the source tells it: it picks between voicings of the same amp. */
  readonly voice?: AmpVoice;
  readonly on: boolean;
  /** By semantic name (`semanticName`): "gain", "level", "treble", "time", … */
  readonly params: Readonly<Record<string, ToneParam>>;
}

/** Why a block or a setting is not in the converted preset. */
export type DropReason = 'user-ir' | 'capture' | 'unknown-model' | 'no-equivalent' | 'no-slot' | 'assignments';

export interface ToneDrop {
  /** What was dropped: "IR User IR 2", or a preset-level thing ("assignments"). */
  readonly what: string;
  readonly reason: DropReason;
}

export interface PedalTone {
  readonly name: string;
  /** Preset volume 0..1; null when the source has none. */
  readonly volume: number | null;
  readonly bpm: number | null;
  /** In signal order, input to output. */
  readonly blocks: readonly ToneBlock[];
  /** What the source holds that a tone cannot carry. */
  readonly dropped: readonly ToneDrop[];
}

/** How a block landed in the target. */
export type BlockOutcome =
  | { readonly kind: 'exact'; readonly target: string }
  | { readonly kind: 'approximated'; readonly target: string; readonly via: 'family' | 'closest' }
  | { readonly kind: 'generic'; readonly target: string }
  | { readonly kind: 'dropped'; readonly reason: DropReason };

export interface BlockReport {
  /** "DRV Scream (Ibanez TS-808 Tube Screamer)" style label of the source block. */
  readonly source: string;
  readonly role: ToneRole;
  readonly outcome: BlockOutcome;
  /** Target parameters that took the target model's default (nothing in the source matched them). */
  readonly defaults: readonly string[];
}

export interface ConversionReport {
  readonly from: string;
  readonly to: string;
  readonly blocks: readonly BlockReport[];
  /** Source blocks and settings dropped before any target was chosen (user IRs, captures, assignments). */
  readonly dropped: readonly ToneDrop[];
}

/** One pedal's side of a conversion. `P` is its preset as the editor holds it. */
export interface ToneAdapter<P> {
  /** The pedal's name, as the report shows it. */
  readonly name: string;
  toTone(preset: P, name: string): PedalTone;
  fromTone(tone: PedalTone): { readonly preset: P; readonly report: ConversionReport };
}

/** A parameter as a model of the target pedal defines it, for `toneParamValue`. */
export interface ParamRange {
  readonly name: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly default: number;
  readonly unit?: string;
  /** Option names of a switch or list, by index from `min`. */
  readonly options?: readonly string[];
}

/** Device control names that mean the same thing, in the form `paramKey` gives. */
const ALIASES: Readonly<Record<string, string>> = {
  vol: 'level',
  volume: 'level',
  output: 'level',
  drive: 'gain',
  'gain 1': 'gain',
  fuzz: 'gain',
  dist: 'gain',
  distortion: 'gain',
  pres: 'presence',
  middle: 'mid',
  mids: 'mid',
  'f back': 'feedback',
  fb: 'feedback',
  'p delay': 'pre-delay',
  'pre delay': 'pre-delay',
  predelay: 'pre-delay',
  thre: 'threshold',
  'high damp': 'damp',
  damping: 'damp',
  speed: 'rate',
  intensity: 'depth',
  sense: 'sensitivity',
  clip: 'clipping',
  wet: 'mix',
  'low oct': 'low',
  'high oct': 'high',
  'hi vol': 'high level',
  'h vol': 'high level',
  'low vol': 'low level',
  'l vol': 'low level',
  'hi pitch': 'high pitch',
};

const paramKey = (label: string) =>
  label
    .toLowerCase()
    .replace(/[^a-z0-9+]+/g, ' ')
    .trim();

/** The semantic name of a device's control label: "Vol" and "Volume" are "level", "F.Back" is "feedback". */
export function semanticName(label: string): string {
  const key = paramKey(label);
  return ALIASES[key] ?? key;
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** A device value as a tone parameter: an option name for a switch or list, else 0..1 (and the real value with its unit). */
export function toToneParam(range: ParamRange, value: number): ToneParam {
  if (range.options) return { option: range.options[Math.round(value - range.min)] ?? String(value) };
  const span = range.max - range.min;
  const normalized = span > 0 ? clamp((value - range.min) / span, 0, 1) : 0;
  return range.unit ? { value: normalized, real: value, unit: range.unit } : { value: normalized };
}

const snap = (range: ParamRange, value: number) => {
  const steps = Math.round((value - range.min) / range.step);
  const digits = Number.isInteger(range.step) ? 0 : (String(range.step).split('.')[1]?.length ?? 0);
  return Number(clamp(range.min + steps * range.step, range.min, range.max).toFixed(digits));
};

/**
 * The target value for `param`, or null when it cannot carry over (an option the target lacks, a
 * number for a list): the same real value when both sides know the unit, else 0..1 over the target's range.
 */
export function fromToneParam(range: ParamRange, param: ToneParam): number | null {
  if ('option' in param) {
    const at = range.options?.findIndex((o) => o.toLowerCase() === param.option.toLowerCase()) ?? -1;
    return at < 0 ? null : range.min + at;
  }
  if (range.options) return null;
  if (param.real !== undefined && param.unit !== undefined && param.unit === range.unit) return snap(range, param.real);
  return snap(range, range.min + param.value * (range.max - range.min));
}

/** The target model's values, by name: matched by semantic name, the default for the rest (listed). */
export function convertParams(ranges: readonly ParamRange[], params: Readonly<Record<string, ToneParam>>): { readonly values: ReadonlyMap<string, number>; readonly defaults: readonly string[] } {
  const entries = ranges.map((r) => {
    const given = params[semanticName(r.name)];
    const value = given ? fromToneParam(r, given) : null;
    return { name: r.name, value: value ?? r.default, fallback: value === null };
  });
  return { values: new Map(entries.map((e) => [e.name, e.value])), defaults: entries.filter((e) => e.fallback).map((e) => e.name) };
}

/** The tone parameters of a model's values, by semantic name (the first control wins a shared name). */
export function toneParams(entries: readonly (readonly [ParamRange, number])[]): Readonly<Record<string, ToneParam>> {
  const out: Record<string, ToneParam> = {};
  for (const [range, value] of entries) {
    const key = semanticName(range.name);
    if (!(key in out) && Number.isFinite(value)) out[key] = toToneParam(range, value);
  }
  return out;
}

/** "DRV Scream (Ibanez TS-808 Tube Screamer)". */
export const blockLabel = (slot: string, model: string, gear?: string) => `${slot} ${model}${gear ? ` (${gear})` : ''}`;
