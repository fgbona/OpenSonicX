import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { decodePreset } from '@pocket-master/core';
import { FakePedal } from '../../../packages/core/test/fake-pedal.ts';
import { parseProtectedSlots } from '../src/protected-slots.ts';
import { Session, type PedalIO } from '../src/session.ts';
import { createServer } from '../src/tools.ts';

const GLOBALS = { masterVolume: 80, inputLevel: -3, fxRecLevel: 2, monitorLevel: 0, btRecLevel: 0, backlight: 6, mode: 1, bootProtection: 1, reamp: 0, eco: 0, expFsType: 1 } as const;
const text = (r: unknown) => (r as { content: { text: string }[] }).content.map((c) => c.text).join('\n');

/** The server over a simulated Smart Box (and no Pocket Master: its tools are never called here). */
async function connected(options: ConstructorParameters<typeof FakePedal>[0] = {}, protectedSlots: readonly number[] = []) {
  const fake = new FakePedal({ smartBox: true, ...options }, 8);
  const io: PedalIO = Object.assign(fake, {
    readSlotNames: async () => ({ irNames: null, profileNames: null }),
    readModified: async () => null,
    uploadIr: async () => undefined,
    uploadProfile: async () => undefined,
    renameSlot: async () => undefined,
    readGlobals: async () => GLOBALS,
    writeGlobals: async () => undefined,
    copyPreset: async () => undefined,
    setTuner: async () => undefined,
    clearSlot: async () => undefined,
  });
  const dir = mkdtempSync(join(tmpdir(), 'sb-tools-'));
  const folders = { backups: join(dir, 'b'), presets: join(dir, 'p'), irs: join(dir, 'i'), nams: join(dir, 'n') };
  const smartBox = new Session(() => ({ io, close: () => undefined }), folders, { protectedSlots });
  const pocket = new Session(() => Promise.reject(new Error('no Pocket Master here')), folders);
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '0' });
  await Promise.all([createServer(pocket, { smartBox }).connect(a), client.connect(b)]);
  return { client, fake };
}

test('the Smart Box tools are offered next to the others', async () => {
  const { client } = await connected();
  const names = (await client.listTools()).tools.map((t) => t.name).filter((n) => n.startsWith('smart_box_'));
  assert.deepEqual(names.sort(), [
    'smart_box_edit_preset',
    'smart_box_get_preset',
    'smart_box_list_models',
    'smart_box_list_presets',
    'smart_box_revert_preset',
    'smart_box_save_preset',
    'smart_box_select_preset',
    'smart_box_set_controls',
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
