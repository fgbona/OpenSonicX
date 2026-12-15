import type { MessageKey } from './messages';

/** The message key of the live status line shown after the assistant used a tool (replaced at each step, not a log). */
const BY_TOOL: Readonly<Record<string, MessageKey>> = {
  list_models: 'assistant.step.models',
  list_presets: 'assistant.step.listPresets',
  select_preset: 'assistant.step.loadPreset',
  get_preset: 'assistant.step.read',
  get_controls: 'assistant.step.read',
  list_clones: 'assistant.step.read',
  build_tone: 'assistant.step.build',
  edit_preset: 'assistant.step.edit',
  set_controls: 'assistant.step.edit',
  set_drums: 'assistant.step.edit',
  search_tone3000: 'assistant.step.search',
  upload_clone: 'assistant.step.upload',
};

export function stepStatusKey(tool: string, ok: boolean): MessageKey {
  if (!ok) return 'assistant.step.retry';
  return BY_TOOL[tool] ?? 'assistant.step.other';
}
