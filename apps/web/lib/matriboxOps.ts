/**
 * Runs chain-position writes (matriboxPlan.ts) on the unit with the core builders, the ones checked
 * on hardware: set param, on/off, change model, add, move, remove. Set param, on/off and change
 * model name a storage slot, so the loaded preset is read again after every chain edit.
 *
 * applyChain is how a whole chain is sent (Undo, Redo, the assistant): it plans from what the unit
 * holds, never from what the screen shows, and on a failed write puts the unit back as it was. A
 * write the unit applied but did not confirm (the owner's 3 s timeouts) otherwise stayed, and a
 * retried build planned from the stale screen added the whole chain again (12 blocks, 2026-11-26).
 */
import { mbAddBlock, mbChangeModel, mbMoveBlock, mbRemoveBlock, mbSetBlockOn, mbSetParam, type MatriboxLink, type MbCatalog, type MbPreset } from '@pocket-master/core';
import { readLoaded, withBlockOn, withParam } from './matribox.ts';
import { modelOf, moduleName, transition, type MbChainBlock, type MbOp } from './matriboxPlan.ts';

const reasonOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

type ChainOp = Exclude<MbOp, { kind: 'param' | 'on' }>;

function chainFrame(op: ChainOp, slotAt: (position: number) => number): Uint8Array {
  switch (op.kind) {
    case 'model':
      return mbChangeModel(slotAt(op.position), op.moduleIndex, op.fxid);
    case 'add':
      return mbAddBlock(op.position, op.moduleIndex, op.fxid);
    case 'remove':
      return mbRemoveBlock(op.position);
    case 'move':
      return mbMoveBlock(op.from, op.to);
  }
}

/** A block as an error names it: "CAB Marshall 4x12" (the module alone when the catalog does not know the model). */
function blockName(catalog: MbCatalog, b: Pick<MbChainBlock, 'moduleIndex' | 'fxid'>): string {
  const model = modelOf(catalog, b);
  return model ? `${moduleName(catalog, b.moduleIndex)} ${model.name}` : moduleName(catalog, b.moduleIndex);
}

const round = (n: number) => String(Number(n.toFixed(2)));

/**
 * The write `op` in human terms, for an error: "Block 3 (CAB Marshall 4x12), Low Cut = 80". English,
 * the shape i18n.ts translates (WRITE_PATTERN there).
 */
function describeOp(catalog: MbCatalog, preset: MbPreset, op: MbOp): string {
  const at = op.kind === 'move' ? op.from : op.position;
  const held = preset.chain[at];
  const name = op.kind === 'add' || op.kind === 'model' ? blockName(catalog, op) : held ? blockName(catalog, held) : '?';
  const change =
    op.kind === 'param'
      ? `${(held && modelOf(catalog, held)?.params.find((p) => p.id === op.id)?.name) ?? `parameter ${op.id}`} = ${round(op.value)}`
      : op.kind === 'on'
        ? op.on
          ? 'on'
          : 'off'
        : op.kind === 'move'
          ? `move to ${op.to + 1}`
          : op.kind === 'model'
            ? 'model change'
            : op.kind;
  return `Block ${at + 1} (${name}), ${change}`;
}

/** Writes `ops` in order and returns the loaded preset as the unit has it afterwards. A value or switch the unit already has is not sent. */
export async function applyOps(unit: MatriboxLink, catalog: MbCatalog, ops: readonly MbOp[], read?: MbPreset): Promise<MbPreset> {
  let preset = read ?? (await readLoaded(unit)).preset;
  const slotAt = (position: number) => {
    const slot = preset.chain[position]?.slot;
    if (slot === undefined) throw new Error(`Matribox: no block at position ${position + 1} (the chain has ${preset.chain.length})`);
    return slot;
  };
  const send = async (op: MbOp, frame: () => Uint8Array) => {
    try {
      await unit.write(frame());
    } catch (error) {
      throw new Error(`${describeOp(catalog, preset, op)}: ${reasonOf(error)}`);
    }
  };
  for (const op of ops) {
    if (op.kind === 'param') {
      const slot = slotAt(op.position);
      const block = preset.chain[op.position]!;
      if (block.values[op.id] === op.value) continue;
      // The unit takes a parameter's order in its model's list, not its widget ID (core mbSetParam).
      await send(op, () => mbSetParam(slot, modelOf(catalog, block), op.id, op.value));
      preset = withParam(preset, slot, op.id, op.value);
    } else if (op.kind === 'on') {
      const slot = slotAt(op.position);
      if (preset.chain[op.position]!.on === op.on) continue;
      await send(op, () => mbSetBlockOn(slot, op.on));
      preset = withBlockOn(preset, slot, op.on);
    } else {
      await send(op, () => chainFrame(op, slotAt));
      preset = (await readLoaded(unit)).preset;
    }
  }
  // What the unit holds, not what was meant: the screen shows the unit's values.
  return ops.length > 0 ? (await readLoaded(unit)).preset : preset;
}

