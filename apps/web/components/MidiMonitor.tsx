'use client';

import { useEffect, useRef, useState } from 'react';
import { type MidiCcEntry, type MidiImplementation, pedalOfPort, readControllerMessage } from '@pocket-master/core';
import type { MessageKey } from '@/lib/i18n';
import { Fold } from './Fold';
import { useI18n } from './I18n';

/** A table entry's function in words: "FX1 on/off", "Tuner on/off". */
export const entryName = (t: ReturnType<typeof useI18n>['t'], e: MidiCcEntry): string => t(`midi.fn.${e.fn}` as MessageKey, { n: e.arg ?? '' });

const KEEP = 20;

interface Line {
  readonly key: number;
  readonly text: string;
}

/**
 * Read-only monitor: listens to every MIDI input that is not a pedal and says what each Control
 * Change or Program Change does on this pedal per the table. It never sends anything anywhere.
 * The inputs are scanned when Listen is pressed (a controller plugged in later: press it again).
 */
export function MidiMonitor({ impl }: { impl: MidiImplementation }) {
  const { t } = useI18n();
  const [ports, setPorts] = useState<string[] | null>(null);
  const [lines, setLines] = useState<readonly Line[]>([]);
  const [error, setError] = useState(false);
  const inputs = useRef<MIDIInput[]>([]);
  const serial = useRef(0);

  const stop = () => {
    for (const input of inputs.current) input.onmidimessage = null;
    inputs.current = [];
    setPorts(null);
  };
  // Leaving the page lets the controller's inputs go.
  useEffect(
    () => () => {
      for (const input of inputs.current) input.onmidimessage = null;
    },
    [],
  );

  const describeMessage = (port: string, data: Uint8Array): string | null => {
    const read = readControllerMessage(impl, data);
    if (!read) return null;
    const { message: m, entry } = read;
    const what = m.type === 'cc' ? `CC ${m.cc} = ${m.value}` : `PC ${m.program}`;
    const means = entry ? entryName(t, entry) : m.type === 'pc' ? t('midi.pc') : t('midi.unlisted');
    return `${port} · ${t('midi.channelShort', { n: read.channel })} · ${what} → ${means}`;
  };

  const listen = async () => {
    stop();
    setError(false);
    try {
      const access = await navigator.requestMIDIAccess();
      const found = [...access.inputs.values()].filter((p) => p.state === 'connected' && pedalOfPort(p.name) === null);
      for (const input of found) {
        const name = input.name ?? input.id;
        input.onmidimessage = (event) => {
          const text = event.data ? describeMessage(name, event.data) : null;
          if (!text) return;
          serial.current += 1;
          const key = serial.current;
          setLines((prev) => [{ key, text }, ...prev].slice(0, KEEP));
        };
      }
      inputs.current = found;
      setPorts(found.map((p) => p.name ?? p.id));
    } catch {
      setError(true);
    }
  };

  return (
    <Fold title={t('midi.monitor')} open={false}>
      <div className="mb-body">
        <p className="muted small">{t('midi.monitorNote')}</p>
        <div className="mb-row">
          <button type="button" className="btn btn-small" onClick={() => void listen()}>
            {t('midi.listen')}
          </button>
          {ports !== null && (
            <button type="button" className="btn btn-small" onClick={stop}>
              {t('midi.stop')}
            </button>
          )}
        </div>
        <p className="small" role="status">
          {error ? t('midi.noMidi') : ports === null ? '' : ports.length ? t('midi.listening', { ports: ports.join(', ') }) : t('midi.noInputs')}
        </p>
        {lines.length > 0 && (
          <ol className="midi-log" aria-label={t('midi.monitor')}>
            {lines.map((l) => (
              <li key={l.key}>{l.text}</li>
            ))}
          </ol>
        )}
      </div>
    </Fold>
  );
}
