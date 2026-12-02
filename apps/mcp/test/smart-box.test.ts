import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { decodePreset } from '@pocket-master/core';
import { FakePedal } from '../../../packages/core/test/fake-pedal.ts';
import { Session, type PedalIO } from '../src/session.ts';
import { createServer } from '../src/tools.ts';

const GLOBALS = { masterVolume: 80, inputLevel: -3, fxRecLevel: 2, monitorLevel: 0, btRecLevel: 0, backlight: 6, mode: 1, bootProtection: 1, reamp: 0, eco: 0, expFsType: 1 } as const;
const text = (r: unknown) => (r as { content: { text: string }[] }).content.map((c) => c.text).join('\n');

/** The server over a simulated Smart Box (and no Pocket Master: its tools are never called here). */
async function connected(options: ConstructorParameters<typeof FakePedal>[0] = {}) {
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
  const smartBox = new Session(() => ({ io, close: () => undefined }), folders);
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
    'smart_box_undo_edit',
  ]);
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
