import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { decodeGlobals, decodePreset, isSmartBoxWrite, practiceMessage, toHex, type GlobalSettings, type PracticeControl } from '@pocket-master/core';
import { applyGlobalWrite, SMART_BOX_GLOBALS } from '../../../packages/core/test/fake-globals.ts';
import { FakePedal } from '../../../packages/core/test/fake-pedal.ts';
import { parseProtectedSlots } from '../src/protected-slots.ts';
import { Session, type Extras, type PedalIO } from '../src/session.ts';
import { createServer } from '../src/tools.ts';

const text = (r: unknown) => (r as { content: { text: string }[] }).content.map((c) => c.text).join('\n');

/** One 16-bit mono sample at 44.1 kHz: the smallest WAV an IR can come from. */
function wav(): Uint8Array {
  const b = Buffer.alloc(46);
  b.write('RIFF', 0);
  b.writeUInt32LE(38, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(44100, 24);
  b.writeUInt32LE(88200, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(2, 40);
  b.writeInt16LE(20000, 44);
  return b;
}

/** The server over a simulated Smart Box (and no Pocket Master: its tools are never called here). */
async function connected(options: ConstructorParameters<typeof FakePedal>[0] & { ignoresGlobals?: boolean } = {}, protectedSlots: readonly number[] = [], tone3000?: Extras['tone3000']) {
  const fake = new FakePedal({ smartBox: true, ...options }, 8);
  let globals = SMART_BOX_GLOBALS;
  const irNames: (string | null)[] = ['Mesa 4x12', null, null, null, null];
  const profileNames: (string | null)[] = [null, 'Old Amp', null, null, null];
  const io: PedalIO = Object.assign(fake, {
    readSlotNames: async () => ({ irNames: [...irNames], profileNames: [...profileNames] }),
    readModified: async () => null,
    uploadIr: async (slot: number, name: string) => {
      irNames[slot] = name;
      fake.received.push(`ir ${slot} ${name}`);
    },
    uploadProfile: async (slot: number, name: string) => {
      profileNames[slot] = name;
      fake.received.push(`profile ${slot} ${name}`);
    },
    renameSlot: async (kind: 'ir' | 'profile', slot: number, name: string) => {
      (kind === 'ir' ? irNames : profileNames)[slot] = name;
      fake.received.push(`rename ${kind} ${slot} ${name}`);
    },
    readGlobals: async () => decodeGlobals(globals) as GlobalSettings,
    writeGlobals: async (bytes: Uint8Array[]) => {
      for (const b of bytes) assert.ok(isSmartBoxWrite(b), 'on the core link allowlist');
      fake.received.push(`globals ${bytes.length}`);
      if (!options.ignoresGlobals) for (const b of bytes) globals = applyGlobalWrite(globals, b);
    },
    copyPreset: async (destination: number, source: number) => {
      fake.received.push(`copy ${source} ${destination}`);
      fake.slots[destination] = fake.slots[source]!.slice();
      fake.names[destination] = fake.names[source]!;
    },
    setTuner: async (on: boolean) => void fake.received.push(`tuner ${on ? 'on' : 'off'}`),
    practice: async (control: PracticeControl, value: number) => void fake.received.push(toHex(practiceMessage(control, value))),
    clearSlot: async () => undefined,
  });
  const dir = mkdtempSync(join(tmpdir(), 'sb-tools-'));
  const folders = { backups: join(dir, 'b'), presets: join(dir, 'p'), irs: join(dir, 'i'), nams: join(dir, 'n') };
  for (const folder of [folders.irs, folders.nams]) mkdirSync(folder);
  const convert = async () => ({ arrayA: new Float32Array(128), arrayB: new Float32Array(2048), gains: [1, 1, 1, 1] as const });
  const smartBox = new Session(() => ({ io, close: () => undefined }), folders, { protectedSlots, convert, tone3000 });
  const pocket = new Session(() => Promise.reject(new Error('no Pocket Master here')), folders);
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '0' });
  await Promise.all([createServer(pocket, { smartBox }).connect(a), client.connect(b)]);
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const r = await client.callTool({ name, arguments: args });
    return { text: text(r), isError: Boolean(r.isError) };
  };
  return { client, fake, folders, call };
}

