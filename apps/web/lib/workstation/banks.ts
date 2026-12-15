/**
 * Banks of three: a name ending in -CLEAN, -CRUNCH, -RHY or -LEAD has that role, and the save dialogs
 * rename a preset to another role of the same bank ("MTL-RHY" → "MTL-LEAD").
 */
export const ROLES = ['clean', 'crunch', 'rhy', 'lead'] as const;
export type PresetRole = (typeof ROLES)[number];

/** The roles a bank's places hint at, in order (CRUNCH is only ever chosen, never a place's hint). */
const PLACE_ROLES: readonly PresetRole[] = ['clean', 'rhy', 'lead'];

const SUFFIX = /[\s_-]+(CLEAN|CRUNCH|RHY|LEAD)$/i;

/**
 * The role a slot has by its place in its bank, a visual hint only (presets are never renamed for
 * it): the first three of a bank are CLEAN, RHY and LEAD; a fourth (the Matribox's D) is free.
 */
export function slotRole(index: number, bankSize: number): PresetRole | 'free' {
  const at = index % bankSize;
  return at < PLACE_ROLES.length ? (PLACE_ROLES[at] as PresetRole) : 'free';
}

/** The role a preset name ends with, or null. */
export function presetRole(name: string): PresetRole | null {
  const m = SUFFIX.exec(name.trim());
  return m ? ((m[1] as string).toLowerCase() as PresetRole) : null;
}

/** The name without its role suffix ("MTL-RHY" → "MTL"). */
export const bankPrefix = (name: string) => name.trim().replace(SUFFIX, '').trim();

/** The name with `role` as its suffix, the prefix cut so the whole fits `max` characters. */
export function withRole(name: string, role: PresetRole, max: number): string {
  const suffix = role.toUpperCase();
  const prefix = bankPrefix(name).slice(0, Math.max(0, max - suffix.length - 1));
  return prefix ? `${prefix}-${suffix}` : suffix.slice(0, max);
}

/** The prefix every role-named preset of a bank shares ("MTL"), or null when they differ or none has a role. */
export function sharedPrefix(names: readonly string[]): string | null {
  const prefixes = new Set(names.filter((n) => presetRole(n) !== null).map(bankPrefix));
  return prefixes.size === 1 ? ([...prefixes][0] as string) || null : null;
}

const isDefaultName = (name: string) => ['', 'matribox ii pro'].includes(name.trim().toLowerCase());

/**
 * The chip a preset shows: the role its name ends with, so it follows the preset when Organize moves
 * it. A role is only a name suffix, so a renamed preset without one has no chip (the user cleared it);
 * the role of the place in the bank is only a hint for a slot that is blank or still the Matribox's
 * factory name. (No Pocket Master factory name is known, so only a blank one counts there.)
 */
export function chipRole(name: string, index: number, bankSize: number): PresetRole | 'free' | null {
  return presetRole(name) ?? (isDefaultName(name) ? slotRole(index, bankSize) : null);
}
