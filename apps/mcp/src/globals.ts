import { EXP_TARGETS, FS_TARGETS, GLOBAL_SETTINGS, setExpFsTarget, setGlobal, SMART_BOX_GLOBAL_LIMITS, TESTED_FIRMWARE, type GlobalSetting, type GlobalSettings } from '@pocket-master/core';

/**
 * The device-wide settings a Pocket Master (firmware V1.3.3) has. The core also knows Smart Box
 * settings (USB mode, re-amp, ECO, battery only, EXP/FS jack and targets) that this pedal lacks.
 */
export const EDITABLE = ['masterVolume', 'inputLevel', 'fxRecLevel', 'monitorLevel', 'btRecLevel', 'backlight', 'bootProtection'] as const;
export type Editable = (typeof EDITABLE)[number];

/** What set_global_settings takes. */
export type GlobalChanges = Partial<Record<Editable, number>>;

const LABEL: Record<Editable, string> = {
  masterVolume: 'Master volume',
  inputLevel: 'Input level',
  fxRecLevel: 'FX rec level',
  monitorLevel: 'Monitor level',
  btRecLevel: 'BT rec level',
  backlight: 'Backlight',
  bootProtection: 'Boot anti-touch protection',
};

const db = (v: number) => `${v} dB`;
const onOff = (v: number) => (v ? 'on' : 'off');

export function describeGlobals(g: GlobalSettings): string {
  const shown = (label: string, value: number | null, text: (v: number) => string) => (value === null ? null : `${label} ${text(value)}`);
  const levels = [shown('Input', g.inputLevel, db), shown('FX rec', g.fxRecLevel, db), shown('Monitor', g.monitorLevel, db), shown('BT rec', g.btRecLevel, db)].filter((l) => l !== null);
  return [
    g.firmware ? `Firmware ${g.firmware}${g.firmware === TESTED_FIRMWARE ? '' : ` (this server was tested on ${TESTED_FIRMWARE}; other versions may behave differently)`}` : null,
    `Master volume ${g.masterVolume}`,
    levels.length > 0 ? `Levels: ${levels.join(', ')}` : null,
    shown('Backlight', g.backlight, String),
    shown('Boot anti-touch protection', g.bootProtection, onOff),
  ]
    .filter((l) => l !== null)
    .join('\n');
}

function settingText(key: Editable, value: number | null): string {
  if (value === null) return `${LABEL[key]} not reported`;
  return `${LABEL[key]} ${key.endsWith('Level') ? db(value) : key === 'bootProtection' ? onOff(value) : value}`;
}

/** Validates every change, then returns the write commands, a summary and what the same settings hold in a read (`before`); throws before building any on a bad value. */
export function globalWrites(changes: GlobalChanges): { bytes: Uint8Array[]; summary: string[]; before: (now: GlobalSettings) => string[] } {
  const keys = EDITABLE.filter((k) => changes[k] !== undefined);
  if (keys.length === 0) throw new Error('Nothing to change: give at least one setting.');
  const bytes = keys.map((k) => setGlobal(k, changes[k] as number));
  const summary = keys.map((k) => settingText(k, changes[k] as number));
  const before = (now: GlobalSettings) => keys.map((k) => settingText(k, now[k]));
  return { bytes, summary, before };
}

// ── Smart Box ────────────────────────────────────────────────────────────────────────────────

/** The firmware the Smart Box was tested with (docs/smart-box.md). */
const SMART_BOX_FIRMWARE = 'V1.0.6';
export const JACK_TYPES = ['exp', 'single-fs', 'dual-fs'] as const;
export const USB_RECORDING = ['dry', 'wet'] as const;
const JACK_TEXT = ['expression pedal', 'single footswitch', 'dual footswitch'] as const;

type FsTarget = (typeof FS_TARGETS)[number];
/** What smart_box_set_global_settings takes: the settings the web editor has for this pedal, by name. */
export interface SmartBoxGlobalChanges {
  readonly masterVolume?: number;
  readonly inputLevel?: number;
  readonly fxRecLevel?: number;
  readonly monitorLevel?: number;
  readonly btRecLevel?: number;
  readonly backlight?: number;
  readonly bootProtection?: boolean;
  readonly usbRecording?: (typeof USB_RECORDING)[number];
  readonly reamp?: boolean;
  readonly eco?: boolean;
  readonly jack?: (typeof JACK_TYPES)[number];
  readonly expTarget?: (typeof EXP_TARGETS)[number];
  readonly fsTarget?: FsTarget;
  readonly fs1Target?: FsTarget;
  readonly fs2Target?: FsTarget;
}

