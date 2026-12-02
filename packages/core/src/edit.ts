import { blockByModule, catalogFor, findCloneModel, findModel, CLONE_MODULE, type ModelSpec } from './catalog.ts';
import { setAmpMode, selectModel, setBlockOn, setChain, setFootswitch, setParam, validateChain, type Footswitch } from './commands.ts';
import { modelOf, specsFor, syncTargetOf, syncToggleValue, toParam, type Block, type Preset } from './dump.ts';
import { POCKET_PROFILES } from './profile.ts';
import { BPM_RANGE, setPresetBpm, setPresetVolume } from './slots.ts';

const AMP_MODULE = 3;
const IR_MODULE = 4;
const NR_MODULE = 0;
const FOOTSWITCH_MODULES = 9;

/** One change to the edit buffer. Values are already encoded (see encodeValue). */
export type Edit =
  | { readonly kind: 'param'; readonly module: number; readonly alg: number; readonly value: number }
  | { readonly kind: 'on'; readonly module: number; readonly on: boolean }
  /** `clone` selects a captured amp profile; only used to restore a preset that had one. */
  | { readonly kind: 'model'; readonly module: number; readonly code: number; readonly clone?: boolean }
  | { readonly kind: 'chain'; readonly order: readonly number[] }
  | { readonly kind: 'volume'; readonly value: number }
  /** The preset's BPM, 40..260. Smart Box only: the Pocket Master's unit ignores it. */
  | { readonly kind: 'bpm'; readonly value: number }
  /** Puts a block on one footswitch or takes it off. Smart Box only. */
  | { readonly kind: 'footswitch'; readonly footswitch: Footswitch; readonly module: number; readonly on: boolean };

/** True when `module` is on `footswitch` in the preset's masks (false when the preset has none). */
export function onFootswitch(preset: Preset, footswitch: Footswitch, module: number): boolean {
  return (((preset.footswitch?.[footswitch] ?? 0) >>> module) & 1) === 1;
}

/** How many blocks the footswitch toggles in the preset's masks. */
export function footswitchBlockCount(preset: Preset, footswitch: Footswitch): number {
  return Array.from({ length: FOOTSWITCH_MODULES }, (_, m) => m).filter((m) => onFootswitch(preset, footswitch, m)).length;
}

/** True when `module` cannot be added to `footswitch`: it is not there yet and the pedal's limit is reached. */
export function footswitchIsFull(preset: Preset, footswitch: Footswitch, module: number): boolean {
  const max = POCKET_PROFILES[preset.pedal ?? 'pocket-master'].maxBlocksPerFootswitch;
  return max !== null && !onFootswitch(preset, footswitch, module) && footswitchBlockCount(preset, footswitch) >= max;
}

/** Refuses a block beyond the limit, before any frame is built. */
function checkFootswitchRoom(preset: Preset, edit: Extract<Edit, { kind: 'footswitch' }>): void {
  if (edit.on && footswitchIsFull(preset, edit.footswitch, edit.module)) {
    const max = POCKET_PROFILES[preset.pedal ?? 'pocket-master'].maxBlocksPerFootswitch;
    throw new Error(`${edit.footswitch.toUpperCase()} already controls ${max} blocks (the Smart Box maximum); nothing was sent`);
  }
}

function withFootswitch(preset: Preset, edit: Extract<Edit, { kind: 'footswitch' }>): Preset {
  setFootswitch(edit.footswitch, edit.module, edit.on); // validates module 0..8
  checkFootswitchRoom(preset, edit);
  const masks = preset.footswitch ?? { fs1: 0, fs2: 0 };
  const bit = 1 << edit.module;
  const mask = edit.on ? masks[edit.footswitch] | bit : masks[edit.footswitch] & ~bit;
  return { ...preset, footswitch: { ...masks, [edit.footswitch]: mask >>> 0 } };
}

