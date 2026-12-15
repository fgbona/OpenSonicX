import { mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { mbReadPresetNames, mbRequest, parseMbPresetNames } from '../src/matribox/message.ts';
import {
  MB_PRESET_CTRL,
  mbAddBlock,
  mbExpressionWrites,
  mbAssignCtrl,
  mbFootswitchResetWrites,
  mbSetComboFunction,
  mbAssignQuickKnob,
  mbSetFootswitchFunction,
  mbSavePreset,
  mbSetBlockOn,
  mbSetExpressionMax,
  mbSetPatchVolume,
} from '../src/matribox/write.ts';
import { MB_CC, mbControlChange } from '../src/matribox/cc.ts';
import { mbAssignments } from '../src/matribox/assignments.ts';
import { parseMbPreset } from '../src/matribox/preset.ts';
import { matriboxLink } from '../src/matribox/link.ts';
import { pedalOfPort } from '../src/pedals.ts';
import { FakeMatribox, replyFrames } from './fake-matribox.ts';
import { wrapMbMessage } from '../src/matribox/message.ts';

const link = (fake = new FakeMatribox(), timeoutMs = 1000) => matriboxLink({ send: (b) => fake.send(b), listen: (r) => fake.listen(r ?? (() => undefined)) }, timeoutMs);

test('the link joins a paged reply, skips unrelated notifications and returns the decompressed data', async () => {
  const data = await link().read(mbReadPresetNames());
  assert.equal(data.length, 7444);
  assert.equal(parseMbPresetNames(data)[66]?.name, 'Drive AD');
});

test('the link times out with a clear error when the unit does not answer', async () => {
  await assert.rejects(link(new FakeMatribox(), 50).read(mbRequest(0, 0x1e)), /Matribox II PRO did not answer.*cmd 0x1e/);
});

// The owner's connect (2026-12-03): the unit sent expression notices (`08`/`09 00 05 01`, flag 1 cmd 0x10,
// the preset-list read's own flag and cmd) instead of the list for 3 s; the same read right after was answered.
const EXPRESSION_NOTICES = [8, 9].map((n) => replyFrames(wrapMbMessage(1, 0x10, [n, 0x00, 0x05, 0x01, 0xff, 0xff, 0xff, 0xff, 0xff, ...new Array(12).fill(0)]))[0] as Uint8Array);

test('a read the unit lets time out while it sends notices is asked again, with a warning and no error', async () => {
  const fake = new FakeMatribox();
  let sent = 0;
  let receiver: (bytes: Uint8Array) => void = () => undefined;
  const port = {
    send: (b: Uint8Array) => {
      if (sent++ === 0) setImmediate(() => [...EXPRESSION_NOTICES, ...EXPRESSION_NOTICES].forEach((f) => receiver(f)));
      else fake.send(b);
    },
    listen: (r: ((bytes: Uint8Array) => void) | null) => {
      receiver = r ?? (() => undefined);
      fake.listen(receiver);
    },
  };
  const error = mock.method(console, 'error', () => undefined);
  const warn = mock.method(console, 'warn', () => undefined);
  try {
    const data = await matriboxLink(port, 50).read(mbReadPresetNames());
    assert.equal(data.length, 7444);
    assert.equal(sent, 2);
    assert.equal(error.mock.callCount(), 0);
    assert.equal(warn.mock.callCount(), 1);
    assert.match(String(warn.mock.calls[0]?.arguments[0]), /asking again/);
  } finally {
    error.mock.restore();
    warn.mock.restore();
  }
});

test('a read that times out again fails with the error, once', async () => {
  const error = mock.method(console, 'error', () => undefined);
  const warn = mock.method(console, 'warn', () => undefined);
  try {
    await assert.rejects(link(new FakeMatribox(), 30).read(mbRequest(0, 0x1e)), /did not answer the read.*cmd 0x1e.*asked twice/);
    assert.equal(error.mock.callCount(), 1);
    assert.equal(warn.mock.callCount(), 1);
  } finally {
    error.mock.restore();
    warn.mock.restore();
  }
});

test('the link refuses a read that is not a read request, and post refuses anything but a write', async () => {
  await assert.rejects(link().read(mbSetBlockOn(0, true)), /expected a frame of type 0x11/);
  assert.throws(() => link().post(mbReadPresetNames()), /post sends write frames only/);
});

test('a write resolves on the echo, a chain edit on the chain notice, and a save is only sent', async () => {
  const fake = new FakeMatribox();
  const unit = link(fake);
  await unit.write(mbSetBlockOn(0, false));
  await unit.write(mbAddBlock(0, 3, 0x0300002a));
  unit.post(mbSavePreset(5, 'New'));
  assert.equal(fake.stored(5)?.length, 1211);
});

test('a write the unit does not echo times out', async () => {
  const fake = new FakeMatribox();
  fake.echoes = false;
  await assert.rejects(link(fake, 50).write(mbSetBlockOn(0, false)), /did not confirm the write/);
});

test('control sends a Control Change as is and refuses anything else; the new writes resolve on their echo', async () => {
  const fake = new FakeMatribox();
  const unit = link(fake);
  unit.control(mbControlChange(1, MB_CC.tuner, 127));
  assert.deepEqual(fake.controls, ['b03a7f']);
  assert.throws(() => unit.control(mbSetBlockOn(0, true)), /Control Change/);
  await unit.write(mbSetPatchVolume(80));
  await unit.write(mbAssignCtrl(1, 2, true));
  await unit.write(mbSetFootswitchFunction(2, 7));
  await unit.write(mbSetFootswitchFunction(0, 8, true));
  for (const frame of mbAssignQuickKnob(1, 4, 3)) await unit.write(frame);
  for (const frame of mbAssignQuickKnob(0, null, 0)) await unit.write(frame);
  // Like the unit: an assignment's own range is ignored (echoed as 0..100), so the ends follow.
  for (const frame of mbExpressionWrites({ entry: 3, slot: 4, paramId: 2, min: 10, max: 90 })) await unit.write(frame);
  await unit.write(mbSetExpressionMax(3, 80));
  const a = mbAssignments(parseMbPreset(fake.editBuffer));
  assert.equal(a.volume, 80);
  assert.deepEqual(a.ctrl[1], [0, 2]); // Drive AD's CTRL 2 already holds slot 0
  assert.deepEqual(a.footswitches.slice(0, 3), [
    { press: 1, hold: 8 },
    { press: 2, hold: 0 },
    { press: 7, hold: 0 },
  ]);
  assert.deepEqual(a.quickKnobs.slice(0, 2), [
    { knob: 0, target: null, paramId: 0 },
    { knob: 1, target: 4, paramId: 3 },
  ]);
  assert.deepEqual(a.expression[3], { entry: 3, slot: 4, paramId: 2, min: 10, max: 80 });
});

test('the preset CTRL, a footswitch pair and the footswitch reset resolve on their echo and read back (simulated unit, waveod layout)', async () => {
  const fake = new FakeMatribox();
  const unit = link(fake);
  await unit.write(mbAssignCtrl(MB_PRESET_CTRL, 4, true));
  await unit.write(mbSetComboFunction(1, 23));
  await unit.write(mbSetFootswitchFunction(1, 8, true));
  let a = mbAssignments(parseMbPreset(fake.editBuffer));
  assert.ok(a.presetCtrl.includes(4));
  assert.deepEqual(a.combos, [7, 23, 5]);
  assert.equal(a.footswitches[1]?.hold, 8);
  for (const frame of mbFootswitchResetWrites()) await unit.write(frame);
  a = mbAssignments(parseMbPreset(fake.editBuffer));
  assert.deepEqual(a.combos, [7, 0, 5]);
  assert.deepEqual(
    a.footswitches,
    [1, 2, 3, 4].map((press) => ({ press, hold: 0 })),
  );
  assert.ok(a.presetCtrl.includes(4), 'the reset leaves the CTRL groups alone');
});

test('pedalOfPort tells the supported pedals apart by their MIDI port name', () => {
  assert.equal(pedalOfPort('Pocket Master'), 'pocket-master');
  assert.equal(pedalOfPort('PocketMaster Bluetooth'), 'pocket-master');
  assert.equal(pedalOfPort('Matribox II PRO'), 'matribox');
  assert.equal(pedalOfPort('MatriboxII PRO Port 1'), 'matribox');
  assert.equal(pedalOfPort('UMC404HD 192k'), null);
  assert.equal(pedalOfPort(null), null);
});
