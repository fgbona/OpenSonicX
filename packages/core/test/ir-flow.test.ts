import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PocketMasterLink } from '../src/link.ts';
import { uploadUserIr, uploadUserProfile } from '../src/pedal.ts';
import { pedalPort, wav } from './upload-port.ts';

test('uploading a user IR opens the session, reads the names, sends every chunk and checks the new name', async () => {
  const pedal = pedalPort();
  const link = new PocketMasterLink(pedal.port, () => undefined);
  const names = await uploadUserIr(link, 1, 'V30 Cab', wav());
  link.close();
  assert.equal(names[1]?.name, 'V30 Cab');
  assert.deepEqual(pedal.log.slice(0, 3), ['session', 'names', 'chunk 1/112']);
  assert.equal(pedal.log.filter((l) => l.startsWith('chunk')).length, 112);
  assert.equal(pedal.log.at(-1), 'names');
});

test('an upload the pedal does not write fails, and a bad WAV fails before anything is sent', async () => {
  const pedal = pedalPort({ commit: false });
  const link = new PocketMasterLink(pedal.port, () => undefined);
  await assert.rejects(uploadUserIr(link, 1, 'X', new Uint8Array(10)), /not a WAV file/);
  assert.deepEqual(pedal.log, []);
  await assert.rejects(uploadUserIr(link, 1, 'X', wav()), /not saved/);
  link.close();
});

test('uploading a converted capture writes the profile slot and checks its new name', async () => {
  const pedal = pedalPort();
  const link = new PocketMasterLink(pedal.port, () => undefined);
  const arrays = { arrayA: new Float32Array(128), arrayB: new Float32Array(2048), gains: [1, 1, 1, 1] as const };
  const names = await uploadUserProfile(link, 2, 'GK 250ML clone', arrays);
  link.close();
  assert.equal(names[2]?.name, 'GK 250ML clone');
  assert.deepEqual(pedal.log.slice(0, 3), ['session', 'profiles', 'chunk 1/146']);
  assert.equal(pedal.log.at(-1), 'profiles');
});

test('renaming a user IR or a profile slot sends the short rename blob and checks the new name', async () => {
  const { renameUserIr, renameUserProfile } = await import('../src/pedal.ts');
  const pedal = pedalPort();
  const link = new PocketMasterLink(pedal.port, () => undefined);
  const irs = await renameUserIr(link, 0, 'Mesa 4x12');
  assert.equal(irs[0]?.name, 'Mesa 4x12');
  const profiles = await renameUserProfile(link, 0, 'Randall Lead');
  link.close();
  assert.equal(profiles[0]?.name, 'Randall Lead');
  assert.deepEqual(
    pedal.log.filter((l) => l.startsWith('chunk')),
    ['chunk 1/2', 'chunk 2/2', 'chunk 1/2', 'chunk 2/2'],
  );
});

test('clearing a profile slot sends the official tool frame byte for byte (SonicMaster golden)', async () => {
  const { chunkFrames } = await import('../src/ir-upload.ts');
  const { profileClearBlob } = await import('../src/clo/codec.ts');
  const { irClearBlob } = await import('../src/ir-upload.ts');
  const { toHex } = await import('../src/hex.ts');
  assert.deepEqual(
    chunkFrames(profileClearBlob(2)).map((f) => toHex(f).replace(/ /g, '')),
    ['F0040E00010000000601010207000200000000000FF7'],
  );
  assert.deepEqual(Array.from(irClearBlob(3)), [0x11, 0x23, 3, 0x00, 0x10, 0x0a]);
  assert.throws(() => irClearBlob(5), /slot/);
});

test('clearing a user IR or a profile slot empties it and checks the pedal reports it empty', async () => {
  const { clearUserIr, clearUserProfile } = await import('../src/pedal.ts');
  const pedal = pedalPort();
  const link = new PocketMasterLink(pedal.port, () => undefined);
  const irs = await clearUserIr(link, 0);
  assert.equal(irs[0]?.empty, true);
  const profiles = await clearUserProfile(link, 0);
  link.close();
  assert.equal(profiles[0]?.empty, true);
  assert.deepEqual(
    pedal.log.filter((l) => l.startsWith('chunk')),
    ['chunk 1/1', 'chunk 1/1'],
  );
});
