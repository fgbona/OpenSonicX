/** A simulated pedal's slot side for the upload tests: session, slot names, chunk acks, flash-write notices. */
import { buildFrame, parseFrame } from '../src/frame.ts';
import type { MidiPort } from '../src/link.ts';
import { Reassembler } from '../src/reassembler.ts';

/** 12 20 / 12 24 reply: one flag per slot (0 loaded, 1 empty), then 16-byte names. */
function slotNamesReply(kind: number, names: (string | null)[]): Uint8Array {
  const payload = [0x12, kind, ...names.map((n) => (n ? 0 : 1))];
  for (const n of names) payload.push(...Array.from({ length: 16 }, (_, i) => (n && i < n.length ? n.charCodeAt(i) : 0)));
  return buildFrame(payload);
}

/** A port that answers like the pedal: session and name queries, acknowledges chunks, reports the flash write. */
export function pedalPort(options: { commit?: boolean } = {}) {
  const names: (string | null)[] = ['Mesa OS', null, null, null, null];
  const profiles: (string | null)[] = ['Randall SA', null, null, null, null];
  const log: string[] = [];
  const upload = new Reassembler();
  let receiver: ((bytes: Uint8Array) => void) | null = null;
  const reply = (bytes: Uint8Array) => queueMicrotask(() => receiver?.(bytes));
  const port: MidiPort = {
    listen: (r) => {
      receiver = r;
    },
    send: (bytes) => {
      const f = parseFrame(bytes);
      const [type, cmd] = f.payload;
      if (type === 0x12 && cmd === 0x30) {
        log.push('session');
        reply(buildFrame([0x12, 0x30, 0x01]));
        return;
      }
      if (type === 0x12 && cmd === 0x20) {
        log.push('names');
        reply(slotNamesReply(0x20, names));
        return;
      }
      if (type === 0x12 && cmd === 0x24) {
        log.push('profiles');
        reply(slotNamesReply(0x24, profiles));
        return;
      }
      log.push(`chunk ${f.index + 1}/${f.total}`);
      reply(buildFrame([0x14, 0x08, 0x00]));
      const blob = upload.feed(f, 0);
      if (blob && blob.payload[0] === 0x11 && (blob.payload[1] === 0x22 || blob.payload[1] === 0x26)) {
        const profile = blob.payload[1] === 0x26;
        (profile ? profiles : names)[blob.payload[2]!] = new TextDecoder().decode(blob.payload.subarray(6, 22)).replace(/\0+$/, '');
        setTimeout(() => receiver?.(buildFrame([0x12, 0x1b, profile ? 0x03 : 0x04, 0, 0, 0])), 5);
      }
      if (blob && blob.payload[0] === 0x11 && (blob.payload[1] === 0x23 || blob.payload[1] === 0x27)) {
        const profile = blob.payload[1] === 0x27;
        (profile ? profiles : names)[blob.payload[2]!] = null;
        setTimeout(() => receiver?.(buildFrame([0x12, 0x1b, profile ? 0x03 : 0x04, 0, 0, 0])), 5);
      }
      if (blob && blob.payload[0] === 0x11 && (blob.payload[1] === 0x21 || blob.payload[1] === 0x25)) {
        const profile = blob.payload[1] === 0x25;
        (profile ? profiles : names)[blob.payload[6]!] = new TextDecoder().decode(blob.payload.subarray(10, profile ? 25 : 20)).replace(/\0+$/, '');
        if (options.commit !== false) setTimeout(() => receiver?.(buildFrame([0x12, 0x1b, profile ? 0x03 : 0x04, 0, 0, 0])), 5);
      }
    },
  };
  return { port, log, names, profiles };
}

export function wav(): Uint8Array {
  const buf = new Uint8Array(46);
  const v = new DataView(buf.buffer);
  const tag = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  tag(0, 'RIFF');
  v.setUint32(4, 38, true);
  tag(8, 'WAVE');
  tag(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, 44100, true);
  v.setUint32(28, 88200, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  tag(36, 'data');
  v.setUint32(40, 2, true);
  v.setInt16(44, 12345, true);
  return buf;
}
