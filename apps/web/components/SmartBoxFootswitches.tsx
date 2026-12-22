'use client';

import { type Edit, type Footswitch, footswitchIsFull, onFootswitch, POCKET_PROFILES, type Preset } from '@pocket-master/core';
import { Fold } from './Fold';
import { useI18n } from './I18n';

interface Props {
  preset: Preset;
  editable: boolean;
  onEdit: (edit: Edit) => void;
  /** Presses the footswitch on the unit, which reports the blocks it switched. */
  onPress: (footswitch: Footswitch) => void;
}

const SWITCHES: readonly Footswitch[] = ['fs1', 'fs2'];

/**
 * Which blocks the Smart Box's footswitches FS1 and FS2 toggle in this preset (record 0x0003): one card
 * a footswitch, a checked chip a block on it. Each press of a chip is one 11 4D write, and a footswitch
 * holds at most the unit's maximum of blocks (a full footswitch's other chips are disabled).
 */
export function SmartBoxFootswitches({ preset, editable, onEdit, onPress }: Props) {
  const { t } = useI18n();
  const max = POCKET_PROFILES['smart-box'].maxBlocksPerFootswitch ?? 0;
  return (
    <Fold title={t('sb.footswitches')}>
      <div className="mb-body">
        <p className="muted small">{t('sb.fsHint', { max })}</p>
      </div>
      <div className="mb-fs-grid sb-fs-grid">
        {SWITCHES.map((fs, i) => {
          const name = fs.toUpperCase();
          return (
            <fieldset key={fs} className="mb-fs">
              <legend>
                <span className="mb-fs-cap" aria-hidden="true">
                  <span>{i + 1}</span>
                </span>
                <span className="mb-fs-name">{name}</span>
              </legend>
              <div className="mb-fs-chips" role="group" aria-label={`${t('fs.group')} ${name}`}>
                {preset.chain.map((block) => {
                  const on = onFootswitch(preset, fs, block.module);
                  const full = footswitchIsFull(preset, fs, block.module);
                  return (
                    <button
                      key={block.module}
                      type="button"
                      aria-pressed={on}
                      aria-label={t('fs.toggle', { fs: name, block: block.label })}
                      className={`mb-chip${on ? ' is-held' : ''}`}
                      disabled={!editable || full}
                      title={full ? t('fs.full', { fs: name, max }) : undefined}
                      onClick={() => onEdit({ kind: 'footswitch', footswitch: fs, module: block.module, on: !on })}
                    >
                      <span className="mb-chip-check" aria-hidden="true" />
                      {block.label}
                    </button>
                  );
                })}
              </div>
              <button type="button" className="btn btn-small sb-fs-press" disabled={!editable} onClick={() => onPress(fs)}>
                {t('sb.press', { fs: name })}
              </button>
            </fieldset>
          );
        })}
      </div>
    </Fold>
  );
}
