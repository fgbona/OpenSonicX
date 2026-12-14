/**
 * The fake hosts the live eval runs against: the same in-memory pedals the unit tests use, so the
 * model's tools change a preset in memory and never reach a real device.
 */
import { applyEdit, decodePreset, MB_CATALOG, matriboxLink, parseMbPreset, resolveMbPreset, type Edit, type MbPreset, type Preset, type ToneHost } from '@pocket-master/core';
import { FakeMatribox } from '../../../packages/core/test/fake-matribox.ts';
import { FakePedal } from '../../../packages/core/test/fake-pedal.ts';
import type { ToneAgent } from '../lib/assistant.ts';
import { matriboxAgent, type MbAgentHost } from '../lib/matriboxAgent.ts';
import { pocketMasterAgent } from '../lib/pocketAgent.ts';
import type { PlayRig } from '../lib/playRig.ts';
import type { EvalBlock } from './checks.ts';

export type EvalPedal = 'matribox' | 'smart-box' | 'pocket-master';

export interface EvalHost {
  readonly agent: ToneAgent;
  /** The chain as the fake pedal has it now. */
  chain(): readonly EvalBlock[];
}

const EMPTY_SLOTS = { irNames: [null, null, null, null, null], profileNames: [null, null, null, null, null] };

function pedalHost(pedal: 'smart-box' | 'pocket-master', rig: PlayRig): EvalHost {
  let preset: Preset = decodePreset(new FakePedal(pedal === 'smart-box' ? { smartBox: true } : {}).editBuffer, pedal);
  let edits = 0;
  const host: ToneHost = {
    snapshot: () => ({ index: 8, name: 'EVAL', preset, slots: EMPTY_SLOTS, modified: edits > 0, names: [] }),
    applyEdits: async (list: Edit[]) => {
      preset = list.reduce(applyEdit, preset);
      edits += list.length;
    },
    undo: async () => false,
    revert: async () => undefined,
    selectPreset: async () => true,
    proposeSave: async () => 'cancelled',
    rig: () => rig,
  };
  return {
    agent: pocketMasterAgent(host),
    chain: () => preset.chain.map((b) => ({ module: b.label, model: b.model, on: b.on, params: b.params.map((p) => ({ name: p.name, value: p.value, min: p.min, max: p.max })) })),
  };
}

function matriboxHost(rig: PlayRig, cloneNames: readonly string[]): EvalHost {
  const fake = new FakeMatribox();
  const unit = matriboxLink({ send: (b) => fake.send(b), listen: (r) => fake.listen(r ?? (() => undefined)) }, 1000);
  let preset: MbPreset = parseMbPreset(fake.editBuffer);
  const past: MbPreset[] = [];
  const clones = Array.from({ length: 10 }, (_, i) => cloneNames[i] ?? `Clone ${i + 1}`);
  const host: MbAgentHost = {
    snapshot: () => ({ current: 66, preset, catalog: MB_CATALOG }),
    apply: async (chain) => {
      past.push(preset);
      preset = { ...preset, chain: chain.map((b, slot) => ({ ...b, slot })) };
      return preset;
    },
    assign: async (frames) => {
      for (const frame of frames) await unit.write(frame);
      preset = parseMbPreset(fake.editBuffer);
      return preset;
    },
    undo: async () => {
      const last = past.pop();
      if (last) preset = last;
      return last !== undefined;
    },
    proposeSave: async () => 'cancelled',
    cloneNames: () => clones,
    proposeClone: async () => 'cancelled',
    drums: async () => {
      throw new Error('The drum machine is not available in the eval.');
    },
    rig: () => rig,
  };
  return {
    agent: matriboxAgent(host),
    chain: () =>
      resolveMbPreset(preset, MB_CATALOG).chain.map((b) => ({
        module: b.module,
        model: b.model?.name ?? `fxid ${b.fxid}`,
        on: b.on,
        params: b.params.map((p) => ({ name: p.name, value: p.value, min: p.min, max: p.max })),
      })),
  };
}

export const makeHost = (pedal: EvalPedal, rig: PlayRig, cloneNames: readonly string[] = []): EvalHost => (pedal === 'matribox' ? matriboxHost(rig, cloneNames) : pedalHost(pedal, rig));
