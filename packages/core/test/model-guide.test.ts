import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalog, modelsFor, smartBoxCatalog } from '../src/catalog.ts';
import { GROUPS, groupModels, modelGuide } from '../src/model-guide.ts';

const models = [catalog, smartBoxCatalog]
  .flatMap((c) => Object.entries(c.models))
  .filter(([key]) => key !== 'clone')
  .flatMap(([key, list]) => list.map((m) => ({ key, name: m.name })));

test('every catalog model has a plain-language label in both languages and a Portuguese description', () => {
  const missing = models.filter(({ key, name }) => {
    const guide = modelGuide(key, name);
    return !guide?.label.en || !guide.label.pt || !guide.aboutPt || !(guide.group in GROUPS);
  });
  assert.deepEqual(missing, []);
});

test('labels stay short enough for a menu line', () => {
  const long = models.flatMap(({ key, name }) => {
    const label = modelGuide(key, name)!.label;
    return [label.en, label.pt].filter((l) => `${name} — ${l}`.length > 52).map((l) => `${name} — ${l}`);
  });
  assert.deepEqual(long, []);
});

test('models are grouped in the guide order, catalog order inside a group, unknown ones last', () => {
  const amps = [{ name: 'Bog XT' }, { name: 'Dark Twin' }, { name: 'Brit 800' }, { name: 'Jazz 120' }, { name: 'New Amp' }];
  assert.deepEqual(
    groupModels('amp', amps, 'pt').map((g) => [g.name, g.models.map((m) => m.name)]),
    [
      ['Limpo', ['Dark Twin', 'Jazz 120']],
      ['Crunch', ['Brit 800']],
      ['High gain', ['Bog XT']],
      [null, ['New Amp']],
    ],
  );
});

test('every Smart Box model has a guide entry, so none is left in the Other group', () => {
  for (const { key } of smartBoxCatalog.blocks) {
    if (key === 'clone') continue;
    const grouped = groupModels(key, modelsFor(key, smartBoxCatalog), 'en');
    const other = grouped.find((g) => g.name === null)?.models.map((m) => m.name) ?? [];
    assert.deepEqual(other, [], `${key}: left in Other`);
  }
  const amps = groupModels('amp', modelsFor('amp', smartBoxCatalog), 'en');
  const groupOf = (name: string) => amps.find((g) => g.models.some((m) => m.name === name))?.name;
  assert.equal(groupOf('Doctor CL'), 'Clean');
  assert.equal(groupOf('Superb OD'), 'Crunch');
  assert.equal(groupOf('Brit 900'), 'High gain');
  assert.equal(groupOf('Calif Bass'), 'Bass');
  assert.equal(modelGuide('amp', 'Tanger R100')?.label.en, 'Orange Rockerverb 100');
});
