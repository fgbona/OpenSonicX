import type { EXP_TARGETS } from './globals.ts';
import { modelOf, type Preset } from './dump.ts';

const FX: Readonly<Record<string, string | null>> = {
  'COMP 1': 'Vol',
  'COMP 2': 'Vol',
  'Touch Wah': 'Range',
  'C-Wah': 'Range',
  Boost: 'Gain',
  Octave: 'Dry',
  Pitch: 'High',
  Detune: 'Detune',
  'AC G': null,
};
const DELAY_TIME = ['Pure', 'Warm', 'Mag', 'Tube', 'Analog'];

/**
 * The knob an expression pedal on `target` moves in the loaded Smart Box preset, from the EXP column
 * of the QME-20 manual's effect list (pp. 15-29), by its name in our catalog. Null: the manual says
 * none. Undefined: the manual does not settle it (a model it does not list, a capture, an amp with
 * two gains), or the target is not a block (VOL).
 */
export function smartBoxExpKnob(preset: Preset, target: (typeof EXP_TARGETS)[number]): { readonly model: string; readonly knob: string | null } | undefined {
  const block = preset.chain.find((b) => b.key === target.toLowerCase());
  if (!block || (block.key === 'amp' && preset.ampMode === 'clone')) return undefined;
  const spec = modelOf(preset, block);
  if (!spec) return undefined;
  const has = (name: string) => spec.params.some((p) => p.name === name);
  const found = (knob: string | null) => (knob === null || has(knob) ? { model: spec.name, knob } : undefined);
  switch (block.key) {
    case 'fx1':
    case 'fx2':
      return found(spec.name in FX ? (FX[spec.name] ?? null) : 'Rate');
    case 'drv':
      return spec.name === 'Bass Drive' ? undefined : found(has('Fuzz') ? 'Fuzz' : 'Gain');
    case 'amp':
      // The manual says Gain; on these two the only gain control is VOL ("gain/output amount").
      return found(spec.name === 'Jazz 120' || spec.name === 'Voks Bass' ? 'Vol' : 'Gain');
    case 'ir':
      return found('Vol');
    case 'dly':
      return found(DELAY_TIME.includes(spec.name) ? 'Time' : 'F.Back');
    case 'rvb':
      return found('Mix');
    default:
      return undefined;
  }
}
