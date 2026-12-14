'use client';

import { useMemo, useState } from 'react';
import { isSmartBoxPrst, PEDAL_NAMES, parseBackupFile, parsePresetFile, parseSmartBoxPrst, type BackupFile, type PresetFile, type Progress, type SlotBackup } from '@pocket-master/core';
import { Dialog } from './Dialog';
import { FlowBackups } from './FlowBackups';
import { useI18n } from './I18n';
import { ProgressBar } from './ProgressBar';
import { PRESET_FILE_ACCEPT, isPrstFile, readPresetFile } from './PresetFiles';
import { RestoreAllChanges, RestoreSingleChanges, type ReadSlot } from './RestoreChanges';
import { PrstExportDialog, PrstImportDialog, type PrstBatch } from './PrstBatch';
import { PrstFileError, readPrstEntries, type PrstEntry } from '@/lib/prstBatch';
import { backupPedal, type BackupPedal } from '@/lib/backupPedal';
import { restoreInstruments } from '@/lib/instruments';

interface Props {
  backups: readonly BackupFile[];
  connected: boolean;
  busy: Progress | null;
  error: string | null;
  flowBackups: readonly BackupFile[];
  storageWarning: string | null;
  onDownload: (file: BackupFile) => void;
  onImport: (file: BackupFile) => void;
  /** A preset file picked here by mistake opens as a preset import instead. */
  onPreset: (file: PresetFile) => void;
  /** A preset file of another pedal dropped here: converted for the connected pedal and opened in the import dialog; false when it is not one. */
  onOtherPedal?: (bytes: Uint8Array) => boolean;
  onRestore: (slot: SlotBackup) => Promise<boolean>;
  onBackupAll: () => Promise<boolean>;
  onRestoreAll: (file: BackupFile) => Promise<boolean>;
  /** What a slot holds today (edit buffer for the loaded one, the stored-preset read otherwise); the restore dialogs compare it with the backup. */
  readSlot?: ReadSlot;
  onDelete: (file: BackupFile) => void;
  /** The connected pedal of the Pocket Master family: a Smart Box .prst is refused on any other. */
  pedal?: 'pocket-master' | 'smart-box';
  /** Export several slots as .prst, import several .prst into chosen slots (the Pocket Master family). */
  prstBatch?: PrstBatch;
}

/** A date and time in the UI language. */
export const when = (iso: string, lang: string) => new Date(iso).toLocaleString(lang === 'pt' ? 'pt-BR' : 'en');

