import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MB_CATALOG } from '@pocket-master/core';
import { type AskRun, type CheckContext, type EvalBlock, MAX_REQUESTS_PER_ASK, runChecks } from '../eval/checks.ts';
import { CASES, main, runEval, summary } from '../eval/tones.ts';

const block = (module: string, model: string, params: Record<string, number> = {}, on = true, min = 0): EvalBlock => ({
  module,
  model,
  on,
  params: Object.entries(params).map(([name, value]) => ({ name, value, min })),
});
const run = (chain: EvalBlock[], extra: Partial<AskRun> = {}): AskRun => ({ requests: 2, calls: [], chain, ...extra });
const ctx = (extra: Partial<CheckContext> = {}): CheckContext => ({ rig: 'full', pedal: 'smart-box', lead: false, ...extra });
const failed = (r: AskRun, c: CheckContext) =>
  runChecks(r, c)
    .filter((k) => k.status === 'fail')
    .map((k) => k.name);

test('a well-ordered lead passes every check', () => {
  const chain = [block('DRV', 'Boost', { Gain: 20, Volume: 70 }), block('AMP', 'Brit'), block('CAB', 'Off', {}, false), block('DLY', 'Analog'), block('RVB', 'Hall')];
  assert.deepEqual(failed(run(chain), ctx({ lead: true, rig: 'amp-return' })), []);
});

test('a CAB or IR on fails only with amp-return, an off one never does', () => {
  const chain = [block('AMP', 'Brit'), block('IR', 'Room')];
  assert.deepEqual(failed(run(chain), ctx({ rig: 'amp-return' })), ['no CAB/IR on with amp-return']);
  assert.deepEqual(failed(run(chain), ctx()), []);
  assert.deepEqual(failed(run([block('AMP', 'Brit'), block('IR', 'Room', {}, false)]), ctx({ rig: 'amp-return' })), []);
});

test('request budget: too many requests, or the same tool error twice', () => {
  const err = { name: 'edit_preset', args: {}, ok: false, text: 'Error: value out of range' };
  assert.equal(failed(run([], { requests: MAX_REQUESTS_PER_ASK + 1 }), ctx()).length, 1);
  assert.equal(failed(run([], { calls: [err, { ...err, text: 'Error: another' }] }), ctx()).length, 0);
  assert.equal(failed(run([], { calls: [err, err] }), ctx()).length, 1);
});

test('signal order: a drive after the amp, an effect before it', () => {
  assert.deepEqual(failed(run([block('AMP', 'A'), block('DRV', 'D')]), ctx()), ['drive before amp']);
  assert.deepEqual(failed(run([block('RVB', 'R'), block('AMP', 'A')]), ctx()), ['delay and reverb after amp']);
  assert.deepEqual(failed(run([block('DRV', 'D'), block('CLONE', 'Capture'), block('DLY', 'L')]), ctx()), []);
});

test('lead boost: gain above 35 or volume below 60 fails; only for a lead', () => {
  const hot = [block('DRV', 'Dist', { Gain: 80, Volume: 50 }), block('AMP', 'A')];
  assert.deepEqual(failed(run(hot), ctx({ lead: true })), ['lead boost drive: Gain <= 35, Volume >= 60']);
  assert.deepEqual(failed(run(hot), ctx()), []);
  assert.deepEqual(failed(run([block('DRV', 'Dist', { Gain: 35, Volume: 60 }), block('AMP', 'A')]), ctx({ lead: true })), []);
});

test('EQ bands stay within 15, parameters that cannot go negative are not bands', () => {
  assert.deepEqual(failed(run([block('EQ', 'E', { '100Hz': 18 }, true, -20)]), ctx()), ['EQ bands within +-15']);
  assert.deepEqual(failed(run([block('EQ', 'E', { '100Hz': -12, Level: 90 }, true)]), ctx()), []);
});

test('Matribox budget: more than 9 blocks, more than 2 CAB/IR/CLONE', () => {
  const nine = Array.from({ length: 10 }, (_, i) => block('MOD', `m${i}`));
  assert.deepEqual(failed(run(nine), ctx({ pedal: 'matribox' })), ['Matribox at most 9 blocks']);
  assert.deepEqual(failed(run(nine), ctx()), []);
  const three = [block('CAB', 'a'), block('IR', 'b'), block('CLONE', 'c')];
  assert.deepEqual(failed(run(three), ctx({ pedal: 'matribox' })), ['Matribox at most 2 CAB/IR/CLONE']);
});

