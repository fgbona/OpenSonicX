/**
 * The tone assistant on the Matribox II Pro. The model picks models by the real gear they are based
 * on (the built-in catalog) and sends a whole chain or small edits; the editor checks
 * them against the catalog and sends them through its validated writes as one Undo step. Saving
 * only opens the editor's Save dialog.
 */
import {
  AMP_RETURN_CAB_ON,
  AMP_RETURN_NOTE,
  TONE_PLAN,
  asPlayRig,
  mbRigRefusal,
  rigReport,
  EDITOR_RIG_SOURCE,
  buildInstructions,
  playerGearLine,
  checkMbCloneName,
  mbDefaultCloneName,
  isEmptyMbIr,
  checkMbPresetName,
  MB_CLONE_SLOTS,
  MB_BPM_MAX,
  MB_BPM_MIN,
  MB_DRUM_BPM_MAX,
  MB_DRUM_BPM_MIN,
  MB_DRUM_GENRES,
  mbDrumChangeOf,
  mbDrumText,
  mbSetPatchVolume,
  withMbTempo,
  mbPresetLabel,
  parseMbPresetLabel,
  type ChatTool,
  type JsonSchema,
  type MbCatalog,
  type MbDrumChange,
  type MbDrumState,
  type MbGlobalState,
  type MbPreset,
  type RigBlock,
  type TonePage,
} from '@pocket-master/core';
import { saveClause, type ToneAgent } from './assistant.ts';
import { type CloneKind, cloneKindNote } from './cloneKind.ts';
import { isEmptyClone, type CloneSource } from './cloneSource.ts';
import type { PlayRig } from './playRig.ts';
import type { Lang } from './i18n.ts';
import { type ControlChange, controlPlan, MB_FS_FUNCTION_NAMES, mbControlsText } from './matriboxAssign.ts';
import { editChain, findBlock, modelOf, moduleName, planTone, type ChainChange, type MbChainBlock, type ToneBlock } from './matriboxPlan.ts';
import { mbCatalogText, mbChanges, mbModelsText, mbPresetText, tempoOff, type MbFilledSlot } from './matriboxText.ts';

/** What the assistant needs from the Matribox editor; every method works on its current state. */
export interface MbAgentHost {
  /** `lang`: the UI language, for the model descriptions the assistant reads. */
  snapshot(): {
    readonly current: number;
    readonly preset: MbPreset;
    readonly catalog: MbCatalog;
    readonly lang?: Lang /** The Global EQ, when the editor has read it. */;
    readonly globals?: (Pick<MbGlobalState, 'eq' | 'eqOn'> & { readonly general?: Pick<MbGlobalState['general'], 'tempoOn'> }) | null;
  };
  /** Sends the chain as one Undo step; resolves with the preset as the unit has it, throws when refused. */
  apply(chain: readonly MbChainBlock[]): Promise<MbPreset>;
  /** Sends assignment writes (footswitches, CTRL, quick knobs, expression); resolves with the preset as the unit has it, throws when refused. */
  assign(frames: readonly Uint8Array[]): Promise<MbPreset>;
  /** Sets the loaded preset's tempo (the manual's MIDI Control Changes, which the unit does not answer); throws when it cannot. */
  setBpm?(bpm: number): Promise<void>;
  /** The editor's Undo; false when there is nothing to undo. */
  undo(): Promise<boolean>;
  /** The 240 presets as the unit lists them (name and style tag), in order. Without presetNames and selectPreset the assistant has no list_presets or select_preset. */
  presetNames?(): readonly { readonly name: string; readonly style?: string }[];
  /**
   * Loads preset `index` (0-based) like a click in the preset list, with its read-back. When the
   * loaded one has unsaved edits the editor asks the person first: resolves false when they keep it
   * (nothing was loaded); throws when the unit did not load it.
   */
  selectPreset?(index: number): Promise<boolean>;
  /** Opens the Save dialog filled in; resolves with what the person did. */
  proposeSave(index: number, name: string): Promise<'saved' | 'cancelled'>;
  /** The 10 CLONE slot names as the unit lists them (an empty slot is "Clone n"). */
  cloneNames(): readonly string[];
  /** What each of the 10 CLONE slots holds (amp, full rig, pedal), as the person set it; none: all unknown. */
  cloneKinds?(): readonly CloneKind[];
  /** The 20 user IR slot names as the unit lists them (an empty slot is "User IR n"); none when not read. */
  irNames?(): readonly string[];
  /**
   * Opens the Clones panel filled in (`slot` is 0-based): it loads and converts the source, and the
   * person confirms the overwrite. Resolves with what the person did; throws with the reason when
   * the source could not be loaded or converted.
   */
  proposeClone(proposal: { readonly slot: number; readonly name: string; readonly source: CloneSource }): Promise<'uploaded' | 'cancelled'>;
  /** Changes the drum machine (none: reads it); resolves with its state as the unit reads back, throws when refused. */
  drums(change: MbDrumChange | null): Promise<MbDrumState>;
  /** Where the person plays (none: headphones, PA or interface, which need a cabinet). */
  rig?(): PlayRig;
  /** The person's own gear as typed (free text). */
  gear?(): string;
  /** TONE3000 search, when the editor has it set up. */
  tone3000?: { signedIn(): boolean; find(query: string, gears?: readonly string[]): Promise<TonePage> };
}

