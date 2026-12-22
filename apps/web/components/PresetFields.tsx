'use client';

import { BPM_RANGE, type Edit, type Preset } from '@pocket-master/core';
import { Knob } from './Knob';
import { useI18n } from './I18n';

/**
 * Preset volume as a knob, and on the Smart Box the preset's BPM (the dump's 0x2002 record, written
 * by `11 42 02` and read back). The Pocket Master's unit ignores every BPM write tried (core slots.ts),
 * so it shows no BPM. `onTap` (Smart Box) taps the tempo; the unit reports the new BPM.
 */
export function PresetFields({ preset, editable, onEdit, onTap }: { preset: Preset; editable: boolean; onEdit: (edit: Edit) => void; onTap?: () => void }) {
  const { t } = useI18n();
  return (
    <section className="fields" aria-label={t('fields.aria')}>
      {preset.volume !== null && (
        <Knob
          label={t('preset.volume')}
          value={preset.volume}
          min={0}
          max={100}
          display={String(preset.volume)}
          defaultValue={75}
          disabled={!editable}
          onChange={(value) => onEdit({ kind: 'volume', value })}
        />
      )}
      {preset.pedal === 'smart-box' && preset.bpm !== null && (
        <Knob
          label={t('preset.bpm')}
          value={Math.min(Math.max(preset.bpm, BPM_RANGE.min), BPM_RANGE.max)}
          min={BPM_RANGE.min}
          max={BPM_RANGE.max}
          display={String(preset.bpm)}
          defaultValue={120}
          disabled={!editable}
          onChange={(value) => onEdit({ kind: 'bpm', value: Math.round(value) })}
        />
      )}
      {preset.pedal === 'smart-box' && onTap && (
        <button type="button" className="btn btn-small" disabled={!editable} onClick={onTap}>
          {t('sb.tap')}
        </button>
      )}
    </section>
  );
}