test('the Smart Box tools are offered next to the others', async () => {
  const { client } = await connected();
  const names = (await client.listTools()).tools.map((t) => t.name).filter((n) => n.startsWith('smart_box_'));
  assert.deepEqual(names.sort(), [
    'smart_box_copy_preset',
    'smart_box_edit_preset',
    'smart_box_get_global_settings',
    'smart_box_get_preset',
    'smart_box_install_tone',
    'smart_box_list_models',
    'smart_box_list_presets',
    'smart_box_load_ir',
    'smart_box_load_nam',
    'smart_box_looper',
    'smart_box_metronome',
    'smart_box_rename_slot',
    'smart_box_revert_preset',
    'smart_box_save_preset',
    'smart_box_select_preset',
    'smart_box_set_controls',
    'smart_box_set_global_settings',
    'smart_box_set_tuner',
    'smart_box_undo_edit',
  ]);
  // 2.0.0: the factory reset and the slot delete stay web-editor only (typed confirmation); no tool resets any pedal.
  const all = (await client.listTools()).tools.map((t) => t.name);
  assert.deepEqual(
    all.filter((n) => /factory|(^|_)reset/i.test(n)),
    [],
  );
  assert.deepEqual(
    all.filter((n) => /delete|clear/i.test(n)),
    ['delete_slot'],
    'only the Pocket Master delete_slot',
  );
});

test('smart_box_list_models offers the Smart Box models and smart_box_edit_preset takes one', async () => {
  const { client, fake } = await connected();
  const amps = text(await client.callTool({ name: 'smart_box_list_models', arguments: { block: 'AMP' } }));
  assert.match(amps, /- Supero 2 OD/);
  const done = await client.callTool({
    name: 'smart_box_edit_preset',
    arguments: {
      changes: [
        { kind: 'model', block: 'AMP', model: 'Brit 800' },
        { kind: 'volume', value: 55 },
      ],
    },
  });
  assert.ok(!done.isError, text(done));
  const now = decodePreset(fake.editBuffer, 'smart-box');
  assert.equal(now.chain.find((b) => b.key === 'amp')!.model, 'Brit 800');
  assert.equal(now.volume, 55);
});

test('a model only the Pocket Master has is refused, nothing is sent', async () => {
  const { client, fake } = await connected();
  const before = fake.received.length;
  const r = await client.callTool({ name: 'smart_box_edit_preset', arguments: { changes: [{ kind: 'model', block: 'IR', model: 'TWD-P 1x10' }] } });
  assert.equal(r.isError, true);
  assert.equal(fake.received.length, before);
});

test('an edit the unit acknowledged but did not take is named', async () => {
  const { client } = await connected({ ignores: 0x48 });
  const r = await client.callTool({ name: 'smart_box_edit_preset', arguments: { changes: [{ kind: 'parameter', block: 'AMP', parameter: 'Gain1', value: 11 }] } });
  assert.equal(r.isError, true);
  assert.match(text(r), /Smart Box: the unit did not take/);
});

test('smart_box_list_models groups a block by sound type', async () => {
  const { client } = await connected();
  const amps = text(await client.callTool({ name: 'smart_box_list_models', arguments: { block: 'AMP' } }));
  assert.match(amps, /\n(Clean|Crunch|High gain)[^\n]*:\n- /);
  assert.ok(amps.indexOf('Supero 2 OD') > amps.indexOf(':\n- '));
});

test('every Smart Box tool description names the Smart Box', async () => {
  const { client } = await connected();
  for (const t of (await client.listTools()).tools.filter((x) => x.name.startsWith('smart_box_'))) assert.match(t.description ?? '', /Smart Box/, t.name);
});

