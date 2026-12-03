import { decodePreset, fromHex, type BackupFile, type PocketPedal, type SlotBackup } from '@pocket-master/core';

/** The pedal a backup came from; 'unknown' only when neither the file nor its payload tells. */
export type BackupPedal = PocketPedal | 'unknown';

/** Blocks whose model code the pedal's catalog does not know (shown as "0x…"). */
const unknownModels = (payload: Uint8Array, pedal: PocketPedal) => decodePreset(payload, pedal).chain.filter((b) => b.model.startsWith('0x')).length;

/**
 * A slot backup's pedal: its `pedal` field when set (the Smart Box writes it), otherwise read from the
 * payload. Both pedals share the dump format, so the models tell them apart: a dump whose codes only the
 * Smart Box catalog knows is a Smart Box one; a dump the Pocket Master reads as well is a Pocket Master one
 * (an older backup without the field, the core's default). A payload neither can decode is unknown.
 */
export function slotPedal(slot: SlotBackup): BackupPedal {
  if (slot.pedal === 'smart-box') return 'smart-box';
  try {
    const payload = fromHex(slot.payload);
    return unknownModels(payload, 'smart-box') < unknownModels(payload, 'pocket-master') ? 'smart-box' : 'pocket-master';
  } catch {
    return 'unknown';
  }
}

/** A backup file's pedal: the one its slots agree on; slots that disagree (or none) make it unknown. */
export function backupPedal(file: BackupFile): BackupPedal {
  const pedals = new Set(file.slots.map(slotPedal));
  return pedals.size === 1 ? [...pedals][0]! : 'unknown';
}

/**
 * The file with an inferred Smart Box written into its slots, so the restore (which checks `pedal`)
 * takes an older Smart Box backup on a Smart Box; any other file comes back as it was.
 */
export function withInferredPedal(file: BackupFile): BackupFile {
  if (backupPedal(file) !== 'smart-box' || file.slots.every((s) => s.pedal === 'smart-box')) return file;
  return { ...file, slots: file.slots.map((s) => ({ ...s, pedal: 'smart-box' as const })) };
}
