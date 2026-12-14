/**
 * The tone tools as the editor's chat offers them to a model, and their runner. The editor
 * implements ToneHost on its own state, so the model's edits are the editor's edits: they show on
 * screen, go through its busy lock and Undo/Redo, and saving opens its Save dialog. Parameters of
 * the tools shared with the MCP server match its frozen contract (apps/mcp/test/fixtures).
 */
import type { PocketPedal } from '../catalog.ts';
import type { Preset } from '../dump.ts';
import type { Edit } from '../edit.ts';
import { applyEdit } from '../edit.ts';
import { presetLabel, USER_PRESETS } from '../presets.ts';
import { MB_SYNC_DIVISIONS } from '../matribox/sync.ts';
import { modelChoices, parsePresetLabel, resolveBlock, type ModelChoice, type SlotNames } from '../resolve.ts';
import { encodeName, userIrSlot } from '../slots.ts';
import { toEdit, type Change } from './change.ts';
import { formatModels, formatModelsCompact, formatPreset, modelNames } from './format.ts';
import { TONE_STYLE_GUIDE } from './style.ts';

export interface ToneSnapshot {
  readonly index: number;
  readonly name: string;
  readonly preset: Preset;
  readonly slots: SlotNames;
  readonly modified: boolean | null;
  /** Names of the 100 presets. */
  readonly names: readonly string[];
}

/** What the chat needs from the editor. Every method reads or acts on the editor's current state. */
export interface ToneHost {
  snapshot(): ToneSnapshot;
  /** Sends edits as one step; throws a readable Error when the editor refuses (busy). */
  applyEdits(edits: readonly Edit[]): Promise<void>;
  /** The editor's Undo; false when there is nothing to undo. */
  undo(): Promise<boolean>;
  revert(): Promise<void>;
  /** Loads a preset through the editor's own confirmation; false when the person kept the current one. */
  selectPreset(index: number): Promise<boolean>;
  /** Opens the Save dialog filled in; resolves with what the person did. */
  proposeSave(index: number, name: string): Promise<'saved' | 'cancelled'>;
  /** Where the person plays: 'amp-return' (into an amp's FX return or a real cab: no CAB/IR) or 'full' (default). */
  rig?(): 'full' | 'amp-return';
}

export interface JsonSchema {
  readonly type?: string | readonly string[];
  readonly description?: string;
  readonly properties?: Readonly<Record<string, JsonSchema>>;
  readonly required?: readonly string[];
  readonly items?: JsonSchema;
  readonly oneOf?: readonly JsonSchema[];
  readonly const?: string;
  readonly minimum?: number;
  readonly maximum?: number;
}

export interface ChatTool {
  readonly name: string;
  readonly description: string;
  readonly parameters: JsonSchema;
}

const BLOCK: JsonSchema = { type: 'string', description: 'Block label: NR, FX1, DRV, AMP, IR, EQ, FX2, DLY or RVB' };
// One lookup for every block a tone changes: a call per block ran a Smart Box tone out of requests.
const BLOCKS: JsonSchema = { type: 'string', description: 'Block labels, comma-separated ("AMP, DRV")' };
const SLOT: JsonSchema = { type: 'string', description: 'Preset label, e.g. "P09" (user presets are P01..P50, factory presets F01..F50)' };
const NONE: JsonSchema = { type: 'object', properties: {} };
const object = (properties: Record<string, JsonSchema>, required: string[]): JsonSchema => ({ type: 'object', properties, required });
const kind = (k: string): JsonSchema => ({ type: 'string', const: k });

