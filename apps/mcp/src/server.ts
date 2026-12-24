#!/usr/bin/env node
import { appendFile, mkdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { nodeConverter, referenceDi } from './convert.ts';
import { nodeCloneConverter } from './matribox-clone.ts';
import { connectMatribox, midiPortNames } from './devices.ts';
import { MatriboxSession } from './matribox-session.ts';
import { connectPocketMaster } from './midi.ts';
import { PlayerSettings } from './player-settings.ts';
import { parseProtectedSlots } from './protected-slots.ts';
import { Session } from './session.ts';
import { fileTone3000Store } from './tone3000-store.ts';
import { createServer } from './tools.ts';

// stdout carries the MCP protocol: everything else goes to stderr.
const home = process.env.POCKET_MASTER_HOME ?? join(homedir(), '.pocket-master-editor');
// Slots the write tools refuse, e.g. OPENSONICX_PROTECTED_SLOTS=P01-P04. Unset protects nothing; a bad value stops the server.
let protectedSlots: readonly number[];
try {
  protectedSlots = parseProtectedSlots(process.env.OPENSONICX_PROTECTED_SLOTS);
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
}
// How the person plays, their guitar and what each capture holds (set_rig): one for every pedal's tools.
const player = new PlayerSettings(join(home, 'player.json'));
// One TONE3000 sign-in for every pedal's install tool.
const tone3000 = { store: fileTone3000Store(home) };
const session = new Session(
  () => connectPocketMaster(),
  { backups: join(home, 'backups'), presets: join(home, 'presets'), irs: join(home, 'irs'), nams: join(home, 'nams') },
  { tone3000, convert: nodeConverter(join(home, 'cache')), protectedSlots, player },
);
// One line per tool call: how long it spent on the pedal, to tell pedal time from the assistant's thinking.
const timings = join(home, 'timings.log');
await mkdir(home, { recursive: true });
const onTiming = ({ tool, ms, ok }: { tool: string; ms: number; ok: boolean }) =>
  void appendFile(timings, `${new Date().toISOString()} ${tool} ${ms} ms${ok ? '' : ' (error)'}\n`).catch((e) => console.error('could not write timings', e));
// The Smart Box: the same session over its own ports and profile (model catalog, write allowlist).
const smartBox = new Session(
  () => connectPocketMaster(undefined, 'smart-box'),
  { backups: join(home, 'backups'), presets: join(home, 'presets'), irs: join(home, 'irs'), nams: join(home, 'nams') },
  { tone3000, convert: nodeConverter(join(home, 'cache')), protectedSlots, player },
);
const matribox = new MatriboxSession(
  () => connectMatribox(),
  { backups: join(home, 'backups'), presets: join(home, 'presets', 'matribox'), irs: join(home, 'irs') },
  undefined,
  nodeCloneConverter(() => referenceDi(join(home, 'cache'))),
  player,
);
await createServer(session, { onTiming, matribox, smartBox, midiPorts: midiPortNames, player }).connect(new StdioServerTransport());
console.error(`Sonicake pedals MCP server ready (files in ${home})`);
