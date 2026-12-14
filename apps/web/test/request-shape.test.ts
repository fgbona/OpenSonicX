import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyEdit, chatTools, decodePreset, MB_CATALOG, matriboxLink, parseMbPreset, type Edit, type MbPreset, type Preset, type ToneHost } from '@pocket-master/core';
import { FakePedal } from '../../../packages/core/test/fake-pedal.ts';
import { FakeMatribox } from '../../../packages/core/test/fake-matribox.ts';
import { pocketMasterAgent } from '../lib/pocketAgent.ts';
import { MB_CHAT_TOOLS, matriboxAgent, type MbAgentHost } from '../lib/matriboxAgent.ts';
import { converseGemini } from '../lib/gemini.ts';
import { converseGroq } from '../lib/groq.ts';
import { converseWith, paidById } from '../lib/providers.ts';
import type { Converse, ToneAgent, Turn } from '../lib/assistant.ts';

/**
 * The shape of every request a tone flow sends, for the three pedals, both rigs and the providers
 * (PLANO.md task 0.1). A fake fetch records each request body of a flow whose model asks for
 * list_models, then changes the sound, then answers. The assertions describe the TARGET behaviour:
 * the ones that fail today carry `todo: 'PLANO 1.x'` (the task that fixes them) so CI stays green;
 * remove the todo in that task. Each request's size is logged as the baseline for the prompt work.
 */

type Pedal = 'pocket-master' | 'smart-box' | 'matribox';
type Rig = 'full' | 'amp-return';
type Dialect = 'openai' | 'anthropic' | 'gemini';
interface Provider {
  readonly name: string;
  readonly dialect: Dialect;
  /** Paid providers keep the conversation as is: the request prefix must not change inside a message. The free ones are lean: the catalog goes once. */
  readonly paid: boolean;
  readonly converse: Converse;
}

const PROVIDERS: readonly Provider[] = [
  { name: 'gemini-paid', dialect: 'gemini', paid: true, converse: converseWith(paidById('gemini-paid')!, 'gemini-test-flash') },
  { name: 'groq-paid', dialect: 'openai', paid: true, converse: converseWith(paidById('groq-paid')!, 'openai/gpt-oss-120b') },
  { name: 'anthropic', dialect: 'anthropic', paid: true, converse: converseWith(paidById('anthropic')!, 'claude-test-haiku') },
  { name: 'groq-free', dialect: 'openai', paid: false, converse: converseGroq },
  { name: 'gemini-free', dialect: 'gemini', paid: false, converse: converseGemini },
];

// Names the person gave their own captures and IRs: they must reach the model on every request.
const CLONE_MARK = 'Marker Clone Beta';
const IR_MARK = 'Marker IR Alpha';
const MARKS = [CLONE_MARK, IR_MARK];

function pocketHost(smartBox: boolean, rig: Rig): ToneHost {
  let preset: Preset = decodePreset(new FakePedal({ smartBox }).editBuffer, smartBox ? 'smart-box' : 'pocket-master');
  const slots = { irNames: [IR_MARK, null, null, null, null], profileNames: [CLONE_MARK, null, null, null, null] };
  return {
    snapshot: () => ({ index: 8, name: 'TEST', preset, slots, modified: false, names: [] }),
    applyEdits: async (list: Edit[]) => {
      preset = list.reduce(applyEdit, preset);
    },
    undo: async () => false,
    revert: async () => undefined,
    selectPreset: async () => true,
    proposeSave: async () => 'cancelled',
    rig: () => rig,
  };
}

const AMP_MODEL = MB_CATALOG.modules.find((m) => m.name === 'AMP')!.models[0]!.name;
const IR_MODEL = MB_CATALOG.modules.find((m) => m.name === 'IR')!.models.find((m) => (m.fxid & 0xff) === 3)!.name;

