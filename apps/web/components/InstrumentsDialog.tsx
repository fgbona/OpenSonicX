'use client';

import { INSTRUMENT_NAME_MAX, INSTRUMENT_TYPES, PICKUP_KINDS, PICKUP_MODEL_MAX, PICKUP_POSITIONS, sanitizeInstrument, type Instrument, type Pickup } from '@pocket-master/core';
import { useState } from 'react';
import { Dialog } from './Dialog';
import { useI18n } from './I18n';

interface Props {
  open: boolean;
  instruments: readonly Instrument[];
  onChange: (list: readonly Instrument[]) => void;
  onClose: () => void;
}

const newId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `i${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`);
const blank = (): Instrument => ({ id: newId(), name: '', type: 'strat', strings: 6, pickups: {} });
const emptyPickup: Pickup = { model: '', kind: 'humbucker', active: false };

/** "My instruments": add, edit and remove the guitars the assistant can be told about. */
export function InstrumentsDialog({ open, instruments, onChange, onClose }: Props) {
  const { t } = useI18n();
  const [draft, setDraft] = useState<Instrument | null>(null);
  const [removing, setRemoving] = useState<Instrument | null>(null);
  // A pickup with no model is left out when the draft is saved (sanitizeInstrument).
  const saved = draft ? sanitizeInstrument(draft) : null;
  const setPickup = (position: (typeof PICKUP_POSITIONS)[number], change: Partial<Pickup>) =>
    setDraft((d) => (d ? { ...d, pickups: { ...d.pickups, [position]: { ...(d.pickups[position] ?? emptyPickup), ...change } } } : d));
  const save = () => {
    if (!draft || !saved) return;
    onChange(instruments.some((i) => i.id === draft.id) ? instruments.map((i) => (i.id === draft.id ? saved : i)) : [...instruments, saved]);
    setDraft(null);
  };
  const close = () => {
    setDraft(null);
    setRemoving(null);
    onClose();
  };

  return (
    <Dialog open={open} title={t('instr.title')} onClose={close}>
      {draft ? (
        <form
          className="sheet-form"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <label className="field">
            {t('instr.name')}
            <input type="text" value={draft.name} maxLength={INSTRUMENT_NAME_MAX} placeholder={t('instr.nameHint')} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          </label>
          <div className="fields">
            <label className="field">
              {t('instr.type')}
              <select value={draft.type} onChange={(e) => setDraft({ ...draft, type: e.target.value as Instrument['type'] })}>
                {INSTRUMENT_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {t(`instr.type.${type}`)}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              {t('instr.strings')}
              <select value={draft.strings} onChange={(e) => setDraft({ ...draft, strings: Number(e.target.value) === 8 ? 8 : Number(e.target.value) === 7 ? 7 : 6 })}>
                {[6, 7, 8].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {PICKUP_POSITIONS.map((position) => {
            const pickup = draft.pickups[position];
            return (
              <fieldset key={position} className="instr-pickup">
                <legend>{t(`instr.pos.${position}`)}</legend>
                <label className="field">
                  {t('instr.model')}
                  <input type="text" value={pickup?.model ?? ''} maxLength={PICKUP_MODEL_MAX} placeholder={t('instr.modelHint')} onChange={(e) => setPickup(position, { model: e.target.value })} />
                </label>
                <div className="fields">
                  <label className="field">
                    {t('instr.kind')}
                    <select
                      aria-label={`${t(`instr.pos.${position}`)}: ${t('instr.kind')}`}
                      value={pickup?.kind ?? 'humbucker'}
                      onChange={(e) => setPickup(position, { kind: e.target.value as Pickup['kind'] })}
                    >
                      {PICKUP_KINDS.map((kind) => (
                        <option key={kind} value={kind}>
                          {t(`instr.kind.${kind}`)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="mb-confirm">
                    <input type="checkbox" checked={pickup?.active ?? false} onChange={(e) => setPickup(position, { active: e.target.checked })} />
                    <span>{t('instr.active')}</span>
                  </label>
                </div>
              </fieldset>
            );
          })}
          <div className="sheet-actions">
            <button type="button" className="btn" onClick={() => setDraft(null)}>
              {t('action.cancel')}
            </button>
            <button type="submit" className="btn btn-primary" disabled={!saved}>
              {t('instr.save')}
            </button>
          </div>
        </form>
      ) : removing ? (
        <>
          <p>{t('instr.removeNote', { name: removing.name })}</p>
          <div className="sheet-actions">
            <button type="button" className="btn" onClick={() => setRemoving(null)}>
              {t('action.cancel')}
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                onChange(instruments.filter((i) => i.id !== removing.id));
                setRemoving(null);
              }}
            >
              {t('instr.remove')}
            </button>
          </div>
        </>
      ) : (
        <>
          {instruments.length === 0 ? (
            <p className="muted small">{t('instr.empty')}</p>
          ) : (
            <ul className="instr-list">
              {instruments.map((i) => (
                <li key={i.id}>
                  <span>{i.name}</span>
                  <span className="muted small">{t(`instr.type.${i.type}`)}</span>
                  <button type="button" className="btn btn-small" aria-label={`${t('instr.edit')} ${i.name}`} onClick={() => setDraft(i)}>
                    {t('instr.edit')}
                  </button>
                  <button type="button" className="btn btn-small" aria-label={`${t('instr.remove')} ${i.name}`} onClick={() => setRemoving(i)}>
                    {t('instr.remove')}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="sheet-actions">
            <button type="button" className="btn" onClick={close}>
              {t('action.done')}
            </button>
            <button type="button" className="btn btn-primary" onClick={() => setDraft(blank())}>
              {t('instr.add')}
            </button>
          </div>
        </>
      )}
    </Dialog>
  );
}
