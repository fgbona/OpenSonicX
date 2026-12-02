'use client';

import { useEffect, useState } from 'react';
import { presetLabel, USER_PRESETS, type PresetFile, type Progress } from '@pocket-master/core';
import { Dialog } from './Dialog';
import { useI18n } from './I18n';
import { ProgressBar } from './ProgressBar';
import { duplicateSlots, slotFromFileName, type PrstEntry } from '@/lib/prstBatch';

/** What the Backups panel needs from the Smart Box to export and import several .prst files at once. */
export interface PrstBatch {
  /** The names of the slots, P01 first (null until read). */
  readonly names: readonly string[] | null;
  readonly onExport: (indexes: readonly number[]) => Promise<boolean>;
  readonly onImport: (items: readonly { slot: number; preset: PresetFile }[]) => Promise<boolean>;
}

interface Common {
  connected: boolean;
  busy: Progress | null;
  error: string | null;
  names: readonly string[] | null;
  onClose: () => void;
}

const SLOTS = Array.from({ length: USER_PRESETS }, (_, i) => i);

/** Several user slots out as .prst files, one each (SonicLink asks which presets to export too). */
export function PrstExportDialog({ open, connected, busy, error, names, onClose, onExport }: Common & { open: boolean; onExport: PrstBatch['onExport'] }) {
  const { t, te } = useI18n();
  const [picked, setPicked] = useState<readonly number[]>([]);
  useEffect(() => {
    if (open) setPicked([]);
  }, [open]);
  const toggle = (slot: number) => setPicked((now) => (now.includes(slot) ? now.filter((s) => s !== slot) : [...now, slot].sort((a, b) => a - b)));
  return (
    <Dialog open={open} title={t('prstBatch.exportTitle')} onClose={onClose} locked={busy !== null}>
      {busy ? (
        <ProgressBar progress={busy} />
      ) : (
        <>
          <p className="muted small">{t('prstBatch.exportHint')}</p>
          <div className="sheet-actions">
            <button type="button" className="btn btn-small" onClick={() => setPicked(SLOTS)}>
              {t('prstBatch.all')}
            </button>
            <button type="button" className="btn btn-small" onClick={() => setPicked([])}>
              {t('prstBatch.none')}
            </button>
          </div>
          <ul className="backup-slots" aria-label={t('prstBatch.exportList')}>
            {SLOTS.map((slot) => (
              <li key={slot}>
                <label>
                  <input type="checkbox" checked={picked.includes(slot)} onChange={() => toggle(slot)} /> {presetLabel(slot)} · {names?.[slot]?.trim() || t('backups.unnamed')}
                </label>
              </li>
            ))}
          </ul>
          {error && (
            <p className="alert" role="alert">
              {te(error)}
            </p>
          )}
          <div className="sheet-actions">
            <button type="button" className="btn" onClick={onClose}>
              {t('action.cancel')}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!connected || picked.length === 0}
              onClick={async () => {
                if (await onExport(picked)) onClose();
              }}
            >
              {t('prstBatch.exportSubmit', { count: picked.length })}
            </button>
          </div>
        </>
      )}
    </Dialog>
  );
}

/** Several .prst files into chosen user slots: each slot is backed up first, then written and checked. */
export function PrstImportDialog({ entries, connected, busy, error, names, onClose, onImport }: Common & { entries: readonly PrstEntry[] | null; onImport: PrstBatch['onImport'] }) {
  const { t, te } = useI18n();
  const [slots, setSlots] = useState<readonly (number | null)[]>([]);
  const [done, setDone] = useState(false);
  useEffect(() => {
    // A file named like an export ("P31-...") goes back to its slot; any other waits for a choice.
    setSlots(entries?.map((e) => slotFromFileName(e.fileName)) ?? []);
    setDone(false);
  }, [entries]);
  const twice = duplicateSlots(slots);
  const ready = entries !== null && slots.length === entries.length && slots.every((s) => s !== null) && twice.length === 0;
  return (
    <Dialog open={entries !== null} title={t('prstBatch.importTitle', { count: entries?.length ?? 0 })} onClose={onClose} locked={busy !== null}>
      {busy ? (
        <>
          <ProgressBar progress={busy} />
          <p className="muted small">{t('restoreAll.working')}</p>
        </>
      ) : done ? (
        <>
          <p>{t('prstBatch.importDone', { count: entries?.length ?? 0 })}</p>
          <div className="sheet-actions">
            <button type="button" className="btn btn-primary" onClick={onClose}>
              {t('action.done')}
            </button>
          </div>
        </>
      ) : entries ? (
        <>
          <div className="sheet-note">
            <p>{t('prstBatch.importNote')}</p>
          </div>
          <ul className="backup-slots" aria-label={t('prstBatch.importList')}>
            {entries.map((entry, i) => (
              <li key={`${i}-${entry.fileName}`}>
                <span>
                  {entry.fileName} · {entry.preset.name || t('backups.unnamed')}
                </span>
                <select
                  aria-label={t('prstBatch.slotFor', { file: entry.fileName })}
                  value={slots[i] ?? ''}
                  onChange={(e) => setSlots((now) => now.map((s, j) => (j === i ? (e.target.value === '' ? null : Number(e.target.value)) : s)))}
                >
                  <option value="">{t('prstBatch.chooseSlot')}</option>
                  {SLOTS.map((slot) => (
                    <option key={slot} value={slot}>
                      {presetLabel(slot)} · {names?.[slot]?.trim() || t('backups.unnamed')}
                    </option>
                  ))}
                </select>
              </li>
            ))}
          </ul>
          {twice.length > 0 && (
            <p className="alert" role="alert">
              {t('prstBatch.twice', { slots: twice.map(presetLabel).join(', ') })}
            </p>
          )}
          {error && (
            <p className="alert" role="alert">
              {te(error)}
            </p>
          )}
          <div className="sheet-actions">
            <button type="button" className="btn" onClick={onClose}>
              {t('action.cancel')}
            </button>
            <button
              type="button"
              className="btn btn-danger"
              disabled={!connected || !ready}
              onClick={async () => {
                if (entries && ready && (await onImport(entries.map((e, i) => ({ slot: slots[i]!, preset: e.preset }))))) setDone(true);
              }}
            >
              {t('prstBatch.importSubmit', { count: entries.length })}
            </button>
          </div>
        </>
      ) : null}
    </Dialog>
  );
}
