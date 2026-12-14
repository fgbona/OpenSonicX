/**
 * How the person plays, their gear and what their Matribox CLONE captures hold, for the stdio
 * server. The editor keeps its own per browser, out of reach of this process (which owns the MIDI
 * port while it runs), so a client sets these with set_rig and matribox_set_capture_kind; they are
 * kept in player.json next to the backups. Nothing set: a full rig, no gear, every capture unknown,
 * which refuses nothing (the editor's defaults).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { asPlayRig, CLONE_KINDS, type CloneKind, PLAYER_GEAR_MAX, type PlayRig } from '@pocket-master/core';

/** Said after the rig in get_preset: where the client changes these. */
export const MCP_RIG_SOURCE =
  "Set with set_rig (rig, the player's guitar) and matribox_set_capture_kind; ask the person when it matters and they have not said. Into an amp's FX return the tools refuse a CAB or IR, or a full-rig capture.";

export interface PlayerState {
  readonly rig: PlayRig;
  readonly gear: string;
  /** By 0-based slot: the kind and the name the slot had when it was set (a renamed slot is unknown again). */
  readonly clones: Readonly<Record<string, { readonly name: string; readonly kind: CloneKind }>>;
}

const EMPTY: PlayerState = { rig: 'full', gear: '', clones: {} };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Whatever the file holds, cleaned: a bad or missing field takes its default. */
function sanitize(raw: unknown): PlayerState {
  if (!isRecord(raw)) return EMPTY;
  const clones = Object.fromEntries(
    Object.entries(isRecord(raw.clones) ? raw.clones : {}).flatMap(([slot, v]) =>
      isRecord(v) && typeof v.name === 'string' && CLONE_KINDS.includes(v.kind as CloneKind) ? [[slot, { name: v.name, kind: v.kind as CloneKind }]] : [],
    ),
  );
  return { rig: asPlayRig(raw.rig), gear: typeof raw.gear === 'string' ? raw.gear.slice(0, PLAYER_GEAR_MAX) : '', clones };
}

export class PlayerSettings {
  readonly #file: string | undefined;
  #state: PlayerState;

  /** `file`: where they are kept; none keeps them in memory only (tests). An unreadable file starts from the defaults. */
  constructor(file?: string) {
    this.#file = file;
    let raw: unknown;
    try {
      raw = file ? JSON.parse(readFileSync(file, 'utf8')) : undefined;
    } catch {
      raw = undefined; // no file yet, or not JSON: the defaults
    }
    this.#state = sanitize(raw);
  }

  get rig(): PlayRig {
    return this.#state.rig;
  }

  get gear(): string {
    return this.#state.gear;
  }

  /** The kind set for a slot (0-based) holding this name; unknown when none, or the name differs. */
  cloneKind(slot: number, name: string): CloneKind {
    const saved = this.#state.clones[String(slot)];
    return saved && saved.name === name.trim() ? saved.kind : 'unknown';
  }

  /** The kinds of the 10 slots, as the unit names them now. */
  cloneKinds(names: readonly string[]): CloneKind[] {
    return names.map((name, i) => this.cloneKind(i, name));
  }

  /** Changes the rig and/or the gear (the fields given); '' clears the gear. */
  set(change: { readonly rig?: PlayRig; readonly gear?: string }): void {
    this.#save({ ...this.#state, ...(change.rig ? { rig: change.rig } : {}), ...(change.gear === undefined ? {} : { gear: change.gear.trim().slice(0, PLAYER_GEAR_MAX) }) });
  }

  setCloneKind(slot: number, name: string, kind: CloneKind): void {
    this.#save({ ...this.#state, clones: { ...this.#state.clones, [String(slot)]: { name: name.trim(), kind } } });
  }

  #save(next: PlayerState): void {
    if (this.#file) {
      mkdirSync(dirname(this.#file), { recursive: true });
      writeFileSync(this.#file, `${JSON.stringify(next, null, 2)}\n`);
    }
    this.#state = next; // after the write: a failed write leaves the settings as they were, and the tool says why
  }
}
