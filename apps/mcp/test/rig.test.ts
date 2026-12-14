// How the person plays, their guitar and what each capture holds, as the stdio server keeps them
// (set_rig, matribox_set_capture_kind): get_preset reports them and the edit tools refuse what the
// editor refuses into an amp's FX return. Fakes and the simulated Matribox only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { AMP_RETURN_CLONE_REFUSAL, AMP_RETURN_REFUSAL } from '@pocket-master/core';
import { FakePedal } from '../../../packages/core/test/fake-pedal.ts';
import { PlayerSettings } from '../src/player-settings.ts';
import { Session, type PedalIO } from '../src/session.ts';
import { createServer } from '../src/tools.ts';
import { call, connected } from './matribox-helpers.ts';

async function pocket(player = new PlayerSettings()) {
  const fake = new FakePedal({}, 8);
  const io = Object.assign(fake, {
    readSlotNames: async () => ({ irNames: null, profileNames: null }),
    readModified: async () => null,
  }) as unknown as PedalIO;
  const dir = mkdtempSync(join(tmpdir(), 'pm-rig-'));
  const session = new Session(() => ({ io, close: () => undefined }), { backups: join(dir, 'b'), presets: join(dir, 'p'), irs: join(dir, 'i'), nams: join(dir, 'n') }, { player });
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '0' });
  await Promise.all([createServer(session, { player }).connect(a), client.connect(b)]);
  return { client, fake };
}

const ir = (on: boolean) => ({ changes: [{ kind: 'block', block: 'IR', on }] });

test('nothing set: get_preset reports a full rig and no gear, and the IR can be turned on', async () => {
  const { client } = await pocket();
  const out = await call(client, 'get_preset');
  assert.match(out, /How the person plays: full rig/);
  assert.match(out, /Player's gear: not given\./);
  assert.match(out, /set_rig/);
  assert.doesNotMatch(await call(client, 'edit_preset', ir(true)), /^Error/);
});

test("into an amp's FX return, edit_preset refuses to turn the IR on and sends nothing; turning it off is fine", async () => {
  const { client, fake } = await pocket();
  assert.match(await call(client, 'set_rig', { rig: 'amp-return', gear: 'Tele, single coils' }), /into a real amp's FX return[\s\S]*Player's gear: Tele, single coils/);
  assert.doesNotMatch(await call(client, 'edit_preset', ir(false)), /^Error/);
  const sent = fake.received.length;
  const refused = await client.callTool({ name: 'edit_preset', arguments: ir(true) });
  assert.equal(refused.isError, true);
  assert.equal((refused.content as { text: string }[])[0]?.text, `Error: ${AMP_RETURN_REFUSAL}`);
  assert.equal(fake.received.length, sent, 'nothing sent');
  const report = await call(client, 'get_preset');
  assert.match(report, /How the person plays: into a real amp's FX return/);
  assert.match(report, /Player's gear: Tele, single coils/);
});

test('the settings are kept in a file and read back; a broken file gives the defaults', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'pm-player-')), 'player.json');
  const first = new PlayerSettings(file);
  first.set({ rig: 'amp-return', gear: '  Les Paul  ' });
  first.setCloneKind(1, ' Rig ', 'full-rig');
  const again = new PlayerSettings(file);
  assert.equal(again.rig, 'amp-return');
  assert.equal(again.gear, 'Les Paul');
  assert.equal(again.cloneKind(1, 'Rig'), 'full-rig');
  assert.equal(again.cloneKind(1, 'Renamed'), 'unknown', 'a renamed capture is unknown again');
  again.set({ gear: '' });
  assert.equal(new PlayerSettings(file).gear, '');
  writeFileSync(file, '{"rig": "sideways", "clones": {"0": {"name": "x", "kind": "laser"}}}');
  const broken = new PlayerSettings(file);
  assert.equal(broken.rig, 'full');
  assert.equal(broken.cloneKind(0, 'x'), 'unknown');
  writeFileSync(file, 'not json');
  assert.equal(new PlayerSettings(file).rig, 'full');
});

