'use client';

import { MB_SYNC_DIVISIONS, mbFormatValue, mbSyncIndex, type MbParam, type MbResolvedParam } from '@pocket-master/core';
import { mbControl, mbSteps } from '@/lib/matriboxLook';
import { ParamSelect } from './ParamSelect';
import { Knob } from './Knob';
import { useI18n } from './I18n';
import { menuCaption } from '@/lib/menuCaptions';
import { DirtyMark } from './workstation/DirtyMark';

interface Props {
  param: MbResolvedParam;
  /** The catalog's parameter: its step, default and the labels of a list's steps. */
  spec: MbParam | undefined;
  disabled: boolean;
  /** The block's model name: a menu's caption is looked up by model and parameter. */
  model?: string;
  /** The value differs from what the unit stores. */
  dirty?: boolean;
  /** The parameter's sync switch is on: its value is a tempo division, shown with its ms at this BPM. */
  sync?: { readonly bpm: number };
  onChange: (value: number) => void;
}

const round = (n: number) => String(Number(n.toFixed(2)));

/**
 * One parameter of a Matribox block, by its catalog range: a switch (0..1), a small selector (a
 * few whole steps, e.g. Mode 0..3) or a knob. Values are the unit's own numbers; a knob whose
 * range is not 0..100 says it under its name.
 */
export function MatriboxParam({ param, spec, disabled, model, dirty = false, sync, onChange }: Props) {
  const { t, lang } = useI18n();
  const caption = menuCaption(lang, model, param.name);
  const range = { min: param.min, max: param.max, step: spec?.step ?? 1 };
  // A value the unit never set reads as not a number: shown as the minimum.
  const value = Number.isFinite(param.value) ? param.value : param.min;
  const kind = mbControl(range, spec?.options);

  if (sync) {
    const index = mbSyncIndex(value);
    return (
      <div className={`editor-toggle${dirty ? ' is-dirty' : ''}`}>
        {dirty && <DirtyMark />}
        {/* The menu already shows the division: an empty row keeps it level with the knobs. */}
        <span className="knob-value-spacer" aria-hidden="true" />
        <ParamSelect
          label={t('block.syncSelect', { name: caption })}
          value={index}
          disabled={disabled}
          options={MB_SYNC_DIVISIONS.map((_, i) => ({ value: i, label: mbFormatValue(i, spec ?? {}, sync) }))}
          onChange={(v) => onChange(Number(v))}
        />
        <span className="knob-label">{caption}</span>
      </div>
    );
  }
  if (kind === 'switch') {
    const on = value >= 0.5;
    return (
      <div className={`editor-toggle${dirty ? ' is-dirty' : ''}`}>
        {dirty && <DirtyMark />}
        <span className="knob-value" aria-hidden="true">
          {on ? t('block.on') : t('block.off')}
        </span>
        <button type="button" role="switch" aria-checked={on} aria-label={param.name} className={`switch${on ? ' switch-on' : ''}`} disabled={disabled} onClick={() => onChange(on ? 0 : 1)}>
          <span className="switch-knob" />
        </button>
        <span className="knob-label">{param.name}</span>
      </div>
    );
  }
  if (kind === 'select') {
    const steps = mbSteps(range);
    return (
      <div className={`editor-toggle${dirty ? ' is-dirty' : ''}`}>
        {dirty && <DirtyMark />}
        {/* The menu already shows the choice: an empty row keeps it level with the knobs. */}
        <span className="knob-value-spacer" aria-hidden="true" />
        <ParamSelect
          label={caption}
          value={steps.includes(value) ? value : ''}
          fallback={round(value)}
          disabled={disabled}
          options={steps.map((step, i) => ({ value: step, label: spec?.options?.[i] ?? round(step) }))}
          onChange={(v) => onChange(Number(v))}
        />
        <span className="knob-label">{caption}</span>
      </div>
    );
  }
  const percent = param.min === 0 && param.max === 100;
  return (
    <Knob
      label={param.name}
      value={value}
      min={param.min}
      max={param.max}
      step={range.step > 0 ? range.step : 1}
      display={mbFormatValue(value, spec ?? {})}
      defaultValue={spec?.defaultValue}
      hint={percent ? undefined : `${round(param.min)} … ${round(param.max)}${spec?.unit ? ` ${spec.unit}` : ''}`}
      disabled={disabled}
      dirty={dirty}
      onChange={onChange}
    />
  );
}
