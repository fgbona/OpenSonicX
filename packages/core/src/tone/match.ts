/**
 * Picking the target model for a tone block, the same way for every pedal:
 *   1. the same model: the same platform code, or the same real gear (spelling aside: "Ibanez TS808"
 *      is "Ibanez TS-808 Tube Screamer");
 *   2. else a model of the same role from the same gear family (any Tube Screamer, any Rectifier),
 *      or failing that the one whose gear (or name, for models based on no gear) shares the most words;
 *   3. else the target's generic model of that role;
 *   4. else nothing: the block is dropped.
 * Ties go to the earlier candidate, so a conversion is deterministic.
 */
import type { AmpVoice, ToneBlock, ToneRole } from './tone.ts';

/** A model the target pedal could put in its chain. */
export interface ToneCandidate<T> {
  readonly role: ToneRole;
  readonly model: string;
  readonly gear?: string;
  readonly code?: number;
  readonly voice?: AmpVoice;
  /** The adapter's own handle on the model. */
  readonly ref: T;
}

export type Match<T> =
  | { readonly candidate: ToneCandidate<T>; readonly kind: 'exact' | 'generic' }
  | { readonly candidate: ToneCandidate<T>; readonly kind: 'approximated'; readonly via: 'family' | 'closest' };

/** Words that say nothing about which gear it is. */
const FILLER = new Set([
  'the',
  'a',
  'an',
  'with',
  'and',
  'of',
  'on',
  'based',
  'version',
  'ver',
  'channel',
  'ch',
  'input',
  'mode',
  'cabinet',
  'cab',
  'combo',
  'speaker',
  'speakers',
  'pedal',
  'early',
  'mij',
  'op',
  'amp',
]);
const SPELLINGS: readonly (readonly [RegExp, string])[] = [
  [/lone\s+star/g, 'lonestar'],
  [/\bnormal\b/g, 'norm'],
  [/\bjumped\b/g, 'jump'],
  [/\boverdrive\b/g, 'od'],
  [/\bmk\s*ii\b/g, 'mk 2'],
  [/\biii\b/g, '3'],
  [/\bii\b/g, '2'],
  [/\biv\b/g, '4'],
];

