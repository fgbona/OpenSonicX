import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toHex, type BackupFile, type SlotBackup } from '@pocket-master/core';
import { FakePedal } from '../../../packages/core/test/fake-pedal.ts';
import { backupPedal, slotPedal, withInferredPedal } from '../lib/backupPedal.ts';

const hex = (bytes: Uint8Array) => toHex(bytes).replace(/ /g, '');
const pmPayload = hex(new FakePedal().slots[30]!);
const sbPayload = hex(new FakePedal({ smartBox: true }).slots[30]!);
const slot = (payload: string, pedal?: 'smart-box'): SlotBackup => ({ index: 30, label: 'P31', name: 'M2c', payload, ...(pedal ? { pedal } : {}) });
const file = (slots: SlotBackup[]): BackupFile => ({ format: 'pocket-master-backup', version: 1, kind: slots.length > 1 ? 'session' : 'slot', createdAt: '2026-12-01T10:00:00.000Z', slots });

test('a slot with the pedal field is that pedal', () => {
  assert.equal(slotPedal(slot(sbPayload, 'smart-box')), 'smart-box');
});

test('an older slot without the field is inferred from its models', () => {
  assert.equal(slotPedal(slot(pmPayload)), 'pocket-master');
  assert.equal(slotPedal(slot(sbPayload)), 'smart-box'); // Smart Box-only model codes
});

test('a payload neither pedal can decode is unknown', () => {
  assert.equal(slotPedal(slot('00')), 'unknown');
  assert.equal(slotPedal(slot('zz')), 'unknown');
});

test('a backup file is the pedal its slots agree on, unknown when they disagree', () => {
  assert.equal(backupPedal(file([slot(pmPayload), slot(pmPayload)])), 'pocket-master');
  assert.equal(backupPedal(file([slot(sbPayload, 'smart-box'), slot(sbPayload)])), 'smart-box');
  assert.equal(backupPedal(file([slot(pmPayload), slot(sbPayload, 'smart-box')])), 'unknown');
  assert.equal(backupPedal(file([])), 'unknown');
});

test('an inferred Smart Box backup gets the field (so it restores on a Smart Box); others are unchanged', () => {
  const old = file([slot(sbPayload)]);
  assert.deepEqual(
    withInferredPedal(old).slots.map((s) => s.pedal),
    ['smart-box'],
  );
  assert.equal(old.slots[0]!.pedal, undefined); // not mutated
  const pm = file([slot(pmPayload)]);
  assert.equal(withInferredPedal(pm), pm);
});