export function BackupsPanel({
  backups,
  connected,
  busy,
  error,
  flowBackups,
  storageWarning,
  onDownload,
  onImport,
  onPreset,
  onOtherPedal,
  onRestore,
  onBackupAll,
  onRestoreAll,
  readSlot,
  onDelete,
  pedal = 'pocket-master',
  prstBatch,
}: Props) {
  const [pending, setPending] = useState<SlotBackup | null>(null);
  /** The file the slot being restored came from: its instruments (if any) come back with it. */
  const [pendingFile, setPendingFile] = useState<BackupFile | null>(null);
  const [done, setDone] = useState(false);
  const [pendingAll, setPendingAll] = useState<BackupFile | null>(null);
  const [doneAll, setDoneAll] = useState(false);
  const [deleting, setDeleting] = useState<BackupFile | null>(null);
  /** What the last import here turned out to be, said next to the button rather than at the top of the page. */
  const [note, setNote] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  /** The backup to show open in the list (the one just imported). */
  const [opened, setOpened] = useState<string | null>(null);
  /** The .prst files picked together, waiting for their slots; and the export picker. */
  const [batch, setBatch] = useState<readonly PrstEntry[] | null>(null);
  const [exporting, setExporting] = useState(false);
  const { t, te, lang } = useI18n();
  /** Which pedal each backup came from; with a pedal connected the list shows its own unless "All pedals" is picked. */
  const [allPedals, setAllPedals] = useState(false);
  const sources = useMemo(() => new Map(backups.map((b) => [b, backupPedal(b)])), [backups]);
  const pedalOf = (b: BackupFile): BackupPedal => sources.get(b) ?? backupPedal(b);
  const pedalLabel = (p: BackupPedal) => (p === 'unknown' ? t('backups.unknownPedal') : PEDAL_NAMES[p]);
  const shown = connected && !allPedals ? backups.filter((b) => pedalOf(b) === pedal) : backups;

  const openPreset = (preset: PresetFile) => {
    onPreset(preset);
    setNote(t('backups.presetFile', { name: preset.name }));
  };

  /**
   * .prst files: one opens in the import confirmation (a Smart Box one through its codec, any other as a Pocket
   * Master .prst); several go to the slot picker, read as the connected pedal's. A Smart Box file under another pedal is refused.
   */
  const importPrst = async (files: readonly File[]) => {
    try {
      const first = new Uint8Array(await files[0]!.arrayBuffer());
      const smart = isSmartBoxPrst(first);
      // Another pedal's file (a Smart Box one on the Pocket Master and the other way round): converted, then the same import dialog.
      if (files.length === 1 && connected && smart !== (pedal === 'smart-box') && onOtherPedal?.(first)) return;
      if (smart && connected && pedal !== 'smart-box') throw new Error('this is a Smart Box .prst file, but the connected pedal is not a Smart Box');
      if (files.length > 1 && prstBatch) {
        if (!smart && connected && pedal === 'smart-box') throw new Error('not a Smart Box .prst file');
        return setBatch(await readPrstEntries(files, smart ? 'smart-box' : 'pocket-master'));
      }
      openPreset(smart ? parseSmartBoxPrst(first) : await readPresetFile(files[0]!));
    } catch (e) {
      if (files.length === 1 && connected && onOtherPedal?.(await files[0]!.arrayBuffer().then((b) => new Uint8Array(b)))) return;
      setImportError(e instanceof PrstFileError ? `${e.fileName}: ${te(e.reason)}` : e instanceof Error ? e.message : String(e));
    }
  };

  const importFile = async (input: HTMLInputElement) => {
    const files = Array.from(input.files ?? []);
    input.value = '';
    const file = files[0];
    if (!file) return;
    setNote(null);
    setImportError(null);
    // A .prst from Sonicake's app is always a single preset: open it where it belongs.
    if (files.every(isPrstFile)) return importPrst(files);
    const text = await file.text();
    try {
      const backup = parseBackupFile(text);
      onImport(backup);
      // The list may already hold it (same file): say what came in and open it, ready to restore.
      setOpened(`${backup.kind}-${backup.createdAt}`);
      setNote(
        t('backups.imported', {
          what: backup.kind === 'session' ? t('backups.all') : `${backup.slots[0]?.label} “${backup.slots[0]?.name}”`,
          count: backup.slots.length,
          when: when(backup.createdAt, lang),
        }),
      );
      return;
    } catch (e) {
      // An exported preset is the likeliest wrong file: open it where it belongs.
      try {
        openPreset(parsePresetFile(text));
      } catch {
        if (!(connected && onOtherPedal?.(new TextEncoder().encode(text)))) setImportError(e instanceof Error ? e.message : String(e));
      }
    }
  };

  return (
    <section className="panel" aria-label={t('backups.title')}>
      <header className="panel-head">
        <h2>
          {t('backups.title')} <span className="muted">{shown.length}</span>
        </h2>
        <div className="backup-actions">
          <button type="button" className="btn btn-small btn-primary" disabled={!connected || busy !== null} onClick={() => void onBackupAll()}>
            {t('backups.backupAll')}
          </button>
          {prstBatch && (
            <button type="button" className="btn btn-small" disabled={!connected || busy !== null} onClick={() => setExporting(true)}>
              {t('prstBatch.button')}
            </button>
          )}
          <label className="btn btn-small file-button">
            {t('backups.import')}
            <input type="file" title="" accept={PRESET_FILE_ACCEPT} multiple={prstBatch !== undefined} onChange={(e) => void importFile(e.currentTarget)} />
          </label>
        </div>
      </header>
      {note && <p className="notice small">{note}</p>}
      {importError && (
        <p className="alert" role="alert">
          {te(importError)}
        </p>
      )}
      {connected && backups.length > 0 && (
        <div className="backup-scope">
          <span className="segmented" role="radiogroup" aria-label={t('backups.scope')}>
            <button type="button" role="radio" aria-checked={!allPedals} className={allPedals ? '' : 'is-on'} onClick={() => setAllPedals(false)}>
              {t('backups.thisPedal', { pedal: PEDAL_NAMES[pedal] })}
            </button>
            <button type="button" role="radio" aria-checked={allPedals} className={allPedals ? 'is-on' : ''} onClick={() => setAllPedals(true)}>
              {t('backups.allPedals')}
            </button>
          </span>
          {!allPedals && backups.length > shown.length && <span className="muted small">{t('backups.hidden', { count: backups.length - shown.length })}</span>}
        </div>
      )}
      {shown.length === 0 ? (
        <p className="muted small panel-empty">{t('backups.empty')}</p>
      ) : (
        <ul className="backups">
          {shown.map((b) => {
            const id = `${b.kind}-${b.createdAt}`;
            const from = pedalOf(b);
            // Another pedal's backup is never written raw: its restore is disabled and the reason shown.
            const foreign = connected && from !== pedal;
            const canRestore = connected && busy === null && !foreign;
            const restoreSlot = (slot: SlotBackup) => {
              setPendingFile(b);
              setDone(false);
              setPending(slot);
            };
            return (
              <li key={id} className={`backup${opened === id ? ' is-new' : ''}`}>
                {/* The actions are on the card itself; only the slot list folds away. */}
                <div className="backup-head">
                  <div className="backup-title">
                    <strong>
                      <span className={`pedal-badge pedal-badge-${from}`}>{pedalLabel(from)}</span> {b.kind === 'session' ? t('backups.all') : `${b.slots[0]?.label} “${b.slots[0]?.name}”`}
                    </strong>
                    <span className="muted small">
                      {when(b.createdAt, lang)} · {b.slots.length === 1 ? t('backups.oneSlot') : t('backups.slots', { count: b.slots.length })}
                    </span>
                  </div>
                  <div className="backup-actions">
                    {b.slots.length > 1 ? (
                      <button
                        type="button"
                        className="btn btn-small btn-primary"
                        disabled={!canRestore}
                        aria-describedby={foreign ? `${id}-foreign` : undefined}
                        onClick={() => {
                          setDoneAll(false);
                          setPendingAll(b);
                        }}
                      >
                        {t('backups.restoreAll')}
                      </button>
                    ) : (
                      b.slots[0] && (
                        <button
                          type="button"
                          className="btn btn-small btn-primary"
                          disabled={!canRestore}
                          aria-describedby={foreign ? `${id}-foreign` : undefined}
                          onClick={() => restoreSlot(b.slots[0]!)}
                        >
                          {t('backups.restoreTo', { slot: b.slots[0].label })}
                        </button>
                      )
                    )}
                    <button type="button" className="btn btn-small" onClick={() => onDownload(b)}>
                      {t('backups.download')}
                    </button>
                    <button type="button" className="btn btn-small" disabled={busy !== null} onClick={() => setDeleting(b)}>
                      {t('backups.delete')}
                    </button>
                  </div>
                </div>
                {foreign && (
                  <p id={`${id}-foreign`} className="muted small backup-foreign">
                    {t('backups.otherPedal', { pedal: pedalLabel(from), current: PEDAL_NAMES[pedal] })}
                  </p>
                )}
                {b.slots.length > 1 && (
                  <details open={opened === id || undefined}>
                    <summary className="btn btn-small backup-toggle">{t('backups.showSlots', { count: b.slots.length })}</summary>
                    <ul className="backup-slots">
                      {b.slots.map((s) => (
                        <li key={s.index}>
                          <span>
                            {s.label} · {s.name || t('backups.unnamed')}
                          </span>
                          <button type="button" className="btn btn-small" disabled={!canRestore} onClick={() => restoreSlot(s)}>
                            {t('backups.restoreTo', { slot: s.label })}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {prstBatch && (
        <>
          <PrstExportDialog open={exporting} connected={connected} busy={busy} error={error} names={prstBatch.names} onClose={() => setExporting(false)} onExport={prstBatch.onExport} />
          <PrstImportDialog entries={batch} connected={connected} busy={busy} error={error} names={prstBatch.names} onClose={() => setBatch(null)} onImport={prstBatch.onImport} />
        </>
      )}
      <Dialog open={deleting !== null} title={t('backups.deleteTitle')} onClose={() => setDeleting(null)}>
        {deleting && (
          <>
            <p>
              {t('backups.deleteNote', { what: deleting.kind === 'session' ? t('backups.all') : `${deleting.slots[0]?.label} “${deleting.slots[0]?.name}”`, when: when(deleting.createdAt, lang) })}
            </p>
            <div className="sheet-actions">
              <button type="button" className="btn" onClick={() => onDownload(deleting)}>
                {t('backups.download')}
              </button>
              <button type="button" className="btn" onClick={() => setDeleting(null)}>
                {t('action.cancel')}
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  onDelete(deleting);
                  setDeleting(null);
                }}
              >
                {t('backups.delete')}
              </button>
            </div>
          </>
        )}
      </Dialog>
      <Dialog open={pendingAll !== null} title={t('restoreAll.title', { count: pendingAll?.slots.length ?? 0 })} onClose={() => setPendingAll(null)} locked={busy !== null}>
        {busy ? (
          <>
            <ProgressBar progress={busy} />
            <p className="muted small">{t('restoreAll.working')}</p>
          </>
        ) : doneAll ? (
          <>
            <p>{t('restoreAll.done', { count: pendingAll?.slots.length ?? 0 })}</p>
            <div className="sheet-actions">
              <button type="button" className="btn btn-primary" onClick={() => setPendingAll(null)}>
                {t('action.done')}
              </button>
            </div>
          </>
        ) : pendingAll ? (
          <>
            <div className="sheet-note">
              <p>{t('restoreAll.note')}</p>
            </div>
            {readSlot && <RestoreAllChanges file={pendingAll} readSlot={readSlot} />}
            {error && (
              <p className="alert" role="alert">
                {te(error)}
              </p>
            )}
            <div className="sheet-actions">
              <button type="button" className="btn" onClick={() => setPendingAll(null)}>
                {t('action.cancel')}
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={async () => {
                  if (await onRestoreAll(pendingAll)) {
                    restoreInstruments(pendingAll);
                    setDoneAll(true);
                  }
                }}
              >
                {t('restoreAll.submit')}
              </button>
            </div>
          </>
        ) : null}
      </Dialog>
      <Dialog open={pending !== null} title={t('restore.title', { slot: pending?.label ?? '' })} onClose={() => setPending(null)} locked={busy !== null}>
        {busy ? (
          <ProgressBar progress={busy} />
        ) : done ? (
          <>
            <p>{t('restore.done', { slot: pending?.label ?? '', name: pending?.name ?? '' })}</p>
            <div className="sheet-actions">
              <button type="button" className="btn btn-primary" onClick={() => setPending(null)}>
                {t('action.done')}
              </button>
            </div>
          </>
        ) : pending ? (
          <>
            <div className="sheet-note">
              <p>
                <strong>{t('restore.overwrite', { slot: pending.label, name: pending.name })}</strong>
              </p>
              <p>{t('restore.note', { slot: pending.label })}</p>
            </div>
            {readSlot && <RestoreSingleChanges slot={pending} readSlot={readSlot} />}
            {error && (
              <p className="alert" role="alert">
                {te(error)}
              </p>
            )}
            {error && flowBackups.length > 0 && <FlowBackups backups={flowBackups} warning={storageWarning} onDownload={onDownload} />}
            <div className="sheet-actions">
              <button type="button" className="btn" onClick={() => setPending(null)}>
                {t('action.cancel')}
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={async () => {
                  if (await onRestore(pending)) {
                    if (pendingFile) restoreInstruments(pendingFile);
                    setDone(true);
                  }
                }}
              >
                {t('restore.submit')}
              </button>
            </div>
          </>
        ) : null}
      </Dialog>
    </section>
  );
}
