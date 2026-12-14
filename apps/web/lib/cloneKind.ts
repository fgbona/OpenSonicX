/**
 * What a CLONE capture holds, so the assistant knows whether a cab is already in it: the amp alone,
 * a full rig (amp and cab), a pedal, or unknown. Kept per browser (the unit cannot say), by slot and
 * by the name the slot had when it was set: a renamed or replaced slot falls back to unknown.
 */
export type CloneKind = 'amp' | 'full-rig' | 'pedal' | 'unknown';

export const CLONE_KINDS: readonly CloneKind[] = ['amp', 'full-rig', 'pedal', 'unknown'];

const KEY = 'mb.cloneKinds';

/** TONE3000's gear for a capture as a kind; anything else (outboard, missing) is unknown. */
export const cloneKindFromGear = (gear: string | undefined): CloneKind => (gear === 'amp' || gear === 'full-rig' || gear === 'pedal' ? gear : 'unknown');

/** What the assistant is told after a filled slot's name; unknown says nothing. */
export const cloneKindNote = (kind: CloneKind | undefined): string => (kind === 'amp' ? 'amp only' : kind === 'full-rig' ? 'full rig: includes a cab' : kind === 'pedal' ? 'pedal' : '');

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
