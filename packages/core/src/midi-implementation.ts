/**
 * What each pedal does with MIDI from a controller, as typed tables: the Control Changes and
 * Program Changes it acts on, restated in our own words from Sonicake's manuals (never their text),
 * and what a controller button must send for each function. Facts only; nothing here talks to a
 * pedal. Used by the MIDI tab to help set a controller up: at a gig the controller talks to the
 * pedal directly, never through this app.
 *
 * Provenance per entry is the manual page (`page`); `verified` stays false until the owner checks
 * the entry on the unit.
 */
import { MB_CC } from './matribox/cc.ts';
import { MB_PRESET_COUNT, mbPresetLabel } from './matribox/preset.ts';
import type { PedalKind } from './pedals.ts';
import { PRESET_COUNT, presetLabel } from './presets.ts';

export type MidiGroup = 'presets' | 'blocks' | 'volume' | 'expression' | 'tempo' | 'tuner' | 'controls' | 'looper' | 'drums';

/**
 * How the pedal reads the value: `trigger` acts on any value; `switch` reads 0..63 as off and
 * 64..127 as on (or the two `states`); `step` reads 0..63 as one step down and 64..127 as one up;
 * `range` is a continuous value min..max; `select` picks one item of a list by its value.
 */
export type MidiKind = 'trigger' | 'switch' | 'step' | 'range' | 'select';

export interface MidiCcEntry {
  readonly cc: number;
  readonly kind: MidiKind;
  readonly group: MidiGroup;
  /** The function's id; the UI words it (`midi.fn.<fn>`, `{n}` = arg). */
  readonly fn: string;
  /** The block name (NR, FX1…) or the number (block slot, CTRL, knob) the function acts on. */
  readonly arg?: string;
  readonly min: number;
  readonly max: number;
  /** What off / on mean for a switch when it is not plain off / on (`midi.state.<id>`). */
  readonly states?: readonly [string, string];
  /** The manual page the entry was restated from. */
  readonly page: number;
  /** Checked on the owner's unit. */
  readonly verified: boolean;
  /** Why the entry is in doubt (`midi.doubt.<id>`). */
  readonly doubt?: string;
}

export interface MidiProgramChange {
  /** Program values on the wire (0-based). */
  readonly min: number;
  readonly max: number;
  /** The bank select sent before the Program Change, if the pedal has more presets than 128. */
  readonly bankCc: number;
  readonly page: number;
  readonly verified: boolean;
}

export interface MidiImplementation {
  readonly pedal: PedalKind;
  /** The manual the table comes from: its firmware version and the pages of its MIDI list. */
  readonly manual: { readonly firmware: string; readonly pages: string };
  readonly ccs: readonly MidiCcEntry[];
  readonly programChange: MidiProgramChange | null;
  /** How a preset is picked by number. */
  readonly presetSelect: 'cc1' | 'bank-pc';
  readonly presetCount: number;
  /** Messages the pedal sends to a controller: none of the three manuals lists any. */
  readonly sends: null;
}

type Entry = Omit<MidiCcEntry, 'verified' | 'min' | 'max'> & { verified?: boolean; min?: number; max?: number };
const cc = (e: Entry): MidiCcEntry => Object.freeze({ min: 0, max: 127, verified: false, ...e });

/** Verified: owner, M-Vave Chocolate (Bluetooth), 2026-12-02. The CC the controller sent did what the table says.
 * Looper, drums, and the Smart Box's CC 7, 29, 68 and 69: sent from a browser over USB, 2026-12-22 (#421, #423). */
const OWNER_CHECKED = true;

const POCKET_BLOCKS = ['NR', 'FX1', 'DRV', 'AMP', 'IR', 'EQ', 'FX2', 'DLY', 'RVB'] as const;

/**
 * Pocket Master manual (multi-language, firmware V1.3.0), "MIDI LIST", pages 20-21. The manual
 * names no MIDI channel and lists no Program Change; preset select is CC 1. The owner's unit runs
 * firmware V1.3.3; no newer MIDI list was found.
 */
