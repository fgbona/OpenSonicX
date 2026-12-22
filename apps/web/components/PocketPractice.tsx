'use client';

import { useState } from 'react';
import { METRONOMES, type PracticeControl } from '@pocket-master/core';
import { Fold } from './Fold';
import { useI18n } from './I18n';
import { Level, Looper } from './Looper';

export type PracticeChange = readonly [control: PracticeControl, value: number];

interface Props {
  disabled: boolean;
  /** Sends the messages in this order. The pedal answers none of them. */
  onSend: (changes: readonly PracticeChange[]) => void;
}

/**
 * The Practice tab of the Pocket Master and the Smart Box: the looper and the metronomes of the drum
 * machine. The pedal reports none of this back, so these are plain actions and no state is shown.
 */
export function PocketPractice({ disabled, onSend }: Props) {
  const { t } = useI18n();
  // Only what was picked here: empty until then.
  const [signature, setSignature] = useState('');
  return (
    <div className="practice">
      <Looper disabled={disabled} onSend={onSend as Parameters<typeof Looper>[0]['onSend']} note="practice.looperNote" />
      <Fold title={t('practice.metronome')}>
        <div className="mb-body">
          <div className="practice-actions">
            <button type="button" className="btn btn-small btn-primary" disabled={disabled} onClick={() => onSend([['drumPlay', 127]])}>
              {t('mbDrum.play')}
            </button>
            <button type="button" className="btn btn-small" disabled={disabled} onClick={() => onSend([['drumPlay', 0]])}>
              {t('mbDrum.stop')}
            </button>
          </div>
          <div className="mb-row">
            <span className="mb-control">
              <label htmlFor="metronome-signature">{t('practice.signature')}</label>
              <select
                id="metronome-signature"
                className="param-select"
                value={signature}
                disabled={disabled}
                onChange={(e) => {
                  setSignature(e.target.value);
                  onSend([['drumRhythm', Number(e.target.value)]]);
                }}
              >
                <option value="" disabled>
                  —
                </option>
                {METRONOMES.map((name, i) => (
                  <option key={name} value={i}>
                    {name}
                  </option>
                ))}
              </select>
            </span>
            <Level id="metronome-volume" label={t('practice.volume')} setLabel={t('practice.setVolume')} disabled={disabled} onSet={(v) => onSend([['drumVolume', v]])} />
          </div>
          <p className="muted small">{t('practice.metronomeNote')}</p>
        </div>
      </Fold>
    </div>
  );
}