/** A chain the unit did not take; `preset` is what it holds now (read again), null when it could not be read. */
export class MbApplyError extends Error {
  readonly preset: MbPreset | null;
  constructor(message: string, preset: MbPreset | null) {
    super(message);
    this.preset = preset;
  }
}

const MAX_LEFT_LISTED = 4;
/** A value the unit holds as float32: equal when within this share of the target (or of 1). */
const VALUE_TOLERANCE = 1e-4;

/** What `held` still lacks of `target`, in short names ("CAB model", "AMP Gain"); empty when it took everything. */
export function chainDifferences(catalog: MbCatalog, held: readonly MbChainBlock[], target: readonly MbChainBlock[]): string[] {
  if (held.length !== target.length) return [`chain length (${held.length} instead of ${target.length})`];
  return target.flatMap((to, i): string[] => {
    const at = held[i]!;
    const name = moduleName(catalog, to.moduleIndex);
    if (at.moduleIndex !== to.moduleIndex || at.fxid !== to.fxid) return [`${name} model`];
    const off = at.on === to.on ? [] : [`${name} on/off`];
    // Only the values the catalog names: those are the ones written (matriboxPlan.ts blockWrites).
    const params = (modelOf(catalog, to)?.params ?? []).filter((p) => Math.abs(at.values[p.id]! - to.values[p.id]!) > VALUE_TOLERANCE * Math.max(1, Math.abs(to.values[p.id]!)));
    return [...off, ...params.map((p) => `${name} ${p.name}`)];
  });
}

/**
 * Writes the edits from `from` to `target` and checks what the unit holds afterwards. With Auto CAB
 * on (a global setting, on in the owner's captures), an AMP model change makes the unit put that
 * amp's own cab in the CAB block, over the one the preset names (owner, 2026-12-01: Hot Rod 4x12 in
 * place of US Metal 4x12). So what still differs is written once more from the unit's state (the
 * CAB model again, then its values), and what is left after that is an error naming it.
 */
async function applyChecked(unit: MatriboxLink, catalog: MbCatalog, from: MbPreset, target: readonly MbChainBlock[]): Promise<MbPreset> {
  let held = await applyOps(unit, catalog, transition(catalog, from.chain, target), from);
  if (chainDifferences(catalog, held.chain, target).length > 0) held = await applyOps(unit, catalog, transition(catalog, held.chain, target), held);
  const left = chainDifferences(catalog, held.chain, target);
  if (left.length === 0) return held;
  const listed = left.length > MAX_LEFT_LISTED ? `${left.slice(0, MAX_LEFT_LISTED).join(', ')}, …` : left.join(', ');
  throw new Error(`The Matribox did not take every edit (${listed}).`);
}

/**
 * Turns the loaded preset's chain into `target`, planned from the unit's own state, and checks it
 * took (applyChecked). When a write fails or does not take, the unit is put back to the chain it had
 * (planned again from what it holds then, and checked the same way) and the error says whether that
 * worked; it carries the preset as the unit has it afterwards.
 */
export async function applyChain(unit: MatriboxLink, catalog: MbCatalog, target: readonly MbChainBlock[]): Promise<MbPreset> {
  const before = (await readLoaded(unit)).preset;
  try {
    return await applyChecked(unit, catalog, before, target);
  } catch (error) {
    let now: MbPreset | null = null;
    try {
      now = (await readLoaded(unit)).preset;
      now = await applyChecked(unit, catalog, now, before.chain);
    } catch (rollback) {
      console.error('Matribox: could not put the chain back', rollback);
      // Read again: a rollback that wrote but did not take leaves `now` stale.
      const held = await readLoaded(unit)
        .then((l) => l.preset)
        .catch(() => now);
      throw new MbApplyError(`${reasonOf(error)} The change stopped part way and could not be undone (${reasonOf(rollback)}): the screen shows what the Matribox holds now.`, held);
    }
    throw new MbApplyError(`${reasonOf(error)} Nothing was applied: the Matribox is back as it was.`, now);
  }
}
