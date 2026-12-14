import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodePreset, applyEdit, type Edit, type Preset, type ToneHost } from '@pocket-master/core';
import { pocketMasterAgent } from '../lib/pocketAgent.ts';
import { realP08 } from '../../../packages/core/test/fake-pedal.ts';
import { converseGroq } from '../lib/groq.ts';
import { converseChat, listModels } from '../lib/openai-compat.ts';
import { converseClaude } from '../lib/anthropic.ts';
import { converseGeminiModel } from '../lib/gemini.ts';
import { chatModels, converseWith, paidById, pickModel } from '../lib/providers.ts';
import { ask, BusyError, CutOffError, errorClass, KeyError, QuotaError, StepLimitError, type ConverseOptions } from '../lib/assistant.ts';

const KEY = 'fake-key-unit-0000';
const SLOTS = { irNames: [null, null, null, null, null], profileNames: [null, null, null, null, null] };
const NOW = new Date('2026-12-01T10:00:00Z');

function host(): ToneHost {
  let preset: Preset = decodePreset(realP08());
  return {
    snapshot: () => ({ index: 7, name: 'IRON-RHY', preset, slots: SLOTS, modified: false, names: [] }),
    applyEdits: async (e: Edit[]) => {
      preset = e.reduce(applyEdit, preset);
    },
    undo: async () => false,
    revert: async () => undefined,
    selectPreset: async () => true,
    proposeSave: async () => 'saved',
  };
}

function scripted(...replies: { status?: number; body: unknown }[]) {
  const requests: { body: Record<string, unknown> }[] = [];
  const fetchFn = (async (_url: string, init: RequestInit) => {
    requests.push({ body: init.body ? JSON.parse(String(init.body)) : {} });
    const r = replies.shift();
    if (!r) throw new Error('no more scripted replies');
    return new Response(JSON.stringify(r.body), { status: r.status ?? 200 });
  }) as unknown as typeof fetch;
  return { fetchFn, requests };
}

const opts = (fetchFn: typeof fetch) => ({ key: KEY, model: 'groq' as const, turns: [], message: 'x', agent: pocketMasterAgent(host()), fetchFn, onRequest: () => {}, now: () => NOW });
const chat = (extra?: Record<string, unknown>) => ({ provider: 'openai' as const, name: 'OpenAI', api: 'https://x.test/v1', model: 'm', extra });

test('Groq 413 "Request too large" and rate_limit_exceeded fall through as busy, not a generic error', async () => {
  const big = { status: 413, body: { error: { message: 'Request too large for model on tokens per minute (TPM)', code: 'rate_limit_exceeded' } } };
  const e = await converseGroq(opts(scripted(big).fetchFn)).catch((x) => x);
  assert.ok(e instanceof BusyError);
  const tpm = { status: 400, body: { error: { message: 'Limit 8000 tokens per minute', code: 'rate_limit_exceeded' } } };
  assert.ok((await converseGroq(opts(scripted(tpm).fetchFn)).catch((x) => x)) instanceof BusyError);
});

test('500, 502 and 504 are busy in every adapter, 503 still too', async () => {
  for (const status of [500, 502, 503, 504]) {
    const r = { status, body: { error: { message: 'boom' } } };
    assert.ok((await converseChat(chat(), opts(scripted(r).fetchFn)).catch((x) => x)) instanceof BusyError, `openai ${status}`);
    assert.ok((await converseClaude('m', opts(scripted(r).fetchFn)).catch((x) => x)) instanceof BusyError, `claude ${status}`);
    assert.ok((await converseGeminiModel('m', opts(scripted(r).fetchFn)).catch((x) => x)) instanceof BusyError, `gemini ${status}`);
  }
});

test('an answer cut at the length cap with no text raises CutOffError (busy), never "…"', async () => {
  const openai = { body: { choices: [{ finish_reason: 'length', message: { role: 'assistant', content: '' } }] } };
  const e = await converseChat(chat(), opts(scripted(openai).fetchFn)).catch((x) => x);
  assert.ok(e instanceof CutOffError && e instanceof BusyError);
  const partial = { body: { choices: [{ finish_reason: 'length', message: { role: 'assistant', content: 'Half an ans' } }] } };
  assert.ok((await converseChat(chat(), opts(scripted(partial).fetchFn)).catch((x) => x)) instanceof CutOffError);
  const claude = { body: { stop_reason: 'max_tokens', content: [{ type: 'thinking' }] } };
  assert.ok((await converseClaude('m', opts(scripted(claude).fetchFn)).catch((x) => x)) instanceof CutOffError);
  const gemini = { body: { status: 'completed', steps: [{ type: 'thought' }] } };
  assert.ok((await converseGeminiModel('m', opts(scripted(gemini).fetchFn)).catch((x) => x)) instanceof CutOffError);
  const fine = { body: { choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: 'Done.' } }] } };
  assert.equal(await converseChat(chat(), opts(scripted(fine).fetchFn)), 'Done.');
});