const CHANGE: JsonSchema = {
  oneOf: [
    object(
      {
        kind: kind('parameter'),
        block: BLOCK,
        parameter: { type: 'string', description: 'Parameter name of the block\'s current model, as get_preset shows it (e.g. "Gain")' },
        value: { type: ['number', 'boolean', 'string'], description: "A number in the parameter's range, true/false for a switch, or an option name" },
      },
      ['kind', 'block', 'parameter', 'value'],
    ),
    object({ kind: kind('block'), block: BLOCK, on: { type: 'boolean' } }, ['kind', 'block', 'on']),
    object({ kind: kind('model'), block: BLOCK, model: { type: 'string', description: 'Model name from list_models; for AMP, a captured profile name selects clone mode' } }, [
      'kind',
      'block',
      'model',
    ]),
    object({ kind: kind('move'), block: BLOCK, position: { type: 'integer', description: '1-based position in the chain; DRV, AMP, IR and EQ move together' } }, ['kind', 'block', 'position']),
    object({ kind: kind('volume'), value: { type: 'integer', minimum: 0, maximum: 100, description: 'Preset volume 0..100' } }, ['kind', 'value']),
  ],
};

/** The Smart Box's changes add the preset BPM and the footswitch assignments (the Pocket Master has neither). */
const SMART_BOX_CHANGE: JsonSchema = {
  oneOf: [
    ...(CHANGE.oneOf ?? []),
    object({ kind: kind('bpm'), value: { type: 'integer', minimum: 40, maximum: 260 } }, ['kind', 'value']),
    object({ kind: kind('footswitch'), footswitch: { type: 'string', description: 'FS1 or FS2' }, block: BLOCK, on: { type: 'boolean' } }, ['kind', 'footswitch', 'block', 'on']),
  ],
};

export const CHAT_TOOLS: readonly ChatTool[] = [
  {
    name: 'get_preset',
    description: 'The preset loaded on the pedal: name, volume, amp mode, unsaved-changes flag, chain order and every block with its model, on/off state and parameter values.',
    parameters: NONE,
  },
  { name: 'list_presets', description: 'Names of all 100 presets (P01..P50 user, F01..F50 factory).', parameters: NONE },
  {
    name: 'list_models',
    description:
      'Every model of the blocks named (all without block), with the gear it is based on, a description and parameter ranges. The first message lists them: pick from it. Later messages: call it once with every block to change.',
    parameters: object({ block: BLOCKS }, []),
  },
  {
    name: 'edit_preset',
    description:
      "Changes the sound right away, in the edit buffer only (nothing is saved). Changes apply in order and are all checked before any is sent, so a model change can be followed by that model's parameters. Names match ignoring case; a bad name or value sends nothing, and every failing change comes back with the valid choices: fix them all and resend. Returns the preset as it now is.",
    parameters: object({ changes: { type: 'array', items: CHANGE } }, ['changes']),
  },
  {
    name: 'undo_edit',
    description: "Undoes the last change to the sound (the editor's Undo, also the person's own knob turns). Call it again to go further back. Nothing is saved.",
    parameters: NONE,
  },
  { name: 'revert_preset', description: 'Reloads the loaded preset from its slot, discarding every unsaved change.', parameters: NONE },
  {
    name: 'select_preset',
    description: 'Loads a preset, like turning the preset knob. If the current one has unsaved changes the editor asks the person first.',
    parameters: object({ preset: SLOT }, ['preset']),
  },
  {
    name: 'save_preset',
    description:
      'Proposes saving the sound to a user slot (P01..P50) under a name: the editor opens its Save dialog filled in, backs the slot up and saves only if the person confirms. Only when the person asked to save.',
    parameters: object({ slot: SLOT, name: { type: 'string', description: 'Preset name, 1..10 printable ASCII characters' } }, ['slot', 'name']),
  },
];

export { TONE_STYLE_GUIDE };

/** Said in the state of every request when the person plays into an amp's FX return (the "Rig" option, every pedal). */
export const AMP_RETURN_NOTE = "How the person plays: into a real amp's FX return (its power amp and speaker are the cabinet), so put no CAB or IR blocks and say so.";