export function describeSmartBoxGlobals(g: GlobalSettings): string {
  const shown = (label: string, value: number | null, text: (v: number) => string) => (value === null ? null : `${label} ${text(value)}`);
  const levels = [shown('Input', g.inputLevel, db), shown('FX rec', g.fxRecLevel, db), shown('Monitor', g.monitorLevel, db), shown('BT rec', g.btRecLevel, db)].filter((l) => l !== null);
  const fs = g.fsTargets;
  return [
    g.firmware ? `Firmware ${g.firmware}${g.firmware === SMART_BOX_FIRMWARE ? '' : ` (this server was tested on ${SMART_BOX_FIRMWARE}; other versions may behave differently)`}` : null,
    `Master volume ${g.masterVolume}`,
    levels.length > 0 ? `Levels: ${levels.join(', ')}` : null,
    shown('Backlight', g.backlight, String),
    shown('Boot anti-touch protection', g.bootProtection, onOff),
    shown('USB recording', g.mode, (v) => USB_RECORDING[v] ?? String(v)),
    shown('Re-amp', g.reamp, onOff),
    shown('ECO', g.eco, onOff),
    shown('EXP / FS jack:', g.expFsType, (v) => JACK_TEXT[v] ?? String(v)),
    fs ? `Footswitch targets: single FS ${FS_TARGETS[fs.fs]}; dual FS1 ${FS_TARGETS[fs.fs1]}, FS2 ${FS_TARGETS[fs.fs2]}` : null,
    'The unit does not report the EXP target.',
  ]
    .filter((l) => l !== null)
    .join('\n');
}

interface SmartBoxWrite {
  readonly label: string;
  readonly text: string;
  readonly bytes: Uint8Array;
  /** The value the unit reports for it; null where it reports none (the EXP target). */
  readonly held: ((g: GlobalSettings) => number | null | undefined) | null;
  readonly value: number;
}

/** Validates every change against the Smart Box's own limits, then returns the writes; throws before building any on a bad value. */
export function smartBoxGlobalWrites(c: SmartBoxGlobalChanges): readonly SmartBoxWrite[] {
  const setting = (key: Exclude<GlobalSetting, 'battOnly'>, label: string, value: number | undefined, text: (v: number) => string): SmartBoxWrite[] => {
    if (value === undefined) return [];
    const { min, max } = SMART_BOX_GLOBAL_LIMITS[key] ?? GLOBAL_SETTINGS[key];
    if (!Number.isInteger(value) || value < min || value > max) throw new Error(`${label} must be a whole number ${min}..${max} on the Smart Box`);
    return [{ label, text: text(value), bytes: setGlobal(key, value), held: (g) => g[key], value }];
  };
  const target = (slot: 'exp' | 'fs' | 'fs1' | 'fs2', label: string, name: string | undefined): SmartBoxWrite[] => {
    if (name === undefined) return [];
    const value = (slot === 'exp' ? EXP_TARGETS : FS_TARGETS).indexOf(name as never);
    return [{ label, text: name, bytes: setExpFsTarget(slot, value), held: slot === 'exp' ? null : (g) => g.fsTargets?.[slot], value }];
  };
  const flag = (v: boolean | undefined) => (v === undefined ? undefined : Number(v));
  const index = (list: readonly string[], v: string | undefined) => (v === undefined ? undefined : list.indexOf(v));
  const writes = [
    ...setting('masterVolume', 'Master volume', c.masterVolume, String),
    ...setting('inputLevel', 'Input level', c.inputLevel, db),
    ...setting('fxRecLevel', 'FX rec level', c.fxRecLevel, db),
    ...setting('monitorLevel', 'Monitor level', c.monitorLevel, db),
    ...setting('btRecLevel', 'BT rec level', c.btRecLevel, db),
    ...setting('backlight', 'Backlight', c.backlight, String),
    ...setting('bootProtection', 'Boot anti-touch protection', flag(c.bootProtection), onOff),
    ...setting('mode', 'USB recording', index(USB_RECORDING, c.usbRecording), (v) => USB_RECORDING[v]!),
    ...setting('reamp', 'Re-amp', flag(c.reamp), onOff),
    ...setting('eco', 'ECO', flag(c.eco), onOff),
    ...setting('expFsType', 'EXP / FS jack', index(JACK_TYPES, c.jack), (v) => JACK_TEXT[v]!),
    ...target('exp', 'EXP target', c.expTarget),
    ...target('fs', 'Single FS target', c.fsTarget),
    ...target('fs1', 'FS1 target', c.fs1Target),
    ...target('fs2', 'FS2 target', c.fs2Target),
  ];
  if (writes.length === 0) throw new Error('Nothing to change: give at least one setting.');
  return writes;
}