test('smart_box_set_controls puts blocks on a footswitch, at most three, and takes them off', async () => {
  const { client, fake } = await connected();
  const set = (assignments: unknown[]) => client.callTool({ name: 'smart_box_set_controls', arguments: { assignments } });
  const done = await set([
    { footswitch: 'fs1', block: 'DRV', on: true },
    { footswitch: 'fs1', block: 'DLY', on: true },
    { footswitch: 'fs1', block: 'RVB', on: true },
  ]);
  assert.ok(!done.isError, text(done));
  assert.match(text(done), /FS1 toggles [^\n]*DRV/);
  const before = fake.received.length;
  const full = await set([{ footswitch: 'fs1', block: 'FX1', on: true }]);
  assert.equal(full.isError, true);
  assert.match(text(full), /already controls 3 blocks/);
  assert.equal(fake.received.length, before, 'nothing sent for a refused change');
  const off = await set([{ footswitch: 'fs1', block: 'DRV', on: false }]);
  assert.ok(!off.isError, text(off));
  assert.doesNotMatch(text(off), /FS1 toggles [^\n]*DRV/);
});

test('smart_box_save_preset saves P02 when no slot is protected', async () => {
  const { client, fake } = await connected();
  const r = await client.callTool({ name: 'smart_box_save_preset', arguments: { slot: 'P02', name: 'OPEN', confirm: 'P02' } });
  assert.ok(!r.isError, text(r));
  assert.equal(fake.names[1], 'OPEN');
});

test('with OPENSONICX_PROTECTED_SLOTS=P01-P04 smart_box_save_preset refuses P01..P04, saves a scratch slot, and never sends a forbidden frame', async () => {
  const { client, fake } = await connected({}, parseProtectedSlots('P01-P04'));
  for (const slot of ['P01', 'P02', 'P03', 'P04']) {
    const before = fake.received.length;
    const r = await client.callTool({ name: 'smart_box_save_preset', arguments: { slot, name: 'NOPE', confirm: slot } });
    assert.equal(r.isError, true);
    assert.match(text(r), /protected/);
    assert.equal(fake.received.length, before, `${slot}: nothing sent`);
  }
  const ok = await client.callTool({ name: 'smart_box_save_preset', arguments: { slot: 'P33', name: 'SCRATCH', confirm: 'P33' } });
  assert.ok(!ok.isError, text(ok));
  assert.equal(fake.names[32], 'SCRATCH');
  assert.ok(!fake.received.some((r) => /^edit (3f|23|27)$/.test(r)), 'factory reset / slot clear sent');
  assert.ok(fake.received.includes('save 32 SCRATCH'));
});

test('the Pocket Master tools refuse the protected slots only when configured', async () => {
  const folders = { backups: '', presets: '', irs: '', nams: '' };
  const session = new Session(() => Promise.reject(new Error('no pedal')), folders, { protectedSlots: parseProtectedSlots('P01-P04') });
  for (const slot of ['P01', 'P04']) {
    await assert.rejects(session.save({ slot, name: 'NOPE', confirm: slot }), /protected/);
    await assert.rejects(session.copy({ source: 'P20', destination: slot, confirm: slot }), /protected/);
  }
  // Unprotected: the guard does not fire (the call then fails on the missing pedal instead).
  const open = new Session(() => Promise.reject(new Error('no pedal')), folders);
  await assert.rejects(open.save({ slot: 'P02', name: 'OK', confirm: 'P02' }), /no pedal/);
});

test('parseProtectedSlots reads ranges and lists, and rejects bad values', () => {
  assert.deepEqual(parseProtectedSlots(undefined), []);
  assert.deepEqual(parseProtectedSlots(' '), []);
  assert.deepEqual(parseProtectedSlots('P01-P04'), [0, 1, 2, 3]);
  assert.deepEqual(parseProtectedSlots('p05, P01,P02'), [0, 1, 4]);
  for (const bad of ['P00', 'P51', 'F01', 'P04-P01', 'abc', 'P01-P02-P03', 'P01,,P02']) assert.throws(() => parseProtectedSlots(bad), /OPENSONICX_PROTECTED_SLOTS/, bad);
});