test('reasoning_effort goes to gpt-oss only, on Groq and Cerebras', async () => {
  const fine = () => ({ body: { choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: 'ok' } }] } });
  const free = scripted(fine());
  await converseGroq(opts(free.fetchFn));
  assert.equal(free.requests[0]!.body.reasoning_effort, 'medium');
  const groq = paidById('groq-paid')!;
  const oss = scripted(fine());
  await converseWith(groq, 'openai/gpt-oss-120b')(opts(oss.fetchFn));
  assert.equal(oss.requests[0]!.body.reasoning_effort, 'medium');
  const llama = scripted(fine());
  await converseWith(groq, 'llama-3.3-70b-versatile')(opts(llama.fetchFn));
  assert.equal('reasoning_effort' in llama.requests[0]!.body, false);
  const openai = scripted(fine());
  await converseWith(paidById('openai')!, 'gpt-5-mini')(opts(openai.fetchFn));
  assert.equal('reasoning_effort' in openai.requests[0]!.body, false);
  const cerebras = paidById('cerebras')!;
  const cerebrasOss = scripted(fine());
  await converseWith(cerebras, 'gpt-oss-120b')(opts(cerebrasOss.fetchFn));
  assert.equal(cerebrasOss.requests[0]!.body.reasoning_effort, 'medium');
  // Cerebras' other models take other values (Qwen: none/low/medium/high, GLM: low/high/max): left at their default.
  const qwen = scripted(fine());
  await converseWith(cerebras, 'qwen-3.8-27b')(opts(qwen.fetchFn));
  assert.equal('reasoning_effort' in qwen.requests[0]!.body, false);
});

test('the model picker drops non-chat and no-tool models', () => {
  const bad = [
    'allam-2-7b',
    'canopylabs/orpheus-v1-english',
    'canopylabs/orpheus-arabic-saudi',
    'gemini-2.5-computer-use-preview-10-2025',
    'gemini-robotics-er-1.5-preview',
    'gemini-2.5-flash-image',
    'gemini-nano-banana-pro',
    'groq/compound',
    'groq/compound-mini',
    'gemma-3-27b-it',
    'gemini-2.5-flash-native-audio-dialog',
    'gemini-live-2.5-flash',
    'gpt-4o-mini-tts',
    'whisper-large-v3',
    'text-embedding-3-small',
    'imagen-4.0-generate',
    'veo-3.0-generate',
    'sora-2',
    'voxtral-small-latest',
    'learnlm-2.0-flash',
    'o3-deep-research',
    'gpt-5-codex',
    'gpt-5-pro',
    'davinci-002',
    'babbage-002',
    'gpt-3.5-turbo-instruct',
    'omni-moderation-latest',
  ];
  const good = ['gpt-5-mini', 'gemini-2.5-flash', 'gemini-2.5-pro', 'openai/gpt-oss-120b', 'llama-3.3-70b-versatile', 'claude-haiku-4-5'];
  assert.deepEqual(chatModels([...bad, ...good]), [...good].sort());
});

test('OpenRouter models without "tools" in supported_parameters are left out', async () => {
  const body = { data: [{ id: 'a/with', supported_parameters: ['tools', 'temperature'] }, { id: 'b/without', supported_parameters: ['temperature'] }, { id: 'c/plain' }] };
  const ids = await listModels('https://x.test/v1', KEY, scripted({ body }).fetchFn);
  assert.deepEqual(ids, ['a/with', 'c/plain']);
});

test('Gemini Flash is the default, a stable one before a preview', () => {
  const gemini = paidById('gemini-paid')!;
  assert.equal(pickModel(gemini, ['gemini-2.5-pro', 'gemini-2.5-flash', 'gemini-2.5-flash-lite']), 'gemini-2.5-flash');
  assert.equal(pickModel(gemini, ['gemini-2.5-pro', 'gemini-3-flash-preview', 'gemini-2.5-flash']), 'gemini-2.5-flash');
  assert.equal(pickModel(gemini, ['gemini-2.5-flash', 'gemini-3.5-flash', 'gemini-3-flash-preview']), 'gemini-3.5-flash', 'the newest stable one');
});