const object = (properties: Record<string, JsonSchema>, required: string[]): JsonSchema => ({ type: 'object', properties, required });
const int = (minimum: number, maximum: number): JsonSchema => ({ type: 'integer', minimum, maximum });
// What a field means is said once, in its tool's description, and a list of changes is one object
// with a `kind` (the fields each kind takes are in the description, and checked here): a union of
// objects that repeated every field's description was most of the schemas, in every request.
const S: JsonSchema = { type: 'string' };
const B: JsonSchema = { type: 'boolean' };
const N: JsonSchema = { type: 'number' };
const INT: JsonSchema = { type: 'integer' };
const VALUE: JsonSchema = { type: ['number', 'boolean', 'string'] };
// The list is the form the schema shows; a map ({"Gain": 68}) is taken too (matriboxPlan.ts).
const PARAMS: JsonSchema = { type: 'array', items: object({ name: S, value: VALUE }, ['name', 'value']) };
const BLOCK_NOTE = 'block: its 1-based chain position ("2"), or its module name ("DRV") when the chain has only one.';
const VALUE_NOTE =
  'value: a number in the range, true/false for a switch, an option\'s name, or, with Sync on, a tempo division ("1/4", "1/8D", "1/4T"; index 0..10) for a delay Time or a Rate, never ms (turn Sync on first, or in the same call).';
const LIVE = 'Live only: nothing is saved. Returns the preset as it now is.';
const CHANGE_KINDS = ['parameter', 'block', 'model', 'add', 'remove', 'move', 'volume', 'bpm'] as const;
const CONTROL_KINDS = ['footswitch', 'footswitch_function', 'ctrl', 'expression', 'quick_knob'] as const;
const NONE: JsonSchema = { type: 'object', properties: {} };

