'use client';

import type { PlayRig } from '@/lib/playRig';
import { GEAR_MAX } from '@pocket-master/core';
import { savePlayGear, savePlayRig } from '@/lib/playRig';
import { useI18n } from './I18n';

/** The assistant's "where do you play" menu and "My gear" text, the same on every pedal; both are kept per browser. */
export function RigSelect({ rig, onChange, gear, onGearChange }: { rig: PlayRig; onChange: (rig: PlayRig) => void; gear: string; onGearChange: (gear: string) => void }) {
  const { t } = useI18n();
  return (
    <>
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
      <label className="mb-rig">
        {t('mb.gear')}
        <input
          type="text"
          value={gear}
          maxLength={GEAR_MAX}
          placeholder={t('mb.gearHint')}
          onChange={(e) => {
            onGearChange(e.target.value);
            savePlayGear(e.target.value);
          }}
        />
      </label>
    </>
  );
}
