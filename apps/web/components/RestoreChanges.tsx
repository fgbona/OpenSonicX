'use client';

import { useEffect, useRef, useState } from 'react';
import { decodePreset, fromHex, type BackupFile, type Difference, type SlotBackup } from '@pocket-master/core';
import { slotChange, type SlotChange, type SlotToday } from '@/lib/restoreDiff';
import { useI18n } from './I18n';
import { Changes, DIFF_KEY } from './PresetFiles';

export type ReadSlot = (index: number) => Promise<SlotToday | null>;

const backupPreset = (slot: SlotBackup) => decodePreset(fromHex(slot.payload), slot.pedal);

/** The label of a difference row, as the import dialog shows it. */
function useDiffLabel() {
  const { t } = useI18n();
  return (d: Difference) => (d.what === 'param' ? d.name : t(DIFF_KEY[d.what]));
}

/** "Today → after" for a slot name, with the block differences below (the import dialog's list). */
function SlotDiff({ change, edited }: { change: SlotChange; edited: boolean }) {
  const { t } = useI18n();
  const label = useDiffLabel();
  return (
    <>
      <p className="small restore-names">
        <strong>{change.label}</strong> “{change.from || t('backups.unnamed')}” → “{change.to || t('backups.unnamed')}”
      </p>
      {edited && <p className="small">{t('restoreDiff.edited', { slot: change.label })}</p>}
      <Changes differences={change.differences} label={label} title={t('restoreDiff.title', { slot: change.label })} />
    </>
  );
}

/** One slot: what it holds today (the edit buffer when it is the loaded one, else the stored-preset read) against the backup. */
export function RestoreSingleChanges({ slot, readSlot }: { slot: SlotBackup; readSlot: ReadSlot }) {
  const { t } = useI18n();
  const read = useRef(readSlot);
  read.current = readSlot; // the read follows the loaded preset; the dialog compares once per opened slot
  const [state, setState] = useState<{ change: SlotChange | null; edited: boolean } | 'loading' | 'none'>('loading');
  useEffect(() => {
    let live = true;
    setState('loading');
    read
      .current(slot.index)
      .then((today) => {
        if (!live) return;
        if (!today) return setState('none');
        const change = slotChange(slot.index, slot.label, { name: today.name, preset: today.preset }, { name: slot.name, preset: backupPreset(slot) });
        setState({ change, edited: today.edited });
      })
      .catch((e) => {
        console.error('restore: could not read the slot', e);
        if (live) setState('none');
      });
    return () => {
      live = false;
    };
  }, [slot]);
  if (state === 'loading')
    return (
      <p className="muted small" role="status">
        {t('restoreDiff.loading')}
      </p>
    );
  if (state === 'none') return <p className="muted small">{t('restoreDiff.unavailable')}</p>;
  if (!state.change) return <p className="muted small">{t('restoreDiff.same', { slot: slot.label })}</p>;
  return <SlotDiff change={state.change} edited={state.edited} />;
}

/** Every slot of a backup file: the slots that would change, each expandable to its block diff, and the count that would not. */
export function RestoreAllChanges({ file, readSlot }: { file: BackupFile; readSlot: ReadSlot }) {
  const { t } = useI18n();
  const label = useDiffLabel();
  const read = useRef(readSlot);
  read.current = readSlot;
  const [result, setResult] = useState<{ changes: readonly SlotChange[]; unchanged: number; edited: boolean } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    setResult(null);
    setFailed(false);
    (async () => {
      const changes: SlotChange[] = [];
      let unchanged = 0;
      let edited = false;
      for (const slot of file.slots) {
        const today = await read.current(slot.index);
        if (!live) return;
        if (!today) return setFailed(true);
        edited ||= today.edited;
        const change = slotChange(slot.index, slot.label, { name: today.name, preset: today.preset }, { name: slot.name, preset: backupPreset(slot) });
        if (change) changes.push(change);
        else unchanged += 1;
      }
      if (live) setResult({ changes, unchanged, edited });
    })().catch((e) => {
      console.error('restore all: could not read the slots', e);
      if (live) setFailed(true);
    });
    return () => {
      live = false;
    };
  }, [file]);
  if (failed) return <p className="muted small">{t('restoreDiff.unavailable')}</p>;
  if (!result)
    return (
      <p className="muted small" role="status">
        {t('restoreDiff.loadingAll', { count: file.slots.length })}
      </p>
    );
  return (
    <section className="restore-all-changes" aria-label={t('restoreDiff.allTitle')}>
      <h3>{t('restoreDiff.allTitle')}</h3>
      {result.edited && <p className="small">{t('restoreDiff.editedAll')}</p>}
      <p className="small">{t('restoreDiff.summary', { changed: result.changes.length, unchanged: result.unchanged })}</p>
      <ul className="restore-slot-list">
        {result.changes.map((c) => (
          <li key={c.index}>
            <details>
              <summary>
                {c.label} “{c.from || t('backups.unnamed')}” → “{c.to || t('backups.unnamed')}”
              </summary>
              <Changes differences={c.differences} label={label} title={t('restoreDiff.title', { slot: c.label })} />
            </details>
          </li>
        ))}
      </ul>
    </section>
  );
}
