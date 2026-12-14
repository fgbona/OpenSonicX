'use client';

import { GEAR_MAX } from '@pocket-master/core';
import { useState } from 'react';
import { GEAR_TEXT } from '@/lib/instruments';
import type { PlayRig } from '@/lib/playRig';
import { savePlayRig } from '@/lib/playRig';
import type { GearState } from '@/lib/useGear';
import { useI18n } from './I18n';
import { InstrumentsDialog } from './InstrumentsDialog';

/** The assistant's "where do you play" menu and "My gear" select (a saved instrument, none, or typed text), the same on every pedal; all kept per browser. */
export function RigSelect({ rig, onChange, gear }: { rig: PlayRig; onChange: (rig: PlayRig) => void; gear: GearState }) {
  const { t } = useI18n();
  const [managing, setManaging] = useState(false);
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
        <select value={gear.choice} onChange={(e) => gear.setChoice(e.target.value)}>
          <option value="">{t('instr.none')}</option>
          {gear.instruments.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name}
            </option>
          ))}
          <option value={GEAR_TEXT}>{t('instr.typeIt')}</option>
        </select>
      </label>
      <button type="button" className="btn btn-small" onClick={() => setManaging(true)}>
        {t('instr.manage')}
      </button>
      {gear.choice === GEAR_TEXT && (
        <label className="mb-rig">
          <input type="text" aria-label={t('instr.typeItLabel')} value={gear.text} maxLength={GEAR_MAX} placeholder={t('mb.gearHint')} onChange={(e) => gear.setText(e.target.value)} />
        </label>
      )}
      <InstrumentsDialog open={managing} instruments={gear.instruments} onChange={gear.setInstruments} onClose={() => setManaging(false)} />
    </>
  );
}