test('smart_box_set_tuner sends the tuner on and off and says the pedal does not report it', async () => {
  const { call, fake } = await connected();
  assert.match((await call('smart_box_set_tuner', { on: true })).text, /Tuner on\. The pedal does not report/);
  await call('smart_box_set_tuner', { on: false });
  assert.deepEqual(fake.received, ['tuner on', 'tuner off']);
});

test("smart_box_looper and smart_box_metronome send the editor's messages and say the pedal reports nothing", async () => {
  const { call, fake } = await connected();
  assert.match((await call('smart_box_looper', { action: 'record' })).text, /only what was sent/);
  await call('smart_box_metronome', { play: true, signature: '6/8', volume: 40 });
  assert.deepEqual(fake.received, ['B0 3B 7F', 'B0 3C 7F', 'B0 5E 07', 'B0 5F 28', 'B0 5D 7F']);
});

test('smart_box_get_global_settings shows the settings only the Smart Box has, and what its jack does', async () => {
  const { call } = await connected();
  const r = await call('smart_box_get_global_settings');
  assert.ok(!r.isError, r.text);
  assert.match(r.text, /Firmware V1\.0\.6\n/);
  for (const line of [/Master volume \d+/, /Input -?\d+ dB/, /Backlight \d+/, /USB recording (dry|wet)/, /Re-amp (on|off)/, /ECO (on|off)/, /EXP \/ FS jack: /, /FS1 /]) assert.match(r.text, line);
});

test('smart_box_set_global_settings writes what was asked, reads it back and shows the result', async () => {
  const { call, fake } = await connected();
  const r = await call('smart_box_set_global_settings', { inputLevel: -5, backlight: 10, usbRecording: 'dry', eco: true, jack: 'dual-fs', fs1Target: 'Tuner', fs2Target: 'Tap Tempo' });
  assert.ok(!r.isError, r.text);
  assert.deepEqual(fake.received, ['globals 7']);
  const now = (await call('smart_box_get_global_settings')).text;
  for (const line of [/Input -5 dB/, /Backlight 10/, /USB recording dry/, /ECO on/, /EXP \/ FS jack: dual footswitch/, /FS1 Tuner, FS2 Tap Tempo/]) assert.match(now, line);
});

test('smart_box_set_global_settings refuses a value the Smart Box does not take, and an empty change, with nothing sent', async () => {
  const { call, fake } = await connected();
  for (const args of [{ backlight: 11 }, { inputLevel: 21 }, { fsTarget: 'Nope' }, {}]) assert.equal((await call('smart_box_set_global_settings', args)).isError, true, JSON.stringify(args));
  assert.deepEqual(fake.received, []);
});

test('a setting the unit did not take is named; the EXP target, which it never reports, is said to be unchecked', async () => {
  const deaf = await connected({ ignoresGlobals: true });
  const r = await deaf.call('smart_box_set_global_settings', { inputLevel: 7, fs1Target: 'Drum' });
  assert.equal(r.isError, true);
  assert.match(r.text, /Smart Box: the unit did not take Input level, FS1 target/);
  const { call } = await connected();
  const exp = await call('smart_box_set_global_settings', { expTarget: 'RVB' });
  assert.ok(!exp.isError, exp.text);
  assert.match(exp.text, /EXP target RVB[\s\S]*does not report the EXP target/);
});