/** Said after AMP_RETURN_NOTE when the loaded preset already has a CAB or IR on: the assistant is told, nothing turns it off by itself. */
export const AMP_RETURN_CAB_ON = "This preset has a CAB/IR on while the person plays into an amp's FX return; turn it off unless they ask to keep it.";

/** Why edit_preset refuses to turn a CAB or IR on when the person plays into an amp's FX return. */
export const AMP_RETURN_REFUSAL =
  "the person plays into an amp's FX return (its power amp and speaker are the cabinet), so CAB/IR must stay off: do not turn one on or add one, and leave the rest of the change as it is.";

/** How many IR blocks of the preset are on (these pedals have no separate cab block). */
const irOn = (p: Preset): number => p.chain.filter((b) => b.key === 'ir' && b.on).length;

/** Playing into an amp's FX return: an edit that turns the IR on, or swaps the model of one that is on. */
function refusesIr(preset: Preset, edits: readonly Edit[]): boolean {
  const swaps = edits.some((e, i) => {
    if (e.kind !== 'model') return false;
    const before = edits.slice(0, i).reduce(applyEdit, preset);
    return before.chain.some((b) => b.key === 'ir' && b.on && b.module === e.module);
  });
  return swaps || irOn(edits.reduce(applyEdit, preset)) > irOn(preset);
}

export const CHAT_INSTRUCTIONS = [
  'You are the tone assistant of an editor for the Sonicake Pocket Master guitar pedal. The person usually describes a sound (an artist, a record, a song, or words like "warmer").',
  'Work out the gear used on the reference and pick the pedal models based on it (model names are disguised, e.g. "Calif DualM" is a Mesa/Boogie Dual Rectifier; the first message lists every model with what it is based on), then build the chain with one edit_preset, with sensible values, using the blocks the sound needs (drive, amp, cabinet, EQ, gate, modulation, delay, reverb).',
  TONE_STYLE_GUIDE,
  "Shape the sound with the amp's own Bass, Middle, Treble and Presence first; the EQ block is for small corrections: keep its bands between -12 and +12 (they go from -50 to 50) unless the person asks for more, and leave it off when the amp already gets there.",
  'Describe changes in the same terms as the values: "a slight cut" is a few units, not -30.',
  'Do not ask for missing details: choose sensibly, say briefly what and why, and invite adjustments by ear.',
  'The editor shows every change live, and the person can undo. Nothing is stored until save_preset, which opens the editor\'s Save dialog for the person to confirm; propose it only when the person asks to save (e.g. "no 45" means slot P45). When they do, call save_preset once the sound is ready, even when nothing had to change. Never say a tone is saved unless save_preset answered that the person saved it.',
  'Use as few calls as possible: edit_preset already returns the resulting preset. Answer in two to four short sentences.',
].join(' ');

/** The Smart Box's tools: CHAT_TOOLS (the MCP server's frozen contract) with BPM and footswitch changes. */
export const SMART_BOX_CHAT_TOOLS: readonly ChatTool[] = CHAT_TOOLS.map((t) =>
  t.name === 'edit_preset' ? { ...t, parameters: object({ changes: { type: 'array', items: SMART_BOX_CHANGE } }, ['changes']) } : t,
);

/** The chat tools for the pedal the preset comes from. */
export const chatTools = (pedal: PocketPedal = 'pocket-master'): readonly ChatTool[] => (pedal === 'smart-box' ? SMART_BOX_CHAT_TOOLS : CHAT_TOOLS);

const PEDAL_NAMES: Readonly<Record<PocketPedal, string>> = { 'pocket-master': 'Sonicake Pocket Master', 'smart-box': 'Sonicake Smart Box' };

/** The instructions for the pedal the preset comes from, so the Smart Box is not told it is a Pocket Master. */
export const chatInstructions = (pedal: PocketPedal = 'pocket-master'): string => CHAT_INSTRUCTIONS.replace(PEDAL_NAMES['pocket-master'], PEDAL_NAMES[pedal]);

