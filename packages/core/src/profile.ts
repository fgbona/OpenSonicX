/**
 * The pedals that speak the Pocket Master's protocol (same frames, link and decoders) and what
 * differs between them: the model catalog, and which writes the editor may send to the unit yet.
 */
import { CLO_UPLOAD_SIZE, crc16Modbus, PROFILE_NAME_LENGTH, UPLOAD_ARRAY_B_TAPS } from './clo/codec.ts';
import { blockByModule, catalogFor, CLONE_MODULE, findCloneModel, findModel, smartBoxCatalog, type Catalog, type PocketPedal } from './catalog.ts';
import { EditCommand, FOOTSWITCH_COMMAND, validateChain } from './commands.ts';
import { parseFrame } from './frame.ts';
import { isSmartBoxGlobalWrite } from './globals.ts';
import { IR_SLOTS, IR_TAPS, UploadDomain } from './ir-upload.ts';
import { PRESET_COUNT, USER_PRESETS } from './presets.ts';
import { MessageType } from './queries.ts';
import { BPM_RANGE, encodeName, isPracticeMessage, NAME_LENGTH, PresetCommand, SMART_BOX_CONTROLS } from './slots.ts';

/** Why the link refuses a write to a Smart Box that is not on its allowlist (SMART_BOX_WRITES). */
export const SMART_BOX_WRITE_REFUSED = 'Smart Box: the editor never sends this write to this pedal. Nothing was sent to the pedal.';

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
  if (module === CLONE_MODULE) return findCloneModel(code)?.code === code;
  const key = blockByModule(module)?.key;
  return key !== undefined && findModel(key, code, smartBoxCatalog)?.code === code;
}

const CHAIN_END = 9;
const GLOBAL_COMMAND = 0x11;
const FS_TARGET_COMMAND = 0x16;
const EXP_TARGET_COMMAND = 0x17;
/** The tuner: CC 58 on channel 1, 127 on, 0 off (tunerMessage). The pedal does not answer or report it. */
const TUNER_CC = [0xb0, 0x3a] as const;

/** The record tag of a preset field write: `11 42 <field> 20 01 00 …`. */
const isPresetField = (p: Uint8Array) => p[3] === 0x20 && p[4] === 0x01 && p[5] === 0x00;
const isTunerMessage = (b: Uint8Array) => b.length === 3 && b[0] === TUNER_CC[0] && b[1] === TUNER_CC[1] && (b[2] === 0x00 || b[2] === 0x7f);
/** Tap tempo, the FS1 / FS2 presses and the footswitch mode (smartBoxControl): these five messages exactly. */
const isControlPress = (b: Uint8Array) => b.length === 3 && b[0] === 0xb0 && Object.values(SMART_BOX_CONTROLS).some(([cc, value]) => cc === b[1] && value === b[2]);
const SAVE_PAYLOAD = 2 + 4 + NAME_LENGTH + 3;

/**
 * The Smart Box's allowlist (2.0.0, final): the only set commands the generic write paths (edit,
 * presetOperation) may send it, each exactly as the Pocket Master editor builds it, plus the tuner's
 * Control Change, the three of tap tempo, FS1 and FS2 (CC 70 to 72) and the looper's and the drum machine's (POCKET_PRACTICE). Payload lengths are exact and every value is range-checked, so a malformed frame of
 * an allowed type is refused too; factory slots F01..F50 are never a save or copy destination.
 *
 * Deliberately absent:
 * - Factory reset 11 3F and the slot clears 11 23 / 11 27: destructive, so they leave the link only
 *   through its dedicated methods (factoryReset, clearSlot), which the editor calls after a typed
 *   confirmation ("RESET", the slot's label). Never through edit, presetOperation or upload.
 * - Firmware update and bootloader messages: they can brick the unit; no path sends them, ever.
 * - Battery-only (11 11 06 02) and the unidentified globals records: their meaning on the Smart Box
 *   is not confirmed (isSmartBoxGlobalWrite).
 * - Any other Control Change or message, and the footswitch for module 9 (the amp-mode switch).
 * Slot uploads and renames (11 21 / 11 22 / 11 25 / 11 26) are chunked and checked by SMART_BOX_UPLOADS.
 */
