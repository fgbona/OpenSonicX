'use client';

import type { DeviceView } from '@/lib/workstation/device';
import { SyncStatus } from './workstation/SyncStatus';
import { RoleChip } from './workstation/RoleButtons';
import type { PresetRole } from '@/lib/workstation/banks';
import { Knob } from './Knob';
import { useI18n } from './I18n';

interface Props {
  /** "17C". */
  label: string;
  name: string;
  /** The preset's style tag ("Rock"); '' when it has none. */
  style: string;
  edited: boolean;
  volume: number;
  disabled: boolean;
  onVolume: (volume: number) => void;
  /** The workstation's view of the unit: the sync chip. */
  device?: DeviceView;
  /** The slot's place in its bank (CLEAN, RHY, LEAD or free), a hint shown beside the name. */
  role?: PresetRole | 'free' | null;
  /** "Bank 17": the bank the slot is in. */
  bank?: string;
  /** Opens the Preset settings sheet (CTRL, expression, knobs, footswitches). */
  onSettings?: () => void;
}

/** The loaded Matribox preset as the Pocket Master's preset header: big label and name, patch volume as a knob.
 * Its actions are the shared PresetActions, in the page's toolbar like the Pocket Master's. */
export function MatriboxHeader(p: Props) {
  const { t } = useI18n();
  return (
    <div className="preset-head">
      <div>
        <p className="eyebrow">
          {t('preset.editBuffer')}
          {p.edited ? ` · ${t('mb.edited')}` : ''}
          {p.style && <span className="mb-style">{p.style}</span>}
        </p>
        <h1 className="preset-name">
          <span className="preset-number">{p.label}</span>
          <span className="preset-title"> {p.name}</span>
        </h1>
        <span className="ws-lcd-tags">
          {p.bank && <span className="ws-lcd-bank">{p.bank}</span>}
          <RoleChip role={p.role ?? null} />
        </span>
        {p.device && <SyncStatus device={p.device} />}
      </div>
      <div className="mb-head-end">
        {p.onSettings && (
          <button type="button" className="btn btn-small mb-ps-button" onClick={p.onSettings}>
            {t('mb.presetSettingsOpen')}
          </button>
        )}
        <section className="fields" aria-label={t('fields.aria')}>
          <Knob label={t('mb.volume')} value={p.volume} min={0} max={100} display={String(p.volume)} disabled={p.disabled} onChange={p.onVolume} />
        </section>
      </div>
    </div>
  );
}
