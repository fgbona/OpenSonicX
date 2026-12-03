import { buildFrame, parseFrame } from './frame.ts';
import { MessageType, Query } from './queries.ts';

/**
 * Device-wide settings (not stored in presets): the reply to 12 10, and their writes.
 *
 * Ported from SonicMaster (github.com/skyggedans/SonicMaster, MIT, commit 931a68f):
 * global_settings_decoder.dart and global_setting_writer.dart, which reproduce the official
 * app's captured frames byte for byte. A setting write is `11 11 a0 a1 00 00 <int32 LE>`;
 * the EXP/FS targets are register writes `11 <reg> <sub> <value>`; factory reset is `11 3F`.
 */

export interface GlobalSettings {
  /** Master volume, 0..100. */
  readonly masterVolume: number;
  /**
   * The settings below are null when the reply has no record for them: firmware V1.3.3 reports
   * levels, mode, backlight and boot anti-touch protection, but not re-amp, ECO or the EXP/FS jack type.
   */
  /** Levels in dB, -20..20. */
  readonly inputLevel: number | null;
  readonly fxRecLevel: number | null;
  readonly monitorLevel: number | null;
  readonly btRecLevel: number | null;
  readonly backlight: number | null;
  /** USB recording: 0 dry, 1 wet. V1.3.3 reports it but ignores writes. */
  readonly mode: number | null;
  readonly bootProtection: number | null;
  readonly reamp: number | null;
  readonly eco: number | null;
  /** 0 expression pedal, 1 single footswitch, 2 dual footswitch. */
  readonly expFsType: number | null;
  /**
   * Footswitch targets (FS_TARGETS indexes) from record 08 04, three u16 LE at the byte offsets the
   * `11 16` writes address: `fs` (single FS) at 0, `fs1` / `fs2` (dual FS) at 2 / 4. Null when the reply
   * has no such record (the Pocket Master) or a value is out of range. The EXP pedal target is not decoded.
   */
  readonly fsTargets?: { readonly fs: number; readonly fs1: number; readonly fs2: number } | null;
  /** Firmware version, e.g. "V1.3.3"; null when the reply has no version record. */
  readonly firmware?: string | null;
}

interface SettingSpec {
  readonly address: readonly [number, number];
  readonly min: number;
  readonly max: number;
}

const LEVEL = { min: -20, max: 20 } as const;
const FLAG = { min: 0, max: 1 } as const;

/** Writable settings. Power confirm and battery-only are writable but not in the dump. */
export const GLOBAL_SETTINGS = {
  masterVolume: { address: [0x02, 0x02], min: 0, max: 100 },
  inputLevel: { address: [0x01, 0x03], ...LEVEL },
  fxRecLevel: { address: [0x01, 0x04], ...LEVEL },
  monitorLevel: { address: [0x02, 0x04], ...LEVEL },
  btRecLevel: { address: [0x05, 0x04], ...LEVEL },
  mode: { address: [0x04, 0x04], ...FLAG },
  reamp: { address: [0x06, 0x04], ...FLAG },
  expFsType: { address: [0x01, 0x05], min: 0, max: 2 },
  // 0..100: the unit reports 100 at full brightness (SonicMaster's dialog stops at 10).
  backlight: { address: [0x03, 0x02], min: 0, max: 100 },
  eco: { address: [0x04, 0x02], ...FLAG },
  bootProtection: { address: [0x05, 0x02], ...FLAG },
  battOnly: { address: [0x06, 0x02], ...FLAG },
} as const satisfies Record<string, SettingSpec>;
export type GlobalSetting = keyof typeof GLOBAL_SETTINGS;

/** What an expression pedal can drive (register 0x17), by wire value. */
export const EXP_TARGETS = ['VOL', 'FX1', 'DRV', 'AMP', 'IR', 'FX2', 'DLY', 'RVB'] as const;
/** What an external footswitch can do (register 0x16), by wire value. */
export const FS_TARGETS = ['Preset-', 'Preset+', 'Tap Tempo', 'NR', 'FX1', 'DRV', 'AMP', 'IR', 'EQ', 'FX2', 'DLY', 'RVB', 'CTRL 1', 'CTRL 2', 'Drum', 'REC/Play', 'Loop Stop', 'Tuner'] as const;

const SET_GLOBAL = 0x11;
const FACTORY_RESET = 0x3f;
const EXP_REGISTER = 0x17;
const FS_REGISTER = 0x16;

function checkRange(name: string, value: number, min: number, max: number): void {
  if (!Number.isInteger(value) || value < min || value > max) throw new Error(`${name} must be a whole number ${min}..${max}`);
}

export function setGlobal(setting: GlobalSetting, value: number): Uint8Array {
  const spec: SettingSpec = GLOBAL_SETTINGS[setting];
  checkRange(setting, value, spec.min, spec.max);
  const u = value >>> 0;
  return buildFrame([MessageType.SET, SET_GLOBAL, ...spec.address, 0, 0, u & 0xff, (u >>> 8) & 0xff, (u >>> 16) & 0xff, u >>> 24]);
}

