/**
 * MCP tone tools for the Sonicake Smart Box (smart_box_ prefix: the Pocket Master's names are frozen).
 * They run the Pocket Master's Session over the Smart Box's ports: its model catalog, and every write goes
 * through the core link's Smart Box allowlist; edits are read back and an edit the unit did not take is named.
 * Deleting an IR or capture slot, the factory reset and file import stay in the web editor.
 * TONE3000: the sign-in and the search are the shared tone3000_login and search_tone3000.
 */
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { ToolAnnotations } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { EXP_TARGETS, FS_TARGETS } from '@pocket-master/core';
import { JACK_TYPES, USB_RECORDING } from './globals.ts';
import { registerPracticeTools } from './practice-tools.ts';
import type { Session } from './session.ts';

type Run = (tool: string, run: () => Promise<string>) => Promise<{ content: { type: 'text'; text: string }[]; isError?: boolean }>;

const READ = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;
const LIVE = { readOnlyHint: false, destructiveHint: false, openWorldHint: false } as const;
/** Replaces a value the unit keeps, or drops unsaved edits (see tools.ts). */
const REPLACES = { readOnlyHint: false, destructiveHint: true, openWorldHint: false } as const;
const SETTING = { ...LIVE, idempotentHint: true } as const;
const WRITE_SLOT = { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false } as const;

const block = z.string().describe('Block label: NR, FX1, DRV, AMP, IR, EQ, FX2, DLY or RVB');
const slot = z.string().describe('Preset label, e.g. "P31" (user presets are P01..P50, factory presets F01..F50)');
const level = z.number().int().min(-20).max(20).describe('dB, -20..20');
const fsTarget = z.enum(FS_TARGETS);
const change = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('parameter'), block, parameter: z.string(), value: z.union([z.number(), z.boolean(), z.string()]) }),
  z.object({ kind: z.literal('block'), block, on: z.boolean() }),
  z.object({ kind: z.literal('model'), block, model: z.string().describe('Model name from smart_box_list_models (only the Smart Box has these)') }),
  z.object({ kind: z.literal('move'), block, position: z.number().int() }),
  z.object({ kind: z.literal('volume'), value: z.number().int().min(0).max(100) }),
]);

