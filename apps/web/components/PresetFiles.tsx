'use client';

import { type ReactNode, useEffect, useState } from 'react';
import {
  comparePresets,
  decodePreset,
  fromHex,
  parsePresetFile,
  parsePrstFile,
  parseSmartBoxPrst,
  type Difference,
  type PedalKind,
  type Preset,
  type PresetFile,
  type Progress,
} from '@pocket-master/core';
import { pocketFile, readOtherPedalFile, type ConvertSource } from '@/lib/convertPreset';
import { useConvertPreset } from './ConvertPreset';
import { Dialog } from './Dialog';
import { ProgressBar } from './ProgressBar';
import { useI18n } from './I18n';

interface Options {
  connected: boolean;
  /** The preset on the pedal now, to show what loading a file would change. */
  current: Preset | null;
  /** The loaded preset's name, for a conversion. */
  presetName?: string | null;
  busy: Progress | null;
  error: string | null;
  /** The file waiting for confirmation (picked in the header's Import, or in Backups). */
  pending: PresetFile | null;
  onPick: (file: PresetFile | null) => void;
  onImport: (file: PresetFile) => Promise<boolean>;
  onError: (message: string) => void;
  /** The connected pedal of the Pocket Master family (the Pocket Master unless told). */
  pedal?: 'pocket-master' | 'smart-box';
  /** The pedal takes no writes (Smart Box for now): a conversion to it can only be downloaded. */
  readOnly?: boolean;
}

/** Preset files the pickers take: ours (.json) and the .prst that Sonicake's own app exports. */
export const PRESET_FILE_ACCEPT = 'application/json,.json,.prst';
export const isPrstFile = (file: File) => file.name.toLowerCase().endsWith('.prst');

/**
 * Reads a picked preset file of `pedal` (the official apps' .prst: a Pocket Master or a Smart Box one); throws the
 * core's readable error for anything else, another pedal's file included (it is offered as a conversion).
 */
export async function readPresetFile(file: File, pedal: 'pocket-master' | 'smart-box' = 'pocket-master'): Promise<PresetFile> {
  if (isPrstFile(file)) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    return pedal === 'smart-box' ? parseSmartBoxPrst(bytes) : parsePrstFile(bytes);
  }
  return parsePresetFile(await file.text(), pedal);
}
/**
 * The Pocket Master's preset-file flow behind the header's Import and Convert: `pick` reads a chosen
 * file (a Matribox one is offered as a conversion instead), `convertTo` opens the conversion report,
 * and `dialogs` holds the import confirmation and the report to render once on the page.
 */
export function usePresetFiles({ connected, current, presetName, busy, error, pending, onPick, onImport, onError, pedal = 'pocket-master', readOnly = false }: Options): {
  pick: (input: HTMLInputElement) => Promise<void>;
  convertTo: (target: PedalKind) => void;
  dialogs: ReactNode;
} {
  const { t, te } = useI18n();
  const label = (d: Difference) => (d.what === 'param' ? d.name : t(DIFF_KEY[d.what]));
  const [done, setDone] = useState(false);
  // A Matribox preset file picked in Import: offered as a conversion instead.
  const [incoming, setIncoming] = useState<ConvertSource | null>(null);
  useEffect(() => {
    if (pending) setDone(false);
  }, [pending]);

  const pick = async (input: HTMLInputElement) => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      onPick(await readPresetFile(file, pedal));
    } catch (e) {
      const other = readOtherPedalFile(pedal, new Uint8Array(await file.arrayBuffer()));
      if (other) setIncoming(other);
      else onError(e instanceof Error ? e.message : String(e));
    }
  };
  const converter = useConvertPreset({
    pedal,
    loaded: async () => (connected && current ? { kind: pedal, preset: current, name: presetName ?? '' } : null),
    incoming,
    onIncomingClose: () => setIncoming(null),
    onLoad: async (target) => target.kind === pedal && onImport(pocketFile(target.preset, target.name)),
    readOnly,
    busy: busy !== null,
    error: incoming ? error : null,
  });

  const name = pending?.name || t('presetFile.unnamed');
  const dialogs = (
    <>
      {converter.dialog}
      <Dialog open={pending !== null} title={t('presetFile.title')} onClose={() => onPick(null)} locked={busy !== null}>
        {busy ? (
          <ProgressBar progress={busy} />
        ) : done ? (
          <>
            <p>{t('presetFile.done', { name })}</p>
            <div className="sheet-actions">
              <button type="button" className="btn btn-primary" onClick={() => onPick(null)}>
                {t('action.done')}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="sheet-note">
              <p>
                <strong>{t('presetFile.confirm', { name })}</strong>
              </p>
              <p>{t('presetFile.note')}</p>
            </div>
            {current && pending && <Changes differences={comparePresets(current, decodePreset(fromHex(pending.payload), pending.pedal))} label={label} />}
            {error && (
              <p className="alert" role="alert">
                {te(error)}
              </p>
            )}
            <div className="sheet-actions">
              <button type="button" className="btn" onClick={() => onPick(null)}>
                {t('action.cancel')}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={async () => {
                  if (pending && (await onImport(pending))) setDone(true);
                }}
              >
                {t('presetFile.submit')}
              </button>
            </div>
          </>
        )}
      </Dialog>
    </>
  );
  return { pick, convertTo: converter.start, dialogs };
}

export const DIFF_KEY = { order: 'diff.order', model: 'diff.model', on: 'diff.onOff', volume: 'diff.volume' } as const;

/** A list of differences between two presets, under a heading (the import dialog, the tone assistant). */
export function Changes({ differences, label, title }: { differences: readonly Difference[]; label: (d: Difference) => string; title?: string }) {
  const { t } = useI18n();
  const heading = title ?? t('presetFile.changes');
  return (
    <section className="changes" aria-label={heading}>
      <h3>{heading}</h3>
      {differences.length === 0 ? (
        <p className="muted small">{t('presetFile.same')}</p>
      ) : (
        <ul>
          {differences.map((d, i) => (
            <li key={i}>
              {/* A parameter row is the pedal's own data (block, model, parameter name). */}
              <span className={d.what === 'param' ? 'changes-param' : undefined}>
                {'block' in d ? <strong>{d.block} </strong> : null}
                {label(d)}
              </span>
              <span className="changes-values">
                {d.from} → {d.to}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