/** The preset after an edit, as the pedal will hold it. Returns a new object; the input is not changed. */
export function applyEdit(preset: Preset, edit: Edit): Preset {
  switch (edit.kind) {
    case 'volume':
      setPresetVolume(edit.value); // validates 0..100
      return { ...preset, volume: edit.value };
    case 'bpm':
      setPresetBpm(edit.value); // validates 40..260
      return { ...preset, bpm: edit.value };
    case 'footswitch':
      return withFootswitch(preset, edit);
    case 'chain': {
      validateChain(edit.order);
      const byModule = new Map(preset.chain.map((b) => [b.module, b]));
      return { ...preset, chain: edit.order.map((m) => byModule.get(m) as Block) };
    }
    case 'on':
      return mapBlock(preset, edit.module, (b) => ({ ...b, on: edit.on }));
    case 'param':
      return mapBlock(preset, edit.module, (b) => {
        const model = modelOf(preset, b);
        if (!model?.params.some((p) => p.alg === edit.alg)) throw new Error(`${b.label} (${b.model}) has no parameter in slot ${edit.alg}`);
        // Turning a sync switch also changes what it controls, as the unit does (the read-back confirms it).
        const target = syncTargetOf(model, edit.alg);
        const was = b.params.find((p) => p.alg === edit.alg)?.value ?? 0;
        const turned = target && was >= 0.5 !== edit.value >= 0.5 ? target : undefined;
        const valueAt = (alg: number) => (alg === edit.alg ? edit.value : turned?.alg === alg ? syncToggleValue(turned, edit.value >= 0.5) : b.params.find((p) => p.alg === alg)?.value);
        const specs = specsFor(model, valueAt);
        return { ...b, params: b.params.map((p) => (p.alg === edit.alg || p.alg === turned?.alg ? toParam(specs.find((s) => s.alg === p.alg)!, valueAt(p.alg)!) : p)) };
      });
    case 'model': {
      const clone = edit.module === AMP_MODULE && edit.clone === true;
      // A code the catalog does not know (new firmware) is still applied; its parameters are unknown.
      const model = findModelFor(preset, edit.module, edit.code, clone);
      const next = mapBlock(preset, edit.module, (b) => ({
        ...b,
        code: edit.code,
        model: model?.name ?? `0x${edit.code.toString(16).toUpperCase().padStart(8, '0')}`,
        params: model ? model.params.map((p) => toParam(p, p.default ?? p.min ?? 0)) : [],
      }));
      if (edit.module !== AMP_MODULE) return next;
      // The unit turns IR off when a captured profile is picked on it and back on when it leaves
      // clone mode, but not when the change arrives over MIDI, so the editor does the same itself.
      const leavingClone = preset.ampMode === 'clone' && !clone;
      const withMode: Preset = { ...next, ampMode: clone ? 'clone' : 'normal' };
      if (clone) return mapBlock(withMode, IR_MODULE, (b) => ({ ...b, on: false }));
      return leavingClone ? mapBlock(withMode, IR_MODULE, (b) => ({ ...b, on: true })) : withMode;
    }
  }
}

const CAPTURE_MASK = 0xffffff;

/** The SysEx messages that perform an edit on the pedal, in order. */
export function editToCommands(preset: Preset, edit: Edit): Uint8Array[] {
  switch (edit.kind) {
    case 'volume':
      return [setPresetVolume(edit.value)];
    case 'bpm':
      return [setPresetBpm(edit.value)];
    case 'footswitch': {
      checkFootswitchRoom(preset, edit);
      return [setFootswitch(edit.footswitch, edit.module, edit.on)];
    }
    case 'chain':
      return [setChain(edit.order)];
    case 'on':
      return [setBlockOn(edit.module, edit.on)];
    case 'param': {
      // AMP parameters of a captured profile live in module 9.
      const module = edit.module === AMP_MODULE && preset.ampMode === 'clone' ? CLONE_MODULE : edit.module;
      return [setParam(module, edit.alg, edit.value)];
    }
    case 'model': {
      if (edit.module === NR_MODULE) throw new Error('NR has a single model (Gate)');
      const clone = edit.module === AMP_MODULE && edit.clone === true;
      if (edit.module !== AMP_MODULE) return [selectModel(edit.module, edit.code)];
      const modeSwitch = (preset.ampMode === 'clone') !== clone ? [setAmpMode(clone)] : [];
      const leavingClone = preset.ampMode === 'clone' && !clone;
      const ir = clone ? [setBlockOn(IR_MODULE, false)] : leavingClone ? [setBlockOn(IR_MODULE, true)] : [];
      return [...modeSwitch, selectModel(clone ? CLONE_MODULE : AMP_MODULE, edit.code), ...ir];
    }
  }
}

/**
 * Edits that turn `from` into `to`: chain first, then models (which reset parameters
 * to their defaults), then on/off, then every parameter that still differs, then volume.
 */
export function diffPresets(from: Preset, to: Preset): Edit[] {
  const edits: Edit[] = [];
  const order = to.chain.map((b) => b.module);
  if (order.some((m, i) => from.chain[i]?.module !== m)) edits.push({ kind: 'chain', order });

  const target = new Map(to.chain.map((b) => [b.module, b]));
  const afterModels = from.chain.reduce((state, b) => {
    const want = target.get(b.module) as Block;
    const ampModeDiffers = b.module === AMP_MODULE && from.ampMode !== to.ampMode;
    if (want.code === b.code && !ampModeDiffers) return state;
    const edit: Edit = { kind: 'model', module: b.module, code: want.code, clone: b.module === AMP_MODULE && to.ampMode === 'clone' };
    edits.push(edit);
    return applyEdit(state, edit);
  }, from);

  for (const b of afterModels.chain) {
    const want = target.get(b.module) as Block;
    if (want.on !== b.on) edits.push({ kind: 'on', module: b.module, on: want.on });
    for (const p of want.params) {
      if (b.params.find((x) => x.alg === p.alg)?.value !== p.value) {
        edits.push({ kind: 'param', module: b.module, alg: p.alg, value: p.value });
      }
    }
  }
  if (to.volume !== null && to.volume !== from.volume) edits.push({ kind: 'volume', value: to.volume });
  // BPM and footswitches are Smart Box only: the Pocket Master's unit ignores them, so a diff never asks for them there.
  if (to.pedal === 'smart-box') {
    if (to.bpm !== null && from.bpm !== null && to.bpm !== from.bpm && to.bpm >= BPM_RANGE.min && to.bpm <= BPM_RANGE.max) edits.push({ kind: 'bpm', value: to.bpm });
    if (to.footswitch && from.footswitch) {
      for (const fs of ['fs1', 'fs2'] as const) {
        for (let module = 0; module < FOOTSWITCH_MODULES; module++) {
          const want = onFootswitch(to, fs, module);
          if (want !== onFootswitch(from, fs, module)) edits.push({ kind: 'footswitch', footswitch: fs, module, on: want });
        }
      }
    }
  }
  return edits;
}

