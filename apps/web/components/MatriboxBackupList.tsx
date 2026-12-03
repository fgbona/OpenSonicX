'use client';

import { useState } from 'react';
import { PEDAL_NAMES } from '@pocket-master/core';
import { downloadJson } from '@/lib/backupStore';
import type { MbBackup } from '@/lib/matribox';
import { backupPreset, mbBackupFileName } from '@/lib/matriboxBackups';
import type { Matribox } from '@/lib/useMatribox';
import { when } from './BackupsPanel';
import { Dialog } from './Dialog';
import { MatriboxRestoreChanges } from './MatriboxRestoreChanges';
import { useI18n } from './I18n';

/**
 * The slot backups kept in this browser (a save, an import, a copy and a restore each take one
 * first), like the Pocket Master's: restore one to its slot, download it, or delete it. A restore
 * is an import: the slot is backed up again first, so it can be undone from this same list.
 */
export function MatriboxBackupList({ mb }: { mb: Matribox }) {
  const { t, te, lang } = useI18n();
  const [restoring, setRestoring] = useState<MbBackup | null>(null);
  const [restored, setRestored] = useState(false);
  const [deleting, setDeleting] = useState<MbBackup | null>(null);
  const [keptError, setKeptError] = useState(false);
  const [badBackup, setBadBackup] = useState<string | null>(null);
  const importing = mb.busy === 'Importing';
  const names = mb.unit?.names;

  const restore = async (backup: MbBackup) => {
    try {
      if (await mb.importPreset(backup.index, backupPreset(backup))) setRestored(true);
    } catch (e) {
      console.error('Matribox: a stored backup could not be read', e);
      setBadBackup(e instanceof Error ? e.message : String(e));
    }
  };
  const title = (b: MbBackup) => `${b.label} “${b.name.trim() || t('backups.unnamed')}”`;

  return (
    <section className="panel" aria-label={t('backups.title')}>
      <header className="panel-head">
        <h2>
          {t('backups.title')} <span className="muted">{mb.backups.length}</span>
        </h2>
      </header>
      {mb.storageWarning && <p className="notice small">{t('mb.backupNotKept')}</p>}
      {keptError && (
        <p className="alert" role="alert">
          {t('mb.backupDeleteFailed')}
        </p>
      )}
      {mb.backups.length === 0 ? (
        <p className="muted small panel-empty">{t('mb.backupsEmpty')}</p>
      ) : (
        <ul className="backups">
          {mb.backups.map((b) => (
            <li key={`${b.index}-${b.createdAt}`} className="backup">
              <div className="backup-head">
                <div className="backup-title">
                  <strong>
                    <span className="pedal-badge pedal-badge-matribox">{PEDAL_NAMES.matribox}</span> {title(b)}
                  </strong>
                  <span className="muted small">
                    {when(b.createdAt, lang)} · {t('backups.oneSlot')}
                  </span>
                </div>
                <div className="backup-actions">
                  <button
                    type="button"
                    className="btn btn-small btn-primary"
                    disabled={mb.locked}
                    onClick={() => {
                      mb.clearError();
                      setBadBackup(null);
                      setRestored(false);
                      setRestoring(b);
                    }}
                  >
                    {t('backups.restoreTo', { slot: b.label })}
                  </button>
                  <button type="button" className="btn btn-small" onClick={() => downloadJson(b, mbBackupFileName(b))}>
                    {t('backups.download')}
                  </button>
                  <button type="button" className="btn btn-small" disabled={mb.busy !== null} onClick={() => setDeleting(b)}>
                    {t('backups.delete')}
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Dialog open={deleting !== null} title={t('backups.deleteTitle')} onClose={() => setDeleting(null)}>
        {deleting && (
          <>
            <p>{t('backups.deleteNote', { what: title(deleting), when: when(deleting.createdAt, lang) })}</p>
            <div className="sheet-actions">
              <button type="button" className="btn" onClick={() => downloadJson(deleting, mbBackupFileName(deleting))}>
                {t('backups.download')}
              </button>
              <button type="button" className="btn" onClick={() => setDeleting(null)}>
                {t('action.cancel')}
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  setKeptError(!mb.deleteBackup(deleting));
                  setDeleting(null);
                }}
              >
                {t('backups.delete')}
              </button>
            </div>
          </>
        )}
      </Dialog>
      <Dialog open={restoring !== null} title={t('mb.restoreTitle', { slot: restoring?.label ?? '' })} onClose={() => setRestoring(null)} locked={importing}>
        {restoring &&
          (restored ? (
            <>
              <p>{t('mb.restoreDone', { slot: restoring.label, name: restoring.name.trim() })}</p>
              <div className="sheet-actions">
                <button type="button" className="btn btn-primary" onClick={() => setRestoring(null)}>
                  {t('action.done')}
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="sheet-note">
                <p>
                  <strong>{t('mb.restoreOverwrite', { slot: restoring.label, name: names?.[restoring.index]?.name.trim() ?? '', backup: restoring.name.trim() })}</strong>
                </p>
                <p>{t('mb.restoreNote', { slot: restoring.label })}</p>
              </div>
              <MatriboxRestoreChanges mb={mb} backup={restoring} />
              {(mb.error || badBackup) && (
                <p className="alert" role="alert">
                  {te(mb.error ?? badBackup ?? '')}
                </p>
              )}
              <div className="sheet-actions">
                <button type="button" className="btn" onClick={() => setRestoring(null)} disabled={importing}>
                  {t('action.cancel')}
                </button>
                <button type="button" className="btn btn-danger" disabled={importing} onClick={() => void restore(restoring)}>
                  {t(importing ? 'mb.restoring' : 'mb.restoreSubmit')}
                </button>
              </div>
            </>
          ))}
      </Dialog>
    </section>
  );
}
