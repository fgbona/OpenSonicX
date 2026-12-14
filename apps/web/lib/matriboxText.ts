/**
 * The Matribox II Pro as text for the tone assistant (the catalog, a module's models, the loaded
 * preset) and what an answer changed, in the rows the Pocket Master's "What changed" uses.
 */
import {
  EQ_BANDS_NOTE,
  gainClass,
  mbAmpVoiceRange,
  mbFindModel,
  mbSameName,
  mbIsSynced,
  mbSyncName,
  mbVolumeTempo,
  MB_HIGH_CUT_OFF_HZ,
  MB_LOW_CUT_OFF_HZ,
  MB_SYNC_DIVISIONS,
  type Detail,
  type Difference,
  type MbCatalog,
  type MbGlobalState,
  type MbModel,
  type MbModule,
  type MbParam,
  type MbPreset,
} from '@pocket-master/core';
import type { Lang } from './i18n.ts';
import type { PlayRig } from './playRig.ts';
import { type CloneKind, cloneKindNote } from './cloneKind.ts';
import { mbFxidHex as fxidHex } from './matriboxLook.ts';
import { modelOf, moduleName, type MbChainBlock } from './matriboxPlan.ts';

const round = (n: number) => String(Number(n.toFixed(2)));
const isPercent = (p: MbParam) => p.min === 0 && p.max === 100;
const SYNC_NOTE = `With Sync on, a parameter that has one is a tempo division (${MB_SYNC_DIVISIONS.map((d) => d.name).join(', ')}; index 0..10), not ms or a rate.`;
/** A value as the model reads it: its division name when its sync switch is on. */
const shown = (p: MbParam, values: readonly number[]) => (mbIsSynced(p, values) ? `${mbSyncName(values[p.id] ?? Number.NaN)} (tempo division)` : round(values[p.id] ?? Number.NaN));
const withGear = (model: MbModel) => `${model.name}${model.basedOn ? ` (based on ${model.basedOn})` : ''}`;

/** An amp's gain class, as every pedal's catalog text shows it ("crunch to high gain" for a range). */
const gainOf = (mod: MbModule, m: MbModel) => {
  const range = mbAmpVoiceRange(mod, m);
  return range ? gainClass(...range) : '';
};

/**
 * A switch's or a list's options by name ("off/on", "Standard/Jumbo"), as edit_preset takes them.
 * None when the labels are numbers ("1", "2"...): the number 1 would be read as the second one.
 */
const optionLabel = (o: string) => (/^(on|off)$/i.test(o) ? o.toLowerCase() : o);
const optionNames = (p: MbParam): string | undefined => (p.options?.some((o) => Number.isNaN(Number(o))) ? p.options.map(optionLabel).join('/') : undefined);
/** The option a value stands for, by name; none for a parameter without named options. */
const optionName = (p: MbParam, value: number): string | undefined => (optionNames(p) ? optionLabel(p.options?.[Math.round((value - p.min) / p.step)] ?? '') || undefined : undefined);
/** A parameter with its options or its range and unit. */
const ranged = (p: MbParam) => `${p.name} ${optionNames(p) ?? `${round(p.min)}..${round(p.max)}${p.unit ? ` ${p.unit}` : ''}`}`;
/** The same, but only the name for a plain 0..100. */
const spec = (p: MbParam) => (isPercent(p) && !p.unit && !optionNames(p) ? p.name : ranged(p));

/** A filled CLONE or IR slot: the module's model that stands for it ("Clone 2", "IR 4") and the name the person gave it. */
export interface MbFilledSlot {
  readonly model: string;
  readonly name: string;
  /** What a CLONE capture holds (amp, full rig, pedal); unknown or missing says nothing. */
  readonly kind?: CloneKind;
}

/** "Clone 2 "JCM800" (full rig: includes a cab)". */
const heldText = (model: string, slot: Pick<MbFilledSlot, 'name' | 'kind'>): string => {
  const note = cloneKindNote(slot.kind);
  return `${model} "${slot.name}"${note ? ` (${note})` : ''}`;
};

