/**
 * The .prst preset file of Sonicake's own apps (SonicLink, the Pocket Master app), one codec for both pedals:
 * 0x00 the pedal's name zero padded to 16 (Smart Box) or 20 (Pocket Master) bytes, then 00 00 01 00 on the Smart Box,
 * 0x14 CRC-8 (poly 07) of everything from 0x15 to the end, 0x15 FF x4, 0x19 name in 16 zero-padded ASCII bytes,
 * 0x29 the edit-buffer dump without its leading 12 41 (474 bytes), then the pedal's tail.
 * The Pocket Master file has no tail (the dump's own last record, 03 00 08 00 + zeros, ends it: 515 bytes); the
 * Smart Box one has the 12 bytes the stored-preset reply (12 4F) carries after the dump (527 bytes).
 */
import { decodePreset } from './dump.ts';
import { crc8 } from './frame.ts';
import type { PocketPedal } from './catalog.ts';
import { encodeName } from './slots.ts';

export interface PrstLayout {
  readonly pedal: PocketPedal;
  /** "Pocket Master" / "Smart Box", for messages. */
  readonly label: string;
  readonly magic: string;
  readonly length: number;
  /** Bytes at 0x10 after the magic (Smart Box only). */
  readonly header: readonly number[];
  /** Bytes after the dump when the payload brings none (an edit-buffer export). */
  readonly tail: readonly number[];
}

const CHECK = 0x14;
const NAME = { start: 0x19, end: 0x29 } as const;
const BODY_LENGTH = 474;

/** True when `bytes` start with this layout's magic (any size). */
export const hasPrstMagic = (layout: PrstLayout, bytes: Uint8Array): boolean => String.fromCharCode(...bytes.subarray(0, layout.magic.length)) === layout.magic;

/** `payload` (an edit-buffer dump, or a stored-preset one that carries its own tail) and `name` as the .prst. */
export function writePrst(layout: PrstLayout, payload: Uint8Array, name: string): Uint8Array<ArrayBuffer> {
  decodePreset(payload, layout.pedal); // never write a file the editor cannot read back
  const file = new Uint8Array(layout.length);
  file.set(new TextEncoder().encode(layout.magic));
  file.set(layout.header, 0x10);
  file.set([0xff, 0xff, 0xff, 0xff], 0x15);
  file.set(name === '' ? [] : encodeName(name), NAME.start);
  const body = payload.subarray(2);
  const tailAt = NAME.end + BODY_LENGTH;
  file.set(body.subarray(0, BODY_LENGTH), NAME.end);
  file.set(body.length >= BODY_LENGTH + layout.tail.length ? body.subarray(BODY_LENGTH, BODY_LENGTH + layout.tail.length) : layout.tail, tailAt);
  file[CHECK] = crc8(file.subarray(CHECK + 1));
  return file;
}

/** The edit-buffer payload (12 41 ...) and the name stored in a .prst of `layout`; readable errors for anything else. */
export function readPrst(layout: PrstLayout, bytes: Uint8Array): { payload: Uint8Array; name: string } {
  if (!hasPrstMagic(layout, bytes)) throw new Error(`not a ${layout.label} .prst file`);
  if (bytes.length !== layout.length) throw new Error(`the ${layout.label} .prst file has the wrong size`);
  if (bytes[CHECK] !== crc8(bytes.subarray(CHECK + 1))) throw new Error(`the ${layout.label} .prst file is damaged (checksum mismatch)`);
  const payload = Uint8Array.from([0x12, 0x41, ...bytes.subarray(NAME.end, NAME.end + BODY_LENGTH)]);
  try {
    decodePreset(payload, layout.pedal);
  } catch {
    throw new Error('the .prst file is damaged and cannot be read');
  }
  const [raw = ''] = String.fromCharCode(...bytes.subarray(NAME.start, NAME.end)).split('\0');
  try {
    if (raw !== '') encodeName(raw);
    return { payload, name: raw };
  } catch {
    return { payload, name: '' }; // a name the pedal cannot store: the sound is kept
  }
}