const POCKET_MASTER: readonly MidiCcEntry[] = [
  cc({ cc: 1, kind: 'select', group: 'presets', fn: 'presetSelect', min: 1, max: 100, page: 20 }), // 1..50 P01..P50, 51..100 F01..F50
  cc({ cc: 6, kind: 'range', group: 'volume', fn: 'masterVolume', max: 100, page: 20 }),
  cc({ cc: 7, kind: 'range', group: 'volume', fn: 'presetVolume', max: 100, page: 20 }),
  cc({ cc: 22, kind: 'trigger', group: 'presets', fn: 'bankDown', page: 20 }),
  cc({ cc: 23, kind: 'trigger', group: 'presets', fn: 'bankUp', page: 20 }),
  cc({ cc: 24, kind: 'trigger', group: 'presets', fn: 'presetDown', page: 20, verified: OWNER_CHECKED }),
  cc({ cc: 25, kind: 'trigger', group: 'presets', fn: 'presetUp', page: 20, verified: OWNER_CHECKED }),
  ...POCKET_BLOCKS.map((b, i) => cc({ cc: 43 + i, kind: 'switch', group: 'blocks', fn: 'block', arg: b, page: i < 8 ? 20 : 21, verified: OWNER_CHECKED && [1, 6].includes(i) })),
  cc({ cc: 58, kind: 'switch', group: 'tuner', fn: 'tuner', page: 21 }),
  cc({ cc: 59, kind: 'switch', group: 'looper', fn: 'looper', page: 21, verified: OWNER_CHECKED }),
  cc({ cc: 60, kind: 'trigger', group: 'looper', fn: 'looperRecord', page: 21, verified: OWNER_CHECKED }),
  cc({ cc: 62, kind: 'switch', group: 'looper', fn: 'looperPlay', states: ['stop', 'play'], page: 21, verified: OWNER_CHECKED }),
  cc({ cc: 64, kind: 'trigger', group: 'looper', fn: 'looperDelete', page: 21, verified: OWNER_CHECKED }),
  cc({ cc: 65, kind: 'range', group: 'looper', fn: 'looperRecordVolume', max: 100, page: 21, verified: OWNER_CHECKED }),
  cc({ cc: 66, kind: 'range', group: 'looper', fn: 'looperPlaybackVolume', max: 100, page: 21, verified: OWNER_CHECKED }),
  cc({ cc: 67, kind: 'switch', group: 'looper', fn: 'looperPlacement', states: ['post', 'pre'], page: 21, verified: OWNER_CHECKED }),
  cc({ cc: 92, kind: 'switch', group: 'drums', fn: 'drumMenu', page: 21, verified: OWNER_CHECKED }),
  cc({ cc: 93, kind: 'switch', group: 'drums', fn: 'drumPlay', states: ['stop', 'play'], page: 21, verified: OWNER_CHECKED }),
  cc({ cc: 94, kind: 'select', group: 'drums', fn: 'drumRhythm', max: 9, page: 21, verified: OWNER_CHECKED }),
  cc({ cc: 95, kind: 'range', group: 'drums', fn: 'drumVolume', max: 100, page: 21, verified: OWNER_CHECKED }),
];

/**
 * Smart Box (QME-20) manual, firmware V1.0.1, "MIDI LIST", pages 30-31 (English section). Same
 * as the Pocket Master's list plus footswitch mode, preset BPM (40..260), tap tempo and CTRL 1-2
 * (verified: each presses the unit's FS1 / FS2, which toggles the blocks assigned to it in the preset).
 * The manual lists CC 7 twice (preset volume and EXP); kept once, with the doubt.
 */
