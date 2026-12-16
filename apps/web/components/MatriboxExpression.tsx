'use client';

import { useState } from 'react';
import type { MbExpressionAssignment, MbExpressionEntry, MbResolvedBlock } from '@pocket-master/core';
import { useI18n } from './I18n';
import { sweepRange } from '@/lib/blockViz';
import { BlockOptions, ModelName } from './MatriboxTargets';

const round = (n: number) => Number(n.toFixed(2));
/** Entries a pedal mode holds. */
export const MB_EXP_GROUP_SIZE = 3;
/** What each pedal mode is for, by group: when it is active and what it suits. */
const MODE_HINT = ['mb.expModeA', 'mb.expModeB', 'mb.expModeExp2'] as const;

interface Props {
  /** 0 = EXP 1 mode A, 1 = mode B, 2 = EXP 2 (entries group*3 .. group*3+2). */
  group: number;
  expression: readonly MbExpressionEntry[];
  chain: readonly MbResolvedBlock[];
  disabled: boolean;
  onExpression: (assignment: MbExpressionAssignment) => void;
  onClear: (entry: number) => void;
}

/** One pedal mode's three targets (Preset settings, EXP tabs). */
export function MatriboxExpression({ group, expression, chain, disabled, onExpression, onClear }: Props) {
  const { t } = useI18n();
  return (
    <>
      <p className="small">{t(MODE_HINT[group] ?? 'mb.expModeA')}</p>
      <p className="muted small">{t('mb.expressionHint')}</p>
      <ul className="mb-ps-targets">
        {expression.slice(group * MB_EXP_GROUP_SIZE, (group + 1) * MB_EXP_GROUP_SIZE).map((e) => (
          <ExpressionRow key={`${e.entry}:${e.slot}:${e.paramId}:${e.min}:${e.max}`} entry={e} chain={chain} disabled={disabled} onApply={onExpression} onClear={onClear} />
        ))}
      </ul>
    </>
  );
}

/** One target: block, its model (read only), parameter, heel (min) and toe (max), sent together with Apply. */
function ExpressionRow({
  entry,
  chain,
  disabled,
  onApply,
  onClear,
}: {
  entry: MbExpressionEntry;
  chain: readonly MbResolvedBlock[];
  disabled: boolean;
  onApply: (a: MbExpressionAssignment) => void;
  onClear: (entry: number) => void;
}) {
  const { t } = useI18n();
  const [slot, setSlot] = useState<number | null>(entry.slot);
  const [paramId, setParamId] = useState(entry.paramId);
  const [min, setMin] = useState(round(entry.min));
  const [max, setMax] = useState(round(entry.max));
  const block = chain.find((b) => b.slot === slot);
  const params = block?.model?.params ?? [];
  const inRange = (n: number) => Number.isFinite(n) && n >= 0 && n <= 100;
  // "Unused" applies too when the entry holds a block, clearing it.
  const ready = slot === null ? entry.slot !== null : params.some((p) => p.id === paramId) && inRange(min) && inRange(max);
  const n = entry.entry + 1;
  const [from, to] = sweepRange(min, max);
  return (
    <li className="mb-ps-target">
      <h3 className="mb-ps-target-title">{t('mb.psTarget', { n: (entry.entry % MB_EXP_GROUP_SIZE) + 1 })}</h3>
      <label className="mb-ps-field">
        <span>{t('mb.psModule')}</span>
        <select
          className="param-select"
          aria-label={t('mb.expBlock', { n })}
          value={slot ?? ''}
          disabled={disabled}
          onChange={(e) => {
            const next = e.target.value === '' ? null : Number(e.target.value);
            setSlot(next);
            setParamId(chain.find((b) => b.slot === next)?.model?.params[0]?.id ?? 0);
          }}
        >
          <option value="">{t('mb.expNone')}</option>
          <BlockOptions chain={chain} />
        </select>
      </label>
      <ModelName block={block} />
      <label className="mb-ps-field">
        <span>{t('mb.psParam')}</span>
        <select className="param-select" aria-label={t('mb.expParam', { n })} value={paramId} disabled={disabled || params.length === 0} onChange={(e) => setParamId(Number(e.target.value))}>
          {params.length === 0 && <option value={paramId}>{t('mb.expNone')}</option>}
          {params.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <div className="mb-ps-range">
        <label className="mb-control">
          <span>{t('mb.expMin')}</span>
          <input
            className="bpm-input mb-number"
            type="number"
            min={0}
            max={100}
            value={min}
            disabled={disabled}
            aria-label={t('mb.expMinAria', { n })}
            onChange={(e) => setMin(Number(e.target.value))}
          />
        </label>
        <label className="mb-control">
          <span>{t('mb.expMax')}</span>
          <input
            className="bpm-input mb-number"
            type="number"
            min={0}
            max={100}
            value={max}
            disabled={disabled}
            aria-label={t('mb.expMaxAria', { n })}
            onChange={(e) => setMax(Number(e.target.value))}
          />
        </label>
      </div>
      <span className="viz-sweep" aria-hidden="true">
        <span className="viz-sweep-range" style={{ left: `${from * 100}%`, width: `${(to - from) * 100}%` }} />
      </span>
      <button type="button" className="btn btn-small" disabled={disabled || !ready} onClick={() => (slot === null ? onClear(entry.entry) : onApply({ entry: entry.entry, slot, paramId, min, max }))}>
        {t('mb.expApply')}
      </button>
    </li>
  );
}
