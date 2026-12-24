/**
 * Supervised test of two open questions about the Matribox II Pro (docs/matribox.md, issue #420).
 * Run with the unit on USB and every other editor closed:
 *
 *   node apps/mcp/scripts/try-fs-slots.ts fs B 26     footswitch B gets function 26 (toggle slot 3)
 *   node apps/mcp/scripts/try-fs-slots.ts buffer      what a preset read returns after a knob change
 *
 * `fs` writes one of the functions 24..35 ("toggle slot 1..12 directly": the firmware knows them, the
 * official editor does not offer them) to a footswitch of the LOADED preset, reads it back, waits
 * while you press the switch, and puts the old function back, also when the run is interrupted
 * (Ctrl+C). Nothing is saved: selecting the preset again on the unit drops the change too. Load a
 * scratch preset first. `buffer` sends no write at all.
 */
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import {
  buildMbFrame,
  type MatriboxLink,
  MB_FOOTSWITCHES,
  MB_PRESET_COUNT,
  MB_SLOTS,
  MB_WRITE,
  mbAssignments,
  mbFsFunctionName,
  mbPresetLabel,
  mbReadLoadedIndex,
  mbReadPreset,
  parseMbPreset,
  wrapMbMessage,
} from '@pocket-master/core';
import { footswitchIndex } from '../src/matribox-live.ts';

const FS_SLOT1 = 24;
const SWITCHES = 'ABCD';
const u32 = (n: number) => [n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff];

export interface Io {
  ask(question: string): Promise<string>;
  say(line: string): void;
}

/** `01 00 03 01` + u32 switch + u32 function, any function byte: also puts back a function the editor does not offer. */
const fsFrame = (footswitch: number, fn: number) => buildMbFrame(MB_WRITE, wrapMbMessage(1, 0x10, [0x01, 0x00, 0x03, 0x01, ...u32(footswitch), ...u32(fn)]));

/** The press function of footswitch 0..3 set to one of 24..35, which core's mbSetFootswitchFunction refuses on purpose. */
export function fsSlotFrame(footswitch: number, fn: number): Uint8Array {
  if (!Number.isInteger(footswitch) || footswitch < 0 || footswitch >= MB_FOOTSWITCHES) throw new RangeError(`footswitch must be 0..${MB_FOOTSWITCHES - 1} (A..D), got ${footswitch}`);
  if (!Number.isInteger(fn) || fn < FS_SLOT1 || fn >= FS_SLOT1 + MB_SLOTS) throw new RangeError(`the function must be ${FS_SLOT1}..${FS_SLOT1 + MB_SLOTS - 1}, got ${fn}`);
  return fsFrame(footswitch, fn);
}

export async function runFootswitch(link: MatriboxLink, { ask, say }: Io, options: { footswitch: string; fn: number }): Promise<void> {
  const index = footswitchIndex(options.footswitch);
  const sw = SWITCHES[index];
  const frame = fsSlotFrame(index, options.fn); // checked before anything is read
  const loaded = await mbReadLoadedIndex(link);
  const read = async () => parseMbPreset(await link.read(mbReadPreset(loaded)));
  const press = async () => mbAssignments(await read()).footswitches[index]?.press ?? 0;
  const before = await read();
  const where = `${mbPresetLabel(loaded)} "${before.name}"`;
  const old = mbAssignments(before).footswitches[index]?.press ?? 0;
  say(`Loaded preset ${where}: footswitch ${sw} runs ${mbFsFunctionName(old)} (${old}) on a press.`);
  const answer = await ask(`Write function ${options.fn} (${mbFsFunctionName(options.fn)}) to footswitch ${sw} of ${where}? It is not saved. Type WRITE to go on: `);
  if (answer !== 'WRITE') return say('Nothing sent.');
  try {
    await link.write(frame).then(
      () => say('The unit echoed the write.'),
      (error: Error) => say(`The unit did not confirm the write: ${error.message}`),
    );
    const now = await press();
    if (now !== options.fn) return say(`NOT KEPT: footswitch ${sw} reads back as ${mbFsFunctionName(now)} (${now}).`);
    say(`KEPT: footswitch ${sw} reads back as ${options.fn} (${mbFsFunctionName(now)}).`);
    link.onNotice((notice) => say(`  the unit sent: ${JSON.stringify(notice)}`));
    await ask(`Put the unit in stomp mode and press footswitch ${sw} a few times: does the ${mbFsFunctionName(now)} switch on and off? Note it, then press Enter. `);
  } finally {
    link.onNotice(null);
    if ((await mbReadLoadedIndex(link)) !== loaded) {
      say('Another preset is loaded now: the change went away with the old one, nothing to put back.');
    } else {
      await link.write(fsFrame(index, old)).catch(() => undefined); // judged by the read below
      const back = await press();
      say(
        back === old
          ? `Footswitch ${sw} is back to ${mbFsFunctionName(old)} (${old}). Nothing was saved.`
          : `WARNING: footswitch ${sw} now reads ${mbFsFunctionName(back)} (${back}), not ${old}. Select the preset again on the unit to drop the change (nothing was saved).`,
      );
    }
  }
}