const SMART_BOX: readonly MidiCcEntry[] = [
  cc({ cc: 1, kind: 'select', group: 'presets', fn: 'presetSelect', min: 1, max: 100, page: 30 }),
  cc({ cc: 6, kind: 'range', group: 'volume', fn: 'masterVolume', max: 100, page: 30 }),
  cc({ cc: 7, kind: 'range', group: 'volume', fn: 'presetVolume', max: 100, page: 30, verified: OWNER_CHECKED, doubt: 'cc7' }),
  cc({ cc: 22, kind: 'trigger', group: 'presets', fn: 'bankDown', page: 30 }),
  cc({ cc: 23, kind: 'trigger', group: 'presets', fn: 'bankUp', page: 30 }),
  cc({ cc: 24, kind: 'trigger', group: 'presets', fn: 'presetDown', page: 30, verified: OWNER_CHECKED }),
  cc({ cc: 25, kind: 'trigger', group: 'presets', fn: 'presetUp', page: 30, verified: OWNER_CHECKED }),
  cc({ cc: 29, kind: 'switch', group: 'controls', fn: 'footswitchMode', states: ['presetMode', 'stompMode'], page: 30, verified: OWNER_CHECKED }),
  ...POCKET_BLOCKS.map((b, i) => cc({ cc: 43 + i, kind: 'switch', group: 'blocks', fn: 'block', arg: b, page: i < 8 ? 30 : 31, verified: OWNER_CHECKED && [1, 6].includes(i) })),
  cc({ cc: 58, kind: 'switch', group: 'tuner', fn: 'tuner', page: 31, verified: OWNER_CHECKED }),
  cc({ cc: 59, kind: 'switch', group: 'looper', fn: 'looper', page: 31, verified: OWNER_CHECKED }),
  cc({ cc: 60, kind: 'trigger', group: 'looper', fn: 'looperRecord', page: 31, verified: OWNER_CHECKED }),
  cc({ cc: 62, kind: 'switch', group: 'looper', fn: 'looperPlay', states: ['stop', 'play'], page: 31, verified: OWNER_CHECKED }),
  cc({ cc: 64, kind: 'trigger', group: 'looper', fn: 'looperDelete', page: 31, verified: OWNER_CHECKED }),
  cc({ cc: 65, kind: 'range', group: 'looper', fn: 'looperRecordVolume', max: 100, page: 31, verified: OWNER_CHECKED }),
  cc({ cc: 66, kind: 'range', group: 'looper', fn: 'looperPlaybackVolume', max: 100, page: 31, verified: OWNER_CHECKED }),
  cc({ cc: 67, kind: 'switch', group: 'looper', fn: 'looperPlacement', states: ['post', 'pre'], page: 31, verified: OWNER_CHECKED }),
  cc({ cc: 68, kind: 'select', group: 'tempo', fn: 'bpmMsb', max: 2, page: 31, verified: OWNER_CHECKED }), // BPM = 128 × CC68 + CC69, 40..260
  cc({ cc: 69, kind: 'select', group: 'tempo', fn: 'bpmLsb', page: 31, verified: OWNER_CHECKED }),
  cc({ cc: 70, kind: 'trigger', group: 'tempo', fn: 'tapTempo', page: 31, verified: OWNER_CHECKED }),
  cc({ cc: 71, kind: 'trigger', group: 'controls', fn: 'fsPress', arg: '1', page: 31, verified: OWNER_CHECKED }),
  cc({ cc: 72, kind: 'trigger', group: 'controls', fn: 'fsPress', arg: '2', page: 31, verified: OWNER_CHECKED }),
  cc({ cc: 92, kind: 'switch', group: 'drums', fn: 'drumMenu', page: 31, verified: OWNER_CHECKED }),
  cc({ cc: 93, kind: 'switch', group: 'drums', fn: 'drumPlay', states: ['stop', 'play'], page: 31, verified: OWNER_CHECKED }),
  cc({ cc: 94, kind: 'select', group: 'drums', fn: 'drumRhythm', max: 9, page: 31, verified: OWNER_CHECKED }),
  cc({ cc: 95, kind: 'range', group: 'drums', fn: 'drumVolume', max: 100, page: 31, verified: OWNER_CHECKED }),
];

/** Checked from the app over USB on the owner's unit, 2026-11-24 (#205): tuner, tempo, looper, drums. */
const MB_CHECKED = true;

/**
 * Matribox II Pro manual, firmware V1.2.2, "MIDI Control Information List", printed pages 60-63
 * (PDF pages 63-66). The numbers are core's MB_CC (matribox/cc.ts), restated from the same list.
 */
