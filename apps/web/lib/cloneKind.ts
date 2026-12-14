/**
 * What a CLONE capture holds, so the assistant knows whether a cab is already in it: the amp alone,
 * a full rig (amp and cab), a pedal, or unknown. Kept per browser (the unit cannot say), by slot and
 * by the name the slot had when it was set: a renamed or replaced slot falls back to unknown.
 */
import { CLONE_KINDS, type CloneKind } from '@pocket-master/core';

// The kinds and their notes live in core: the MCP server and the desktop AI connection use them too.
export { CLONE_KINDS, type CloneKind, cloneKindFromGear, cloneKindNote } from '@pocket-master/core';

const KEY = 'mb.cloneKinds';

type Stored = Record<string, { readonly name: string; readonly kind: CloneKind }>;

function read(): Stored {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return typeof data === 'object' && data !== null && !Array.isArray(data) ? (data as Stored) : {};
  } catch {
    return {};
  }
}

/** The kind kept for a slot (0-based) holding this name; unknown when none, or the name differs. */
export function loadCloneKind(slot: number, name: string): CloneKind {
  const saved = read()[String(slot)];
  return saved && saved.name === name.trim() && CLONE_KINDS.includes(saved.kind) ? saved.kind : 'unknown';
}

export function saveCloneKind(slot: number, name: string, kind: CloneKind): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...read(), [String(slot)]: { name: name.trim(), kind } }));
  } catch {
    // private window or blocked storage: the choice lasts until the page closes
  }
}

/** The kinds of the 10 slots, as the unit names them now. */
export const cloneKinds = (names: readonly string[]): readonly CloneKind[] => names.map((name, i) => loadCloneKind(i, name));