export interface MbCatalogOptions {
  /** 'full' adds the parameters, with options, ranges and units; 'compact' (free plans, few tokens a minute) lists names only. */
  readonly detail: Detail;
  /** 'amp-return': the CAB and IR modules are left out. */
  readonly rig: PlayRig;
  /** The CLONE slots that hold a capture; the others are left out, and the module with them when none is filled. */
  readonly filledClones: readonly MbFilledSlot[];
  /** The same for the user IR slots. */
  readonly filledIrs: readonly MbFilledSlot[];
  /** 'guitar' leaves out the models voiced for bass or acoustic instruments (model-text.json's `instrument`); list_models still has them. */
  readonly instrument: 'guitar' | 'all';
}

const CABINETS = ['CAB', 'IR'];
/** What a module's heading says besides its parameters, in the full catalog. */
const MODULE_NOTES: Readonly<Record<string, string>> = {
  CAB: 'cuts in Hz: Low Cut 19 = off, High Cut 20001 = off',
  IR: "the person's own IR files",
  CLONE: "the person's own captures",
};
/** A module whose models take the parameters of another's heading when that one is listed. */
const PARAMETERS_AS: Readonly<Record<string, string>> = { IR: 'CAB' };
const LEGEND = 'Models by module: name (the gear it is based on, or what it is)';
const PARAMS_LEGEND = " [parameters]. No [...]: the module's parameters. [no A; + B]: those without A, plus B (a module parameter named in B takes B's range). Any other [...]: all the model has.";
const LEFT_OUT = 'Bass and acoustic-instrument models are left out: list_models has them.';

interface Listed {
  readonly model: MbModel;
  /** The name the person gave the slot's capture or IR file. */
  readonly holds?: string;
}

/** The models of a module the catalog lists: none of a cabinet module into an amp, only the filled slots, only guitar models. */
function listed(mod: MbModule, o: MbCatalogOptions): readonly Listed[] {
  if (o.rig === 'amp-return' && CABINETS.includes(mod.name)) return [];
  const slots = mod.name === 'CLONE' ? o.filledClones : mod.name === 'IR' ? o.filledIrs : undefined;
  if (slots) {
    return slots.flatMap((slot) => {
      const model = mod.models.find((m) => mbSameName(m.name, slot.model));
      return model ? [{ model, holds: heldText(model.name, slot) }] : [];
    });
  }
  return mod.models.filter((m) => o.instrument === 'all' || !m.instrument).map((model) => ({ model }));
}

/** A cabinet's speakers as its name ends (" 4x12"), which its gear need not say again. */
const SPEAKERS = / \d+x\d+$/;

/**
 * "SKR (Ibanez TS808)", "Plate (dense, bright plate)" for a model with no gear, 'Clone 2 "JCM800 2203"'.
 * A model that differs from another of the same gear by a word names that one: "LD2-B (as LD2-A, 2nd voicing)".
 */
function titled(mod: MbModule, models: readonly Listed[], { model, holds }: Listed): string {
  if (holds !== undefined) return holds;
  const twin = model.tag && model.basedOn && models.find((o) => !o.model.tag && o.model.basedOn === model.basedOn && gainOf(mod, o.model) === gainOf(mod, model))?.model.name;
  const speakers = SPEAKERS.exec(model.name)?.[0];
  // Gear that only repeats the name ("Volume") says nothing; nor do the speakers a cabinet's name already ends with.
  const gear = twin ? `as ${twin}` : mbSameName(model.basedOn, model.name) ? '' : speakers ? model.basedOn.replace(speakers, '') : model.basedOn;
  const about = [gear, model.tag].filter(Boolean).join(', ');
  return `${model.name}${about ? ` (${about})` : ''}`;
}

