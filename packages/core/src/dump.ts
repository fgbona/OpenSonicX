import { blockByModule, catalogFor, findCloneModel, findModel, CLONE_MODULE, type ModelSpec, type ParamSpec, type PocketPedal } from './catalog.ts';
import { MessageType, Query } from './queries.ts';
import { toHex } from './hex.ts';
import { MB_SYNC_DIVISIONS, MB_SYNC_ON_INDEX } from './matribox/sync.ts';

/**
 * Edit-buffer dump (reply to 12 41):
 *   12 41, uint16 0x00ff, uint16 header_len, header records, groups...
 *   record = uint16 tag, uint16 length, data. A group is a record whose data are records.
 */
const Tag = { VOLUME: 0x2001, BPM: 0x2002, STATES: 0x3001, CHAIN: 0x3002, EFFECTS: 0x3003, PARAMS: 0x3004 } as const;
/** The top-level record holding the two footswitch masks (u32 FS1, u32 FS2; bit n = module n), 8 bytes. */
const FOOTSWITCH_RECORD = 0x0003;
const FOOTSWITCH_SIZE = 8;
const REQUIRED = [Tag.STATES, Tag.CHAIN, Tag.EFFECTS, Tag.PARAMS];
/** Smallest record sizes the decoder reads: mask, 9 chain bytes, 10 codes, 10 x 8 floats. */
const MIN_SIZE: ReadonlyMap<number, number> = new Map([
  [Tag.STATES, 4],
  [Tag.CHAIN, 9],
  [Tag.EFFECTS, 40],
  [Tag.PARAMS, 320],
  [Tag.VOLUME, 4],
  [Tag.BPM, 4],
]);
const MODULE_COUNT = 9;
const PARAM_STRIDE = 32; // 8 x float32 per module
const RECORD_HEADER = 4;
const AMP_MODE_BIT = 9;
const AMP_MODULE = 3;

export interface Param {
  readonly name: string;
  /** Parameter slot inside the module (0..7); what a set-parameter command addresses. */
  readonly alg: number;
  readonly kind: 'number' | 'switch' | 'select';
  readonly value: number;
  readonly display: string;
  /** Range of a number parameter, from the catalog. */
  readonly min?: number;
  readonly max?: number;
}

export interface Block {
  readonly key: string;
  readonly label: string;
  readonly module: number;
  readonly on: boolean;
  /** Model name, or the effect code in hex when the catalog does not know it. */
  readonly model: string;
  readonly code: number;
  readonly params: readonly Param[];
}

export interface Footswitches {
  readonly fs1: number;
  readonly fs2: number;
}

export interface Preset {
  readonly volume: number | null;
  /** Tempo, 40..260; null when the dump has no BPM record. */
  readonly bpm: number | null;
  readonly ampMode: 'normal' | 'clone';
  /** Blocks in signal-chain order. */
  readonly chain: readonly Block[];
  /**
   * Which blocks each footswitch toggles, as bit masks over modules 0..8 (bit n = module n). Read only
   * from a Smart Box dump that has the record; the Pocket Master ignores the footswitch writes.
   */
  readonly footswitch?: Footswitches;
  /** Set for a Smart Box preset, whose models come from its own catalog; absent for the Pocket Master. */
  readonly pedal?: 'smart-box';
}

/** A dump of `pedal` (the Pocket Master unless told), decoded with that pedal's catalog. */
export function decodePreset(payload: Uint8Array, pedal: PocketPedal = 'pocket-master'): Preset {
  if (payload[0] !== MessageType.GET || payload[1] !== Query.EDIT_BUFFER || payload.length < 6) {
    throw new Error('not an edit-buffer dump (expected payload 12 41 …)');
  }
  const { tags, groups } = readDump(payload);
  const missing = REQUIRED.filter((t) => !tags.has(t));
  if (missing.length > 0) {
    throw new Error(`edit-buffer dump is missing records ${missing.map((t) => `0x${t.toString(16)}`).join(', ')}`);
  }
  // Only records that are present are size-checked; whether one is mandatory is REQUIRED's job (volume is optional).
  for (const [tag, size] of MIN_SIZE) {
    const data = tags.get(tag);
    if (data && data.length < size) throw new Error(`edit-buffer dump record 0x${tag.toString(16)} is too short (${data.length} < ${size} bytes)`);
  }
  const view = (tag: number) => dataView(tags.get(tag) as Uint8Array);
  const mask = view(Tag.STATES).getUint32(0, true);
  const codes = view(Tag.EFFECTS);
  const params = view(Tag.PARAMS);
  const ampMode = (mask >> AMP_MODE_BIT) & 1 ? 'clone' : 'normal';
  const order = readChain(tags.get(Tag.CHAIN) as Uint8Array);
  const volume = tags.has(Tag.VOLUME) ? view(Tag.VOLUME).getUint32(0, true) : null;
  const bpm = tags.has(Tag.BPM) ? view(Tag.BPM).getUint32(0, true) : null;

  const chain = order.map((module) => {
    // ponytail: in clone mode the AMP slot is read from module 9 (code and params); not yet verified on hardware.
    const source = module === AMP_MODULE && ampMode === 'clone' ? CLONE_MODULE : module;
    const spec = blockByModule(module);
    const key = spec?.key ?? `m${module}`;
    const code = codes.getUint32(4 * source, true);
    const model = source === CLONE_MODULE ? findCloneModel(code) : findModel(key, code, catalogFor(pedal));
    return {
      key,
      label: spec?.label ?? key.toUpperCase(),
      module,
      on: ((mask >> module) & 1) === 1,
      model: model?.name ?? `0x${code.toString(16).toUpperCase().padStart(8, '0')}`,
      code,
      params: decodeParams(model, params, source),
    };
  });
  const switches = groups.get(FOOTSWITCH_RECORD);
  const footswitch = pedal === 'smart-box' && switches && switches.length >= FOOTSWITCH_SIZE ? { fs1: dataView(switches).getUint32(0, true), fs2: dataView(switches).getUint32(4, true) } : undefined;
  return { volume, bpm, ampMode, chain, ...(footswitch ? { footswitch } : {}), ...(pedal === 'smart-box' ? { pedal } : {}) };
}

