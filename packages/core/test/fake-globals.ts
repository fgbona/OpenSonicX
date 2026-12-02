import { fromHex } from '../src/hex.ts';
import { parseFrame } from '../src/frame.ts';

/**
 * A Smart Box settings reply as firmware V1.0.6 sends it (107 bytes): the Pocket Master's records plus
 * 06 04 re-amp, 04 02 ECO, 01 05 EXP/FS type, 08 04, 09 04 and 06 02 (shape from the 2026-12-01 probe;
 * the values here are stand-ins). Shared by the core tests and the e2e simulated pedal.
 */
export const SMART_BOX_GLOBALS = fromHex(
  '12 10 01 01 04 00 06 00 01 01 02 01 04 00 01 00 00 00 02 02 04 00 3C 00 00 00 01 02 01 00 00 03 ' +
    '02 01 00 05 01 03 01 00 00 01 04 01 00 00 02 04 01 00 00 03 04 01 00 01 04 04 01 00 01 05 04 01 ' +
    '00 00 06 04 01 00 00 04 02 01 00 00 01 05 01 00 00 08 04 06 00 02 00 0C 00 0D 00 09 04 02 00 00 ' +
    '00 05 02 01 00 01 06 02 01 00 00',
);

/**
 * What the unit does with `11 11 a0 a1 00 00 <int32>`: the value goes into the record at that
 * address (its first `length` bytes, little endian), every other byte of the reply stays as it is.
 */
export function applyGlobalWrite(reply: Uint8Array, frame: Uint8Array): Uint8Array {
  const p = parseFrame(frame).payload;
  const out = reply.slice();
  for (let o = 2; o + 4 <= out.length; ) {
    const length = out[o + 2]! | (out[o + 3]! << 8);
    if (out[o] === p[2] && out[o + 1] === p[3]) for (let i = 0; i < length; i++) out[o + 4 + i] = p[6 + i] ?? 0;
    o += 4 + length;
  }
  return out;
}
