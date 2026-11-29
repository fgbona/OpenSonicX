/**
 * Pure helpers behind the Matribox II Pro write tools: find a block, model or parameter by the names
 * the read tools show, check values against the catalog's ranges, and plan a whole tone as a chain
 * plus parameter writes. Nothing here talks to the unit.
 */
import {
  mbCheckChainLength,
  mbApplyParam,
  mbApplyParams,
  mbCheckParam as checkParam,
  mbFindModel,
  mbFindModule as findModule,
  mbFindParam as findParam,
  mbSameName as same,
  type MbCatalog,
  type MbModel,
  type MbModule,
  type MbResolvedBlock,
  type MbResolvedPreset,
} from '@pocket-master/core';

/** The catalog checks are core's (matribox/edit.ts), shared with the web editor. */
export { checkParam, findModule, findParam };

export const EXPERIMENTAL = 'Experimental: Matribox writes are validated on one unit only so far. Check the result with matribox_get_preset and by ear on the unit.';

const round = (n: number) => String(Number(n.toFixed(2)));
/** The real gear a model is based on; '' when none. */
export const gear = (model: MbModel) => model.basedOn;
export const modelTitle = (model: MbModel) => `${model.name}${gear(model) ? ` (based on ${gear(model)})` : ''}`;

/** A block of the loaded preset by its 1-based chain position ("2") or its module name ("DRV", if only one). */
export function findBlock(preset: MbResolvedPreset, block: string): MbResolvedBlock {
  const chain = preset.chain.map((b) => `${b.position} ${b.module}`).join(', ');
  const byPosition = /^\d+$/.test(block.trim()) ? preset.chain.find((b) => b.position === Number(block)) : undefined;
  const byModule = preset.chain.filter((b) => same(b.module, block));
  if (byModule.length > 1) throw new Error(`The chain has ${byModule.length} ${byModule[0]?.module} blocks: name one by position. Chain: ${chain}`);
  const found = byPosition ?? byModule[0];
  if (!found) throw new Error(`No block "${block}". Chain: ${chain}`);
  return found;
}

/** The block's model, which must be one the catalog knows to be edited by name. */
export function knownModel(block: MbResolvedBlock): MbModel {
  if (!block.model) throw new Error(`Block ${block.position} ${block.module} holds an unknown model (fxid 0x${block.fxid.toString(16).padStart(8, '0')}): its parameters cannot be named.`);
  return block.model;
}

/** A model by name, in `module` when given, else anywhere in the catalog. */
export function findModel(catalog: MbCatalog, name: string, module?: MbModule): { module: MbModule; model: MbModel } {
  const found = (module ? [module] : catalog.modules).flatMap((m) => m.models.filter((model) => same(model.name, name)).map((model) => ({ module: m, model })));
  if (found.length === 0 && module) mbFindModel(module, name); // throws, listing the module's models
  if (found.length === 0) throw new Error(`No model "${name}": pick one from matribox_list_models.`);
  if (found.length > 1) throw new Error(`"${name}" is a model of ${found.map((f) => f.module.name).join(' and ')}: name the module too.`);
  return found[0] as { module: MbModule; model: MbModel };
}

export interface ParamWrite {
  readonly slot: number;
  /** The slot's model (the unit takes a parameter's order in its list: core mbSetParam); null when unknown. */
  readonly model: MbModel | null;
  readonly id: number;
  readonly value: number;
}

/** Every parameter of `model` in `slot`: the given values (checked), the catalog default for the rest. */
export function modelValues(model: MbModel, slot: number, given: Readonly<Record<string, number | string>> = {}): readonly ParamWrite[] {
  const defaults = Array.from({ length: 15 }, (_, id) => model.params.find((p) => p.id === id)?.defaultValue ?? 0);
  const values = mbApplyParams(
    model,
    defaults,
    Object.entries(given).map(([name, value]) => ({ name, value })),
  );
  return switchesFirst(
    model.params.map((p) => ({ slot, model, id: p.id, value: values[p.id] ?? p.defaultValue })),
    model,
  );
}

/** A sync switch goes before the value it controls: the unit resets that value (1/4 on, the default off) when the switch turns. */
export function switchesFirst(writes: readonly ParamWrite[], model: MbModel): readonly ParamWrite[] {
  const isSwitch = (w: ParamWrite) => model.params.some((p) => p.syncId === w.id);
  return [...writes].sort((a, b) => Number(isSwitch(b)) - Number(isSwitch(a)));
}

/** One parameter set on a block's current values (a division name or index while Sync is on, never ms): the new value, and what the unit then holds of the other values. */
export const setValue = mbApplyParam;

/** "Gain 70, Tone 0" for a model's parameter writes. */
export function describeValues(model: MbModel, writes: readonly ParamWrite[]): string {
  return model.params.map((p) => `${p.name} ${round(writes.find((w) => w.id === p.id)?.value ?? p.defaultValue)}`).join(', ');
}

export interface ToneBlock {
  readonly module: string;
  readonly model: string;
  readonly on?: boolean;
  readonly params?: Readonly<Record<string, number | string>>;
}

export interface PlannedBlock {
  readonly moduleIndex: number;
  readonly fxid: number;
  readonly on: boolean;
  readonly model: MbModel;
  /** The values asked for, by parameter name (checked); the rest take the model's default. */
  readonly params: Readonly<Record<string, number | string>>;
}

export interface TonePlan {
  /** Signal order. The unit picks each block's storage slot when it is added. */
  readonly blocks: readonly PlannedBlock[];
  readonly lines: readonly string[];
}

/** A whole tone in signal order, checked against the catalog before anything is sent. */
export function planTone(catalog: MbCatalog, blocks: readonly ToneBlock[]): TonePlan {
  mbCheckChainLength(blocks.length);
  const planned = blocks.map((block, i) => {
    const { module, model } = findModel(catalog, block.model, findModule(catalog, block.module));
    const values = modelValues(model, 0, block.params); // checks the values; the slot is not known yet
    const on = block.on ?? true;
    const line = `${i + 1}. ${module.name} ${on ? 'on ' : 'off'} ${modelTitle(model)}${values.length ? `: ${describeValues(model, values)}` : ''}`;
    return { block: { moduleIndex: module.index, fxid: model.fxid, on, model, params: block.params ?? {} }, module, line };
  });
  return {
    blocks: planned.map((p) => p.block),
    lines: [`Chain: ${planned.map((p) => p.module.name).join(' → ')}`, ...planned.map((p) => p.line)],
  };
}
