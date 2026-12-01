/**
 * A preset converted to the other pedal (core tone/): the source as each editor holds it, the
 * converted preset as a file of the target pedal's own format (the same files its export writes),
 * and reading a picked file of the other pedal. Nothing here touches React or the browser.
 */
import {
  convertPreset,
  decodePreset,
  encodePreset,
  forPedal,
  fromHex,
  PEDAL_NAMES,
  parsePresetFile,
  parsePrstFile,
  PEDAL_PRIORITY,
  presetFile,
  writeMatriboxPrst,
  type ConversionReport,
  type MbPreset,
  type PedalKind,
  type Preset,
  type PresetFile,
} from '@pocket-master/core';
import { mbPrstFileName, parseMbPresetFile } from './matriboxPresetFile.ts';

export type ConvertSource =
  | { readonly kind: 'pocket-master' | 'smart-box'; readonly preset: Preset; readonly name: string }
  | { readonly kind: 'matribox'; readonly preset: MbPreset; readonly name: string };

export interface Conversion {
  readonly source: ConvertSource;
  /** The converted preset, as the target pedal's editor holds it. */
  readonly target: ConvertSource;
  readonly report: ConversionReport;
  readonly file: { readonly text: string; readonly fileName: string; readonly type: string };
}

/** The pedals a preset of `kind` converts to: every other supported pedal. */
export const convertTargets = (kind: PedalKind): readonly PedalKind[] => PEDAL_PRIORITY.filter((k) => k !== kind);

const POCKET_NAME_LENGTH = 10;
/** A name the Pocket Master stores: printable ASCII, 1..10 characters, no outer spaces ('' when none is left). */
export const pocketName = (name: string) =>
  name
    .replace(/[^\x20-\x7e]/g, '')
    .trim()
    .slice(0, POCKET_NAME_LENGTH)
    .trim();

/** The Pocket Master (or Smart Box) preset file of a converted preset (what its Import takes). */
export const pocketFile = (preset: Preset, name: string): PresetFile => forPedal(presetFile(encodePreset(preset), pocketName(name)), preset.pedal ?? 'pocket-master');

/** The target pedal's preset and its own file format, for a converted preset. */
function asTarget(to: PedalKind, preset: Preset | MbPreset, name: string): Pick<Conversion, 'target' | 'file'> {
  if (to === 'matribox') {
    const mb = preset as MbPreset;
    return { target: { kind: 'matribox', preset: mb, name: mb.name }, file: { text: writeMatriboxPrst(mb), fileName: mbPrstFileName('Converted', mb.name), type: 'application/octet-stream' } };
  }
  const pocketPreset = preset as Preset;
  const short = pocketName(name);
  const safe = (short || 'preset').replace(/[^A-Za-z0-9_-]+/g, '_');
  return {
    target: { kind: to, preset: pocketPreset, name: short },
    file: { text: JSON.stringify(pocketFile(pocketPreset, short), null, 2), fileName: `${to}-converted-${safe}.json`, type: 'application/json' },
  };
}

/** `source` rebuilt for pedal `to` (any other supported pedal), with the report of what changed. */
export function convert(source: ConvertSource, to: PedalKind): Conversion {
  if (source.kind === to) throw new Error('A preset converts to another pedal, not to the same pedal.');
  const { preset, report } = convertPreset(source.kind, source.preset as never, source.name, to);
  return { source, report, ...asTarget(to, preset, source.name) };
}

const POCKET_MASTER_MAGIC = 'Pocket Master';

/** Reads a picked file as a preset of one pedal; throws when it is not one. Each pedal brings its reader. */
const READERS: Record<PedalKind, (bytes: Uint8Array) => ConvertSource> = {
  matribox: (bytes) => {
    const preset = parseMbPresetFile(bytes);
    return { kind: 'matribox', preset, name: preset.name };
  },
  'pocket-master': (bytes) => {
    const text = new TextDecoder().decode(bytes);
    const file = text.startsWith(POCKET_MASTER_MAGIC) ? parsePrstFile(bytes) : parsePresetFile(text);
    return { kind: 'pocket-master', preset: decodePreset(fromHex(file.payload)), name: file.name };
  },
  // Only the editor's own JSON files: no official Smart Box .prst has been seen yet.
  'smart-box': (bytes) => {
    const file = parsePresetFile(new TextDecoder().decode(bytes), 'smart-box');
    return { kind: 'smart-box', preset: decodePreset(fromHex(file.payload), 'smart-box'), name: file.name };
  },
};

/**
 * A picked file of a pedal other than `editor`'s, as a conversion source; null when it is not one
 * (the editor's own import then reports the file as usual).
 */
export function readOtherPedalFile(editor: PedalKind, bytes: Uint8Array): ConvertSource | null {
  for (const kind of PEDAL_PRIORITY) {
    if (kind === editor) continue;
    try {
      return READERS[kind](bytes);
    } catch {
      // not this pedal's file: try the next
    }
  }
  return null;
}

/** "Matribox II Pro". */
export const pedalName = (kind: PedalKind) => PEDAL_NAMES[kind];
