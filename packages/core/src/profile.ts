/**
 * The pedals that speak the Pocket Master's protocol (same frames, link and decoders) and what
 * differs between them: the model catalog, and whether the editor may write to the unit yet.
 */
import { catalogFor, type Catalog, type PocketPedal } from './catalog.ts';

/** Why the link refuses every write to a Smart Box in this phase (read-only support). */
export const SMART_BOX_READ_ONLY = 'Smart Box: read-only in this test version. Nothing was sent to the pedal.';

export interface PocketProfile {
  readonly pedal: PocketPedal;
  readonly catalog: Catalog;
  /** Why every write is refused (the link sends read queries only); null when writes are allowed. */
  readonly readOnly: string | null;
}

export const POCKET_PROFILES: Readonly<Record<PocketPedal, PocketProfile>> = {
  'pocket-master': { pedal: 'pocket-master', catalog: catalogFor('pocket-master'), readOnly: null },
  'smart-box': { pedal: 'smart-box', catalog: catalogFor('smart-box'), readOnly: SMART_BOX_READ_ONLY },
};
