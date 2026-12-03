'use client';

import type { Status } from '@/lib/usePocketMaster';
import { PEDAL_NAMES, type PedalKind } from '@pocket-master/core';
import type { MessageKey } from '@/lib/i18n';
import { LanguageSwitch, useI18n } from './I18n';
import { type ReactNode, useEffect, useState } from 'react';
import { bluetoothAvailable, canSwitchToBluetooth } from '@/lib/ble';
import { ThemeToggle } from './ThemeToggle';

interface Props {
  status: Status;
  /** How the pedal is connected, while it is. */
  transport: 'usb' | 'ble' | null;
  /** The connected pedal, named in the header and the status chip. */
  pedal: PedalKind | null;
  /** MIDI access was refused or needs a click: offer the one button that asks again. */
  midiRefused: boolean;
  onEnable: () => void;
  /** The Pocket Master's preset actions (PresetActions); the Matribox editor portals its own into the same place. */
  actions?: ReactNode;
  onBluetooth: () => void;
}

/** Where the connected pedal's editor puts its preset actions. */
export const TOOLBAR_ACTIONS_ID = 'toolbar-actions';

const STATUS_KEY: Record<Status, MessageKey> = {
  idle: 'status.idle',
  requesting: 'status.requesting',
  ready: 'status.ready',
  connecting: 'status.connecting',
  connected: 'status.connected',
  reading: 'status.reading',
};

export function Toolbar(p: Props) {
  const { t } = useI18n();
  const linked = p.status === 'connected' || p.status === 'reading';
  // Known only in the browser; checked after mount so the server and first render agree. Rendered
  // until then: the browsers the editor works in have it, and a late button shifts the page.
  const [bluetooth, setBluetooth] = useState(true);
  useEffect(() => setBluetooth(bluetoothAvailable()), []);
  const bluetoothButton = bluetooth && (
    <button type="button" className="btn" onClick={p.onBluetooth} disabled={p.status === 'connecting'}>
      {t('action.bluetooth')}
    </button>
  );
  return (
    <header className="toolbar">
      <div className="brand">
        <span className="brand-mark" aria-hidden>
          ◉
        </span>
        <span>OpenSonicX</span>
        {linked && p.pedal && <span className="brand-pedal">· {PEDAL_NAMES[p.pedal]}</span>}
      </div>
      <div className="actions">
        <ThemeToggle />
        <LanguageSwitch />
        <span className={`status status-${p.status}`} role="status">
          <span className="status-dot" aria-hidden />
          {p.status === 'connected' && p.pedal ? t(p.transport === 'ble' ? 'status.bluetooth' : 'status.usb', { pedal: PEDAL_NAMES[p.pedal] }) : t(STATUS_KEY[p.status])}
        </span>
        {!linked ? (
          <>
            {bluetoothButton}
            {p.midiRefused && (
              <button type="button" className="btn btn-primary" onClick={p.onEnable} disabled={p.status === 'requesting'}>
                {t('action.enable')}
              </button>
            )}
          </>
        ) : (
          <>
            {canSwitchToBluetooth(p.transport, p.pedal, bluetooth) && (
              <button type="button" className="btn" onClick={p.onBluetooth} disabled={p.status !== 'connected'} aria-label={t('action.useBluetoothLabel')}>
                {t('action.useBluetooth')}
              </button>
            )}
            {/* The Matribox editor puts its actions in here too (a portal): the same place on every pedal. */}
            <div id={TOOLBAR_ACTIONS_ID} className="toolbar-slot">
              {p.actions}
            </div>
          </>
        )}
      </div>
    </header>
  );
}