export const MB_CHAT_TOOLS: readonly ChatTool[] = [
  {
    name: 'get_preset',
    description: "The loaded preset: name, chain in signal order, each block's model, the gear it is based on, on/off and values with ranges.",
    parameters: NONE,
  },
  {
    name: 'list_models',
    description: "The models asked for, with the gear each is based on and every parameter's range and default. Give models (the ones you picked) to keep it short; modules alone lists all of theirs.",
    parameters: object(
      { models: { type: 'array', items: S }, modules: { type: 'array', items: S, description: 'DYN, FREQ, WAH, DRV, AMP, CAB, IR, EQ, MOD, DLY, RVB, CLONE, FXLOOP, FXSND, FXRTN or VOL' } },
      [],
    ),
  },
  {
    name: 'build_tone',
    description: `Replaces the loaded preset's chain with these blocks, in signal order (input to output, 1 to 12). module and model: names as the catalog lists them; on: default true; params: those not given take the model's default. ${VALUE_NOTE} Everything is checked before anything is sent. ${LIVE}`,
    parameters: object({ tone_plan: TONE_PLAN, blocks: { type: 'array', items: object({ module: S, model: S, on: B, params: PARAMS }, ['module', 'model']) } }, ['blocks']),
  },
  {
    name: 'edit_preset',
    description: `Small changes to the loaded preset, applied in order (each names blocks as the chain is after the changes before it). kind: parameter (block, parameter, value); block (block, on); model (block, model: it starts at its defaults); add (module, model; optional on, params, and position, default the end); remove (block); move (block, position); volume (value 0..100: the patch volume); bpm (value ${MB_BPM_MIN}..${MB_BPM_MAX}: the tempo). ${BLOCK_NOTE} position is 1-based. ${VALUE_NOTE} ${LIVE}`,
    parameters: object(
      {
        tone_plan: TONE_PLAN,
        changes: {
          type: 'array',
          items: object({ kind: { type: 'string', enum: CHANGE_KINDS }, block: S, parameter: S, value: VALUE, on: B, model: S, module: S, position: INT, params: PARAMS }, ['kind']),
        },
      },
      ['changes'],
    ),
  },
  {
    name: 'get_controls',
    description:
      'The live controls of the loaded preset: what footswitches A-D run in stomp mode (and the blocks they toggle), the blocks in CTRL 1-4, what quick knobs 1-3 edit, and the expression entries (block, parameter, heel..toe %).',
    parameters: NONE,
  },
  {
    name: 'set_controls',
    description: `Sets live controls of the loaded preset, in order; use it after a tone meant for live use. kind: footswitch (footswitch A-D toggles block in stomp mode, through the CTRL it runs; toggles false stops it); footswitch_function (footswitch runs function, one of ${MB_FS_FUNCTION_NAMES.join(', ')}; "CTRL n" toggles the blocks in CTRL n; hold true: the long press); ctrl (block joins CTRL ctrl; member false takes it out); expression (entry moves block's parameter: 1-3 EXP 1 mode A, the usual heel-toe pedal, 1 is volume by default; 4-6 EXP 1 mode B, after the toe switch, e.g. wah; 7-9 EXP 2; min, max: heel and toe, 0..100 % of the range, default 0 and 100); quick_knob (knob edits parameter of target, a block; or target "BPM", "volume" or "none"). ${BLOCK_NOTE} Everything is checked before anything is sent; live only, saved with the preset, not in Undo. Returns the controls as they now are.`,
    parameters: object(
      {
        changes: {
          type: 'array',
          items: object(
            {
              kind: { type: 'string', enum: CONTROL_KINDS },
              footswitch: S,
              block: S,
              toggles: B,
              function: S,
              hold: B,
              ctrl: int(1, 4),
              member: B,
              entry: int(1, 9),
              parameter: S,
              min: N,
              max: N,
              knob: int(1, 3),
              target: S,
            },
            ['kind'],
          ),
        },
      },
      ['changes'],
    ),
  },
  { name: 'undo_edit', description: "Undoes the last change to the sound (the editor's Undo, also the person's own edits). Nothing is saved.", parameters: NONE },
  {
    name: 'save_preset',
    description:
      'Proposes saving the sound to a preset slot under a name: the editor opens its Save dialog filled in, backs the slot up and saves only if the person confirms. Only when the person asked to save.',
    parameters: object({ slot: { type: 'string', description: 'Preset label, 1A..60D' }, name: { type: 'string', description: '1..16 printable ASCII characters' } }, ['slot', 'name']),
  },
  { name: 'list_presets', description: 'The 240 presets by bank label (1A..60D, four per bank) with their style tags, the loaded one marked with *.', parameters: NONE },
  {
    name: 'select_preset',
    description: 'Loads a preset, like turning the preset knob. With unsaved changes the editor asks the person first.',
    parameters: object({ preset: { type: 'string', description: 'Preset label, 1A..60D' } }, ['preset']),
  },
  { name: 'list_clones', description: 'The names of the 10 CLONE (capture) slots; an empty slot shows as empty.', parameters: NONE },
  {
    name: 'search_tone3000',
    description:
      "Searches TONE3000 for NAM amp/pedal captures (the person must be signed in to TONE3000 in the editor's Clones panel). Returns id, title, creator, gear, number of models and link; credit TONE3000 and the creator when you recommend one.",
    parameters: object({ query: { type: 'string', description: 'e.g. "Mesa Rectifier"' } }, ['query']),
  },
  {
    name: 'upload_clone',
    description:
      "Proposes writing a NAM capture (.nam) or a .clo to a CLONE slot, for gear the unit has no model of: the editor's Clones panel opens filled in, converts it (about half a minute) and writes only if the person confirms the overwrite. name: 1..16 printable ASCII characters. Give exactly one source: url (an https link to a .nam or .clo), or toneId (the id a TONE3000 search gave; with modelId when the tone has several models).",
    parameters: object({ slot: int(1, MB_CLONE_SLOTS), name: S, url: S, toneId: INT, modelId: INT }, ['slot', 'name']),
  },
  {
    name: 'set_drums',
    description: `The drum machine, for practice: play or stop it, pick a rhythm, set its tempo and volume (all optional; none just reads it). It plays over the guitar; nothing is saved to a preset. rhythm: a style (${MB_DRUM_GENRES.map((g) => g.name).join(', ')}: its first rhythm) or a rhythm name ("Rock 2", "Shuffle", "Bossanova 1", "4/4"; Metronome: 1/4 to 9/8). bpm: the drums' own tempo; follow_tempo true: they follow the preset's (or the global) tempo instead. Returns the state the unit reads back.`,
    parameters: object({ play: B, rhythm: S, bpm: int(MB_DRUM_BPM_MIN, MB_DRUM_BPM_MAX), follow_tempo: B, volume: int(0, 100) }, []),
  },
];

