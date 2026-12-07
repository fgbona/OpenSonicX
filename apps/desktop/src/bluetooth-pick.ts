import { pedalOfPort } from '../../../packages/core/src/pedals.ts';

export interface BleCandidate {
  readonly deviceId: string;
  readonly deviceName: string;
}

/**
 * The device to connect to, or '' to keep waiting. Electron only lists devices that match the
 * page's BLE-MIDI service filter; of those, only a known Sonicake pedal name (Pocket Master,
 * "Smart Box BLE") is taken, so a stranger's BLE-MIDI device is never connected unasked.
 */
export function pickBluetoothDevice(devices: readonly BleCandidate[]): string {
  return devices.find((d) => pedalOfPort(d.deviceName) !== null)?.deviceId ?? '';
}
