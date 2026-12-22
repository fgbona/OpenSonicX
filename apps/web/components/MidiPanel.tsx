'use client';

import { Fragment, useEffect, useState } from 'react';
import {
  controllerActions,
  controllerButton,
  type ControllerAction,
  type MidiCcEntry,
  type MidiGroup,
  type MidiImplementation,
  type MidiMessage,
  MIDI_IMPLEMENTATIONS,
  midiBytes,
  midiPresetLabel,
  PEDAL_NAMES,
  type PedalKind,
  toHex,
} from '@pocket-master/core';
import type { MessageKey } from '@/lib/i18n';
import { Fold } from './Fold';
import { useI18n } from './I18n';
import { entryName, MidiMonitor } from './MidiMonitor';

type T = ReturnType<typeof useI18n>['t'];

const GROUPS: readonly MidiGroup[] = ['presets', 'blocks', 'tuner', 'tempo', 'volume', 'expression', 'controls', 'looper', 'drums'];
const CHANNELS = Array.from({ length: 16 }, (_, i) => i + 1);
const BUTTON_COUNTS = [1, 2, 3, 4, 5, 6, 7, 8];

function actionName(t: T, a: ControllerAction): string {
  if (!a.entry) return t('midi.goToPreset');
  const name = entryName(t, a.entry);
  if (a.entry.kind !== 'step') return name;
  return t(a.id.endsWith(':down') ? 'midi.stepDown' : 'midi.stepUp', { fn: name });
}

function valueText(t: T, e: MidiCcEntry): string {
  if (e.kind === 'trigger' || e.kind === 'step') return t(`midi.value.${e.kind}`);
  if (e.kind === 'switch') {
    const [off, on] = e.states ?? ['off', 'on'];
    return t('midi.value.switch', { off: t(`midi.state.${off}` as MessageKey), on: t(`midi.state.${on}` as MessageKey) });
  }
  return t('midi.value.range', { min: e.min, max: e.max });
}

const messageText = (m: MidiMessage) => (m.type === 'cc' ? `CC ${m.cc} = ${m.value}` : `PC ${m.program}`);
/** A toggle's on/off part: "CC 49 127" (the number repeated in both halves, as controller editors want it). */
const toggleText = (m: MidiMessage) => (m.type === 'cc' ? `CC ${m.cc} ${m.value}` : `PC ${m.program}`);

// ── The layout kept per pedal ────────────────────────────────────────────────────────────────

interface Layout {
  readonly channel: number;
  readonly buttons: readonly { readonly action: string; readonly preset: number }[];
}
const DEFAULT_LAYOUT: Layout = { channel: 1, buttons: Array.from({ length: 4 }, () => ({ action: '', preset: 0 })) };
const storageKey = (pedal: PedalKind) => `opensonicx.midi-layout.${pedal}`;

function loadLayout(pedal: PedalKind): Layout {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey(pedal)) ?? 'null') as Layout | null;
    if (saved && CHANNELS.includes(saved.channel) && Array.isArray(saved.buttons) && BUTTON_COUNTS.includes(saved.buttons.length)) return saved;
  } catch {
    // Unreadable or blocked storage: start from the default layout.
  }
  return DEFAULT_LAYOUT;
}
function saveLayout(pedal: PedalKind, layout: Layout) {
  try {
    localStorage.setItem(storageKey(pedal), JSON.stringify(layout));
  } catch {
    // Blocked storage: the layout still works for this visit.
  }
}

// ── Controller setup ─────────────────────────────────────────────────────────────────────────

function ButtonOutput({ impl, channel, action, preset }: { impl: MidiImplementation; channel: number; action: string; preset: number }) {
  const { t } = useI18n();
  const button = action ? controllerButton(impl, action, preset) : null;
  if (!button) return null;
  const bytes = (ms: readonly MidiMessage[]) => ms.map((m) => toHex(midiBytes(channel, m))).join(' · ');
  const press = button.press.map(messageText).join(' → ');
  const [on, off] = [button.press[0], button.release[0]];
  const sysex = <>{t('midi.sysex')} </>;
  return (
    <p className="midi-out" aria-live="polite">
      {button.mode === 'momentary' ? (
        <>
          {t('midi.momentary')} <strong>{press}</strong> · {sysex}
          <code>{bytes(button.press)}</code>
        </>
      ) : (
        <>
          {t('midi.toggle')} <strong>{t('midi.onOff', { on: on ? toggleText(on) : '', off: off ? toggleText(off) : '' })}</strong> · {sysex}
          {t('midi.sysexOn')} <code>{bytes(button.press)}</code> / {t('midi.sysexOff')} <code>{bytes(button.release)}</code>
        </>
      )}
    </p>
  );
}

