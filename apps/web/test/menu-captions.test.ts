import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalog, MB_CATALOG, smartBoxCatalog, type ParamSpec } from '@pocket-master/core';
import { mbControl } from '../lib/matriboxLook.ts';
import { MENU_CAPTIONS, SYNC_CAPTIONS, menuCaption } from '../lib/menuCaptions.ts';

/** A cryptic caption: an all-caps token (CHAR) or a camelCase run (MidFreq). */
const abbreviated = (s: string) => s.split(/[^A-Za-z]+/).some((w) => w.length > 1 && w === w.toUpperCase()) || /[a-z][A-Z]/.test(s);

/** Every menu parameter on the three pedals: [model, catalog name]. */
function menus(): [string, string][] {
  const out: [string, string][] = [];
  for (const c of [catalog, smartBoxCatalog])
    for (const models of Object.values(c.models)) for (const m of models) for (const p of m.params as readonly ParamSpec[]) if (p.type === 'select') out.push([m.name, p.name]);
  for (const mod of MB_CATALOG.modules) for (const m of mod.models) for (const p of m.params) if (mbControl(p, p.options) === 'select') out.push([m.name, p.name]);
  return out;
}

test('every menu parameter has a descriptive caption in English and Portuguese', () => {
  const all = menus();
  assert.ok(all.length >= 25);
  for (const [model, name] of all) {
    const row = MENU_CAPTIONS[`${model}|${name}`];
    assert.ok(row, `${model} ${name} has no caption`);
    for (const lang of ['en', 'pt'] as const) {
      const text = menuCaption(lang, model, name);
      assert.ok(text.trim().length > 2, `${model} ${name} ${lang}`);
      assert.ok(!abbreviated(text), `${model} ${name} ${lang}: "${text}" is abbreviated`);
    }
  }
});

test('a caption never repeats an option of its own menu', () => {
  for (const mod of MB_CATALOG.modules)
    for (const m of mod.models)
      for (const p of m.params)
        if (p.options && MENU_CAPTIONS[`${m.name}|${p.name}`]) for (const lang of ['en', 'pt'] as const) assert.ok(!p.options.includes(menuCaption(lang, m.name, p.name)), `${m.name} ${p.name}`);
});

test('every tempo-division menu has a caption in both languages', () => {
  const names = new Set(['Time', 'Rate', 'S-Rate']);
  for (const mod of MB_CATALOG.modules) for (const m of mod.models) for (const p of m.params) if (p.syncId !== undefined) names.add(p.name);
  for (const name of names) {
    assert.ok(SYNC_CAPTIONS[name], name);
    for (const lang of ['en', 'pt'] as const) {
      const text = menuCaption(lang, undefined, name);
      assert.match(text, /\(sync\)$/, name);
      assert.ok(!abbreviated(text), `${name} ${lang}: "${text}"`);
    }
  }
});

test('a name with no caption stays as the catalog has it', () => {
  assert.equal(menuCaption('pt', 'Voks 30TB', 'Gain'), 'Gain');
  assert.equal(menuCaption('pt', 'Voks 30TB', 'Char'), 'Timbre');
});
