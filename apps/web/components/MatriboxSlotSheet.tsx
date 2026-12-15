'use client';

import type { ReactNode } from 'react';
import { Dialog } from './Dialog';
import { useI18n } from './I18n';

/** What one slot row shows: the name cell (or the rename form), the capture-type select when the sheet has that column, and the buttons. */
export interface SlotCells {
  readonly name: ReactNode;
  readonly kind?: ReactNode;
  readonly actions: ReactNode;
}

interface Props {
  open: boolean;
  title: string;
  onClose: () => void;
  /** Slots in the unit; they are listed in two tables, the first half on the left. */
  count: number;
  /** "CLONE 3" / "IR 3" for a 0-based slot. */
  label: (slot: number) => string;
  /** The table caption for the 1-based range, e.g. "CLONE 1–5". */
  caption: (from: number, to: number) => string;
  withKind?: boolean;
  /** A message shown in the sheet (the page's alert is behind it). */
  error?: string | null;
  cells: (slot: number) => SlotCells;
}

/** Two side by side tables of unit slots in a sheet (stacked on a phone); one row per slot. */
export function MatriboxSlotSheet({ open, title, onClose, count, label, caption, withKind = false, error, cells }: Props) {
  const { t } = useI18n();
  const half = count / 2;
  return (
    <Dialog open={open} title={title} onClose={onClose}>
      <div className="mb-slots">
        {error && (
          <p className="alert" role="alert">
            {error}
          </p>
        )}
        <div className="mb-slots-tables">
          {[0, 1].map((side) => (
            <table key={side} className={`mb-slots-table${withKind ? ' has-kind' : ''}`}>
              <caption>{caption(side * half + 1, (side + 1) * half)}</caption>
              <thead>
                <tr>
                  <th scope="col">{t('mbSlots.slot')}</th>
                  <th scope="col">{t('mbSlots.name')}</th>
                  {withKind && <th scope="col">{t('mbSlots.kind')}</th>}
                  <th scope="col">
                    <span className="sr-only">{t('mbSlots.actions')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: half }, (_, k) => {
                  const i = side * half + k;
                  const c = cells(i);
                  return (
                    <tr key={i}>
                      <th scope="row">{label(i)}</th>
                      <td className="mb-slots-name">{c.name}</td>
                      {withKind && <td>{c.kind}</td>}
                      <td className="mb-slots-actions">{c.actions}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ))}
        </div>
        <div className="sheet-actions">
          <button type="button" className="btn" onClick={onClose}>
            {t('mb.psClose')}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