test('smart_box_copy_preset needs its confirmation, backs the slot up and refuses a protected one', async () => {
  const { call, fake, folders } = await connected({}, parseProtectedSlots('P01-P04'));
  assert.equal((await call('smart_box_copy_preset', { source: 'P10', destination: 'P33', confirm: 'P32' })).isError, true);
  assert.match((await call('smart_box_copy_preset', { source: 'P10', destination: 'P02', confirm: 'P02' })).text, /protected/);
  assert.equal((await call('smart_box_copy_preset', { source: 'P10', destination: 'F02', confirm: 'F02' })).isError, true);
  assert.deepEqual(fake.received, []);
  const r = await call('smart_box_copy_preset', { source: 'P10', destination: 'P33', confirm: 'P33' });
  assert.ok(!r.isError, r.text);
  assert.deepEqual(fake.received, ['stored 32', 'copy 9 32'], 'the backup is read before the copy');
  const backup = /Backup of the old P33: (\S+)/.exec(r.text)?.[1] ?? '';
  assert.ok(backup.startsWith(folders.backups));
  assert.equal(JSON.parse(readFileSync(backup, 'utf8')).slots[0].pedal, 'smart-box');
});

test('smart_box_load_ir writes an empty slot; an occupied one needs replace', async () => {
  const { call, fake, folders } = await connected();
  writeFileSync(join(folders.irs, 'Cab.wav'), wav());
  assert.equal((await call('smart_box_load_ir', { file: 'Cab.wav', slot: 2, confirm: 'IR1' })).isError, true);
  assert.match((await call('smart_box_load_ir', { file: 'Cab.wav', slot: 1, confirm: 'IR1' })).text, /holds "Mesa 4x12"/);
  assert.deepEqual(fake.received, []);
  const r = await call('smart_box_load_ir', { file: 'Cab.wav', slot: 2, confirm: 'IR2' });
  assert.ok(!r.isError, r.text);
  assert.match(r.text, /smart_box_edit_preset/);
  assert.ok(!(await call('smart_box_load_ir', { file: 'Cab.wav', slot: 1, confirm: 'IR1', replace: true })).isError);
  assert.deepEqual(fake.received, ['ir 1 Cab', 'ir 0 Cab']);
});

test('smart_box_load_nam converts a capture into a slot; an occupied one needs replace', async () => {
  const { call, fake, folders } = await connected();
  writeFileSync(join(folders.nams, 'Plexi.nam'), readFileSync(new URL('../../../packages/core/test/fixtures/clo/ref_input.nam', import.meta.url)));
  assert.match((await call('smart_box_load_nam', { file: 'Plexi.nam', slot: 2, confirm: 'PROFILE2' })).text, /holds "Old Amp"/);
  assert.deepEqual(fake.received, []);
  const r = await call('smart_box_load_nam', { file: 'Plexi.nam', slot: 3, confirm: 'PROFILE3' });
  assert.ok(!r.isError, r.text);
  assert.match(r.text, /smart_box_edit_preset/);
  assert.deepEqual(fake.received, ['profile 2 Plexi']);
});

test('smart_box_rename_slot renames a loaded IR or capture slot and refuses an empty one', async () => {
  const { call, fake } = await connected();
  assert.match((await call('smart_box_rename_slot', { kind: 'ir', slot: 1, name: 'Mesa OS' })).text, /from "Mesa 4x12" to "Mesa OS"/);
  assert.match((await call('smart_box_rename_slot', { kind: 'profile', slot: 2, name: 'New Amp' })).text, /from "Old Amp" to "New Amp"/);
  const empty = await call('smart_box_rename_slot', { kind: 'profile', slot: 3, name: 'X' });
  assert.equal(empty.isError, true);
  assert.match(empty.text, /slot 3 is empty/);
  assert.equal((await call('smart_box_rename_slot', { kind: 'ir', slot: 1, name: 'eleven chars' })).isError, true);
  assert.deepEqual(fake.received, ['rename ir 0 Mesa OS', 'rename profile 1 New Amp']);
});