function matriboxHost(rig: Rig): MbAgentHost {
  const fake = new FakeMatribox();
  matriboxLink({ send: (b) => fake.send(b), listen: (r) => fake.listen(r ?? (() => undefined)) }, 1000);
  let preset: MbPreset = parseMbPreset(fake.editBuffer);
  return {
    snapshot: () => ({ current: 66, preset, catalog: MB_CATALOG }),
    apply: async (chain) => {
      preset = { ...preset, chain: chain.map((b, slot) => ({ ...b, slot })) };
      return preset;
    },
    assign: async () => preset,
    undo: async () => false,
    proposeSave: async () => 'cancelled',
    cloneNames: () => ['Clone 1', CLONE_MARK, ...Array.from({ length: 8 }, (_, i) => `Clone ${i + 3}`)],
    irNames: () => Array.from({ length: 20 }, (_, i) => (i === 3 ? IR_MARK : `User IR ${i + 1}`)),
    proposeClone: async () => 'cancelled',
    drums: async () => {
      throw new Error('no drums in this test');
    },
    rig: () => rig,
  };
}

type Step = { tool: string; args: unknown } | { text: string };

/** What the fake model does, request by request: look the models up, change the sound, answer. */
function stepsFor(pedal: Pedal, followUp: boolean): Step[] {
  if (pedal === 'matribox') {
    const act: Step = followUp
      ? { tool: 'edit_preset', args: { changes: [{ kind: 'block', block: '1', on: true }] } }
      : { tool: 'build_tone', args: { blocks: [{ module: 'AMP', model: AMP_MODEL }] } };
    return [{ tool: 'list_models', args: { models: [AMP_MODEL, IR_MODEL] } }, act, { text: 'Done.' }];
  }
  return [{ tool: 'list_models', args: { block: 'AMP' } }, { tool: 'edit_preset', args: { changes: [{ kind: 'block', block: 'AMP', on: true }] } }, { text: 'Done.' }];
}

/** One model answer in the dialect of the provider under test. */
function answer(dialect: Dialect, step: Step, n: number): Response {
  const id = `call_${n}`;
  const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  if ('text' in step) {
    if (dialect === 'openai') return json({ choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: step.text } }] });
    if (dialect === 'anthropic') return json({ content: [{ type: 'text', text: step.text }], stop_reason: 'end_turn' });
    return json({ status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'text', text: step.text }] }] });
  }
  if (dialect === 'openai')
    return json({
      choices: [
        { finish_reason: 'tool_calls', message: { role: 'assistant', content: null, tool_calls: [{ id, type: 'function', function: { name: step.tool, arguments: JSON.stringify(step.args) } }] } },
      ],
    });
  if (dialect === 'anthropic') return json({ content: [{ type: 'tool_use', id, name: step.tool, input: step.args }], stop_reason: 'tool_use' });
  return json({ status: 'completed', steps: [{ type: 'function_call', id, name: step.tool, arguments: step.args }] });
}

/** A request as sent: the raw body, and the parts that matter by dialect. */
interface Captured {
  readonly message: number; // 0: the first message, 1: the follow-up
  readonly body: string;
  readonly bytes: number;
  readonly system: string;
  readonly toolNames: readonly string[];
  /** System prompt plus the message that carries the request (the first of its turn), as sent. */
  readonly prefix: string;
}

// biome-ignore lint/suspicious/noExplicitAny: parsed request bodies of three different APIs
type Json = Record<string, any>;

function capture(dialect: Dialect, message: number, turnCount: number, body: string): Captured {
  const j = JSON.parse(body) as Json;
  if (dialect === 'openai') {
    return {
      message,
      body,
      bytes: Buffer.byteLength(body),
      system: j.messages[0].content,
      toolNames: j.tools.map((t: Json) => t.function.name),
      prefix: JSON.stringify([j.messages[0], j.messages[1 + turnCount]]),
    };
  }
  if (dialect === 'anthropic') {
    return {
      message,
      body,
      bytes: Buffer.byteLength(body),
      system: j.system.map((s: Json) => s.text).join('\n'),
      toolNames: j.tools.map((t: Json) => t.name),
      prefix: JSON.stringify([j.system, j.messages[turnCount]]),
    };
  }
  return {
    message,
    body,
    bytes: Buffer.byteLength(body),
    system: j.system_instruction,
    toolNames: j.tools.map((t: Json) => t.name),
    prefix: JSON.stringify([j.system_instruction, j.input[turnCount]]),
  };
}

