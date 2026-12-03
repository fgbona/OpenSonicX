import { USER_PRESETS } from '@pocket-master/core';

/**
 * OPENSONICX_PROTECTED_SLOTS: user slots the write tools refuse, e.g. "P01-P04" or "P01,P02,P05".
 * Empty or unset protects nothing. Returns 0-based indexes; throws a clear message on a bad value.
 */
export function parseProtectedSlots(value: string | undefined): readonly number[] {
  if (!value?.trim()) return [];
  const slot = (s: string): number => {
    const m = /^P(\d{1,2})$/i.exec(s.trim());
    const n = m ? Number(m[1]) : 0;
    if (n < 1 || n > USER_PRESETS) throw new Error(`OPENSONICX_PROTECTED_SLOTS: "${s.trim()}" is not a user slot; use P01..P${USER_PRESETS}, e.g. P01-P04 or P01,P02,P05`);
    return n - 1;
  };
  const out = new Set<number>();
  for (const part of value.split(',')) {
    const [from, to, ...rest] = part.split('-');
    if (rest.length) throw new Error(`OPENSONICX_PROTECTED_SLOTS: "${part.trim()}" is not a slot or a range like P01-P04`);
    const a = slot(from!);
    const b = to === undefined ? a : slot(to);
    if (b < a) throw new Error(`OPENSONICX_PROTECTED_SLOTS: the range "${part.trim()}" runs backwards`);
    for (let i = a; i <= b; i++) out.add(i);
  }
  return [...out].sort((x, y) => x - y);
}