test('matribox_get_preset reports the rig, the gear and the captures; the CAB already on is warned about', async () => {
  const { client } = await connected();
  const plain = await call(client, 'matribox_get_preset');
  assert.match(plain, /How the person plays: full rig/);
  assert.match(plain, /Player's gear: not given/);
  assert.match(plain, /Your captures \(CLONE slots\):\n- Clone 1: "1 FENDER" \(type unknown\)/);
  await call(client, 'set_rig', { rig: 'amp-return' });
  await call(client, 'matribox_set_capture_kind', { slot: 1, kind: 'full-rig' });
  const intoAmp = await call(client, 'matribox_get_preset');
  assert.match(intoAmp, /This preset has a CAB\/IR on while the person plays into an amp's FX return/, 'the loaded preset has its CAB on');
  assert.match(intoAmp, /- Clone 1: "1 FENDER" \(full rig: includes a cab; refused while playing into an amp's FX return\)/);
  assert.match(await call(client, 'matribox_list_captures'), /^Capture 1: 1 FENDER \(full rig: includes a cab\)\n/);
});

test("into an amp's FX return, matribox_build_tone refuses a CAB on and a full-rig capture, before anything is sent", async () => {
  const { client, player } = await connected();
  player.set({ rig: 'amp-return' });
  const chain = async () => (await call(client, 'matribox_get_preset')).split('\n\n')[0];
  const before = await chain();
  const cab = await call(client, 'matribox_build_tone', {
    blocks: [
      { module: 'AMP', model: 'Fake Plexi' },
      { module: 'CAB', model: 'Fake 4x12' },
    ],
  });
  assert.equal(cab, `Error: ${AMP_RETURN_REFUSAL} Nothing was sent.`);
  await call(client, 'matribox_set_capture_kind', { slot: 1, kind: 'full-rig' });
  const clone = await call(client, 'matribox_build_tone', { blocks: [{ module: 'CLONE', model: 'Clone 1' }] });
  assert.equal(clone, `Error: ${AMP_RETURN_CLONE_REFUSAL} Nothing was sent.`);
  assert.equal(await chain(), before, 'nothing was sent: the chain is as it was');
  assert.doesNotMatch(
    await call(client, 'matribox_build_tone', {
      blocks: [
        { module: 'AMP', model: 'Fake Plexi' },
        { module: 'CAB', model: 'Fake 4x12', on: false },
      ],
    }),
    /^Error/,
    'a CAB left off is fine',
  );
});

test("into an amp's FX return, the Matribox block tools refuse turning on, adding or swapping in a CAB/IR or a full-rig capture", async () => {
  const { client, player } = await connected();
  player.set({ rig: 'amp-return' });
  await call(client, 'matribox_set_capture_kind', { slot: 1, kind: 'full-rig' });
  // The loaded chain: DYN DRV AMP CAB(on) RVB VOL.
  assert.equal(await call(client, 'matribox_set_model', { block: '4', model: 'Fake 4x12' }), `Error: ${AMP_RETURN_REFUSAL} Nothing was sent.`, 'swapping a CAB that is on');
  assert.equal(await call(client, 'matribox_set_model', { block: '3', model: 'Clone 1' }), `Error: ${AMP_RETURN_CLONE_REFUSAL} Nothing was sent.`, 'switching to a full-rig capture');
  assert.equal(await call(client, 'matribox_add_block', { module: 'IR', model: 'User IR 1' }), `Error: ${AMP_RETURN_REFUSAL} Nothing was sent.`);
  assert.doesNotMatch(await call(client, 'matribox_add_block', { module: 'IR', model: 'User IR 1', on: false }), /^Error/, 'added off');
  assert.doesNotMatch(await call(client, 'matribox_set_module_on', { block: '4', on: false }), /^Error/, 'the CAB can go off');
  assert.equal(await call(client, 'matribox_set_module_on', { block: '4', on: true }), `Error: ${AMP_RETURN_REFUSAL} Nothing was sent.`, 'and not back on');
  player.set({ rig: 'full' });
  assert.doesNotMatch(await call(client, 'matribox_set_module_on', { block: '4', on: true }), /^Error/, 'a full rig refuses nothing');
});

test('matribox_set_capture_kind refuses an empty slot', async () => {
  const { client } = await connected();
  assert.match(await call(client, 'matribox_set_capture_kind', { slot: 10, kind: 'amp' }), /^Error: CLONE 10 is empty/);
});
