import { parseFrame } from '../src/frame.ts';
import { Reassembler } from '../src/reassembler.ts';
import { catalogFor, findCloneModel, findModel, blockByModule, CLONE_MODULE } from '../src/catalog.ts';
import { decodePresetNames } from '../src/slots.ts';
import { SMART_BOX_MAX_BLOCKS_PER_FOOTSWITCH } from '../src/profile.ts';
import type { Pedal } from '../src/backup.ts';
import { syncTargetOf } from '../src/dump.ts';
import { readCapture } from './capture.ts';

const TAG = { VOLUME: 0x2001, BPM: 0x2002, STATES: 0x3001, CHAIN: 0x3002, EFFECTS: 0x3003, PARAMS: 0x3004 } as const;

/** Real P08 edit-buffer payload and the owner's 100 real preset names. */
export function realP08(): Uint8Array {
  const r = new Reassembler();
  const rx = readCapture('p08-capture.txt')
    .filter((m) => m.dir === 'RX')
    .slice(1);
  return rx
    .map((m) => r.feed(parseFrame(m.bytes), 0))
    .at(-1)!
    .payload.slice();
}
export function realNames(): string[] {
  const r = new Reassembler();
  const rx = readCapture('names-capture.txt')
    .filter((m) => m.dir === 'RX')
    .slice(2);
  return decodePresetNames(rx.map((m) => r.feed(parseFrame(m.bytes), 0)).at(-1)!.payload);
}

/** Offset of a record's data inside a dump payload, found by its tag header. */
function recordAt(payload: Uint8Array, tag: number): number {
  for (let i = 0; i + 4 <= payload.length; i++) {
    if (payload[i] === (tag & 0xff) && payload[i + 1] === tag >> 8) {
      const len = payload[i + 2]! | (payload[i + 3]! << 8);
      if (i + 4 + len <= payload.length && [4, 10, 40, 320].includes(len)) return i + 4;
    }
  }
  throw new Error(`record 0x${tag.toString(16)} not found`);
}

/** Offset of the footswitch masks (group 0x0003: u32 FS1, u32 FS2): the top-level records are walked, not searched. */
function footswitchAt(payload: Uint8Array): number {
  const view = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
  for (let o = 6 + view.getUint16(4, true); o + 4 <= payload.length; o += 4 + view.getUint16(o + 2, true)) if (view.getUint16(o, true) === 3) return o + 4;
  throw new Error('footswitch group not found');
}

export interface FakeOptions {
  /** Selecting index i loads i + 1 instead (a wrong-slot bug). */
  wrongSelect?: boolean;
  /** The save acknowledge reports failure. */
  nack?: boolean;
  /** A save to this slot reports failure (the others work). */
  nackSaveTo?: number;
  /** The save is never acknowledged. */
  noAck?: boolean;
  /** No stored-preset read (12 4F): backups must load each slot, as before 0.15. */
  noStoredRead?: boolean;
  /** After a save, this many name reads still answer with the names from before it. */
  staleNameReads?: number;
  /** The save is acknowledged but writes a different volume into the slot. */
  saveCorrupts?: boolean;
  /** The save is acknowledged but the slot keeps its old name. */
  saveKeepsName?: boolean;
  /** The BPM write is acknowledged but ignored, as firmware V1.3.3 does. */
  ignoresBpm?: boolean;
  /** A Smart Box: every slot has a Smart Box-only AMP (Supero 2 OD) and DLY (Flash). */
  smartBox?: boolean;
  /** Acknowledges but ignores set commands with this second byte (0x48 a knob…): a write that did not take. */
  ignores?: number;
}

/** Smart Box-only model codes the simulated Smart Box's presets use (SonicMaster ids 326 and 710). */
export const SMART_BOX_AMP = 0x07000028;
export const SMART_BOX_DLY = 0x0b000018;
const popcount = (n: number) => n.toString(2).replace(/0/g, '').length;
const AMP_MODULE = 3;
const DLY_MODULE = 7;

/**
 * Simulated Pocket Master: 100 slots of dump bytes, an edit buffer, the loaded index and names.
 * Commands are applied to the dump bytes the way the unit applies them.
 */
export class FakePedal implements Pedal {
  readonly slots: Uint8Array[];
  readonly names: string[];
  current: number;
  editBuffer: Uint8Array;
  /** Every command received, as [command byte, …]. */
  readonly received: string[] = [];
  readonly options: FakeOptions;
  readonly pedal: 'smart-box' | undefined;
  constructor(options: FakeOptions = {}, start = 8) {
    this.options = options;
    this.pedal = options.smartBox ? 'smart-box' : undefined;
    if (options.noStoredRead) this.readStoredPreset = undefined;
    const base = realP08();
    this.slots = Array.from({ length: 100 }, (_, i) => {
      const p = base.slice();
      new DataView(p.buffer).setUint32(recordAt(p, TAG.VOLUME), i, true); // each slot is distinguishable
      if (options.smartBox) {
        new DataView(p.buffer).setUint32(recordAt(p, TAG.EFFECTS) + 4 * AMP_MODULE, SMART_BOX_AMP, true);
        new DataView(p.buffer).setUint32(recordAt(p, TAG.EFFECTS) + 4 * DLY_MODULE, SMART_BOX_DLY, true);
      }
      return p;
    });
    this.names = realNames();
    this.current = start;
    this.editBuffer = this.slots[start]!.slice();
  }

  async readCurrentIndex() {
    return this.current;
  }
  async readEditBuffer() {
    return this.editBuffer.slice();
  }
  private staleNames: string[] | null = null;
  private staleReads = 0;

