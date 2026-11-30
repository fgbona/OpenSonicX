'use client';

import { useState } from 'react';
import { checkMbIrName, firstEmptyMbIr, isEmptyMbIr, MB_IR_SLOTS } from '@pocket-master/core';
import { Dialog } from './Dialog';
import { useI18n } from './I18n';

interface Props {
  open: boolean;
  /** The IR name proposed from the tone's title. */
  initialName: string;
  /** The names the unit lists for its 20 user IR slots. */
  names: readonly string[];
  busy: boolean;
  error: string | null;
  onConfirm: (slot: number, name: string) => void;
  onClose: () => void;
}

const validName = (name: string) => {
  try {
    checkMbIrName(name);
    return true;
  } catch {
    return false; // the rule is shown in the UI language (mb.nameRule)
  }
};

/** Picks the user IR slot and name for a downloaded IR; an occupied slot needs the checkbox (an overwrite cannot be undone). */
export function MatriboxIrConfirm({ open, onClose, busy, ...form }: Props) {
  const { t } = useI18n();
  return (
    <Dialog open={open} title={t('mbIrLoad.title')} onClose={onClose} locked={busy}>
      {open && <IrForm {...form} busy={busy} onClose={onClose} />}
    </Dialog>
  );
}

function IrForm({ initialName, names, busy, error, onConfirm, onClose }: Omit<Props, 'open'>) {
  const { t, te } = useI18n();
  const [slot, setSlot] = useState(() => firstEmptyMbIr(names));
  const [name, setName] = useState(initialName);
  const [confirmed, setConfirmed] = useState(false);
  const current = names[slot]?.trim() ?? '';
  const occupied = !isEmptyMbIr(slot, current);
  const ok = validName(name) && (!occupied || confirmed) && !busy;
  return (
    <form
      className="sheet-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (ok) onConfirm(slot, name.trim());
      }}
    >
      <label className="field">
        <span>{t('mbIrLoad.slot')}</span>
        <select
          value={slot}
          disabled={busy}
          onChange={(e) => {
            setSlot(Number(e.target.value));
            setConfirmed(false);
          }}
        >
          {Array.from({ length: MB_IR_SLOTS }, (_, i) => (
            <option key={i} value={i}>
              IR {i + 1} · {isEmptyMbIr(i, names[i]) ? t('mbIr.empty') : (names[i] ?? '').trim()}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>{t('mbIrLoad.name')}</span>
        <input
          value={name}
          maxLength={16}
          disabled={busy}
          aria-invalid={!validName(name)}
          aria-describedby="mb-ir-name-error"
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      {name.length > 0 && !validName(name) && (
        <p className="field-error" id="mb-ir-name-error">
          {t('mb.nameRule')}
        </p>
      )}
      <div className="sheet-note">
        <p>
          <strong>{occupied ? t('mbIrLoad.noteNamed', { slot: slot + 1, name, current }) : t('mbIrLoad.noteEmpty', { slot: slot + 1, name })}</strong>
        </p>
        {occupied && <p>{t('mbIrLoad.undo')}</p>}
      </div>
      {occupied && (
        <label className="mb-confirm">
          <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} disabled={busy} />
          <span>{t('mbIrLoad.confirm', { slot: slot + 1 })}</span>
        </label>
      )}
      {error && (
        <p className="alert" role="alert">
          {te(error)}
        </p>
      )}
      <div className="sheet-actions">
        <button type="button" className="btn" onClick={onClose} disabled={busy}>
          {t('action.cancel')}
        </button>
        <button type="submit" className={occupied ? 'btn btn-danger' : 'btn btn-primary'} disabled={!ok}>
          {t(busy ? 'mb.saving' : 'mbIrLoad.write', { slot: slot + 1 })}
        </button>
      </div>
    </form>
  );
}
