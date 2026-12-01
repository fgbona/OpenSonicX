/**
 * convert_preset: a preset file of one pedal as a preset file of the other, through core's
 * pedal-agnostic tone. Pure: no pedal is involved, and nothing is written to disk.
 */
import {
  convertPreset,
  decodePreset,
  encodePreset,
  fromHex,
  MB_PRESET_SIZE,
  parseMatriboxPrst,
  parseMbPreset,
  parsePresetFile,
  presetFile,
  writeMatriboxPrst,
  type ConversionReport,
  type PedalKind,
} from '@pocket-master/core';

const POCKET_NAME_LENGTH = 10;
const pocketName = (name: string) =>
  name
    .replace(/[^\x20-\x7e]/g, '')
    .trim()
    .slice(0, POCKET_NAME_LENGTH)
    .trim();

/** A Matribox .prst (base64 text) or a slot backup of the editor and this server (`{ device, preset: hex }`). */
function readMatribox(text: string) {
  if (!text.trimStart().startsWith('{')) return parseMatriboxPrst(text);
  const json = JSON.parse(text) as { preset?: unknown };
  const bytes = typeof json.preset === 'string' ? fromHex(json.preset) : new Uint8Array();
  if (bytes.length !== MB_PRESET_SIZE) throw new Error('not a Matribox .prst or slot backup');
  return parseMbPreset(bytes);
}

export interface ConvertedFile {
  readonly to: PedalKind;
  readonly format: 'pocket-master-preset (JSON)' | 'Matribox .prst (base64)';
  readonly content: string;
  readonly report: ConversionReport;
}

/** `text` (a preset file of pedal `from`: Pocket Master JSON, Matribox .prst or slot backup) as the other pedal's file. */
export function convertPresetFile(from: PedalKind, text: string, name?: string): ConvertedFile {
  if (from === 'pocket-master') {
    const file = parsePresetFile(text);
    const { preset, report } = convertPreset('pocket-master', decodePreset(fromHex(file.payload)), name ?? file.name, 'matribox');
    return { to: 'matribox', format: 'Matribox .prst (base64)', content: writeMatriboxPrst(preset), report };
  }
  const source = readMatribox(text);
  const label = pocketName(name ?? source.name);
  const { preset, report } = convertPreset('matribox', source, label, 'pocket-master');
  return { to: 'pocket-master', format: 'pocket-master-preset (JSON)', content: JSON.stringify(presetFile(encodePreset(preset), label)), report };
}
