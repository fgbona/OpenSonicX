import type { MidiCcEntry, ReadMessage } from '@pocket-master/core';
import type { MessageKey, Vars } from './i18n.ts';

type T = (key: MessageKey, vars?: Vars) => string;

/** A table entry's function in words: "FX1 on/off", "Tuner on/off". */
export const entryName = (t: T, e: MidiCcEntry): string => t(`midi.fn.${e.fn}` as MessageKey, { n: e.arg ?? '' });

/**
 * One monitor row in words. The monitor keeps only the raw message per row and calls this at render
 * time, so a row follows the language the page is in now, not the one it arrived in.
 */
export function monitorLine(t: T, port: string, read: ReadMessage): string {
  const { message: m, entry } = read;
  const what = m.type === 'cc' ? `CC ${m.cc} = ${m.value}` : `PC ${m.program}`;
  const means = entry ? entryName(t, entry) : m.type === 'pc' ? t('midi.pc') : t('midi.unlisted');
  return `${port} · ${t('midi.channelShort', { n: read.channel })} · ${what} → ${means}`;
}
