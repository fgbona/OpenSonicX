import { fromHex, parseMbPreset, type MbPreset } from '@pocket-master/core';
import type { MbBackup } from './matribox.ts';

const KEY = 'pocket-master-editor.matribox-backups.v1';
const KEEP = 20;

/** Adds a backup in front and keeps the newest 20. */
export const keepMbBackup = (list: readonly MbBackup[], backup: MbBackup): MbBackup[] => keepMbBackups(list, [backup]);

/** Adds backups taken together (Organize) in front: all of them stay, even past 20, so none is dropped before it can be restored. */
export const keepMbBackups = (list: readonly MbBackup[], backups: readonly MbBackup[]): MbBackup[] => [...backups, ...list].slice(0, Math.max(KEEP, backups.length));

export function mbBackupFileName(backup: MbBackup): string {
  return `matribox-backup-${backup.label}-${backup.createdAt.replace(/:/g, '-').replace(/\..*$/, '')}.json`;
}

/** Matribox slot backups kept in this browser, newest first; [] when storage is missing or damaged. */
export function loadMbBackups(): MbBackup[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(list) ? list.filter((b): b is MbBackup => typeof b?.label === 'string' && typeof b?.preset === 'string') : [];
  } catch (error) {
    console.error('could not read the stored Matribox backups', error);
    return [];
  }
}

/** Stores the list; false when the browser would not keep it (the caller offers the download). */
export function storeMbBackups(list: readonly MbBackup[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
    return true;
  } catch (error) {
    console.error('could not store the Matribox backup in this browser', error);
    return false;
  }
}

/** The preset a slot backup holds, to write back into a slot. */
export const backupPreset = (backup: MbBackup): MbPreset => parseMbPreset(fromHex(backup.preset));

const sameBackup = (a: MbBackup, b: MbBackup) => a.index === b.index && a.createdAt === b.createdAt;

/** The list without `backup` (a backup is told apart by its slot and its time). */
export const withoutMbBackup = (list: readonly MbBackup[], backup: MbBackup): MbBackup[] => list.filter((b) => !sameBackup(b, backup));