/** The tools that change the sound (or open the Save dialog or the Clones panel); refused when the person loaded another preset meanwhile. */
const ACTS = new Set(['build_tone', 'edit_preset', 'set_controls', 'undo_edit', 'save_preset', 'upload_clone']);
/** Those, and the one that loads a preset itself (it is the person's request to move, so it is not refused for it). */
const ACTS_ALL = new Set([...ACTS, 'select_preset']);

/** "12A" written together, "preset 12A", or "no 12 A" right after a preposition in the save's clause. */
const LABEL_TIGHT = /\b(\d{1,2})([a-d])\b/i;
const LABEL_WORD = /\b(?:slot|preset|p)\s*(\d{1,2})\s?([a-d])\b/i;
const LABEL_AFTER = /\b(?:no|na|em|in|to|into|on)\s+(\d{1,2})\s?([a-d])\b/i;

/** The preset (0-based) a message asks to save in ("salva no 12A", "save it to 1D"), or null. */
export function askedToSaveMb(message: string): number | null {
  const clause = saveClause(message);
  const label = clause === null ? null : (LABEL_TIGHT.exec(message) ?? LABEL_WORD.exec(message) ?? LABEL_AFTER.exec(clause));
  if (!label) return null;
  try {
    return parseMbPresetLabel(`${label[1]}${label[2]}`);
  } catch {
    return null; // "61A" is not a preset
  }
}

/** Tone results, one a line, with the credit TONE3000's terms ask for. */
function tonesFound(page: TonePage): string {
  if (page.tones.length === 0) return 'No NAM captures found on TONE3000 for that search.';
  const lines = page.tones.map((t) => `- id ${t.id}: "${t.title}" by ${t.creator || 'unknown'} · gear ${t.gear || 'unknown'} · ${t.modelsCount} model${t.modelsCount === 1 ? '' : 's'} · ${t.url}`);
  return `${lines.join('\n')}\nFrom TONE3000 (tone3000.com); name TONE3000 and the creator when you recommend one.`;
}

