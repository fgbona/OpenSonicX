'use client';

import { useEffect, useState } from 'react';
import {
  decodeGlobals,
  EXP_TARGETS,
  FS_TARGETS,
  type GlobalSetting,
  type GlobalSettings,
  readGlobals,
  setExpFsTarget,
  setGlobal,
  smartBoxExpKnob,
  type PocketMasterLink,
  type Preset,
} from '@pocket-master/core';
import { Dialog } from './Dialog';
import { Knob } from './Knob';
import { useI18n } from './I18n';
import type { Exclusive } from '@/lib/install';
import type { MessageKey } from '@/lib/i18n';

interface Props {
  open: boolean;
  /** Firmware version the pedal reported on connecting, shown for reference. */
  firmware: string | null;
  onClose: () => void;
  exclusive: Exclusive;
  writeGlobal: (bytes: Uint8Array) => void;
  busy: boolean;
  /** The hook's last error, shown inside the dialog so a failed read or write is not hidden behind it. */
  error: string | null;
  /** Sends the factory reset; resolves true once sent (the pedal then reboots). */
  factoryReset: () => Promise<boolean>;
  /** Called after a factory reset was sent: the pedal reboots and the link is gone. */
  onReset: () => void;
  /** In the workstation dock's Global & EQ tab instead of a dialog; `open` then means "read and shown". */
  inline?: boolean;
  /** Inline only: asks to read them (the tab shows them once asked, so connecting reads nothing extra). */
  onOpen?: () => void;
  /**
   * The Smart Box has more settings (USB recording mode, re-amp, ECO, the EXP/FS jack and its targets) and a
   * 0..10 backlight. The Pocket Master's dialog is unchanged; both end with the typed-RESET factory reset.
   */
  pedal?: 'pocket-master' | 'smart-box';
  /** The settings reply a write's read-back found differing from what was written: shown instead of the typed values. */
  readback?: Uint8Array | null;
  /**
   * Smart Box, inline only: 'expfs' shows just the EXP / FS jack (the workstation's Controls tab), 'global'
   * (the default) everything else (the Global tab). The jack lives in one place only.
   */
  section?: 'global' | 'expfs';
  /** Smart Box: the loaded preset, to name the knob each expression pedal target moves. */
  preset?: Preset | null;
}

/**
 * target1 / target2: the targets shown for the current jack type. The footswitch ones come from the
 * reply (fsTargets); the EXP target is not reported, so it starts unset (null) until written here.
 */
type Values = { [K in GlobalSetting]: number | null } & { target1: number | null; target2: number | null; fsTargets: GlobalSettings['fsTargets'] };
const SMART_BOX_BACKLIGHT_MAX = 10;

const LEVELS: readonly { key: GlobalSetting; label: MessageKey }[] = [
  { key: 'inputLevel', label: 'settings.input' },
  { key: 'fxRecLevel', label: 'settings.fxRec' },
  { key: 'monitorLevel', label: 'settings.monitor' },
  { key: 'btRecLevel', label: 'settings.btRec' },
];
const RESET_WORD = 'RESET';

/** The targets the unit holds for a jack type: single FS → fs, dual FS → fs1 / fs2, EXP → unknown. */
function shownTargets(type: number | null, fs: GlobalSettings['fsTargets']): Pick<Values, 'target1' | 'target2'> {
  if (!fs || (type !== 1 && type !== 2)) return { target1: null, target2: null };
  return type === 1 ? { target1: fs.fs, target2: null } : { target1: fs.fs1, target2: fs.fs2 };
}

function fromDump(g: GlobalSettings): Values {
  return { ...g, battOnly: null, fsTargets: g.fsTargets ?? null, ...shownTargets(g.expFsType, g.fsTargets ?? null) };
}

/** One choice of a few, as a row of the Global options (shared with the Matribox's). */
export function Segmented({ label, value, options, disabled, onChange }: { label: string; value: number | null; options: readonly string[]; disabled: boolean; onChange: (v: number) => void }) {
  return (
    <div className="settings-row">
      <span className="settings-label">{label}</span>
      <span className="segmented" role="radiogroup" aria-label={label}>
        {options.map((o, i) => (
          <button key={o} type="button" role="radio" aria-checked={value === i} className={value === i ? 'is-on' : ''} disabled={disabled} onClick={() => onChange(i)}>
            {o}
          </button>
        ))}
      </span>
    </div>
  );
}

