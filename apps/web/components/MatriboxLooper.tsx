'use client';

import { MB_CC, mbControlChange } from '@pocket-master/core';
import { ccChannelOf } from '@/lib/matriboxGlobals';
import type { Matribox } from '@/lib/useMatribox';
import { Looper } from './Looper';

/** The Matribox's looper, on the unit's MIDI channel. */
export function MatriboxLooper({ mb }: { mb: Matribox }) {
  return (
    <Looper
      extras
      note="mbLooper.note"
      disabled={mb.locked}
      onSend={(changes) => void mb.control(() => changes.map(([control, value]) => mbControlChange(ccChannelOf(mb.globals) ?? 1, MB_CC[control], value)))}
    />
  );
}
