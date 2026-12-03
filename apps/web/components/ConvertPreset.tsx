'use client';

import { useState } from 'react';
import type { BlockReport, PedalKind } from '@pocket-master/core';
import { downloadText } from '@/lib/backupStore';
import { convert, pedalName, type Conversion, type ConvertSource } from '@/lib/convertPreset';
import type { MessageKey } from '@/lib/messages';
import { Dialog } from './Dialog';
import { ConvertIcon } from './icons';
import { useI18n } from './I18n';

interface Options {
  /** The loaded preset (unsaved edits included); null when it could not be read. */
  readonly loaded: () => Promise<ConvertSource | null>;
  readonly busy: boolean;
}

/**
 * *Convert preset to…*: the loaded preset rebuilt for another pedal, with a report of what changed,
 * downloaded as that pedal's preset file. `start(target)` opens it (the header's menu lists the
 * targets). A file of another pedal picked in Import does not come here: it is converted in memory
 * and goes straight into the import dialog (ConversionNotice). Returns the report dialog to render.
 */
export function useConvertPreset({ loaded, busy }: Options) {
  const { t, te } = useI18n();
  const [conversion, setConversion] = useState<Conversion | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  const start = async (target: PedalKind) => {
    setFailure(null);
    try {
      const source = await loaded();
      if (source) setConversion(convert(source, target));
    } catch (e) {
      console.error('conversion failed', e);
      setFailure(e instanceof Error ? e.message : String(e));
    }
  };
  const close = () => {
    setConversion(null);
    setFailure(null);
  };
  const report = conversion?.report;

  const dialog = (
    <>
      <Dialog open={conversion !== null || failure !== null} title={conversion ? t('convert.title', { pedal: pedalName(conversion.target.kind) }) : t('act.convert')} onClose={close} locked={busy}>
        {!conversion && failure && (
          <>
            <p className="alert" role="alert">
              {te(failure)}
            </p>
            <div className="sheet-actions">
              <button type="button" className="btn btn-primary" onClick={close}>
                {t('action.done')}
              </button>
            </div>
          </>
        )}
        {conversion && report && (
          <>
            <div className="sheet-note">
              <p>
                <strong>{t('convert.intro', { name: conversion.source.name || t('presetFile.unnamed'), from: report.from, to: report.to })}</strong>
              </p>
              <p>{t('convert.note')}</p>
            </div>
            <ConversionList conversion={conversion} />
            <div className="sheet-actions">
              <button type="button" className="btn" onClick={close} disabled={busy}>
                {t('action.cancel')}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  downloadText(conversion.file.text, conversion.file.fileName, conversion.file.type);
                  close();
                }}
              >
                {t('convert.download', { pedal: report.to })}
              </button>
            </div>
          </>
        )}
      </Dialog>
    </>
  );
  return { start: (target: PedalKind) => void start(target), dialog };
}

const VIA: Record<'family' | 'closest', MessageKey> = { family: 'convert.family', closest: 'convert.closest' };

/** The per-block report of a conversion: what each block became on the target pedal, and what was dropped. */
export function ConversionList({ conversion }: { conversion: Conversion }) {
  const { t } = useI18n();
  const report = conversion.report;
  const reason = (r: string) => t(`convert.reason.${r}` as MessageKey, { pedal: report.to });
  const outcome = (b: BlockReport) => {
    const o = b.outcome;
    if (o.kind === 'dropped') return t('convert.dropped', { reason: reason(o.reason) });
    if (o.kind === 'approximated') return `${o.target} · ${t(VIA[o.via])}`;
    return `${o.target} · ${t(o.kind === 'exact' ? 'convert.exact' : 'convert.generic')}`;
  };
  return (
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
  );
}

/**
 * The compact notice of a foreign file converted in memory, inside the import dialog: a collapsed
 * summary (how many blocks were approximated or dropped) that opens into the full report, and an
 * optional download of the converted file.
 */
export function ConversionNotice({ conversion }: { conversion: Conversion }) {
  const { t } = useI18n();
  const { blocks, dropped, from, to } = conversion.report;
  const approx = blocks.filter((b) => b.outcome.kind === 'approximated' || b.outcome.kind === 'generic').length;
  const lost = blocks.filter((b) => b.outcome.kind === 'dropped').length + dropped.length;
  return (
    <div className={`convert-notice ${approx + lost > 0 ? 'is-warn' : 'is-info'}`} role="status">
      <p className="convert-notice-title">
        <ConvertIcon />
        <strong>{t('convert.noticeTitle', { from, to })}</strong>
      </p>
      <details>
        <summary>{t('convert.noticeSummary', { name: conversion.source.name || t('presetFile.unnamed'), from, to, approx, dropped: lost })}</summary>
        <p className="muted small">{t('convert.note')}</p>
        <ConversionList conversion={conversion} />
      </details>
      <button type="button" className="btn-link" onClick={() => downloadText(conversion.file.text, conversion.file.fileName, conversion.file.type)}>
        {t('convert.noticeDownload')}
      </button>
    </div>
  );
}
