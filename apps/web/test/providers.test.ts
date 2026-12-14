import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chatModels, modelOptions, modelTier, pickModel, PAID, paidById } from '../lib/providers.ts';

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

test('modelTier: lite, nano, 8b and older-generation mini are light; the rest is standard', () => {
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
  ];
  const standard = [
    'gemini-3.8-flash',
    'gemini-2.5-pro',
    'gpt-5-mini',
    'gpt-9-mini',
    'gpt-5',
    'openai/gpt-oss-120b',
    'llama-3.3-70b-versatile',
    'llama-3.1-128b',
    'claude-haiku-4-5',
    'claude-sonnet-4-5',
    'grok-4-fast',
    'grok-3-mini',
    'deepseek-chat',
    'mistral-small-latest',
    'gpt-oss-20b',
  ];
  for (const id of light) assert.equal(modelTier('x', id), 'light', id);
  for (const id of standard) assert.equal(modelTier('x', id), 'standard', id);
});

test('the model select lists the recommended model first, then the rest sorted, with light ones marked', () => {
  const opts = modelOptions(paidById('gemini-paid')!, ['gemini-9-flash-lite', 'gemini-9-pro', 'gemini-9-flash']);
  assert.deepEqual(opts, [
    { id: 'gemini-9-flash', light: false, recommended: true },
    { id: 'gemini-9-flash-lite', light: true, recommended: false },
    { id: 'gemini-9-pro', light: false, recommended: false },
  ]);
  assert.deepEqual(modelOptions(paidById('xai')!, []), []);
});
