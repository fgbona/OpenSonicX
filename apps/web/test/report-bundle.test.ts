import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { LogEntry } from '@pocket-master/core';
import { buildReport, issueUrl, mbFirmwareLine, REPORT_LOG_LINES, type ReportInput } from '../lib/reportBundle.ts';

const entry = (id: number): LogEntry => ({ id, time: Date.UTC(2026, 0, 1, 12, 0, 0, id), dir: id % 2 ? 'TX' : 'RX', hex: `F0 ${id.toString(16).padStart(4, '0')} F7`, note: 'SysEx' });
const base: ReportInput = {
  appVersion: '1.7.0',
  desktop: false,
  userAgent: 'Mozilla/5.0 (X11; Linux) Chrome/142',
  pedal: 'Matribox II Pro',
  connection: 'usb',
  firmware: 'V1.3.3',
  log: [entry(1), entry(2)],
  preset: { name: 'Clean Sparkle', chain: [{ module: 'DRV', on: true }] },
  presetName: 'Clean Sparkle',
  now: new Date('2026-11-30T10:00:00Z'),
};

test('the report names version, runtime, pedal, connection, firmware, log and preset', () => {
  const r = buildReport(base);
  for (const s of [
    'App version: 1.7.0',
    'Runs in: browser',
    'Chrome/142',
    'Pedal: Matribox II Pro',
    'Connection: USB',
    'Firmware: V1.3.3',
    'Preset name: Clean Sparkle',
    'F0 0001 F7',
    '"module": "DRV"',
  ]) {
    assert.ok(r.includes(s), s);
  }
  assert.match(buildReport({ ...base, desktop: true, connection: 'ble' }), /desktop app[\s\S]*Bluetooth/);
});

test('only the newest log lines are kept', () => {
  const log = Array.from({ length: REPORT_LOG_LINES + 50 }, (_, i) => entry(i + 1));
  const r = buildReport({ ...base, log });
  assert.equal(r.split('\n').filter((l) => /^\d\d:\d\d:\d\d\.\d{3} (TX|RX) /.test(l)).length, REPORT_LOG_LINES);
  assert.ok(r.includes(`last ${REPORT_LOG_LINES} of ${REPORT_LOG_LINES + 50} lines`));
  assert.ok(!r.includes(log[0]!.hex));
  assert.ok(r.includes(log.at(-1)!.hex));
});

test('settings, keys and binary data never reach the report', () => {
  // What the editor keeps in the browser: AI keys, a Tone3000 token. The builder has no input for them.
  const settings = { anthropicKey: 'sk-ant-FAKE-SECRET-123', tone3000Token: 'tok-FAKE-456', email: 'someone@example.com' };
  const r = buildReport({ ...base, preset: { name: 'X', audio: new Uint8Array([1, 2, 3]), raw: new Float32Array(4) } });
  for (const v of Object.values(settings)) assert.ok(!r.includes(v));
  assert.ok(!r.includes('audio') && !r.includes('raw'));
  assert.ok(buildReport({ ...base, pedal: null, firmware: null, preset: null, presetName: null }).includes('none connected'));
});

test('the issue link carries a short title only', () => {
  assert.equal(issueUrl('Matribox II Pro'), 'https://github.com/fgbona/OpenSonicX/issues/new?template=bug.yml&title=%5BMatribox%20II%20Pro%5D%20');
  assert.ok(issueUrl(null).length < 120);
});

test('the Matribox firmware line says what the format check found', () => {
  assert.equal(mbFirmwareLine(undefined), null);
  assert.match(mbFirmwareLine(null)!, /^format matches V1\.2\.2/);
  assert.equal(mbFirmwareLine(['drum: 12 bytes, expected 10']), 'unknown: format differs from V1.2.2 (drum: 12 bytes, expected 10)');
});
