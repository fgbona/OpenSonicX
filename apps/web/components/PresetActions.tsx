'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { PEDAL_NAMES, type PedalKind } from '@pocket-master/core';
import { convertTargets } from '@/lib/convertPreset';
import { FileButton } from './FileButton';
import { useI18n } from './I18n';
import { GearIcon, RedoIcon, UndoIcon } from './icons';
import { MatriboxMore } from './MatriboxMore';

/** The shortcut modifier as the keyboard labels it. */
const MOD = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+';

export interface PresetActionsProps {
  /** The editor's pedal: the Convert menu lists every other supported pedal. */
  readonly pedal: PedalKind;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly onUndo: () => void;
  readonly onRedo: () => void;
  /** Read waits while a request runs. */
  readonly readDisabled: boolean;
  readonly onRead: () => void;
  /** The loaded preset has unsaved edits: Revert and Save light up. */
  readonly edited: boolean;
  readonly onRevert: () => void;
  readonly saveDisabled: boolean;
  readonly onSave: () => void;
  readonly onCopy: () => void;
  readonly onExport: () => void;
  /** Smart Box only: also offers the .prst SonicLink opens. */
  readonly onExportPrst?: () => void;
  readonly onPickFile: (input: HTMLInputElement) => void;
  /** The file picker's name ("Choose a … preset file"), the file types it takes. */
  readonly pickLabel: string;
  readonly pickAccept: string;
  readonly onConvert: (target: PedalKind) => void;
  readonly tuner: boolean;
  readonly onTuner: (on: boolean) => void;
  readonly onOptions: () => void;
  /** An action the pedal's editor is busy or locked for: all the file and write actions wait. */
  readonly locked: boolean;
  /**
   * Why the pedal takes no writes (Smart Box for now): every action that would write to it stays in
   * its place, disabled, with this reason as its tooltip. Read, Export, Convert and Options still work.
   */
  readonly readOnly?: string | null;
  /** Under `readOnly`, the preset actions and the Tuner still work (Undo, Redo, Revert, Save…, Copy…, Import, Tuner). */
  readonly presetWrites?: boolean;
}

/**
 * The preset's actions, in the same order and place on every pedal (the editors pass their own
 * handlers): Undo, Redo, Read, Revert, Save…, then the secondary ones that fold into "More actions"
 * on a narrow screen: Copy…, Export preset, Import preset…, Convert preset to…, Tuner, Global options.
 */
export function PresetActions(p: PresetActionsProps) {
  const { t, te } = useI18n();
  const ro = p.readOnly ? te(p.readOnly) : undefined;
  const live = p.locked || (ro !== undefined && !p.presetWrites);
  const liveTitle = p.presetWrites ? undefined : ro;
  return (
    <div className="mb-head-actions" role="group" aria-label={t('act.group')}>
      <button type="button" className="btn btn-icon" disabled={live || !p.canUndo} aria-label={t('action.undo')} title={liveTitle ?? `${t('action.undo')} (${MOD}Z)`} onClick={p.onUndo}>
        <UndoIcon />
      </button>
      <button type="button" className="btn btn-icon" disabled={live || !p.canRedo} aria-label={t('action.redo')} title={liveTitle ?? `${t('action.redo')} (${MOD}⇧Z)`} onClick={p.onRedo}>
        <RedoIcon />
      </button>
      <button type="button" className="btn btn-primary" disabled={p.readDisabled} onClick={p.onRead}>
        {t('action.read')}
      </button>
      <button type="button" className="btn" disabled={live || !p.edited} title={liveTitle ?? (p.edited ? undefined : t('act.revertNone'))} onClick={p.onRevert}>
        {t('action.revert')}
      </button>
      <button
        type="button"
        className={p.edited ? 'btn is-unsaved' : 'btn'}
        disabled={p.saveDisabled || (ro !== undefined && !p.presetWrites)}
        title={liveTitle ?? (p.edited ? t('ws.paramEdited') : undefined)}
        onClick={p.onSave}
      >
        {t('action.save')}
      </button>
      <MatriboxMore>
        <button type="button" className="btn" disabled={live} title={liveTitle} onClick={p.onCopy}>
          {t('action.copy')}
        </button>
        <button type="button" className="btn" disabled={p.locked} onClick={p.onExport}>
          {t('act.exportPreset')}
        </button>
        {p.onExportPrst && (
          <button type="button" className="btn" disabled={p.locked} title={t('act.exportPrstHint')} onClick={p.onExportPrst}>
            {t('act.exportPrst')}
          </button>
        )}
        <FileButton className="btn" accept={p.pickAccept} pickLabel={p.pickLabel} disabled={live} title={liveTitle} onPick={p.onPickFile}>
          {t('act.importPreset')}
        </FileButton>
        <ConvertMenu pedal={p.pedal} disabled={p.locked} onConvert={p.onConvert} />
        <button type="button" className={`btn${p.tuner ? ' btn-primary' : ''}`} aria-pressed={p.tuner} disabled={live} title={liveTitle} onClick={() => p.onTuner(!p.tuner)}>
          {t('action.tuner')}
        </button>
        <button type="button" className="btn btn-icon act-options" aria-label={t('settings.open')} title={t('settings.open')} disabled={p.locked} onClick={p.onOptions}>
          <GearIcon />
          <span className="act-options-label" aria-hidden="true">
            {t('settings.open')}
          </span>
        </button>
      </MatriboxMore>
    </div>
  );
}

/** "Convert preset to… ▾": a disclosure listing every other supported pedal; a choice opens that conversion's report. */
function ConvertMenu({ pedal, disabled, onConvert }: { pedal: PedalKind; disabled: boolean; onConvert: (target: PedalKind) => void }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const listId = useId();
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: closes the disclosure on Escape; the controls inside are the interactive ones
    <span
      ref={box}
      className="act-convert"
      onKeyDown={(e) => {
        if (!open || e.key !== 'Escape') return;
        e.stopPropagation();
        setOpen(false);
        toggle.current?.focus();
      }}
    >
      <button
        ref={toggle}
        type="button"
        className="btn"
        disabled={disabled}
        aria-expanded={open}
        aria-controls={listId}
        onClick={(e) => {
          e.stopPropagation(); // the folded "More actions" menu stays open while this one lists its targets
          setOpen(!open);
        }}
      >
        {t('act.convert')} <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <ul id={listId} className="act-convert-list">
          {convertTargets(pedal).map((target) => (
            <li key={target}>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setOpen(false);
                  onConvert(target);
                }}
              >
                {PEDAL_NAMES[target]}
              </button>
            </li>
          ))}
        </ul>
      )}
    </span>
  );
}
