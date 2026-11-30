'use client';

import { useState } from 'react';
import type { Matribox } from '@/lib/useMatribox';
import { Dialog } from './Dialog';
import { useI18n } from './I18n';

/**
 * Shown while the unit's replies differ from firmware V1.2.2's (the editor was built on it): editing
 * is off, and the person can allow it anyway for this session after a confirmation.
 */
export function MatriboxFormatNotice({ mb }: { mb: Matribox }) {
  const { t } = useI18n();
  const [asking, setAsking] = useState(false);
  if (!mb.formatReasons || mb.writeAllowed) return null;
  return (
    <>
      <div className="alert mb-format" role="alert">
        <p>{t('mb.formatUnknown')}</p>
        <details>
          <summary>{t('mb.formatDetails')}</summary>
          <ul>
            {mb.formatReasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        </details>
        <button type="button" className="btn btn-small" onClick={() => setAsking(true)}>
          {t('mb.formatAllow')}
        </button>
      </div>
      <Dialog open={asking} title={t('mb.formatAllow')} onClose={() => setAsking(false)}>
        <p>{t('mb.formatConfirm')}</p>
        <div className="sheet-actions">
          <button type="button" className="btn" onClick={() => setAsking(false)}>
            {t('action.cancel')}
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => {
              setAsking(false);
              mb.allowWriting();
            }}
          >
            {t('mb.formatAllowConfirm')}
          </button>
        </div>
      </Dialog>
    </>
  );
}
