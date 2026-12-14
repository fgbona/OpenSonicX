import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chatModels, modelOptions, modelTier, pickModel, PAID, paidById } from '../lib/providers.ts';

const store = new Map<string, string>();
Object.assign(globalThis, { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) } });
const { markGone } = await import('../lib/aiKey.ts');

test('the paid providers are the ones chosen, each with its API and key page', () => {
  assert.deepEqual(
    PAID.map((p) => p.id),
    ['openrouter', 'anthropic', 'openai', 'gemini-paid', 'groq-paid', 'xai', 'deepseek', 'mistral', 'cerebras'],
  );
  for (const p of PAID) {
    assert.match(p.api, /^https:\/\/[^/]+\.[a-z]+(\/.*)?$/, p.id);
    assert.match(p.keys, /^https:\/\//, p.id);
  }
  assert.equal(paidById('openai')?.name, 'OpenAI');
});

test("a key's model list keeps chat models only, and a sensible one is preselected", () => {
  const ids = ['text-embedding-3-small', 'gpt-9-mini', 'tts-1', 'gpt-9', 'whisper-1', 'omni-moderation-latest'];
  assert.deepEqual(chatModels(ids), ['gpt-9', 'gpt-9-mini']);
  assert.equal(pickModel(paidById('openai')!, ids), 'gpt-9-mini');
  assert.equal(pickModel(paidById('deepseek')!, ['deepseek-reasoner', 'deepseek-chat']), 'deepseek-chat');
  assert.equal(pickModel(paidById('mistral')!, ['codestral-latest']), 'codestral-latest', 'the first chat model when no preferred one');
  assert.equal(pickModel(paidById('xai')!, []), null);
  assert.equal(pickModel(paidById('anthropic')!, ['claude-opus-9', 'claude-sonnet-9', 'claude-haiku-9']), 'claude-haiku-9');
  assert.equal(paidById('anthropic')?.dialect, 'anthropic');
  assert.equal(pickModel(paidById('gemini-paid')!, ['gemini-9-flash', 'gemini-9-pro', 'gemini-9-flash-lite']), 'gemini-9-flash');
  assert.equal(paidById('gemini-paid')?.dialect, 'gemini');
  assert.equal(pickModel(paidById('groq-paid')!, ['llama-9-8b', 'openai/gpt-oss-120b']), 'openai/gpt-oss-120b');
});

const OWNER_GEMINI = [
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-2.5-pro',
  'gemini-3-flash-preview',
  'gemini-3.1-flash-lite',
  'gemini-3.1-pro-preview',
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-3.7-flash',
  'gemini-3.8-flash',
  'gemini-4-argon',
  'gemini-flash-latest',
  'gemini-flash-lite-latest',
  'gemini-pro-latest',
];

test('pickModel takes the newest version among the preferred matches', () => {
  assert.equal(pickModel(paidById('gemini-paid')!, OWNER_GEMINI), 'gemini-3.8-flash');
  assert.equal(pickModel(paidById('gemini-paid')!, [...OWNER_GEMINI].reverse()), 'gemini-3.8-flash');
  assert.equal(pickModel(paidById('openai')!, ['gpt-4.1-mini', 'gpt-5.2-mini', 'gpt-5-mini', 'gpt-4o-mini']), 'gpt-5.2-mini');
  assert.equal(pickModel(paidById('openai')!, ['gpt-4.1', 'gpt-5.2', 'gpt-5.10']), 'gpt-5.10', 'numeric, not text, order');
  assert.equal(pickModel(paidById('openrouter')!, ['openai/gpt-4.1-mini', 'openai/gpt-5.2-mini']), 'openai/gpt-5.2-mini');
  assert.equal(pickModel(paidById('xai')!, ['grok-3-fast', 'grok-4-fast', 'grok-4.1-fast']), 'grok-4.1-fast');
  assert.equal(pickModel(paidById('anthropic')!, ['claude-3-5-haiku-20241022', 'claude-3-haiku-20240307', 'claude-haiku-4-5']), 'claude-haiku-4-5', 'dates are not versions');
  assert.equal(pickModel(paidById('anthropic')!, ['claude-3-haiku-20240307', 'claude-3-5-haiku-20241022']), 'claude-3-5-haiku-20241022');
  assert.equal(pickModel(paidById('gemini-paid')!, ['gemini-3.1-pro-preview', 'gemini-2.5-flash']), 'gemini-2.5-flash', 'pattern priority stays');
  assert.equal(pickModel(paidById('xai')!, ['grok-4-fast-reasoning', 'grok-4-fast-non-reasoning']), 'grok-4-fast-non-reasoning', 'ties keep sorted order');
});

test('modelTier: light first, then best families, everything else standard', () => {
  const light = [
    'gemini-3.5-flash-lite',
    'gemini-2.5-flash-lite-preview',
    'gpt-5-nano',
    'gpt-4.1-nano',
    'llama-3.1-8b-instant',
    'meta-llama/llama-3.1-8b-instruct',
    'gpt-4o-mini',
    'gpt-4.1-mini',
    'openai/gpt-4o-mini',
    'o3-mini',
    'o4-mini',
    'openai/o1-mini',
    'gemini-3.1-flash-lite',
    'gemini-flash-lite-latest',
  ];
  const best = [
    'gemini-2.5-pro',
    'gemini-3.1-pro-preview',
    'gemini-pro-latest',
    'google/gemini-2.5-pro',
    'claude-opus-4-1',
    'claude-sonnet-4-5',
    'anthropic/claude-opus-4',
    'mistral-large-latest',
    'gpt-5',
    'gpt-5.2',
    'gpt-6',
    'openai/gpt-5.2',
    'deepseek-reasoner',
  ];
  const standard = [
    'gemini-3.8-flash',
    'gemini-3-flash-preview',
    'gemini-4-argon',
    'gemini-flash-latest',
    'gpt-5-mini',
    'gpt-9-mini',
    'gpt-4.1',
    'gpt-4o',
    'openai/gpt-oss-120b',
    'llama-3.3-70b-versatile',
    'llama-3.1-128b',
    'claude-haiku-4-5',
    'grok-4-fast',
    'grok-3-mini',
    'grok-4',
    'deepseek-chat',
    'mistral-small-latest',
    'mistral-medium-latest',
    'gpt-oss-20b',
    'professional-1',
    'improvised-2',
  ];
  for (const id of light) assert.equal(modelTier('x', id), 'light', id);
  for (const id of best) assert.equal(modelTier('x', id), 'best', id);
  for (const id of standard) assert.equal(modelTier('x', id), 'standard', id);
});

test('the model select lists the recommended model first, then the rest sorted, with its tier', () => {
  const opts = modelOptions(paidById('gemini-paid')!, ['gemini-9-flash-lite', 'gemini-9-pro', 'gemini-9-flash']);
  assert.deepEqual(opts, [
    { id: 'gemini-9-flash', tier: 'standard', recommended: true },
    { id: 'gemini-9-flash-lite', tier: 'light', recommended: false },
    { id: 'gemini-9-pro', tier: 'best', recommended: false },
  ]);
  assert.deepEqual(modelOptions(paidById('xai')!, []), []);
});

test('a retired model is not picked and not offered', () => {
  const gemini = paidById('gemini-paid')!;
  const ids = ['gemini-2.5-flash', 'gemini-3.8-flash'];
  assert.equal(pickModel(gemini, ids), 'gemini-3.8-flash');
  markGone('gemini-paid', 'gemini-3.8-flash');
  assert.equal(pickModel(gemini, ids), 'gemini-2.5-flash');
  assert.deepEqual(
    modelOptions(gemini, ids).map((m) => m.id),
    ['gemini-2.5-flash'],
  );
  assert.equal(pickModel(paidById('openai')!, ['gpt-9']), 'gpt-9', 'other providers are not affected');
  store.clear();
});