/**
 * Target of the external control. `exp`: the expression pedal; `fs`: a single footswitch;
 * `fs1` / `fs2`: the two functions of a dual footswitch. The footswitch ones read back through
 * `fsTargets` (record 08 04, Smart Box V1.0.6); where the unit keeps the EXP target is not known.
 */
export function setExpFsTarget(slot: 'exp' | 'fs' | 'fs1' | 'fs2', value: number): Uint8Array {
  const targets = slot === 'exp' ? EXP_TARGETS : FS_TARGETS;
  checkRange(`${slot} target`, value, 0, targets.length - 1);
  const [register, sub] = ({ exp: [EXP_REGISTER, 0x01], fs: [FS_REGISTER, 0x00], fs1: [FS_REGISTER, 0x02], fs2: [FS_REGISTER, 0x04] } as const)[slot];
  return buildFrame([MessageType.SET, register, sub, value]);
}

/**
 * What the Smart Box's allowlist lets `11 11` write (firmware V1.0.6, probe 2026-12-01): the records
 * identified there, each with its range. Left out: battery-only (06 02, meaning from SonicMaster only),
 * the firmware record and the records nothing names (02 01, 01 02, 03 04, 08 04, 09 04): those are
 * only ever read, and a per-field write never touches them. Backlight is 0..10: the unit reports 5.
 */
export const SMART_BOX_GLOBAL_LIMITS: { readonly [K in GlobalSetting]?: { readonly min: number; readonly max: number } } = {
  masterVolume: { min: 0, max: 100 },
  inputLevel: LEVEL,
  fxRecLevel: LEVEL,
  monitorLevel: LEVEL,
  btRecLevel: LEVEL,
  mode: FLAG,
  reamp: FLAG,
  expFsType: { min: 0, max: 2 },
  backlight: { min: 0, max: 10 },
  eco: FLAG,
  bootProtection: FLAG,
};

/** The setting and signed value an `11 11` frame writes, or null for another payload or an unknown address. */
export function decodeGlobalWrite(payload: Uint8Array): { readonly setting: GlobalSetting; readonly value: number } | null {
  if (payload[0] !== MessageType.SET || payload[1] !== SET_GLOBAL || payload.length !== SETTING_LENGTH) return null;
  const setting = (Object.keys(GLOBAL_SETTINGS) as GlobalSetting[]).find((k) => GLOBAL_SETTINGS[k].address[0] === payload[2] && GLOBAL_SETTINGS[k].address[1] === payload[3]);
  if (!setting) return null;
  return { setting, value: new DataView(payload.buffer, payload.byteOffset, payload.byteLength).getInt32(6, true) };
}

/**
 * True for a settings or EXP/FS target write the Smart Box may receive: `11 11 a0 a1 00 00 <int32>`
 * for an identified record with its value in range, `11 17 01 v` (v 0..7) or `11 16 00|02|04 v`
 * (v 0..17). Never the factory reset: `11 3F` is not here.
 */
export function isSmartBoxGlobalWrite(payload: Uint8Array): boolean {
  if (payload[0] !== MessageType.SET) return false;
  if (payload[1] === SET_GLOBAL) {
    const write = decodeGlobalWrite(payload);
    const limits = write ? SMART_BOX_GLOBAL_LIMITS[write.setting] : undefined;
    return write !== null && limits !== undefined && payload[4] === 0 && payload[5] === 0 && write.value >= limits.min && write.value <= limits.max;
  }
  if (!isGlobalWrite(payload)) return false;
  return (payload[3] as number) <= (payload[1] === EXP_REGISTER ? EXP_TARGETS : FS_TARGETS).length - 1;
}

const TARGET_LENGTH = 4;
/** The reply record holding the footswitch targets (see GlobalSettings.fsTargets). */
const FS_TARGETS_RECORD = '8:4';

/** True for a footswitch target write, `11 16 <sub> <v>`. */
export function isFsTargetWrite(frame: Uint8Array): boolean {
  const p = parseFrame(frame).payload;
  return p[0] === MessageType.SET && p[1] === FS_REGISTER;
}
const SETTING_LENGTH = 10;

/**
 * True only for a well-formed setting or EXP/FS target write (never the factory reset).
 * These are fire-and-forget like edits; SonicMaster sends them without waiting for a reply.
 */
export function isGlobalWrite(payload: Uint8Array): boolean {
  if (payload[0] !== MessageType.SET) return false;
  if (payload[1] === SET_GLOBAL) return payload.length === SETTING_LENGTH && Object.values(GLOBAL_SETTINGS).some((s) => s.address[0] === payload[2] && s.address[1] === payload[3]);
  if (payload[1] === EXP_REGISTER) return payload.length === TARGET_LENGTH && payload[2] === 0x01;
  if (payload[1] === FS_REGISTER) return payload.length === TARGET_LENGTH && [0x00, 0x02, 0x04].includes(payload[2] as number);
  return false;
}

const hexPair = (key: string) =>
  key
    .split(':')
    .map((n) => Number(n).toString(16).toUpperCase().padStart(2, '0'))
    .join(' ');

