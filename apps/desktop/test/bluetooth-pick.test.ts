import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickBluetoothDevice } from '../src/bluetooth-pick.ts';

const dev = (deviceId: string, deviceName: string) => ({ deviceId, deviceName });

test('a Pocket Master or Smart Box is picked by name at once', () => {
  assert.equal(pickBluetoothDevice([dev('a', 'Pocket Master')]), 'a');
  assert.equal(pickBluetoothDevice([dev('x', 'Keyboard'), dev('b', 'Smart Box BLE')]), 'b');
});

test('unknown devices are never picked, alone or several', () => {
  assert.equal(pickBluetoothDevice([dev('c', 'Sonicake')]), '');
  assert.equal(pickBluetoothDevice([dev('c', 'A'), dev('d', 'B')]), '');
  assert.equal(pickBluetoothDevice([]), '');
});
