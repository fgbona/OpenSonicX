'use client';

import type { MbResolvedBlock } from '@pocket-master/core';
import { useI18n } from './I18n';

/** The chain's blocks as select options, "2. DRV Super OD" (expression and quick-knob targets). */
export function BlockOptions({ chain }: { chain: readonly MbResolvedBlock[] }) {
  return (
    <>
      {chain.map((b) => (
        <option key={b.slot} value={b.slot}>
          {b.position}. {b.module}
          {b.model ? ` ${b.model.name}` : ''}
        </option>
      ))}
    </>
  );
}

/** The target block's model, read only (the official editor's "Effect" line). */
export function ModelName({ block }: { block: MbResolvedBlock | undefined }) {
  const { t } = useI18n();
  return (
    <p className="mb-ps-field mb-ps-model">
      <span>{t('mb.psModel')}</span>
      <span>{block?.model?.name ?? (block ? block.module : t('mb.expNone'))}</span>
    </p>
  );
}
