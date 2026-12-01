/**
 * A Matribox II Pro preset built from scratch (a converted one), section by section as
 * docs/matribox.md lays them out: the name, the chain in slots 0..n-1 in signal order, each slot's
 * values and on/off, the patch volume and tempo. No knob, footswitch, CTRL or expression-pedal
 * assignment (empty tables, as a new preset has), and the constant bytes every sample carries in
 * sections 0, 3 and 9. Nothing else is invented: an unknown byte is zero.
 */
import { checkMbPresetName, MB_SLOTS } from './write.ts';
import { MB_PRESET_BODY_SIZE, parseMbPreset, type MbBlock, type MbPreset } from './preset.ts';

const VALUES = 15;
const NO_SLOT = 0xff;
const SECTION_SIZES: readonly (readonly [id: number, size: number])[] = [
  [0, 11],
  [1, 105],
  [2, 10],
  [3, 15],
  [4, 76],
  [5, 742],
  [7, 95],
  [8, 69],
  [9, 12],
];
const PRST_TAG = 0x10000002;
/** Constant in all 27 samples (docs/matribox.md, "Rest of sections 1, 5 and 9; sections 0 and 3"). */
const CONSTANT: Readonly<Record<number, readonly number[]>> = {
  0: [0x04, 0x03, 0x0c, 0x01, 0x05, 0x01, 0x0f],
  3: [0x01, 0x02, 0x03, 0x04, 0x00, 0x00, 0x00, 0x00, 0x07, 0x00, 0x05],
  9: [0x00, 0x00, 0x80, 0x3f, 0xc8, 0x00, 0x00, 0x30],
};
/** Section 2: no knob 1 and 2 target, knob 3 on the patch volume, as every sample has it. */
const KNOBS = [NO_SLOT, NO_SLOT, 0x0d, 0, 0, 0];
const EXP_ENTRIES = 9;
const EXP_MAX = 100;

export type MbBuildBlock = Omit<MbBlock, 'slot'>;

export interface MbBuildOptions {
  readonly name: string;
  /** In signal order; slot i holds block i. */
  readonly chain: readonly MbBuildBlock[];
  /** Patch volume 0..100. */
  readonly volume: number;
  readonly tempo: number;
}

function sectionBody(id: number, size: number, o: MbBuildOptions): Uint8Array {
  const body = new Uint8Array(size);
  const view = new DataView(body.buffer);
  body.set([0, 0, id, 1]);
  body.set(CONSTANT[id] ?? [], 4);
  if (id === 1)
    body.set(
      Array.from(o.name, (c) => c.charCodeAt(0)),
      8,
    );
  if (id === 2) body.set(KNOBS, 4);
  if (id === 4) {
    body.fill(NO_SLOT, 4, 28);
    o.chain.forEach((b, slot) => {
      body[4 + slot] = slot;
      body[16 + slot] = b.moduleIndex;
      view.setUint32(28 + 4 * slot, b.fxid >>> 0, true);
    });
  }
  if (id === 5) {
    o.chain.forEach((b, slot) => {
      b.values.slice(0, VALUES).forEach((v, i) => view.setFloat32(4 + (slot * VALUES + i) * 4, v, true));
      body[4 + MB_SLOTS * VALUES * 4 + slot] = b.on ? 1 : 0;
    });
    view.setUint16(736, Math.round(o.volume), true);
    view.setUint16(738, Math.round(o.tempo), true);
  }
  if (id === 7) {
    body.fill(NO_SLOT, 5, 5 + EXP_ENTRIES);
    for (let e = 0; e < EXP_ENTRIES; e++) view.setFloat32(59 + 4 * e, EXP_MAX, true);
  }
  return body;
}

/** A preset (as parseMbPreset returns it, .prst section tags) holding `chain` and nothing else. */
export function mbBuildPreset(o: MbBuildOptions): MbPreset {
  checkMbPresetName(o.name);
  if (o.chain.length > MB_SLOTS) throw new Error(`A Matribox chain holds at most ${MB_SLOTS} blocks, got ${o.chain.length}`);
  const data = new Uint8Array(MB_PRESET_BODY_SIZE);
  const view = new DataView(data.buffer);
  let at = 0;
  for (const [id, size] of SECTION_SIZES) {
    view.setUint32(at, PRST_TAG, true);
    view.setUint32(at + 4, size, true);
    data.set(sectionBody(id, size, o), at + 8);
    at += 8 + size;
  }
  return parseMbPreset(data);
}