const SMART_BOX_WRITES: Readonly<Record<number, (payload: Uint8Array, view: DataView) => boolean>> = {
  // 11 48 module, alg, f32: a parameter of a block's model; module 9 holds the knobs of a capture.
  [EditCommand.PARAM]: (p, v) => p.length === 14 && v.getUint32(2, true) <= CLONE_MODULE && v.getUint32(6, true) < 8,
  // 11 49 module, 0/1: a block on or off; module 9 is the amp-mode switch (1 = capture mode), same frame as on the Pocket Master.
  [EditCommand.BLOCK_ON]: (p, v) => p.length === 10 && v.getUint32(2, true) <= CLONE_MODULE && v.getUint32(6, true) <= 1,
  // 11 47 module, module, code: a swap within the module to a model the Smart Box catalog lists; module 9 picks a capture.
  [EditCommand.MODEL]: (p, v) =>
    p.length === 14 && v.getUint32(2, true) <= CLONE_MODULE && v.getUint32(2, true) === v.getUint32(6, true) && isSmartBoxModel(v.getUint32(2, true), v.getUint32(10, true)),
  // 11 44 nine modules, 09: the chain order, DRV-AMP-IR-EQ together.
  [EditCommand.CHAIN]: (p) => p.length === 12 && p[11] === CHAIN_END && isChain(p.subarray(2, 11)),
  // 11 42 01 20 01 00 v: the preset volume 0..100; 11 42 02 20 01 00 lo hi: the preset BPM 40..260.
  [PresetCommand.VOLUME]: (p, v) =>
    isPresetField(p) && (p[2] === 0x01 ? p.length === 7 && (p[6] ?? 0xff) <= 100 : p[2] === 0x02 && p.length === 8 && v.getUint16(6, true) >= BPM_RANGE.min && v.getUint16(6, true) <= BPM_RANGE.max),
  // 11 4D switch module on: a block on FS1 or FS2, module 0..8 (never module 9, the amp-mode switch).
  [FOOTSWITCH_COMMAND]: (p) => p.length === 5 && (p[2] ?? 2) <= 1 && (p[3] ?? CLONE_MODULE) < CLONE_MODULE && (p[4] ?? 2) <= 1,
  // 11 11 a0 a1 00 00 int32: an identified global setting; 11 16 / 11 17: the EXP/FS targets.
  [GLOBAL_COMMAND]: isSmartBoxGlobalWrite,
  [FS_TARGET_COMMAND]: isSmartBoxGlobalWrite,
  [EXP_TARGET_COMMAND]: isSmartBoxGlobalWrite,
  // 11 43 index: load a preset slot (P01..P50, F01..F50).
  [PresetCommand.SELECT]: (p, v) => p.length === 6 && v.getUint32(2, true) < PRESET_COUNT,
  // 11 4A index, name[10], 00 00 00: save the edit buffer to a user slot (also how a preset is renamed).
  [PresetCommand.SAVE]: (p, v) => p.length === SAVE_PAYLOAD && v.getUint32(2, true) < USER_PRESETS && isStoredName(p.subarray(6, 6 + NAME_LENGTH)) && p[16] === 0 && p[17] === 0 && p[18] === 0,
  // 11 4B destination u16, source u16: copy a stored preset over another user slot.
  [PresetCommand.COPY]: (p, v) => p.length === 6 && v.getUint16(2, true) < USER_PRESETS && v.getUint16(4, true) < PRESET_COUNT && v.getUint16(2, true) !== v.getUint16(4, true),
};

/** True only for a frame on the Smart Box's allowlist (see SMART_BOX_WRITES). */
export function isSmartBoxWrite(bytes: Uint8Array): boolean {
  if (isTunerMessage(bytes) || isControlPress(bytes) || isPracticeMessage(bytes)) return true;
  try {
    const f = parseFrame(bytes);
    if (!f.crcOk || f.total !== 1 || f.payload[0] !== MessageType.SET) return false;
    const check = SMART_BOX_WRITES[f.payload[1] ?? -1];
    return check?.(f.payload, new DataView(f.payload.buffer, f.payload.byteOffset, f.payload.byteLength)) === true;
  } catch {
    return false;
  }
}

const INT24_MAX = (1 << 23) - 1;
const CLO_MAGIC = 0x49535456; // 'VTSI'
/** Both slot banks hold 5 slots (12 20 / 12 24 replies, 87 bytes each, on the unit; SonicMaster's name_dump_decoder). */
const isSlot = (b: number | undefined) => b !== undefined && b < IR_SLOTS;
const isZero = (bytes: Uint8Array) => bytes.every((b) => b === 0);
/** A name field: 1..max printable ASCII characters, then zeros to the end of the field. */
function isNameField(field: Uint8Array, max: number): boolean {
  const end = field.indexOf(0) < 0 ? field.length : field.indexOf(0);
  return end >= 1 && end <= max && field.subarray(0, end).every((c) => c >= 0x20 && c <= 0x7e) && isZero(field.subarray(end));
}
/** 512 little-endian int32 samples, each within int24 (what irUploadBlob writes). */
function isIrSamples(bytes: Uint8Array): boolean {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let at = 0; at < bytes.length; at += 4) if (Math.abs(v.getInt32(at, true)) > INT24_MAX) return false;
  return true;
}
/** The upload .clo encodeClo writes for a profile slot: 'VTSI', its size, 512 arrayB taps, a good CRC. */
function isUploadClo(clo: Uint8Array): boolean {
  const v = new DataView(clo.buffer, clo.byteOffset, clo.byteLength);
  return v.getUint32(0, true) === CLO_MAGIC && v.getUint32(4, true) === CLO_UPLOAD_SIZE && v.getUint32(132, true) === UPLOAD_ARRAY_B_TAPS && v.getUint16(8, false) === crc16Modbus(clo.subarray(12));
}

