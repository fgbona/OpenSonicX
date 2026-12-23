import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { METRONOMES } from '@pocket-master/core';
import { LOOPER_ACTIONS, type Session } from './session.ts';

type Run = (tool: string, run: () => Promise<string>) => Promise<{ content: { type: 'text'; text: string }[]; isError?: boolean }>;

const LIVE = { readOnlyHint: false, destructiveHint: false, openWorldHint: false } as const;
const UNREPORTED = 'The pedal does not report any of this, so the reply only says what was sent: the user follows it on the pedal.';

/** The looper and the metronome of the Pocket Master (no prefix) and the Smart Box (smart_box_), as the editor's Practice tab has them. */
export function registerPracticeTools(server: McpServer, run: Run, session: Session, prefix: '' | 'smart_box_', pedal: string): void {
  const looper = `${prefix}looper`;
  server.registerTool(
    looper,
    {
      title: `${pedal} looper`,
      description: `${pedal}: open or close the looper, record (opens it first; again while the loop plays, it adds a layer), play, stop, delete the loop (it cannot be undone: only when the user asked), placement after (post) or before (pre) the effects, and the recording and playback volume. ${UNREPORTED}`,
      inputSchema: {
        action: z.enum(LOOPER_ACTIONS),
        value: z.number().int().min(0).max(100).optional().describe('0..100, only for record_volume and playback_volume'),
        confirm: z.string().optional().describe('Must be "DELETE" for delete'),
      },
      annotations: LIVE,
    },
    (args) => run(looper, () => session.looper(args)),
  );

  const metronome = `${prefix}metronome`;
  server.registerTool(
    metronome,
    {
      title: `${pedal} metronome`,
      description: `${pedal}: starts (play true) or stops (play false) the metronome and sets its time signature and volume; give only what changes. ${UNREPORTED}`,
      inputSchema: {
        play: z.boolean().optional(),
        signature: z.enum(METRONOMES).optional(),
        volume: z.number().int().min(0).max(100).optional(),
      },
      annotations: { ...LIVE, idempotentHint: true },
    },
    (args) => run(metronome, () => session.metronome(args)),
  );
}
