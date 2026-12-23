import { buildFrame, parseFrame } from './frame.ts';
import { MessageType, Query } from './queries.ts';
import { PRESET_COUNT, USER_PRESETS } from './presets.ts';

/** Second payload byte of preset operations: they change which preset is loaded or what a slot holds. */
export const PresetCommand = { VOLUME: 0x42, SELECT: 0x43, SAVE: 0x4a, COPY: 0x4b } as const;
const CMD_ACK = 0x08;
export const NAME_LENGTH = 10;
const NAME_RECORD = 20; // u32 slot + char[16]
const SAVE_PAYLOAD = 2 + 4 + NAME_LENGTH + 3;

const u32 = (v: number) => [v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff];

/** Loads a preset: 0..49 user P01..P50, 50..99 factory F01..F50. Discards unsaved edits on the pedal. */
export function selectPreset(index: number): Uint8Array {
  if (!Number.isInteger(index) || index < 0 || index >= PRESET_COUNT) throw new Error(`preset index must be 0..${PRESET_COUNT - 1}`);
  return buildFrame([MessageType.SET, PresetCommand.SELECT, ...u32(index)]);
}

/** Volume of the loaded preset, 0..100. */
export function setPresetVolume(value: number): Uint8Array {
  if (!Number.isInteger(value) || value < 0 || value > 100) throw new Error('preset volume must be 0..100');
  return buildFrame([MessageType.SET, PresetCommand.VOLUME, 0x01, 0x20, 0x01, 0x00, value]);
}

export const BPM_RANGE = { min: 40, max: 260 } as const;

/**
 * The preset's BPM: SonicMaster's `11 42 02 20 01 00 lo hi` (u16, little endian). Firmware V1.3.3
 * of the Pocket Master ignores it (the dump keeps 120 and the modified flag stays clear), so only
 * the Smart Box's allowlist lets it out, and every one is read back from the edit buffer's 0x2002.
 */
export function setPresetBpm(bpm: number): Uint8Array {
  if (!Number.isInteger(bpm) || bpm < BPM_RANGE.min || bpm > BPM_RANGE.max) throw new Error(`BPM must be a whole number ${BPM_RANGE.min}..${BPM_RANGE.max}`);
  return buildFrame([MessageType.SET, PresetCommand.VOLUME, 0x02, 0x20, 0x01, 0x00, bpm & 0xff, bpm >>> 8]);
}

/** 1..10 printable ASCII characters, zero padded to 10 bytes. */
export function encodeName(name: string): number[] {
  if (name.length < 1 || name.length > NAME_LENGTH) throw new Error(`preset names are 1..${NAME_LENGTH} characters`);
  const codes = Array.from(name, (c) => c.charCodeAt(0));
  if (codes.some((c) => c < 0x20 || c > 0x7e)) throw new Error('preset names must be plain ASCII (letters, digits, punctuation)');
  if (name.trim() !== name) throw new Error('preset names cannot start or end with spaces');
  return [...codes, ...new Array<number>(NAME_LENGTH - codes.length).fill(0)];
}

/** Writes the edit buffer to user slot 0..49 (P01..P50) under a name. The pedal answers with an acknowledge. */
export function savePreset(index: number, name: string): Uint8Array {
  if (!Number.isInteger(index) || index < 0 || index >= USER_PRESETS) {
    throw new Error(`only user presets P01..P${USER_PRESETS} can be written`);
  }
  return buildFrame([MessageType.SET, PresetCommand.SAVE, ...u32(index), ...encodeName(name), 0, 0, 0]);
}

const u16 = (v: number) => [v & 0xff, (v >>> 8) & 0xff];

/**
 * Copies stored preset `source` (P01..P50 or F01..F50) over user slot `destination`, without
 * loading either: 11 4B + destination u16 + source u16 (klotznick's guide; checked on the owner's
 * V1.3.3, P42 to P49, 2026-11-22). The pedal acknowledges it like a save.
 */
