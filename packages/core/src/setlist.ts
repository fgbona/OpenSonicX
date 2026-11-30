/**
 * Organize presets (a setlist): plan the slot writes that turn the order the pedal holds into
 * another one, and run them on any pedal through a small adapter (read a slot, write a slot and
 * check it, keep the backups). Nothing here knows a protocol: each pedal brings its adapter
 * (Pocket Master: backup.ts reorderPresets; Matribox: matribox/backup-all.ts mbReorderPresets).
 */
import type { Progress } from './backup.ts';

/** Write what slot `from` held before the reorder into slot `slot`. */
export interface SlotWrite {
  readonly slot: number;
  readonly from: number;
}

/**
 * The writes that turn `current` (one id per slot, each id once) into `desired` (the same ids in
 * another order): only the slots whose content changes, cycle by cycle. A new order is a
 * permutation, so it is made of cycles (a swap is a cycle of two, a move with shift or a rotation a
 * longer one). Each cycle starts by overwriting its first slot, whose old content stays in memory
 * (the runner reads every changed slot first) and is written last, into the slot that takes it:
 * at any moment at most one preset lives only in memory and in the backup, never in an extra slot.
 */
export function planSetlist<T>(current: readonly T[], desired: readonly T[]): SlotWrite[] {
  if (desired.length !== current.length) throw new Error(`the new order has ${desired.length} slots; the pedal has ${current.length}`);
  const at = new Map<T, number>();
  current.forEach((id, i) => {
    if (at.has(id)) throw new Error(`preset ${String(id)} is in two slots; every preset must appear once`);
    at.set(id, i);
  });
  const seen = new Set<T>();
  for (const id of desired) {
    if (!at.has(id)) throw new Error(`preset ${String(id)} is not on the pedal`);
    if (seen.has(id)) throw new Error(`preset ${String(id)} appears twice in the new order`);
    seen.add(id);
  }
  const source = desired.map((id) => at.get(id) as number);
  const planned = new Set<number>();
  const writes: SlotWrite[] = [];
  source.forEach((from, start) => {
    if (from === start || planned.has(start)) return;
    // start ← source[start] ← source[source[start]] … until the cycle comes back to start.
    for (let slot = start; !planned.has(slot); slot = source[slot] as number) {
      planned.add(slot);
      writes.push({ slot, from: source[slot] as number });
    }
  });
  return writes;
}

const checkIndex = (order: readonly unknown[], i: number) => {
  if (!Number.isInteger(i) || i < 0 || i >= order.length) throw new Error(`slot ${i} is outside 0..${order.length - 1}`);
};

/** The order with the entry at `from` moved to `to`, the ones between shifted by one (a drag). */
export function moveSlot<T>(order: readonly T[], from: number, to: number): T[] {
  checkIndex(order, from);
  checkIndex(order, to);
  const rest = order.filter((_, i) => i !== from);
  return [...rest.slice(0, to), order[from] as T, ...rest.slice(to)];
}

/** The order with the entries at `a` and `b` exchanged. */
export function swapSlots<T>(order: readonly T[], a: number, b: number): T[] {
  checkIndex(order, a);
  checkIndex(order, b);
  return order.map((id, i) => (i === a ? (order[b] as T) : i === b ? (order[a] as T) : id));
}

/** What a pedal does for a reorder; `Raw` is a slot's stored content as the pedal reports it. */
export interface SetlistAdapter<Raw> {
  /** The slot as the pedal names it (P03, 17C). */
  readonly label: (slot: number) => string;
  /** Reads what slot `slot` stores. */
  readonly read: (slot: number) => Promise<Raw>;
  /** Throws for content that could not be written back faithfully; runs before anything is written. */
  readonly check?: (raw: Raw, slot: number) => void;
  /** Keeps the backup of every slot that changes (by slot); throws when it could not, and nothing is written. */
  readonly keep: (backups: ReadonlyMap<number, Raw>) => unknown;
  /** Writes `raw` into `slot` and reads it back; throws when the slot does not hold it. */
  readonly write: (slot: number, raw: Raw) => Promise<void>;
}

const reason = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * Runs `writes` (planSetlist): reads every slot that changes, checks and keeps them as backups,
 * then writes one slot at a time, each checked by the adapter; stops at the first failure with
 * the slots already written. Returns the labels written, in order.
 */
export async function applySetlist<Raw>(adapter: SetlistAdapter<Raw>, writes: readonly SlotWrite[], onProgress?: (p: Progress) => void): Promise<{ written: readonly string[] }> {
  const slots = [...new Set(writes.map((w) => w.slot))];
  const total = slots.length + writes.length;
  const held = new Map<number, Raw>();
  for (const slot of slots) {
    onProgress?.({ step: `Backing up ${adapter.label(slot)}`, done: held.size, total });
    try {
      const raw = await adapter.read(slot);
      adapter.check?.(raw, slot);
      held.set(slot, raw);
    } catch (error) {
      throw new Error(`Organize stopped while backing up ${adapter.label(slot)}: ${reason(error)}. Nothing was written.`, { cause: error });
    }
  }
  try {
    await adapter.keep(held);
  } catch (error) {
    throw new Error(`Organize stopped: the backups could not be kept (${reason(error)}). Nothing was written.`, { cause: error });
  }
  const written: string[] = [];
  for (const w of writes) {
    const label = adapter.label(w.slot);
    onProgress?.({ step: `Writing ${label}`, done: slots.length + written.length, total });
    const raw = held.get(w.from);
    try {
      if (raw === undefined) throw new Error(`${adapter.label(w.from)} was not read first`);
      await adapter.write(w.slot, raw);
    } catch (error) {
      const done = written.length > 0 ? `Already written: ${written.join(', ')}.` : 'Nothing was written before it.';
      throw new Error(`Organize stopped at ${label}: ${reason(error)}. ${done} Every slot that changes was backed up first: restore them from Backups.`, { cause: error });
    }
    written.push(label);
  }
  onProgress?.({ step: 'Loading', done: total, total });
  return { written };
}