/** Global Options: the Pocket Master's device-wide levels, display and boot anti-touch protection, factory reset. */
export function SettingsDialog({
  open,
  firmware,
  onClose,
  exclusive,
  writeGlobal,
  busy,
  error,
  factoryReset,
  onReset,
  inline = false,
  onOpen,
  pedal = 'pocket-master',
  readback = null,
  section = 'global',
  preset = null,
}: Props) {
  const smart = pedal === 'smart-box';
  const expOnly = smart && section === 'expfs';
  const { t } = useI18n();
  const [values, setValues] = useState<Values | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState('');

  useEffect(() => {
    if (!open) return;
    setValues(null);
    setConfirming(false);
    setTyped('');
    void exclusive('Reading settings', (link: PocketMasterLink) => readGlobals(link)).then((g) => {
      if (g) setValues(fromDump(g));
    });
  }, [open, exclusive]);

  // A write the unit did not take: the dialog shows what it holds, keeping an EXP target typed here (the unit does not report it).
  useEffect(() => {
    const g = readback && decodeGlobals(readback);
    if (g)
      setValues((v) => {
        const now = fromDump(g);
        return now.expFsType === 0 && v?.expFsType === 0 ? { ...now, target1: v.target1 } : now;
      });
  }, [readback]);

  const set = (key: GlobalSetting, value: number) => {
    if (!values) return;
    setValues({ ...values, [key]: value });
    writeGlobal(setGlobal(key, value));
  };
  const setTarget = (which: 'target1' | 'target2', value: number) => {
    if (!values) return;
    const type = values.expFsType ?? 0;
    const slot = type === 0 ? 'exp' : type === 1 ? 'fs' : which === 'target1' ? 'fs1' : 'fs2';
    const fsTargets = values.fsTargets && slot !== 'exp' ? { ...values.fsTargets, [slot]: value } : values.fsTargets;
    setValues({ ...values, [which]: value, fsTargets });
    writeGlobal(setExpFsTarget(slot, value));
  };
  const reset = async () => {
    const sent = await factoryReset();
    if (sent) {
      onClose();
      onReset();
    }
  };
  const off = busy || values === null;
  const targets = (values?.expFsType ?? 0) === 0 ? EXP_TARGETS : FS_TARGETS;
  const targetName = (name: (typeof targets)[number]) => {
    const exp = preset && targets === EXP_TARGETS ? smartBoxExpKnob(preset, name as (typeof EXP_TARGETS)[number]) : undefined;
    if (!exp) return name;
    return exp.knob === null ? t('settings.expNoKnob', { target: name, model: exp.model }) : t('settings.expKnob', { target: name, knob: exp.knob, model: exp.model });
  };
  const targetSelect = (which: 'target1' | 'target2', label: string) => (
    <label className="settings-row">
      <span className="settings-label">{label}</span>
      <select className="param-select" value={values?.[which] ?? ''} disabled={off} onChange={(e) => setTarget(which, Number(e.target.value))}>
        <option value="" disabled>
          {t('settings.unset')}
        </option>
        {targets.map((name, i) => (
          <option key={name} value={i}>
            {targetName(name)}
          </option>
        ))}
      </select>
    </label>
  );
  const flag = [t('block.off'), t('block.on')];
  const expFsGroup = values && (
    <section className="settings-group">
      {!expOnly && <h3>{t('settings.expFs')}</h3>}
      <Segmented
        label={t('settings.type')}
        value={values.expFsType}
        options={['EXP', 'Single FS', 'Dual FS']}
        disabled={off}
        onChange={(v) => {
          setValues({ ...values, expFsType: v, ...shownTargets(v, values.fsTargets) });
          writeGlobal(setGlobal('expFsType', v));
        }}
      />
      {values.expFsType === 2 ? (
        <>
          {targetSelect('target1', t('settings.func1'))}
          {targetSelect('target2', t('settings.func2'))}
        </>
      ) : (
        targetSelect('target1', t('settings.target'))
      )}
      {values.expFsType === 0 && preset && <p className="muted small">{t('settings.expKnobs')}</p>}
      {(values.expFsType === 0 || !values.fsTargets) && <p className="muted small">{t('settings.noReadback')}</p>}
    </section>
  );
  const content = (
    <>
      {values === null ? (
        <p className="muted">{busy ? t('settings.reading') : t('settings.unreadable')}</p>
      ) : (
        <div className="settings">
          {expOnly ? (
            expFsGroup
          ) : (
            <>
              <section className="settings-group" aria-label={t('settings.levels')}>
                <h3>{t('settings.levels')}</h3>
                <div className="settings-knobs">
                  <Knob
                    label={t('settings.master')}
                    value={values.masterVolume ?? 0}
                    min={0}
                    max={100}
                    display={String(values.masterVolume ?? 0)}
                    disabled={off}
                    onChange={(v) => set('masterVolume', v)}
                  />
                  {LEVELS.map(({ key, label }) => (
                    <Knob
                      key={key}
                      label={t(label)}
                      value={values[key] ?? 0}
                      min={-20}
                      max={20}
                      defaultValue={0}
                      display={`${(values[key] ?? 0) > 0 ? '+' : ''}${values[key] ?? 0} dB`}
                      disabled={off}
                      onChange={(v) => set(key, v)}
                    />
                  ))}
                </div>
              </section>
              {smart && (
                <section className="settings-group">
                  <h3>{t('settings.usb')}</h3>
                  <Segmented label={t('settings.mode')} value={values.mode} options={[t('settings.dry'), t('settings.wet')]} disabled={off} onChange={(v) => set('mode', v)} />
                  <Segmented label={t('settings.reamp')} value={values.reamp} options={flag} disabled={off} onChange={(v) => set('reamp', v)} />
                </section>
              )}
              <section className="settings-group">
                <h3>{t('settings.device')}</h3>
                <div className="settings-row">
                  <Knob
                    label={t('settings.backlight')}
                    value={values.backlight ?? 0}
                    min={0}
                    max={smart ? SMART_BOX_BACKLIGHT_MAX : 100}
                    display={String(values.backlight ?? '—')}
                    disabled={off}
                    onChange={(v) => set('backlight', v)}
                  />
                </div>
                {firmware && (
                  <div className="settings-row">
                    <span className="settings-label">{t('settings.firmware')}</span>
                    <span className="param-value">{firmware}</span>
                  </div>
                )}
                <Segmented label={t('settings.bootProtection')} value={values.bootProtection} options={flag} disabled={off} onChange={(v) => set('bootProtection', v)} />
                {smart && <Segmented label={t('settings.eco')} value={values.eco} options={flag} disabled={off} onChange={(v) => set('eco', v)} />}
              </section>
              {/* Both pedals: the factory reset goes out only after RESET is typed (link.factoryReset). Folded, so the red button stays out of the everyday settings. */}
              <details className="settings-group settings-danger">
                <summary>
                  <h3>{t('settings.advanced')}</h3>
                </summary>
                {!confirming ? (
                  <button type="button" className="btn btn-danger" disabled={busy} onClick={() => setConfirming(true)}>
                    {t('settings.reset')}
                  </button>
                ) : (
                  <>
                    <p className="small">{t('settings.resetWarning', { word: RESET_WORD })}</p>
                    {smart && <p className="small">{t('smartBox.resetNote')}</p>}
                    <div className="sheet-actions reset-actions">
                      <input value={typed} aria-label={t('settings.resetType', { word: RESET_WORD })} placeholder={RESET_WORD} onChange={(e) => setTyped(e.target.value)} />
                      <button
                        type="button"
                        className="btn"
                        onClick={() => {
                          setConfirming(false);
                          setTyped('');
                        }}
                      >
                        {t('action.cancel')}
                      </button>
                      <button type="button" className="btn btn-danger" disabled={busy || typed !== RESET_WORD} onClick={() => void reset()}>
                        {t('settings.resetConfirm')}
                      </button>
                    </div>
                  </>
                )}
              </details>
            </>
          )}
        </div>
      )}
    </>
  );
  return inline ? (
    <section className="panel ws-globals" aria-label={expOnly ? t('settings.expFs') : t('settings.title')}>
      <div className="panel-head">
        <h2>{expOnly ? t('settings.expFs') : t('settings.title')}</h2>
      </div>
      <div className="ws-globals-body">
        {open ? (
          content
        ) : (
          <button type="button" className="btn" disabled={busy} onClick={onOpen}>
            {t('ws.globalsRead')}
          </button>
        )}
      </div>
    </section>
  ) : (
    <Dialog open={open} title={t('settings.title')} onClose={onClose} locked={busy}>
      {content}
      {error && !busy && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}
      <div className="sheet-actions">
        <button type="button" className="btn btn-primary" onClick={onClose} disabled={busy}>
          {t('action.done')}
        </button>
      </div>
    </Dialog>
  );
}
