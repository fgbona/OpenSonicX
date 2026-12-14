/**
 * The tone assistant on the Pocket Master and the Smart Box: core's chat tools, instructions and preset text over the
 * editor's ToneHost.
 */
import { EDITOR_RIG_SOURCE, buildInstructions, chatCatalog, chatReport, chatState, chatTools, presetLabel, runChatTool, type ChatGuard, type ChatTool, type ToneHost } from '@pocket-master/core';
import { askedToSave, type ToneAgent } from './assistant.ts';
import { toneChanges } from './tone-changes.ts';

const ACTS = new Set(['edit_preset', 'undo_edit', 'revert_preset', 'select_preset', 'save_preset']);

export function pocketMasterAgent(host: ToneHost): ToneAgent {
  // Read on every request: the Smart Box adds BPM and footswitch changes.
  const tools = (): readonly ChatTool[] => {
    try {
      return chatTools(host.snapshot().preset.pedal);
    } catch {
      return chatTools(); // no preset read yet: the request that follows fails on its own
    }
  };
  return {
    get tools() {
      return tools();
    },
    acts: ACTS,
    instructions: (thorough) =>
      buildInstructions(
        host.snapshot().preset.pedal ?? 'pocket-master',
        tools().map((t) => t.name),
        thorough ? 'full' : 'compact',
      ),
    pedalName: () => (host.snapshot().preset.pedal === 'smart-box' ? 'Smart Box' : 'Pocket Master'),
    catalog: (thorough) => chatCatalog(host, thorough ? 'full' : 'compact'),
    state: () => chatState(host),
    report: () => chatReport(host, EDITOR_RIG_SOURCE),
    modelsHint: 'Model names are not repeated after the first message: before changing models, call list_models once with all their blocks (e.g. "AMP, DRV").',
    runner: () => {
      const guard: ChatGuard = { index: host.snapshot().index };
      return (name, args) => runChatTool(host, name, args, guard);
    },
    watch: (off) => {
      const before = host.snapshot();
      // A save to another slot moves the index but keeps the sound, so it still compares.
      return (moved) => {
        const after = host.snapshot();
        return moved.loaded || (before.index !== after.index && !moved.saved) ? undefined : toneChanges(before.preset, after.preset, off);
      };
    },
    offerSave: (message) => {
      const slot = askedToSave(message);
      if (slot === null) return null;
      void host.proposeSave(slot, host.snapshot().name);
      return presetLabel(slot);
    },
  };
}