  /** 12 4F, as linkPedal turns it into an edit-buffer payload; absent with noStoredRead. */
  readStoredPreset?: (index: number) => Promise<Uint8Array> = async (index) => {
    this.received.push(`stored ${index}`);
    return this.slots[index]!.slice();
  };

  async readNames() {
    if (this.staleNames && this.staleReads > 0) {
      this.staleReads -= 1;
      return [...this.staleNames];
    }
    return [...this.names];
  }

  async selectPreset(index: number) {
    this.received.push(`select ${index}`);
    this.current = this.options.wrongSelect ? index + 1 : index;
    this.editBuffer = this.slots[this.current]!.slice();
  }

  async sendEdits(commands: Uint8Array[]) {
    for (const c of commands) this.apply(parseFrame(c).payload);
  }

  async savePreset(index: number, name: string) {
    this.received.push(`save ${index} ${name}`);
    if (this.options.noAck) throw new Error('no acknowledge from the pedal');
    if (this.options.nack || this.options.nackSaveTo === index) return false;
    this.staleNames = [...this.names];
    this.staleReads = this.options.staleNameReads ?? 0;
    this.slots[index] = this.editBuffer.slice();
    if (this.options.saveCorrupts) new DataView(this.slots[index]!.buffer).setUint32(recordAt(this.slots[index]!, TAG.VOLUME), 3, true);
    if (!this.options.saveKeepsName) this.names[index] = name;
    this.current = index;
    return true;
  }

  /** The ms or rate a sync switch's target held before the switch went on, by `module:alg`. */
  private readonly unsynced = new Map<string, number>();

  /** Like the Smart Box (2026-12-02): a sync switch turned on stores 1/4 (index 4) in what it controls; off brings the ms back. */
  private syncTurned(module: number, alg: number, was: boolean, now: boolean) {
    if (was === now || module >= CLONE_MODULE) return;
    const v = new DataView(this.editBuffer.buffer);
    const code = v.getUint32(recordAt(this.editBuffer, TAG.EFFECTS) + 4 * module, true);
    const model = findModel(blockByModule(module)!.key, code, catalogFor('smart-box'));
    const target = model && syncTargetOf(model, alg);
    if (!target) return;
    const at = recordAt(this.editBuffer, TAG.PARAMS) + 32 * module + 4 * target.alg;
    const key = `${module}:${target.alg}`;
    if (now) this.unsynced.set(key, v.getFloat32(at, true));
    v.setFloat32(at, now ? 4 : (this.unsynced.get(key) ?? target.default ?? 0), true);
  }

  private apply(p: Uint8Array) {
    const v = new DataView(this.editBuffer.buffer);
    const arg = (o: number) => new DataView(p.buffer, p.byteOffset, p.byteLength).getUint32(o, true);
    const cmd = p[1];
    this.received.push(`edit ${cmd!.toString(16)}`);
    if (cmd === this.options.ignores) return;
    if (cmd === 0x49) {
      const at = recordAt(this.editBuffer, TAG.STATES);
      const mask = v.getUint32(at, true);
      const bit = 1 << arg(2);
      v.setUint32(at, arg(6) ? mask | bit : mask & ~bit, true);
    } else if (cmd === 0x48) {
      const at = recordAt(this.editBuffer, TAG.PARAMS) + 32 * arg(2);
      const value = new DataView(p.buffer, p.byteOffset).getFloat32(10, true);
      if (this.options.smartBox) this.syncTurned(arg(2), arg(6), v.getFloat32(at + 4 * arg(6), true) >= 0.5, value >= 0.5);
      v.setFloat32(at + 4 * arg(6), value, true);
    } else if (cmd === 0x47) {
      const module = arg(2);
      const code = arg(10);
      // Like the unit: a capture (module 9) is reported as 0x0F00000N, whatever code was sent.
      v.setUint32(recordAt(this.editBuffer, TAG.EFFECTS) + 4 * module, module === CLONE_MODULE ? ((code & 0xffffff) | 0x0f000000) >>> 0 : code, true);
      const model = module === CLONE_MODULE ? findCloneModel(code) : findModel(blockByModule(module)!.key, code, catalogFor(this.options.smartBox ? 'smart-box' : 'pocket-master'));
      const params = recordAt(this.editBuffer, TAG.PARAMS) + 32 * module;
      for (let alg = 0; alg < 8; alg++) {
        const spec = model?.params.find((s) => s.alg === alg);
        v.setFloat32(params + 4 * alg, spec ? (spec.default ?? spec.min ?? 0) : 0, true);
      }
    } else if (cmd === 0x4d) {
      // 11 4D switch module on: one bit of FS1's (switch 0) or FS2's (switch 1) mask.
      const at = footswitchAt(this.editBuffer) + 4 * p[2]!;
      const mask = v.getUint32(at, true);
      // Like the unit (2026-12-01): a fourth block on one footswitch is acknowledged and not taken.
      if (p[4] && this.options.smartBox && !(mask & (1 << p[3]!)) && popcount(mask) >= SMART_BOX_MAX_BLOCKS_PER_FOOTSWITCH) return;
      v.setUint32(at, p[4] ? mask | (1 << p[3]!) : mask & ~(1 << p[3]!), true);
    } else if (cmd === 0x44) {
      this.editBuffer.set(p.subarray(2, 11), recordAt(this.editBuffer, TAG.CHAIN));
    } else if (cmd === 0x42) {
      const field = p[2];
      if (field === 1) v.setUint32(recordAt(this.editBuffer, TAG.VOLUME), p[6]!, true);
      else if (field === 2) v.setUint32(recordAt(this.editBuffer, TAG.BPM), p[6]! | (p[7]! << 8), true);
      else throw new Error(`fake pedal: unexpected preset field ${field}`);
    } else {
      throw new Error(`fake pedal: unexpected command ${cmd}`);
    }
  }
}
