/**
 * Smart Box .prst: the preset file Sonicake's SonicLink exports, 527 bytes (layout in sonicake-prst.ts).
 * The 12 trailing bytes are the stored-preset reply's extra record (tag 0004, 8 bytes, 01 00 00 00 01 00 00 00 on
 * every export seen); an edit-buffer export writes that constant, a stored read passes its own through.
 */
import type { PresetFile } from './preset-file.ts';
import { forPedal, presetFile } from './preset-file.ts';
import { hasPrstMagic, readPrst, writePrst, type PrstLayout } from './sonicake-prst.ts';

export const SMART_BOX_PRST_LENGTH = 527;
const LAYOUT: PrstLayout = {
  pedal: 'smart-box',
  label: 'Smart Box',
  magic: 'Smart Box'.padEnd(16, '\0'),
  length: SMART_BOX_PRST_LENGTH,
  header: [0x00, 0x00, 0x01, 0x00],
  tail: [0x04, 0x00, 0x08, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00],
};

/** True when `bytes` start with the Smart Box .prst magic (any size): tells it from a Pocket Master or Matribox .prst. */
export const isSmartBoxPrst = (bytes: Uint8Array): boolean => hasPrstMagic(LAYOUT, bytes);

/** `payload` (a Smart Box edit-buffer dump, reply to 12 41) and its name as the .prst SonicLink opens. */
export const writeSmartBoxPrst = (payload: Uint8Array, name: string): Uint8Array<ArrayBuffer> => writePrst(LAYOUT, payload, name);

/** Reads a .prst into a Smart Box preset file. Throws a readable error for anything that is not one. */
export function parseSmartBoxPrst(bytes: Uint8Array, now: () => Date = () => new Date()): PresetFile {
  const { payload, name } = readPrst(LAYOUT, bytes);
  return forPedal(presetFile(payload, name, now), 'smart-box');
}
