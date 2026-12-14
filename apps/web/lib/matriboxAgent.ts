/**
 * The tone assistant on the Matribox II Pro. The model picks models by the real gear they are based
 * on (the built-in catalog) and sends a whole chain or small edits; the editor checks
 * them against the catalog and sends them through its validated writes as one Undo step. Saving
 * only opens the editor's Save dialog.
 */
import {
  AMP_RETURN_CAB_ON,
  AMP_RETURN_NOTE,
  AMP_RETURN_REFUSAL,
  CHAT_INSTRUCTIONS_THOROUGH,
  TONE_STYLE_GUIDE,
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
  type TonePage,
} from '@pocket-master/core';
import { saveClause, type ToneAgent } from './assistant.ts';
import { isEmptyClone, type CloneSource } from './cloneSource.ts';
import type { PlayRig } from './playRig.ts';
import type { Lang } from './i18n.ts';
import { type ControlChange, controlPlan, MB_FS_FUNCTION_NAMES, mbControlsText } from './matriboxAssign.ts';
import { editChain, findBlock, moduleName, planTone, type ChainChange, type MbChainBlock, type ToneBlock } from './matriboxPlan.ts';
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
  /** Opens the Save dialog filled in; resolves with what the person did. */
  proposeSave(index: number, name: string): Promise<'saved' | 'cancelled'>;
  /** The 10 CLONE slot names as the unit lists them (an empty slot is "Clone n"). */
  cloneNames(): readonly string[];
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
  /** TONE3000 search, when the editor has it set up. */
  tone3000?: { signedIn(): boolean; find(query: string): Promise<TonePage> };
}

const object = (properties: Record<string, JsonSchema>, required: string[]): JsonSchema => ({ type: 'object', properties, required });
const kind = (k: string): JsonSchema => ({ type: 'string', const: k });
const BLOCK: JsonSchema = { type: 'string', description: 'Block of the loaded preset: its 1-based chain position ("2"), or its module name ("DRV") when the chain has only one' };
const MODULE: JsonSchema = { type: 'string', description: 'Module name: DYN, FREQ, WAH, DRV, AMP, CAB, IR, EQ, MOD, DLY, RVB, CLONE, FXLOOP, FXSND, FXRTN or VOL' };
const MODEL: JsonSchema = { type: 'string', description: 'Model name of that module, as the catalog lists it' };
const VALUE: JsonSchema = {
  type: ['number', 'boolean', 'string'],
  description:
    'A number in the range; for a delay Time or a Rate whose Sync is on, a tempo division name ("1/4", "1/8D", "1/4T") or its index 0..10 (never ms). For a switch, true/false or "on"/"off"; for a list, the option name. Turn Sync on first, or in the same list.',
};
const PARAMS: JsonSchema = {
  type: 'array',
  description: "Values within the ranges list_models gives; parameters not given take the model's default",
  items: object({ name: { type: 'string', description: 'Parameter name, e.g. "Gain"' }, value: VALUE }, ['name', 'value']),
};
const TONE_BLOCK = object({ module: MODULE, model: MODEL, on: { type: 'boolean', description: 'Default true' }, params: PARAMS }, ['module', 'model']);
const CHANGE: JsonSchema = {
  oneOf: [
    object({ kind: kind('parameter'), block: BLOCK, parameter: { type: 'string', description: "Parameter name of the block's model" }, value: VALUE }, ['kind', 'block', 'parameter', 'value']),
    object({ kind: kind('block'), block: BLOCK, on: { type: 'boolean' } }, ['kind', 'block', 'on']),
    object({ kind: kind('model'), block: BLOCK, model: MODEL }, ['kind', 'block', 'model']),
    object({ kind: kind('add'), module: MODULE, model: MODEL, position: { type: 'integer', description: '1-based chain position; default: the end' }, on: { type: 'boolean' }, params: PARAMS }, [
      'kind',
      'module',
      'model',
    ]),
    object({ kind: kind('remove'), block: BLOCK }, ['kind', 'block']),
    object({ kind: kind('move'), block: BLOCK, position: { type: 'integer', description: 'New 1-based chain position' } }, ['kind', 'block', 'position']),
    object({ kind: kind('volume'), value: { type: 'integer', minimum: 0, maximum: 100, description: "The preset's patch volume" } }, ['kind', 'value']),
    object({ kind: kind('bpm'), value: { type: 'integer', minimum: MB_BPM_MIN, maximum: MB_BPM_MAX, description: "The preset's tempo, in BPM" } }, ['kind', 'value']),
  ],
};
const FOOTSWITCH: JsonSchema = { type: 'string', description: 'A, B, C or D' };
const CONTROL: JsonSchema = {
  oneOf: [
    object({ kind: kind('footswitch'), footswitch: FOOTSWITCH, block: BLOCK, toggles: { type: 'boolean', description: 'Default true; false stops it' } }, ['kind', 'footswitch', 'block']),
    object(
      {
        kind: kind('footswitch_function'),
        footswitch: FOOTSWITCH,
        function: { type: 'string', description: `What the switch runs, one of: ${MB_FS_FUNCTION_NAMES.join(', ')}. "CTRL n" toggles the blocks in CTRL n` },
        hold: { type: 'boolean', description: 'true: the long press (default: the press)' },
      },
      ['kind', 'footswitch', 'function'],
    ),
    object({ kind: kind('ctrl'), ctrl: { type: 'integer', minimum: 1, maximum: 4 }, block: BLOCK, member: { type: 'boolean', description: 'Default true; false takes it out' } }, [
      'kind',
      'ctrl',
      'block',
    ]),
    object(
      {
        kind: kind('expression'),
        entry: {
          type: 'integer',
          minimum: 1,
          maximum: 9,
          description: '1-3: EXP 1 mode A (the usual heel-toe pedal, 1 is volume by default); 4-6: EXP 1 mode B (after the toe switch, e.g. wah); 7-9: EXP 2',
        },
        block: BLOCK,
        parameter: { type: 'string', description: "Parameter name of the block's model" },
        min: { type: 'number', description: 'Heel end, 0..100 % of the range (default 0)' },
        max: { type: 'number', description: 'Toe end, 0..100 % (default 100), not below min' },
      },
      ['kind', 'entry', 'block', 'parameter'],
    ),
    object(
      {
        kind: kind('quick_knob'),
        knob: { type: 'integer', minimum: 1, maximum: 3 },
        target: { type: 'string', description: 'A block (as above), or "BPM", "volume" or "none"' },
        parameter: { type: 'string', description: 'Parameter name, for a block' },
      },
      ['kind', 'knob', 'target'],
    ),
  ],
};
const NONE: JsonSchema = { type: 'object', properties: {} };

