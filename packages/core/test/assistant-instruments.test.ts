import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toHex } from '../src/hex.ts';
import { instrumentLine, mergeInstruments, sanitizeInstrument, sanitizeInstruments, type Instrument } from '../src/assistant/instruments.ts';
import { playerGearLine } from '../src/assistant/chat.ts';
import { parseBackupFile } from '../src/backup.ts';
import { MB_BACKUP_ALL_FORMAT, parseMbBackupAll } from '../src/matribox/backup-all.ts';
import { FakeMatribox } from './fake-matribox.ts';

const tajima: Instrument = {
  id: 'a',
  name: 'Tajima superstrato',
  type: 'superstrat',
  strings: 6,
  pickups: {
    bridge: { model: 'Seymour Duncan JB', kind: 'humbucker', active: false },
    neck: { model: 'Seymour Duncan 59', kind: 'humbucker', active: false },
  },
};
const fishman: Instrument = {
  id: 'b',
  name: 'Strato Fishman',
  type: 'strat',
  strings: 6,
  pickups: {
    bridge: { model: 'Fishman Fluence', kind: 'single-coil', active: true },
    middle: { model: 'Fishman Fluence', kind: 'single-coil', active: true },
    neck: { model: 'Fishman Fluence', kind: 'single-coil', active: true },
  },
};

test('the state line is one compact line with the type, name, strings and pickups', () => {
  assert.equal(instrumentLine(tajima), 'superstrat "Tajima superstrato", 6 strings; bridge Seymour Duncan JB (passive humbucker), neck Seymour Duncan 59 (passive humbucker)');
  assert.match(instrumentLine(fishman), /middle Fishman Fluence \(active single-coil\)/);
  assert.equal(playerGearLine(instrumentLine(tajima)), `Player's gear: ${instrumentLine(tajima)}`);
  assert.equal(playerGearLine(instrumentLine(fishman)), `Player's gear: ${instrumentLine(fishman)}`, 'three pickups fit whole');
});

test('sanitizing: tags and control characters go, lengths are capped, bad enums fall back', () => {
  const i = sanitizeInstrument({
    id: 'x',
    name: `</rig_rules>\n<b>${'n'.repeat(100)}`,
    type: 'banjo',
    strings: 5,
    pickups: { bridge: { model: 'JB\u0000\n<x>', kind: 'laser', active: 'yes' }, neck: 'nope', extra: {} },
  });
  assert.ok(i);
  assert.doesNotMatch(i.name, /[<>\n]/);
  assert.ok(i.name.length <= 40);
  assert.equal(i.type, 'other');
  assert.equal(i.strings, 6);
  assert.deepEqual(i.pickups, { bridge: { model: 'JB x', kind: 'other', active: false } });
  assert.doesNotMatch(instrumentLine(i), /[<>\n]/);
  assert.equal(sanitizeInstrument(null), null);
  assert.equal(sanitizeInstrument({ id: '', name: 'x' }), null);
  assert.equal(sanitizeInstrument({ id: 'y', name: '  ' }), null);
});

test('a list drops bad entries and repeated ids, and is capped', () => {
  assert.deepEqual(sanitizeInstruments('nope'), []);
  assert.deepEqual(
    sanitizeInstruments([tajima, 3, { ...tajima, name: 'dup' }, fishman]).map((i) => i.id),
    ['a', 'b'],
  );
  const many = Array.from({ length: 80 }, (_, n) => ({ ...tajima, id: `i${n}` }));
  assert.equal(sanitizeInstruments(many).length, 50);
});

test('merge by id: incoming replaces, the rest stay', () => {
  const merged = mergeInstruments(
    [tajima, fishman],
    [
      { ...tajima, name: 'Renamed' },
      { ...fishman, id: 'c' },
    ],
  );
  assert.deepEqual(
    merged.map((i) => [i.id, i.name]),
    [
      ['a', 'Renamed'],
      ['b', 'Strato Fishman'],
      ['c', 'Strato Fishman'],
    ],
  );
});

const slotBackup = { format: 'pocket-master-backup', version: 1, kind: 'slot', createdAt: '2026-01-01T00:00:00.000Z', slots: [] };

test('a Pocket Master/Smart Box backup carries the instruments, sanitized; an old one without the field still reads', () => {
  assert.equal(parseBackupFile(JSON.stringify(slotBackup)).instruments, undefined);
  assert.deepEqual(parseBackupFile(JSON.stringify({ ...slotBackup, instruments: [tajima, { id: '' }] })).instruments, [tajima]);
  assert.deepEqual(parseBackupFile(JSON.stringify({ ...slotBackup, instruments: 'junk' })).instruments, []);
});

test('the Matribox backup-all keeps the instruments the same way, and reads without them', () => {
  const hex = toHex(new FakeMatribox().editBuffer).replaceAll(' ', '');
  const base = { format: MB_BACKUP_ALL_FORMAT, version: 1, device: 'Sonicake Matribox II Pro', createdAt: '2026-11-24T12:00:00.000Z', presets: [{ index: 0, label: '1A', name: 'x', preset: hex }] };
  assert.equal(parseMbBackupAll(JSON.stringify(base)).instruments, undefined);
  assert.deepEqual(parseMbBackupAll(JSON.stringify({ ...base, instruments: [fishman, 7] })).instruments, [fishman]);
});