/** Parameters in order, each as `text` gives it (its name first); neighbours with the same options or range share them: "Lo End & Hi End -50..50". */
function paramList(params: readonly MbParam[], text: (p: MbParam) => string): string {
  const rest = params.map((p) => text(p).slice(p.name.length));
  // A run starts at a plain parameter, or where the one before has another range.
  const starts = params.flatMap((_, i) => (i === 0 || !rest[i] || rest[i] !== rest[i - 1] ? [i] : []));
  return starts
    .map(
      (from, k) =>
        `${params
          .slice(from, starts[k + 1])
          .map((p) => p.name)
          .join(' & ')}${rest[from]}`,
    )
    .join(', ');
}

/**
 * A model's parameters against the list `usual` (its module's heading, or none): nothing when it
 * has exactly those, else what differs ("[no Presence; + Bright off/on]") or its whole list,
 * whichever is shorter. `relates`: it was not the whole list.
 */
function paramsOf(m: MbModel, usual: readonly MbParam[]): { readonly text: string; readonly relates: boolean } {
  const whole = m.params.length ? ` [${paramList(m.params, spec)}]` : '';
  if (usual.length === 0) return { text: whole, relates: false };
  const given = new Map(usual.map((p) => [p.name, ranged(p)]));
  const gone = usual.filter((p) => !m.params.some((q) => q.name === p.name)).map((p) => p.name);
  const more = paramList(
    m.params.filter((p) => given.get(p.name) !== ranged(p)),
    (p) => (given.has(p.name) ? ranged(p) : spec(p)),
  );
  const differs = [gone.length ? `no ${gone.join(', ')}` : '', more ? `+ ${more}` : ''].filter(Boolean).join('; ');
  if (!differs) return { text: '', relates: true };
  return differs.length + 3 < whole.length ? { text: ` [${differs}]`, relates: true } : { text: whole, relates: false };
}

/** What "(parameters: ...)" adds to a heading besides the list, in characters. */
const HEADING_COST = 16;

/**
 * The parameter list a module's heading gives in the full catalog: the list of one of its models
 * that makes its line shortest, when at least half the models build on it; else none, and every
 * model lists its own.
 */
function usualParams(models: readonly Listed[]): readonly MbParam[] {
  const cost = (usual: readonly MbParam[]) => (usual.length ? HEADING_COST + paramList(usual, spec).length : 0) + models.reduce((n, { model }) => n + paramsOf(model, usual).text.length, 0);
  const lists = [...new Map(models.map(({ model }) => [model.params.map(ranged).join(','), model.params])).values()];
  const best = lists.reduce<readonly MbParam[]>((a, b) => (cost(b) < cost(a) ? b : a), []);
  return models.filter(({ model }) => paramsOf(model, best).relates).length * 2 >= models.length ? best : [];
}

const GAIN_ORDER = ['clean', 'drive', 'high-gain'];
/** Where an amp's gain class sorts: clean first, a class that spans two after its lowest. */
const gainRank = (mod: MbModule, m: MbModel): number => {
  const range = mbAmpVoiceRange(mod, m);
  return range ? GAIN_ORDER.indexOf(range[0]) * GAIN_ORDER.length + GAIN_ORDER.indexOf(range[1]) : GAIN_ORDER.length ** 2;
};

/**
 * A module's models, "; " between them. An amp's gain class is said once for the amps that share
 * it, each class on a line of its own ("- high gain: ..."), not on every amp.
 */
function modelsText(mod: MbModule, models: readonly Listed[], show: (l: Listed) => string): string {
  if (!models.some((l) => gainOf(mod, l.model))) return ` ${models.map(show).join('; ')}`;
  const ranks = [...new Set(models.map((l) => gainRank(mod, l.model)))].sort((a, b) => a - b);
  return ranks
    .map((rank) => models.filter((l) => gainRank(mod, l.model) === rank))
    .map((own) => `\n- ${gainOf(mod, own[0]!.model) || 'bass and acoustic'}: ${own.map(show).join('; ')}`)
    .join('');
}