/**
 * Checks a re-read settings reply against the one before the writes: every written setting holds
 * its value, and every other record is byte for byte as it was (the unit changed nothing on its own).
 * `notTaken` names the settings that did not take; `changedElsewhere` the records ("08 04") that
 * moved, appeared or vanished without being written. The later write to a setting is the one checked.
 * A footswitch target write (11 16) among `writes` accounts for 08 04 moving; its value is not checked.
 */
export function globalsNotTaken(before: Uint8Array, after: Uint8Array, writes: readonly Uint8Array[]): { readonly notTaken: GlobalSetting[]; readonly changedElsewhere: string[] } {
  const wanted = new Map<string, { setting: GlobalSetting; value: number }>();
  const fsTargetWritten = writes.some((f) => isFsTargetWrite(f));
  for (const frame of writes) {
    const w = decodeGlobalWrite(parseFrame(frame).payload);
    if (w) wanted.set(GLOBAL_SETTINGS[w.setting].address.join(':'), w);
  }
  const was = globalRecords(before) ?? new Map<string, Uint8Array>();
  const now = globalRecords(after) ?? new Map<string, Uint8Array>();
  const notTaken = [...wanted].filter(([key, w]) => now.get(key)?.[0] !== (w.value & 0xff)).map(([, w]) => w.setting);
  const same = (a?: Uint8Array, b?: Uint8Array) => a !== undefined && b !== undefined && a.length === b.length && a.every((x, i) => x === b[i]);
  const changedElsewhere = [...new Set([...was.keys(), ...now.keys()])]
    .filter((key) => !wanted.has(key) && !(fsTargetWritten && key === FS_TARGETS_RECORD) && !same(was.get(key), now.get(key)))
    .map(hexPair);
  return { notTaken, changedElsewhere };
}

/** Restores every setting and preset to factory state; the pedal reboots and drops the link. */
export function factoryReset(): Uint8Array {
  return buildFrame([MessageType.SET, FACTORY_RESET]);
}

/**
 * Decodes the 12 10 reply: after the two command bytes, records of `<a0 a1> <length u16 LE>
 * <value>`, matched to settings by address (levels are signed bytes). SonicMaster reads fixed
 * byte offsets, which on V1.3.3 put the boot anti-touch protection record where re-amp was expected.
 * Null when the reply is not one or has no master volume record.
 */
/** The records of a 12 10 reply by address ("a0:a1"), or null for another reply. */
function globalRecords(payload: Uint8Array): Map<string, Uint8Array> | null {
  if (payload[0] !== MessageType.GET || payload[1] !== Query.GLOBALS) return null;
  const values = new Map<string, Uint8Array>();
  for (let o = 2; o + 4 <= payload.length; ) {
    const length = (payload[o + 2] as number) | ((payload[o + 3] as number) << 8);
    if (o + 4 + length > payload.length) break;
    values.set(`${payload[o]}:${payload[o + 1]}`, payload.subarray(o + 4, o + 4 + length));
    o += 4 + length;
  }
  return values;
}

/** The firmware the editor was tested with; other versions may behave differently. */
export const TESTED_FIRMWARE = 'V1.3.3';

/**
 * Firmware version from record 01 01 of the globals reply, e.g. "V1.3.3" for 03 03 01 01: the
 * parts come last first. Which part the fourth byte is remains unknown with one firmware seen.
 */
export function decodeFirmware(payload: Uint8Array): string | null {
  const v = globalRecords(payload)?.get('1:1');
  return v && v.length >= 3 ? `V${v[2]}.${v[1]}.${v[0]}` : null;
}

function decodeFsTargets(v: Uint8Array | undefined): GlobalSettings['fsTargets'] {
  if (!v || v.length < 6) return null;
  const [fs, fs1, fs2] = [0, 2, 4].map((o) => (v[o] as number) | ((v[o + 1] as number) << 8)) as [number, number, number];
  return [fs, fs1, fs2].every((t) => t < FS_TARGETS.length) ? { fs, fs1, fs2 } : null;
}

export function decodeGlobals(payload: Uint8Array): GlobalSettings | null {
  const values = globalRecords(payload);
  if (!values) return null;
  const raw = (setting: GlobalSetting) => values.get(GLOBAL_SETTINGS[setting].address.join(':'));
  // Values are little-endian; every setting fits its first byte (master volume's record is 4 bytes).
  const byte = (setting: GlobalSetting) => raw(setting)?.[0] ?? null;
  const level = (setting: GlobalSetting) => {
    const b = byte(setting);
    return b === null ? null : (b << 24) >> 24;
  };
  const masterVolume = byte('masterVolume');
  if (masterVolume === null) return null;
  return {
    masterVolume,
    inputLevel: level('inputLevel'),
    fxRecLevel: level('fxRecLevel'),
    monitorLevel: level('monitorLevel'),
    btRecLevel: level('btRecLevel'),
    backlight: byte('backlight'),
    mode: byte('mode'),
    bootProtection: byte('bootProtection'),
    reamp: byte('reamp'),
    eco: byte('eco'),
    expFsType: byte('expFsType'),
    fsTargets: decodeFsTargets(values.get(FS_TARGETS_RECORD)),
    firmware: decodeFirmware(payload),
  };
}