/**
 * Added to the instructions for paid providers, which have no free plan's token limits to fit:
 * more thought about the reference, and a fuller explanation.
 */
export const CHAT_INSTRUCTIONS_THOROUGH = [
  "You have room to be thorough. Before choosing, recall the reference recording's actual rig: guitar and pickups, amp and channel, cabinet and speakers, pedals and their order, tuning, and how it was recorded; then match each block to it, including the effects (on or off) and their settings.",
  'Explain your choices in four to six sentences, naming the real gear each model stands for, and say what to try first if it does not sound right.',
].join(' ');

/** How much a catalog says: 'compact' (one line a model) keeps free plans within their tokens a minute; 'full' is for the others. */
export type Detail = 'compact' | 'full';

/** Said under a catalog that lists the EQ block, on every pedal. */
export const EQ_BANDS_NOTE = 'EQ bands -50..50: ±12 is a gentle move.';

/**
 * The models of every block, so a tone needs one or two requests. It depends only on the pedal, on
 * what its slots hold and on the rig (playing into an amp's FX return leaves the IR block's models
 * out), which change rarely, and never on the preset's values: a provider can cache it. 'compact'
 * (one line a model) keeps free plans within their tokens; 'full' adds each model's description and
 * parameter ranges, for paid providers.
 */
export function chatCatalog(host: ToneHost, detail: Detail = 'compact'): string {
  const s = host.snapshot();
  const blocks = host.rig?.() === 'amp-return' ? s.preset.chain.filter((b) => b.key !== 'ir') : s.preset.chain;
  const fx1 = blocks.some((b) => b.key === 'fx1') ? { label: 'FX1', names: modelNames('fx1', s.slots, s.preset.pedal) } : undefined;
  const models = blocks
    .map((b) => (detail === 'full' ? formatModels(b.key, b.label, s.slots, s.preset.pedal) : formatModelsCompact(b.key, b.label, s.slots, s.preset.pedal, b.key === 'fx2' ? fx1 : undefined)))
    .join('\n\n');
  const pedal = s.preset.pedal === 'smart-box' ? `Pedal: Sonicake Smart Box (QME-20); the models below are the ones it has. ${SMART_BOX_SYNC_NOTE}\n\n` : '';
  // Paid providers only: a free plan's first request has no room left on the Smart Box, and the instructions say it too.
  const note = detail === 'full' && blocks.some((b) => b.key === 'eq') ? `\n\n(${EQ_BANDS_NOTE})` : '';
  return `${pedal}${models}${note}`;
}

const SMART_BOX_SYNC_NOTE = `With a Sync switch on, the Rate or Time it controls (S-Rate for S-Sync, Time for D-Sync) takes a tempo division (${MB_SYNC_DIVISIONS.map((d) => d.name).join(', ')}), not Hz or ms; every other parameter keeps its range.`;

const preset = (s: ToneSnapshot) => formatPreset(s.index, s.name, s.preset, s.slots, s.modified);

/**
 * What every request of every message carries, read as the request is built: how the person plays
 * (amp return only), the loaded preset, their own captured profiles and IR files by the names
 * edit_preset takes, and a warning when the preset has the IR on while they play into an amp.
 */