/**
 * The models to pick from, one line a module (the amps one line a gain class), each with the gear
 * it is based on or, without one, a few words on what it is; a filled CLONE or IR slot with the
 * name the person gave it. It depends on the rig and on which slots are filled, which change
 * rarely, never on the preset: a provider can cache it. 'full' adds the parameters and the notes on
 * their ranges.
 */
export function mbCatalogText(catalog: MbCatalog, options: MbCatalogOptions): string {
  const full = options.detail === 'full';
  const modules = catalog.modules.map((mod) => ({ mod, models: listed(mod, options) })).filter(({ models }) => models.length > 0);
  const usualOf = (name: string | undefined) => usualParams(modules.find(({ mod }) => mod.name === name)?.models ?? []);
  const lines = modules.map(({ mod, models }) => {
    const byClass = models.some((l) => gainOf(mod, l.model)) ? ', by gain class' : '';
    if (!full) return `${mod.name}${byClass}:${modelsText(mod, models, (l) => titled(mod, models, l))}`;
    const as = PARAMETERS_AS[mod.name];
    const borrowed = usualOf(as);
    const usual = borrowed.length ? borrowed : usualOf(mod.name);
    const said = [MODULE_NOTES[mod.name], borrowed.length ? `parameters as ${as}` : usual.length ? `parameters: ${paramList(usual, spec)}` : ''].filter(Boolean).join('; ');
    return `${mod.name}${said ? ` (${said})` : ''}${byClass}:${modelsText(mod, models, (l) => `${titled(mod, models, l)}${paramsOf(l.model, usual).text}`)}`;
  });
  const params = modules.flatMap(({ models }) => models.flatMap(({ model }) => model.params));
  const notes = [
    full ? 'Parameters are 0..100 unless a range or options are given; give an option by its name.' : '',
    full && params.some((p) => /feedback/i.test(p.name) && p.min < 0) ? 'Feedback -100..100: positive is normal repeats.' : '',
    full && modules.some(({ mod }) => mod.name === 'EQ') ? EQ_BANDS_NOTE : '',
    full && params.some((p) => p.syncId !== undefined) ? SYNC_NOTE : '',
    options.instrument === 'guitar' && catalog.modules.some((mod) => mod.models.some((m) => m.instrument)) ? LEFT_OUT : '',
  ].filter(Boolean);
  return `${LEGEND}${full ? PARAMS_LEGEND : '.'}\n${lines.join('\n')}${notes.length ? `\n(${notes.join(' ')})` : ''}`;
}

/** What list_models narrows its answer to: only some models, and no descriptions on free plans. */
export interface MbModelsFilter {
  /** Model names (or the gear they are based on): only these are listed. */
  readonly models?: readonly string[];
  /** Leaves out the descriptions (free plans: every character counts against tokens a minute). */
  readonly brief?: boolean;
}

/** The models of `mod` that `name` names: its exact name in any module first, else its gear. */
function named(picked: readonly MbModule[], name: string): { mod: MbModule; model: MbModel }[] {
  const exact = picked.flatMap((mod) => mod.models.filter((m) => mbSameName(m.name, name)).map((model) => ({ mod, model })));
  if (exact.length > 0) return exact;
  return picked.flatMap((mod) => {
    try {
      return [{ mod, model: mbFindModel(mod, name) }];
    } catch {
      return [];
    }
  });
}