const MATRIBOX: readonly MidiCcEntry[] = [
  cc({ cc: MB_CC.bankMsb, kind: 'select', group: 'presets', fn: 'bankSelect', max: 1, page: 60 }), // 0: 1A..30D, 1: 31A..60D
  cc({ cc: MB_CC.presetVolume, kind: 'range', group: 'volume', fn: 'presetVolume', max: 100, page: 60 }),
  cc({ cc: MB_CC.exp1, kind: 'range', group: 'expression', fn: 'exp1', max: 100, page: 60 }),
  cc({ cc: MB_CC.exp1Mode, kind: 'switch', group: 'expression', fn: 'exp1Mode', states: ['a', 'b'], page: 60 }),
  ...[1, 2, 3].flatMap((n) => [
    cc({ cc: MB_CC.quickKnob1 + (n - 1) * 2, kind: 'range', group: 'controls', fn: 'quickKnob', arg: String(n), max: 100, page: 60 }),
    cc({ cc: MB_CC.quickKnob1 + (n - 1) * 2 + 1, kind: 'step', group: 'controls', fn: 'quickKnobStep', arg: String(n), page: 60 }),
  ]),
  cc({ cc: MB_CC.bankUp, kind: 'trigger', group: 'presets', fn: 'bankUp', page: 60, doubt: 'order' }),
  cc({ cc: MB_CC.bankDown, kind: 'trigger', group: 'presets', fn: 'bankDown', page: 60, doubt: 'order' }),
  cc({ cc: MB_CC.presetUp, kind: 'trigger', group: 'presets', fn: 'presetUp', page: 60, doubt: 'order' }),
  cc({ cc: MB_CC.presetDown, kind: 'trigger', group: 'presets', fn: 'presetDown', page: 60, doubt: 'order' }),
  cc({ cc: 26, kind: 'trigger', group: 'presets', fn: 'bankUpWait', page: 60 }),
  cc({ cc: 27, kind: 'trigger', group: 'presets', fn: 'bankDownWait', page: 60 }),
  cc({ cc: 28, kind: 'trigger', group: 'presets', fn: 'bankWait', page: 60 }),
  cc({ cc: MB_CC.footswitchMode, kind: 'switch', group: 'controls', fn: 'footswitchMode', states: ['presetMode', 'stompMode'], page: 61 }),
  ...Array.from({ length: 12 }, (_, i) => cc({ cc: MB_CC.moduleOn1 + i, kind: 'switch', group: 'blocks', fn: 'blockSlot', arg: String(i + 1), page: i < 9 ? 61 : 62 })),
  cc({ cc: MB_CC.tuner, kind: 'switch', group: 'tuner', fn: 'tuner', page: 62, verified: MB_CHECKED }),
  cc({ cc: MB_CC.looper, kind: 'switch', group: 'looper', fn: 'looper', page: 62, verified: MB_CHECKED }),
  cc({ cc: MB_CC.looperRecord, kind: 'trigger', group: 'looper', fn: 'looperRecord', page: 62, verified: MB_CHECKED }),
  cc({ cc: MB_CC.looperAutoRecord, kind: 'trigger', group: 'looper', fn: 'looperAutoRecord', page: 62, verified: MB_CHECKED }),
  cc({ cc: MB_CC.looperPlay, kind: 'switch', group: 'looper', fn: 'looperPlay', states: ['stop', 'play'], page: 62, verified: MB_CHECKED }),
  cc({ cc: MB_CC.looperUndo, kind: 'trigger', group: 'looper', fn: 'looperUndo', page: 62, verified: MB_CHECKED }),
  cc({ cc: MB_CC.looperDelete, kind: 'trigger', group: 'looper', fn: 'looperDelete', page: 62, verified: MB_CHECKED }),
  cc({ cc: MB_CC.looperRecordVolume, kind: 'range', group: 'looper', fn: 'looperRecordVolume', max: 100, page: 62, verified: MB_CHECKED }),
  cc({ cc: MB_CC.looperPlaybackVolume, kind: 'range', group: 'looper', fn: 'looperPlaybackVolume', max: 100, page: 62, verified: MB_CHECKED }),
  cc({ cc: MB_CC.looperPlacement, kind: 'switch', group: 'looper', fn: 'looperPlacement', states: ['post', 'pre'], page: 62, verified: MB_CHECKED }),
  // BPM = 128 × CC68 + CC69, 40..300. The manual's last example says CC68 = 1 for 256..300; it is 2.
  cc({ cc: MB_CC.bpmMsb, kind: 'select', group: 'tempo', fn: 'bpmMsb', max: 2, page: 62, verified: MB_CHECKED }),
  cc({ cc: MB_CC.bpmLsb, kind: 'select', group: 'tempo', fn: 'bpmLsb', page: 63, verified: MB_CHECKED }),
  cc({ cc: MB_CC.tapTempo, kind: 'trigger', group: 'tempo', fn: 'tapTempo', page: 63, verified: MB_CHECKED }),
  ...[1, 2, 3, 4].map((n) => cc({ cc: MB_CC.ctrl1 + n - 1, kind: 'trigger', group: 'controls', fn: 'ctrl', arg: String(n), page: 63 })),
  cc({ cc: MB_CC.drumMenu, kind: 'switch', group: 'drums', fn: 'drumMenu', page: 63, verified: MB_CHECKED }),
  cc({ cc: MB_CC.drumPlay, kind: 'switch', group: 'drums', fn: 'drumPlay', states: ['stop', 'play'], page: 63, verified: MB_CHECKED }),
  cc({ cc: MB_CC.drumRhythm, kind: 'select', group: 'drums', fn: 'drumRhythm', max: 99, page: 63, verified: MB_CHECKED }),
  cc({ cc: MB_CC.drumVolume, kind: 'range', group: 'drums', fn: 'drumVolume', max: 100, page: 63, verified: MB_CHECKED }),
];

