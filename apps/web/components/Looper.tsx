'use client';

import { useRef, useState } from 'react';
import type { MB_CC } from '@pocket-master/core';
import type { MessageKey } from '@/lib/i18n';
import { Fold } from './Fold';
import { useI18n } from './I18n';

/** The looper's controls: the same names and Control Change numbers on every pedal (59..67). */
export type LooperControl = Extract<keyof typeof MB_CC, `looper${string}`>;
export type LooperChange = readonly [control: LooperControl, value: number];
const ON = 127;
const OFF = 0;

/** One level, 0..100. It starts empty: the unit does not report it, so no value is made up. */
export function Level({ id, label, setLabel, disabled, onSet }: { id: string; label: string; setLabel: string; disabled: boolean; onSet: (value: number) => void }) {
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

interface Props {
  disabled: boolean;
  /** Sends the messages in this order. */
  onSend: (changes: readonly LooperChange[]) => void;
  /** Auto record and undo / redo: the Matribox has them, the two small pedals do not. */
  extras?: boolean;
  note: MessageKey;
}

/**
 * The unit's looper, as the manual's MIDI Control Changes (59..67). The unit answers none of them
 * and does not say what the looper is doing, so these are plain actions: no state is shown.
 */
export function Looper({ disabled: off, onSend, extras = false, note }: Props) {
  const { t } = useI18n();
  const [confirming, setConfirming] = useState(false);
  const deleteButton = useRef<HTMLButtonElement>(null);
  // The unit records with its looper closed too, and then shows nothing: what records opens it first.
  const OPEN: LooperChange = ['looper', ON];
  const closeConfirm = () => {
    setConfirming(false);
    requestAnimationFrame(() => deleteButton.current?.focus()); // back where the question came from
  };
  const action = (label: string, changes: readonly LooperChange[], primary = false) => (
    <button type="button" className={`btn btn-small${primary ? ' btn-primary' : ''}`} disabled={off} onClick={() => onSend(changes)}>
      {label}
    </button>
  );
  return (
    <Fold title={t('mbLooper.title')}>
      <div className="mb-body">
        <div className="practice-actions">
          {action(t('mbLooper.open'), [OPEN])}
          {action(t('mbLooper.close'), [['looper', OFF]])}
        </div>
        <div className="practice-actions">
          {action(t('mbLooper.record'), [OPEN, ['looperRecord', ON]], true)}
          {action(t('mbLooper.play'), [['looperPlay', ON]])}
          {action(t('mbLooper.stop'), [['looperPlay', OFF]])}
          {extras && action(t('mbLooper.autoRecord'), [OPEN, ['looperAutoRecord', ON]])}
          {extras && action(t('mbLooper.undo'), [['looperUndo', ON]])}
          {confirming ? (
            <>
              <button
                type="button"
                className="btn btn-small btn-danger"
                disabled={off}
                onClick={() => {
                  onSend([['looperDelete', ON]]);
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
          {action(t('mbLooper.post'), [['looperPlacement', OFF]])}
          {action(t('mbLooper.pre'), [['looperPlacement', ON]])}
        </div>
        <div className="mb-row">
          <Level id="loop-rec" label={t('mbLooper.recLevel')} setLabel={t('mbLooper.setRecLevel')} disabled={off} onSet={(v) => onSend([['looperRecordVolume', v]])} />
          <Level id="loop-play" label={t('mbLooper.playLevel')} setLabel={t('mbLooper.setPlayLevel')} disabled={off} onSet={(v) => onSend([['looperPlaybackVolume', v]])} />
        </div>
        <p className="muted small">{t(note)}</p>
      </div>
    </Fold>
  );
}
