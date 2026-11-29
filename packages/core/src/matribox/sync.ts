/**
 * Tempo sync of the Matribox II Pro. With a sync switch on, the value it controls (a delay's Time, a
 * modulation or filter Rate) is no longer ms or a rate: it is a tempo-division index 0..10 (owner's
 * unit, 2026-11-29: Warm Analog, Sync on, screen "1/4T", editor value 6). Table and formulas from
 * zxmarcos/matribox-studio (MIT, sdk/matribox_module.h, docs/firmware/effect-library.md) and
 * zxmarcos/waveod (MIT, src/model/param_format.c); credits in THIRD_PARTY_NOTICES.md.
 */
import type { MbModel, MbParam } from './catalog.ts';

export interface MbSyncDivision {
  readonly name: string;
  /** Length in beats (a quarter note is 1). */
  readonly beats: number;
}

/** The divisions by index, as the unit stores them. */
export const MB_SYNC_DIVISIONS: readonly MbSyncDivision[] = [
  { name: '1/1', beats: 4 },
  { name: '1/2', beats: 2 },
  { name: '1/2D', beats: 3 },
  { name: '1/2T', beats: 4 / 3 },
  { name: '1/4', beats: 1 },
  { name: '1/4D', beats: 1.5 },
  { name: '1/4T', beats: 2 / 3 },
  { name: '1/8', beats: 0.5 },
  { name: '1/8D', beats: 0.75 },
  { name: '1/8T', beats: 1 / 3 },
  { name: '1/16', beats: 0.25 },
];

/** What the unit stores when a sync switch is turned on: 1/4. */
export const MB_SYNC_ON_INDEX = 4;
/** The tempos the unit follows; anything else counts as 120. */
const BPM_MIN = 40;
const BPM_MAX = 300;
const BPM_FALLBACK = 120;

/** The division index a stored value means: rounded and clamped to 0..10 (NaN reads as 0). */
export const mbSyncIndex = (value: number): number => (Number.isFinite(value) ? Math.min(MB_SYNC_DIVISIONS.length - 1, Math.max(0, Math.round(value))) : 0);

/** A division's name for a stored value. */
export const mbSyncName = (value: number): string => (MB_SYNC_DIVISIONS[mbSyncIndex(value)] as MbSyncDivision).name;

/** A division's length in ms at `bpm` (whole ms): a beat is floor(60000 / bpm); a tempo outside 40..300 counts as 120. */
export function mbSyncMs(value: number, bpm: number): number {
  const tempo = Number.isFinite(bpm) && bpm >= BPM_MIN && bpm <= BPM_MAX ? bpm : BPM_FALLBACK;
  return Math.round(Math.floor(60000 / tempo) * (MB_SYNC_DIVISIONS[mbSyncIndex(value)] as MbSyncDivision).beats);
}

/** True when `param`'s sync switch is on (value >= 0.5) in `values`, the block's 15 values by parameter id. */
export const mbIsSynced = (param: Pick<MbParam, 'syncId'>, values: ArrayLike<number>): boolean => param.syncId !== undefined && (values[param.syncId] ?? Number.NaN) >= 0.5;

/**
 * What the unit does to the values a sync switch controls when the switch is turned: on sets 4 (1/4),
 * off sets the catalog default (the ms or rate it held is lost). Mirrors it so the editor shows the
 * unit's value without a read.
 */
export function mbSyncToggleValues(model: Pick<MbModel, 'params'>, switchId: number, on: boolean): readonly { readonly id: number; readonly value: number }[] {
  return model.params.filter((p) => p.syncId === switchId).map((p) => ({ id: p.id, value: on ? MB_SYNC_ON_INDEX : p.defaultValue }));
}

/** The division for a name ("1/4T", case and spaces ignored), as its index; undefined when none. */
export function mbSyncFind(name: string): number | undefined {
  const i = MB_SYNC_DIVISIONS.findIndex((d) => d.name.toLowerCase() === name.trim().toLowerCase());
  return i < 0 ? undefined : i;
}