/** A change of the preset's patch volume or tempo, not of its chain. */
type LevelChange = { readonly kind: 'volume' | 'bpm'; readonly value: number };
const isLevel = (c: { readonly kind: string }): c is LevelChange => c?.kind === 'volume' || c?.kind === 'bpm';

/** Checks the volume and BPM changes (before anything is sent): whole numbers in the ranges the MCP takes. */
function checkLevels(levels: readonly LevelChange[]): void {
  for (const c of levels) {
    const [lo, hi] = c.kind === 'volume' ? [0, 100] : [MB_BPM_MIN, MB_BPM_MAX];
    if (typeof c.value !== 'number' || !Number.isInteger(c.value) || c.value < lo || c.value > hi) throw new Error(`${c.kind} must be an integer ${lo}..${hi}, got ${String(c.value)}`);
  }
}

/** The chain as core's rig refusals see it: module and model names, on/off. */
const rigBlocks = (catalog: MbCatalog, chain: readonly MbChainBlock[]): RigBlock[] => chain.map((b) => ({ module: moduleName(catalog, b.moduleIndex), model: modelOf(catalog, b)?.name, on: b.on }));

/** How many CAB or IR blocks of the chain are on. */
const cabsOn = (catalog: MbCatalog, chain: readonly MbChainBlock[]): number => rigBlocks(catalog, chain).filter((b) => b.on && ['CAB', 'IR'].includes(b.module)).length;

/** Whether a change swaps the model of a CAB or IR that is on, as the chain stands just before it. */
function swapsCabOn(catalog: MbCatalog, chain: readonly MbChainBlock[], changes: readonly ChainChange[]): boolean {
  return changes.some((c, i) => {
    if (c.kind !== 'model') return false;
    const before = i === 0 ? chain : editChain(catalog, chain, changes.slice(0, i));
    return cabsOn(catalog, [before[findBlock(catalog, before, c.block)]!]) > 0;
  });
}

/** Core's refusal (CAB/IR or full-rig CLONE into an amp's FX return) for the chain going from `before` to `after`; throws it. */
function refuseRig(host: MbAgentHost, catalog: MbCatalog, before: readonly MbChainBlock[], after: readonly MbChainBlock[], swaps = false): void {
  const refusal = mbRigRefusal(asPlayRig(host.rig?.()), host.cloneKinds?.() ?? [], rigBlocks(catalog, before), rigBlocks(catalog, after), swaps);
  if (refusal) throw new Error(refusal);
}

const field = (args: unknown, name: string): unknown => (typeof args === 'object' && args !== null ? (args as Record<string, unknown>)[name] : undefined);

/** Exactly one source: an https `url`, or a `toneId` (with an optional `modelId`). */
function cloneSourceOf(args: unknown): CloneSource {
  const url = field(args, 'url') ?? undefined;
  const toneId = field(args, 'toneId') ?? undefined;
  const modelId = field(args, 'modelId') ?? undefined;
  if ((url === undefined) === (toneId === undefined)) throw new Error('give exactly one source: url, or toneId');
  if (url !== undefined) {
    if (typeof url !== 'string' || !/^https:\/\/\S+$/.test(url) || modelId !== undefined) throw new Error('url must be an https link (and modelId goes with toneId)');
    return { url };
  }
  if (!Number.isInteger(toneId) || (toneId as number) < 1) throw new Error('toneId must be a positive integer');
  if (modelId !== undefined && (!Number.isInteger(modelId) || (modelId as number) < 1)) throw new Error('modelId must be a positive integer');
  return modelId === undefined ? { toneId: toneId as number } : { toneId: toneId as number, modelId: modelId as number };
}

/** What the preset text needs of the host besides the preset: the filled slots' names and the Global EQ. */
const presetExtras = (host: MbAgentHost) => ({ slots: [...filledClones(host), ...filledIrs(host, host.snapshot().catalog)], globalEq: host.snapshot().globals });

