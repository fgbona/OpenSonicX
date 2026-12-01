import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PEDAL_PRIORITY, parseMbPreset, toHex } from '@pocket-master/core';
import { FakeMatribox } from '../../../packages/core/test/fake-matribox.ts';
import { backupFromSlot } from '../lib/matribox.ts';
import { convert, convertTargets, type ConvertSource } from '../lib/convertPreset.ts';
import { backupPreset, withoutMbBackup } from '../lib/matriboxBackups.ts';

test('convertTargets lists every other supported pedal, derived from the pedal list', () => {
  for (const kind of PEDAL_PRIORITY) {
    assert.deepEqual(
      convertTargets(kind),
      PEDAL_PRIORITY.filter((k) => k !== kind),
    );
  }
  assert.deepEqual(convertTargets('pocket-master'), ['matribox', 'smart-box']);
  assert.deepEqual(convertTargets('matribox'), ['pocket-master', 'smart-box']);
});

test('convert takes its target explicitly and refuses the source pedal itself', () => {
  const preset = parseMbPreset(new FakeMatribox().editBuffer);
  const source: ConvertSource = { kind: 'matribox', preset, name: preset.name };
  assert.equal(convert(source, 'pocket-master').target.kind, 'pocket-master');
  assert.throws(() => convert(source, 'matribox'), /same pedal/);
});

test('a Matribox backup gives back the preset it holds, and removing one leaves the rest', () => {
  const data = new FakeMatribox().editBuffer;
  const a = backupFromSlot(3, data, '2026-12-01T10:00:00.000Z');
  const b = backupFromSlot(4, data, '2026-12-01T11:00:00.000Z');
  assert.equal(toHex(backupPreset(a).sections[0]!.body), toHex(parseMbPreset(data).sections[0]!.body));
  assert.deepEqual(withoutMbBackup([b, a], b), [a]);
  assert.deepEqual(withoutMbBackup([b, a], backupFromSlot(9, data, '2026-12-01T12:00:00.000Z')), [b, a]);
});
