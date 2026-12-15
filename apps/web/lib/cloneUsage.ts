/**
 * Which presets play which CLONE slot, kept in this browser so the Move/Swap sheet does not read all
 * 240 presets every time. A full scan (the sheet's, or a backup of every preset) fills it and stamps
 * `scannedAt`; every later whole-preset read or write of a stored slot updates its entry. Changes
 * made on the unit or in another editor since are not seen: the move re-reads each listed preset.
 */
import { MB_CLONE_SLOTS, MB_PRESET_COUNT } from '@pocket-master/core';

const KEY = 'mb.cloneUsage';

export interface CloneUsage {
  /** Preset index (0..239) -> sorted CLONE slots (0..9) its CLONE blocks play; absent: none. */
  readonly presets: Readonly<Record<string, readonly number[]>>;
  /** ISO time of the last full scan; null when none was made. */
  readonly scannedAt: string | null;
}

export const EMPTY_USAGE: CloneUsage = { presets: {}, scannedAt: null };

const slotsOf = (clones: readonly number[]): number[] => [...new Set(clones.filter((c) => Number.isInteger(c) && c >= 0 && c < MB_CLONE_SLOTS))].sort((a, b) => a - b);
const validIndex = (i: number) => Number.isInteger(i) && i >= 0 && i < MB_PRESET_COUNT;

/** `usage` with preset `index` now playing `clones` (none: its entry is dropped). */
export function withPreset(usage: CloneUsage, index: number, clones: readonly number[]): CloneUsage {
  if (!validIndex(index)) return usage;
  const { [String(index)]: _old, ...rest } = usage.presets;
  const slots = slotsOf(clones);
  return { ...usage, presets: slots.length > 0 ? { ...rest, [String(index)]: slots } : rest };
}

/** A full scan: exactly `all` (index -> clones), stamped `at`. */
export function fromScan(all: ReadonlyMap<number, readonly number[]>, at: string): CloneUsage {
  return [...all].reduce<CloneUsage>((u, [i, c]) => withPreset(u, i, c), { presets: {}, scannedAt: at });
}

/** The presets (ascending) that play CLONE `slot`. */
export function usersIn(usage: CloneUsage, slot: number): number[] {
  return Object.entries(usage.presets)
    .filter(([, c]) => c.includes(slot))
    .map(([i]) => Number(i))
    .sort((a, b) => a - b);
}

/** Drops what a stored value should not hold (bad keys, slots, a bad date). */
export function sanitize(data: unknown): CloneUsage {
  if (typeof data !== 'object' || data === null) return EMPTY_USAGE;
  const { presets, scannedAt } = data as { presets?: unknown; scannedAt?: unknown };
  const at = typeof scannedAt === 'string' && !Number.isNaN(Date.parse(scannedAt)) ? scannedAt : null;
  if (typeof presets !== 'object' || presets === null || Array.isArray(presets)) return { presets: {}, scannedAt: at };
  const clean = Object.entries(presets).reduce<CloneUsage>(
    (u, [k, v]) =>
      /^\d+$/.test(k) && Array.isArray(v)
        ? withPreset(
            u,
            Number(k),
            v.filter((n): n is number => typeof n === 'number'),
          )
        : u,
    EMPTY_USAGE,
  );
  return { presets: clean.presets, scannedAt: at };
}

export function loadCloneUsage(): CloneUsage {
  try {
    return sanitize(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return EMPTY_USAGE;
  }
}

function store(usage: CloneUsage): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(usage));
  } catch {
    // private window, blocked or full storage: the sheet scans again
  }
}

/** Preset `index` was read or written whole: it plays `clones`. Does nothing before a first full scan (a partial index would look complete). */
export function recordCloneUsage(index: number, clones: readonly number[]): void {
  const usage = loadCloneUsage();
  if (usage.scannedAt !== null) store(withPreset(usage, index, clones));
}

/** Every preset was read: this is now the whole index. */
export function recordCloneScan(all: ReadonlyMap<number, readonly number[]>, at: string = new Date().toISOString()): void {
  store(fromScan(all, at));
}

/** Forgets the index (after a write that failed part-way): the next sheet scans again. */
export function clearCloneUsage(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // nothing kept anyway
  }
}
