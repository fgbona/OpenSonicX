/**
 * Preset files: one edit buffer as JSON, to keep versions or share a sound.
 * The raw dump is stored, so fields the editor does not decode yet are kept too.
 */
import { applyPreset, requireKnownModels, type Pedal } from './backup.ts';
import { decodePreset, type Preset } from './dump.ts';
import type { PocketPedal } from './catalog.ts';
import { fromHex, toHex } from './hex.ts';
import { encodeName } from './slots.ts';
import { hasPrstMagic, readPrst, writePrst, type PrstLayout } from './sonicake-prst.ts';

export interface PresetFile {
  readonly format: 'pocket-master-preset';
  readonly version: 1;
  readonly name: string;
  readonly createdAt: string;
  /** Raw edit-buffer dump payload (reply to 12 41) in hex. */
  readonly payload: string;
  /** Free text, e.g. which record the tone matches and that it was approved by ear. Optional. */
  readonly notes?: string;
  /** A Smart Box preset (its models differ); absent for the Pocket Master, as in every older file. */
  readonly pedal?: 'smart-box';
}

/** `file` marked as a preset of `pedal` (unchanged for the Pocket Master). */
export const forPedal = (file: PresetFile, pedal: PocketPedal): PresetFile => (pedal === 'smart-box' ? { ...file, pedal } : file);

export function presetFile(payload: Uint8Array, name: string, now: () => Date = () => new Date(), notes?: string): PresetFile {
  decodePreset(payload); // never write a file the editor cannot read back
  const file = { format: 'pocket-master-preset', version: 1, name, createdAt: now().toISOString(), payload: toHex(payload).replace(/ /g, '') } as const;
  return notes?.trim() ? { ...file, notes: notes.trim() } : file;
}

/**
 * Parses and checks a preset file of `pedal` (the Pocket Master unless told). Throws a readable
 * error for anything that is not one, a file of the other pedal included.
 */
export function parsePresetFile(text: string, pedal: PocketPedal = 'pocket-master'): PresetFile {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('not a Pocket Master preset file (invalid JSON)');
  }
  const file = data as Partial<PresetFile>;
  const validTime = typeof file?.createdAt === 'string' && !Number.isNaN(Date.parse(file.createdAt));
  if (file?.format !== 'pocket-master-preset' || file.version !== 1 || !validTime) {
    throw new Error('not a Pocket Master preset file');
  }
  if ((file.pedal ?? 'pocket-master') !== pedal) throw new Error(pedal === 'smart-box' ? 'not a Smart Box preset file' : 'not a Pocket Master preset file');
  try {
    if (typeof file.name !== 'string' || typeof file.payload !== 'string') throw new Error('bad fields');
    if (file.name !== '') encodeName(file.name);
    decodePreset(fromHex(file.payload), pedal);
  } catch {
    throw new Error('the preset file is damaged and cannot be read');
  }
  const { format, version, name, createdAt, payload } = file as PresetFile;
  return forPedal({ format, version, name, createdAt, payload, ...(typeof file.notes === 'string' && file.notes ? { notes: file.notes } : {}) }, pedal);
}

/*
 * .prst: the preset file Sonicake's own app exports, 515 bytes (layout and CRC in sonicake-prst.ts). Verified byte
 * for byte on an official export: it has no tail, the dump's own last record ends it.
 */
export const POCKET_MASTER_PRST_LENGTH = 515;
const PM_PRST: PrstLayout = { pedal: 'pocket-master', label: 'Pocket Master', magic: 'Pocket Master'.padEnd(20, '\0'), length: POCKET_MASTER_PRST_LENGTH, header: [], tail: [] };

/** True when `bytes` start with the Pocket Master .prst magic (any size). */
export const isPocketMasterPrst = (bytes: Uint8Array): boolean => hasPrstMagic(PM_PRST, bytes);

/** `payload` (a Pocket Master edit-buffer dump, reply to 12 41) and its name as the .prst the official app opens. */
export const writePocketMasterPrst = (payload: Uint8Array, name: string): Uint8Array<ArrayBuffer> => writePrst(PM_PRST, payload, name);

/** Reads a .prst into a normal preset file. A name the pedal cannot store becomes '' (the sound is kept). */
export function parsePrstFile(bytes: Uint8Array, now: () => Date = () => new Date()): PresetFile {
  const { payload, name } = readPrst(PM_PRST, bytes);
  return presetFile(payload, name, now);
}

/**
 * Turns the pedal's edit buffer into `preset` with live-edit commands and checks it took.
 * Nothing is selected and nothing is saved; the user can save it afterwards.
 */
export async function loadIntoEditBuffer(pedal: Pedal, preset: Preset): Promise<Preset> {
  // Every model code is checked in the connected pedal's own catalog: another pedal's preset is converted first.
  const pedalName = (p: PocketPedal | undefined) => (p === 'smart-box' ? 'Smart Box' : 'Pocket Master');
  if (pedalName(preset.pedal) !== pedalName(pedal.pedal)) throw new Error(`this is a ${pedalName(preset.pedal)} preset; convert it to the ${pedalName(pedal.pedal)} first (Convert preset to…)`);
  requireKnownModels(preset);
  await applyPreset(pedal, preset);
  return decodePreset(await pedal.readEditBuffer());
}
