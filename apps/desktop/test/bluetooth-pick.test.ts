import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickBluetoothDevice } from '../src/bluetooth-pick.ts';

const dev = (deviceId: string, deviceName: string) => ({ deviceId, deviceName });

test('a Pocket Master or Smart Box is picked by name at once', () => {
  assert.equal(pickBluetoothDevice([dev('a', 'Pocket Master')], false), 'a');
  assert.equal(pickBluetoothDevice([dev('x', 'Keyboard'), dev('b', 'Smart Box BLE')], false), 'b');
});

test('an unknown name waits, then a lone device is taken once settled', () => {
  assert.equal(pickBluetoothDevice([dev('c', 'Sonicake')], false), '');
  assert.equal(pickBluetoothDevice([dev('c', 'Sonicake')], true), 'c');
});

test('several unknown devices are never guessed', () => {
  assert.equal(pickBluetoothDevice([dev('c', 'A'), dev('d', 'B')], true), '');
  assert.equal(pickBluetoothDevice([], true), '');
});
