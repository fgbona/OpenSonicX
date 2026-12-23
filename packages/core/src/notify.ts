import { CLONE_MODULE } from './catalog.ts';
import { BPM_RANGE } from './slots.ts';
import { modelOf, type Preset } from './dump.ts';
import { applyEdit, type Edit } from './edit.ts';
import { MessageType } from './queries.ts';
import { EditCommand } from './commands.ts';

const AMP_MODULE = 3;
const MODULE_COUNT = 9;
const FOOTSWITCH_STATES = 0x4e;
const PRESET_FIELD_BPM = 0x02; // 11 42 02 …: the preset BPM field
const FLASH_NOTICES = [0x02, 0x03, 0x04]; // 12 1B kinds the IR and capture flows consume themselves
const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join(' ');

/** What the screen should do about a frame the pedal sent on its own. */
export type Notification = Edit | { readonly kind: 'reread' } | { readonly kind: 'states'; readonly mask: number };

/** The preset with every block on or off as a `states` mask says (bit n = module n). */
export const applyStates = (preset: Preset, mask: number): Preset => preset.chain.reduce((p, b) => applyEdit(p, { kind: 'on', module: b.module, on: ((mask >>> b.module) & 1) === 1 }), preset);

/**
 * Turns an unsolicited frame from the pedal into what changed on it (seen on V1.3.3):
 * `12 48 module alg float` is a knob, `12 49 module on` a block switch, `12 47` a model change.
 * The layout is that of the matching set command, with type 12. Returns null for anything else,
 * including values the current preset cannot hold, so a stray frame never corrupts the screen.
 */
export function decodeNotification(payload: Uint8Array, preset: Preset): Notification | null {
  if (payload[0] !== MessageType.GET) return null;
  const view = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
  const command = payload[1];

  // 12 44: the chain was reordered on the unit. 12 1B 01 (and any kind that is not a flash-write notice) is
  // the unit announcing a change of its own; the layout is unconfirmed, so read the edit buffer instead.
  if (command === EditCommand.CHAIN) return { kind: 'reread' };
  if (command === 0x1b && !FLASH_NOTICES.includes(payload[2] ?? -1)) return { kind: 'reread' };
  if (command === EditCommand.MODEL) return { kind: 'reread' }; // the pedal applies model defaults; read them
  // 12 4E mask: a footswitch toggled blocks in stomp mode (Smart Box). The u32 is the whole on/off mask, laid out
  // like the dump's 0x3001 record (bit n = module n), checked on the owner's unit (2026-12-23, #450).
  if (command === FOOTSWITCH_STATES) return payload.length >= 6 ? { kind: 'states', mask: view.getUint32(2, true) } : { kind: 'reread' };

  // 12 42 02 20 04 00 <u32 LE>: the preset BPM changed on the unit (tap tempo, seen on the Smart Box). The
  // write is 11 42 02 20 01 00 <u16 LE>; the notice carries a u32. Field 1 (volume) is not decoded.
  if (command === EditCommand.PRESET_FIELD) {
    if (payload[2] !== PRESET_FIELD_BPM || payload.length < 10) return null;
    const bpm = view.getUint32(6, true);
    return bpm >= BPM_RANGE.min && bpm <= BPM_RANGE.max ? { kind: 'bpm', value: bpm } : null;
  }

  if (command === EditCommand.BLOCK_ON && payload.length >= 10) {
    const module = view.getUint32(2, true);
    if (module === CLONE_MODULE) return { kind: 'reread' }; // amp mode switched: AMP shows a different model now
    return module < MODULE_COUNT ? { kind: 'on', module, on: view.getUint32(6, true) !== 0 } : null;
  }

  if (command === EditCommand.PARAM && payload.length >= 14) {
    const reported = view.getUint32(2, true);
    const alg = view.getUint32(6, true);
    const value = view.getFloat32(10, true);
    if (!Number.isFinite(value)) return null;
    // Parameters of a captured amp profile live in module 9 but belong to the AMP block on screen.
    const clone = preset.ampMode === 'clone';
    const module = reported === CLONE_MODULE && clone ? AMP_MODULE : reported;
    if (reported === CLONE_MODULE && !clone) return null;
    if (reported === AMP_MODULE && clone) return null;
    const block = preset.chain.find((b) => b.module === module);
    if (!block || !modelOf(preset, block)?.params.some((p) => p.alg === alg)) return null;
    return { kind: 'param', module, alg, value };
  }
  return null;
}

/** Debug text for a 12 44 notice, assuming the Pocket Master's 11 44 layout (nine block ids, then 09). */
export function describeChainNotice(payload: Uint8Array): string {
  const body = payload.subarray(2);
  if (body.length < MODULE_COUNT + 1) return `chain notice, unexpected payload ${hex(payload)}`;
  return `chain order ${[...body.subarray(0, MODULE_COUNT)].join(' ')} (terminator ${body[MODULE_COUNT]})`;
}
