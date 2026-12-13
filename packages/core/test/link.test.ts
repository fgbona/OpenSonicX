import { test, mock, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { buildFrame } from '../src/frame.ts';
import { toHex } from '../src/hex.ts';
import { PocketMasterLink, LinkClosedError, type LogEntry, type MidiPort } from '../src/link.ts';

/** A port that records what is sent and lets a test deliver incoming bytes. */
function fakePort(send: (b: Uint8Array) => void = () => undefined) {
  const state = { receiver: null as ((bytes: Uint8Array) => void) | null };
  const port: MidiPort = {
    send,
    listen: (r) => {
      state.receiver = r;
    },
  };
  return { port, state, receive: (bytes: Uint8Array) => state.receiver?.(bytes) };
}
function fakes() {
  const sent: string[] = [];
  const { port, state, receive } = fakePort((b) => void sent.push(toHex(b)));
  const log: LogEntry[] = [];
  const link = new PocketMasterLink(port, (e) => log.push(e));
  return { sent, state, link, log, receive };
}
const flush = () => new Promise((r) => setImmediate(r));
const CURRENT_PRESET = 0x43;
const reply = buildFrame([0x12, 0x43, 7, 0]);

beforeEach(() => mock.timers.enable({ apis: ['setTimeout'] }));
afterEach(() => mock.timers.reset());

test('request resolves with the reply', async () => {
  const f = fakes();
  const pending = f.link.request(CURRENT_PRESET);
  f.receive(reply);
  assert.equal(toHex((await pending).payload), '12 43 07 00');
  assert.equal(f.sent.length, 1);
});

test('request retries after a timeout, then succeeds', async () => {
  const f = fakes();
  const pending = f.link.request(CURRENT_PRESET);
  mock.timers.tick(1500);
  await flush();
  assert.equal(f.sent.length, 2);
  f.receive(reply);
  assert.equal(toHex((await pending).payload), '12 43 07 00');
});

test('request fails with a readable error after three timeouts', async () => {
  const f = fakes();
  const outcome = assert.rejects(f.link.request(CURRENT_PRESET), /did not answer query 12 43 after 3 tries/);
  for (let i = 0; i < 3; i++) {
    mock.timers.tick(1500);
    await flush();
  }
  await outcome;
  assert.equal(f.sent.length, 3);
});

test('close cancels a pending request and nothing more is sent', async () => {
  const f = fakes();
  const pending = f.link.request(CURRENT_PRESET);
  f.link.close();
  await assert.rejects(pending, LinkClosedError);
  mock.timers.tick(5000);
  await flush();
  assert.equal(f.sent.length, 1);
  await assert.rejects(f.link.request(CURRENT_PRESET), LinkClosedError);
  assert.equal(f.sent.length, 1);
  assert.equal(f.state.receiver, null);
});

test('a notification between replies is logged but does not answer the query', async () => {
  const f = fakes();
  const pending = f.link.request(0x41);
  f.receive(buildFrame([0x12, 0x48, 3, 0, 0, 0, 4, 0, 0, 0, 0, 0, 0x8e, 0x42]));
  mock.timers.tick(1499);
  await flush();
  assert.equal(f.sent.length, 1);
  assert.equal(f.log.at(-1)?.note, 'parameter changed');
  f.link.close();
  await assert.rejects(pending, LinkClosedError);
});

// --- live edit path -------------------------------------------------------
import { setParam, setBlockOn, setAmpMode, selectModel, editKey } from '../src/index.ts';

test('edit refuses anything that is not a chain, model, parameter or on/off command', () => {
  const f = fakes();
  assert.throws(() => f.link.edit(buildFrame([0x11, 0x4a, 0, 0, 0, 0])), /Blocked/);
  assert.throws(() => f.link.edit(buildFrame([0x12, 0x41])), /Blocked/);
  assert.equal(f.sent.length, 0);
});

test('edit sends at once, then spaces messages and keeps only the latest per key', async () => {
  const f = fakes();
  f.link.edit(setParam(3, 4, 10));
  f.link.edit(setParam(3, 4, 11));
  f.link.edit(setParam(3, 4, 12));
  f.link.edit(setBlockOn(7, true));
  assert.deepEqual(f.sent, [toHex(setParam(3, 4, 10))]);
  mock.timers.tick(20);
  assert.deepEqual(f.sent.slice(1), [toHex(setParam(3, 4, 12))]);
  mock.timers.tick(20);
  assert.deepEqual(f.sent.slice(2), [toHex(setBlockOn(7, true))]);
  mock.timers.tick(100);
  assert.equal(f.sent.length, 3);
});

test('edit after close throws and queued edits are dropped', () => {
  const f = fakes();
  f.link.edit(setParam(3, 4, 10));
  f.link.edit(setParam(3, 4, 11));
  f.link.close();
  mock.timers.tick(100);
  assert.equal(f.sent.length, 1);
  assert.throws(() => f.link.edit(setParam(3, 4, 12)), LinkClosedError);
});

test('drained resolves once every queued edit is sent', async () => {
  const f = fakes();
  f.link.edit(setParam(3, 4, 10));
  f.link.edit(setParam(3, 3, 10));
  const done = f.link.drained();
  mock.timers.tick(20);
  await done;
  assert.equal(f.sent.length, 2);
});

test('a replaced edit moves behind edits queued after it, so order is kept', () => {
  const f = fakes();
  f.link.edit(setBlockOn(1, true)); // goes out at once
  f.link.edit(setParam(2, 0, 10));
  f.link.edit(buildFrame([0x11, 0x47, 2, 0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 3]));
  f.link.edit(setParam(2, 0, 20)); // must follow the model change
  mock.timers.tick(20);
  mock.timers.tick(20);
  assert.equal(f.sent.length, 3);
  assert.equal(f.sent[2], toHex(setParam(2, 0, 20)));
});

test('editKey keeps amp mode and amp model apart and groups a parameter by module and slot', () => {
  assert.notEqual(editKey(setAmpMode(false)), editKey(selectModel(3, 0x07000001)));
  assert.equal(editKey(setParam(3, 4, 10)), editKey(setParam(3, 4, 99)));
  assert.notEqual(editKey(setParam(3, 4, 10)), editKey(setParam(3, 5, 10)));
  assert.notEqual(editKey(setParam(3, 4, 10)), editKey(setParam(9, 4, 10)));
});

test('a quick second amp model choice cannot drop the queued amp mode switch', () => {
  const f = fakes();
  f.link.edit(setParam(1, 0, 5)); // busy queue
  f.link.edit(setAmpMode(false));
  f.link.edit(selectModel(3, 0x07000001));
  f.link.edit(selectModel(3, 0x07000002));
  for (let i = 0; i < 4; i++) mock.timers.tick(20);
  assert.deepEqual(f.sent.slice(1), [toHex(setAmpMode(false)), toHex(selectModel(3, 0x07000002))]);
});

test('frames nobody waits for are reported as notifications', () => {
  const seen: string[] = [];
  const { port, receive } = fakePort();
  const link = new PocketMasterLink(
    port,
    () => undefined,
    (fr) => seen.push(toHex(fr.payload)),
  );
  receive(buildFrame([0x12, 0x43, 9, 0]));
  assert.deepEqual(seen, ['12 43 09 00']);
  link.close();
});

test('a reply that answers a request is not reported as a notification', async () => {
  const seen: string[] = [];
  const { port, receive } = fakePort();
  const link = new PocketMasterLink(
    port,
    () => undefined,
    (fr) => seen.push(toHex(fr.payload)),
  );
  const pending = link.request(0x43);
  receive(buildFrame([0x12, 0x43, 7, 0]));
  await pending;
  assert.deepEqual(seen, []);
  link.close();
});

// --- preset operations ------------------------------------------------------
import { selectPreset, savePreset, copyPreset } from '../src/index.ts';

test('presetOperation refuses anything but a selection or a user-slot save', async () => {
  const f = fakes();
  await assert.rejects(f.link.presetOperation(setParam(3, 4, 50)), /Blocked/);
  await assert.rejects(f.link.presetOperation(buildFrame([0x12, 0x41])), /Blocked/);
  assert.equal(f.sent.length, 0);
});

test('a selection waits for its own acknowledge, so it cannot be mistaken for the save one', async () => {
  const f = fakes();
  let done = false;
  const select = f.link.presetOperation(selectPreset(2)).then((ok) => {
    done = true;
    return ok;
  });
  await flush();
  assert.equal(done, false, 'still waiting for 14 08 00');
  f.receive(buildFrame([0x14, 0x08, 0x00])); // the real pedal acknowledges every selection
  assert.equal(await select, true);
  assert.deepEqual(f.sent, [toHex(selectPreset(2))]);
  // The next save waits for a new acknowledge, not the selection's.
  const save = f.link.presetOperation(savePreset(2, 'Lead'));
  await flush();
  f.receive(buildFrame([0x14, 0x08, 0x01]));
  assert.equal(await save, false);
});

test('a selection without acknowledge fails after 3 s', async () => {
  const f = fakes();
  const outcome = assert.rejects(f.link.presetOperation(selectPreset(2)), /no acknowledge for the preset selection/);
  await flush();
  mock.timers.tick(3000);
  await outcome;
});

test('a save resolves with the acknowledge and is never re-sent', async () => {
  const f = fakes();
  const ok = f.link.presetOperation(savePreset(2, 'Lead'));
  await flush();
  f.receive(buildFrame([0x14, 0x08, 0x00]));
  assert.equal(await ok, true);
  const failed = f.link.presetOperation(savePreset(2, 'Lead'));
  await flush();
  f.receive(buildFrame([0x14, 0x08, 0x01]));
  assert.equal(await failed, false);
  assert.equal(f.sent.length, 2);
});

test('a save without acknowledge fails after 3 s and is not retried', async () => {
  const f = fakes();
  const outcome = assert.rejects(f.link.presetOperation(savePreset(2, 'Lead')), /no acknowledge/);
  await flush();
  mock.timers.tick(3000);
  await outcome;
  assert.equal(f.sent.length, 1);
});

test('a preset operation waits until queued edits are written', async () => {
  const f = fakes();
  f.link.edit(setParam(3, 4, 10));
  f.link.edit(setParam(3, 3, 10));
  const op = f.link.presetOperation(selectPreset(1));
  await flush();
  assert.equal(f.sent.length, 1, 'select waits behind the queued edit');
  mock.timers.tick(20);
  await flush();
  f.receive(buildFrame([0x14, 0x08, 0x00])); // acknowledge of edit 1
  f.receive(buildFrame([0x14, 0x08, 0x00])); // acknowledge of edit 2
  await flush();
  f.receive(buildFrame([0x14, 0x08, 0x00])); // acknowledge of the select
  await op;
  assert.deepEqual(f.sent.slice(1), [toHex(setParam(3, 3, 10)), toHex(selectPreset(1))]);
});

test('a port that fails to send rejects the request with a readable error and leaves nothing pending', async () => {
  let sends = 0;
  const { port } = fakePort(() => {
    sends++;
    throw new Error('port disconnected');
  });
  const link = new PocketMasterLink(port, () => undefined);
  await assert.rejects(link.request(0x43), /Could not send to the pedal: port disconnected/);
  mock.timers.tick(10_000);
  await flush();
  assert.equal(sends, 1, 'no retry after a send failure');
});

test('a preset operation waits for the acknowledges of the edits sent before it', async () => {
  const f = fakes();
  f.link.edit(setParam(3, 4, 10));
  let done = false;
  const select = f.link.presetOperation(selectPreset(1)).then(() => (done = true));
  await flush();
  assert.equal(f.sent.length, 1, 'select waits for the edit acknowledge');
  f.receive(buildFrame([0x14, 0x08, 0x00])); // the edit's acknowledge (the pedal acks every 11 48)
  await flush();
  assert.equal(f.sent.length, 2, 'now the select goes out');
  assert.equal(done, false, "the edit's acknowledge did not answer the select");
  f.receive(buildFrame([0x14, 0x08, 0x00]));
  await select;
});

test('a missing edit acknowledge delays a preset operation by at most 300 ms', async () => {
  const f = fakes();
  f.link.edit(setParam(3, 4, 10));
  const select = f.link.presetOperation(selectPreset(1));
  await flush();
  mock.timers.tick(300);
  await flush();
  assert.equal(f.sent.length, 2);
  f.receive(buildFrame([0x14, 0x08, 0x00]));
  assert.equal(await select, true);
});

test('a read after a batch of edits waits for the last edit acknowledge (Smart Box dropped the last write)', async () => {
  const f = fakes();
  const batch = [setBlockOn(8, true), setParam(8, 1, 40), setParam(8, 2, 30)];
  batch.forEach((bytes) => f.link.edit(bytes));
  const read = (async () => {
    await f.link.drained(); // what every read-back does first: resolves when the last edit is transmitted
    return f.link.request(CURRENT_PRESET);
  })();
  f.receive(buildFrame([0x14, 0x08, 0x00])); // acknowledge of edit 1, about 1 ms later
  mock.timers.tick(20);
  f.receive(buildFrame([0x14, 0x08, 0x00])); // edit 2
  mock.timers.tick(20); // edit 3 goes out; drained() resolves
  await flush();
  assert.deepEqual(f.sent, batch.map(toHex), 'the read waits while the last edit is unacknowledged');
  f.receive(buildFrame([0x14, 0x08, 0x00])); // edit 3's acknowledge
  await flush();
  assert.equal(f.sent.length, 4, 'now the read goes out');
  assert.equal(f.log.at(-1)?.note, 'get current preset');
  f.receive(reply);
  assert.equal(toHex((await read).payload), '12 43 07 00');
});

test('a read after an edit that is never acknowledged goes out after at most 300 ms', async () => {
  const f = fakes();
  f.link.edit(setParam(8, 2, 30));
  const read = f.link.request(CURRENT_PRESET);
  await flush();
  assert.equal(f.sent.length, 1);
  mock.timers.tick(300);
  await flush();
  assert.equal(f.sent.length, 2);
  f.receive(reply);
  await read;
});

// --- uploads -----------------------------------------------------------------
import { irRenameBlob, UploadDomain } from '../src/ir-upload.ts';

const uploadAck = () => buildFrame([0x14, 0x08, 0x00]);
const flashWritten = (domain: number) => buildFrame([0x12, 0x1b, domain, 0, 0, 0]);

test('an upload sends each chunk after the previous one is acknowledged, and ends on the flash-write notice', async () => {
  const f = fakes();
  const blob = irRenameBlob(0, 'Holy'); // 22 bytes: two chunks
  let done = false;
  const upload = f.link.upload(blob, UploadDomain.IR).then(() => {
    done = true;
  });
  await flush();
  assert.equal(f.sent.length, 1);
  f.receive(uploadAck());
  await flush();
  assert.equal(f.sent.length, 2);
  f.receive(uploadAck());
  await flush();
  assert.equal(done, false, 'acknowledged is not yet written');
  f.receive(flashWritten(UploadDomain.PROFILE));
  await flush();
  assert.equal(done, false, 'a notice for another domain does not count');
  f.receive(flashWritten(UploadDomain.IR));
  await upload;
  assert.equal(f.sent.length, 2);
});

test('a chunk without acknowledge is sent again, then the upload fails after ten tries', async () => {
  const f = fakes();
  const outcome = assert.rejects(f.link.upload(irRenameBlob(0, 'X'), UploadDomain.IR), /no acknowledge for chunk 1 of 2/);
  for (let i = 0; i < 10; i++) {
    await flush();
    mock.timers.tick(1200);
  }
  await outcome;
  assert.equal(f.sent.length, 10);
  assert.equal(new Set(f.sent).size, 1, 'always the same chunk');
});

const nack = () => buildFrame([0x14, 0x08, 0x01]);

test('a chunk refused once is sent again alone, then the upload completes', async () => {
  const f = fakes();
  const blob = irRenameBlob(0, 'Holy'); // two chunks
  const upload = f.link.upload(blob, UploadDomain.IR);
  await flush();
  f.receive(nack()); // chunk 1 refused
  await flush();
  assert.equal(f.sent.length, 2, 'chunk 1 sent again');
  assert.equal(f.sent[0], f.sent[1]);
  f.receive(uploadAck());
  await flush();
  assert.equal(f.sent.length, 3, 'chunk 2 follows once, after chunk 1 is acknowledged');
  assert.notEqual(f.sent[2], f.sent[0]);
  f.receive(uploadAck());
  await flush();
  f.receive(flashWritten(UploadDomain.IR));
  await upload;
  assert.equal(f.sent.length, 3, 'no earlier chunk is ever sent again');
});

test('a chunk that times out once is sent again, the other chunks go once', async () => {
  const f = fakes();
  const upload = f.link.upload(irRenameBlob(0, 'Holy'), UploadDomain.IR);
  await flush();
  f.receive(uploadAck()); // chunk 1 ok
  await flush();
  mock.timers.tick(1200); // chunk 2: no acknowledge
  await flush();
  assert.equal(f.sent.length, 3);
  assert.equal(f.sent[1], f.sent[2]);
  f.receive(uploadAck());
  await flush();
  f.receive(flashWritten(UploadDomain.IR));
  await upload;
  assert.equal(f.sent.length, 3);
});

test('a chunk refused on every try fails after three tries naming the chunk, and sends nothing further', async () => {
  const f = fakes();
  const outcome = assert.rejects(f.link.upload(irRenameBlob(0, 'Holy'), UploadDomain.IR), /refused chunk 1 of 2 3 times/);
  for (let i = 0; i < 3; i++) {
    await flush();
    f.receive(nack());
  }
  await outcome;
  assert.equal(f.sent.length, 3);
  assert.equal(new Set(f.sent).size, 1, 'only chunk 1, never chunk 2');
});

test('without the flash-write notice the upload fails and says it was not saved', async () => {
  const f = fakes();
  const outcome = assert.rejects(f.link.upload(irRenameBlob(0, 'X'), UploadDomain.IR), /not saved.*off and on/);
  for (let i = 0; i < 2; i++) {
    await flush();
    f.receive(uploadAck());
  }
  await flush();
  mock.timers.tick(5000);
  await outcome;
});

test('the upload path only carries upload blobs for that domain', async () => {
  const f = fakes();
  await assert.rejects(f.link.upload(Uint8Array.of(0x11, 0x4a, 0, 0, 0, 0), UploadDomain.IR), /Blocked/);
  await assert.rejects(f.link.upload(Uint8Array.of(0x11, 0x23, 0, 0, 0x10, 0x0a), UploadDomain.PROFILE), /Blocked/);
  assert.equal(f.sent.length, 0);
});

test('entering the edit session sends 12 30 and goes on after any reply or one second', async () => {
  const f = fakes();
  const first = f.link.enterSession();
  await flush();
  assert.deepEqual(f.sent, [toHex(buildFrame([0x12, 0x30]))]);
  f.receive(buildFrame([0x12, 0x30, 1, 0]));
  await first;
  const second = f.link.enterSession();
  await flush();
  mock.timers.tick(1000);
  await second;
  assert.equal(f.sent.length, 2);
});

import { factoryReset, setExpFsTarget, setGlobal } from '../src/globals.ts';

test('global settings go through the edit queue, one pending value per setting', () => {
  const f = fakes();
  f.link.edit(setGlobal('inputLevel', 1));
  f.link.edit(setGlobal('inputLevel', 2));
  f.link.edit(setGlobal('inputLevel', 3));
  f.link.edit(setGlobal('monitorLevel', -4));
  f.link.edit(setExpFsTarget('fs1', 2));
  for (let i = 0; i < 5; i++) mock.timers.tick(20);
  assert.deepEqual(f.sent, [setGlobal('inputLevel', 1), setGlobal('inputLevel', 3), setGlobal('monitorLevel', -4), setExpFsTarget('fs1', 2)].map(toHex));
  assert.throws(() => f.link.edit(factoryReset()), /Blocked/);
});

test('factoryReset sends only the reset command, after queued edits', async () => {
  const f = fakes();
  f.link.edit(setGlobal('backlight', 5));
  const done = f.link.factoryReset();
  assert.deepEqual(f.sent, [toHex(setGlobal('backlight', 5))]); // not before the edit's acknowledge
  for (let i = 0; i < 20; i++) {
    mock.timers.tick(20);
    await flush();
  }
  await done;
  assert.deepEqual(f.sent, [setGlobal('backlight', 5), factoryReset()].map(toHex));
});

test('a slow multi-packet reply keeps the request alive while its packets arrive (Bluetooth)', async () => {
  const f = fakes();
  const names = 0x40;
  const pending = f.link.request(names);
  const body = [0x12, 0x40, ...new Array(21 * 10 - 2).fill(0)];
  for (let i = 0; i < 21; i++) {
    mock.timers.tick(90); // 21 packets 90 ms apart: 1.9 s, longer than one request timeout
    f.receive(buildFrame(body.slice(i * 10, i * 10 + 10), 21, i));
  }
  const frame = await pending;
  assert.equal(frame.payload.length, 210);
  assert.equal(f.sent.length, 1); // never re-sent mid-reply
});

test('queries go out one at a time: a second request waits until the first reply is in', async () => {
  const f = fakes();
  const names = f.link.request(0x40);
  const current = f.link.request(CURRENT_PRESET);
  await flush();
  assert.equal(f.sent.length, 1); // the edit buffer read must not overlap the 21-packet names reply
  f.receive(buildFrame([0x12, 0x40, 1]));
  await names;
  await flush();
  assert.equal(f.sent.length, 2);
  f.receive(reply);
  assert.equal(toHex((await current).payload), '12 43 07 00');
});

test('a failed request does not block the next one', async () => {
  const f = fakes();
  const failed = assert.rejects(f.link.request(CURRENT_PRESET), /after 3 tries/);
  const next = f.link.request(CURRENT_PRESET);
  for (let i = 0; i < 3; i++) {
    mock.timers.tick(1500);
    await flush();
  }
  await failed;
  await flush();
  f.receive(reply);
  assert.equal(toHex((await next).payload), '12 43 07 00');
});

test('three queries never overlap, even when the third arrives as the first finishes', async () => {
  const f = fakes();
  const a = f.link.request(CURRENT_PRESET);
  const b = f.link.request(0x40);
  f.receive(reply);
  await a;
  const c = f.link.request(0x45); // between a's end and b's start
  await flush();
  assert.deepEqual(f.sent.length, 2); // a and b only; c waits for b
  f.receive(buildFrame([0x12, 0x40, 1]));
  await b;
  await flush();
  assert.equal(f.sent.length, 3);
  f.receive(buildFrame([0x12, 0x45, 0]));
  await c;
});

test('a query with arguments sends them, and its reply is matched by kind', async () => {
  const f = fakes();
  const pending = f.link.request(0x4f, [8, 0, 0, 0]);
  assert.equal(f.sent[0], toHex(buildFrame([0x12, 0x4f, 8, 0, 0, 0])));
  f.receive(buildFrame([0x12, 0x4f, 0xff, 0xff, 0xff, 0xff]));
  assert.equal(toHex((await pending).payload), '12 4F FF FF FF FF');
});

test('a copy waits for its acknowledge; the tuner goes out as its exact control change', async () => {
  const f = fakes();
  const copy = f.link.presetOperation(copyPreset(48, 41));
  await flush();
  f.receive(buildFrame([0x14, 0x08, 0x00]));
  assert.equal(await copy, true);
  await f.link.setTuner(true);
  await f.link.setTuner(false);
  assert.deepEqual(f.sent.slice(1), ['B0 3A 7F', 'B0 3A 00']);
});

// Heartbeat: a read-only 12 43 probe while idle; a silent link death ends in one onDead call.
const BEAT = 5000;
const missRound = async () => {
  mock.timers.tick(BEAT);
  await flush();
  for (let i = 0; i < 3; i++) {
    mock.timers.tick(1500); // the probe's three tries
    await flush();
  }
};

test('heartbeat sends the read-only query after the interval, not before', async () => {
  const f = fakes();
  f.link.startHeartbeat(() => undefined);
  mock.timers.tick(BEAT - 1);
  await flush();
  assert.equal(f.sent.length, 0);
  mock.timers.tick(1);
  await flush();
  assert.equal(f.sent.length, 1);
  f.link.close();
});

test('heartbeat sends nothing while a request is in flight', async () => {
  const f = fakes();
  f.link.startHeartbeat(() => undefined);
  mock.timers.tick(BEAT - 1);
  const pending = f.link.request(CURRENT_PRESET);
  assert.equal(f.sent.length, 1);
  mock.timers.tick(1); // the beat is due while the request waits for its reply
  await flush();
  assert.equal(f.sent.length, 1);
  f.receive(reply);
  await pending;
  f.link.close();
});

test('heartbeat skips while canProbe says busy', async () => {
  const f = fakes();
  let busy = true;
  f.link.startHeartbeat(
    () => undefined,
    () => !busy,
  );
  mock.timers.tick(BEAT);
  await flush();
  assert.equal(f.sent.length, 0);
  busy = false;
  mock.timers.tick(BEAT);
  await flush();
  assert.equal(f.sent.length, 1);
  f.link.close();
});

test('a healthy reply resets the miss counter', async () => {
  const f = fakes();
  const dead = mock.fn();
  f.link.startHeartbeat(dead);
  await missRound(); // one miss
  mock.timers.tick(BEAT);
  await flush();
  f.receive(reply); // healthy
  await flush();
  await missRound(); // one miss again, not two in a row
  assert.equal(dead.mock.callCount(), 0);
  f.link.close();
});

test('onAnswer runs after every answered probe, never after a miss', async () => {
  const f = fakes();
  const answered = mock.fn();
  f.link.startHeartbeat(
    () => undefined,
    () => true,
    answered,
  );
  await missRound();
  assert.equal(answered.mock.callCount(), 0);
  mock.timers.tick(BEAT);
  await flush();
  f.receive(reply);
  await flush();
  assert.equal(answered.mock.callCount(), 1);
  f.link.close();
});

test('two missed probes in a row declare the link dead, once', async () => {
  const f = fakes();
  const dead = mock.fn();
  f.link.startHeartbeat(dead);
  await missRound();
  assert.equal(dead.mock.callCount(), 0);
  await missRound();
  assert.equal(dead.mock.callCount(), 1);
  const sent = f.sent.length;
  mock.timers.tick(BEAT * 4);
  await flush();
  assert.equal(dead.mock.callCount(), 1);
  assert.equal(f.sent.length, sent); // no probing after the verdict
});

test('close stops the heartbeat timer', async () => {
  const f = fakes();
  const dead = mock.fn();
  f.link.startHeartbeat(dead);
  f.link.close();
  mock.timers.tick(BEAT * 10);
  await flush();
  assert.equal(f.sent.length, 0);
  assert.equal(dead.mock.callCount(), 0);
});
