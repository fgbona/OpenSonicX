import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ask,
  askedToSave,
  BUSY_WAIT_MS,
  BusyError,
  guardedRunner,
  KeyError,
  MAX_TOOL_FAILURES,
  post,
  QuotaError,
  requestTexts,
  ROUTE,
  ToolLoopError,
  type AiModel,
  type Converse,
  type ToneAgent,
} from '../lib/assistant.ts';
import { buildInstructions, chatTools, decodePreset, toneStyleLines, type ToneHost } from '@pocket-master/core';
import { FakePedal } from '../../../packages/core/test/fake-pedal.ts';
import { pocketMasterAgent } from '../lib/pocketAgent.ts';

const agent = pocketMasterAgent({} as ToneHost);
const now = new Date('2026-11-21T20:00:00Z');
const later = (min: number) => new Date(now.getTime() + min * 60_000);

/** Converse functions per model that answer or fail as scripted, recording who was asked. */
function models(script: Record<string, (() => string) | Error>) {
  const asked: string[] = [];
  const converse = Object.fromEntries(
    ROUTE.map((m) => [
      m,
      async () => {
        asked.push(m);
        const s = script[m];
        if (s instanceof Error) throw s;
        return s ? s() : `answer from ${m}`;
      },
    ]),
  ) as unknown as Record<AiModel, Converse>;
  return { asked, converse };
}

const base = { turns: [], message: 'hi', agent, onRequest: () => {}, now: () => now };

test('Groq answers first when it has a key, Gemini otherwise', async () => {
  const both = models({});
  const r = await ask({ ...base, keys: { groq: 'g', gemini: 'k' }, cooldown: {}, converse: both.converse });
  assert.deepEqual([r.model, r.reply], ['groq', 'answer from groq']);
  const onlyGemini = models({});
  assert.equal((await ask({ ...base, keys: { gemini: 'k' }, cooldown: {}, converse: onlyGemini.converse })).model, 'flash');
  assert.deepEqual(onlyGemini.asked, ['flash']);
});

test('a used-up quota hands the message to the next model and remembers until when', async () => {
  const m = models({ groq: new QuotaError(later(30)), flash: new QuotaError(later(600)) });
  const r = await ask({ ...base, keys: { groq: 'g', gemini: 'k' }, cooldown: {}, converse: m.converse });
  assert.equal(r.model, 'lite');
  assert.deepEqual(m.asked, ['groq', 'flash', 'lite']);
  assert.deepEqual(r.cooldown, { groq: later(30), flash: later(600) });
  // Next message: models still cooling down are skipped without a request.
  const next = models({});
  await ask({ ...base, keys: { groq: 'g', gemini: 'k' }, cooldown: r.cooldown, converse: next.converse });
  assert.deepEqual(next.asked, ['lite']);
});

test('when every model is used up, the error says when the first one comes back', async () => {
  const m = models({ groq: new QuotaError(later(30)), flash: new QuotaError(later(600)), lite: new QuotaError(later(5)) });
  const e = await ask({ ...base, keys: { groq: 'g', gemini: 'k' }, cooldown: {}, converse: m.converse }).catch((x) => x);
  assert.ok(e instanceof QuotaError);
  assert.equal(e.retryAt.getTime(), later(5).getTime());
});

test('a refused key skips that provider; other errors stop at once', async () => {
  const m = models({ groq: new KeyError('groq', 'bad key') });
  const r = await ask({ ...base, keys: { groq: 'g', gemini: 'k' }, cooldown: {}, converse: m.converse });
  assert.equal(r.model, 'flash');
  assert.deepEqual(r.badKeys, ['groq']);
  const onlyBad = await ask({ ...base, keys: { groq: 'g' }, cooldown: {}, converse: models({ groq: new KeyError('groq', 'bad') }).converse }).catch((x) => x);
  assert.ok(onlyBad instanceof KeyError);
  const broken = models({ groq: new Error('network down') });
  await assert.rejects(ask({ ...base, keys: { groq: 'g', gemini: 'k' }, cooldown: {}, converse: broken.converse }), /network down/);
  assert.deepEqual(broken.asked, ['groq']);
  await assert.rejects(ask({ ...base, keys: {}, cooldown: {}, converse: broken.converse }), /No AI key/);
});