test('Gemini thought tokens are counted as output for the cost', async () => {
  const usage: [number, number][] = [];
  const reply = {
    body: { status: 'completed', usage: { total_input_tokens: 100, total_output_tokens: 20, total_thought_tokens: 300 }, steps: [{ type: 'model_output', content: [{ type: 'text', text: 'hi' }] }] },
  };
  await converseGeminiModel('m', { ...opts(scripted(reply).fetchFn), onUsage: (i: number, o: number) => usage.push([i, o]) });
  assert.deepEqual(usage, [[100, 320]]);
});

test('errorClass never carries the provider text', () => {
  const secret = new Error('Incorrect API key provided: sk-proj-****abcd');
  assert.equal(errorClass(secret), 'provider error');
  assert.ok(!errorClass(secret).includes('sk-'));
  assert.equal(errorClass(new CutOffError(NOW)), 'answer cut off');
  assert.equal(errorClass(new BusyError(NOW)), 'model busy');
  assert.equal(errorClass(new QuotaError(NOW)), 'quota used up');
  assert.equal(errorClass(new KeyError('groq', 'bad key gsk_****1234')), 'key rejected');
  assert.equal(errorClass(new StepLimitError()), 'too many steps');
});

test('ask() falls through on CutOffError and preserves CutOffError unless a partial write already ran', async () => {
  const later = new Date(NOW.getTime() + 30_000);
  const agent = pocketMasterAgent(host());
  const base = { keys: { groq: KEY, gemini: KEY }, cooldown: {}, turns: [], message: 'x', agent, onRequest: () => {}, now: () => NOW };

  // 1. Fallthrough: first model throws CutOffError, second returns an answer.
  const ok = await ask({
    ...base,
    route: ['groq', 'flash'],
    converse: {
      groq: async () => {
        throw new CutOffError(later);
      },
      flash: async () => 'Second worked.',
    },
  });
  assert.deepEqual([ok.model, ok.reply], ['flash', 'Second worked.']);

  // 2. Single model throws CutOffError: rejects with CutOffError.
  const single = await ask({
    ...base,
    keys: { groq: KEY },
    route: ['groq'],
    converse: {
      groq: async () => {
        throw new CutOffError(later);
      },
    },
  }).catch((e) => e);
  assert.ok(single instanceof CutOffError);

  // 3. First throws CutOffError, second throws BusyError: rejects with CutOffError.
  const mixed = await ask({
    ...base,
    route: ['groq', 'flash'],
    converse: {
      groq: async () => {
        throw new CutOffError(later);
      },
      flash: async () => {
        throw new BusyError(later);
      },
    },
  }).catch((e) => e);
  assert.ok(mixed instanceof CutOffError);

  // 4. Partial write: CutOffError after an acting step stops immediately with BusyError(partial).
  let secondCalled = false;
  const partial = await ask({
    ...base,
    route: ['groq', 'flash'],
    converse: {
      groq: async (o: ConverseOptions) => {
        o.onStep?.('edit_preset', true, 'ok');
        throw new CutOffError(later);
      },
      flash: async () => {
        secondCalled = true;
        return 'should not run';
      },
    },
  }).catch((e) => e);
  assert.equal(secondCalled, false);
  assert.ok(partial instanceof BusyError);
  assert.equal(partial.partial, true);
  assert.equal(partial.model, 'groq');
});

test('paid light and standard models get the same full request and reasoning on', async () => {
  const gem = { body: { status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'text', text: 'ok' }] }] } };
  const fine = () => ({ body: { choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: 'ok' } }] } });
  const systems: string[] = [];
  const heads: string[] = [];
  for (const model of ['gemini-9-flash', 'gemini-9-flash-lite']) {
    const g = scripted(gem);
    await converseWith(paidById('gemini-paid')!, model)(opts(g.fetchFn));
    assert.deepEqual(g.requests[0]!.body.generation_config, { thinking_level: 'medium' }, model);
    systems.push(String(g.requests[0]!.body.system_instruction));
    heads.push(JSON.stringify(g.requests[0]!.body.input));
  }
  assert.equal(systems[0], systems[1]);
  assert.equal(heads[0], heads[1]);
  for (const model of ['gpt-oss-120b', 'gpt-oss-20b']) {
    const o = scripted(fine());
    await converseWith(paidById('cerebras')!, model)(opts(o.fetchFn));
    assert.equal(o.requests[0]!.body.reasoning_effort, 'medium', model);
  }
});
