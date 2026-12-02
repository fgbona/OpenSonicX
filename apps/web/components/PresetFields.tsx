'use client';

import type { Edit, Preset } from '@pocket-master/core';
import { Knob } from './Knob';
import { useI18n } from './I18n';

/**
 * Preset volume as a knob. The dump's 0x2002 record (SonicMaster calls it BPM) is not shown:
 * the unit displays no such value and ignores every write tried (see core slots.ts).
 */
/** `locked`: why the volume is not written while other edits are (the Smart Box for now); its tooltip. */
export function PresetFields({ preset, editable, locked = null, onEdit }: { preset: Preset; editable: boolean; locked?: string | null; onEdit: (edit: Edit) => void }) {
  const { t, te } = useI18n();
  return (
    <section className="fields" aria-label={t('fields.aria')} title={locked ? te(locked) : undefined}>
      {preset.volume !== null && (
        <Knob
          label={t('preset.volume')}
          value={preset.volume}
          min={0}
          max={100}
          display={String(preset.volume)}
          defaultValue={75}
          disabled={!editable || locked !== null}
          onChange={(value) => onEdit({ kind: 'volume', value })}
        />
      )}
    </section>
  );
}