interface Scenario {
  readonly pedal: Pedal;
  readonly rig: Rig;
  readonly provider: Provider;
  readonly name: string;
  readonly requests: readonly Captured[];
}

const TURNS: Turn[] = [
  { role: 'user', text: 'Van Halen rhythm tone' },
  { role: 'assistant', text: 'Done.' },
];

const agentFor = (pedal: Pedal, rig: Rig): ToneAgent => (pedal === 'matribox' ? matriboxAgent({ ...matriboxHost(rig) }) : pocketMasterAgent(pocketHost(pedal === 'smart-box', rig)));

async function flow(pedal: Pedal, rig: Rig, provider: Provider): Promise<Scenario> {
  const pedalAgent = agentFor(pedal, rig);
  let stateReads = 0;
  const agent: ToneAgent = {
    ...pedalAgent,
    state: () => {
      stateReads += 1;
      return pedalAgent.state();
    },
  };
  const requests: Captured[] = [];
  for (const [message, turns] of [
    [0, []],
    [1, TURNS],
  ] as const) {
    const steps = stepsFor(pedal, message === 1);
    let n = 0;
    const fetchFn = (async (_url: string, init: RequestInit) => {
      requests.push(capture(provider.dialect, message, turns.length, String(init.body)));
      const step = steps[n++];
      assert.ok(step, 'the fake model ran out of steps');
      return answer(provider.dialect, step, n);
    }) as unknown as typeof fetch;
    const reply = await provider.converse({
      key: 'fake-key-unit-0000',
      model: 'groq',
      turns,
      message: message === 0 ? 'Timbre do Van Halen' : 'mais gain',
      language: 'Portuguese',
      agent,
      fetchFn,
      onRequest: () => {},
    });
    assert.equal(reply, 'Done.');
    assert.equal(n, 3, 'a lookup, a change and the answer');
    assert.equal(stateReads, message + 1, 'the state is read once a message: its three requests say the same');
  }
  return { pedal, rig, provider, name: `${pedal} / ${rig} / ${provider.name}`, requests };
}

const PEDALS: readonly Pedal[] = ['pocket-master', 'smart-box', 'matribox'];
const RIGS: readonly Rig[] = ['full', 'amp-return'];
const scenarios: Promise<Scenario[]> = (async () => {
  const out: Scenario[] = [];
  for (const pedal of PEDALS) for (const rig of RIGS) for (const provider of PROVIDERS) out.push(await flow(pedal, rig, provider));
  return out;
})();

/** Words of the tool names the assistants can have, to find the ones instructions name that a request does not offer. */
const ALL_TOOLS = new Set([...chatTools('smart-box'), ...chatTools(), ...MB_CHAT_TOOLS].map((t) => t.name));
/** A rule on how long the answer is: "two to four short sentences", "one short sentence", "at most 3 lines". */
const LENGTH_RULE = /\b(?:one|two|three|four|five|\d+)(?:\s+(?:to|or|-)\s+(?:one|two|three|four|five|six|\d+))?\s+(?:short\s+)?(?:sentences?|paragraphs?|lines?)\b/gi;

type Assertion = 'A1' | 'A2' | 'A3' | 'A4' | 'A5' | 'A6';
/** The plan task that makes an assertion pass, per scenario; false: it passes today. */
function todo(a: Assertion, s: Scenario): string | false {
  switch (a) {
    case 'A1': // the state block is in every request (PLANO 1.2)
    case 'A2':
    case 'A3': // paid providers never rewrite what they sent (PLANO 1.4)
    case 'A4': // each pedal has its own follow-up hint (PLANO 1.3)
      return false;
    case 'A5':
      return s.pedal === 'matribox' ? 'PLANO 2.3' : false;
    case 'A6':
      return s.provider.paid ? 'PLANO 2.3' : false; // the free (lean) instructions already have one rule
  }
}