export function registerSmartBoxTools(server: McpServer, run: Run, session: Session): void {
  const tool = (name: string, description: string, annotations: ToolAnnotations, inputSchema: Record<string, z.ZodType>, call: (args: never) => Promise<string>) =>
    server.registerTool(name, { title: name, description: `Sonicake Smart Box: ${description}`, inputSchema, annotations }, ((args: never) => run(name, () => call(args))) as never);

  tool(
    'smart_box_get_preset',
    "the loaded preset: name, volume, chain order and every block with its model, on/off state and parameter values; then the rig and the player's guitar (set_rig).",
    READ,
    {},
    () => session.describe(true),
  );
  tool('smart_box_list_presets', 'names of all 100 presets (P01..P50 user, F01..F50 factory).', READ, {}, () => session.listPresets());
  tool(
    'smart_box_list_models',
    "every model a block can use on the Smart Box (its own catalog, not the Pocket Master's), grouped by sound type as the editor's model menu shows them, with the gear it is based on and its parameters with ranges.",
    READ,
    { block: block.optional() },
    ({ block }: { block?: string }) => session.listModels(block, true),
  );
  tool(
    'smart_box_edit_preset',
    'changes the sound right away, in the edit buffer only (nothing is saved). Changes are all checked before any is sent; only Smart Box models are accepted. The edit is read back from the unit and one it did not take is reported.',
    LIVE,
    { changes: z.array(change).min(1).max(50) },
    ({ changes }: { changes: Parameters<Session['edit']>[0] }) => session.edit(changes),
  );
  tool(
    'smart_box_set_controls',
    "assigns blocks to the unit's footswitches FS1 / FS2 (what a footswitch press toggles), in the edit buffer only (nothing is saved). At most 3 blocks per footswitch; checked before anything is sent, read back, and one the unit did not take is reported. The external EXP / FS jack is in smart_box_set_global_settings.",
    LIVE,
    {
      assignments: z
        .array(z.object({ footswitch: z.enum(['fs1', 'fs2']), block, on: z.boolean().describe('true = the footswitch toggles this block, false = it no longer does') }))
        .min(1)
        .max(18),
    },
    ({ assignments }: { assignments: Parameters<Session['setControls']>[0] }) => session.setControls(assignments),
  );
  tool('smart_box_undo_edit', 'puts the edit buffer back as it was before the last smart_box_edit_preset.', LIVE, {}, () => session.undo());
  tool('smart_box_select_preset', 'loads a preset, like turning the preset knob. Unsaved edits are lost.', REPLACES, { preset: slot }, ({ preset }: { preset: string }) => session.select(preset));
  tool('smart_box_revert_preset', 'reloads the loaded preset from its slot, discarding every unsaved edit.', REPLACES, {}, () => session.revert());
  tool(
    'smart_box_save_preset',
    'saves the edit buffer to a user slot (P01..P50, never a factory slot; slots listed in the OPENSONICX_PROTECTED_SLOTS environment variable are refused) under a name, backing the slot up first (the path is returned) and reading it back. Only when the user asked for that slot.',
    WRITE_SLOT,
    { slot, name: z.string().min(1).max(10), confirm: z.string().describe('Must repeat the slot label (e.g. "P31")') },
    (args: { slot: string; name: string; confirm: string }) => session.save({ ...args, backup: true }),
  );
  tool(
    'smart_box_copy_preset',
    'copies a stored preset (P01..P50 or F01..F50) over a user slot (P01..P50, never one listed in OPENSONICX_PROTECTED_SLOTS), backing that slot up to a file first (the web editor restores it) and reading the copy back. The loaded preset and its unsaved edits are untouched. Only when the user asked for that slot.',
    WRITE_SLOT,
    { source: slot, destination: z.string().describe('User slot to overwrite, P01..P50'), confirm: z.string().describe('Must repeat the destination label (e.g. "P31")') },
    (args: Parameters<Session['copy']>[0]) => session.copy(args),
  );
  tool(
    'smart_box_load_ir',
    'writes a cabinet impulse response (WAV) from ~/.pocket-master-editor/irs into user IR slot 1..5. The unit cannot send an IR back, so an occupied slot is only overwritten with replace: true. Only when the user asked for that slot. Afterwards choose it in the IR block with smart_box_edit_preset.',
    WRITE_SLOT,
    {
      file: z.string().describe('WAV file name inside ~/.pocket-master-editor/irs'),
      slot: z.number().int().min(1).max(5).describe('User IR slot 1..5'),
      confirm: z.string().describe('Must be "IR<slot>", e.g. "IR3"'),
      name: z.string().max(10).optional().describe('Name shown on the unit, 1..10 ASCII characters; default: the file name'),
      replace: z.boolean().default(false).describe('Overwrite a slot that already holds an IR (it cannot be backed up)'),
    },
    (args: Parameters<Session['loadIr']>[0]) => session.loadIr(args),
  );
  tool(
    'smart_box_load_nam',
    "converts a NAM capture (.nam, WaveNet) from ~/.pocket-master-editor/nams into the unit's capture format and writes it to capture slot 1..5; takes about one to a few minutes. The unit cannot send a capture back, so an occupied slot is only overwritten with replace: true. Only when the user asked for that slot. Afterwards pick it on AMP with smart_box_edit_preset.",
    WRITE_SLOT,
    {
      file: z.string().describe('.nam file name inside ~/.pocket-master-editor/nams'),
      slot: z.number().int().min(1).max(5).describe('Capture slot 1..5'),
      confirm: z.string().describe('Must be "PROFILE<slot>", e.g. "PROFILE2"'),
      name: z.string().max(15).optional().describe('Name shown on the unit, 1..15 ASCII characters; default: the file name'),
      replace: z.boolean().default(false).describe('Overwrite a slot that already holds a capture (it cannot be backed up)'),
    },
    (args: Parameters<Session['loadNam']>[0]) => session.loadNam(args),
  );
  tool(
    'smart_box_rename_slot',
    'renames a loaded user IR (name 1..10 characters) or capture (1..15) on the unit; the IR or capture itself is not changed.',
    REPLACES,
    {
      kind: z.enum(['ir', 'profile']).describe('"ir" for a user IR slot, "profile" for a capture slot'),
      slot: z.number().int().min(1).max(5),
      name: z.string().min(1).max(15),
    },
    (args: Parameters<Session['renameSlot']>[0]) => session.renameSlot(args),
  );
  tool(
    'smart_box_install_tone',
    'downloads a model of a TONE3000 tone (find it with search_tone3000, after tone3000_login) and puts it on the unit: a NAM capture is converted (about one to a few minutes) and written to capture slot 1..5 (confirm "PROFILE<n>"); a cabinet IR is written to user IR slot 1..5 (confirm "IR<n>"). An occupied slot is only overwritten with replace: true, as it cannot be backed up. Only when the user asked for that slot.',
    { ...WRITE_SLOT, openWorldHint: true },
    {
      toneId: z.number().int().describe('Tone id from search_tone3000'),
      modelId: z.number().int().optional().describe('Model id when the tone has several (the error lists them)'),
      slot: z.number().int().min(1).max(5).describe('Capture slot (NAM) or user IR slot (IR), 1..5'),
      confirm: z.string().describe('"PROFILE<slot>" for a capture, "IR<slot>" for an IR'),
      name: z.string().max(15).optional().describe('Name on the unit; defaults to the model name'),
      replace: z.boolean().default(false).describe('Overwrite a slot that is not empty'),
    },
    (args: Parameters<Session['installTone']>[0]) => session.installTone(args),
  );
  tool('smart_box_set_tuner', 'turns the tuner on or off. The unit does not report the tuner state, so the reply only says what was sent.', SETTING, { on: z.boolean() }, (args: { on: boolean }) =>
    session.tuner(args),
  );
  tool(
    'smart_box_get_global_settings',
    'device-wide settings that are not part of any preset: master volume, levels, backlight, boot anti-touch protection, USB recording, re-amp, ECO, and the external EXP / FS jack with its footswitch targets.',
    READ,
    {},
    () => session.getGlobals(),
  );
  tool(
    'smart_box_set_global_settings',
    'changes device-wide settings: they affect every preset and the unit keeps them at once. Ask the user before changing these. Read back, and one the unit did not take is reported, except the EXP target, which it does not report. The factory reset is not available here.',
    { ...REPLACES, idempotentHint: true },
    {
      masterVolume: z.number().int().min(0).max(100).optional(),
      inputLevel: level.optional(),
      fxRecLevel: level.optional(),
      monitorLevel: level.optional(),
      btRecLevel: level.optional(),
      backlight: z.number().int().min(0).max(10).optional(),
      bootProtection: z.boolean().optional(),
      usbRecording: z.enum(USB_RECORDING).optional().describe('What USB records: the dry guitar or the processed (wet) sound'),
      reamp: z.boolean().optional(),
      eco: z.boolean().optional(),
      jack: z.enum(JACK_TYPES).optional().describe('What is plugged into the EXP / FS jack'),
      expTarget: z.enum(EXP_TARGETS).optional().describe('What the expression pedal moves (jack exp)'),
      fsTarget: fsTarget.optional().describe('What the footswitch does (jack single-fs)'),
      fs1Target: fsTarget.optional().describe('What the first footswitch does (jack dual-fs)'),
      fs2Target: fsTarget.optional().describe('What the second footswitch does (jack dual-fs)'),
    },
    (args: Parameters<Session['setSmartBoxGlobals']>[0]) => session.setSmartBoxGlobals(args),
  );
  registerPracticeTools(server, run, session, 'smart_box_', 'Sonicake Smart Box');
}