export const MIDI_IMPLEMENTATIONS: Readonly<Record<PedalKind, MidiImplementation>> = Object.freeze({
  'pocket-master': Object.freeze({
    pedal: 'pocket-master',
    manual: Object.freeze({ firmware: 'V1.3.0', pages: '20-21' }),
    ccs: Object.freeze(POCKET_MASTER),
    programChange: null,
    presetSelect: 'cc1',
    presetCount: PRESET_COUNT,
    sends: null,
  }),
  'smart-box': Object.freeze({
    pedal: 'smart-box',
    manual: Object.freeze({ firmware: 'V1.0.1', pages: '30-31' }),
    ccs: Object.freeze(SMART_BOX),
    programChange: null,
    presetSelect: 'cc1',
    presetCount: PRESET_COUNT,
    sends: null,
  }),
  matribox: Object.freeze({
    pedal: 'matribox',
    manual: Object.freeze({ firmware: 'V1.2.2', pages: '60-63' }),
    ccs: Object.freeze(MATRIBOX),
    // CC 0 = 0 for 1A..30D, 1 for 31A..60D, then the program (the manual counts it 1..120).
    programChange: Object.freeze({ min: 0, max: 119, bankCc: MB_CC.bankMsb, page: 60, verified: false }),
    presetSelect: 'bank-pc',
    presetCount: MB_PRESET_COUNT,
    sends: null,
  }),
});

/** A preset's label on this pedal ("P01", "F50", "1A", "60D"). */
export const midiPresetLabel = (impl: MidiImplementation, index: number): string => (impl.pedal === 'matribox' ? mbPresetLabel(index) : presetLabel(index));

// ── Controller setup ─────────────────────────────────────────────────────────────────────────

export type MidiMessage = { readonly type: 'cc'; readonly cc: number; readonly value: number } | { readonly type: 'pc'; readonly program: number };

/** A function a controller button can run on this pedal: a trigger, a switch, a step, or going to a preset. */
export interface ControllerAction {
  /** `cc:<n>`, `cc:<n>:down|up` for a step, or `preset`. */
  readonly id: string;
  readonly entry: MidiCcEntry | null;
}