async function each(t: import('node:test').TestContext, a: Assertion, pick: (s: Scenario) => boolean, check: (s: Scenario) => void) {
  for (const s of (await scenarios).filter(pick)) {
    const reason = process.env.REQUEST_SHAPE_STRICT ? false : todo(a, s); // REQUEST_SHAPE_STRICT=1 runs the todo ones as real tests
    await t.test(s.name, reason ? { todo: reason } : {}, () => check(s));
  }
}

test('baseline: the size of every request of a tone flow', async (t) => {
  const rows = ['pedal / rig / provider: message.request bytes'];
  for (const s of await scenarios) {
    const per = new Map<number, number>();
    const sizes = s.requests.map((r) => {
      const i = per.get(r.message) ?? 0;
      per.set(r.message, i + 1);
      return `${r.message}.${i}=${r.bytes}`;
    });
    rows.push(`${s.name}: ${sizes.join(' ')}`);
    assert.ok(s.requests.every((r) => r.bytes > 0));
  }
  t.diagnostic(`request bytes\n${rows.join('\n')}`);
});

/**
 * The catalog's bytes before the curated catalog (PLANO 2.1), by pedal and detail, for these hosts and
 * either rig: what `agent.catalog()` gave when PR #378 logged its baseline (37,366 bytes for the first
 * request of matribox / full / gemini-paid, 19,322 of them the catalog).
 */
const CATALOG_BEFORE: Readonly<Record<Pedal, { readonly full: number; readonly compact: number }>> = {
  'pocket-master': { full: 13_867, compact: 6_258 },
  'smart-box': { full: 21_617, compact: 9_417 },
  matribox: { full: 19_322, compact: 6_993 },
};

test('catalog size: the Matribox full catalog is at most 60% of the baseline, and no catalog grew', (t) => {
  const rows = ['pedal / rig / detail: catalog bytes (before)'];
  for (const pedal of PEDALS)
    for (const rig of RIGS)
      for (const detail of ['full', 'compact'] as const) {
        const bytes = Buffer.byteLength(agentFor(pedal, rig).catalog(detail === 'full'));
        const before = CATALOG_BEFORE[pedal][detail];
        rows.push(`${pedal} / ${rig} / ${detail}: ${bytes} (${before}, ${Math.round((100 * bytes) / before)}%)`);
        // The notes a catalog gained (ranges, what is left out) are a few dozen bytes on the pedals whose lists did not change.
        assert.ok(bytes <= before + 100, `${pedal} / ${rig} / ${detail}: ${bytes} bytes, ${before} before`);
        if (pedal === 'matribox' && detail === 'full') assert.ok(bytes <= 0.6 * before, `${pedal} / ${rig}: ${bytes} bytes is over 60% of ${before}`);
      }
  t.diagnostic(`catalog bytes\n${rows.join('\n')}`);
});

