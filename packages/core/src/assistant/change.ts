/**
 * Changes named the way a musician says them ("AMP gain 70", "DRV model Butter OD"), turned into
 * edits with the same checks and errors for every surface: the MCP server and the editor's chat.
 */
import type { ParamSpec } from '../catalog.ts';
import { chainUnits, moveInChain } from '../chain.ts';
import { encodeValue, type Footswitch } from '../commands.ts';
import type { Preset } from '../dump.ts';
import type { Edit } from '../edit.ts';
import { resolveBlock, resolveModel, resolveParam, type SlotNames } from '../resolve.ts';

/** A change named the way a musician says it. */
export type Change =
  | { readonly kind: 'parameter'; readonly block: string; readonly parameter: string; readonly value: number | boolean | string }
  | { readonly kind: 'block'; readonly block: string; readonly on: boolean }
  | { readonly kind: 'model'; readonly block: string; readonly model: string }
  | { readonly kind: 'move'; readonly block: string; readonly position: number }
  | { readonly kind: 'volume'; readonly value: number }
  /** Smart Box only: the preset BPM, 40..260. */
  | { readonly kind: 'bpm'; readonly value: number }
  /** Smart Box only: a block on footswitch "FS1" or "FS2", or taken off it. */
  | { readonly kind: 'footswitch'; readonly footswitch: string; readonly block: string; readonly on: boolean };

/** The value as the parameter's type expects it; refuses anything that would have to be guessed. */
function typedValue(spec: ParamSpec, value: number | boolean | string): number | boolean | string {
  const text = typeof value === 'string' ? value.trim() : null;
  if (spec.type === 'switch') {
    if (typeof value === 'boolean') return value;
    if (text?.toLowerCase() === 'on' || text?.toLowerCase() === 'off') return text.toLowerCase() === 'on';
    throw new Error(`${spec.name} is a switch: use true/false or "on"/"off"`);
  }
  if (spec.type === 'select') {
    const options = spec.options ?? [];
    const named = text === null ? -1 : options.findIndex((o) => o.toLowerCase() === text.toLowerCase());
    // Models send the option's index as text too ("2"); a name wins when an option is called "2".
    const index = text === null ? (typeof value === 'number' ? value : -1) : named >= 0 ? named : /^\d+$/.test(text) && Number(text) < options.length ? Number(text) : -1;
    if (index < 0) throw new Error(`${spec.name} options: ${options.join(', ')}`);
    return index;
  }
  if (typeof value === 'number') return value;
  if (text && Number.isFinite(Number(text))) return Number(text);
  throw new Error(`${spec.name} needs a number`);
}

/** "FS1", "fs2" or "2" as the footswitch type. */
function footswitchOf(input: string): Footswitch {
  const n = /^\s*(?:fs\s*)?([12])\s*$/i.exec(String(input))?.[1];
  if (!n) throw new Error(`footswitch must be FS1 or FS2, got "${input}"`);
  return n === '1' ? 'fs1' : 'fs2';
}

export function toEdit(preset: Preset, change: Change, slots: SlotNames): Edit {
  if (change.kind === 'volume') return { kind: 'volume', value: change.value };
  if ((change.kind === 'bpm' || change.kind === 'footswitch') && preset.pedal !== 'smart-box') throw new Error(`${change.kind === 'bpm' ? 'BPM' : 'footswitch'} changes are Smart Box only`);
  if (change.kind === 'bpm') return { kind: 'bpm', value: change.value };
  const block = resolveBlock(preset, change.block);
  switch (change.kind) {
    case 'parameter': {
      const spec = resolveParam(preset, block, change.parameter);
      return { kind: 'param', module: block.module, alg: spec.alg, value: encodeValue(spec, typedValue(spec, change.value)) };
    }
    case 'block':
      return { kind: 'on', module: block.module, on: change.on };
    case 'model': {
      if (block.key === 'nr') throw new Error('NR has a single model (Gate); change its parameters instead.');
      const model = resolveModel(block.key, change.model, slots, preset.pedal);
      return { kind: 'model', module: block.module, code: model.code, clone: model.clone };
    }
    case 'move': {
      const order = preset.chain.map((b) => b.module);
      const units = chainUnits(order).length;
      if (!Number.isInteger(change.position) || change.position < 1 || change.position > units) {
        throw new Error(`position must be 1..${units} (DRV, AMP, IR and EQ move together)`);
      }
      return { kind: 'chain', order: moveInChain(order, block.module, change.position - 1) };
    }
    case 'footswitch':
      return { kind: 'footswitch', footswitch: footswitchOf(change.footswitch), module: block.module, on: change.on };
  }
}
