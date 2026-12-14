/**
 * "My instruments": the player's guitars as data for the tone assistant. Every field is cleaned
 * where it is read (storage, backup file) and again where it is written into the prompt, like
 * `playerGearLine`: the text is data, not instructions.
 */
export const INSTRUMENT_TYPES = ['strat', 'superstrat', 'les-paul', 'tele', 'sg', 'semi-hollow', 'other'] as const;
export const PICKUP_KINDS = ['humbucker', 'single-coil', 'p90', 'other'] as const;
export const PICKUP_POSITIONS = ['bridge', 'middle', 'neck'] as const;

export type InstrumentType = (typeof INSTRUMENT_TYPES)[number];
export type PickupKind = (typeof PICKUP_KINDS)[number];

export interface Pickup {
  readonly model: string;
  readonly kind: PickupKind;
  readonly active: boolean;
}

export interface Instrument {
  readonly id: string;
  readonly name: string;
  readonly type: InstrumentType;
  readonly strings: 6 | 7 | 8;
  readonly pickups: { readonly bridge?: Pickup; readonly middle?: Pickup; readonly neck?: Pickup };
}

export const INSTRUMENT_NAME_MAX = 40;
export const PICKUP_MODEL_MAX = 40;
export const INSTRUMENT_ID_MAX = 64;
/** Most instruments kept. */
export const INSTRUMENTS_MAX = 50;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** One line of text: tags, control characters and newlines gone, spaces collapsed, capped. */
const clean = (v: unknown, max: number): string =>
  (typeof v === 'string' ? v : '')
    .replace(/[<>]/g, '')
    .replace(/[\p{Cc}\u2028\u2029]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
    .trim();

const oneOf = <T extends string>(list: readonly T[], v: unknown, fallback: T): T => list.find((x) => x === v) ?? fallback;

function sanitizePickup(raw: unknown): Pickup | null {
  if (!isRecord(raw)) return null;
  const model = clean(raw.model, PICKUP_MODEL_MAX);
  if (!model) return null;
  return { model, kind: oneOf(PICKUP_KINDS, raw.kind, 'other'), active: raw.active === true };
}

/** A clean instrument, or null when it has no usable id or name. */
export function sanitizeInstrument(raw: unknown): Instrument | null {
  if (!isRecord(raw)) return null;
  const id = clean(raw.id, INSTRUMENT_ID_MAX);
  const name = clean(raw.name, INSTRUMENT_NAME_MAX);
  if (!id || !name) return null;
  const given = isRecord(raw.pickups) ? raw.pickups : {};
  const pickups: { bridge?: Pickup; middle?: Pickup; neck?: Pickup } = {};
  for (const position of PICKUP_POSITIONS) {
    const pickup = sanitizePickup(given[position]);
    if (pickup) pickups[position] = pickup;
  }
  const strings = raw.strings === 7 || raw.strings === 8 ? raw.strings : 6;
  return { id, name, type: oneOf(INSTRUMENT_TYPES, raw.type, 'other'), strings, pickups };
}

/** The valid instruments of whatever was read: bad entries and repeated ids dropped, at most INSTRUMENTS_MAX. */
export function sanitizeInstruments(raw: unknown): Instrument[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: Instrument[] = [];
  for (const item of raw) {
    const i = sanitizeInstrument(item);
    if (!i || seen.has(i.id)) continue;
    seen.add(i.id);
    out.push(i);
    if (out.length === INSTRUMENTS_MAX) break;
  }
  return out;
}

/** `existing` with every `incoming` instrument added, or replacing the one with the same id. */
export function mergeInstruments(existing: readonly Instrument[], incoming: readonly Instrument[]): Instrument[] {
  const byId = new Map(incoming.map((i) => [i.id, i]));
  const kept = existing.map((i) => byId.get(i.id) ?? i);
  const known = new Set(existing.map((i) => i.id));
  return sanitizeInstruments([...kept, ...incoming.filter((i) => !known.has(i.id))]);
}

/** The compact description for the state, e.g. `superstrat "Tajima", 6 strings; bridge SD JB (passive humbucker)`. */
export function instrumentLine(raw: Instrument): string {
  const i = sanitizeInstrument(raw);
  if (!i) return '';
  const pickups = PICKUP_POSITIONS.flatMap((p) => {
    const k = i.pickups[p];
    return k ? [`${p} ${k.model} (${k.active ? 'active' : 'passive'} ${k.kind})`] : [];
  });
  return [`${i.type} "${i.name}", ${i.strings} strings`, ...(pickups.length ? [pickups.join(', ')] : [])].join('; ');
}
