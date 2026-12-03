import { comparePresets, type Difference, type Preset } from '@pocket-master/core';

/** What a slot holds today, read for a restore dialog. `edited`: it is the loaded preset and has unsaved edits. */
export interface SlotToday {
  readonly name: string;
  readonly preset: Preset;
  readonly edited: boolean;
}

/** One slot a restore would change: its names and the block differences (the same list the import dialog shows). */
export interface SlotChange {
  readonly index: number;
  readonly label: string;
  readonly from: string;
  readonly to: string;
  readonly differences: readonly Difference[];
}

/** What restoring `backup` into a slot changes, or null when the slot already holds it (name included). */
export function slotChange(index: number, label: string, today: { name: string; preset: Preset }, backup: { name: string; preset: Preset }): SlotChange | null {
  const differences = comparePresets(today.preset, backup.preset);
  if (differences.length === 0 && today.name === backup.name) return null;
  return { index, label, from: today.name, to: backup.name, differences };
}
