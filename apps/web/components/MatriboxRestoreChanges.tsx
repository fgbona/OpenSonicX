'use client';

import { useEffect, useRef, useState } from 'react';
import { MB_CATALOG, resolveMbPreset, type Difference, type MbPreset } from '@pocket-master/core';
import type { MbBackup } from '@/lib/matribox';
import { backupPreset } from '@/lib/matriboxBackups';
import { mbChanges } from '@/lib/matriboxText';
import type { Matribox } from '@/lib/useMatribox';
import { useI18n } from './I18n';
import { Changes, DIFF_KEY } from './PresetFiles';

/**
 * What restoring a slot backup changes. The unit shows a slot's content only once it is loaded, so
 * the comparison is made for the loaded slot (its edit buffer, unsaved edits included); any other
 * slot shows the backup's own chain with a note instead of a diff.
 */
export function MatriboxRestoreChanges({ mb, backup }: { mb: Matribox; backup: MbBackup }) {
  const { t } = useI18n();
  const unit = mb.unit;
  const isLoaded = unit?.current === backup.index;
  const read = useRef(mb.readEditBuffer);
  read.current = mb.readEditBuffer; // the read is made once per opened backup
  const [today, setToday] = useState<MbPreset | null | 'loading'>(isLoaded ? 'loading' : null);
  const [backed, setBacked] = useState<MbPreset | null>(null);
  useEffect(() => {
    let live = true;
    try {
      setBacked(backupPreset(backup));
    } catch (e) {
      console.error('Matribox: a stored backup could not be read', e);
      setBacked(null);
    }
    if (!isLoaded) return setToday(null);
    setToday('loading');
    void read.current().then((p) => live && setToday(p));
    return () => {
      live = false;
    };
  }, [backup, isLoaded]);
  if (!backed) return null;
  const label = (d: Difference) => (d.what === 'param' ? d.name : t(DIFF_KEY[d.what]));
  if (today === 'loading')
    return (
      <p className="muted small" role="status">
        {t('restoreDiff.loading')}
      </p>
    );
  if (!today) {
    const chain = resolveMbPreset(backed, MB_CATALOG)
      .chain.map((b) => (b.model ? `${b.module} ${b.model.name}` : b.module))
      .join(' → ');
    return (
      <>
        <p className="muted small">{t('mb.restoreNoRead', { slot: backup.label })}</p>
        <p className="small">
          {t('mb.chain')}: {chain || t('mb.empty')}
        </p>
      </>
    );
  }
  const differences = mbChanges(today, backed, MB_CATALOG, t('diff.off'));
  const nameChanged = today.name.trim() !== backed.name.trim();
  return (
    <>
      <p className="small restore-names">
        <strong>{backup.label}</strong> “{today.name.trim() || t('backups.unnamed')}” → “{backed.name.trim() || t('backups.unnamed')}”
      </p>
      {mb.edited && <p className="small">{t('restoreDiff.edited', { slot: backup.label })}</p>}
      {differences.length === 0 && !nameChanged ? (
        <p className="muted small">{t('restoreDiff.same', { slot: backup.label })}</p>
      ) : (
        <Changes differences={differences} label={label} title={t('restoreDiff.title', { slot: backup.label })} />
      )}
    </>
  );
}