/** Offsets (past the 4-byte index tag) where two preset replies differ. */
const differences = (a: Uint8Array, b: Uint8Array) => Array.from({ length: Math.max(a.length, b.length) - 4 }, (_, i) => i + 4).filter((i) => a[i] !== b[i]);
const some = (offsets: readonly number[]) => `${offsets.slice(0, 8).join(', ')}${offsets.length > 8 ? ', …' : ''}`;

export async function runBuffer(link: Pick<MatriboxLink, 'read'>, { ask, say }: Io): Promise<void> {
  const loaded = await mbReadLoadedIndex(link);
  const other = loaded + 1 < MB_PRESET_COUNT ? loaded + 1 : loaded - 1;
  const before = await link.read(mbReadPreset(loaded));
  say(`Loaded preset ${mbPresetLabel(loaded)} "${parseMbPreset(before).name}" read (index ${loaded}). No write is sent in this run.`);
  await ask('On the unit, turn a knob of a block of this preset and do not save. Then press Enter. ');
  if ((await mbReadLoadedIndex(link)) !== loaded) return say('Another preset is loaded now: run it again and only turn a knob.');
  const replies: Uint8Array[] = [];
  for (const index of [loaded, other]) {
    const reply = await link.read(mbReadPreset(index));
    replies.push(reply);
    const tag = new DataView(reply.buffer, reply.byteOffset, 4).getUint32(0, true);
    const changed = differences(before, reply);
    say(
      `Read of index ${index} (${mbPresetLabel(index)}${index === loaded ? ', the loaded one' : ', NOT loaded'}), tagged ${tag}, "${parseMbPreset(reply).name}": ${
        changed.length
          ? `EDITED, ${changed.length} byte(s) differ from the read before the knob (offsets ${some(changed)})`
          : 'same as before the knob (the stored value, or the knob changed nothing in the preset)'
      }.`,
    );
  }
  const apart = differences(replies[0] as Uint8Array, replies[1] as Uint8Array);
  say(apart.length ? `The two reads differ from each other at offset(s) ${some(apart)}.` : 'The two reads are the same but for the index tag.');
  say('Select the preset again on the unit to drop the knob change.');
}

async function main(args: string[]) {
  const [mode, footswitch, fn] = args;
  if (mode !== 'fs' && mode !== 'buffer') throw new Error('usage: try-fs-slots.ts fs <A|B|C|D> <24..35> | buffer');
  if (mode === 'fs') fsSlotFrame(footswitchIndex(footswitch ?? ''), Number(fn)); // refuse bad arguments before opening the port
  const { connectMatribox } = await import('../src/devices.ts');
  const link = await connectMatribox();
  // Ctrl+C rejects the open prompt, so runFootswitch's finally still puts the old function back.
  const interrupt = new AbortController();
  process.once('SIGINT', () => interrupt.abort());
  const io: Io = {
    say: (line) => console.log(line),
    ask: async (question) => {
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      rl.once('SIGINT', () => interrupt.abort());
      try {
        return (await rl.question(question, { signal: interrupt.signal })).trim();
      } finally {
        rl.close();
      }
    },
  };
  try {
    if (mode === 'fs') await runFootswitch(link, io, { footswitch: footswitch as string, fn: Number(fn) });
    else await runBuffer(link, io);
  } finally {
    link.close();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error: Error) => {
    console.error(error.name === 'AbortError' ? 'Interrupted.' : error.message);
    process.exitCode = 1;
  });
}