async function run(host: MbAgentHost, name: string, args: unknown, brief: boolean): Promise<string> {
  const { preset, catalog, lang, current } = host.snapshot();
  const now = (p: MbPreset) => mbPresetText(p, catalog, presetExtras(host));
  switch (name) {
    case 'get_preset':
      return now(preset);
    case 'list_models':
      return mbModelsText(catalog, field(args, 'modules') as string[] | undefined, lang, { models: field(args, 'models') as string[] | undefined, brief });
    case 'build_tone': {
      const blocks = field(args, 'blocks');
      if (!Array.isArray(blocks)) throw new Error('blocks must be a list');
      const built = planTone(catalog, blocks as ToneBlock[]);
      // build_tone replaces the whole chain, so any CAB or IR left on is one more than the zero it replaces.
      refuseRig(host, catalog, [], built);
      return now(await host.apply(built));
    }
    case 'edit_preset': {
      const all = field(args, 'changes') as (ChainChange | LevelChange)[];
      if (!Array.isArray(all) || all.length === 0) throw new Error('changes must be a non-empty list');
      const levels = all.filter(isLevel);
      const changes = all.filter((c): c is ChainChange => !isLevel(c));
      checkLevels(levels);
      if (levels.some((c) => c.kind === 'bpm') && !host.setBpm) throw new Error('this editor cannot set the BPM.');
      if (levels.some((c) => c.kind === 'bpm') && tempoOff(host.snapshot().globals))
        throw new Error("Global Tempo is off on the Matribox: the BPM can only be changed with Global Tempo on (turn it on in the editor's global settings or on the unit).");
      const next = changes.length > 0 ? editChain(catalog, preset.chain, changes) : preset.chain;
      refuseRig(host, catalog, preset.chain, next, host.rig?.() === 'amp-return' && swapsCabOn(catalog, preset.chain, changes));
      // Everything is checked: the chain goes first (one Undo step), then the volume and the tempo, in the order given.
      let now_ = changes.length > 0 ? await host.apply(next) : preset;
      for (const c of levels) {
        if (c.kind === 'volume') now_ = await host.assign([mbSetPatchVolume(c.value)]);
        else {
          await host.setBpm!(c.value);
          now_ = withMbTempo(now_, c.value);
        }
      }
      return now(now_) + offNotes(catalog, next, changes);
    }
    case 'get_controls':
      return mbControlsText(preset, catalog);
    case 'set_controls': {
      const changes = field(args, 'changes');
      if (!Array.isArray(changes) || changes.length === 0) throw new Error('changes must be a non-empty list');
      // Every write is built (and every error found) before any is sent, then all go in one assign.
      return mbControlsText(await host.assign(controlPlan(catalog, preset, changes as ControlChange[])), catalog);
    }
    case 'undo_edit':
      if (!(await host.undo())) throw new Error('there is nothing to undo.');
      return now(host.snapshot().preset);
    case 'save_preset': {
      const index = parseMbPresetLabel(String(field(args, 'slot') ?? ''));
      const presetName = checkMbPresetName(String(field(args, 'name') ?? ''));
      const label = mbPresetLabel(index);
      const done = await host.proposeSave(index, presetName);
      return done === 'saved' ? `The person saved it to ${label} "${presetName}".` : `The person closed the Save dialog without saving; ${label} is unchanged.`;
    }
    case 'list_presets': {
      const lines = (host.presetNames?.() ?? []).map((p, i) => `${i === current ? '*' : ' '} ${mbPresetLabel(i).padEnd(3)} ${p.name}${p.style ? ` (${p.style})` : ''}`);
      return [`Loaded: ${mbPresetLabel(current)} "${preset.name}"`, ...lines].join('\n');
    }
    case 'select_preset': {
      const index = parseMbPresetLabel(String(field(args, 'preset') ?? '')); // a bad label throws before anything is sent
      if (!(await host.selectPreset!(index))) throw new Error(`The person kept the current preset (it has unsaved changes), so ${mbPresetLabel(index)} was not loaded.`);
      return now(host.snapshot().preset);
    }
    case 'list_clones': {
      const names = host.cloneNames();
      return Array.from({ length: MB_CLONE_SLOTS }, (_, i) => `CLONE ${i + 1}: ${isEmptyClone(i, names[i] ?? '') ? '(empty)' : (names[i] ?? '').trim()}`).join('\n');
    }
    case 'search_tone3000': {
      if (!host.tone3000) throw new Error('TONE3000 is not set up in this editor.');
      const query = String(field(args, 'query') ?? '').trim();
      if (!query) throw new Error('query must not be empty');
      if (!host.tone3000.signedIn()) throw new Error('the person is not signed in to TONE3000: ask them to sign in to TONE3000 in the Clones panel, then search again.');
      // Into an amp's FX return a full-rig capture already has a cab: ask TONE3000 for amps and pedals only.
      return tonesFound(await host.tone3000.find(query, host.rig?.() === 'amp-return' ? ['amp', 'pedal'] : undefined));
    }
    case 'upload_clone': {
      const slot = field(args, 'slot');
      if (!Number.isInteger(slot) || (slot as number) < 1 || (slot as number) > MB_CLONE_SLOTS) throw new Error(`slot must be an integer 1..${MB_CLONE_SLOTS}`);
      const cloneName = checkMbCloneName(String(field(args, 'name') ?? ''));
      const source = cloneSourceOf(args);
      const label = `CLONE ${slot}`;
      const done = await host.proposeClone({ slot: (slot as number) - 1, name: cloneName, source });
      return done === 'uploaded' ? `The person wrote "${cloneName}" to ${label}.` : `The person closed the Clones dialog; ${label} is unchanged.`;
    }
    case 'set_drums':
      return mbDrumText(
        await host.drums(
          mbDrumChangeOf({ play: field(args, 'play'), rhythm: field(args, 'rhythm'), bpm: field(args, 'bpm'), followTempo: field(args, 'follow_tempo'), volume: field(args, 'volume') }),
        ),
      );
    default:
      throw new Error(`unknown tool "${name}"`);
  }
}

