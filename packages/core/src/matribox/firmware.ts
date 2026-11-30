/**
 * The "known firmware format" gate. The editor was reverse-engineered on Matribox firmware V1.2.2
 * and the unit does not report its firmware version (the official app's version probe goes
 * unanswered), so the replies it sends on connect are the fingerprint: if any differs from V1.2.2
 * a firmware may have changed a binary format, and writing could corrupt presets. mbFormatCheck
 * judges the fingerprint (pure), mbReadFormat reads it, mbGuardedLink refuses every write while
 * the format is not known.
 */
import { MB_WRITE, parseMbFrame } from './frame.ts';
import { MB_EQ_SIZE, MB_GENERAL_SIZE, mbReadGlobalEq, mbReadGlobals } from './globals.ts';
import { mbReadDrum } from './drum.ts';
import { mbReadCloneNames, mbReadCurrentPresetNumber, mbReadIrNames, mbReadPreset, mbReadPresetNames, unwrapMbMessage } from './message.ts';
import { MB_PRESET_COUNT, MB_PRESET_SIZE, parseMbPreset } from './preset.ts';
import type { MatriboxLink } from './link.ts';

/** The decoded (LZO-unpacked) payload length of each connect-time read on V1.2.2. */
export const MB_FIRMWARE_SIZES = {
  presetList: 4 + MB_PRESET_COUNT * 31,
  currentPreset: 8,
  preset: MB_PRESET_SIZE,
  general: MB_GENERAL_SIZE,
  eq: MB_EQ_SIZE,
  irNames: 500,
  cloneNames: 252,
  drum: 10,
} as const;
export type MbFormatRead = keyof typeof MB_FIRMWARE_SIZES;

/** Section 0's body in every preset of V1.2.2. */
export const MB_SECTION0 = Uint8Array.of(0x00, 0x00, 0x00, 0x01, 0x04, 0x03, 0x0c, 0x01, 0x05, 0x01, 0x0f);

const LABEL: Record<MbFormatRead, string> = {
  presetList: 'preset list',
  currentPreset: 'current preset number',
  preset: 'preset',
  general: 'global settings',
  eq: 'global EQ',
  irNames: 'IR names',
  cloneNames: 'capture names',
  drum: 'drum machine',
};

/** What the connect-time reads came back as: a length per read, or the reason it gave none. */
export interface MbFormatReads {
  readonly sizes: Partial<Record<MbFormatRead, number>>;
  /** Why a read gave no usable reply (timeout, parser refusal), by read. */
  readonly failures?: Partial<Record<MbFormatRead, string>>;
  /** The loaded preset's section 0 body, when it parsed. */
  readonly section0?: Uint8Array;
}

export type MbFormatCheck = { readonly known: true } | { readonly known: false; readonly reasons: readonly string[] };

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join(' ');

export function mbFormatCheck(reads: MbFormatReads): MbFormatCheck {
  const reasons: string[] = [];
  for (const key of Object.keys(MB_FIRMWARE_SIZES) as MbFormatRead[]) {
    const size = reads.sizes[key];
    const failure = reads.failures?.[key];
    if (size === undefined) reasons.push(`${LABEL[key]}: ${failure ?? 'no reply'}`);
    else if (size !== MB_FIRMWARE_SIZES[key]) reasons.push(`${LABEL[key]} is ${size} bytes, expected ${MB_FIRMWARE_SIZES[key]}${failure ? ` (${failure})` : ''}`);
    else if (failure) reasons.push(`${LABEL[key]}: ${failure}`);
  }
  const s0 = reads.section0;
  if (s0 && (s0.length !== MB_SECTION0.length || MB_SECTION0.some((b, i) => s0[i] !== b))) reasons.push(`preset section 0 is ${hex(s0)}, expected ${hex(MB_SECTION0)}`);
  return reasons.length === 0 ? { known: true } : { known: false, reasons };
}

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));
/** The unit's 8-byte notices share flag 0 / cmd 0x11 with the global table: a table is longer. */
const notNotice = (d: Uint8Array) => d.length > 8;