function decodeParams(model: ModelSpec | undefined, view: DataView, module: number): Param[] {
  if (!model) return [];
  const values = new Map(model.params.filter((p) => view.byteLength >= PARAM_STRIDE * module + 4 * p.alg + 4).map((p) => [p.alg, view.getFloat32(PARAM_STRIDE * module + 4 * p.alg, true)]));
  return specsFor(model, (alg) => values.get(alg))
    .filter((p) => values.has(p.alg))
    .map((p) => toParam(p, values.get(p.alg) as number));
}

/** What each Smart Box sync switch re-purposes: a delay's Time, a modulation's Rate, Sweep's S-Rate (S-Sync). */
const SYNC_TARGETS: Readonly<Record<string, readonly string[]>> = { Sync: ['Time', 'Rate'], 'D-Sync': ['Time'], 'S-Sync': ['S-Rate'] };
/**
 * The tempo divisions a synced parameter holds, by the index the unit stores: the Smart Box firmware
 * V1.0.6 lists the same eleven names in the same order as the Matribox, and the unit stored 4.0 for
 * 1/4 (owner's log, 2026-12-02).
 */
const SYNC_OPTIONS = MB_SYNC_DIVISIONS.map((d) => d.name);

/** The parameter a sync switch (slot `switchAlg`) of `model` re-purposes, or undefined for any other slot. */
export function syncTargetOf(model: Pick<ModelSpec, 'params'>, switchAlg: number): ParamSpec | undefined {
  const sw = model.params.find((p) => p.alg === switchAlg && p.type === 'switch');
  const names = sw ? SYNC_TARGETS[sw.name] : undefined;
  return names ? model.params.find((p) => names.includes(p.name)) : undefined;
}

/**
 * `model`'s parameter specs for the block's current values: with a sync switch on, the parameter it
 * controls is no longer ms or Hz but a list of tempo divisions (the unit stores the index).
 */
export function specsFor(model: Pick<ModelSpec, 'params'>, valueAt: (alg: number) => number | undefined): readonly ParamSpec[] {
  const synced = new Set(model.params.filter((p) => (valueAt(p.alg) ?? 0) >= 0.5).map((p) => syncTargetOf(model, p.alg)?.alg));
  return model.params.map((p) => (synced.has(p.alg) ? { name: p.name, alg: p.alg, type: 'select', options: SYNC_OPTIONS } : p));
}

/** What the unit sets a sync switch's target to when the switch turns: 1/4 on (seen on the unit); off the catalog default until the read-back shows the unit's ms. */
export const syncToggleValue = (target: ParamSpec, on: boolean): number => (on ? MB_SYNC_ON_INDEX : (target.default ?? target.min ?? 0));

/** A decoded parameter for a catalog spec and a raw value. */
export function toParam(p: ParamSpec, value: number): Param {
  const kind = p.type ?? 'number';
  const range = kind === 'number' ? { min: p.min ?? 0, max: p.max ?? 100 } : {};
  return { name: p.name, alg: p.alg, kind, value: round(value, decimals(p)), display: formatValue(p, value), ...range };
}

/** The catalog spec of slot `alg` of a block's current model. */
export function paramSpecFor(preset: Preset, block: Block, alg: number): ParamSpec | undefined {
  const model = modelOf(preset, block);
  return model && specsFor(model, (a) => block.params.find((p) => p.alg === a)?.value).find((p) => p.alg === alg);
}