/** A note per block a parameter or model change touched that stays off: models tune a block and forget it is off. */
function offNotes(catalog: MbCatalog, chain: readonly MbChainBlock[], changes: readonly ChainChange[]): string {
  const at = changes.flatMap((c) => {
    if (c.kind !== 'parameter' && c.kind !== 'model') return [];
    try {
      return [findBlock(catalog, chain, c.block)];
    } catch {
      return []; // the block moved or went: no note rather than a wrong one
    }
  });
  return [...new Set(at)]
    .filter((i) => !chain[i]!.on)
    .map((i) => `\n\nNote: block ${i + 1} (${moduleName(catalog, chain[i]!.moduleIndex)}) is off, so these changes are not heard. Turn it on if it should be heard.`)
    .join('');
}

/**
 * The filled user IR slots by the model name build_tone takes ("IR 3": "V30 4x12"), empty slots left
 * out. The catalog names slot n "IR n" (fxid low byte n-1); the unit's default name is "User IR n".
 */
function filledIrs(host: MbAgentHost, catalog: MbCatalog): readonly MbFilledSlot[] {
  const models = catalog.modules.find((m) => m.name === 'IR')?.models ?? [];
  return (host.irNames?.() ?? []).flatMap((name, i) => {
    const model = models.find((m) => (m.fxid & 0xff) === i)?.name;
    return model && !isEmptyMbIr(i, name) ? [{ model, name: name.trim() }] : [];
  });
}

/** The filled CLONE slots by the model name build_tone takes ("Clone 2": "Plexi"); empty slots left out. */
const filledClones = (host: MbAgentHost): readonly MbFilledSlot[] =>
  host.cloneNames().flatMap((name, i) => (isEmptyClone(i, name) ? [] : [{ model: mbDefaultCloneName(i), name: name.trim(), kind: host.cloneKinds?.()[i] }]));

const slotsText = (slots: readonly MbFilledSlot[]): string => slots.map((s) => `- ${s.model}: "${s.name}"${cloneKindNote(s.kind) ? ` (${cloneKindNote(s.kind)})` : ''}`).join('\n');