test('a quota that runs out after the sound changed stops instead of repeating the request elsewhere', async () => {
  const asked: string[] = [];
  const converse = {
    groq: async (o: { onStep?: (t: string, ok: boolean, text: string) => void }) => {
      asked.push('groq');
      o.onStep?.('edit_preset', true, 'ok');
      throw new QuotaError(later(30));
    },
    flash: async () => {
      asked.push('flash');
      return 'from flash';
    },
    lite: async () => {
      asked.push('lite');
      return 'from lite';
    },
  } as unknown as Record<AiModel, Converse>;
  const seen: unknown[] = [];
  const e = await ask({ ...base, keys: { groq: 'g', gemini: 'k' }, cooldown: {}, converse, onCooldown: (c) => seen.push(c) }).catch((x) => x);
  assert.ok(e instanceof QuotaError);
  assert.equal(e.partial, true);
  assert.equal(e.model, 'groq');
  assert.deepEqual(asked, ['groq'], 'Gemini is not asked to do it again');
  assert.deepEqual(seen, [{ groq: later(30) }], 'the pause is reported as soon as it is known');
});

test('a read-only step before the quota ran out still hands the message on', async () => {
  const converse = {
    groq: async (o: { onStep?: (t: string, ok: boolean, text: string) => void }) => {
      o.onStep?.('get_preset', true, 'P08');
      o.onStep?.('edit_preset', false, 'Error');
      throw new QuotaError(later(30));
    },
    flash: async () => 'from flash',
    lite: async () => 'from lite',
  } as unknown as Record<AiModel, Converse>;
  assert.equal((await ask({ ...base, keys: { groq: 'g', gemini: 'k' }, cooldown: {}, converse })).model, 'flash');
});

test('a busy model hands the message on; when all are busy or used up, the error says busy', async () => {
  const m = models({ flash: new BusyError(later(0.5)) });
  const r = await ask({ ...base, keys: { gemini: 'k' }, cooldown: {}, converse: m.converse });
  assert.equal(r.model, 'lite');
  const all = models({ groq: new QuotaError(later(30)), flash: new BusyError(later(0.5)), lite: new BusyError(later(0.5)) });
  const e = await ask({ ...base, keys: { groq: 'g', gemini: 'k' }, cooldown: {}, converse: all.converse }).catch((x) => x);
  assert.ok(e instanceof BusyError);
  assert.equal(e.retryAt.getTime(), later(0.5).getTime());
});

test('a model request that never answers gives up and counts as busy', async () => {
  const hanging = ((_url: string, init: RequestInit) =>
    new Promise((_, reject) => {
      init.signal!.addEventListener('abort', () => reject(init.signal!.reason));
    })) as unknown as typeof fetch;
  const e = await post(hanging, 'https://example.test', { method: 'POST' }, () => now, 20).catch((x) => x);
  assert.ok(e instanceof BusyError);
  assert.equal(e.retryAt.getTime(), now.getTime() + BUSY_WAIT_MS);
});

test('a model that gets busy after the sound changed stops and says the request is half done', async () => {
  const m = models({ flash: new BusyError(later(0.5)) });
  const acting: Converse = async (o) => {
    o.onStep?.('edit_preset', true, 'ok');
    throw new BusyError(later(0.5));
  };
  const e = await ask({ ...base, keys: { gemini: 'k' }, cooldown: {}, converse: { ...m.converse, flash: acting } }).catch((x) => x);
  assert.ok(e instanceof BusyError);
  assert.equal(e.partial, true);
  assert.equal(e.model, 'flash');
});

test('a request to save names a user slot, in Portuguese or English; otherwise none', () => {
  assert.equal(askedToSave('timbre do black album do metallica e salve no p47'), 46);
  assert.equal(askedToSave('salve no preset 44 o timbre de base do dream theater'), 43);
  assert.equal(askedToSave('grave no 38 o clean do Queensrÿche'), 37);
  assert.equal(askedToSave('save it to P45, please'), 44);
  assert.equal(askedToSave('store this in slot 9'), 8);
  assert.equal(askedToSave('o preset 40 está grave demais'), null, 'no save verb');
  assert.equal(askedToSave('salve no preset 51'), null, 'not a user slot');
  assert.equal(askedToSave('salve isso'), null, 'no slot');
});

