/**
 * The editor's own app:// page gets MIDI with SysEx without a prompt: it opens the plugged-in pedal
 * by itself when the window opens, like the official app. It may also write the clipboard (the Copy
 * buttons: SysEx log, problem report). Nothing else is granted, to anyone.
 */
const GRANTED = new Set(['midi', 'midiSysex', 'clipboard-sanitized-write']);

export function grantsWithoutPrompt(origin: string, permission: string): boolean {
  if (!GRANTED.has(permission)) return false;
  try {
    const url = new URL(origin);
    return url.protocol === 'app:' && url.host === 'editor';
  } catch {
    return false;
  }
}
