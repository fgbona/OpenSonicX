'use client';

import { useState } from 'react';
import { MB_CATALOG, PEDAL_NAMES, resolveMbPreset, type LogEntry, type PedalKind, type Preset } from '@pocket-master/core';
import { isDesktopAgent } from '@/lib/desktop';
import { getMatriboxLog } from '@/lib/matriboxLog';
import { buildReport, issueUrl, mbFirmwareLine } from '@/lib/reportBundle';
import { loadedMatriboxFormat, loadedMatriboxPreset } from '@/lib/reportContext';
import { Dialog } from './Dialog';
import { useI18n } from './I18n';

export interface ReportSource {
  readonly pedal: PedalKind | null;
  readonly transport: 'usb' | 'ble' | null;
  readonly firmware: string | null;
  /** Pocket Master log, preset and the name of its slot. */
  readonly log: readonly LogEntry[];
  readonly preset: Preset | null;
  readonly presetName: string | null;
}

function collect(s: ReportSource): { text: string; pedal: string | null } {
  const matribox = s.pedal === 'matribox';
  const mb = matribox ? loadedMatriboxPreset() : null;
  const resolved = mb && resolveMbPreset(mb, MB_CATALOG);
  const pedal = s.pedal ? PEDAL_NAMES[s.pedal] : null;
  const text = buildReport({
    appVersion: process.env.NEXT_PUBLIC_APP_VERSION ?? 'unknown',
    desktop: isDesktopAgent(navigator.userAgent),
    userAgent: navigator.userAgent,
    pedal,
    connection: s.transport,
    firmware: matribox ? mbFirmwareLine(loadedMatriboxFormat()) : s.firmware,
    log: matribox ? getMatriboxLog() : s.log,
    preset: resolved ? { ...resolved, chain: resolved.chain.map((b) => ({ ...b, model: b.model?.name ?? null })) } : s.preset,
    presetName: matribox ? (mb?.name ?? null) : s.presetName,
    now: new Date(),
  });
  return { text, pedal };
}

/** Builds the diagnostic report, shows all of it, and opens the GitHub issue form (the report is pasted, not sent). */
export function ReportProblem({ source }: { source: ReportSource }) {
  const { t } = useI18n();
  const [report, setReport] = useState<{ text: string; pedal: string | null } | null>(null);
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    if (!report) return;
    try {
      await navigator.clipboard.writeText(report.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch (error) {
      console.error('clipboard write failed', error);
    }
  };
  const download = () => {
    if (!report) return;
    const url = URL.createObjectURL(new Blob([report.text], { type: 'text/plain' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'opensonicx-report.txt' });
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <button type="button" className="btn-link" onClick={() => setReport(collect(source))}>
        {t('report.open')}
      </button>
      <Dialog open={report !== null} title={t('report.title')} onClose={() => setReport(null)}>
        <p className="small">{t('report.intro')}</p>
        <textarea readOnly rows={14} aria-label={t('report.text')} value={report?.text ?? ''} style={{ width: '100%', fontFamily: 'monospace', fontSize: '0.75rem' }} />
        <div className="sheet-actions">
          <button type="button" className="btn" onClick={copy}>
            {copied ? t('log.copied') : t('log.copy')}
          </button>
          <button type="button" className="btn" onClick={download}>
            {t('report.download')}
          </button>
          <a className="btn btn-primary" href={issueUrl(report?.pedal ?? null)} target="_blank" rel="noreferrer">
            {t('report.issue')}
          </a>
          <button type="button" className="btn" onClick={() => setReport(null)}>
            {t('report.close')}
          </button>
        </div>
      </Dialog>
    </>
  );
}