/** What to set on a controller button. */
export interface ControllerButton {
  /** `momentary`: every press sends `press`. `toggle`: presses alternate `press` (on) and `release` (off). */
  readonly mode: 'momentary' | 'toggle';
  readonly press: readonly MidiMessage[];
  readonly release: readonly MidiMessage[];
}

const ON = 127;
const OFF = 0;
const BUTTON_KINDS: readonly MidiKind[] = ['trigger', 'switch', 'step'];

/** Every function a button can run on this pedal, in table order, with "go to preset" first. */
export function controllerActions(impl: MidiImplementation): readonly ControllerAction[] {
  const actions: ControllerAction[] = [{ id: 'preset', entry: null }];
  for (const entry of impl.ccs) {
    if (!BUTTON_KINDS.includes(entry.kind)) continue;
    if (entry.kind === 'step') actions.push({ id: `cc:${entry.cc}:down`, entry }, { id: `cc:${entry.cc}:up`, entry });
    else actions.push({ id: `cc:${entry.cc}`, entry });
  }
  return actions;
}

const ccMsg = (n: number, value: number): MidiMessage => ({ type: 'cc', cc: n, value });

/** The messages a preset (0-based index on this pedal) is picked with. */
export function presetMessages(impl: MidiImplementation, index: number): readonly MidiMessage[] {
  if (!Number.isInteger(index) || index < 0 || index >= impl.presetCount) throw new RangeError(`preset index must be 0..${impl.presetCount - 1}, got ${index}`);
  if (impl.presetSelect === 'cc1') return [ccMsg(1, index + 1)];
  const pc = impl.programChange as MidiProgramChange;
  const span = pc.max - pc.min + 1;
  return [ccMsg(pc.bankCc, Math.floor(index / span)), { type: 'pc', program: pc.min + (index % span) }];
}

/** What a button set to `actionId` sends; `preset` is the 0-based preset index for "go to preset". Null for an unknown action. */
export function controllerButton(impl: MidiImplementation, actionId: string, preset = 0): ControllerButton | null {
  if (actionId === 'preset') return { mode: 'momentary', press: presetMessages(impl, preset), release: [] };
  const action = controllerActions(impl).find((a) => a.id === actionId);
  const entry = action?.entry;
  if (!entry) return null;
  if (entry.kind === 'switch') return { mode: 'toggle', press: [ccMsg(entry.cc, ON)], release: [ccMsg(entry.cc, OFF)] };
  const value = entry.kind === 'step' && actionId.endsWith(':down') ? OFF : ON;
  return { mode: 'momentary', press: [ccMsg(entry.cc, value)], release: [] };
}

/** The bytes of a message on a channel 1..16 (for showing them, and to compare with what a controller sends). */
export function midiBytes(channel: number, message: MidiMessage): Uint8Array {
  if (!Number.isInteger(channel) || channel < 1 || channel > 16) throw new RangeError(`MIDI channel must be 1..16, got ${channel}`);
  return message.type === 'cc' ? Uint8Array.of(0xb0 | (channel - 1), message.cc, message.value) : Uint8Array.of(0xc0 | (channel - 1), message.program);
}

// ── Reading what a controller sends ──────────────────────────────────────────────────────────

/** A message from a controller, read against this pedal's table. */
export interface ReadMessage {
  readonly channel: number;
  readonly message: MidiMessage;
  /** The table entry a Control Change hits; null for a CC the pedal does not list. */
  readonly entry: MidiCcEntry | null;
}

/** Reads a Control Change or Program Change; anything else (notes, clock, SysEx) is null. */
export function readControllerMessage(impl: MidiImplementation, bytes: ArrayLike<number>): ReadMessage | null {
  const status = bytes[0] ?? 0;
  const channel = (status & 0x0f) + 1;
  const kind = status >> 4;
  if (kind === 0xb && bytes.length >= 3) {
    const n = bytes[1] as number;
    return { channel, message: ccMsg(n, bytes[2] as number), entry: impl.ccs.find((e) => e.cc === n) ?? null };
  }
  if (kind === 0xc && bytes.length >= 2) return { channel, message: { type: 'pc', program: bytes[1] as number }, entry: null };
  return null;
}
