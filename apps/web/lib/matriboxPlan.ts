/**
 * Matribox II Pro chains as plain data: a tone or small edits checked against the catalog (names
 * as the assistant writes them), and the unit's validated writes that turn one chain into another
 * (Undo, Redo and the assistant all go through `transition`). Nothing here talks to the unit.
 * The catalog checks are core's (matribox/edit.ts), the ones the MCP server uses.
 */
import {
  MB_SLOTS,
  mbCheckChainLength as checkLength,
  mbApplyParam as applyParam,
  mbApplyParams as applyParams,
  mbFindModel as findModel,
  mbFindModule as findModule,
  mbSameName as same,
  changesFailed,
  type MbBlock,
  type MbCatalog,
  type MbModel,
} from '@pocket-master/core';

/** A block as a chain edit sees it: no storage slot (the unit picks it), the 15 values by widget ID. */
export type MbChainBlock = Omit<MbBlock, 'slot'>;

/** One write, by 0-based chain position; the executor finds the slot (matriboxOps.ts). */
export type MbOp =
  | { readonly kind: 'param'; readonly position: number; readonly id: number; readonly value: number }
  | { readonly kind: 'on'; readonly position: number; readonly on: boolean }
  | { readonly kind: 'model' | 'add'; readonly position: number; readonly moduleIndex: number; readonly fxid: number }
  | { readonly kind: 'remove'; readonly position: number }
  | { readonly kind: 'move'; readonly from: number; readonly to: number };

export interface ParamValue {
  readonly name: string;
  /** A number, or a tempo-division name ("1/4") for a value a sync switch controls. */
  readonly value: number | boolean | string;
}

export interface ToneBlock {
  readonly module: string;
  readonly model: string;
  readonly on?: boolean;
  /** The list the tool's schema shows, or a map of name to value ({"Gain": 68}), which models also write. */
  readonly params?: readonly ParamValue[] | Readonly<Record<string, ParamValue['value']>>;
}

const PARAMS_SHAPE = 'params must be a list of { name, value }, or a map of name to value';

/** A block's `params` as the list the checks take, whichever of the two forms the model sent. */
function paramList(params: ToneBlock['params']): readonly ParamValue[] {
  if (params === undefined || params === null) return [];
  if (typeof params !== 'object') throw new Error(PARAMS_SHAPE);
  if (!Array.isArray(params)) return Object.entries(params).map(([name, value]) => ({ name, value }));
  if (!params.every((p) => typeof p === 'object' && p !== null && typeof p.name === 'string')) throw new Error(PARAMS_SHAPE);
  return params;
}

export type ChainChange =
  | { readonly kind: 'parameter'; readonly block: string; readonly parameter: string; readonly value: number | boolean | string }
  | { readonly kind: 'block'; readonly block: string; readonly on: boolean }
  | { readonly kind: 'model'; readonly block: string; readonly model: string }
  | ({ readonly kind: 'add'; readonly position?: number } & ToneBlock)
  | { readonly kind: 'remove'; readonly block: string }
  | { readonly kind: 'move'; readonly block: string; readonly position: number };

const VALUES = 15;

export const moduleName = (catalog: MbCatalog, index: number) => catalog.modules.find((m) => m.index === index)?.name ?? `module ${index}`;
export const modelOf = (catalog: MbCatalog, b: Pick<MbChainBlock, 'moduleIndex' | 'fxid'>): MbModel | null =>
  catalog.modules.find((m) => m.index === b.moduleIndex)?.models.find((m) => m.fxid === b.fxid) ?? null;

/** A new block of `module`/`model`: the given values (checked), the model's defaults for the rest. */
function newBlock(catalog: MbCatalog, block: ToneBlock): MbChainBlock {
  const module = findModule(catalog, block.module);
  const model = findModel(module, block.model);
  const values = Array.from({ length: VALUES }, (_, id) => model.params.find((p) => p.id === id)?.defaultValue ?? 0);
  return { moduleIndex: module.index, fxid: model.fxid, on: block.on ?? true, values: [...applyParams(model, values, paramList(block.params))] };
}

