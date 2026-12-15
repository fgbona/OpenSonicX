'use client';

import { useId, useState } from 'react';
import { MB_FS_COMBO_FUNCTIONS, MB_FS_FUNCTIONS, MB_PRESET_CTRL, mbFsCtrl, type MbAssignments, type MbResolvedBlock } from '@pocket-master/core';
import type { MessageKey } from '@/lib/i18n';
import { mbLookKey } from '@/lib/matriboxLook';
import { pedalStyle, pedalTint } from '@/lib/pedalColors';
import { useI18n } from './I18n';

const SWITCHES = 'ABCD';
const PAIRS = ['A+B', 'B+C', 'C+D'];
/** The firmware's "toggle slot 1..12" functions (read only: the official editor does not offer them). */
const FS_SLOT1 = 24;

/** A footswitch function's name in the page's language. */
function useFnName() {
  const { t } = useI18n();
  return (id: number) => (MB_FS_FUNCTIONS.some((f) => f.id === id) ? t(`mb.fsFn.${id}` as MessageKey) : t('mb.fsFnOther', { n: id - FS_SLOT1 + 1 }));
}

interface CtrlProps {
  assignments: Pick<MbAssignments, 'footswitches' | 'ctrl' | 'presetCtrl'>;
  chain: readonly MbResolvedBlock[];
  disabled: boolean;
  /** `ctrl` 0..3 = CTRL 1..4, MB_PRESET_CTRL = the preset CTRL. */
  onCtrl: (ctrl: number, slot: number, on: boolean) => void;
}

/** CTRL tab: pick CTRL 1..4 or the preset CTRL, then check the blocks it switches. */
export function MatriboxCtrlTab({ assignments, chain, disabled, onCtrl }: CtrlProps) {
  const { t } = useI18n();
  const name = useId();
  const [ctrl, setCtrl] = useState(0);
  const rows = [...assignments.ctrl, assignments.presetCtrl];
  const label = (c: number) => (c === MB_PRESET_CTRL ? t('mb.presetCtrl') : t('mb.ctrlName', { n: c + 1 }));
  const runBy = (c: number) => assignments.footswitches.flatMap((f, i) => (mbFsCtrl(f.press) === c ? [SWITCHES[i] ?? ''] : []));
  const held = rows[ctrl] ?? [];
  const users = runBy(ctrl);
  return (
    <div className="mb-ps-ctrl">
      <fieldset className="mb-ps-ctrl-list">
        <legend>{t('mb.psCtrlPick')}</legend>
        {rows.map((_, c) => (
          <label key={c} className={`mb-ps-ctrl-item${c === ctrl ? ' is-on' : ''}`}>
            <input type="radio" name={name} checked={c === ctrl} onChange={() => setCtrl(c)} />
            <span>{label(c)}</span>
          </label>
        ))}
      </fieldset>
      <fieldset className="mb-ps-ctrl-blocks">
        <legend>{label(ctrl)}</legend>
        <p className="muted small">{ctrl === MB_PRESET_CTRL ? t('mb.presetCtrlHint') : users.length ? users.map((fs) => t('mb.ctrlRunBy', { fs })).join(', ') : t('mb.ctrlUnused')}</p>
        {chain.length === 0 ? (
          <p className="muted small">{t('mb.psNoBlocks')}</p>
        ) : (
          <div className="mb-ps-tiles">
            {chain.map((b) => {
              const on = held.includes(b.slot);
              const block = `${b.position}. ${b.module}`;
              return (
                <label key={b.slot} className={`mb-ps-tile mb-${mbLookKey(b)}${on ? ' is-held' : ''}${on && b.on ? ' is-lit' : ''}`} style={pedalStyle(pedalTint(b.model?.basedOn))}>
                  <input
                    type="checkbox"
                    checked={on}
                    disabled={disabled}
                    aria-label={ctrl === MB_PRESET_CTRL ? t('mb.presetCtrlHolds', { block }) : t('mb.ctrlHolds', { n: ctrl + 1, block })}
                    onChange={() => onCtrl(ctrl, b.slot, !on)}
                  />
                  <span className="mb-ps-tile-module">{b.module}</span>
                  <span className="mb-ps-tile-model">
                    {b.position}. {b.model?.name ?? ''}
                  </span>
                </label>
              );
            })}
          </div>
        )}
      </fieldset>
    </div>
  );
}

interface FsProps {
  assignments: Pick<MbAssignments, 'footswitches' | 'combos'>;
  disabled: boolean;
  onFunction: (footswitch: number, fn: number, hold: boolean) => void;
  onCombo: (combo: number, fn: number) => void;
  onReset: () => void;
}

/** A select of footswitch functions; a value the editor does not offer is shown as it is. */
function FnSelect({ value, ids, label, disabled, onChange }: { value: number; ids: readonly number[]; label: string; disabled: boolean; onChange: (fn: number) => void }) {
  const fnName = useFnName();
  return (
    <select className="param-select" aria-label={label} value={value} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))}>
      {!ids.includes(value) && <option value={value}>{fnName(value)}</option>}
      {ids.map((id) => (
        <option key={id} value={id}>
          {fnName(id)}
        </option>
      ))}
    </select>
  );
}

const ALL = MB_FS_FUNCTIONS.map((f) => f.id);

/** Footswitch tab: what A..D run on a tap and a hold, the pairs pressed together, and Reset (stomp mode). */
export function MatriboxFootswitchTab({ assignments, disabled, onFunction, onCombo, onReset }: FsProps) {
  const { t } = useI18n();
  return (
    <div className="mb-ps-fs">
      <p className="muted small">{t('mb.fsFunctionsHint')}</p>
      <div className="mb-ps-fs-grid">
        {assignments.footswitches.map((f, i) => {
          const fs = SWITCHES[i] ?? '';
          return (
            <fieldset key={fs} className="mb-ps-fs-card">
              <legend>
                <span className="mb-fs-cap" aria-hidden="true">
                  <span>{fs}</span>
                </span>
                <span>{t('mb.footswitchName', { fs })}</span>
              </legend>
              <div className="mb-ps-field">
                <span aria-hidden="true">{t('mb.fsTap')}</span>
                <FnSelect value={f.press} ids={ALL} label={t('mb.fsTapAria', { fs })} disabled={disabled} onChange={(fn) => onFunction(i, fn, false)} />
              </div>
              <div className="mb-ps-field">
                <span aria-hidden="true">{t('mb.fsHold')}</span>
                <FnSelect value={f.hold} ids={ALL} label={t('mb.fsHoldAria', { fs })} disabled={disabled} onChange={(fn) => onFunction(i, fn, true)} />
              </div>
            </fieldset>
          );
        })}
      </div>
      <fieldset className="mb-ps-combos">
        <legend>{t('mb.fsCombos')}</legend>
        <div className="mb-ps-combo-grid">
          {assignments.combos.map((fn, c) => {
            const pair = PAIRS[c] ?? '';
            return (
              <div key={pair} className="mb-ps-field">
                <span aria-hidden="true">{pair}</span>
                <FnSelect value={fn} ids={MB_FS_COMBO_FUNCTIONS} label={t('mb.fsComboAria', { pair })} disabled={disabled} onChange={(next) => onCombo(c, next)} />
              </div>
            );
          })}
        </div>
      </fieldset>
      <div className="mb-ps-reset">
        <p className="muted small">{t('mb.fsResetHint')}</p>
        <button type="button" className="btn btn-small" disabled={disabled} onClick={onReset}>
          {t('mb.fsReset')}
        </button>
      </div>
    </div>
  );
}
