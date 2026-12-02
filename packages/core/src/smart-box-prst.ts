/**
 * Smart Box .prst: the preset file Sonicake's SonicLink exports, 527 bytes:
 * 0x00 "Smart Box" zero padded to 16, 0x10 00 00 01 00, 0x14 CRC-8 of everything from 0x15 to the end,
 * 0x15 FF x4, 0x19 name in 16 zero-padded ASCII bytes, 0x29 the edit-buffer dump without its leading
 * 12 41 (474 bytes), 0x203 twelve trailing bytes.
 */
import { decodePreset } from './dump.ts';
import { crc8 } from './frame.ts';
import { forPedal, presetFile, type PresetFile } from './preset-file.ts';
import { encodeName } from './slots.ts';

export const SMART_BOX_PRST_LENGTH = 527;
const MAGIC = 'Smart Box'.padEnd(16, '\0');
const HEADER = [0x00, 0x00, 0x01, 0x00] as const;
const CHECK = 0x14;
const NAME = { start: 0x19, end: 0x29 } as const;
const BODY_END = 0x203;
/** Every SonicLink export seen ends with these bytes. Unconfirmed: they resemble the tail of the 0x4F response. Ignored on import. */
const TAIL = [0x04, 0x00, 0x08, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00] as const;

/** `payload` (a Smart Box edit-buffer dump, reply to 12 41) and its name as the .prst SonicLink opens. */
export function writeSmartBoxPrst(payload: Uint8Array, name: string): Uint8Array<ArrayBuffer> {
  decodePreset(payload, 'smart-box'); // never write a file the editor cannot read back
  const file = new Uint8Array(SMART_BOX_PRST_LENGTH);
  file.set(new TextEncoder().encode(MAGIC));
  file.set(HEADER, 0x10);
  file.set([0xff, 0xff, 0xff, 0xff], 0x15);
  file.set(name === '' ? [] : encodeName(name), NAME.start);
  file.set(payload.subarray(2), NAME.end);
  file.set(TAIL, BODY_END);
  file[CHECK] = crc8(file.subarray(CHECK + 1));
  return file;
}

/** Reads a .prst into a Smart Box preset file. Throws a readable error for anything that is not one. */
export function parseSmartBoxPrst(bytes: Uint8Array, now: () => Date = () => new Date()): PresetFile {
  if (String.fromCharCode(...bytes.subarray(0, MAGIC.length)) !== MAGIC) throw new Error('not a Smart Box .prst file');
  if (bytes.length !== SMART_BOX_PRST_LENGTH) throw new Error('the Smart Box .prst file has the wrong size');
  if (bytes[CHECK] !== crc8(bytes.subarray(CHECK + 1))) throw new Error('the Smart Box .prst file is damaged (checksum mismatch)');
  const payload = Uint8Array.from([0x12, 0x41, ...bytes.subarray(NAME.end, BODY_END)]);
  try {
    decodePreset(payload, 'smart-box');
  } catch {
    throw new Error('the .prst file is damaged and cannot be read');
  }
  const [raw = ''] = String.fromCharCode(...bytes.subarray(NAME.start, NAME.end)).split('\0');
  let name = raw;
  try {
    if (name !== '') encodeName(name);
  } catch {
    name = ''; // a name the pedal cannot store: the sound is kept
  }
  return forPedal(presetFile(payload, name, now), 'smart-box');
}
