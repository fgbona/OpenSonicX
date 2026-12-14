/**
 * Where the person plays the pedal: through headphones, a PA or an interface (the sound needs a
 * cabinet, CAB or IR), or into a real amp's FX return (its power amp and speaker are the cabinet).
 * One choice for every pedal, kept per browser; a storage that throws or is empty gives the default.
 */
export type PlayRig = 'full' | 'amp-return';

// Same key the Matribox's choice has always used, so it carries over.
const KEY = 'mb.rig';

export function loadPlayRig(): PlayRig {
  try {
    return localStorage.getItem(KEY) === 'amp-return' ? 'amp-return' : 'full';
  } catch {
    return 'full';
  }
}

export function savePlayRig(rig: PlayRig): void {
  try {
    localStorage.setItem(KEY, rig);
  } catch {
    // private window or blocked storage: the choice lasts until the page closes
  }
}

const GEAR_KEY = 'mb.gear';

/** The "My gear" text (free text, sanitized when it reaches the assistant); empty when storage throws. */
export function loadPlayGear(): string {
  try {
    return localStorage.getItem(GEAR_KEY) ?? '';
  } catch {
    return '';
  }
}

export function savePlayGear(gear: string): void {
  try {
    localStorage.setItem(GEAR_KEY, gear);
  } catch {
    // private window or blocked storage: the text lasts until the page closes
  }
}
