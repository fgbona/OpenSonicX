/**
 * Every pedal's tone adapter, and a preset converted from one pedal to another through a tone.
 * A new pedal adds its adapter here (and its kind to PedalKind) and converts to and from all others.
 */
import type { Preset } from '../dump.ts';
import type { MbPreset } from '../matribox/preset.ts';
import type { PedalKind } from '../pedals.ts';
import { matriboxTone } from './matribox.ts';
import { pocketMasterTone, smartBoxTone } from './pocket-master.ts';
import type { ConversionReport, ToneAdapter } from './tone.ts';

/** The preset type of each pedal, as its editor holds it. */
export interface PresetOf {
  readonly 'pocket-master': Preset;
  readonly matribox: MbPreset;
  readonly 'smart-box': Preset;
}

export const TONE_ADAPTERS: { readonly [K in PedalKind]: ToneAdapter<PresetOf[K]> } = { 'pocket-master': pocketMasterTone, matribox: matriboxTone, 'smart-box': smartBoxTone };

/** `preset` of pedal `from` (named `name`) as a preset of pedal `to`, with what changed on the way. */
export function convertPreset<F extends PedalKind, T extends PedalKind>(from: F, preset: PresetOf[F], name: string, to: T): { readonly preset: PresetOf[T]; readonly report: ConversionReport } {
  const source = TONE_ADAPTERS[from] as ToneAdapter<PresetOf[F]>;
  const target = TONE_ADAPTERS[to] as ToneAdapter<PresetOf[T]>;
  const converted = target.fromTone(source.toTone(preset, name));
  return { preset: converted.preset, report: { ...converted.report, from: source.name } };
}
