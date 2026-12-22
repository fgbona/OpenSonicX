'use client';

import { useRef, useState } from 'react';
import { MB_CC, mbControlChange, mbSwitch } from '@pocket-master/core';
import { ccChannelOf } from '@/lib/matriboxGlobals';
import type { Matribox } from '@/lib/useMatribox';
import { Fold } from './Fold';
import { useI18n } from './I18n';

/** One Control Change: controller, value. */
type Change = readonly [cc: number, value: number];

/** One looper level, 0..100. It starts empty: the unit does not report it, so no value is made up. */
function Level({ id, label, setLabel, disabled, onSet }: { id: string; label: string; setLabel: string; disabled: boolean; onSet: (value: number) => void }) {
  const { t } = useI18n();
  const [text, setText] = useState('');
  const value = Number(text);
  const ok = text.trim() !== '' && Number.isInteger(value) && value >= 0 && value <= 100;
  return (
    <span className="mb-control">
      <label htmlFor={id}>{label}</label>
      <input id={id} className="bpm-input mb-number" type="number" min={0} max={100} step={1} value={text} disabled={disabled} onChange={(e) => setText(e.target.value)} />
      <button type="button" className="btn btn-small" aria-label={setLabel} disabled={disabled || !ok} onClick={() => onSet(value)}>
        {t('mbLooper.set')}
      </button>
    </span>
  );
}

/**
 * The unit's looper, as the manual's MIDI Control Changes (59..67). The unit answers none of them
 * and does not say what the looper is doing, so these are plain actions: no state is shown.
 */
export function MatriboxLooper({ mb }: { mb: Matribox }) {
  const { t } = useI18n();
  const [confirming, setConfirming] = useState(false);
  const deleteButton = useRef<HTMLButtonElement>(null);
  const off = mb.locked;
  const send = (...changes: readonly Change[]) => void mb.control(() => changes.map(([cc, value]) => mbControlChange(ccChannelOf(mb.globals) ?? 1, cc, value)));
  // The unit records with its looper closed too, and then shows nothing: what records opens it first.
  const OPEN: Change = [MB_CC.looper, mbSwitch(true)];
  const closeConfirm = () => {
    setConfirming(false);
    requestAnimationFrame(() => deleteButton.current?.focus()); // back where the question came from
  };
  const action = (label: string, changes: readonly Change[], primary = false) => (
    <button type="button" className={`btn btn-small${primary ? ' btn-primary' : ''}`} disabled={off} onClick={() => send(...changes)}>
      {label}
    </button>
  );
  return (
    <Fold title={t('mbLooper.title')}>
      <div className="mb-body">
        <div className="practice-actions">
          {action(t('mbLooper.open'), [OPEN])}
          {action(t('mbLooper.close'), [[MB_CC.looper, mbSwitch(false)]])}
        </div>
        <div className="practice-actions">
          {action(t('mbLooper.record'), [OPEN, [MB_CC.looperRecord, 127]], true)}
          {action(t('mbLooper.play'), [[MB_CC.looperPlay, mbSwitch(true)]])}
          {action(t('mbLooper.stop'), [[MB_CC.looperPlay, mbSwitch(false)]])}
          {action(t('mbLooper.autoRecord'), [OPEN, [MB_CC.looperAutoRecord, 127]])}
          {action(t('mbLooper.undo'), [[MB_CC.looperUndo, 127]])}
          {confirming ? (
            <>
              <button
                type="button"
                className="btn btn-small btn-danger"
                disabled={off}
                onClick={() => {
                  send([MB_CC.looperDelete, 127]);
                  closeConfirm();
                }}
              >
                {t('mbLooper.deleteConfirm')}
              </button>
              {/* biome-ignore lint/a11y/noAutofocus: the safe answer takes the focus of the button it replaces */}
              <button type="button" className="btn btn-small" autoFocus onClick={closeConfirm}>
                {t('mbLooper.keep')}
              </button>
            </>
          ) : (
            <button type="button" className="btn btn-small" ref={deleteButton} disabled={off} onClick={() => setConfirming(true)}>
              {t('mbLooper.delete')}
            </button>
          )}
        </div>
        <div className="practice-actions" role="group" aria-label={t('mbLooper.placement')}>
          <span className="small">{t('mbLooper.placement')}</span>
          {action(t('mbLooper.post'), [[MB_CC.looperPlacement, mbSwitch(false)]])}
          {action(t('mbLooper.pre'), [[MB_CC.looperPlacement, mbSwitch(true)]])}
        </div>
        <div className="mb-row">
          <Level id="mb-loop-rec" label={t('mbLooper.recLevel')} setLabel={t('mbLooper.setRecLevel')} disabled={off} onSet={(v) => send([MB_CC.looperRecordVolume, v])} />
          <Level id="mb-loop-play" label={t('mbLooper.playLevel')} setLabel={t('mbLooper.setPlayLevel')} disabled={off} onSet={(v) => send([MB_CC.looperPlaybackVolume, v])} />
        </div>
        <p className="muted small">{t('mbLooper.note')}</p>
      </div>
    </Fold>
  );
}