export const MB_CHAT_TOOLS: readonly ChatTool[] = [
  {
    name: 'get_preset',
    description: "The preset loaded on the Matribox: name, chain in signal order, each block's model, the gear it is based on, on/off and parameter values with ranges.",
    parameters: NONE,
  },
  {
    name: 'list_models',
    description: "The models asked for, with the gear each is based on and every parameter's range and default. Give models (the ones you picked) to keep it short; modules alone lists all of theirs.",
    parameters: object({ models: { type: 'array', items: MODEL }, modules: { type: 'array', items: MODULE } }, []),
  },
  {
    name: 'build_tone',
    description:
      "Replaces the loaded preset's chain with these blocks, in signal order (input to output, 1 to 12), each with its model, on/off and values. Live only: nothing is saved. Everything is checked before anything is sent. Returns the preset as it now is.",
    parameters: object({ blocks: { type: 'array', items: TONE_BLOCK } }, ['blocks']),
  },
  {
    name: 'edit_preset',
    description:
      'Small changes to the loaded preset (blocks, patch volume, BPM), applied in order (each names blocks as the chain is after the changes before it); a new model starts at its defaults. Live only: nothing is saved. Returns the preset as it now is.',
    parameters: object({ changes: { type: 'array', items: CHANGE } }, ['changes']),
  },
  {
    name: 'get_controls',
    description:
      'The live controls of the loaded preset: what footswitches A-D run in stomp mode (and the blocks they toggle), the blocks in CTRL 1-4, what quick knobs 1-3 edit, and the expression-pedal entries (block, parameter, heel..toe %).',
    parameters: NONE,
  },
  {
    name: 'set_controls',
    description:
      'Sets live controls of the loaded preset, in order: a footswitch toggling a block (stomp mode, through the CTRL it runs), what a footswitch runs, CTRL 1-4 membership, an expression-pedal entry on a parameter (heel..toe %), a quick knob on a parameter, BPM or the volume. Everything is checked before anything is sent; live only, saved with the preset; all are sent together. Not in Undo. Returns the controls as they now are.',
    parameters: object({ changes: { type: 'array', items: CONTROL } }, ['changes']),
  },
  { name: 'undo_edit', description: "Undoes the last change to the sound (the editor's Undo, also the person's own edits). Nothing is saved.", parameters: NONE },
  {
    name: 'save_preset',
    description:
      'Proposes saving the sound to a preset slot under a name: the editor opens its Save dialog filled in, backs the slot up and saves only if the person confirms. Only when the person asked to save.',
    parameters: object({ slot: { type: 'string', description: 'Preset label, 1A..60D (four per bank)' }, name: { type: 'string', description: 'Preset name, 1..16 printable ASCII characters' } }, [
      'slot',
      'name',
    ]),
  },
  { name: 'list_clones', description: 'The names of the 10 CLONE slots (capture slots) of the Matribox; an empty slot shows as empty.', parameters: NONE },
  {
    name: 'search_tone3000',
    description:
      "Searches TONE3000 for NAM amp/pedal captures (only when the person is signed in to TONE3000 in the editor's Clones panel). Returns id, title, creator, gear, number of models and link; credit TONE3000 and the creator when you recommend one.",
    parameters: object({ query: { type: 'string', description: 'What to look for, e.g. "Mesa Rectifier"' } }, ['query']),
  },
  {
    name: 'upload_clone',
    description:
      "Proposes writing a NAM capture (.nam) or a .clo to a CLONE slot, for gear the unit has no model of: the editor's Clones panel opens filled in, converts it (about half a minute) and writes only if the person confirms the overwrite. Give exactly one source: url, or toneId (with modelId when the tone has several models).",
    parameters: object(
      {
        slot: { type: 'integer', description: 'CLONE slot, 1..10', minimum: 1, maximum: MB_CLONE_SLOTS },
        name: { type: 'string', description: 'Capture name, 1..16 printable ASCII characters' },
        url: { type: 'string', description: 'https link to a .nam or .clo the person gave' },
        toneId: { type: 'integer', description: 'TONE3000 tone id, from search_tone3000' },
        modelId: { type: 'integer', description: 'TONE3000 model id of that tone (needed only when it has several)' },
      },
      ['slot', 'name'],
    ),
  },
  {
    name: 'set_drums',
    description:
      "The Matribox's drum machine, for practice: play or stop it, pick a rhythm, set its tempo and volume (all optional; none just reads it). It plays on top of the guitar; nothing is saved to a preset. Returns the state the unit reads back.",
    parameters: object(
      {
        play: { type: 'boolean', description: 'true starts the beat, false stops it' },
        rhythm: {
          type: 'string',
          description: `A style (${MB_DRUM_GENRES.map((g) => g.name).join(', ')}: its first rhythm) or a rhythm name, e.g. "Rock 2", "Hard Rock", "Shuffle", "Funk 3", "Bossanova 1", "Reggae 1", "4/4" (Metronome: 1/4 to 9/8)`,
        },
        bpm: { type: 'integer', minimum: MB_DRUM_BPM_MIN, maximum: MB_DRUM_BPM_MAX, description: "The drums' own tempo (it stops following the preset tempo)" },
        follow_tempo: { type: 'boolean', description: "true: the drums follow the preset's (or the global) tempo instead of their own" },
        volume: { type: 'integer', minimum: 0, maximum: 100 },
      },
      [],
    ),
  },
];

