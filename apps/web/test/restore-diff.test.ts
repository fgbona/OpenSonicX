import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Preset } from '@pocket-master/core';
import { slotChange } from '../lib/restoreDiff.ts';

const block = (model: string, value: number) => ({ module: 1, key: 'amp', label: 'AMP', code: model, model, on: true, params: [{ alg: 1, name: 'Gain', value, display: String(value) }] });
const preset = (model: string, value: number) => ({ chain: [block(model, value)], volume: 50 }) as unknown as Preset;

describe('slotChange', () => {
  it('is null when name and content match', () => {
    assert.equal(slotChange(0, 'P01', { name: 'A', preset: preset('X', 5) }, { name: 'A', preset: preset('X', 5) }), null);
  });
  it('reports a rename alone', () => {
    const c = slotChange(0, 'P01', { name: 'A', preset: preset('X', 5) }, { name: 'B', preset: preset('X', 5) });
    assert.equal(c?.from, 'A');
    assert.equal(c?.to, 'B');
    assert.deepEqual(c?.differences, []);
  });
  it('lists parameter and model differences', () => {
    const c = slotChange(1, 'P02', { name: 'A', preset: preset('X', 5) }, { name: 'A', preset: preset('X', 9) });
    assert.deepEqual(c?.differences, [{ block: 'AMP', what: 'param', name: 'Gain', from: '5', to: '9' }]);
    assert.deepEqual(slotChange(1, 'P02', { name: 'A', preset: preset('X', 5) }, { name: 'A', preset: preset('Y', 5) })?.differences[0], { block: 'AMP', what: 'model', from: 'X', to: 'Y' });
  });
});
