/** The Matribox II Pro's device-wide settings in words, for matribox_get_global_settings (read only). */
import { MB_HIGH_CUT_OFF_HZ, MB_LOW_CUT_OFF_HZ, type MbEqBand, type MbGlobalState, mbFsFunctionName } from '@pocket-master/core';

const pick = (names: readonly string[], value: number) => names[value] ?? `unknown (${value})`;
const onOff = (value: number) => (value ? 'on' : 'off');
const db = (value: number) => `${value} dB`;
const signed = (value: number) => `${value > 0 ? '+' : ''}${round(value)}`;
const round = (value: number) => Math.round(value * 100) / 100;
/** A MIDI channel: -1 off (outputs only), 0 Omni, 1..16. */
const channel = (value: number) => (value < 0 ? 'off' : value === 0 ? 'Omni' : `channel ${value}`);

function exp2(jack: number, fs1: number, fs2: number): string {
  if (jack === 1) return `one footswitch (${mbFsFunctionName(fs1)})`;
  if (jack === 2) return `two footswitches (1: ${mbFsFunctionName(fs1)}, 2: ${mbFsFunctionName(fs2)})`;
  return pick(['expression pedal'], jack);
}

function eqText({ eq, eqOn }: Pick<MbGlobalState, 'eq' | 'eqOn'>): string {
  if (!eqOn) return 'Global EQ: off';
  const cut = (name: string, band: MbEqBand, off: number) => (band.on && band.frequency !== off ? [`${name} ${round(band.frequency)} Hz`] : []);
  const band = (name: string, b: MbEqBand) => (b.on ? [`${name} ${round(b.frequency)} Hz ${signed(b.gain)} dB Q ${round(b.q)}`] : []);
  return [
    `Global EQ: on, level ${round(eq.level)}`,
    ...cut('low cut', eq.lowCut, MB_LOW_CUT_OFF_HZ),
    ...band('low shelf', eq.lowShelf),
    ...eq.bands.flatMap((b, i) => band(`band ${i + 1}`, b)),
    ...band('high shelf', eq.highShelf),
    ...cut('high cut', eq.highCut, MB_HIGH_CUT_OFF_HZ),
  ].join('; ');
}

export function describeMatriboxGlobals(state: MbGlobalState): string {
  const g = state.general;
  const clockOut = [g.clockOut & 1 ? 'TRS' : null, g.clockOut & 2 ? 'USB' : null].filter((o) => o !== null).join(' and ') || 'off';
  return [
    'Matribox II Pro global settings (they affect every preset; read only here, change them in the editor or on the unit):',
    `Input: ${pick(['A.GT', 'E.GT', 'Line'], g.inputMode)}, level ${db(g.inputLevel)}, AUX level ${g.auxLevel}`,
    `Footswitch mode: ${pick(['Stomp', 'Preset'], g.currentMode)}; Bank Sel Mode: ${pick(['Wait', 'Initial'], g.bankMode)}; Auto CAB ${onOff(g.autoCab)}`,
    // The unit answers 0 while it has no BPM, and FF FF for a BPM never set.
    `Global Tempo: ${g.tempoOn ? `on, ${g.tempoBpm} BPM` : 'off'}`,
    `MIDI in: TRS ${channel(g.midiInTrs)}, USB ${channel(g.midiInUsb)}, source ${pick(['TRS Only', 'USB Only', 'Mixed'], g.midiSource)}`,
    `MIDI out: TRS ${channel(g.midiOutTrs)}, USB ${channel(g.midiOutUsb)}; clock source ${pick(['internal', 'TRS only', 'USB only', 'external', 'mixed'], g.clockSource)}, clock out ${clockOut}`,
    `USB audio: rec level ${db(g.usbRecLevel)}, monitor level ${db(g.usbMonitorLevel)}, AUX to USB ${onOff(g.usbRecAux)}, rec L ${g.usbRecWetL ? 'processed' : 'dry'}, rec R ${g.usbRecWetR ? 'processed' : 'dry'}`,
    `EXP 2 jack: ${exp2(g.exp2Jack, g.extFs1, g.extFs2)}`,
    `Screen brightness: ${g.brightness} %`,
    eqText(state),
  ].join('\n');
}
