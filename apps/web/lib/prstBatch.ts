import { parsePrstFile, parseSmartBoxPrst, presetLabel, writePocketMasterPrst, writeSmartBoxPrst, type BackupFile, type PocketPedal, type PresetFile } from '@pocket-master/core';

/** One .prst file read for a batch import. */
export interface PrstEntry {
  readonly fileName: string;
  readonly preset: PresetFile;
}

/** A file of the batch that could not be read: `reason` is the core's English message, for translateError. */
export class PrstFileError extends Error {
  readonly fileName: string;
  readonly reason: string;
  constructor(fileName: string, reason: string) {
    super(`${fileName}: ${reason}`);
    this.fileName = fileName;
    this.reason = reason;
  }
}

/** The official .prst writer of a pedal of the Pocket Master family. */
export const prstWriter = (pedal?: PocketPedal) => (pedal === 'smart-box' ? writeSmartBoxPrst : writePocketMasterPrst);

/** SonicLink-style file name of a user slot: "P31-Creamy OD.prst". */
export const prstFileName = (index: number, name: string) => `${presetLabel(index)}-${(name.trim() || 'preset').replace(/[\\/:*?"<>|]/g, '_')}.prst`;

/** The user slot (0-based) a file named like an export ("P31-...") points to; null when it names none. */
export function slotFromFileName(fileName: string): number | null {
  const match = /^P(\d\d)[-_ ]/i.exec(fileName);
  const slot = match ? Number(match[1]) - 1 : -1;
  return slot >= 0 && slot < 50 ? slot : null;
}

/** Slots picked more than once (unset ones are ignored). */
export const duplicateSlots = (slots: readonly (number | null)[]): number[] => [...new Set(slots.filter((s, i): s is number => s !== null && slots.indexOf(s) !== i))];

/** Reads every file as a .prst of `pedal`; the first one that fails is reported with its name. */
export async function readPrstEntries(files: readonly File[], pedal: PocketPedal = 'pocket-master'): Promise<PrstEntry[]> {
  const out: PrstEntry[] = [];
  for (const file of files) {
    try {
      out.push({ fileName: file.name, preset: (pedal === 'smart-box' ? parseSmartBoxPrst : parsePrstFile)(new Uint8Array(await file.arrayBuffer())) });
    } catch (e) {
      throw new PrstFileError(file.name, e instanceof Error ? e.message : String(e));
    }
  }
  return out;
}

/** The presets to write, as the slot backup the restore flow takes (a name the pedal cannot store falls back to the slot's label). */
export function batchBackup(items: readonly { slot: number; preset: PresetFile }[], pedal: PocketPedal | undefined, now: () => Date = () => new Date()): BackupFile {
  return {
    format: 'pocket-master-backup',
    version: 1,
    kind: 'slot',
    createdAt: now().toISOString(),
    slots: items.map(({ slot, preset }) => ({ index: slot, label: presetLabel(slot), name: preset.name, payload: preset.payload, ...(pedal === 'smart-box' ? { pedal } : {}) })),
  };
}