/** The models of the modules asked for (all when none), with every parameter's range (or options), unit and default and the description in `lang`. */
export function mbModelsText(catalog: MbCatalog, modules?: readonly string[], lang: Lang = 'en', filter: MbModelsFilter = {}): string {
  const find = (name: string) => {
    const found = catalog.modules.find((m) => m.name.toLowerCase() === String(name).trim().toLowerCase());
    if (!found) throw new Error(`No module "${name}". Modules: ${catalog.modules.map((m) => m.name).join(', ')}`);
    return found;
  };
  const inModules = modules?.length ? modules.map(find) : catalog.modules;
  const wanted = filter.models?.length ? filter.models.map((n) => ({ name: String(n), found: named(inModules, String(n)) })) : null;
  const keep = (mod: MbModule, m: MbModel) => !wanted || wanted.some((w) => w.found.some((f) => f.mod === mod && f.model === m));
  const picked = inModules.map((mod) => ({ mod, models: mod.models.filter((m) => keep(mod, m)) })).filter((p) => p.models.length > 0);
  const param = (m: MbModel, p: MbParam) =>
    `${ranged(p)} (default ${optionName(p, p.defaultValue) ?? round(p.defaultValue)}${p.syncId === undefined ? '' : `; a tempo division while ${m.params.find((q) => q.id === p.syncId)?.name ?? 'Sync'} is on`})`;
  const about = (m: MbModel) => (!filter.brief && m.description[lang] ? `\n  ${m.description[lang]}` : '');
  const text = picked
    .map(({ mod, models }) => [mod.name, ...models.map((m) => `- ${withGear(m)}: ${m.params.map((p) => param(m, p)).join(', ') || 'no parameters'}${about(m)}`)].join('\n'))
    .join('\n\n');
  const missing = (wanted ?? []).filter((w) => w.found.length === 0).map((w) => `"${w.name}"`);
  const notFound = missing.length ? `\n\nNo model named ${missing.join(', ')}: check the names in the first message, or call list_models with modules only.` : '';
  const synced = picked.some(({ models }) => models.some((m) => m.params.some((p) => p.syncId !== undefined)));
  return `${synced ? `${text}\n\n(${SYNC_NOTE})` : text}${notFound}`.trimStart();
}

function blockLine(catalog: MbCatalog, b: MbChainBlock, i: number, slots: readonly MbFilledSlot[]): string {
  const model = modelOf(catalog, b);
  const module = moduleName(catalog, b.moduleIndex);
  const head = `${i + 1}. ${module} ${b.on ? 'on' : 'off'}`;
  if (!model) return `${head} unknown model ${fxidHex(b.fxid)}`;
  const values = model.params
    .map((p) => (mbIsSynced(p, b.values) ? `${p.name} ${shown(p, b.values)}` : `${p.name} ${round(b.values[p.id] ?? Number.NaN)} (${round(p.min)}..${round(p.max)})`))
    .join(', ');
  // A CLONE or IR slot reads by the name the person gave it: Clone 2 "JCM800 2203".
  const held = ['CLONE', 'IR'].includes(module) ? slots.find((s) => mbSameName(s.model, model.name)) : undefined;
  return `${head} ${held ? heldText(model.name, held) : withGear(model)}${values ? `: ${values}` : ''}`;
}

const hz = (n: number) => `${round(n)} Hz`;
const signed = (n: number) => `${n > 0 ? '+' : ''}${round(n)}`;

/** The Global EQ in one line: on or off, and what it does (level, cuts, shelves and bands that are on). */
export function mbGlobalEqText({ eq, eqOn }: Pick<MbGlobalState, 'eq' | 'eqOn'>): string {
  if (!eqOn) return 'Global EQ: off';
  const part = (name: string, b: MbGlobalState['eq']['lowCut'], gain: boolean) => (b.on ? [`${name} ${hz(b.frequency)}${gain ? ` ${signed(b.gain)} dB` : ''} Q${round(b.q)}`] : []);
  const { lowCut, highCut } = eq;
  const cut = (name: string, b: typeof lowCut, off: number) => (b.on && b.frequency !== off ? [`${name} ${hz(b.frequency)}`] : []);
  const parts = [
    `level ${round(eq.level)}`,
    ...cut('Low Cut', lowCut, MB_LOW_CUT_OFF_HZ),
    ...cut('High Cut', highCut, MB_HIGH_CUT_OFF_HZ),
    ...part('low shelf', eq.lowShelf, true),
    ...eq.bands.flatMap((b) => part('band', b, true)),
    ...part('high shelf', eq.highShelf, true),
  ];
  return `Global EQ: on (${parts.join(', ')})`;
}