export function chatState(host: ToneHost): string {
  const s = host.snapshot();
  const intoAmp = host.rig?.() === 'amp-return';
  const own = (title: string, key: string, mine: (c: ModelChoice) => boolean) => {
    const names = modelChoices(key, s.slots, s.preset.pedal).filter(mine);
    return names.length ? `${title}:\n${names.map((c) => `- ${c.name}`).join('\n')}` : '';
  };
  return [
    intoAmp ? AMP_RETURN_NOTE : '',
    intoAmp && irOn(s.preset) > 0 ? AMP_RETURN_CAB_ON : '',
    `Loaded preset:\n${preset(s)}`,
    own('Your captured profiles (AMP models)', 'amp', (c) => c.clone),
    own('Your IRs (IR models)', 'ir', (c) => Boolean(s.slots.irNames?.[userIrSlot(c.code) ?? -1])),
  ]
    .filter(Boolean)
    .join('\n\n');
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (args: Record<string, unknown>, key: string, optional = false): string | undefined => {
  const v = args[key];
  if (v === undefined && optional) return undefined;
  if (typeof v !== 'string' || v.trim() === '') throw new Error(`${key} must be a non-empty string`);
  return v;
};

/** A change as the model sent it, checked for shape; names are checked by toEdit. */
function asChange(v: unknown): Change {
  if (!isRecord(v)) throw new Error('each change must be an object');
  const block = () => str(v, 'block') as string;
  const value = v.value;
  switch (v.kind) {
    case 'parameter':
      if (typeof value !== 'number' && typeof value !== 'boolean' && typeof value !== 'string') throw new Error('value must be a number, true/false or an option name');
      return { kind: 'parameter', block: block(), parameter: str(v, 'parameter') as string, value };
    case 'block':
      if (typeof v.on !== 'boolean') throw new Error('on must be true or false');
      return { kind: 'block', block: block(), on: v.on };
    case 'model':
      return { kind: 'model', block: block(), model: str(v, 'model') as string };
    case 'move':
      if (typeof v.position !== 'number') throw new Error('position must be a number');
      return { kind: 'move', block: block(), position: v.position };
    case 'volume':
      if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 100) throw new Error('volume must be an integer 0..100');
      return { kind: 'volume', value };
    case 'bpm':
      if (typeof value !== 'number' || !Number.isInteger(value)) throw new Error('bpm must be an integer 40..260');
      return { kind: 'bpm', value };
    case 'footswitch':
      if (typeof v.on !== 'boolean') throw new Error('on must be true or false');
      return { kind: 'footswitch', footswitch: str(v, 'footswitch') as string, block: block(), on: v.on };
    default:
      throw new Error('kind must be parameter, block, model, move, volume, bpm or footswitch');
  }
}

/** Every failing change of a list in one error, so the model fixes them all in one resend. */
export function changesFailed(errors: readonly string[], total: number): string {
  if (total === 1) return errors[0]!.replace(/^change 1: /, '');
  return `${errors.length} of ${total} changes failed, so nothing was sent; fix them and resend the whole list:\n${errors.map((e) => `- ${e}`).join('\n')}`;
}

/**
 * The preset a reply is working on. When the person loads another one meanwhile, the tools that
 * change the sound refuse until the model has looked at the preset again (get_preset).
 */
export interface ChatGuard {
  index: number;
}

// save_preset too: it stores what is loaded now, which is not what the model built if the person switched.
const CHANGES_SOUND = new Set(['edit_preset', 'undo_edit', 'revert_preset', 'save_preset']);

