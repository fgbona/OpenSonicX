/**
 * Where the person plays the pedal: through headphones, a PA or an interface (the sound needs a
 * cabinet, CAB or IR), or into a real amp's FX return (its power amp and speaker are the cabinet).
 * One choice for every pedal, kept per browser; a storage that throws or is empty gives the default.
 */
import type { PlayRig } from '@pocket-master/core';

export type { PlayRig } from '@pocket-master/core';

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
