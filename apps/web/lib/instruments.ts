import { instrumentLine, mergeInstruments, sanitizeInstruments, type Instrument } from '@pocket-master/core';

/**
 * "My instruments": the player's guitars, kept per browser like the rig, and which one the
 * assistant is told about. A storage that throws or is empty gives "none"; nothing here fails.
 */
const LIST_KEY = 'mb.instruments';
const CHOICE_KEY = 'mb.instrument';
export const INSTRUMENTS_CHANGED = 'mb-instruments-changed';

export function loadInstruments(): Instrument[] {
  try {
    return sanitizeInstruments(JSON.parse(localStorage.getItem(LIST_KEY) ?? '[]'));
  } catch {
    return [];
  }
}

export function saveInstruments(list: readonly Instrument[]): void {
  try {
    localStorage.setItem(LIST_KEY, JSON.stringify(list));
  } catch {
    // private window or blocked storage: the list lasts until the page closes
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(INSTRUMENTS_CHANGED));
}

/** What the select shows: a saved instrument's id, or '' (none) when nothing is stored or the id is not a saved instrument. */
export function loadGearChoice(instruments: readonly Instrument[]): string {
  try {
    const stored = localStorage.getItem(CHOICE_KEY);
    return instruments.some((i) => i.id === stored) ? (stored as string) : '';
  } catch {
    return '';
  }
}

export function saveGearChoice(choice: string): void {
  try {
    localStorage.setItem(CHOICE_KEY, choice);
  } catch {
    // private window or blocked storage: the choice lasts until the page closes
  }
}

/** The gear text for the assistant's state: the chosen instrument's line, or ''. */
export function gearFor(instruments: readonly Instrument[], choice: string): string {
  const picked = instruments.find((i) => i.id === choice);
  return picked ? instrumentLine(picked) : '';
}

/** `file` with the saved instruments added (the backup's optional `instruments` field); unchanged when there are none. */
export function withInstruments<T extends object>(file: T): T & { instruments?: readonly Instrument[] } {
  const list = loadInstruments();
  return list.length ? { ...file, instruments: list } : file;
}

/** Merges the instruments a backup file carries into the saved ones (by id); a file without them changes nothing. */
export function restoreInstruments(file: { instruments?: readonly Instrument[] }): void {
  if (!file.instruments?.length) return;
  saveInstruments(mergeInstruments(loadInstruments(), file.instruments));
}