/** The tools that change the sound (or open the Save dialog or the Clones panel). */
const ACTS = new Set(['build_tone', 'edit_preset', 'set_controls', 'undo_edit', 'save_preset', 'upload_clone']);

const INSTRUCTIONS = [
  'You are the tone assistant of an editor for the Sonicake Matribox II Pro guitar multi-effects. The person usually describes a sound (an artist, a record, a song, or words like "warmer").',
  'Work out the gear used on the reference (pedals, amp, cabinet, effects) and pick the models whose origin, the real gear they are based on, matches it: the first message lists every model with its origin. Then build the chain with one build_tone, in signal order, with sensible values; first call list_models with the models you picked, or leave their parameters at their defaults.',
  'When the person will play the tone live, or names footswitches, the expression pedal or the knobs, set them with set_controls after the chain (e.g. EXP 1 mode B on the wah position, footswitch B toggling the delay, quick knob 1 on the drive gain) and say which does what.',
  TONE_STYLE_GUIDE,
  "Shape the sound with the amp's own tone controls first; an EQ block is for small corrections (bands within ±12) unless the person asks for more.",
  'The unit\'s DSP is limited: past it the Matribox shows "System overloaded" and switches every block off. Keep chains lean (usually 5 to 9 blocks, at most 2 CAB/IR/CLONE).',
  'For adjustments ("warmer", "less gain") use edit_preset, which also sets the patch volume (kind volume) and the tempo (kind bpm). Values must be within the ranges given. With Sync on, a delay Time is a tempo division (1/4, 1/8D, 1/4T...), never ms; turning Sync on makes it 1/4 and off restores the default ms. Say what you did in the same terms as the values.',
  'Do not ask for details the person did not give: make reasonable choices, say briefly what you chose and why, naming the real gear, and invite them to ask for adjustments by ear.',
  'The editor shows every change live, and the person can undo. Nothing is stored until save_preset, which opens the editor\'s Save dialog for the person to confirm; propose it only when the person asks to save (e.g. "on 12A"). Never say a tone is saved unless save_preset answered that the person saved it.',
  "Use one of the person's own IRs (listed by name when filled) when they name it or it matches the reference cabinet.",
  'The person\'s own captures (NAM captures of real amps and pedals in the CLONE slots, listed in the first message by their names) usually sound fuller and more real than the built-in AMP models: when a capture\'s name matches the amp or drive the reference calls for, or its close family, use that CLONE model in place of the AMP model and say so; never use a capture of different gear just because it is there. After a capture put a CAB/IR only when the sound needs a cabinet (see how the person plays) and the name does not say it holds the speaker ("full rig", "cab"); a capture already boosted ("TS", "808", "boosted" in the name) needs no boost before it, otherwise keep the drive or boost the reference uses. For amps played cranked (Plexi, JCM800, AC30), get the drive from the amp gain and the boost, not from cuts.',
  'For gear the unit has no model of, find a NAM capture (search_tone3000, or a link the person gives) and propose it with upload_clone: the editor opens its Clones panel to convert it (about half a minute) and the person confirms the overwrite of the CLONE slot. Never say a capture is written unless upload_clone says the person wrote it.',
  'To practise ("play a rock beat at 100 BPM"), start the drum machine with set_drums: rhythm, bpm and play: true in one call; say which rhythm plays.',
  'Use as few calls as possible: build_tone and edit_preset already return the resulting preset. Answer in two to four short sentences.',
].join(' ');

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

