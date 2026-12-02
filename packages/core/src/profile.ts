/**
 * The pedals that speak the Pocket Master's protocol (same frames, link and decoders) and what
 * differs between them: the model catalog, and which writes the editor may send to the unit yet.
 */
import { catalogFor, CLONE_MODULE, type Catalog, type PocketPedal } from './catalog.ts';
import { EditCommand } from './commands.ts';
import { parseFrame } from './frame.ts';
import { MessageType } from './queries.ts';
import { PresetCommand } from './slots.ts';

/** Why the link refuses a write to a Smart Box that is not on its allowlist (SMART_BOX_WRITES). */
export const SMART_BOX_WRITE_REFUSED = 'Smart Box: this write is still blocked in this test version (only live edits and preset selection are enabled). Nothing was sent to the pedal.';

/**
 * The Smart Box's allowlist (2.0 phase "live edits with readback"): the only set commands it may
 * receive, each as the Pocket Master editor builds it. Anything not listed (save 11 4A, copy 11 4B,
 * chain 11 44, preset volume / BPM 11 42, globals 11 11, EXP/FS 11 16/17, footswitch 11 4D,
 * uploads and clears 11 21..27, factory reset 11 3F, amp-mode switch 11 49 module 9, the tuner CC)
 * is refused. Payload lengths are exact, so a malformed frame of an allowed type is refused too.
 */
const SMART_BOX_WRITES: Readonly<Record<number, (payload: Uint8Array, view: DataView) => boolean>> = {
  // 11 48 module, alg, f32: a parameter of a block's model.
  [EditCommand.PARAM]: (p, v) => p.length === 14 && v.getUint32(2, true) < CLONE_MODULE && v.getUint32(6, true) < 8,
  // 11 49 module, 0/1: a block on or off (module 9 there is the amp-mode switch: refused).
  [EditCommand.BLOCK_ON]: (p, v) => p.length === 10 && v.getUint32(2, true) < CLONE_MODULE && v.getUint32(6, true) <= 1,
  // 11 47 module, module, code: a model swap within the module (never into the clone module).
  [EditCommand.MODEL]: (p, v) => p.length === 14 && v.getUint32(2, true) < CLONE_MODULE && v.getUint32(2, true) === v.getUint32(6, true),
  // 11 43 index: load a preset slot (P01..P50, F01..F50).
  [PresetCommand.SELECT]: (p, v) => p.length === 6 && v.getUint32(2, true) < 100,
};

/** True only for a frame on the Smart Box's allowlist (see SMART_BOX_WRITES). */
export function isSmartBoxWrite(bytes: Uint8Array): boolean {
  try {
    const f = parseFrame(bytes);
    if (!f.crcOk || f.total !== 1 || f.payload[0] !== MessageType.SET) return false;
    const check = SMART_BOX_WRITES[f.payload[1] ?? -1];
    return check?.(f.payload, new DataView(f.payload.buffer, f.payload.byteOffset, f.payload.byteLength)) === true;
  } catch {
    return false;
  }
}

export interface PocketProfile {
  readonly pedal: PocketPedal;
  readonly catalog: Catalog;
  /**
   * The only writes this pedal may receive (read queries always pass), and the reason given for
   * any other; null when every write the link's own guards accept may go out (the Pocket Master).
   */
  readonly writes: { readonly allows: (bytes: Uint8Array) => boolean; readonly refused: string } | null;
}

export const POCKET_PROFILES: Readonly<Record<PocketPedal, PocketProfile>> = {
  'pocket-master': { pedal: 'pocket-master', catalog: catalogFor('pocket-master'), writes: null },
  'smart-box': { pedal: 'smart-box', catalog: catalogFor('smart-box'), writes: { allows: isSmartBoxWrite, refused: SMART_BOX_WRITE_REFUSED } },
};