export function matriboxAgent(host: MbAgentHost): ToneAgent {
  const hidden = new Set([...(host.tone3000 ? [] : ['search_tone3000']), ...(host.presetNames && host.selectPreset ? [] : ['list_presets', 'select_preset'])]);
  const tools = MB_CHAT_TOOLS.filter((t) => !hidden.has(t.name));
  const names = tools.map((t) => t.name);
  return {
    tools,
    acts: ACTS_ALL,
    // Only the tools this request offers are named: without TONE3000 set up, nothing sends the model to search it.
    instructions: (thorough) => buildInstructions('matribox', names, thorough ? 'full' : 'compact'),
    catalog: (thorough) => {
      const { catalog } = host.snapshot();
      return mbCatalogText(catalog, {
        detail: thorough ? 'full' : 'compact',
        rig: host.rig?.() ?? 'full',
        // Into an amp's FX return a full-rig capture is not offered: it has a cab in it.
        filledClones: filledClones(host).filter((c) => !(host.rig?.() === 'amp-return' && c.kind === 'full-rig')),
        filledIrs: filledIrs(host, catalog),
        instrument: 'guitar',
      });
    },
    state: () => {
      const { catalog, preset } = host.snapshot();
      const intoAmp = host.rig?.() === 'amp-return';
      const captures = slotsText(filledClones(host));
      const irs = slotsText(filledIrs(host, catalog));
      return [
        intoAmp ? AMP_RETURN_NOTE : '',
        intoAmp && cabsOn(catalog, preset.chain) > 0 ? AMP_RETURN_CAB_ON : '',
        playerGearLine(host.gear?.()),
        `Loaded preset:\n${mbPresetText(preset, catalog, presetExtras(host))}`,
        captures ? `Your captures (CLONE slots):\n${captures}` : '',
        irs ? `Your IRs (IR slots):\n${irs}` : '',
      ]
        .filter(Boolean)
        .join('\n\n');
    },
    report: () => {
      const { catalog, preset } = host.snapshot();
      const kinds = host.cloneKinds?.() ?? [];
      const clones = host.cloneNames().flatMap((name, slot) => (isEmptyClone(slot, name) ? [] : [{ slot, name: name.trim(), kind: kinds[slot] ?? 'unknown' }]));
      return rigReport({ rig: asPlayRig(host.rig?.()), gear: host.gear?.(), cabOn: cabsOn(catalog, preset.chain) > 0, clones }, EDITOR_RIG_SOURCE);
    },
    // One call with the models picked: `modules` with several modules answers with every model of each.
    modelsHint: 'Model names are not repeated after the first message: before changing models, call list_models once with the models you want, e.g. {"models": ["BRIT-LD", "SKR2"]}.',
    runner: (brief = false) => {
      // The preset this message works on: the person loading another one stops the sound changes.
      let working = host.snapshot().current;
      return async (name, args) => {
        const s = host.snapshot();
        if (name === 'get_preset') working = s.current;
        if (ACTS.has(name) && s.current !== working) {
          return {
            ok: false,
            text: `Error: the preset changed to ${mbPresetLabel(s.current)} "${s.preset.name}" while you were working (the person loaded it). Call get_preset and check the request still applies before changing anything.`,
          };
        }
        try {
          const text = await run(host, name, args, brief);
          if (name === 'select_preset') working = host.snapshot().current; // the preset this message works on is the one it loaded
          return { ok: true, text };
        } catch (error) {
          return { ok: false, text: `Error: ${error instanceof Error ? error.message : String(error)}` };
        }
      };
    },
    watch: (off) => {
      const before = host.snapshot();
      return (moved) => {
        const after = host.snapshot();
        return before.current !== after.current && !moved.saved ? undefined : mbChanges(before.preset, after.preset, after.catalog, off);
      };
    },
    offerSave: (message) => {
      const index = askedToSaveMb(message);
      if (index === null) return null;
      void host.proposeSave(index, host.snapshot().preset.name.trim());
      return mbPresetLabel(index);
    },
  };
}
