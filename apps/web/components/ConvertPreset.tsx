'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { BlockReport, PedalKind } from '@pocket-master/core';
import { downloadText } from '@/lib/backupStore';
import { convert, otherPedal, pedalName, type Conversion, type ConvertSource } from '@/lib/convertPreset';
import type { MessageKey } from '@/lib/messages';
import { Dialog } from './Dialog';
import { useI18n } from './I18n';

interface Props {
  /** This editor's pedal. */
  readonly pedal: PedalKind;
  readonly disabled: boolean;
  /** The loaded preset (unsaved edits included); null when it could not be read. */
  readonly loaded: () => Promise<ConvertSource | null>;
  /** A file of the other pedal picked in this editor's Import, waiting for its conversion. */
  readonly incoming: ConvertSource | null;
  readonly onIncomingClose: () => void;
  /** Puts a converted preset of this pedal in its edit buffer (not saved); false when it failed. */
  readonly onLoad: (target: ConvertSource) => Promise<boolean>;
  readonly busy: boolean;
  readonly error: string | null;
  /** The button's classes, to match the editor's other file buttons. */
  readonly buttonClass?: string;
}

const VIA: Record<'family' | 'closest', MessageKey> = { family: 'convert.family', closest: 'convert.closest' };

/**
 * *Convert to <other pedal>…*: the loaded preset rebuilt for the other pedal, with a report of what
 * changed, downloaded as that pedal's preset file. A file of the other pedal picked in Import comes
 * here too (`incoming`): converted to this pedal, it can also go into the edit buffer, unsaved.
 */
export function ConvertPreset({ pedal, disabled, loaded, incoming, onIncomingClose, onLoad, busy, error, buttonClass = 'btn' }: Props) {
  const { t, te } = useI18n();
  const [conversion, setConversion] = useState<Conversion | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!incoming) return;
    setDone(false);
    try {
      setConversion(convert(incoming));
      setFailure(null);
    } catch (e) {
      setFailure(e instanceof Error ? e.message : String(e));
    }
  }, [incoming]);
  const target = otherPedal(pedal);

  const start = async () => {
    setDone(false);
    setFailure(null);
    try {
      const source = await loaded();
      if (source) setConversion(convert(source));
    } catch (e) {
      console.error('conversion failed', e);
      setFailure(e instanceof Error ? e.message : String(e));
    }
  };
  const close = () => {
    setConversion(null);
    setFailure(null);
    if (incoming) onIncomingClose();
  };
  const report = conversion?.report;
  const reason = (r: string) => t(`convert.reason.${r}` as MessageKey, { pedal: report?.to ?? '' });
  const outcome = (b: BlockReport) => {
    const o = b.outcome;
    if (o.kind === 'dropped') return t('convert.dropped', { reason: reason(o.reason) });
    if (o.kind === 'approximated') return `${o.target} · ${t(VIA[o.via])}`;
    return `${o.target} · ${t(o.kind === 'exact' ? 'convert.exact' : 'convert.generic')}`;
  };
  const into = conversion?.target.kind ?? target;
  const canLoad = conversion !== null && conversion.target.kind === pedal;

  return (
    <>
      <button type="button" className={buttonClass} disabled={disabled} onClick={() => void start()}>
        {t('convert.to', { pedal: pedalName(target) })}
      </button>
      {failure && !conversion && (
        <p className="alert" role="alert">
          {te(failure)}
        </p>
      )}
      {/* On <body>: the button may sit in a folded header menu, which hides its box. */}
      {typeof document !== 'undefined' &&
        createPortal(
          <Dialog open={conversion !== null} title={t('convert.title', { pedal: pedalName(into) })} onClose={close} locked={busy}>
            {conversion && report && (
              <>
                <div className="sheet-note">
                  <p>
                    <strong>{t('convert.intro', { name: conversion.source.name || t('presetFile.unnamed'), from: report.from, to: report.to })}</strong>
                  </p>
                  <p>{t('convert.note')}</p>
                </div>
                <section className="changes convert-report" aria-label={t('convert.report')}>
                  <h3>{t('convert.report')}</h3>
                  {/* It scrolls when long: focusable, so the keyboard can scroll it too. */}
                  {/* biome-ignore lint/a11y/noNoninteractiveTabindex: a scrollable region must be reachable by keyboard (WCAG 2.1.1) */}
                  <ul tabIndex={0}>
                    {report.blocks.map((b, i) => (
                      <li key={i}>
                        <span>
                          {/* The pedal's own data: block, model and the gear it is based on. */}
                          <strong>{b.source}</strong>
                          {b.defaults.length > 0 && <span className="muted small convert-defaults"> {t('convert.defaults', { params: b.defaults.join(', ') })}</span>}
                        </span>
                        <span className={`changes-values outcome-${b.outcome.kind}`}>{outcome(b)}</span>
                      </li>
                    ))}
                    {report.dropped.map((d, i) => (
                      <li key={`dropped-${i}`}>
                        <span>
                          <strong>{d.what === 'assignments' ? t('convert.assignments') : d.what}</strong>
                        </span>
                        <span className="changes-values outcome-dropped">{t('convert.dropped', { reason: reason(d.reason) })}</span>
                      </li>
                    ))}
                  </ul>
                </section>
                {done && <p role="status">{t('convert.loaded', { pedal: report.to })}</p>}
                {(error || failure) && (
                  <p className="alert" role="alert">
                    {te(error ?? failure ?? '')}
                  </p>
                )}
                <div className="sheet-actions">
                  <button type="button" className="btn" onClick={close} disabled={busy}>
                    {t(done ? 'action.done' : 'action.cancel')}
                  </button>
                  <button
                    type="button"
                    className={canLoad ? 'btn' : 'btn btn-primary'}
                    onClick={() => {
                      downloadText(conversion.file.text, conversion.file.fileName, conversion.file.type);
                      close();
                    }}
                  >
                    {t('convert.download', { pedal: report.to })}
                  </button>
                  {canLoad && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={busy || done}
                      onClick={async () => {
                        if (await onLoad(conversion.target)) setDone(true);
                      }}
                    >
                      {t('convert.load')}
                    </button>
                  )}
                </div>
              </>
            )}
          </Dialog>,
          document.body,
        )}
    </>
  );
}