test('a route with a paid provider tries it before the free models', async () => {
  const m = models({});
  const converse = { ...m.converse, openai: async () => 'answer from openai' } as Record<AiModel, Converse>;
  const r = await ask({ ...base, keys: { openai: 'k', groq: 'g' }, cooldown: {}, converse, route: ['openai', ...ROUTE] });
  assert.deepEqual([r.model, r.reply], ['openai', 'answer from openai']);
});

test('the Pocket Master and Smart Box instructions carry the shared style rules', () => {
  for (const pedal of ['pocket-master', 'smart-box'] as const) {
    const preset = decodePreset(new FakePedal({ smartBox: pedal === 'smart-box' }).editBuffer, pedal);
    const own = pocketMasterAgent({ snapshot: () => ({ preset }) } as unknown as ToneHost);
    for (const thorough of [false, true]) {
      const text = own.instructions(thorough);
      // The agent's instructions are the ones built for the pedal the preset comes from and the tools it offers.
      assert.equal(
        text,
        buildInstructions(
          pedal,
          chatTools(pedal).map((t) => t.name),
          thorough ? 'full' : 'compact',
        ),
        pedal,
      );
      for (const line of toneStyleLines(pedal)) assert.ok(text.includes(line), `${pedal}: ${line}`);
      assert.match(text, /pickup names as written/);
      assert.match(text, /Into an amp's FX return \(the state says so\): keep the IR block off/);
    }
  }
});

test('ordinary sentences with numbers after a save are not slots; real slot requests still are', () => {
  assert.equal(askedToSave('salva e aumenta o volume em 5'), null);
  assert.equal(askedToSave('salva, depois sobe o delay para 30'), null);
  assert.equal(askedToSave('save it and raise the gain to 7'), null);
  assert.equal(askedToSave('salve isso no 12'), 11);
  assert.equal(askedToSave('salva e aumenta o volume, no p05'), 4, 'an explicit P05 counts anywhere');
  assert.equal(askedToSave('save to slot 3 and add more gain'), 2);
});

/** An agent whose runner answers with the scripted results in order. */
function scriptedAgent(results: { ok: boolean; text: string }[], seen: boolean[] = []): ToneAgent {
  return {
    tools: [],
    acts: new Set(),
    instructions: () => '',
    catalog: () => 'CATALOG',
    state: () => 'STATE',
    modelsHint: 'HINT.',
    runner: (brief) => {
      seen.push(brief ?? false);
      return async () => results.shift() ?? { ok: true, text: 'ok' };
    },
    watch: () => () => [],
    offerSave: () => null,
  };
}

test('the guard lets a model fix one error and trip on another, and stops a resend of the same failure or a third failure', async () => {
  const fail = (text: string) => ({ ok: false, text: `Error: ${text}` });
  const differing = guardedRunner(scriptedAgent([fail('No AMP model "X"'), fail('Gain must be 0..100, got 120'), { ok: true, text: 'done' }]));
  assert.equal((await differing('edit_preset', {})).ok, false);
  assert.equal((await differing('edit_preset', {})).ok, false, 'another error: the model gets its try');
  assert.equal((await differing('edit_preset', {})).ok, true);

  const same = guardedRunner(scriptedAgent([fail('No AMP model "X"'), fail('No AMP model "X"')]));
  await same('edit_preset', {});
  await assert.rejects(same('edit_preset', {}), (e: unknown) => e instanceof ToolLoopError && e.tool === 'edit_preset' && e.reason === 'No AMP model "X"');

  assert.equal(MAX_TOOL_FAILURES, 3);
  const many = guardedRunner(scriptedAgent([fail('a'), fail('b'), fail('c')]));
  await many('edit_preset', {});
  await many('list_models', {});
  await assert.rejects(many('build_tone', {}), ToolLoopError);

  const seen: boolean[] = [];
  guardedRunner(scriptedAgent([], seen), true);
  guardedRunner(scriptedAgent([], seen));
  assert.deepEqual(seen, [true, false], 'free plans get the brief tool texts');
});

test('the first message carries catalog, state and request; on a lean provider the later requests of it drop only the catalog', () => {
  const agent = scriptedAgent([]);
  const lean = requestTexts({ agent, turns: [], message: 'hi', language: 'English', lean: true });
  assert.equal(lean.first, 'CATALOG\n\nSTATE\n\nRequest: hi\n\nAnswer in English.');
  assert.equal(lean.later, 'STATE\n\nRequest: hi\n\nAnswer in English.');
  const paid = requestTexts({ agent, turns: [], message: 'hi', language: 'English' });
  assert.equal(paid.first, lean.first);
  assert.equal(paid.later, null, 'nothing leaves: the request prefix stays as sent');
  assert.deepEqual([paid.head, paid.asked], ['CATALOG', 'STATE\n\nRequest: hi\n\nAnswer in English.'], 'the stable part and the changing one, for a provider that caches by block');
});

test("follow-up messages: a lean provider gets the pedal's own hint to look models up, the others the catalog again; then the state", () => {
  const agent = scriptedAgent([]);
  const turns = [{ role: 'user' as const, text: 'hi' }];
  const lean = requestTexts({ agent, turns, message: 'more gain', lean: true });
  assert.equal(lean.first, 'HINT.\n\nSTATE\n\nRequest: more gain');
  assert.equal(lean.later, null, 'the hint stays on every request');
  const paid = requestTexts({ agent, turns, message: 'more gain' });
  assert.equal(paid.first, 'CATALOG\n\nSTATE\n\nRequest: more gain');
  assert.equal(paid.later, null);
});

test('the Pocket Master and Smart Box hint keeps their list_models syntax', () => {
  assert.equal(agent.modelsHint, 'Model names are not repeated after the first message: before changing models, call list_models once with all their blocks (e.g. "AMP, DRV").');
});

test('the state is read when the request is built: a rig changed mid-chat reaches the next message', () => {
  let rig: 'full' | 'amp-return' = 'full';
  const preset = decodePreset(new FakePedal({ smartBox: true }).editBuffer, 'smart-box');
  const host = {
    snapshot: () => ({ index: 8, name: 'TEST', preset, slots: { irNames: ['My IR', null, null, null, null], profileNames: ['My Amp', null, null, null, null] }, modified: false, names: [] }),
    rig: () => rig,
  } as unknown as ToneHost;
  const pedal = pocketMasterAgent(host);
  const first = requestTexts({ agent: pedal, turns: [], message: 'a tone', lean: true });
  assert.doesNotMatch(first.first, /How the person plays/);
  assert.match(first.first, /AMP models:\n[\s\S]*\n\nLoaded preset:\nP09 "TEST"[\s\S]*\n\nRequest: a tone$/, 'catalog, then state, then the request');
  for (const text of [first.first, first.later!]) {
    assert.match(text, /Your captured profiles \(AMP models\):\n- My Amp \(profile 1\)/);
    assert.match(text, /Your IRs \(IR models\):\n- My IR \(User IR 1\)/);
  }
  assert.doesNotMatch(first.later!, /AMP models:\n/, 'the catalog goes once');

  rig = 'amp-return';
  const turns = [{ role: 'user' as const, text: 'a tone' }];
  assert.match(requestTexts({ agent: pedal, turns, message: 'more gain', lean: true }).first, /^Model names are not repeated[^\n]*\n\nHow the person plays: into a real amp's FX return/);
  assert.match(
    requestTexts({ agent: pedal, turns, message: 'more gain' }).first,
    /\nAMP models:\n[\s\S]*\n\nHow the person plays: into a real amp's FX return[\s\S]*\n\nRequest: more gain$/,
    'a paid follow-up: the catalog, then the state',
  );
  rig = 'full';
  assert.doesNotMatch(pedal.state(), /How the person plays/);
});