test("amp-return: no request lists the cabinet models (CAB, IR); a full rig's catalog has them", async (t) => {
  // A line of the catalog: "CAB (parameters…): …" on the Matribox, "IR models:" on the others. The lean
  // providers send the catalog once, so only requests that carry it can have the line.
  const cabs = (s: Scenario) => (s.pedal === 'matribox' ? /\\n(?:CAB|IR)(?::| \()/ : /\\nIR models:\\n/);
  for (const s of await scenarios) {
    await t.test(s.name, () => {
      const withCatalog = s.requests.filter((r) => r.body.includes(catalogMark(s)));
      assert.ok(withCatalog.length > 0);
      for (const r of withCatalog) assert.equal(cabs(s).test(r.body), s.rig === 'full', `message ${r.message}`);
      if (s.rig === 'amp-return') s.requests.forEach((r, i) => assert.doesNotMatch(r.body, cabs(s), `request ${i}`));
    });
  }
});

test('the rig note is not sent on a full rig', async (t) => {
  await each(
    t,
    'A1',
    (s) => s.rig === 'full',
    (s) => assert.ok(s.requests.every((r) => !r.body.includes('How the person plays'))),
  );
});

test('A1: "How the person plays" is in every request of every message when playing into an amp', async (t) => {
  await each(
    t,
    'A1',
    (s) => s.rig === 'amp-return',
    (s) => {
      s.requests.forEach((r, i) => assert.ok(r.body.includes('How the person plays'), `request ${i} (message ${r.message}) lacks the rig note`));
    },
  );
});

test('A2: filled CLONE and IR names are in every request', async (t) => {
  await each(
    t,
    'A2',
    () => true,
    (s) => {
      s.requests.forEach((r, i) => MARKS.forEach((mark) => assert.ok(r.body.includes(mark), `request ${i} (message ${r.message}) lacks "${mark}"`)));
    },
  );
});

test('A3: on paid providers the prefix (system + first message) is byte-identical across a message', async (t) => {
  await each(
    t,
    'A3',
    (s) => s.provider.paid,
    (s) => {
      for (const message of [0, 1]) {
        const own = s.requests.filter((r) => r.message === message);
        own.forEach((r, i) => assert.equal(r.prefix, own[0]!.prefix, `message ${message}: request ${i} changed the prefix`));
      }
    },
  );
});

test('A4: the Matribox follow-up text does not tell the model to look up "AMP, DRV"', async (t) => {
  await each(
    t,
    'A4',
    (s) => s.pedal === 'matribox',
    (s) => {
      const follow = s.requests.filter((r) => r.message === 1);
      assert.ok(follow.every((r) => !r.body.includes('AMP, DRV')));
      // The hint goes to lean providers only: the paid ones have the catalog in the follow-up.
      assert.ok(
        follow.every((r) => s.provider.paid || r.body.includes('e.g. {\\"models\\": [\\"BRIT-LD\\", \\"SKR2\\"]}')),
        'the hint shows the list_models arguments the Matribox takes',
      );
    },
  );
});

/** A heading only the catalog has (not the block the fake model looks up, which comes back in a tool result). */
const catalogMark = (s: Scenario) => (s.pedal === 'matribox' ? 'Models by module' : 'RVB models:');
const HINT = 'Model names are not repeated after the first message';

test('lean (free) providers: after the first request of a message the catalog is gone, the state stays, and the request is smaller', async (t) => {
  for (const s of (await scenarios).filter((x) => !x.provider.paid)) {
    await t.test(s.name, () => {
      const [first, ...later] = s.requests.filter((r) => r.message === 0);
      assert.ok(first!.body.includes(catalogMark(s)));
      assert.equal(later.length, 2);
      for (const r of later) {
        assert.ok(!r.body.includes(catalogMark(s)), 'the catalog goes once');
        assert.ok(r.body.includes('Loaded preset:'), 'the state is still there');
        assert.ok(r.bytes < first!.bytes, `${r.bytes} bytes, the first was ${first!.bytes}`);
      }
    });
  }
});

test("follow-up messages: lean providers send the pedal's hint and no catalog; paid ones send the catalog and no hint; the state in both", async (t) => {
  for (const s of await scenarios) {
    await t.test(s.name, () => {
      const follow = s.requests.filter((r) => r.message === 1);
      assert.equal(follow.length, 3);
      for (const r of follow) {
        assert.equal(r.body.includes(catalogMark(s)), s.provider.paid, 'the catalog');
        assert.equal(r.body.includes(HINT), !s.provider.paid, 'the hint');
        assert.ok(r.body.includes('Loaded preset:'), 'the state');
        assert.ok(r.body.includes('Request: mais gain'), 'the request');
      }
    });
  }
});

test('A5: the instructions name only tools the request offers', async (t) => {
  await each(
    t,
    'A5',
    () => true,
    (s) => {
      for (const r of s.requests) {
        const named = [...ALL_TOOLS].filter((name) => new RegExp(`\\b${name}\\b`).test(r.system));
        const missing = named.filter((name) => !r.toolNames.includes(name));
        assert.deepEqual(missing, [], `instructions name tools that are not in tools: ${missing.join(', ')}`);
      }
    },
  );
});

test('A6: the instructions give one rule for how long the answer is', async (t) => {
  await each(
    t,
    'A6',
    () => true,
    (s) => {
      const rules = [...new Set((s.requests[0]!.system.match(LENGTH_RULE) ?? []).map((m) => m.toLowerCase()))];
      assert.ok(rules.length <= 1, `length rules: ${rules.join(' | ')}`);
    },
  );
});
