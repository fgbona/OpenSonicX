/**
 * The pedals that speak the Pocket Master's protocol (same frames, link and decoders) and what
 * differs between them: the model catalog, and which writes the editor may send to the unit yet.
 */
import { blockByModule, catalogFor, CLONE_MODULE, findModel, smartBoxCatalog, type Catalog, type PocketPedal } from './catalog.ts';
import { EditCommand, validateChain } from './commands.ts';
import { parseFrame } from './frame.ts';
import { PRESET_COUNT, USER_PRESETS } from './presets.ts';
import { MessageType } from './queries.ts';
import { encodeName, NAME_LENGTH, PresetCommand } from './slots.ts';

/** Why the link refuses a write to a Smart Box that is not on its allowlist (SMART_BOX_WRITES). */
export const SMART_BOX_WRITE_REFUSED = 'Smart Box: this write is still blocked in this test version. Nothing was sent to the pedal.';

/** 10 name bytes exactly as encodeName writes them: 1..10 printable ASCII, no outer spaces, zero padded. */
function isStoredName(bytes: Uint8Array): boolean {
  try {
    const name = String.fromCharCode(...bytes).replace(/\0+$/, '');
    return encodeName(name).every((c, i) => c === bytes[i]);
  } catch {
    return false;
  }
}

function isChain(order: Uint8Array): boolean {
  try {
    validateChain(Array.from(order));
    return true;
  } catch {
    return false;
  }
}

/** A model the Smart Box catalog lists for the module's block, by its exact code. */
function isSmartBoxModel(module: number, code: number): boolean {
  const key = blockByModule(module)?.key;
  return key !== undefined && findModel(key, code, smartBoxCatalog)?.code === code;
}

const CHAIN_END = 9;
const SAVE_PAYLOAD = 2 + 4 + NAME_LENGTH + 3;

/**
 * The Smart Box's allowlist (2.0 phases "live edits with readback" and "storing presets"): the
 * only set commands it may receive, each as the Pocket Master editor builds it. Anything not listed
 * (BPM 11 42 02, globals 11 11, EXP/FS 11 16/17, footswitch 11 4D, uploads, renames and clears
 * 11 21..27, factory reset 11 3F, amp-mode switch 11 49 module 9, the tuner CC) is refused.
 * Payload lengths are exact and every value is range-checked, so a malformed frame of an allowed
 * type is refused too; factory slots F01..F50 are never a save or copy destination.
 */
const SMART_BOX_WRITES: Readonly<Record<number, (payload: Uint8Array, view: DataView) => boolean>> = {
  // 11 48 module, alg, f32: a parameter of a block's model.
  [EditCommand.PARAM]: (p, v) => p.length === 14 && v.getUint32(2, true) < CLONE_MODULE && v.getUint32(6, true) < 8,
  // 11 49 module, 0/1: a block on or off (module 9 there is the amp-mode switch: refused).
  [EditCommand.BLOCK_ON]: (p, v) => p.length === 10 && v.getUint32(2, true) < CLONE_MODULE && v.getUint32(6, true) <= 1,
  // 11 47 module, module, code: a swap within the module to a model the Smart Box catalog lists.
  [EditCommand.MODEL]: (p, v) =>
    p.length === 14 && v.getUint32(2, true) < CLONE_MODULE && v.getUint32(2, true) === v.getUint32(6, true) && isSmartBoxModel(v.getUint32(2, true), v.getUint32(10, true)),
  // 11 44 nine modules, 09: the chain order, DRV-AMP-IR-EQ together.
  [EditCommand.CHAIN]: (p) => p.length === 12 && p[11] === CHAIN_END && isChain(p.subarray(2, 11)),
  // 11 42 01 20 01 00 v: the preset volume 0..100 (field 02, the BPM, is refused).
  [PresetCommand.VOLUME]: (p) => p.length === 7 && p[2] === 0x01 && p[3] === 0x20 && p[4] === 0x01 && p[5] === 0x00 && (p[6] ?? 0xff) <= 100,
  // 11 43 index: load a preset slot (P01..P50, F01..F50).
  [PresetCommand.SELECT]: (p, v) => p.length === 6 && v.getUint32(2, true) < PRESET_COUNT,
  // 11 4A index, name[10], 00 00 00: save the edit buffer to a user slot (also how a preset is renamed).
  [PresetCommand.SAVE]: (p, v) => p.length === SAVE_PAYLOAD && v.getUint32(2, true) < USER_PRESETS && isStoredName(p.subarray(6, 6 + NAME_LENGTH)) && p[16] === 0 && p[17] === 0 && p[18] === 0,
  // 11 4B destination u16, source u16: copy a stored preset over another user slot.
  [PresetCommand.COPY]: (p, v) => p.length === 6 && v.getUint16(2, true) < USER_PRESETS && v.getUint16(4, true) < PRESET_COUNT && v.getUint16(2, true) !== v.getUint16(4, true),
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
