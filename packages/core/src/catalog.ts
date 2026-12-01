import catalogJson from './catalog.json' with { type: 'json' };
import smartBoxJson from './catalog-smart-box.json' with { type: 'json' };

export interface ParamSpec {
  readonly name: string;
  /** Parameter slot inside the module (0..7). */
  readonly alg: number;
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
  readonly default?: number;
  readonly unit?: string;
  readonly type?: 'switch' | 'select';
  readonly options?: readonly string[];
}

export interface ModelSpec {
  readonly id: number;
  readonly name: string;
  /** Effect code: category << 24 | id. */
  readonly code: number;
  readonly params: readonly ParamSpec[];
}

export interface BlockSpec {
  readonly key: string;
  readonly module: number;
  readonly label: string;
}

export interface Catalog {
  readonly blocks: readonly BlockSpec[];
  readonly models: Readonly<Record<string, readonly ModelSpec[]>>;
}

/** The Pocket Master's models. */
export const catalog = catalogJson as Catalog;

/**
 * What the Smart Box (QME-20) has on top of the Pocket Master's catalog: models removed and added
 * per block, and switches (Sync, Trail) added to shared models, keyed `block:code`.
 */
interface CatalogOverlay {
  readonly remove: Readonly<Record<string, readonly number[]>>;
  readonly add: Readonly<Record<string, readonly ModelSpec[]>>;
  readonly params: Readonly<Record<string, readonly ParamSpec[]>>;
}

/** `base` with `overlay` applied; new objects, `base` is not changed. */
function overlaid(base: Catalog, overlay: CatalogOverlay): Catalog {
  const models = Object.fromEntries(
    Object.entries(base.models).map(([key, list]) => {
      const kept = list
        .filter((m) => !overlay.remove[key]?.includes(m.code))
        .map((m) => {
          const extra = overlay.params[`${key}:${m.code}`];
          return extra ? { ...m, params: [...m.params, ...extra] } : m;
        });
      return [key, [...kept, ...(overlay.add[key] ?? [])]];
    }),
  );
  return { blocks: base.blocks, models };
}

/** The Smart Box's models (docs/smart-box.md says where each difference comes from). */
export const smartBoxCatalog: Catalog = overlaid(catalog, smartBoxJson as unknown as CatalogOverlay);

/** The Sonicake pedals that share the Pocket Master's protocol and decoders; absent means the Pocket Master. */
export type PocketPedal = 'pocket-master' | 'smart-box';

/** The model catalog of a pedal of the Pocket Master family. */
export const catalogFor = (pedal: PocketPedal = 'pocket-master'): Catalog => (pedal === 'smart-box' ? smartBoxCatalog : catalog);

/** `block:code` of the Smart Box models whose Sync/Trail switches were checked on the unit. */
const CONFIRMED_SWITCHES: ReadonlySet<string> = new Set((smartBoxJson as { confirmedSwitches: readonly string[] }).confirmedSwitches);

/**
 * True for a Smart Box Sync/Trail switch not yet checked on the unit (added by analogy from
 * SonicMaster or the official data): the editor refuses to write it until it is confirmed.
 * The Pocket Master has no such switches, so nothing of it is unconfirmed.
 */
export function isUnconfirmedParam(pedal: PocketPedal | undefined, blockKey: string, code: number, spec: ParamSpec): boolean {
  return pedal === 'smart-box' && spec.type === 'switch' && /sync|trail/i.test(spec.name) && !CONFIRMED_SWITCHES.has(`${blockKey}:${code}`);
}

/** Module 9 holds captured-amp ("clone") profiles; it replaces AMP when amp mode is clone. */
export const CLONE_MODULE = 9;
const CLONE_KEY = 'clone';
const LOW_24_BITS = 0xffffff;

export function blockByModule(module: number): BlockSpec | undefined {
  return catalog.blocks.find((b) => b.module === module);
}

export function modelsFor(key: string, from: Catalog = catalog): readonly ModelSpec[] {
  return from.models[key] ?? [];
}

/** Model for an effect code. Blocks with a single model (the NR gate) match any code. */
export function findModel(key: string, code: number, from: Catalog = catalog): ModelSpec | undefined {
  const models = modelsFor(key, from);
  if (models.length === 1) return models[0];
  return models.find((m) => m.code === code);
}

/** Captured profiles report category 0x0F but are catalogued as 0x07, so only the low 24 bits are compared. */
export function findCloneModel(code: number): ModelSpec | undefined {
  return modelsFor(CLONE_KEY).find((m) => (m.code & LOW_24_BITS) === (code & LOW_24_BITS));
}