/** A signed-in TONE3000 with one tone (42) that has a single model: the given bytes. */
const tone3000 = (bytes: Uint8Array): Extras['tone3000'] => ({
  store: { clientId: async () => 'pk', accessToken: async () => 'AT', save: async () => undefined },
  api: {
    startDeviceLogin: async () => Promise.reject(new Error('not used')),
    pollDeviceToken: async () => Promise.reject(new Error('not used')),
    searchTones: async () => Promise.reject(new Error('not used')),
    listModels: async () => [{ id: 7, name: 'V30 4x12 Fredman', size: 'standard', url: 'https://cdn.example/7', architecture: '1' }],
    downloadModel: async () => bytes,
  },
});

test('smart_box_install_tone puts a TONE3000 IR and a capture in a slot; an occupied one needs replace', async () => {
  const ir = await connected({}, [], tone3000(wav()));
  assert.equal((await ir.call('smart_box_install_tone', { toneId: 42, slot: 2, confirm: 'PROFILE2' })).isError, true, 'an IR is confirmed with IR<n>');
  assert.match((await ir.call('smart_box_install_tone', { toneId: 42, slot: 1, confirm: 'IR1' })).text, /holds "Mesa 4x12"/);
  assert.deepEqual(ir.fake.received, []);
  const r = await ir.call('smart_box_install_tone', { toneId: 42, slot: 2, confirm: 'IR2' });
  assert.ok(!r.isError, r.text);
  assert.match(r.text, /smart_box_edit_preset/);
  assert.deepEqual(ir.fake.received, ['ir 1 V30 4x12 F']);

  const nam = await connected({}, [], tone3000(readFileSync(new URL('../../../packages/core/test/fixtures/clo/ref_input.nam', import.meta.url))));
  const c = await nam.call('smart_box_install_tone', { toneId: 42, slot: 3, confirm: 'PROFILE3', name: 'Plexi' });
  assert.ok(!c.isError, c.text);
  assert.deepEqual(nam.fake.received, ['profile 2 Plexi']);
});

test('smart_box_install_tone asks for the TONE3000 sign-in when there is none', async () => {
  const signedOut = { store: { clientId: async () => 'pk', accessToken: async () => null, save: async () => undefined }, api: tone3000(wav())!.api };
  const { call, fake } = await connected({}, [], signedOut);
  const r = await call('smart_box_install_tone', { toneId: 42, slot: 2, confirm: 'IR2' });
  assert.equal(r.isError, true);
  assert.match(r.text, /tone3000_login/);
  assert.deepEqual(fake.received, []);
});

test('the Smart Box tools that replace something or drop unsaved edits are marked destructive', async () => {
  const { client } = await connected();
  const tools = Object.fromEntries((await client.listTools()).tools.map((t) => [t.name, t.annotations]));
  const replaces = ['smart_box_set_global_settings', 'smart_box_rename_slot', 'smart_box_select_preset', 'smart_box_revert_preset'];
  for (const name of [...replaces, 'smart_box_copy_preset', 'smart_box_load_ir', 'smart_box_load_nam', 'smart_box_install_tone']) assert.equal(tools[name]?.destructiveHint, true, name);
  assert.equal(tools.smart_box_get_global_settings?.readOnlyHint, true);
});

test('a copy reply tells the loaded preset apart from the copy, and says when the loaded one still sounds as before', async () => {
  const { call } = await connected(); // P09 is loaded
  const other = (await call('smart_box_copy_preset', { source: 'P10', destination: 'P33', confirm: 'P33' })).text;
  assert.match(other, /The loaded preset, which the copy did not touch:\nP09 /);
  const loaded = (await call('smart_box_copy_preset', { source: 'P10', destination: 'P09', confirm: 'P09' })).text;
  assert.match(loaded, /P09 is the loaded preset: it still plays what it held before the copy[\s\S]*Load P09 again to hear the copy/);
  assert.match(loaded, /volume 8 /, 'the old sound is what it shows');
  assert.match((await call('smart_box_select_preset', { preset: 'P09' })).text, /volume 9 /);
});