const MAX_LEFT_LISTED = 4;

/** Short names for the edits the pedal did not take, so a failure on real hardware says what stuck. */
export function describeEdits(left: readonly Edit[], target: Preset): string {
  const labelOf = (module: number) => blockByModule(module)?.label ?? `module ${module}`;
  const name = (e: Edit): string => {
    switch (e.kind) {
      case 'chain':
        return 'chain order';
      case 'volume':
        return 'preset volume';
      case 'bpm':
        return 'preset BPM';
      case 'footswitch':
        return `${labelOf(e.module)} ${e.footswitch.toUpperCase()}`;
      case 'model':
        return `${labelOf(e.module)} model`;
      case 'on':
        return `${labelOf(e.module)} on/off`;
      case 'param': {
        const p = target.chain.find((b) => b.module === e.module)?.params.find((x) => x.alg === e.alg);
        return `${labelOf(e.module)} ${p?.name ?? `parameter ${e.alg}`}`;
      }
    }
  };
  const names = left.map(name);
  return names.length > MAX_LEFT_LISTED ? `${names.slice(0, MAX_LEFT_LISTED).join(', ')}, …` : names.join(', ');
}

/**
 * The first of `edits` (applied in order from `preset`) that needs a write `allows` refuses, named
 * as describeEdits names it ("FX2 Sync"); null when every write passes. A refusal that names the
 * change lets the assistant send the others again without it.
 */
export function refusedEdit(preset: Preset, edits: readonly Edit[], allows: (bytes: Uint8Array) => boolean): string | null {
  let current = preset;
  for (const e of edits) {
    const next = applyEdit(current, e);
    if (!editToCommands(current, e).every(allows)) return describeEdits([e], next);
    current = next;
  }
  return null;
}

/**
 * The edits a read-back edit buffer does not hold: a parameter at another value, a block in the
 * other state, another model in the module. Each edit is checked on its own field only, so a
 * model swap is not failed by the unit's own defaults for the new model's parameters.
 * Volume and chain edits are checked too (the whole order, the volume value).
 */
export function editsNotTaken(readback: Preset, edits: readonly Edit[]): Edit[] {
  return edits.filter((e) => {
    switch (e.kind) {
      case 'chain':
        return e.order.some((m, i) => readback.chain[i]?.module !== m);
      case 'volume':
        return readback.volume !== e.value;
      case 'bpm':
        return readback.bpm !== e.value;
      case 'footswitch':
        return onFootswitch(readback, e.footswitch, e.module) !== e.on;
      case 'on':
        return readback.chain.find((b) => b.module === e.module)?.on !== e.on;
      case 'model': {
        const code = readback.chain.find((b) => b.module === e.module)?.code;
        // A capture is told by its low 24 bits: the unit reports 0x0F00000N where the catalog has 0x07000000 for capture 1.
        const same = e.module === AMP_MODULE && e.clone === true ? code !== undefined && (code & CAPTURE_MASK) === (e.code & CAPTURE_MASK) : code === e.code;
        return !same || (e.module === AMP_MODULE && (readback.ampMode === 'clone') !== (e.clone === true));
      }
      case 'param': {
        const block = readback.chain.find((b) => b.module === e.module);
        const now = block?.params.find((p) => p.alg === e.alg);
        if (!block || !now) return true;
        try {
          // The value as the editor would show it after this edit, rounded as the dump's is.
          return (
            applyEdit(readback, e)
              .chain.find((b) => b.module === e.module)
              ?.params.find((p) => p.alg === e.alg)?.value !== now.value
          );
        } catch {
          return true; // the read-back model has no such parameter: the edit did not take
        }
      }
    }
  });
}

function mapBlock(preset: Preset, module: number, fn: (b: Block) => Block): Preset {
  if (!preset.chain.some((b) => b.module === module)) throw new Error(`no block with module ${module}`);
  return { ...preset, chain: preset.chain.map((b) => (b.module === module ? fn(b) : b)) };
}

function findModelFor(preset: Preset, module: number, code: number, clone: boolean): ModelSpec | undefined {
  if (clone) return findCloneModel(code);
  const block = preset.chain.find((b) => b.module === module);
  return block ? findModel(block.key, code, catalogFor(preset.pedal)) : undefined;
}