async function run(host: ToneHost, name: string, args: Record<string, unknown>, guard?: ChatGuard): Promise<{ ok: boolean; text: string }> {
  const done = (text: string) => ({ ok: true, text });
  if (guard && CHANGES_SOUND.has(name)) {
    const s = host.snapshot();
    if (s.index !== guard.index) {
      return {
        ok: false,
        text: `Error: the preset changed to ${presetLabel(s.index)} "${s.name}" while you were working (the person loaded it). Call get_preset and check the request still applies before changing anything.`,
      };
    }
  }
  switch (name) {
    case 'get_preset': {
      const s = host.snapshot();
      if (guard) guard.index = s.index;
      return done(preset(s));
    }
    case 'list_presets':
      return done(
        host
          .snapshot()
          .names.map((n, i) => `${presetLabel(i)} ${n}`)
          .join('\n'),
      );
    case 'list_models': {
      const s = host.snapshot();
      const label = str(args, 'block', true);
      const named =
        label
          ?.split(',')
          .map((l) => l.trim())
          .filter(Boolean) ?? [];
      const blocks = named.length === 0 ? s.preset.chain : [...new Set(named.map((l) => resolveBlock(s.preset, l)))];
      return done(blocks.map((b) => formatModels(b.key, b.label, s.slots, s.preset.pedal)).join('\n\n'));
    }
    case 'edit_preset': {
      if (!Array.isArray(args.changes) || args.changes.length === 0 || args.changes.length > 50) throw new Error('changes must be a list of 1..50 changes');
      const s = host.snapshot();
      const changes: unknown[] = args.changes;
      // Every change is checked against the preset as the earlier ones leave it, before any is sent;
      // a bad one is skipped so the rest are checked too, and all the errors come back at once.
      const errors: string[] = [];
      const { edits } = changes.reduce(
        (acc: { preset: Preset; edits: Edit[] }, raw, i) => {
          try {
            const edit = toEdit(acc.preset, asChange(raw), s.slots);
            return { preset: applyEdit(acc.preset, edit), edits: [...acc.edits, edit] };
          } catch (error) {
            errors.push(`change ${i + 1}: ${error instanceof Error ? error.message : String(error)}`);
            return acc;
          }
        },
        { preset: s.preset, edits: [] as Edit[] },
      );
      if (errors.length > 0) throw new Error(changesFailed(errors, changes.length));
      if (host.rig?.() === 'amp-return' && refusesIr(s.preset, edits)) throw new Error(AMP_RETURN_REFUSAL);
      await host.applyEdits(edits);
      const after = host.snapshot();
      // Models tune a block and forget it is off (a reverb set up but never heard): say so.
      const silent = after.preset.chain.filter((b) => !b.on && edits.some((e) => (e.kind === 'param' || e.kind === 'model') && e.module === b.module));
      const notes = silent.map((b) => `\n\nNote: ${b.label} is off, so these changes are not heard. Turn it on if it should be heard.`);
      return done(preset(after) + notes.join(''));
    }
    case 'undo_edit':
      if (!(await host.undo())) return done('Nothing to undo: no change since the preset was loaded.');
      return done(`Undid the last change.\n\n${preset(host.snapshot())}`);
    case 'revert_preset':
      await host.revert();
      return done(`Reverted to the saved preset.\n\n${preset(host.snapshot())}`);
    case 'select_preset': {
      const index = parsePresetLabel(str(args, 'preset') as string);
      if (!(await host.selectPreset(index))) return { ok: false, text: `The person kept the current preset (it has unsaved changes), so ${presetLabel(index)} was not loaded.` };
      const s = host.snapshot();
      if (guard) guard.index = s.index;
      return done(preset(s));
    }
    case 'save_preset': {
      const index = parsePresetLabel(str(args, 'slot') as string);
      if (index >= USER_PRESETS) throw new Error(`only user presets P01..P${USER_PRESETS} can be saved`);
      const presetName = (str(args, 'name') as string).trim();
      encodeName(presetName); // throws on a name the pedal cannot store
      const outcome = await host.proposeSave(index, presetName);
      return done(
        outcome === 'saved'
          ? `Saved to ${presetLabel(index)} as "${presetName}", confirmed by the person in the Save dialog (the slot was backed up first).`
          : `The person closed the Save dialog: ${presetLabel(index)} was left as it was, so they did not save.`,
      );
    }
    default:
      return { ok: false, text: `Error: unknown tool ${name}` };
  }
}

/** Runs a tool call from the model. Never throws: errors come back as text the model can act on. */
export async function runChatTool(host: ToneHost, name: string, args: unknown, guard?: ChatGuard): Promise<{ ok: boolean; text: string }> {
  try {
    if (!CHAT_TOOLS.some((t) => t.name === name)) return { ok: false, text: `Error: unknown tool ${name}` };
    return await run(host, name, isRecord(args) ? args : {}, guard);
  } catch (error) {
    return { ok: false, text: `Error: ${error instanceof Error ? error.message : String(error)}` };
  }
}