export function copyPreset(destination: number, source: number): Uint8Array {
  if (!Number.isInteger(destination) || destination < 0 || destination >= USER_PRESETS) throw new Error(`the destination must be a user preset P01..P${USER_PRESETS}`);
  if (!Number.isInteger(source) || source < 0 || source >= PRESET_COUNT || source === destination) throw new Error('the source must be another preset, P01..P50 or F01..F50');
  return buildFrame([MessageType.SET, PresetCommand.COPY, ...u16(destination), ...u16(source)]);
}

/** The tuner on or off: CC 58 on channel 1 (127 on, 0 off). The pedal does not answer or report it. */
export function tunerMessage(on: boolean): Uint8Array {
  return Uint8Array.from([0xb0, 0x3a, on ? 0x7f : 0x00]);
}

/** The Smart Box's live controls sent as Control Changes [cc, value]: tap tempo, a press of FS1 or FS2, and what the footswitches do. */
export const SMART_BOX_CONTROLS = { tap: [70, 127], fs1: [71, 127], fs2: [72, 127], presetMode: [29, 0], stompMode: [29, 127] } as const;
export type SmartBoxControl = keyof typeof SMART_BOX_CONTROLS;

/**
 * A tap or a footswitch press on the Smart Box: CC 70, 71 or 72 at 127 on channel 1 (the manual's MIDI
 * list; each checked on the owner's unit, 2026-12-02). The unit answers with its own notices only: the
 * new BPM, or the blocks it switched. CC 29 sets the footswitch mode (checked 2026-12-22): 0 Preset (they
 * change presets), 127 Stomp (they toggle their blocks); no message with the current mode is known.
 */
export function smartBoxControl(control: SmartBoxControl): Uint8Array {
  return Uint8Array.of(0xb0, ...SMART_BOX_CONTROLS[control]);
}

const SWITCH = [0, 127];
const PRESS = [127];
const upTo = (max: number) => Array.from({ length: max + 1 }, (_, i) => i);

/**
 * The looper and the drum machine of the Pocket Master and the Smart Box, as the manual's Control Changes
 * on channel 1, with the values each takes. Checked on the owner's units (V1.3.3 and V1.0.6, 2026-12-22):
 * the pedal answers none of them and reports no state. Rhythms 0..9 are metronomes, 1/4 to 9/8.
 */
export const POCKET_PRACTICE = {
  looper: { cc: 59, values: SWITCH }, // closed / open
  looperRecord: { cc: 60, values: PRESS }, // while playing: overdub
  looperPlay: { cc: 62, values: SWITCH }, // stop / play
  looperDelete: { cc: 64, values: PRESS },
  looperRecordVolume: { cc: 65, values: upTo(100) },
  looperPlaybackVolume: { cc: 66, values: upTo(100) },
  looperPlacement: { cc: 67, values: SWITCH }, // post / pre
  drumPlay: { cc: 93, values: SWITCH }, // stop / play
  drumRhythm: { cc: 94, values: upTo(9) },
  drumVolume: { cc: 95, values: upTo(100) },
} as const satisfies Record<string, { readonly cc: number; readonly values: readonly number[] }>;
export type PracticeControl = keyof typeof POCKET_PRACTICE;

/** The metronomes rhythms 0..9 play (CC 94). */
export const METRONOMES = ['1/4', '2/4', '3/4', '4/4', '5/4', '6/4', '7/4', '6/8', '7/8', '9/8'] as const;

/** One looper or drum machine message; throws on a value the control does not take. */
export function practiceMessage(control: PracticeControl, value: number): Uint8Array {
  const { cc, values } = POCKET_PRACTICE[control];
  if (!values.includes(value)) throw new RangeError(`${control} does not take ${value}`);
  return Uint8Array.of(0xb0, cc, value);
}

/** True for exactly the messages practiceMessage builds. */
export const isPracticeMessage = (b: Uint8Array): boolean => b.length === 3 && b[0] === 0xb0 && Object.values(POCKET_PRACTICE).some((p) => p.cc === b[1] && p.values.includes(b[2] as number));

