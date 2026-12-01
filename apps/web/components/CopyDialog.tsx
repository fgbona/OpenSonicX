'use client';

import { useEffect, useRef, useState } from 'react';
import { PRESET_COUNT, presetLabel, USER_PRESETS, type Progress } from '@pocket-master/core';
import type { MessageKey } from '@/lib/i18n';
import { Dialog } from './Dialog';
import { useI18n } from './I18n';
import { ProgressBar } from './ProgressBar';

interface Props {
  open: boolean;
  /** The loaded preset, the default source. */
  presetIndex: number | null;
  names: readonly string[] | null;
  busy: Progress | null;
  error: string | null;
  onCopy: (destination: number, source: number) => Promise<boolean>;
  onClose: () => void;
  /** The pedal's slots: how many can be copied from, how many written, and their labels. The Pocket Master's by default. */
  slots?: { readonly sources: number; readonly destinations: number; readonly label: (index: number) => string };
  /** What the copy leaves behind, when the pedal's differs from the Pocket Master's (it loads the slots). */
  noteKey?: MessageKey;
}

const POCKET_SLOTS = { sources: PRESET_COUNT, destinations: USER_PRESETS, label: presetLabel } as const;

const option = (label: (i: number) => string, names: readonly string[] | null, i: number) => `${label(i)}${names?.[i] ? ` · ${names[i]}` : ''}`;

/** Copies a stored preset (user or factory) over a user slot, without loading either. */
export function CopyDialog({ open, presetIndex, names, busy, error, onCopy, onClose, slots = POCKET_SLOTS, noteKey = 'copy.note' }: Props) {
  const { t, te } = useI18n();
  const [source, setSource] = useState(0);
  const [destination, setDestination] = useState(1);
  const [done, setDone] = useState(false);

  // Every opening starts from the loaded preset, into the next slot. Only an opening: a pedal that
  // loads the slots it copies (the Matribox) changes the loaded preset meanwhile, which must not reset the dialog.
  const wasOpen = useRef(false);
  useEffect(() => {
    const opening = open && !wasOpen.current;
    wasOpen.current = open;
    if (!opening) return;
    const from = presetIndex ?? 0;
    setSource(from);
    setDestination(from + 1 < slots.destinations ? from + 1 : 0);
    setDone(false);
  }, [open, presetIndex, slots.destinations]);

  const vars = { source: slots.label(source), slot: slots.label(destination), name: names?.[destination] ?? '', from: names?.[source] ?? '' };
  return (
    <Dialog open={open} title={t('copy.title')} onClose={onClose} locked={busy !== null}>
      {busy ? (
        <ProgressBar progress={busy} />
      ) : done ? (
        <>
          <p>{t('copy.done', vars)}</p>
          <div className="sheet-actions">
            <button type="button" className="btn btn-primary" onClick={onClose}>
              {t('action.done')}
            </button>
          </div>
        </>
      ) : (
        <form
          className="sheet-form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await onCopy(destination, source)) setDone(true);
          }}
        >
          <label className="field">
            <span>{t('copy.source')}</span>
            <select value={source} onChange={(e) => setSource(Number(e.target.value))}>
              {Array.from({ length: slots.sources }, (_, i) => (
                <option key={i} value={i}>
                  {option(slots.label, names, i)}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>{t('copy.destination')}</span>
            <select value={destination} onChange={(e) => setDestination(Number(e.target.value))}>
              {Array.from({ length: slots.destinations }, (_, i) => (
                <option key={i} value={i} disabled={i === source}>
                  {option(slots.label, names, i)}
                </option>
              ))}
            </select>
          </label>
          {error && (
            <p className="alert" role="alert">
              {te(error)}
            </p>
          )}
          <div className="sheet-note">
            <p>
              <strong>{t('copy.overwrite', vars)}</strong>
            </p>
            <p>{t(noteKey, vars)}</p>
          </div>
          <div className="sheet-actions">
            <button type="button" className="btn" onClick={onClose}>
              {t('action.cancel')}
            </button>
            <button type="submit" className="btn btn-danger" disabled={source === destination}>
              {t('copy.submit', vars)}
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
