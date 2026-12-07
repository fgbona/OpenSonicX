/** Text the assistant reads: the loaded preset, and the models a block offers. */
import { catalogFor, findCloneModel, modelsFor, type ParamSpec, type PocketPedal } from '../catalog.ts';
import type { Preset } from '../dump.ts';
import { onFootswitch } from '../edit.ts';
import { groupModels } from '../model-guide.ts';
import { ampVoiceRange, modelInfo } from '../model-info.ts';
import { blockModelLabel } from '../model-label.ts';
import { presetLabel } from '../presets.ts';
import { modelChoices, type SlotNames } from '../resolve.ts';

export function formatPreset(index: number, name: string, preset: Preset, slots: SlotNames, modified: boolean | null): string {
  const head = [
    `${presetLabel(index)} "${name}"`,
    `volume ${preset.volume ?? '?'}`,
    `amp mode: ${preset.ampMode === 'clone' ? 'captured profile' : 'amp model'}`,
    `unsaved changes: ${modified === null ? 'unknown' : modified ? 'yes' : 'no'}`,
  ].join(' · ');
  const chain = `Chain: ${preset.chain.map((b) => b.label).join(' → ')}`;
  const width = Math.max(...preset.chain.map((b) => b.label.length));
  const blocks = preset.chain.map((b) => {
    const model = blockModelLabel(b, preset.ampMode, slots.irNames, slots.profileNames);
    const params = b.params.map((p) => `${p.name} ${p.display}`).join(', ');
    return `${b.label.padEnd(width)}  ${b.on ? 'on ' : 'off'}  ${model}${params ? `: ${params}` : ''}`;
  });
  const switches = preset.footswitch
    ? [
        `Footswitches: ${(['fs1', 'fs2'] as const)
          .map(
            (fs) =>
              `${fs.toUpperCase()} toggles ${
                preset.chain
                  .filter((b) => onFootswitch(preset, fs, b.module))
                  .map((b) => b.label)
                  .join(', ') || 'nothing'
              }`,
          )
          .join(' · ')}`,
      ]
    : [];
  return [head, chain, ...blocks, ...switches].join('\n');
}

export function formatModels(blockKey: string, label: string, slots: SlotNames, pedal?: PocketPedal, grouped = false): string {
  const line = (choice: ReturnType<typeof modelChoices>[number]) => {
    const catalogModel = choice.clone ? findCloneModel(choice.code) : modelsFor(blockKey, catalogFor(pedal)).find((m) => m.code === choice.code);
    const info = catalogModel ? modelInfo(blockKey, catalogModel.name) : undefined;
    const text = [choice.basedOn ? `based on ${choice.basedOn}.` : '', choice.clone ? 'Captured profile loaded on the pedal.' : (info?.about ?? '')].filter(Boolean).join(' ');
    const params = (catalogModel?.params ?? []).map(formatParamSpec).join(', ');
    return `- ${choice.name}${text ? `: ${text}` : ''}${params ? `\n    params: ${params}` : ''}`;
  };
  const choices = modelChoices(blockKey, slots, pedal);
  // Grouped by sound type, in the order and with the names the editor's model menu shows.
  const body = grouped
    ? groupModels(blockKey, choices, 'en')
        .map((g) => `${g.name ?? 'Other'}:\n${g.models.map(line).join('\n')}`)
        .join('\n\n')
    : choices.map(line).join('\n');
  return `${label} models:\n${body}`;
}

/**
 * The same choices in one line each, for the chat's first message: the name, what it is based on
 * (or, without one, the short description) and the parameter names, with a range only when it is
 * not 0..100. Groq's free plan allows 8,000 tokens a minute; list_models gives the full text.
 */
export function formatModelsCompact(blockKey: string, label: string, slots: SlotNames, pedal?: PocketPedal): string {
  const lines = modelChoices(blockKey, slots, pedal).map((choice) => {
    const catalogModel = choice.clone ? findCloneModel(choice.code) : modelsFor(blockKey, catalogFor(pedal)).find((m) => m.code === choice.code);
    const about = choice.clone
      ? 'captured profile'
      : choice.basedOn
        ? [choice.basedOn, gainTag(blockKey, catalogModel?.name), blockKey === 'amp' ? fullSentence(catalogModel ? modelInfo(blockKey, catalogModel.name)?.about : undefined) : undefined]
            .filter(Boolean)
            .join('; ')
        : firstSentence(catalogModel ? modelInfo(blockKey, catalogModel.name)?.about : undefined);
    const params = (catalogModel?.params ?? []).map(compactParam).join(', ');
    return `- ${choice.name}${about ? ` (${about.replace(/\.$/, '')})` : ''}${params ? `: ${params}` : ''}`;
  });
  return `${label} models:\n${lines.join('\n')}`;
}

const GAIN_TAGS = { clean: 'clean', drive: 'crunch', 'high-gain': 'high gain' } as const;

/** "crunch", or "crunch to high gain" for a range: the gain class as every pedal's catalog text shows it. */
export const gainClass = (lo: keyof typeof GAIN_TAGS, hi: keyof typeof GAIN_TAGS = lo): string => (lo === hi ? GAIN_TAGS[lo] : `${GAIN_TAGS[lo]} to ${GAIN_TAGS[hi]}`);

/**
 * An amp's gain character next to its gear ("Marshall JCM800; crunch to high gain"), so a model stages
 * gain for a style without knowing every amp. A model without gear shows its description, which already says it.
 */
function gainTag(blockKey: string, model: string | undefined): string | undefined {
  const range = blockKey === 'amp' && model ? ampVoiceRange(model) : undefined;
  return range && gainClass(...range);
}

/** An amp's description up to its first full stop (keeps "; " clauses such as "when cranked"). */
const fullSentence = (text: string | undefined) => text?.split(/\. /)[0]?.replace(/\.$/, '');

/** "Bass overdrive with clean blend. Added after…" → "Bass overdrive with clean blend". */
const firstSentence = (text: string | undefined) => text?.split(/[.:;] /)[0];

const compactParam = (p: ParamSpec): string => (p.type === undefined && (p.min ?? 0) === 0 && (p.max ?? 100) === 100 && !p.unit ? p.name : formatParamSpec(p));

export function formatParamSpec(p: ParamSpec): string {
  if (p.type === 'switch') return `${p.name} on/off`;
  if (p.type === 'select') return `${p.name} (${(p.options ?? []).join('/')})`;
  return `${p.name} ${p.min ?? 0}..${p.max ?? 100}${p.unit ? ` ${p.unit}` : ''}`;
}