/** A whole tone in signal order, checked against the catalog before anything is sent. */
export function planTone(catalog: MbCatalog, blocks: readonly ToneBlock[]): readonly MbChainBlock[] {
  checkLength(blocks.length);
  // Every block is checked, and every error comes back at once, so one resend can fix them all.
  const errors: string[] = [];
  const planned = blocks.flatMap((b, i) => {
    try {
      return [newBlock(catalog, b)];
    } catch (error) {
      errors.push(`block ${i + 1}: ${messageOf(error)}`);
      return [];
    }
  });
  if (errors.length > 0) throw new Error(blocks.length === 1 ? errors[0]!.replace(/^block 1: /, '') : changesFailed(errors, blocks.length).replace(/changes/g, 'blocks'));
  return planned;
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** A block by its 1-based chain position ("2") or its module name ("DRV", when the chain has only one). */
export function findBlock(catalog: MbCatalog, chain: readonly MbChainBlock[], block: string): number {
  const names = chain.map((b, i) => `${i + 1} ${moduleName(catalog, b.moduleIndex)}`).join(', ');
  const ref = String(block).trim();
  if (/^\d+$/.test(ref) && Number(ref) >= 1 && Number(ref) <= chain.length) return Number(ref) - 1;
  const byModule = chain.flatMap((b, i) => (same(moduleName(catalog, b.moduleIndex), ref) ? [i] : []));
  if (byModule.length > 1) throw new Error(`The chain has ${byModule.length} ${ref.toUpperCase()} blocks: name one by position. Chain: ${names}`);
  if (byModule.length === 0) throw new Error(`No block "${ref}". Chain: ${names}`);
  return byModule[0]!;
}

export function knownModel(catalog: MbCatalog, b: MbChainBlock, position: number): MbModel {
  const model = modelOf(catalog, b);
  if (!model) throw new Error(`Block ${position + 1} holds an unknown model (fxid 0x${b.fxid.toString(16).padStart(8, '0')}): its parameters cannot be named.`);
  return model;
}

const replaced = <T>(list: readonly T[], at: number, item: T) => list.map((x, i) => (i === at ? item : x));
const moved = <T>(list: readonly T[], from: number, to: number) => {
  const rest = list.filter((_, i) => i !== from);
  return [...rest.slice(0, to), list[from]!, ...rest.slice(to)];
};

/**
 * What each kind of change has to carry. The tool's schema is one object with every field optional
 * (its description says which go with which kind), so a missing one is refused here, by name.
 */
const NEEDS: Readonly<Record<ChainChange['kind'], readonly string[]>> = {
  parameter: ['block', 'parameter', 'value'],
  block: ['block', 'on'],
  model: ['block', 'model'],
  add: ['module', 'model'],
  remove: ['block'],
  move: ['block', 'position'],
};

function applyChange(catalog: MbCatalog, chain: readonly MbChainBlock[], c: ChainChange): readonly MbChainBlock[] {
  const given = c as unknown as Record<string, unknown>;
  const missing = (NEEDS[c?.kind] ?? []).filter((field) => given[field] === undefined || given[field] === null);
  if (missing.length > 0) throw new Error(`kind ${c.kind} needs ${missing.join(', ')}`);
  switch (c.kind) {
    case 'parameter': {
      const at = findBlock(catalog, chain, c.block);
      const b = chain[at]!;
      return replaced(chain, at, { ...b, values: [...applyParam(knownModel(catalog, b, at), b.values, c.parameter, c.value)] });
    }
    case 'block': {
      const at = findBlock(catalog, chain, c.block);
      // Not Boolean(c.on): "off" or "false" in text would turn the block on.
      if (typeof c.on !== 'boolean') throw new Error('on must be true or false');
      return replaced(chain, at, { ...chain[at]!, on: c.on });
    }
    case 'model': {
      const at = findBlock(catalog, chain, c.block);
      const b = chain[at]!;
      return replaced(chain, at, { ...newBlock(catalog, { module: moduleName(catalog, b.moduleIndex), model: c.model }), on: b.on });
    }
    case 'add': {
      if (chain.length >= MB_SLOTS) throw new Error(`The chain is full (${MB_SLOTS} blocks): remove one first.`);
      const at = c.position === undefined ? chain.length : Math.min(Math.max(Math.trunc(c.position) - 1, 0), chain.length);
      return [...chain.slice(0, at), newBlock(catalog, c), ...chain.slice(at)];
    }
    case 'remove': {
      if (chain.length <= 1) throw new Error('The chain needs at least one block.');
      const at = findBlock(catalog, chain, c.block);
      return chain.filter((_, i) => i !== at);
    }
    case 'move': {
      const at = findBlock(catalog, chain, c.block);
      if (!Number.isInteger(c.position) || c.position < 1 || c.position > chain.length) throw new Error(`position must be 1..${chain.length}, got ${c.position}`);
      return moved(chain, at, c.position - 1);
    }
    default:
      throw new Error('kind must be parameter, block, model, add, remove or move');
  }
}

/** Small edits applied in order (each names blocks as the chain is after the edits before it). */
export function editChain(catalog: MbCatalog, chain: readonly MbChainBlock[], changes: readonly ChainChange[]): readonly MbChainBlock[] {
  if (!Array.isArray(changes) || changes.length === 0) throw new Error('changes must be a non-empty list');
  // A bad change is skipped so the ones after it are checked too; nothing is sent unless all are good.
  const errors: string[] = [];
  const edited = changes.reduce((acc, c, i) => {
    try {
      return applyChange(catalog, acc, c);
    } catch (error) {
      errors.push(`change ${i + 1}: ${messageOf(error)}`);
      return acc;
    }
  }, chain);
  if (errors.length > 0) throw new Error(changesFailed(errors, changes.length));
  return edited;
}

const key = (b: Pick<MbChainBlock, 'moduleIndex' | 'fxid'>) => `${b.moduleIndex}:${b.fxid}`;

/** A block as a chain edit leaves it: the same block, or a fresh one (the unit loaded the model's defaults). */
interface Simulated {
  readonly key: string;
  readonly from: MbChainBlock | null;
}

type Structural = Exclude<MbOp, { kind: 'param' | 'on' }>;

function simulate(chain: readonly Simulated[], op: Structural): readonly Simulated[] {
  switch (op.kind) {
    case 'model':
      return replaced(chain, op.position, { key: key(op), from: null });
    case 'add':
      return [...chain.slice(0, op.position), { key: key(op), from: null }, ...chain.slice(op.position)];
    case 'remove':
      return chain.filter((_, i) => i !== op.position);
    case 'move':
      return moved(chain, op.from, op.to);
  }
}

/** The single chain edits that could lead from a chain of `n` blocks to `target`. */
function candidates(n: number, target: readonly MbChainBlock[]): Structural[] {
  const out: Structural[] = [];
  const positions = (count: number) => Array.from({ length: count }, (_, i) => i);
  if (target.length === n) {
    for (const i of positions(n)) out.push({ kind: 'model', position: i, moduleIndex: target[i]!.moduleIndex, fxid: target[i]!.fxid });
    for (const from of positions(n)) for (const to of positions(n)) if (from !== to) out.push({ kind: 'move', from, to });
  }
  if (target.length === n + 1) for (const i of positions(n + 1)) out.push({ kind: 'add', position: i, moduleIndex: target[i]!.moduleIndex, fxid: target[i]!.fxid });
  if (target.length === n - 1) for (const i of positions(n)) out.push({ kind: 'remove', position: i });
  return out;
}

/** The values and on/off to write once the chain has `target`'s blocks: all of them for a fresh block. */
function blockWrites(catalog: MbCatalog, sim: readonly Simulated[], target: readonly MbChainBlock[]): MbOp[] {
  return target.flatMap((to, position): MbOp[] => {
    const from = sim[position]?.from ?? null;
    // ponytail: a model the catalog does not know gets no value writes (its widget IDs are unknown).
    const model = modelOf(catalog, to)?.params ?? [];
    // A sync switch goes before the value it controls, and a value whose switch changes is written
    // even when it did not: the unit resets it (1/4 on, the default off) when the switch turns.
    const switches = new Set(model.flatMap((p) => (p.syncId === undefined ? [] : [p.syncId])));
    const flipped = (p: (typeof model)[number]) => p.syncId !== undefined && from !== null && from.values[p.syncId]! >= 0.5 !== to.values[p.syncId]! >= 0.5;
    const ids = [...model]
      .sort((a, b) => Number(switches.has(b.id)) - Number(switches.has(a.id)))
      .filter((p) => !from || from.values[p.id] !== to.values[p.id] || flipped(p))
      .map((p) => p.id);
    const params = ids.map((id): MbOp => ({ kind: 'param', position, id, value: to.values[id]! }));
    return !from || from.on !== to.on ? [...params, { kind: 'on', position, on: to.on }] : params;
  });
}

/**
 * The writes that turn `current` into `target`: values and switches alone when the chain is the
 * same; one add, remove, move or model change when that is the difference; else the chain is
 * rebuilt from its first differing block (removed from the end, then added in order).
 */
export function transition(catalog: MbCatalog, current: readonly MbChainBlock[], target: readonly MbChainBlock[]): readonly MbOp[] {
  const start: readonly Simulated[] = current.map((b) => ({ key: key(b), from: b }));
  const wanted = target.map(key).join(' ');
  const matches = (sim: readonly Simulated[]) => sim.map((s) => s.key).join(' ') === wanted;
  if (matches(start)) return blockWrites(catalog, start, target);
  for (const op of candidates(current.length, target)) {
    const sim = simulate(start, op);
    if (matches(sim)) return [op, ...blockWrites(catalog, sim, target)];
  }
  let first = 0;
  while (first < current.length && first < target.length && start[first]!.key === key(target[first]!)) first++;
  const removes = current.slice(first).map((_, i): Structural => ({ kind: 'remove', position: current.length - 1 - i }));
  const adds = target.slice(first).map((b, i): Structural => ({ kind: 'add', position: first + i, moduleIndex: b.moduleIndex, fxid: b.fxid }));
  const sim = [...removes, ...adds].reduce(simulate, start);
  return [...removes, ...adds, ...blockWrites(catalog, sim, target)];
}
