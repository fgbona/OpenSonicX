'use client';

import { useId, useRef, useState } from 'react';
import type { MbAssignments, MbExpressionAssignment, MbResolvedBlock } from '@pocket-master/core';
import type { MessageKey } from '@/lib/i18n';
import { Dialog } from './Dialog';
import { MatriboxExpression } from './MatriboxExpression';
import { MatriboxCtrlTab, MatriboxFootswitchTab } from './MatriboxFootswitches';
import { MatriboxQuickKnobs } from './MatriboxQuickKnobs';
import { useI18n } from './I18n';

/** The loaded preset's assignment writes; each is followed by a read-back (useMatribox `assign`). */
export interface MbPresetSettingsActions {
  assignCtrl: (ctrl: number, slot: number, on: boolean) => unknown;
  setFootswitchFunction: (footswitch: number, fn: number, hold: boolean) => unknown;
  setComboFunction: (combo: number, fn: number) => unknown;
  resetFootswitches: () => unknown;
  assignQuickKnob: (knob: number, target: number | null, paramId: number) => unknown;
  assignExpression: (a: MbExpressionAssignment) => unknown;
  clearExpression: (entry: number) => unknown;
}

interface Props {
  open: boolean;
  onClose: () => void;
  assignments: MbAssignments;
  chain: readonly MbResolvedBlock[];
  disabled: boolean;
  /** The last error, already in the page's language; shown here since the page's alert is behind the sheet. */
  error: string | null;
  actions: MbPresetSettingsActions;
}

const TABS: readonly { readonly id: string; readonly label: MessageKey }[] = [
  { id: 'ctrl', label: 'mb.psTabCtrl' },
  { id: 'exp1a', label: 'mb.exp1A' },
  { id: 'exp1b', label: 'mb.exp1B' },
  { id: 'exp2', label: 'mb.exp2' },
  { id: 'knobs', label: 'mb.quickKnobs' },
  { id: 'fs', label: 'mb.psTabFs' },
];

/**
 * The official editor's "Preset Settings" window: CTRL groups, the three expression modes, the quick
 * knobs and the footswitches of the loaded preset, as tabs in one sheet. Every change is a live
 * write followed by a read-back; it is an unsaved edit until the preset is saved.
 */
export function MatriboxPresetSettings({ open, onClose, assignments, chain, disabled, error, actions }: Props) {
  const { t } = useI18n();
  const base = useId();
  const [tab, setTab] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const go = (i: number) => {
    const next = (i + TABS.length) % TABS.length;
    setTab(next);
    tabs.current[next]?.focus();
  };
  const onKey = (e: React.KeyboardEvent) => {
    const to = { ArrowRight: tab + 1, ArrowLeft: tab - 1, Home: 0, End: TABS.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    go(to);
  };
  const id = TABS[tab]?.id ?? 'ctrl';
  return (
    <Dialog open={open} title={t('mb.presetSettings')} onClose={onClose}>
      <div className="mb-ps">
        <p className="muted small">{t('mb.psUnsaved')}</p>
        {error && (
          <p className="alert" role="alert">
            {error}
          </p>
        )}
        <div className="mb-ps-tabs" role="tablist" aria-label={t('mb.presetSettings')} onKeyDown={onKey}>
          {TABS.map((x, i) => (
            <button
              key={x.id}
              ref={(el) => {
                tabs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`${base}-tab-${x.id}`}
              aria-selected={i === tab}
              aria-controls={`${base}-panel`}
              tabIndex={i === tab ? 0 : -1}
              className={`mb-ps-tab${i === tab ? ' is-on' : ''}`}
              onClick={() => setTab(i)}
            >
              {t(x.label)}
            </button>
          ))}
        </div>
        <div className="mb-ps-panel" role="tabpanel" id={`${base}-panel`} aria-labelledby={`${base}-tab-${id}`}>
          {id === 'ctrl' && <MatriboxCtrlTab assignments={assignments} chain={chain} disabled={disabled} onCtrl={(c, s, on) => void actions.assignCtrl(c, s, on)} />}
          {(id === 'exp1a' || id === 'exp1b' || id === 'exp2') && (
            <MatriboxExpression
              key={id}
              group={tab - 1}
              expression={assignments.expression}
              chain={chain}
              disabled={disabled}
              onExpression={(a) => void actions.assignExpression(a)}
              onClear={(entry) => void actions.clearExpression(entry)}
            />
          )}
          {id === 'knobs' && <MatriboxQuickKnobs quickKnobs={assignments.quickKnobs} chain={chain} disabled={disabled} onAssign={(k, target, p) => void actions.assignQuickKnob(k, target, p)} />}
          {id === 'fs' && (
            <MatriboxFootswitchTab
              assignments={assignments}
              disabled={disabled}
              onFunction={(f, fn, hold) => void actions.setFootswitchFunction(f, fn, hold)}
              onCombo={(c, fn) => void actions.setComboFunction(c, fn)}
              onReset={() => void actions.resetFootswitches()}
            />
          )}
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