/** Global Tempo is known to be off: the unit ignores the editor's BPM Control Changes then. */
export const tempoOff = (g: MbPresetTextExtras['globalEq']): boolean => g?.general !== undefined && g.general.tempoOn !== 1;

export interface MbPresetTextExtras {
  /** The filled CLONE and IR slots, to name them on their block lines. */
  readonly slots?: readonly MbFilledSlot[];
  /** The host's Global EQ; none: no line. */
  readonly globalEq?: (Pick<MbGlobalState, 'eq' | 'eqOn'> & { readonly general?: Pick<MbGlobalState['general'], 'tempoOn'> }) | null;
}

/** The loaded preset: name, patch volume, BPM, chain in signal order, each block with its model, gear, on/off and values; the Global EQ when the host has it. */
export function mbPresetText(preset: Pick<MbPreset, 'name' | 'chain'> & Partial<Pick<MbPreset, 'sections'>>, catalog: MbCatalog, extras: MbPresetTextExtras = {}): string {
  const chain = preset.chain.map((b) => moduleName(catalog, b.moduleIndex)).join(' → ') || 'empty';
  const levels = mbVolumeTempo({ sections: preset.sections ?? [] });
  return [
    `Name: ${preset.name}`,
    ...(levels ? [`Patch Volume: ${levels.volume}`, `BPM: ${levels.tempo}${tempoOff(extras.globalEq) ? ' (Global Tempo off: BPM changes are not possible)' : ''}`] : []),
    `Chain: ${chain}`,
    ...preset.chain.map((b, i) => blockLine(catalog, b, i, extras.slots ?? [])),
    ...(extras.globalEq ? [mbGlobalEqText(extras.globalEq)] : []),
  ].join('\n');
}

/**
 * What changed from `before` to `after`: the chain order, then each block of `after` (matched to
 * the first unused block of its module): a new model with the values it now has, else its values
 * and its switch. Parameter rows name the model and say when the block is off.
 */
export function mbChanges(before: Pick<MbPreset, 'chain'>, after: Pick<MbPreset, 'chain'>, catalog: MbCatalog, off = 'off'): Difference[] {
  const order = (p: Pick<MbPreset, 'chain'>) => p.chain.map((b) => moduleName(catalog, b.moduleIndex)).join(' ');
  const out: Difference[] = order(before) === order(after) ? [] : [{ what: 'order', from: order(before), to: order(after) }];
  const unused = [...before.chain];
  for (const b of after.chain) {
    const at = unused.findIndex((x) => x.moduleIndex === b.moduleIndex);
    const a = at >= 0 ? unused.splice(at, 1)[0]! : null;
    const block = moduleName(catalog, b.moduleIndex);
    const model = modelOf(catalog, b);
    const title = `${block} · ${model?.name ?? fxidHex(b.fxid)}${b.on ? '' : ` (${off})`}`;
    const newModel = !a || a.fxid !== b.fxid;
    if (newModel) out.push({ block, what: 'model', from: a ? (modelOf(catalog, a)?.name ?? fxidHex(a.fxid)) : '–', to: model?.name ?? fxidHex(b.fxid) });
    for (const p of model?.params ?? []) {
      const to = shown(p, b.values);
      const from = newModel ? '–' : shown(p, a!.values);
      if (newModel || from !== to) out.push({ block: title, what: 'param', name: p.name, from, to });
    }
    if (a && !newModel && a.on !== b.on) out.push({ block, what: 'on', from: a.on ? 'on' : 'off', to: b.on ? 'on' : 'off' });
  }
  return out;
}