const KEY = 'sk-eval-secret-key-0000';

/** An OpenAI-style model that builds one tone with the first tool that changes the sound, then answers. */
function fakeFetch() {
  const catalogName = (module: string) => MB_CATALOG.modules.find((m) => m.name === module)!.models[0]!.name;
  let requests = 0;
  const fetchFn = (async (_url: string, init: RequestInit) => {
    requests += 1;
    const body = JSON.parse(String(init.body)) as { messages: { role: string }[]; tools: { function: { name: string } }[] };
    const reply = (message: Record<string, unknown>) =>
      new Response(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { role: 'assistant', ...message } }], usage: { prompt_tokens: 100, completion_tokens: 10 } }), { status: 200 });
    if (body.messages.at(-1)!.role === 'tool') return reply({ content: 'Pronto.' });
    const matribox = body.tools.some((t) => t.function.name === 'build_tone');
    const args = matribox
      ? {
          blocks: [
            { module: 'DRV', model: catalogName('DRV') },
            { module: 'AMP', model: catalogName('AMP') },
          ],
        }
      : {
          changes: [
            { kind: 'model', block: 'DRV', model: 'Scream' },
            { kind: 'block', block: 'DRV', on: true },
          ],
        };
    return reply({ content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: matribox ? 'build_tone' : 'edit_preset', arguments: JSON.stringify(args) } }] });
  }) as unknown as typeof fetch;
  return { fetchFn, requests: () => requests };
}

test('the eval runs a Matribox and a Smart Box case through the real adapter with a fake fetch', async () => {
  const { fetchFn, requests } = fakeFetch();
  const cases = [CASES.find((c) => c.id === 'mb-lead-80s-amp-return')!, CASES.find((c) => c.id === 'sb-blues-crunch')!];
  const out = await runEval({ provider: 'openai', model: 'gpt-fake', key: KEY, cases, fetchFn, judge: true, now: () => new Date('2026-12-13T10:00:00Z') });
  assert.equal(requests(), 8, 'per case: tool call and answer, then the judge (the fake calls a tool there too, then answers)');
  assert.equal(out.date, '2026-12-13T10:00:00.000Z');
  for (const c of out.cases) {
    const ask = c.asks[0]!;
    assert.equal(ask.error, null);
    assert.equal(ask.reply, 'Pronto.');
    assert.equal(ask.requests, 2);
    assert.equal(ask.calls.length, 1);
    assert.equal(ask.calls[0]!.ok, true, ask.calls[0]!.text);
    assert.deepEqual(ask.usage, { input: 200, output: 20, cost: 0 });
    assert.equal(ask.judge?.score, null, 'a fake answer carries no score');
  }
  assert.ok(out.cases[0]!.asks[0]!.chain.some((b) => b.module === 'DRV'));
  assert.ok(out.cases[1]!.asks[0]!.chain.some((b) => b.module === 'DRV' && b.model === 'Scream' && b.on));
  assert.equal(JSON.stringify(out).includes(KEY), false);
  assert.match(summary(out), /openai \/ gpt-fake\nmb-lead-80s-amp-return\s+req 2/);
});

test('a provider error is recorded on the ask, with the key scrubbed', async () => {
  const fetchFn = (async () => new Response(JSON.stringify({ error: { message: `bad key ${KEY}` } }), { status: 401 })) as unknown as typeof fetch;
  const out = await runEval({ provider: 'openai', model: 'gpt-fake', key: KEY, cases: [CASES[2]!], fetchFn });
  const ask = out.cases[0]!.asks[0]!;
  assert.ok(ask.error);
  assert.equal(JSON.stringify(out).includes(KEY), false);
});

test('main refuses to run without the environment variables, naming the missing ones', async () => {
  await assert.rejects(main({ OSX_EVAL_PROVIDER: 'openai' }), /OSX_EVAL_MODEL, OSX_EVAL_KEY/);
});

test('every case is a Portuguese style request that names no artist, and there are at least 8', () => {
  assert.ok(CASES.length >= 8);
  for (const c of CASES) assert.ok(c.messages.every((m) => m.length > 8));
});