/** The words of a gear name, spelling normalized: "Ibanez TS-808" and "Ibanez TS808" are both ibanez, ts, 808. */
export function gearWords(text: string): readonly string[] {
  const lower = SPELLINGS.reduce((s, [from, to]) => s.replace(from, to), text.toLowerCase().replace(/['’`]/g, ''));
  const words = lower
    .replace(/([a-z])(\d)/g, '$1 $2')
    .replace(/(\d)([a-z])/g, '$1 $2')
    .split(/[^a-z0-9]+/)
    .filter((w) => w !== '' && !FILLER.has(w));
  return [...new Set(words)];
}

/** Same gear: one name's words all appear in the other's (at least two of them). */
export function sameGear(a: string, b: string): boolean {
  const [x, y] = [gearWords(a), gearWords(b)];
  const [small, large] = x.length <= y.length ? [x, y] : [y, x];
  return small.length >= 2 && small.every((w) => large.includes(w));
}

/**
 * Gear families: models of different gear that share a circuit or a voice. A family matches when
 * one of its word runs appears in the gear's words. Generic names only; no pedal maker's text.
 */
const FAMILIES: readonly (readonly [family: string, runs: readonly string[]])[] = [
  ['tube screamer', ['ts 808', 'ts 9', 'ts 10', 'tube screamer']],
  ['ds-1', ['ds 1', 'ds 2']],
  ['rat', ['rat']],
  ['fuzz face', ['fuzz face']],
  ['tone bender', ['tone bender']],
  ['big muff', ['big muff']],
  ['boss overdrive', ['od 1', 'sd 1', 'bd 2']],
  ['xotic booster', ['xotic']],
  ['ross compressor', ['ross', 'keeley']],
  ['fender tweed', ['tweed']],
  ['fender blackface', ['twin reverb', 'deluxe reverb', 'blackface', 'vibrolux']],
  ['vox ac', ['ac 15', 'ac 30', 'vox']],
  ['roland jc', ['jc 120']],
  ['marshall plexi', ['jtm', 'jmp', 'slp', 'plexi']],
  ['marshall jcm', ['jcm']],
  ['soldano', ['soldano']],
  ['mesa rectifier', ['rectifier']],
  ['mesa mark', ['mark 2', 'mark 4']],
  ['mesa lonestar', ['lonestar']],
  ['engl', ['engl']],
  ['diezel', ['diezel']],
  ['peavey 5150', ['5150', '6505']],
  ['friedman', ['friedman']],
  ['bogner', ['bogner']],
  ['matchless', ['matchless']],
  ['vibe', ['vibe']],
  ['phase 90', ['phase 90']],
];

export function gearFamily(gear: string): string | null {
  const text = ` ${gearWords(gear).join(' ')} `;
  return FAMILIES.find(([, runs]) => runs.some((run) => text.includes(` ${run} `)))?.[0] ?? null;
}

/** Shared words that name something (not a number or the x of 4x12), over all words. */
function closeness(a: string, b: string): number {
  const [x, y] = [gearWords(a), gearWords(b)];
  const shared = x.filter((w) => y.includes(w));
  if (!shared.some((w) => /^[a-z]{3,}$/.test(w))) return 0;
  return shared.length / new Set([...x, ...y]).size;
}

/** Text that tells models apart: the gear when both have one, else the model names. */
const identity = (block: Pick<ToneBlock, 'gear' | 'model'>, c: ToneCandidate<unknown>): [string, string] => (block.gear && c.gear ? [block.gear, c.gear] : [block.model, c.model]);

/** The best target model for `block` among `candidates` (any role; only its role is used), or null. */
export function chooseModel<T>(
  block: Pick<ToneBlock, 'role' | 'gear' | 'model' | 'code' | 'voice'>,
  candidates: readonly ToneCandidate<T>[],
  generic?: (role: ToneRole, voice?: AmpVoice) => ToneCandidate<T> | undefined,
): Match<T> | null {
  const same = candidates.filter((c) => c.role === block.role);
  const gear = block.gear;
  const sameCode = (c: ToneCandidate<T>) => block.code !== undefined && c.code === block.code;
  // The same voicing outranks the code: an amp's clean, drive and high-gain channels are one gear.
  const sameVoice = (c: ToneCandidate<T>) => (block.voice !== undefined && c.voice === block.voice ? 2 : 0);
  // Other gear must not cross the clean line: a clean amp never becomes a driven one, nor the reverse.
  const voiceFits = (c: ToneCandidate<T>) => block.voice === undefined || c.voice === undefined || (c.voice === 'clean') === (block.voice === 'clean');
  if (gear) {
    // The same code breaks a tie between models of the same gear (an amp's clean and drive voicings).
    const exact = best(
      same.filter((c) => c.gear && sameGear(gear, c.gear)),
      (c) => sameVoice(c) + (sameCode(c) ? 1 : 0) + closeness(gear, c.gear as string),
    );
    if (exact) return { candidate: exact, kind: 'exact' };
  }
  // The same code is the same model unless both name gear with no word in common (a code can be reused for another circuit).
  const byCode = same.find((c) => sameCode(c) && !(gear && c.gear && closeness(gear, c.gear) === 0));
  if (byCode) return { candidate: byCode, kind: 'exact' };
  if (gear) {
    const family = gearFamily(gear);
    const kin = best(
      same.filter((c) => family !== null && c.gear && gearFamily(c.gear) === family && voiceFits(c)),
      (c) => sameVoice(c) + (sameCode(c) ? 1 : 0) + closeness(gear, c.gear as string),
    );
    if (kin) return { candidate: kin, kind: 'approximated', via: 'family' };
  }
  const close = best(
    same.filter((c) => closeness(...identity(block, c)) > 0 && voiceFits(c)),
    (c) => (sameCode(c) ? 1 : 0) + closeness(...identity(block, c)),
  );
  if (close) return { candidate: close, kind: 'approximated', via: 'closest' };
  const fallback = generic?.(block.role, block.voice) ?? same[0];
  return fallback ? { candidate: fallback, kind: 'generic' } : null;
}

/** The highest-scoring item, the first one on a tie. */
function best<T>(items: readonly T[], score: (item: T) => number): T | undefined {
  return items.reduce<{ item: T; score: number } | undefined>((top, item) => {
    const s = score(item);
    return top === undefined || s > top.score ? { item, score: s } : top;
  }, undefined)?.item;
}
