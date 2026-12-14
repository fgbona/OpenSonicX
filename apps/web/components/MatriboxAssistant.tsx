'use client';

import { useMemo, useRef, useState } from 'react';
import { MB_CATALOG, mbBpmControlChanges } from '@pocket-master/core';
import { useAiAgent } from '@/lib/aiBridge';
import { matriboxAgent } from '@/lib/matriboxAgent';
import { ccChannelOf } from '@/lib/matriboxGlobals';
import { cloneKinds } from '@/lib/cloneKind';
import { loadPlayRig, type PlayRig } from '@/lib/playRig';
import { useGear } from '@/lib/useGear';
import type { CloneSource } from '@/lib/cloneSource';
import type { Matribox } from '@/lib/useMatribox';
import type { MatriboxHistory } from '@/lib/useMatriboxHistory';
import type { useTone3000 } from '@/lib/useTone3000';
import { AssistantPanel } from './AssistantPanel';
import { RigSelect } from './RigSelect';
import { useI18n } from './I18n';

interface Props {
  mb: Matribox;
  history: MatriboxHistory;
  /** Opens the Save dialog filled in; resolves with what the person did. */
  proposeSave: (index: number, name: string) => Promise<'saved' | 'cancelled'>;
  /** Opens the Clones panel filled in (slot 0-based); resolves with what the person did. */
  proposeClone: (slot: number, name: string, source: CloneSource, gear?: string) => Promise<'uploaded' | 'cancelled'>;
  t3k: ReturnType<typeof useTone3000>;
}

/** The tone assistant on the Matribox: it picks models from the built-in catalog by the gear they are based on. */
export function MatriboxAssistant({ mb, history, proposeSave, proposeClone, t3k }: Props) {
  const { lang } = useI18n();
  const [rig, setRig] = useState<PlayRig>(loadPlayRig);
  const gearState = useGear();
  const gear = gearState.gear;
  // The agent stays the same across renders and reads the editor as it is now.
  const latest = useRef({ mb, history, proposeSave, proposeClone, t3k, lang, rig, gear });
  const gearOf = useRef(new Map<number, string>());
  latest.current = { mb, history, proposeSave, proposeClone, t3k, lang, rig, gear };
  const agent = useMemo(
    () =>
      matriboxAgent({
        snapshot: () => {
          const { mb: now, history: steps, lang: language } = latest.current;
          if (!now.unit) throw new Error('The Matribox is not there any more.');
          return { current: now.unit.current, preset: steps.preset() ?? now.unit.preset, catalog: MB_CATALOG, lang: language, globals: now.globals };
        },
        apply: (chain) => latest.current.history.applyChain(chain),
        assign: async (frames) => {
          const read = await latest.current.mb.assignFrames(frames);
          if (!read) throw new Error('The Matribox did not take the change (see the error above the chain).');
          return read;
        },
        setBpm: async (bpm) => {
          const now = latest.current.mb;
          if (!(await now.control(() => mbBpmControlChanges(ccChannelOf(now.globals) ?? 1, bpm)))) throw new Error('The Matribox did not take the tempo (see the error above the chain).');
        },
        undo: () => latest.current.history.undo(),
        drums: async (change) => {
          const now = latest.current.mb;
          if (!change) {
            if (!now.drum) throw new Error('The drum machine did not answer.');
            return now.drum;
          }
          const state = await now.setDrum(change);
          if (!state) throw new Error('The Matribox did not take the drum machine change (see the error above the chain).');
          return state;
        },
        proposeSave: (index, name) => latest.current.proposeSave(index, name),
        cloneNames: () => latest.current.mb.unit?.cloneNames ?? [],
        cloneKinds: () => cloneKinds(latest.current.mb.unit?.cloneNames ?? []),
        irNames: () => latest.current.mb.unit?.irNames ?? [],
        rig: () => latest.current.rig,
        gear: () => latest.current.gear,
        proposeClone: ({ slot, name, source }) => latest.current.proposeClone(slot, name, source, 'toneId' in source ? gearOf.current.get(source.toneId) : undefined),
        tone3000: t3k.configured
          ? {
              signedIn: () => latest.current.t3k.signedIn,
              find: async (query, gears) => {
                const page = await latest.current.t3k.find(query, 'nam', 1, gears);
                for (const tone of page.tones) gearOf.current.set(tone.id, tone.gear); // the capture type for a later upload_clone
                return page;
              },
            }
          : undefined,
      }),
    [t3k.configured], // a build-time constant
  );
  // The desktop app's AI connection drives the same tools while this editor is up.
  useAiAgent('matribox', agent);
  const options = <RigSelect rig={rig} onChange={setRig} gear={gearState} />;
  return <AssistantPanel agent={agent} hint="mb.assistantHint" privacy="mb.assistantPrivacy" options={options} />;
}
