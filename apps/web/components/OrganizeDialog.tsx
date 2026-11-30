'use client';

import { useMemo, useState } from 'react';
import { moveSlot, planSetlist, swapSlots, type Progress, type SlotWrite } from '@pocket-master/core';
import { Dialog } from './Dialog';
import { ProgressBar } from './ProgressBar';
import { useI18n } from './I18n';

interface Props {
  open: boolean;
  onClose: () => void;
  /** The name of every slot that can be organized, by slot. */
  names: readonly string[];
  /** The slot as the pedal names it (P03, 17C). */
  label: (slot: number) => string;
  /** The loaded slot, marked in the list. */
  current: number | null;
  /** Why nothing can be written now (read-only unit, unsaved edits); null: Apply is allowed. */
  blocked: string | null;
  /** A step running on the pedal: everything waits, the dialog stays open. */
  busy: boolean;
  progress: Progress | null;
  error: string | null;
  /** Writes the slots, backed up and checked one by one; false when it failed (the error is shown). */
  onApply: (writes: readonly SlotWrite[]) => Promise<boolean>;
}

const identity = (n: number) => Array.from({ length: n }, (_, i) => i);

/**
 * Organize presets: the slots as a list to reorder (drag, the arrows or Alt+Up/Down, Swap with…);
 * nothing is sent until Apply, which lists the slot changes and asks first. Device-neutral: the
 * pedal's flow comes in as onApply (core planSetlist / reorderPresets / mbReorderPresets).
 */
