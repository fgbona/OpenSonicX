import { toHex, type LogEntry, type MidiPort } from '@pocket-master/core';
import { useSyncExternalStore } from 'react';

/** Same bound as the Pocket Master's log. */
const LIMIT = 2000;

// A module store, not React state: the Matribox sends a notice every ~50 ms while a knob moves, and
// only the open log component subscribes, so a closed log costs one array copy and no render.
let entries: readonly LogEntry[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

const push = (dir: LogEntry['dir'], bytes: Uint8Array) => {
  const note = bytes[0] === 0xf0 ? `SysEx, ${bytes.length} bytes` : 'MIDI message';
  entries = [...entries.slice(-(LIMIT - 1)), { id: nextId++, time: Date.now(), dir, hex: toHex(bytes), note }];
  for (const l of listeners) l();
};

export function clearMatriboxLog(): void {
  entries = [];
  for (const l of listeners) l();
}

/** The same port, logging every message in both directions at the layer the link uses. Starts a fresh log. */
export function tapPort(port: MidiPort): MidiPort {
  clearMatriboxLog();
  return {
    send: (bytes) => {
      push('TX', bytes);
      port.send(bytes);
    },
    listen: (receiver) =>
      port.listen(
        receiver &&
          ((bytes) => {
            push('RX', bytes);
            receiver(bytes);
          }),
      ),
  };
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
/** The log as it is now, for a one-off read (the problem report). */
export const getMatriboxLog = (): readonly LogEntry[] => entries;
export const useMatriboxLog = (): readonly LogEntry[] =>
  useSyncExternalStore(
    subscribe,
    () => entries,
    () => entries,
  );
