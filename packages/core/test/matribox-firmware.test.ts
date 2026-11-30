import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matriboxLink } from '../src/matribox/link.ts';
import { MB_FIRMWARE_SIZES, MB_SECTION0, mbFormatCheck, mbGuardedLink, mbOnceLink, mbReadFormat, type MbFormatRead } from '../src/matribox/firmware.ts';
import { mbSetBlockOn, mbSavePreset, mbSelectPreset, mbSetParam } from '../src/matribox/write.ts';
import { mbReadPresetNames } from '../src/matribox/message.ts';
import { mbControlChange } from '../src/matribox/cc.ts';
import { mbWriteGlobalEqOn } from '../src/matribox/globals.ts';
import { FakeMatribox } from './fake-matribox.ts';

const link = (fake: FakeMatribox, timeoutMs = 300) => matriboxLink({ send: (b) => fake.send(b), listen: (r) => fake.listen(r ?? (() => undefined)) }, timeoutMs);
const known = { sizes: { ...MB_FIRMWARE_SIZES }, section0: MB_SECTION0 };

test('the V1.2.2 sizes and section 0 are a known format', () => {
  assert.deepEqual(mbFormatCheck(known), { known: true });
});

test('each wrong size fails with a reason naming the read', () => {
  for (const key of Object.keys(MB_FIRMWARE_SIZES) as MbFormatRead[]) {
    const result = mbFormatCheck({ ...known, sizes: { ...known.sizes, [key]: MB_FIRMWARE_SIZES[key] + 4 } });
    assert.equal(result.known, false);
    assert.equal(result.known === false && result.reasons.length, 1, key);
  }
});

test('a missing read and a changed section 0 fail', () => {
  const { drum: _drum, ...sizes } = known.sizes;
  assert.deepEqual(mbFormatCheck({ ...known, sizes, failures: { drum: 'did not answer' } }), { known: false, reasons: ['drum machine: did not answer'] });
  const changed = Uint8Array.from(MB_SECTION0);
  changed[4] = 5;
  const result = mbFormatCheck({ ...known, section0: changed });
  assert.equal(result.known === false && /section 0/.test(result.reasons[0] ?? ''), true);
});

test('the simulated V1.2.2 unit reads as known', async () => {
  assert.deepEqual(await mbReadFormat(link(new FakeMatribox())), { known: true });
});

test('a unit that answers one read with another size is unknown, including a preset the parser refuses', async () => {
  for (const key of ['presetList', 'currentPreset', 'preset', 'general', 'eq', 'irNames', 'cloneNames', 'drum'] as const) {
    const fake = new FakeMatribox();
    fake.resizeReads = { [key]: MB_FIRMWARE_SIZES[key] + 4 };
    const result = await mbReadFormat(link(fake));
    assert.equal(result.known, false, key);
  }
});

test('the guarded link refuses every write path while a reason stands, and lets reads and a preset select through', async () => {
  const fake = new FakeMatribox();
  const guarded = mbGuardedLink(link(fake), () => 'blocked');
  await assert.rejects(guarded.write(mbSetBlockOn(0, false)), /blocked/);
  await assert.rejects(guarded.write(mbSetParam(0, null, 1, 0.5)), /blocked/);
  await assert.rejects(guarded.writePreset([mbSetBlockOn(0, true)]), /blocked/);
  await assert.rejects(guarded.upload([mbSetBlockOn(0, true)]), /blocked/);
  await assert.rejects(mbWriteGlobalEqOn(guarded, false), /blocked/);
  assert.throws(() => guarded.post(mbSavePreset(5, 'New')), /blocked/);
  assert.throws(() => guarded.control(mbControlChange(1, 68, 127)), /blocked/);
  assert.equal(fake.controls.length, 0);
  assert.equal(fake.stored(5), undefined);
  assert.equal((await guarded.read(mbReadPresetNames())).length, 7444);
  await guarded.write(mbSelectPreset(3));
  assert.equal(fake.current, 3);
});

test('the guarded link writes again once the reason is gone', async () => {
  const fake = new FakeMatribox();
  let reason: string | null = 'blocked';
  const guarded = mbGuardedLink(link(fake), () => reason);
  await assert.rejects(guarded.write(mbSetBlockOn(0, false)), /blocked/);
  reason = null;
  await guarded.write(mbSetBlockOn(0, false));
});

test('a read pass asks the unit each read once: the check and the editor share the replies', async () => {
  const fake = new FakeMatribox();
  const once = mbOnceLink(link(fake));
  await mbReadFormat(once);
  const sent = fake.received.length;
  // The editor's own reads right after (names, loaded preset, IR and capture names, globals, drums) are all served from the pass.
  const again = await mbReadFormat(once);
  assert.deepEqual(again, { known: true });
  assert.equal(fake.received.length, sent);
  // Writes are never cached.
  await once.write(mbSetBlockOn(0, true));
  assert.equal(fake.received.length > sent, true);
});