/** Catalog model of a block in a preset; AMP in clone mode resolves to a captured profile. */
export function modelOf(preset: Preset, block: Block): ModelSpec | undefined {
  if (block.module === AMP_MODULE && preset.ampMode === 'clone') return findCloneModel(block.code);
  return findModel(block.key, block.code, catalogFor(preset.pedal));
}

export function formatValue(p: ParamSpec, value: number): string {
  if (p.type === 'switch') return value >= 0.5 ? 'on' : 'off';
  if (p.type === 'select') return p.options?.[Math.round(value)] ?? String(Math.round(value));
  const text = round(value, decimals(p)).toString();
  return p.unit ? `${text} ${p.unit}` : text;
}

function decimals(p: ParamSpec): number {
  const step = p.step ?? 1;
  return Number.isInteger(step) ? 0 : (step.toString().split('.')[1]?.length ?? 0);
}

function round(value: number, digits: number): number {
  return Number(value.toFixed(digits));
}

const CHAIN_END = 9;
const CODE_RECORDS = 10; // modules 0..8 and the captured-profile module 9

function record(tag: number, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(RECORD_HEADER + data.length);
  const view = dataView(out);
  view.setUint16(0, tag, true);
  view.setUint16(2, data.length, true);
  out.set(data, RECORD_HEADER);
  return out;
}

const concat = (parts: readonly Uint8Array[]) => Uint8Array.from(parts.flatMap((p) => Array.from(p)));
const u32le = (v: number) => {
  const b = new Uint8Array(4);
  dataView(b).setUint32(0, v >>> 0, true);
  return b;
};

/**
 * An edit-buffer dump for `preset`: the records decodePreset reads (volume, BPM, block states, chain,
 * effect codes, parameters) and no others, so a preset built by the editor (a converted one) can be
 * a preset file. Loading such a file sends live edits for what differs (loadIntoEditBuffer); the
 * pedal's own records are never replaced by these bytes. A captured-profile AMP is not written.
 */
export function encodePreset(preset: Preset): Uint8Array {
  const mask = preset.chain.reduce((m, b) => (b.on ? m | (1 << b.module) : m), preset.ampMode === 'clone' ? 1 << AMP_MODE_BIT : 0);
  const codes = new Uint8Array(4 * CODE_RECORDS);
  const params = new Uint8Array(PARAM_STRIDE * CODE_RECORDS);
  for (const block of preset.chain) {
    dataView(codes).setUint32(4 * block.module, block.code >>> 0, true);
    for (const p of block.params) dataView(params).setFloat32(PARAM_STRIDE * block.module + 4 * p.alg, p.value, true);
  }
  const header = concat([record(Tag.VOLUME, u32le(preset.volume ?? 50)), record(Tag.BPM, u32le(preset.bpm ?? 120))]);
  const sound = concat([
    record(Tag.STATES, u32le(mask)),
    record(Tag.CHAIN, Uint8Array.from([...preset.chain.map((b) => b.module), CHAIN_END])),
    record(Tag.EFFECTS, codes),
    record(Tag.PARAMS, params),
  ]);
  const payload = concat([Uint8Array.from([MessageType.GET, Query.EDIT_BUFFER, 0xff, 0x00, 0x00, 0x00]), record(1, header), record(2, sound)]);
  decodePreset(payload); // never hand out a dump the editor cannot read back
  return payload;
}

function readChain(data: Uint8Array): number[] {
  const order = Array.from(data.subarray(0, MODULE_COUNT));
  const valid = [...order].sort((a, b) => a - b).every((m, i) => m === i);
  if (!valid) throw new Error(`invalid chain order in dump: ${toHex(data)}`);
  return order;
}

function readDump(payload: Uint8Array): { tags: Map<number, Uint8Array>; groups: Map<number, Uint8Array> } {
  const headerLen = dataView(payload).getUint16(4, true);
  const tags = new Map<number, Uint8Array>();
  const groups = new Map<number, Uint8Array>();
  for (const group of records(payload, 6 + headerLen, payload.length)) {
    groups.set(group.tag, group.data);
    for (const rec of records(group.data, 0, group.data.length)) tags.set(rec.tag, rec.data);
  }
  return { tags, groups };
}

function records(buf: Uint8Array, start: number, end: number): { tag: number; data: Uint8Array }[] {
  const view = dataView(buf);
  const out: { tag: number; data: Uint8Array }[] = [];
  for (let o = start; o + RECORD_HEADER <= end; ) {
    const tag = view.getUint16(o, true);
    const length = view.getUint16(o + 2, true);
    if (o + RECORD_HEADER + length > end) break;
    out.push({ tag, data: buf.subarray(o + RECORD_HEADER, o + RECORD_HEADER + length) });
    o += RECORD_HEADER + length;
  }
  return out;
}

function dataView(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}