const IR_FLAG = 0x10;
const IR_NAME = 0x0a;
const PROFILE_NAME = 0x0f;
const NAME_AT = 10;
const DATA_AT = NAME_AT + 64;

/**
 * The Smart Box's upload-path allowlist (2.0 phase "IR and capture slots"): the four slot writes as
 * irUploadBlob, irRenameBlob, profileUploadBlob and profileRenameBlob build them (SonicMaster's
 * ir_upload_frame / clo_upload_frame), exact length, every fixed header byte, slot 0..4, name and
 * data checked. The clears 11 23 / 11 27 and the factory reset 11 3F are absent: they go only
 * through the link's clearSlot / factoryReset. Every other command is refused.
 */
const SMART_BOX_UPLOADS: Readonly<Record<number, { readonly domain: UploadDomain; readonly ok: (b: Uint8Array) => boolean }>> = {
  // 11 21 00 00 00 00 slot 00 10 0A name[64] int24[512]: a user IR.
  0x21: {
    domain: UploadDomain.IR,
    ok: (b) =>
      b.length === DATA_AT + IR_TAPS * 4 &&
      isZero(b.subarray(2, 6)) &&
      isSlot(b[6]) &&
      b[7] === 0 &&
      b[8] === IR_FLAG &&
      b[9] === IR_NAME &&
      isNameField(b.subarray(NAME_AT, DATA_AT), IR_NAME) &&
      isIrSamples(b.subarray(DATA_AT)),
  },
  // 11 22 slot 00 10 0A name[16]: rename a user IR.
  0x22: { domain: UploadDomain.IR, ok: (b) => b.length === 22 && isSlot(b[2]) && b[3] === 0 && b[4] === IR_FLAG && b[5] === IR_NAME && isNameField(b.subarray(6), IR_NAME) },
  // 11 25 00 00 00 00 slot 00 00 0F name[64] clo[2696]: a captured profile.
  0x25: {
    domain: UploadDomain.PROFILE,
    ok: (b) =>
      b.length === DATA_AT + CLO_UPLOAD_SIZE &&
      isZero(b.subarray(2, 6)) &&
      isSlot(b[6]) &&
      b[7] === 0 &&
      b[8] === 0 &&
      b[9] === PROFILE_NAME &&
      isNameField(b.subarray(NAME_AT, DATA_AT), PROFILE_NAME_LENGTH) &&
      isUploadClo(b.subarray(DATA_AT)),
  },
  // 11 26 slot 00 00 0F name[16]: rename a captured profile.
  0x26: { domain: UploadDomain.PROFILE, ok: (b) => b.length === 22 && isSlot(b[2]) && b[3] === 0 && b[4] === 0 && b[5] === PROFILE_NAME && isNameField(b.subarray(6), PROFILE_NAME_LENGTH) },
};

/** True only for an IR / capture slot upload or rename blob on the Smart Box's allowlist, in its own domain. */
export function isSmartBoxUpload(blob: Uint8Array, domain: UploadDomain): boolean {
  if (blob[0] !== MessageType.SET) return false;
  const entry = SMART_BOX_UPLOADS[blob[1] ?? -1];
  return entry !== undefined && entry.domain === domain && entry.ok(blob);
}

/** Confirmed on the unit 2026-12-01: FS1 held DRV, AMP and DLY and the unit refused RVB (11 4D 00 08 01). */
export const SMART_BOX_MAX_BLOCKS_PER_FOOTSWITCH = 3;

export interface PocketProfile {
  readonly pedal: PocketPedal;
  /** Most blocks one footswitch may toggle; null where the pedal has no footswitch masks (the Pocket Master). */
  readonly maxBlocksPerFootswitch: number | null;
  readonly catalog: Catalog;
  /**
   * The only writes this pedal may receive (read queries always pass), and the reason given for
   * any other; null when every write the link's own guards accept may go out (the Pocket Master).
   */
  readonly writes: {
    readonly allows: (bytes: Uint8Array) => boolean;
    /** The upload blobs (IR / capture slot writes, sent in chunks) this pedal may receive. */
    readonly uploads: (blob: Uint8Array, domain: UploadDomain) => boolean;
    readonly refused: string;
  } | null;
}

export const POCKET_PROFILES: Readonly<Record<PocketPedal, PocketProfile>> = {
  'pocket-master': { pedal: 'pocket-master', maxBlocksPerFootswitch: null, catalog: catalogFor('pocket-master'), writes: null },
  'smart-box': {
    pedal: 'smart-box',
    maxBlocksPerFootswitch: SMART_BOX_MAX_BLOCKS_PER_FOOTSWITCH,
    catalog: catalogFor('smart-box'),
    writes: { allows: isSmartBoxWrite, uploads: isSmartBoxUpload, refused: SMART_BOX_WRITE_REFUSED },
  },
};
