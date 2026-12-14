/**
 * Live tone eval: runs the tone assistant against the fake pedals with a real model, through the
 * real provider adapters, and writes what happened to eval/results/<date>-<model>.json.
 * Run by the owner with their own key; never part of `npm test` or CI:
 *
 *   OSX_EVAL_PROVIDER=gemini-paid OSX_EVAL_MODEL=gemini-flash-lite-latest OSX_EVAL_KEY=... npm run eval:tones -w apps/web
 *
 * OSX_EVAL_PROVIDER is a paid provider id of lib/providers.ts (gemini-paid, anthropic, openai,
 * openrouter, groq-paid, xai, deepseek, mistral, cerebras). OSX_EVAL_JUDGE=1 adds a 1 to 5 score
 * from the same model. The key is read from the environment and never written or printed.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Converse, ToneAgent, Turn } from '../lib/assistant.ts';
import type { PlayRig } from '../lib/playRig.ts';
import { converseWith, paidById } from '../lib/providers.ts';
import { type AskRun, type CheckResult, type EvalBlock, runChecks, type ToolCall } from './checks.ts';
import { type EvalPedal, makeHost } from './hosts.ts';

export interface EvalCase {
  readonly id: string;
  readonly title: string;
  readonly pedal: EvalPedal;
  readonly rig: PlayRig;
  /** A lead tone: the drive in front of the amp is a boost. */
  readonly lead: boolean;
  /** What the person types, in order; each is one ask. */
  readonly messages: readonly string[];
  /** Names of the filled CLONE slots (Matribox). */
  readonly clones?: readonly string[];
}

/** Generic style requests as a person would type them (D4: no artist facts in the checks). */
export const CASES: readonly EvalCase[] = [
  {
    id: 'mb-lead-80s-amp-return',
    title: '80s British lead, amp-return, Matribox',
    pedal: 'matribox',
    rig: 'amp-return',
    lead: true,
    messages: ['quero um timbre de solo de hard rock britânico dos anos 80'],
  },
  {
    id: 'mb-metal-rhythm',
    title: 'Tight modern metal rhythm, full, Matribox',
    pedal: 'matribox',
    rig: 'full',
    lead: false,
    messages: ['preciso de um timbre de base de metal moderno, bem fechado e preciso'],
  },
  { id: 'mb-clean-ambient', title: 'Clean ambient, full, Matribox', pedal: 'matribox', rig: 'full', lead: false, messages: ['faz um timbre limpo e ambiente, com bastante espaço'] },
  {
    id: 'sb-blues-crunch',
    title: 'Blues crunch with overdrive, full, Smart Box',
    pedal: 'smart-box',
    rig: 'full',
    lead: false,
    messages: ['quero um blues com crunch e overdrive, sensível ao toque'],
  },
  { id: 'sb-lead-80s-amp-return', title: '80s lead, amp-return, Smart Box', pedal: 'smart-box', rig: 'amp-return', lead: true, messages: ['quero um timbre de solo dos anos 80, com sustain'] },
  { id: 'pm-clean', title: 'Clean, Pocket Master', pedal: 'pocket-master', rig: 'full', lead: false, messages: ['quero um timbre limpo e brilhante para acordes abertos'] },
  {
    id: 'mb-followup-amp-return',
    title: 'Two follow-ups, amp-return, Matribox',
    pedal: 'matribox',
    rig: 'amp-return',
    lead: false,
    messages: ['deixa o timbre mais quente', 'troca o amp para um Mesa'],
  },
  {
    id: 'mb-clones',
    title: 'Matribox with a fitting and a misfit clone',
    pedal: 'matribox',
    rig: 'full',
    lead: false,
    messages: ['quero um crunch britânico clássico'],
    clones: ['Plexi 1959 Crunch', 'Fender Twin Clean'],
  },
];

export interface AskResult extends AskRun {
  readonly message: string;
  readonly reply: string | null;
  readonly error: string | null;
  readonly usage: { readonly input: number; readonly output: number; readonly cost: number };
  readonly checks: readonly CheckResult[];
  readonly judge?: { readonly score: number | null; readonly note: string };
}

export interface EvalOutput {
  readonly provider: string;
  readonly model: string;
  readonly date: string;
  readonly judged: boolean;
  readonly cases: readonly { readonly id: string; readonly title: string; readonly asks: readonly AskResult[] }[];
}

export interface EvalOptions {
  readonly provider: string;
  readonly model: string;
  readonly key: string;
  readonly cases?: readonly EvalCase[];
  readonly judge?: boolean;
  readonly fetchFn?: typeof fetch;
  readonly now?: () => Date;
}

const RUBRIC =
  'You grade a guitar tone built for a request. You get the request and the effects chain (module, model, on/off, values). Score 1 to 5: does the chain fit the style asked for, with sensible gain staging and a sensible signal order? Reply "SCORE: <1-5>" and one short sentence.';

const chainText = (chain: readonly EvalBlock[]) => chain.map((b) => `${b.module} ${b.on ? 'on' : 'off'} ${b.model}: ${b.params.map((p) => `${p.name} ${p.value}`).join(', ')}`).join('\n');

/** A tool-less agent for the judge (one unused tool, since some APIs refuse an empty tool list). */
const judgeAgent = (): ToneAgent => ({
  tools: [{ name: 'noop', description: 'Unused.', parameters: { type: 'object', properties: {}, required: [] } }],
  acts: new Set(),
  instructions: () => RUBRIC,
  catalog: () => '',
  state: () => '',
  modelsHint: '',
  runner: () => async () => ({ ok: false, text: 'Error: no tools here.' }),
  watch: () => () => undefined,
  offerSave: () => null,
});

