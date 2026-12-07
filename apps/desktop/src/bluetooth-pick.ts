import { pedalOfPort } from '../../../packages/core/src/pedals.ts';

export interface BleCandidate {
  readonly deviceId: string;
  readonly deviceName: string;
}

/**
 * The device to connect to, or '' to keep waiting. Electron only lists devices that match the
 * page's BLE-MIDI service filter, so a known Sonicake name (Pocket Master, "Smart Box BLE") wins at
 * once; with `settled`, a lone device of any name is taken (an unconfirmed advertised name).
 * ponytail: lone-device guess; with several unknown names the user gets nothing, add a chooser then.
 */
export function pickBluetoothDevice(devices: readonly BleCandidate[], settled: boolean): string {
  const known = devices.find((d) => pedalOfPort(d.deviceName) !== null);
  if (known) return known.deviceId;
  return (settled && devices.length === 1 && devices[0]?.deviceId) || '';
}
