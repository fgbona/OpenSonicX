import type { LogEntry } from '@pocket-master/core';

/** How many of the newest SysEx log lines go into a report. */
export const REPORT_LOG_LINES = 200;

const ISSUE_URL = 'https://github.com/fgbona/OpenSonicX/issues/new?template=bug.yml';

/** Everything a report may contain. Settings, keys and tokens have no field here, so they cannot get in. */
export interface ReportInput {
  readonly appVersion: string;
  readonly desktop: boolean;
  readonly userAgent: string;
  /** Pedal model ("Matribox II Pro"), or null when none is connected. */
  readonly pedal: string | null;
  readonly connection: 'usb' | 'ble' | null;
  readonly firmware: string | null;
  readonly log: readonly LogEntry[];
  /** The loaded preset as the editor holds it, decoded (no raw bytes), or null. */
  readonly preset: unknown;
  readonly presetName: string | null;
  readonly now: Date;
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0');
const clock = (ms: number) => {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`;
};

/** JSON without binary data: typed arrays are dropped, so no audio or raw dump can ride along. */
const presetJson = (preset: unknown) => JSON.stringify(preset, (_k, v) => (ArrayBuffer.isView(v) || v instanceof ArrayBuffer ? undefined : v), 2);

/**
 * The Matribox reports no firmware version; the line says what the connect-time format check found:
 * undefined = not checked yet (null line), null = matches V1.2.2, reasons = differs.
 */
export function mbFirmwareLine(reasons: readonly string[] | null | undefined): string | null {
  if (reasons === undefined) return null;
  return reasons === null ? 'format matches V1.2.2 (checked on connect; the unit does not report its version)' : `unknown: format differs from V1.2.2 (${reasons.join('; ')})`;
}

export function buildReport(i: ReportInput): string {
  const tail = i.log.slice(-REPORT_LOG_LINES);
  const lines = [
    '# OpenSonicX diagnostic report',
    '',
    `- Generated: ${i.now.toISOString()}`,
    `- App version: ${i.appVersion}`,
    `- Runs in: ${i.desktop ? 'desktop app' : 'browser'}`,
    `- User agent: ${i.userAgent}`,
    `- Pedal: ${i.pedal ?? 'none connected'}`,
    `- Connection: ${i.connection === 'ble' ? 'Bluetooth' : i.connection === 'usb' ? 'USB' : 'unknown'}`,
    `- Firmware: ${i.firmware ?? 'unknown'}`,
    `- Preset name: ${i.presetName ?? 'unknown'}`,
    '',
    `## SysEx log (last ${tail.length} of ${i.log.length} lines)`,
    '',
    '```text',
    ...tail.map((e) => `${clock(e.time)} ${e.dir} ${e.hex}`),
    '```',
    '',
    '## Preset (decoded)',
    '',
    '```json',
    i.preset == null ? 'null' : presetJson(i.preset),
    '```',
    '',
  ];
  return lines.join('\n');
}

/** The new-issue form with only a short title; the report itself is pasted, never put in the URL. */
export const issueUrl = (pedal: string | null) => `${ISSUE_URL}&title=${encodeURIComponent(`[${pedal ?? 'Pedal'}] `)}`;