/** How many CAB or IR blocks of the chain are on. */
const cabsOn = (catalog: MbCatalog, chain: readonly MbChainBlock[]): number => chain.filter((b) => b.on && ['CAB', 'IR'].includes(moduleName(catalog, b.moduleIndex))).length;

/** Whether a change swaps the model of a CAB or IR that is on, as the chain stands just before it. */
function swapsCabOn(catalog: MbCatalog, chain: readonly MbChainBlock[], changes: readonly ChainChange[]): boolean {
  return changes.some((c, i) => {
    if (c.kind !== 'model') return false;
    const before = i === 0 ? chain : editChain(catalog, chain, changes.slice(0, i));
    return cabsOn(catalog, [before[findBlock(catalog, before, c.block)]!]) > 0;
  });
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
  const { preset, catalog, lang } = host.snapshot();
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
      if (host.rig?.() === 'amp-return' && cabsOn(catalog, built) > 0) throw new Error(AMP_RETURN_REFUSAL);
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
      if (host.rig?.() === 'amp-return' && (cabsOn(catalog, next) > cabsOn(catalog, preset.chain) || swapsCabOn(catalog, preset.chain, changes))) throw new Error(AMP_RETURN_REFUSAL);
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
    case 'list_clones': {
      const names = host.cloneNames();
      return Array.from({ length: MB_CLONE_SLOTS }, (_, i) => `CLONE ${i + 1}: ${isEmptyClone(i, names[i] ?? '') ? '(empty)' : (names[i] ?? '').trim()}`).join('\n');
    }
    case 'search_tone3000': {
      if (!host.tone3000) throw new Error('TONE3000 is not set up in this editor.');
      const query = String(field(args, 'query') ?? '').trim();
      if (!query) throw new Error('query must not be empty');
      if (!host.tone3000.signedIn()) throw new Error('the person is not signed in to TONE3000: ask them to sign in to TONE3000 in the Clones panel, then search again.');
      return tonesFound(await host.tone3000.find(query));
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
const filledClones = (host: MbAgentHost): readonly MbFilledSlot[] => host.cloneNames().flatMap((name, i) => (isEmptyClone(i, name) ? [] : [{ model: mbDefaultCloneName(i), name: name.trim() }]));

const slotsText = (slots: readonly MbFilledSlot[]): string => slots.map((s) => `- ${s.model}: "${s.name}"`).join('\n');

export function matriboxAgent(host: MbAgentHost): ToneAgent {
  return {
    tools: host.tone3000 ? MB_CHAT_TOOLS : MB_CHAT_TOOLS.filter((t) => t.name !== 'search_tone3000'),
    acts: ACTS,
    instructions: (thorough) => (thorough ? `${INSTRUCTIONS} ${CHAT_INSTRUCTIONS_THOROUGH}` : INSTRUCTIONS),
    catalog: (thorough) => {
      const { catalog } = host.snapshot();
      return mbCatalogText(catalog, {
        detail: thorough ? 'full' : 'compact',
        rig: host.rig?.() ?? 'full',
        filledClones: filledClones(host),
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
        `Loaded preset:\n${mbPresetText(preset, catalog, presetExtras(host))}`,
        captures ? `Your captures (CLONE slots):\n${captures}` : '',
        irs ? `Your IRs (IR slots):\n${irs}` : '',
      ]
        .filter(Boolean)
        .join('\n\n');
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
          return { ok: true, text: await run(host, name, args, brief) };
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
