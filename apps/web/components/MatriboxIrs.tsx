'use client';

import { useState } from 'react';
import { checkMbIrName, isEmptyMbIr, MB_IR_SLOTS } from '@pocket-master/core';
import type { Matribox } from '@/lib/useMatribox';
import { Fold } from './Fold';
import { useI18n } from './I18n';
import { MatriboxSlotSheet } from './MatriboxSlotSheet';

const validName = (name: string) => {
  try {
    checkMbIrName(name);
    return true;
  } catch {
    return false; // the rule is shown in the UI language (mb.nameRule)
  }
};

/** The 20 user IR slots as the unit names them, in a sheet with two tables, each renamable in place (the unit keeps the IR). */
export function MatriboxIrs({ mb }: { mb: Matribox }) {
  const { t } = useI18n();
  const names = (mb.unit?.irNames ?? []).map((n) => (n ?? '').trim());
  const [open, setOpen] = useState(false);
  const [renaming, setRenaming] = useState<{ slot: number; name: string } | null>(null);
  const busy = mb.locked;
  const used = Array.from({ length: MB_IR_SLOTS }, (_, i) => i).filter((i) => !isEmptyMbIr(i, names[i] ?? '')).length;
  const rename = async () => {
    if (!renaming || !validName(renaming.name)) return;
    if (await mb.renameIr(renaming.slot, renaming.name.trim())) setRenaming(null);
  };
  return (
    <Fold title={t('mbIr.title')} open={false}>
      <div className="mb-body">
        <p className="muted small">{t('mbIr.note')}</p>
        <div className="mb-slots-summary">
          <span>{t('mbIr.summary', { used, total: MB_IR_SLOTS })}</span>
          <button type="button" className="btn" onClick={() => setOpen(true)}>
            {t('mbIr.open')}
          </button>
        </div>
      </div>
      <MatriboxSlotSheet
        open={open}
        title={t('mbIr.title')}
        onClose={() => {
          setRenaming(null);
          setOpen(false);
        }}
        count={MB_IR_SLOTS}
        error={mb.error}
        label={(i) => `IR ${i + 1}`}
        caption={(from, to) => t('mbIr.range', { from, to })}
        cells={(i) => {
          const name = names[i] ?? '';
          const empty = isEmptyMbIr(i, name);
          if (renaming?.slot === i) {
            return {
              name: (
                <>
                  <form
                    className="mb-rename"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void rename();
                    }}
                  >
                    <input
                      value={renaming.name}
                      maxLength={16}
                      aria-label={t('mbIr.renameField', { n: i + 1 })}
                      aria-invalid={!validName(renaming.name)}
                      aria-describedby="mb-ir-rename-error"
                      autoComplete="off"
                      spellCheck={false}
                      // biome-ignore lint/a11y/noAutofocus: the field the person just asked for
                      autoFocus
                      onChange={(e) => setRenaming({ slot: i, name: e.target.value })}
                      onKeyDown={(e) => {
                        if (e.key !== 'Escape') return;
                        e.preventDefault(); // cancels the rename, not the sheet
                        setRenaming(null);
                      }}
                    />
                    <button type="submit" className="btn btn-small btn-primary" disabled={busy || !validName(renaming.name)}>
                      {t('mbIr.rename')}
                    </button>
                    <button type="button" className="btn btn-small" onClick={() => setRenaming(null)}>
                      {t('action.cancel')}
                    </button>
                  </form>
                  {renaming.name.length > 0 && !validName(renaming.name) && (
                    <p className="field-error" id="mb-ir-rename-error">
                      {t('mb.nameRule')}
                    </p>
                  )}
                </>
              ),
              actions: null,
            };
          }
          return {
            name: empty ? <span className="muted">{t('mbIr.empty')}</span> : <span title={name}>{name}</span>,
            actions: (
              <button
                type="button"
                className="btn btn-small"
                disabled={busy}
                aria-label={t('mbIr.renameAria', { n: i + 1 })}
                onClick={() => {
                  mb.clearError();
                  setRenaming({ slot: i, name: empty ? '' : name });
                }}
              >
                {t('mbIr.rename')}
              </button>
            ),
          };
        }}
      />
    </Fold>
  );
}
