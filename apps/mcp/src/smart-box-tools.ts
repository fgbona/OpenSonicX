/**
 * MCP tone tools for the Sonicake Smart Box (smart_box_ prefix: the Pocket Master's names are frozen).
 * They run the Pocket Master's Session over the Smart Box's ports: its model catalog, and every write goes
 * through the core link's Smart Box allowlist; edits are read back and an edit the unit did not take is named.
 * Footswitch, global settings, IR / capture slots and file import stay in the web editor.
 */
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { Session } from './session.ts';

type Run = (tool: string, run: () => Promise<string>) => Promise<{ content: { type: 'text'; text: string }[]; isError?: boolean }>;

const READ = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;
const LIVE = { readOnlyHint: false, destructiveHint: false, openWorldHint: false } as const;
const WRITE_SLOT = { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false } as const;

const block = z.string().describe('Block label: NR, FX1, DRV, AMP, IR, EQ, FX2, DLY or RVB');
const slot = z.string().describe('Preset label, e.g. "P31" (user presets are P01..P50, factory presets F01..F50)');
const change = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('parameter'), block, parameter: z.string(), value: z.union([z.number(), z.boolean(), z.string()]) }),
  z.object({ kind: z.literal('block'), block, on: z.boolean() }),
  z.object({ kind: z.literal('model'), block, model: z.string().describe('Model name from smart_box_list_models (only the Smart Box has these)') }),
  z.object({ kind: z.literal('move'), block, position: z.number().int() }),
  z.object({ kind: z.literal('volume'), value: z.number().int().min(0).max(100) }),
]);

export function registerSmartBoxTools(server: McpServer, run: Run, session: Session): void {
  const tool = (name: string, description: string, annotations: typeof READ | typeof LIVE | typeof WRITE_SLOT, inputSchema: Record<string, z.ZodType>, call: (args: never) => Promise<string>) =>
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
    "assigns blocks to the unit's footswitches FS1 / FS2 (what a footswitch press toggles), in the edit buffer only (nothing is saved). At most 3 blocks per footswitch; checked before anything is sent, read back, and one the unit did not take is reported. EXP / FS jack and global settings stay in the web editor.",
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
  tool('smart_box_select_preset', 'loads a preset, like turning the preset knob. Unsaved edits are lost.', LIVE, { preset: slot }, ({ preset }: { preset: string }) => session.select(preset));
  tool('smart_box_revert_preset', 'reloads the loaded preset from its slot, discarding every unsaved edit.', LIVE, {}, () => session.revert());
  tool(
    'smart_box_save_preset',
    'saves the edit buffer to a user slot (P01..P50, never a factory slot; slots listed in the OPENSONICX_PROTECTED_SLOTS environment variable are refused) under a name, backing the slot up first (the path is returned) and reading it back. Only when the user asked for that slot.',
    WRITE_SLOT,
    { slot, name: z.string().min(1).max(10), confirm: z.string().describe('Must repeat the slot label (e.g. "P31")') },
    (args: { slot: string; name: string; confirm: string }) => session.save({ ...args, backup: true }),
  );
}
