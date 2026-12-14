import { instrumentLine, mergeInstruments, sanitizeInstruments, type Instrument } from '@pocket-master/core';

/**
 * "My instruments": the player's guitars, kept per browser like the rig, and which one the
 * assistant is told about. A storage that throws or is empty gives "none"; nothing here fails.
 */
const LIST_KEY = 'mb.instruments';
const CHOICE_KEY = 'mb.instrument';
const TEXT_KEY = 'mb.gear';
export const INSTRUMENTS_CHANGED = 'mb-instruments-changed';

/** The choice that keeps the old free-text "My gear" field. '' is none; anything else is an instrument id. */
export const GEAR_TEXT = '@text';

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

/**
 * What the select shows: an instrument id, GEAR_TEXT or ''. Without a stored choice, a text
 * saved by the old "My gear" field becomes GEAR_TEXT, so it is not lost.
 */
export function loadGearChoice(instruments: readonly Instrument[]): string {
  try {
    const stored = localStorage.getItem(CHOICE_KEY);
    if (stored === null) return (localStorage.getItem(TEXT_KEY) ?? '').trim() ? GEAR_TEXT : '';
    return stored === GEAR_TEXT || instruments.some((i) => i.id === stored) ? stored : '';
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

/** The gear text for the assistant's state: the chosen instrument's line, the typed text, or ''. */
export function gearFor(instruments: readonly Instrument[], choice: string, typed: string): string {
  if (choice === GEAR_TEXT) return typed;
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
