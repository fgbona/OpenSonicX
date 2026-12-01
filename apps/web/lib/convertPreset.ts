/**
 * A preset converted to the other pedal (core tone/): the source as each editor holds it, the
 * converted preset as a file of the target pedal's own format (the same files its export writes),
 * and reading a picked file of the other pedal. Nothing here touches React or the browser.
 */
import {
  convertPreset,
  decodePreset,
  encodePreset,
  fromHex,
  PEDAL_NAMES,
  parsePresetFile,
  parsePrstFile,
  presetFile,
  writeMatriboxPrst,
  type ConversionReport,
  type MbPreset,
  type PedalKind,
  type Preset,
  type PresetFile,
} from '@pocket-master/core';
import { mbPrstFileName, parseMbPresetFile } from './matriboxPresetFile.ts';

export type ConvertSource = { readonly kind: 'pocket-master'; readonly preset: Preset; readonly name: string } | { readonly kind: 'matribox'; readonly preset: MbPreset; readonly name: string };

export interface Conversion {
  readonly source: ConvertSource;
  /** The converted preset, as the target pedal's editor holds it. */
  readonly target: ConvertSource;
  readonly report: ConversionReport;
  readonly file: { readonly text: string; readonly fileName: string; readonly type: string };
}

/** The pedal a preset of `kind` converts to (two pedals so far). */
export const otherPedal = (kind: PedalKind): PedalKind => (kind === 'pocket-master' ? 'matribox' : 'pocket-master');

const POCKET_NAME_LENGTH = 10;
/** A name the Pocket Master stores: printable ASCII, 1..10 characters, no outer spaces ('' when none is left). */
export const pocketName = (name: string) =>
  name
    .replace(/[^\x20-\x7e]/g, '')
    .trim()
    .slice(0, POCKET_NAME_LENGTH)
    .trim();

/** The Pocket Master preset file of a converted preset (what its Import and preset library take). */
export const pocketFile = (preset: Preset, name: string): PresetFile => presetFile(encodePreset(preset), pocketName(name));

export function convert(source: ConvertSource): Conversion {
  if (source.kind === 'pocket-master') {
    const { preset, report } = convertPreset('pocket-master', source.preset, source.name, 'matribox');
    const file = { text: writeMatriboxPrst(preset), fileName: mbPrstFileName('Converted', preset.name), type: 'application/octet-stream' };
    return { source, target: { kind: 'matribox', preset, name: preset.name }, report, file };
  }
  const { preset, report } = convertPreset('matribox', source.preset, source.name, 'pocket-master');
  const name = pocketName(source.name);
  const safe = (name || 'preset').replace(/[^A-Za-z0-9_-]+/g, '_');
  const file = { text: JSON.stringify(pocketFile(preset, name), null, 2), fileName: `pocket-master-converted-${safe}.json`, type: 'application/json' };
  return { source, target: { kind: 'pocket-master', preset, name }, report, file };
}

const POCKET_MASTER_MAGIC = 'Pocket Master';

/**
 * A picked file of the pedal other than `editor`'s, as a conversion source; null when it is not one
 * (the editor's own import then reports the file as usual).
 */
export function readOtherPedalFile(editor: PedalKind, bytes: Uint8Array): ConvertSource | null {
  try {
    if (editor === 'pocket-master') {
      const preset = parseMbPresetFile(bytes);
      return { kind: 'matribox', preset, name: preset.name };
    }
    const text = new TextDecoder().decode(bytes);
    const file = text.startsWith(POCKET_MASTER_MAGIC) ? parsePrstFile(bytes) : parsePresetFile(text);
    return { kind: 'pocket-master', preset: decodePreset(fromHex(file.payload)), name: file.name };
  } catch {
    return null;
  }
}

/** "Matribox II Pro". */
export const pedalName = (kind: PedalKind) => PEDAL_NAMES[kind];