/** Reads what the format check needs (read-only requests) and judges it; never throws. */
export async function mbReadFormat(link: MatriboxLink): Promise<MbFormatCheck> {
  const sizes: Partial<Record<MbFormatRead, number>> = {};
  const failures: Partial<Record<MbFormatRead, string>> = {};
  let section0: Uint8Array | undefined;
  const take = async (key: MbFormatRead, read: () => Promise<Uint8Array>) => {
    try {
      const data = await read();
      sizes[key] = data.length;
      return data;
    } catch (e) {
      failures[key] = messageOf(e);
      return undefined;
    }
  };
  await take('presetList', () => link.read(mbReadPresetNames()));
  const current = await take('currentPreset', () => link.read(mbReadCurrentPresetNumber()));
  const number = current && current.length >= 8 ? new DataView(current.buffer, current.byteOffset).getUint32(4, true) : 0;
  const preset = await take('preset', () => link.read(mbReadPreset(number < MB_PRESET_COUNT ? number : 0)));
  if (preset) {
    try {
      section0 = parseMbPreset(preset).sections.find((s) => s.id === 0)?.body; // throws when a section's id or size differs
    } catch (e) {
      failures.preset = messageOf(e);
    }
  }
  await take('general', () => link.ask(mbReadGlobals(), notNotice));
  await take('eq', () => link.ask(mbReadGlobalEq(), notNotice));
  await take('irNames', () => link.read(mbReadIrNames()));
  await take('cloneNames', () => link.read(mbReadCloneNames()));
  await take('drum', () => link.read(mbReadDrum()));
  return mbFormatCheck({ sizes, failures, section0 });
}

/**
 * The link for one read pass (connect, Read): a read or ask repeated with the same request frame is
 * answered from the first reply instead of the unit, so the format check costs no extra reads (the
 * editor's own reads right after are the same requests). Writes and everything else pass. Make a new
 * one per pass: replies are never reused across passes.
 */
export function mbOnceLink(link: MatriboxLink): MatriboxLink {
  const key = (frame: Uint8Array) => Array.from(frame, (b) => b.toString(16).padStart(2, '0')).join('');
  const reads = new Map<string, Promise<Uint8Array>>();
  // One ask frame can have several answers told apart by `accepts` (the global tables): keep them all.
  const answers = new Map<string, Uint8Array[]>();
  return {
    ...link,
    read: (request) => {
      const k = key(request);
      const hit = reads.get(k);
      if (hit) return hit;
      const reply = link.read(request);
      reads.set(k, reply);
      reply.catch(() => reads.delete(k)); // a failed read is asked again
      return reply;
    },
    ask: async (frame, accepts) => {
      if (parseMbFrame(frame).type === MB_WRITE) return link.ask(frame, accepts);
      const k = key(frame);
      const known = answers.get(k)?.find(accepts);
      if (known) return known;
      const data = await link.ask(frame, accepts);
      answers.set(k, [...(answers.get(k) ?? []), data]);
      return data;
    },
  };
}

/** The sentence every refusal starts with. */
export const MB_FORMAT_UNKNOWN = 'This Matribox firmware answers in a format this editor has not been tested with (it was built on V1.2.2), so writing is off to protect your presets.';
export const mbFormatReason = (check: MbFormatCheck): string | null => (check.known ? null : `${MB_FORMAT_UNKNOWN} ${check.reasons.join('; ')}.`);

/** A select-preset write only loads a preset (no storage changes): browsing stays possible. */
const isSelect = (frame: Uint8Array) => {
  const m = unwrapMbMessage(parseMbFrame(frame).payload);
  return m.flag === 1 && m.cmd === 0x10 && m.data[0] === 0x01 && m.data[1] === 0x00 && m.data[2] === 0x0a && m.data[3] === 0x01;
};

/**
 * The link with every write refused while `refusal()` returns a reason: the one choke point all
 * editor code (UI, undo, assistant, MCP) writes through. Reads, notices and selecting a preset pass.
 */
export function mbGuardedLink(link: MatriboxLink, refusal: () => string | null): MatriboxLink {
  const refuse = () => {
    const reason = refusal();
    if (reason !== null) throw new Error(reason);
  };
  return {
    read: (request) => link.read(request),
    write: async (frame) => {
      if (!isSelect(frame)) refuse();
      return link.write(frame);
    },
    writePreset: async (frames) => {
      refuse();
      return link.writePreset(frames);
    },
    upload: async (frames, timeoutMs) => {
      refuse();
      return link.upload(frames, timeoutMs);
    },
    ask: async (frame, accepts) => {
      if (parseMbFrame(frame).type === MB_WRITE) refuse(); // the global EQ switch is a write sent as an ask
      return link.ask(frame, accepts);
    },
    post: (frame) => {
      refuse();
      link.post(frame);
    },
    control: (message) => {
      refuse();
      link.control(message);
    },
    onNotice: (handler) => link.onNotice(handler),
  };
}
