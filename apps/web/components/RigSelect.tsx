'use client';

import { useState } from 'react';
import type { PlayRig } from '@/lib/playRig';
import { savePlayRig } from '@/lib/playRig';
import type { GearState } from '@/lib/useGear';
import { useI18n } from './I18n';
import { InstrumentsDialog } from './InstrumentsDialog';

/** The assistant's "where do you play" menu and "My gear" select (a saved instrument or none, with a Manage… button), the same on every pedal; all kept per browser. */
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
      <div className="mb-rig">
        <label className="mb-rig">
          {t('mb.gear')}
          <select value={gear.choice} onChange={(e) => gear.setChoice(e.target.value)}>
            <option value="">{t('instr.none')}</option>
            {gear.instruments.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="btn btn-small" onClick={() => setManaging(true)}>
          {t('instr.manage')}
        </button>
      </div>
      <InstrumentsDialog open={managing} instruments={gear.instruments} onChange={gear.setInstruments} onClose={() => setManaging(false)} />
    </>
  );
}