function ControllerSetup({ impl }: { impl: MidiImplementation }) {
  const { t } = useI18n();
  const [layout, setLayout] = useState<Layout>(DEFAULT_LAYOUT);
  useEffect(() => setLayout(loadLayout(impl.pedal)), [impl.pedal]);
  const update = (next: Layout) => {
    setLayout(next);
    saveLayout(impl.pedal, next);
  };
  const setButton = (i: number, change: Partial<Layout['buttons'][number]>) => update({ ...layout, buttons: layout.buttons.map((b, j) => (j === i ? { ...b, ...change } : b)) });
  const setCount = (n: number) => update({ ...layout, buttons: Array.from({ length: n }, (_, i) => layout.buttons[i] ?? { action: '', preset: 0 }) });
  const actions = controllerActions(impl);
  const presets = Array.from({ length: impl.presetCount }, (_, i) => i);
  const id = `midi-${impl.pedal}`;
  return (
    <Fold title={t('midi.setup')}>
      <div className="mb-body">
        <div className="mb-row">
          <span className="mb-control">
            <label htmlFor={`${id}-channel`}>{t('midi.channel')}</label>
            <select id={`${id}-channel`} className="param-select" value={layout.channel} onChange={(e) => update({ ...layout, channel: Number(e.target.value) })}>
              {CHANNELS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </span>
          <span className="mb-control">
            <label htmlFor={`${id}-count`}>{t('midi.buttons')}</label>
            <select id={`${id}-count`} className="param-select" value={layout.buttons.length} onChange={(e) => setCount(Number(e.target.value))}>
              {BUTTON_COUNTS.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </span>
        </div>
        <ol className="midi-buttons">
          {layout.buttons.map((b, i) => (
            <li key={i} className="midi-button">
              <span className="mb-control">
                <label htmlFor={`${id}-b${i}`}>{t('midi.button', { n: i + 1 })}</label>
                <select id={`${id}-b${i}`} className="param-select" value={b.action} onChange={(e) => setButton(i, { action: e.target.value })}>
                  <option value="">{t('midi.none')}</option>
                  {GROUPS.map((g) => {
                    const inGroup = actions.filter((a) => (a.entry ? a.entry.group === g : g === 'presets'));
                    if (!inGroup.length) return null;
                    return (
                      <optgroup key={g} label={t(`midi.group.${g}`)}>
                        {inGroup.map((a) => (
                          <option key={a.id} value={a.id}>
                            {actionName(t, a)}
                          </option>
                        ))}
                      </optgroup>
                    );
                  })}
                </select>
                {b.action === 'preset' && (
                  <select aria-label={t('midi.preset', { n: i + 1 })} className="param-select" value={b.preset} onChange={(e) => setButton(i, { preset: Number(e.target.value) })}>
                    {presets.map((p) => (
                      <option key={p} value={p}>
                        {midiPresetLabel(impl, p)}
                      </option>
                    ))}
                  </select>
                )}
              </span>
              <ButtonOutput impl={impl} channel={layout.channel} action={b.action} preset={b.preset} />
            </li>
          ))}
        </ol>
        <p className="muted small">{t('midi.chocolate')}</p>
        {impl.pedal !== 'matribox' && <p className="muted small">{t('midi.phaseTip')}</p>}
        {impl.pedal === 'smart-box' && <p className="muted small">{t('midi.ctrlTip')}</p>}
        {impl.pedal !== 'matribox' && <p className="muted small">{t('midi.shortLongTip')}</p>}
        <p className="muted small">{t('midi.sysexTip')}</p>
        <p className="muted small">{t('midi.saved')}</p>
      </div>
    </Fold>
  );
}

// ── Reference ────────────────────────────────────────────────────────────────────────────────

function Reference({ impl }: { impl: MidiImplementation }) {
  const { t } = useI18n();
  return (
    <Fold title={t('midi.reference', { pedal: PEDAL_NAMES[impl.pedal] })} open={false}>
      <div className="mb-body">
        <p className="muted small">{t('midi.source', { pedal: PEDAL_NAMES[impl.pedal], firmware: impl.manual.firmware, pages: impl.manual.pages })}</p>
        <p className="small">{t(impl.pedal === 'matribox' ? 'midi.channelNote.matribox' : 'midi.channelNote.pocket')}</p>
        <p className="small">
          <strong>{t('midi.pc')}:</strong> {t(impl.programChange ? 'midi.pcMatribox' : 'midi.pcPocket')}
        </p>
        <div className="midi-table-wrap">
          <table className="midi-table">
            <thead>
              <tr>
                <th scope="col">{t('midi.col.cc')}</th>
                <th scope="col">{t('midi.col.values')}</th>
                <th scope="col">{t('midi.col.function')}</th>
                <th scope="col">{t('midi.col.status')}</th>
              </tr>
            </thead>
            <tbody>
              {GROUPS.map((g) => {
                const rows = impl.ccs.filter((e) => e.group === g);
                if (!rows.length) return null;
                return (
                  <Fragment key={g}>
                    <tr className="midi-group">
                      <th scope="rowgroup" colSpan={4}>
                        {t(`midi.group.${g}`)}
                      </th>
                    </tr>
                    {rows.map((e) => (
                      <tr key={e.cc}>
                        <td className="midi-cc">{e.cc}</td>
                        <td>{valueText(t, e)}</td>
                        <td>
                          {entryName(t, e)}
                          {e.doubt && <span className="midi-doubt small">{t(`midi.doubt.${e.doubt}` as MessageKey)}</span>}
                        </td>
                        <td className={e.verified ? 'midi-checked' : 'muted'}>{t(e.verified ? 'midi.checked' : 'midi.unchecked')}</td>
                      </tr>
                    ))}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="small">{t('midi.sends')}</p>
      </div>
    </Fold>
  );
}

/**
 * The MIDI tab: the connected pedal's MIDI implementation, a helper that says what to set on each
 * controller button, and a read-only monitor. Setup help only: nothing here sends to the pedal.
 */
export function MidiPanel({ pedal }: { pedal: PedalKind }) {
  const { t } = useI18n();
  const impl = MIDI_IMPLEMENTATIONS[pedal];
  return (
    <div className="midi">
      <p className="midi-lead small">{t('midi.lead')}</p>
      <ControllerSetup impl={impl} />
      <Reference impl={impl} />
      <MidiMonitor impl={impl} />
    </div>
  );
}
