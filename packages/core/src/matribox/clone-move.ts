/**
 * Moving or swapping captures between CLONE slots (docs/matribox.md, "Move and swap CLONE slots").
 * A CLONE block selects its capture by slot: module 11, fxid 0x0F00000n = capture n (section 4).
 * The unit cannot send a capture back, so the caller brings each `.clo`; the presets that play a
 * moved capture are rewritten whole to select its new slot, each backed up first and read back.
 * Not checked on the unit yet.
 */
import { mbBackTo } from './backup-all.ts';
import { mbUploadClone } from './clone.ts';
import type { MatriboxLink } from './link.ts';
import { MB_CLONE_SLOTS } from './message.ts';
import { mbPresetBody, mbPresetLabel, parseMbPreset, type MbPreset } from './preset.ts';
import { mbReadLoadedIndex, mbReadSlot, mbStoreSlot } from './slots.ts';
import { mbSelectPreset } from './write.ts';
import type { Progress } from '../backup.ts';

/** The CLONE module's index (models.json). */
export const MB_CLONE_MODULE = 11;
const CLONE_FXID = 0x0f000000;
const SEC4_FXID = 28;

const isCloneBlock = (b: { moduleIndex: number; fxid: number }) => b.moduleIndex === MB_CLONE_MODULE && (b.fxid & 0xffffff00) === CLONE_FXID;

/** The CLONE slots (0-based) the preset's CLONE blocks play, in chain order. */
export const mbClonesUsed = (preset: MbPreset): number[] => preset.chain.filter(isCloneBlock).map((b) => b.fxid & 0xff);

function checkCloneSlot(slot: number): void {
  if (!Number.isInteger(slot) || slot < 0 || slot >= MB_CLONE_SLOTS) throw new RangeError(`clone slot must be 0..${MB_CLONE_SLOTS - 1}, got ${slot}`);
}

/**
 * `preset` with every CLONE block that plays a slot `map` names playing the slot it maps to (one
 * pass: a swap maps both ways); null when no block plays one. Only those fxids change.
 */
export function mbRepointClones(preset: MbPreset, map: ReadonlyMap<number, number>): MbPreset | null {
  for (const [from, to] of map) [from, to].forEach(checkCloneSlot);
  const blocks = preset.chain.filter((b) => isCloneBlock(b) && map.has(b.fxid & 0xff));
  if (blocks.length === 0) return null;
  const sections = preset.sections.map((section) => {
    if (section.id !== 4) return section;
    const body = Uint8Array.from(section.body);
    const view = new DataView(body.buffer);
    for (const b of blocks) view.setUint32(SEC4_FXID + 4 * b.slot, CLONE_FXID | (map.get(b.fxid & 0xff) as number), true);
    return Object.freeze({ ...section, body });
  });
  return Object.freeze({ ...parseMbPreset(mbPresetBody({ ...preset, sections })), number: preset.number });
}

export interface MbCloneMove {
  /** The captures to write, in order: each `.clo` into its slot under its name. */
  readonly uploads: readonly { readonly slot: number; readonly name: string; readonly clo: Uint8Array }[];
  /** Old CLONE slot → new one (a swap names both ways). */
  readonly map: ReadonlyMap<number, number>;
  /** The presets (0..239) whose CLONE blocks play a slot of `map`, found by reading every slot. */
  readonly presets: readonly number[];
}

export interface MbCloneMoveResult {
  readonly written: readonly string[];
  /** Presets (0..239) listed in `move` that no longer played a moved capture when read: left alone. */
  readonly skipped: readonly number[];
  /** Every listed preset (0..239) -> the CLONE slots it plays now (rewritten or left alone). */
  readonly after: ReadonlyMap<number, readonly number[]>;
}

const reason = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * Backs up every preset of `move` (loaded and read, handed to `keep` before anything is written),
 * writes the captures (each checked by the unit's answer and the names read back), then each preset
 * rewritten (mbRepointClones of what was just read; one that no longer plays a moved capture is left
 * alone and reported in `skipped`), loaded, written whole and read back. Stops at the first failure, saying what was written.
 * Then loads the preset that was loaded. Loading slots discards unsaved edits: callers refuse then.
 */
export async function mbMoveClone(
  link: MatriboxLink,
  move: MbCloneMove,
  options: { keep: (backups: ReadonlyMap<number, Uint8Array>) => unknown; onProgress?: (p: Progress) => void },
): Promise<MbCloneMoveResult> {
  move.presets.forEach((i) => mbSelectPreset(i)); // every index checked before anything is sent
  move.uploads.forEach((u) => checkCloneSlot(u.slot));
  for (const [from, to] of move.map) {
    [from, to].forEach(checkCloneSlot);
    if (from === to) throw new RangeError(`CLONE ${from + 1} cannot move to itself`);
  }
  const { onProgress } = options;
  const total = move.presets.length * 2 + move.uploads.length;
  const original = await mbReadLoadedIndex(link);
  const held = new Map<number, Uint8Array>();
  const written: string[] = [];
  const skipped: number[] = [];
  const after = new Map<number, readonly number[]>();
  let failure: Error | null = null;
  let step = '';
  try {
    for (const index of move.presets) {
      step = mbPresetLabel(index);
      onProgress?.({ step: `Backing up ${step}`, done: held.size, total });
      try {
        held.set(index, await mbReadSlot(link, index));
      } catch (error) {
        throw new Error(`Move stopped while backing up ${step}: ${reason(error)}. Nothing was written.`, { cause: error });
      }
    }
    try {
      await options.keep(held);
    } catch (error) {
      throw new Error(`Move stopped: the backups could not be kept (${reason(error)}). Nothing was written.`, { cause: error });
    }
    const write = async (label: string, action: () => Promise<unknown>) => {
      onProgress?.({ step: `Writing ${label}`, done: held.size + written.length, total });
      try {
        await action();
      } catch (error) {
        const done = written.length > 0 ? `Already written: ${written.join(', ')}.` : 'Nothing was written before it.';
        throw new Error(`Move stopped at ${label}: ${reason(error)}. ${done} Every preset that changes was backed up first: restore them from Backups.`, { cause: error });
      }
      written.push(label);
    };
    for (const u of move.uploads) await write(`CLONE ${u.slot + 1}`, () => mbUploadClone(link, u.slot, u.clo, { name: u.name }));
    for (const [index, data] of held) {
      const read = parseMbPreset(data);
      const preset = mbRepointClones(read, move.map);
      if (!preset) {
        skipped.push(index); // changed since it was found: it no longer plays a moved capture
        after.set(index, mbClonesUsed(read));
        continue;
      }
      await write(mbPresetLabel(index), async () => {
        await link.write(mbSelectPreset(index));
        await mbStoreSlot(link, index, preset);
      });
      after.set(index, mbClonesUsed(preset));
    }
    onProgress?.({ step: 'Loading', done: total, total });
  } catch (error) {
    failure = error instanceof Error ? error : new Error(reason(error));
  }
  await mbBackTo(link, original, failure);
  return { written, skipped, after };
}