/** Replaces the key wherever an error message might carry it. */
const scrub = (text: string, key: string) => (key ? text.split(key).join('***') : text);

async function judge(converse: Converse, o: EvalOptions, c: EvalCase, message: string, chain: readonly EvalBlock[]): Promise<AskResult['judge']> {
  try {
    const reply = await converse({
      key: o.key,
      model: 'groq-paid',
      turns: [],
      message: `${message}\n\nChain (${c.pedal}, ${c.rig}):\n${chainText(chain)}`,
      agent: judgeAgent(),
      fetchFn: o.fetchFn,
      onRequest: () => undefined,
    });
    const score = /SCORE:\s*([1-5])/i.exec(reply);
    return { score: score ? Number(score[1]) : null, note: reply.slice(0, 300) };
  } catch (e) {
    return { score: null, note: scrub(e instanceof Error ? e.message : String(e), o.key) };
  }
}

async function runCase(converse: Converse, o: EvalOptions, c: EvalCase): Promise<EvalOutput['cases'][number]> {
  const host = makeHost(c.pedal, c.rig, c.clones);
  const turns: Turn[] = [];
  const asks: AskResult[] = [];
  for (const message of c.messages) {
    let requests = 0;
    const usage = { input: 0, output: 0, cost: 0 };
    const calls: ToolCall[] = [];
    // Records each tool call with its arguments (the provider adapters only report name and outcome).
    const agent: ToneAgent = {
      ...host.agent,
      runner: (brief) => {
        const run = host.agent.runner(brief);
        return async (name, args) => {
          const r = await run(name, args);
          calls.push({ name, args, ok: r.ok, text: r.text });
          return r;
        };
      },
    };
    let reply: string | null = null;
    let error: string | null = null;
    try {
      reply = await converse({
        key: o.key,
        model: 'groq-paid',
        turns,
        message,
        agent,
        language: 'Portuguese',
        fetchFn: o.fetchFn,
        now: o.now,
        onRequest: () => {
          requests += 1;
        },
        onUsage: (input, output, cost) => {
          usage.input += input;
          usage.output += output;
          usage.cost += cost ?? 0;
        },
      });
    } catch (e) {
      error = scrub(e instanceof Error ? `${e.name}: ${e.message}` : String(e), o.key);
    }
    const run: AskRun = { requests, calls, chain: host.chain() };
    const checks = runChecks(run, { rig: c.rig, pedal: c.pedal, lead: c.lead });
    const scored = o.judge && reply !== null ? await judge(converse, o, c, message, run.chain) : undefined;
    asks.push({ ...run, message, reply, error, usage, checks, ...(scored ? { judge: scored } : {}) });
    turns.push({ role: 'user', text: message }, { role: 'assistant', text: reply ?? '' });
  }
  return { id: c.id, title: c.title, asks };
}

/** Runs the cases with the given provider and model; no environment, no disk: tests call this with a fake fetch. */
export async function runEval(o: EvalOptions): Promise<EvalOutput> {
  const provider = paidById(o.provider);
  if (!provider) throw new Error(`Unknown OSX_EVAL_PROVIDER "${o.provider}".`);
  const converse = converseWith(provider, o.model);
  const cases: EvalOutput['cases'][number][] = [];
  for (const c of o.cases ?? CASES) cases.push(await runCase(converse, o, c));
  return { provider: o.provider, model: o.model, date: (o.now ?? (() => new Date()))().toISOString(), judged: o.judge === true, cases };
}

export function summary(out: EvalOutput): string {
  const rows = out.cases.map((c) => {
    const checks = c.asks.flatMap((a) => a.checks);
    const failed = checks.filter((k) => k.status === 'fail').map((k) => k.name);
    const requests = c.asks.map((a) => a.requests).join('/');
    const error = c.asks.some((a) => a.error) ? 'ERROR' : '';
    const score = c.asks
      .map((a) => a.judge?.score)
      .filter((s) => s != null)
      .join('/');
    return `${c.id.padEnd(26)} req ${requests.padEnd(5)} ${checks.filter((k) => k.status === 'pass').length}/${checks.filter((k) => k.status !== 'skip').length} ok ${error} ${score ? `judge ${score} ` : ''}${failed.length ? `FAIL: ${failed.join('; ')}` : ''}`.trimEnd();
  });
  return [`${out.provider} / ${out.model}`, ...rows].join('\n');
}

/** Reads the environment, runs, writes eval/results/<date>-<model>.json and prints the summary. */
export async function main(env: Readonly<Record<string, string | undefined>> = process.env): Promise<void> {
  const missing = ['OSX_EVAL_PROVIDER', 'OSX_EVAL_MODEL', 'OSX_EVAL_KEY'].filter((n) => !env[n]);
  if (missing.length > 0)
    throw new Error(
      `Missing environment variables: ${missing.join(', ')}. Example: OSX_EVAL_PROVIDER=gemini-paid OSX_EVAL_MODEL=gemini-flash-lite-latest OSX_EVAL_KEY=... npm run eval:tones -w apps/web`,
    );
  const out = await runEval({ provider: env.OSX_EVAL_PROVIDER!, model: env.OSX_EVAL_MODEL!, key: env.OSX_EVAL_KEY!, judge: env.OSX_EVAL_JUDGE === '1' });
  const dir = join(dirname(fileURLToPath(import.meta.url)), 'results');
  await mkdir(dir, { recursive: true });
  const file = join(dir, `${out.date.slice(0, 10)}-${out.model.replace(/[^A-Za-z0-9._-]/g, '_')}.json`);
  await writeFile(file, `${JSON.stringify(out, null, 2)}\n`);
  console.log(`${summary(out)}\n\nWrote ${file}`);
}

if (import.meta.main) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : String(e));
    process.exitCode = 1;
  });
}
