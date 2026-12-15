/**
 * The editor's own copy of every capture it writes to a CLONE slot, kept in this browser: the unit
 * cannot send a capture back, and moving one to another slot needs its `.clo` (docs/matribox.md,
 * "Move and swap CLONE slots"). Kept by slot and by the name the slot had when it was written (as
 * the capture types are): a slot renamed or overwritten outside the editor no longer matches, so its
 * copy is not offered. The byte sum and size check the copy itself. About 12 KB each, 10 at most.
 */
const KEY = 'mb.cloneCopies';

/** Where the capture came from on TONE3000, to download it again. */
export interface CloneTone {
  readonly toneId: number;
  readonly modelId?: number;
}

interface Stored {
  readonly name: string;
  readonly size: number;
  readonly sum: number;
  /** base64; absent when the browser would not keep the bytes (the origin is kept anyway). */
  readonly clo?: string;
  readonly tone?: CloneTone;
}

export interface CloneCopy {
  /** The capture, or null when its bytes were not kept (or are damaged). */
  readonly clo: Uint8Array | null;
  readonly tone?: CloneTone;
}

function read(): Record<string, Stored> {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return typeof data === 'object' && data !== null && !Array.isArray(data) ? (data as Record<string, Stored>) : {};
  } catch {
    return {};
  }
}

function write(entries: Record<string, Stored>): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(entries));
    return true;
  } catch {
    return false; // private window, blocked or full storage
  }
}

const sumOf = (bytes: Uint8Array) => bytes.reduce((s, b) => s + b, 0);
const toBase64 = (bytes: Uint8Array) => btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(''));
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

/**
 * Keeps `clo` as CLONE `slot`'s (0-based) capture under `name`; false when the browser would not
 * keep the bytes (the TONE3000 origin is still kept when it fits).
 */
export function saveCloneCopy(slot: number, name: string, clo: Uint8Array, tone?: CloneTone): boolean {
  const meta: Stored = { name: name.trim(), size: clo.length, sum: sumOf(clo), ...(tone ? { tone } : {}) };
  const entries = read();
  if (write({ ...entries, [String(slot)]: { ...meta, clo: toBase64(clo) } })) return true;
  write({ ...entries, [String(slot)]: meta });
  return false;
}

/** The copy kept for CLONE `slot` holding `name` as the unit lists it; null when none matches. */
export function loadCloneCopy(slot: number, name: string): CloneCopy | null {
  const saved = read()[String(slot)];
  if (!saved || saved.name !== name.trim()) return null;
  const tone = typeof saved.tone?.toneId === 'number' ? { tone: saved.tone } : {};
  try {
    const clo = typeof saved.clo === 'string' ? fromBase64(saved.clo) : null;
    return { clo: clo && clo.length === saved.size && sumOf(clo) === saved.sum ? clo : null, ...tone };
  } catch {
    return { clo: null, ...tone };
  }
}

/** A rename in the editor: the copy of CLONE `slot` follows it to the new name (only if it held `from`). */
export function renameCloneCopy(slot: number, from: string, to: string): void {
  const entries = read();
  const saved = entries[String(slot)];
  if (saved && saved.name === from.trim()) write({ ...entries, [String(slot)]: { ...saved, name: to.trim() } });
}
