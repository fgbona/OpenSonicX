/**
 * Catalog checks behind every Matribox II Pro edit, shared by the MCP server and the web editor:
 * find a module, model or parameter by the name the catalog shows (case and outer spaces ignored)
 * and check a value against its range. Pure: nothing here talks to the unit.
 */
import { pickByName } from '../resolve.ts';
import type { MbCatalog, MbModel, MbModule, MbParam } from './catalog.ts';
import { mbIsSynced, mbSyncFind, mbSyncToggleValues, MB_SYNC_DIVISIONS } from './sync.ts';
import { MB_SLOTS } from './write.ts';

/** Names match whatever their case and outer spaces. */
export const mbSameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const round = (n: number) => String(Number(n.toFixed(2)));

export function mbFindModule(catalog: MbCatalog, name: string): MbModule {
  const found = catalog.modules.find((m) => mbSameName(m.name, name));
  if (!found) throw new Error(`No module "${name}". Modules: ${catalog.modules.map((m) => m.name).join(', ')}`);
  return found;
}

/**
 * A model of `module` by name, else by a unique prefix, else by the words of the gear it is based
 * on ("JCM800"), as the Pocket Master's names resolve. Never guesses: none or several throw, listing
 * each model with its gear.
 */
export function mbFindModel(module: MbModule, name: string): MbModel {
  const exact = module.models.find((m) => mbSameName(m.name, name));
  if (exact) return exact;
  const choices = module.models.map((m) => ({ names: [m.name], value: m, label: m.basedOn ? `${m.name} (${m.basedOn})` : m.name, also: m.basedOn }));
  return pickByName(`${module.name} model`, name, choices);
}

/** A parameter of `model` by name. */
export function mbFindParam(model: MbModel, name: string): MbParam {
  const param = model.params.find((p) => mbSameName(p.name, name));
  if (!param) throw new Error(`${model.name} has no parameter "${name}". Parameters: ${model.params.map((p) => p.name).join(', ') || 'none'}`);
  return param;
}

/** A parameter of `model` by name, with `value` checked against its range (anything but a finite number is refused). */
export function mbCheckParam(model: MbModel, name: string, value: number): MbParam {
  const param = mbFindParam(model, name);
  if (!Number.isFinite(value) || value < param.min || value > param.max) throw new Error(`${param.name} must be ${round(param.min)}..${round(param.max)}, got ${value}`);
  return param;
}

/** A chain holds 1..MB_SLOTS blocks. */
export function mbCheckChainLength(length: number): void {
  if (length < 1 || length > MB_SLOTS) throw new Error(`A Matribox chain holds at least 1 and at most ${MB_SLOTS} blocks, got ${length}`);
}

/**
 * The value to write for `name`, given as a number, a boolean or "on"/"off" (1/0), the name of one of
 * the parameter's options ("Bright", its index from `min`) or, for a value a sync switch can re-purpose, a
 * division name ("1/4"). `values` are the block's 15 values by id: when given and the parameter is
 * synced, only a division (name or index 0..10) is accepted, never ms; a division name needs the
 * sync switch on. Without `values` the value is checked against the catalog range as before.
 */
export function mbCheckParamValue(model: MbModel, name: string, value: number | boolean | string, values?: ArrayLike<number>): { readonly param: MbParam; readonly value: number } {
  const param = mbFindParam(model, name);
  const synced = values !== undefined && mbIsSynced(param, values);
  const switchName = model.params.find((p) => p.id === param.syncId)?.name ?? 'Sync';
  const last = MB_SYNC_DIVISIONS.length - 1;
  if (typeof value === 'boolean') value = value ? 1 : 0;
  if (typeof value === 'string') {
    const division = param.syncId === undefined ? undefined : mbSyncFind(value);
    if (division !== undefined) {
      if (values !== undefined && !synced) throw new Error(`${param.name} is a time in ms while ${switchName} is off: turn ${switchName} on first to give a division (${value})`);
      return { param, value: division };
    }
    const word = value.trim().toLowerCase();
    const at = param.options?.findIndex((o) => mbSameName(o, word)) ?? -1;
    if (at >= 0) return { param, value: param.min + at };
    if (word === 'on' || word === 'off') return { param: mbCheckParam(model, name, word === 'on' ? 1 : 0), value: word === 'on' ? 1 : 0 };
    const n = word === '' ? Number.NaN : Number(word);
    if (Number.isNaN(n) && param.options) throw new Error(`${param.name} options: ${param.options.join(', ')}, got "${value.trim()}"`);
    return { param: mbCheckParam(model, name, n), value: n };
  }
  if (synced) {
    if (!Number.isInteger(value) || value < 0 || value > last)
      throw new Error(`${param.name} is a tempo division while ${switchName} is on: give its name (${MB_SYNC_DIVISIONS.map((d) => d.name).join(', ')}) or its index 0..${last}, got ${value}`);
    return { param, value };
  }
  return { param: mbCheckParam(model, name, value), value };
}

const withValue = (values: readonly number[], id: number, value: number) => Array.from({ length: Math.max(values.length, id + 1) }, (_, i) => (i === id ? value : (values[i] as number)));

/**
 * The block's values after `name` is set to `value` (checked as mbCheckParamValue does): a new array.
 * Turning a sync switch also sets what the unit sets for the value it controls (1/4 on, the default off).
 */
export function mbApplyParam(model: MbModel, values: readonly number[], name: string, value: number | boolean | string): readonly number[] {
  const checked = mbCheckParamValue(model, name, value, values);
  const set = withValue(values, checked.param.id, checked.value);
  const was = (values[checked.param.id] ?? 0) >= 0.5;
  const now = checked.value >= 0.5;
  return was === now ? set : mbSyncToggleValues(model, checked.param.id, now).reduce((acc, w) => withValue(acc, w.id, w.value), set);
}

/** The block's values with `given` set in order, but a value a sync switch controls after the switch (a division needs it on). */
export function mbApplyParams(model: MbModel, values: readonly number[], given: readonly { readonly name: string; readonly value: number | boolean | string }[]): readonly number[] {
  const controlled = (name: string) => model.params.find((p) => mbSameName(p.name, name))?.syncId !== undefined;
  return [...given.filter((g) => !controlled(g.name)), ...given.filter((g) => controlled(g.name))].reduce((acc, g) => mbApplyParam(model, acc, g.name, g.value), values);
}
