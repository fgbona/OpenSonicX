import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodePreset, applyEdit, type Edit, type Preset, type ToneHost } from '@pocket-master/core';
import { FakePedal } from '../../../packages/core/test/fake-pedal.ts';
import { pocketMasterAgent } from '../lib/pocketAgent.ts';
import { MAX_REQUESTS, type Converse, type Turn } from '../lib/assistant.ts';
import { converseGroq } from '../lib/groq.ts';
import { converseWith, paidById } from '../lib/providers.ts';

/**
 * Regression: "quero preset do malmsteen com referencia a musica rising force" on a Smart Box (rig
 * "no cab sim", Groq paid gpt-oss-120b) used all MAX_REQUESTS requests and changed nothing. The
 * list_models text asked for a lookup "before changing a model", read on the first message too;
 * the catalog left the conversation after the first request (it still does on the free plans), so
 * every block was then looked up one request at a time. The fake below is a literal model: it names
 * a model only when that block's list is in view, looks up what is missing in one call when the
 * tool takes several blocks (one block a request when it refuses), and does what the list_models
 * description asks.
 */
const SLOTS = { irNames: [null, null, null, null, null], profileNames: [null, null, null, null, null] };
const MESSAGE = 'quero preset do malmsteen com referencia a musica rising force';
/** Blocks whose model the Malmsteen tone changes, and to what. */
const MODELS: Record<string, string> = { FX1: 'Boost', DRV: 'Scream', AMP: 'Brit 800', DLY: 'Analog', RVB: 'Hall' };

function smartBox() {
  let preset: Preset = decodePreset(new FakePedal({ smartBox: true }).editBuffer, 'smart-box');
  const applied: Edit[] = [];
  const host: ToneHost = {
    snapshot: () => ({ index: 8, name: 'SB TEST', preset, slots: SLOTS, modified: applied.length > 0, names: [] }),
    applyEdits: async (list: Edit[]) => {
      preset = list.reduce(applyEdit, preset);
      applied.push(...list);
    },
    undo: async () => false,
    revert: async () => undefined,
    selectPreset: async () => true,
    proposeSave: async () => 'cancelled',
    rig: () => 'amp-return',
  };
  return { host, applied };
}

type Msg = { role: string; content?: string | null; name?: string };
type Body = { messages: Msg[]; tools: { function: { name: string; description: string } }[] };

/** A gpt-oss-like model on an OpenAI-style API. `lookUp`: blocks it reads before building; `badFirst`: its first edit has a value out of range. */
function literalModel(options: { lookUp?: string[]; badFirst?: boolean } = {}) {
  let requests = 0;
  let edits = 0;
  let manyRefused = false;
  const lookedUp = new Set<string>();
  const reply = (message: Record<string, unknown>) => new Response(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { role: 'assistant', ...message } }] }), { status: 200 });
  const call = (name: string, args: unknown) => reply({ content: null, tool_calls: [{ id: `c${requests}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] });
  const fetchFn = (async (_url: string, init: RequestInit) => {
    requests += 1;
    const body = JSON.parse(String(init.body)) as Body;
    const seen = body.messages.map((m) => m.content ?? '').join('\n');
    const last = body.messages.at(-1)!;
    if (last.role === 'tool' && last.name === 'list_models' && /^Error/.test(last.content ?? '')) manyRefused = true;
    if (last.role === 'tool' && last.name === 'edit_preset' && !/^Error/.test(last.content ?? '')) return reply({ content: 'Pronto: Marshall com overdrive, delay e reverb discretos, sem IR.' });
    const description = body.tools.find((t) => t.function.name === 'list_models')!.function.description;
    // Told to look a block up before changing its model, it does so in this message whatever the first one listed.
    const strict = /\bcall it before changing\b/i.test(description);
    const listed = (block: string) => new RegExp(`(^|\\n)${block} models:`).test(seen) && (!strict || lookedUp.has(block));
    const missing = requests === 1 && options.lookUp ? options.lookUp : Object.keys(MODELS).filter((b) => !listed(b));
    if (missing.length > 0) {
      const ask = manyRefused ? missing.slice(0, 1) : missing;
      for (const b of ask) lookedUp.add(b);
      return call('list_models', { block: ask.join(', ') });
    }
    edits += 1;
    const gain = options.badFirst && edits === 1 ? 500 : 72;
    return call('edit_preset', {
      changes: [
        ...Object.entries(MODELS).flatMap(([block, model]) => [
          { kind: 'model', block, model },
          { kind: 'block', block, on: true },
        ]),
        { kind: 'block', block: 'IR', on: false },
        { kind: 'parameter', block: 'AMP', parameter: 'Gain', value: gain },
      ],
    });
  }) as unknown as typeof fetch;
  return { fetchFn, requests: () => requests };
}

const PAID = converseWith(paidById('groq-paid')!, 'openai/gpt-oss-120b');

async function tone(model: ReturnType<typeof literalModel>, turns: Turn[] = [], converse: Converse = PAID) {
  const { host, applied } = smartBox();
  const reply = await converse({
    key: 'fake-key-unit-0000',
    model: 'groq-paid',
    turns,
    message: MESSAGE,
    agent: pocketMasterAgent(host),
    fetchFn: model.fetchFn,
    onRequest: () => {},
  });
  return { reply, applied, requests: model.requests() };
}

test('a Malmsteen tone on the Smart Box builds from the first message without lookups', async () => {
  const r = await tone(literalModel());
  assert.match(r.reply, /Marshall/);
  assert.equal(r.requests, 2, 'one edit_preset, then the answer');
  assert.ok(r.applied.some((e) => e.kind === 'model'));
});

test('looking up AMP and DRV first, then a rejected value, still finishes within the step budget', async () => {
  const r = await tone(literalModel({ lookUp: ['AMP', 'DRV'], badFirst: true }));
  assert.match(r.reply, /Marshall/);
  assert.equal(r.requests, 4, 'AMP+DRV, a refused edit (the catalog is still in view), the fixed one, the answer');
  assert.ok(r.applied.some((e) => e.kind === 'param' && e.value !== undefined));
  // A free plan: the catalog left with the first request, so the rest is looked up, in one call.
  const free = await tone(literalModel({ lookUp: ['AMP', 'DRV'], badFirst: true }), [], converseGroq);
  assert.equal(free.requests, 5);
  assert.ok(free.requests <= MAX_REQUESTS);
});

test('a follow-up tone has the catalog on a paid provider; on a free plan (model names not repeated) it looks every block up in one call', async () => {
  const turns: Turn[] = [
    { role: 'user', text: 'oi' },
    { role: 'assistant', text: 'Oi!' },
  ];
  const r = await tone(literalModel({ badFirst: true }), turns);
  assert.match(r.reply, /Marshall/);
  assert.equal(r.requests, 3, 'a refused edit, the fixed one, the answer');
  const free = await tone(literalModel({ badFirst: true }), turns, converseGroq);
  assert.match(free.reply, /Marshall/);
  assert.equal(free.requests, 4, 'one lookup, a refused edit, the fixed one, the answer');
});
