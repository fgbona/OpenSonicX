'use client';

import type { PlayRig } from '@/lib/playRig';
import { savePlayRig } from '@/lib/playRig';
import { useI18n } from './I18n';

/** The assistant's "where do you play" menu, the same on every pedal; the choice is kept per browser. */
export function RigSelect({ rig, onChange }: { rig: PlayRig; onChange: (rig: PlayRig) => void }) {
  const { t } = useI18n();
  return (
    <label className="mb-rig">
      {t('mb.rig')}
      <select
        value={rig}
        onChange={(e) => {
          const next = e.target.value === 'amp-return' ? 'amp-return' : 'full';
          onChange(next);
          savePlayRig(next);
        }}
      >
        <option value="full">{t('mb.rigFull')}</option>
        <option value="amp-return">{t('mb.rigReturn')}</option>
      </select>
    </label>
  );
}