export function OrganizeDialog({ open, onClose, names, label, current, blocked, busy, progress, error, onApply }: Props) {
  const { t, te } = useI18n();
  // order[slot] = the slot whose preset goes there (ids are the slots as read).
  const [order, setOrder] = useState(() => identity(names.length));
  const [swapFrom, setSwapFrom] = useState<number | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [done, setDone] = useState<number | null>(null);
  const [said, setSaid] = useState('');
  const [dragged, setDragged] = useState<number | null>(null);
  // The names were read again (after Apply, or another unit): the order starts over from them.
  const [base, setBase] = useState(names);
  if (base !== names) {
    setBase(names);
    setOrder(identity(names.length));
    setSwapFrom(null);
  }
  const writes = useMemo(() => planSetlist(identity(names.length), order), [order, names.length]);
  const nameOf = (id: number) => names[id]?.trim() || t('organize.unnamed');
  const locked = busy;

  const change = (next: number[], moved: number) => {
    setOrder(next);
    setDone(null);
    setSaid(t('organize.moved', { name: nameOf(moved), label: label(next.indexOf(moved)) }));
  };
  const move = (from: number, to: number) => {
    if (locked || to < 0 || to >= order.length || from === to) return;
    change(moveSlot(order, from, to), order[from] as number);
  };
  const swap = (a: number, b: number) => {
    setSwapFrom(null);
    if (!locked && a !== b) change(swapSlots(order, a, b), order[a] as number);
  };
  const apply = async () => {
    const count = writes.length;
    if (await onApply(writes)) setDone(count);
    // Written or stopped midway, the slots now hold something else: start over from what they hold.
    setOrder(identity(names.length));
    setSaid('');
    setConfirming(false);
  };
  const discard = () => {
    setOrder(identity(names.length));
    setSwapFrom(null);
    setSaid('');
  };
  const close = () => {
    setConfirming(false);
    setSwapFrom(null);
    onClose();
  };

  return (
    <Dialog open={open} title={t('organize.title')} onClose={close} locked={locked}>
      <div className="organize">
        {confirming ? (
          <>
            <p>{t('organize.confirm')}</p>
            <div className="changes">
              <h3>{t('organize.pending', { n: writes.length })}</h3>
              <ul aria-label={t('organize.changes')}>
                {writes.map((w) => (
                  <li key={w.slot}>
                    <span>
                      {label(w.from)} {nameOf(w.from)}
                    </span>
                    <span className="changes-values">→ {label(w.slot)}</span>
                  </li>
                ))}
              </ul>
            </div>
            {busy && progress && <ProgressBar progress={progress} />}
            {error && (
              <p className="alert" role="alert">
                {te(error)}
              </p>
            )}
            <div className="sheet-actions">
              <button type="button" className="btn" disabled={locked} onClick={() => setConfirming(false)}>
                {t('organize.back')}
              </button>
              <button type="button" className="btn btn-primary" disabled={locked || blocked !== null} onClick={() => void apply()}>
                {t('organize.write', { n: writes.length })}
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="muted small">{t('organize.hint')}</p>
            {blocked && (
              <p className="notice" role="status">
                {blocked}
              </p>
            )}
            {error && (
              <p className="alert" role="alert">
                {te(error)}
              </p>
            )}
            {done !== null && (
              <p className="notice" role="status">
                {t('organize.done', { n: done })}
              </p>
            )}
            <p className="organize-said" aria-live="polite">
              {said}
            </p>
            <ol className="organize-list" aria-label={t('organize.list')}>
              {order.map((id, slot) => {
                const pending = id !== slot;
                const name = nameOf(id);
                return (
                  <li
                    key={id}
                    className={`organize-row${pending ? ' is-pending' : ''}${dragged === slot ? ' is-dragged' : ''}`}
                    draggable={!locked}
                    onDragStart={(e) => {
                      setDragged(slot);
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', String(slot));
                    }}
                    onDragEnd={() => setDragged(null)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragged(null);
                      if (dragged !== null) move(dragged, slot); // only a row of this list, never other dropped text
                    }}
                    onKeyDown={(e) => {
                      if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
                      e.preventDefault();
                      move(slot, slot + (e.key === 'ArrowUp' ? -1 : 1));
                    }}
                  >
                    <span className="organize-grip" aria-hidden="true">
                      ⠿
                    </span>
                    <span className="sidebar-badge">{label(slot)}</span>
                    <span className="sidebar-name">{name}</span>
                    {id === current && <span className="muted small">{t('organize.loaded')}</span>}
                    {pending && <span className="organize-was">{t('organize.from', { label: label(id) })}</span>}
                    <span className="organize-actions">
                      <button type="button" className="btn btn-small" disabled={locked || slot === 0} aria-label={t('organize.up', { label: label(slot), name })} onClick={() => move(slot, slot - 1)}>
                        ↑
                      </button>
                      <button
                        type="button"
                        className="btn btn-small"
                        disabled={locked || slot === order.length - 1}
                        aria-label={t('organize.down', { label: label(slot), name })}
                        onClick={() => move(slot, slot + 1)}
                      >
                        ↓
                      </button>
                      {swapFrom === null ? (
                        <button type="button" className="btn btn-small" disabled={locked} aria-label={t('organize.swapAria', { label: label(slot), name })} onClick={() => setSwapFrom(slot)}>
                          {t('organize.swap')}
                        </button>
                      ) : swapFrom === slot ? (
                        <button type="button" className="btn btn-small" aria-pressed="true" onClick={() => setSwapFrom(null)}>
                          {t('organize.swapCancel')}
                        </button>
                      ) : (
                        <button type="button" className="btn btn-small" aria-label={t('organize.swapHereAria', { from: label(swapFrom), to: label(slot), name })} onClick={() => swap(swapFrom, slot)}>
                          {t('organize.swapHere')}
                        </button>
                      )}
                    </span>
                  </li>
                );
              })}
            </ol>
            <div className="sheet-actions">
              <span className="muted small organize-count">{writes.length > 0 ? t('organize.pending', { n: writes.length }) : t('organize.none')}</span>
              <button type="button" className="btn" disabled={locked || writes.length === 0} onClick={discard}>
                {t('organize.discard')}
              </button>
              <button type="button" className="btn" disabled={locked} onClick={close}>
                {t('organize.close')}
              </button>
              <button type="button" className="btn btn-primary" disabled={locked || blocked !== null || writes.length === 0} onClick={() => setConfirming(true)}>
                {t('organize.apply')}
              </button>
            </div>
          </>
        )}
      </div>
    </Dialog>
  );
}