/** True only for a well-formed preset selection (0..99), a save to a user slot (0..49) or a copy into one. */
export function isPresetOperation(sysex: Uint8Array): boolean {
  try {
    const f = parseFrame(sysex);
    if (!f.crcOk || f.total !== 1 || f.payload[0] !== MessageType.SET) return false;
    const view = new DataView(f.payload.buffer, f.payload.byteOffset, f.payload.byteLength);
    if (f.payload[1] === PresetCommand.SELECT) return f.payload.length === 6 && view.getUint32(2, true) < PRESET_COUNT;
    if (f.payload[1] === PresetCommand.SAVE) return f.payload.length === SAVE_PAYLOAD && view.getUint32(2, true) < USER_PRESETS;
    if (f.payload[1] === PresetCommand.COPY) {
      if (f.payload.length !== 6) return false;
      const destination = view.getUint16(2, true);
      const source = view.getUint16(4, true);
      return destination < USER_PRESETS && source < PRESET_COUNT && source !== destination;
    }
    return false;
  } catch {
    return false;
  }
}

/** Reply to 12 40: the 100 preset names, index 0..99. */
export function decodePresetNames(payload: Uint8Array): string[] {
  if (payload[0] !== MessageType.GET || payload[1] !== Query.PRESET_NAMES) {
    throw new Error('not a preset-names reply (expected payload 12 40 …)');
  }
  const view = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
  const names = new Array<string>(PRESET_COUNT).fill('');
  for (let o = 2; o + NAME_RECORD <= payload.length; o += NAME_RECORD) {
    const index = view.getUint32(o, true);
    if (index >= PRESET_COUNT) break;
    names[index] = decodeName(payload.subarray(o + 4, o + NAME_RECORD));
  }
  return names;
}

function decodeName(bytes: Uint8Array): string {
  const end = bytes.indexOf(0);
  return Array.from(bytes.subarray(0, end < 0 ? bytes.length : end), (c) => (c >= 0x20 && c <= 0x7e ? String.fromCharCode(c) : '?'))
    .join('')
    .trimEnd();
}

/** Acknowledge `14 08 00` is ok, `14 08 01` is a failure. */
export function decodeAck(payload: Uint8Array): boolean {
  if (payload[0] !== MessageType.ACK || payload[1] !== CMD_ACK || payload.length < 3) {
    throw new Error('not an acknowledge (expected payload 14 08 …)');
  }
  return payload[2] === 0;
}

/** Second byte of the user IR and captured-profile name queries and replies. */
export const SlotNamesQuery = { USER_IRS: 0x20, CAPTURED_PROFILES: 0x24 } as const;
const SLOT_COUNT = 5;
const SLOT_HEADER = 7; // 12 kind, then one flag per slot (V1.3.3: 0 loaded, 1 empty)
const SLOT_RECORD = 16;

export interface SlotName {
  readonly name: string;
  readonly empty: boolean;
}

/** Reply to 12 20 (user IRs) or 12 24 (captured profiles): five slots with a name and an empty flag. */
export function decodeSlotNames(payload: Uint8Array): SlotName[] {
  const kinds: number[] = Object.values(SlotNamesQuery);
  if (payload[0] !== MessageType.GET || !kinds.includes(payload[1] ?? -1) || payload.length < SLOT_HEADER + SLOT_COUNT * SLOT_RECORD) {
    throw new Error('not a slot-names reply (expected payload 12 20 or 12 24 …)');
  }
  return Array.from({ length: SLOT_COUNT }, (_, i) => {
    const at = SLOT_HEADER + i * SLOT_RECORD;
    return { name: decodeName(payload.subarray(at, at + SLOT_RECORD)), empty: payload[2 + i] !== 0 };
  });
}

/** User IR models are coded 0x0A100000 + slot (0..4); returns the slot, or null for factory cabinets. */
export function userIrSlot(code: number): number | null {
  const slot = code - 0x0a100000;
  return slot >= 0 && slot < SLOT_COUNT ? slot : null;
}
