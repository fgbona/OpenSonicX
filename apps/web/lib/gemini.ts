/**
 * The tone assistant's link to Gemini, called straight from the editor with the person's own key
 * (no server in between). Uses the Interactions API in stateless mode (store: false): Google keeps
 * none of the conversation between requests. Tool calls run in the editor through runChatTool.
 */
import {
  BUSY_WAIT_MS,
  BusyError,
  CutOffError,
  guardedRunner,
  StepLimitError,
  KeyError,
  ModelGoneError,
  MAX_REQUESTS,
  post,
  RegionError,
  QuotaError,
  requestTexts,
  toToolSchema,
  type ConverseOptions,
  type ToneAgent,
} from './assistant.ts';
import { nextReset } from './aiUsage.ts';

/** Gemini models and their free daily requests (AI Studio, 2026-11). Check aistudio.google.com/rate-limit when they change. */
export const GEMINI_MODELS = {
  flash: { id: 'gemini-3.8-flash', freeDailyLimit: 20 },
  lite: { id: 'gemini-3.5-flash-lite', freeDailyLimit: 500 },
} as const;

const API = 'https://generativelanguage.googleapis.com/v1beta';

/** A step of the conversation, as the Interactions API sends and takes it. */
type Step = { readonly type: string; readonly [field: string]: unknown };

/**
 * How much the model reasons before it answers: `generation_config.thinking_level` of the
 * Interactions API (aistudio.google.com/docs/thinking: minimal | low | medium | high | xhigh, and
 * not every model takes every level). A paid key asks for medium. The free plan asks for low, which
 * both free models take: Flash-Lite would otherwise run at minimal ("near-off"), and Flash at
 * medium, where thinking more often uses up the answer (CutOffError below) and with it one of the
 * 20 free requests a day.
 */
const THINKING_LEVEL = { paid: 'medium', free: 'low' } as const;

/** Model ids that refused the field in this session (gemini-3-pro-preview takes only low and high): they run at their own default. */
const refusedThinking = new Set<string>();

const reasoning = (modelId: string, free: boolean) => (refusedThinking.has(modelId) ? {} : { generation_config: { thinking_level: free ? THINKING_LEVEL.free : THINKING_LEVEL.paid } });

/** A 400 about the reasoning field. Google documents no wording for it, so one that names the field (or thinking) counts. */
const refusesThinking = (status: number, body: ApiError) => status === 400 && /thinking|generation_config/i.test(body.error?.message ?? '');

const tools = (agent: ToneAgent) => agent.tools.map((t) => ({ type: 'function', name: t.name, description: t.description, parameters: toToolSchema(t.parameters) }));

type ApiError = { error?: { status?: string; message?: string; details?: { '@type'?: string; reason?: string; retryDelay?: string; violations?: { quotaId?: string }[] }[] } };

/** The error Google answered with, as one of ours. The key is never part of the message. */
function failure(status: number, body: ApiError, now: Date, modelId?: string): Error {
  const details = body.error?.details ?? [];
  if (status === 429) {
    const delay = details.find((d) => d['@type']?.endsWith('RetryInfo'))?.retryDelay;
    const seconds = delay ? Number.parseFloat(delay) : Number.NaN;
    if (Number.isFinite(seconds)) return new QuotaError(new Date(now.getTime() + seconds * 1000));
    // Without a delay, the violated quota tells a per-minute limit (a minute) from the daily one (Pacific midnight).
    const perMinute = details.some((d) => d.violations?.some((v) => /PerMinute/i.test(v.quotaId ?? '')));
    return new QuotaError(perMinute ? new Date(now.getTime() + 60_000) : nextReset(now));
  }
  if (status === 500 || status === 502 || status === 503 || status === 504) return new BusyError(new Date(now.getTime() + BUSY_WAIT_MS));
  if (status === 401 || status === 403 || details.some((d) => d.reason === 'API_KEY_INVALID')) {
    return new KeyError('gemini', body.error?.message ?? 'Google did not accept this key.');
  }
  // A retired model ("no longer available to new users") still shows in the model list; the 404 names it.
  if (modelId && (status === 404 || body.error?.status === 'NOT_FOUND')) return new ModelGoneError(modelId);
  if (body.error?.status === 'FAILED_PRECONDITION' && /location is not supported/i.test(body.error.message ?? '')) {
    return new RegionError(body.error.message);
  }
  return new Error(`Gemini answered ${status}${body.error?.message ? `: ${body.error.message}` : ''}`);
}

/** Checks a key with the model list, which costs no generation quota. */
export async function testGeminiKey(key: string, fetchFn: typeof fetch = fetch): Promise<'ok' | 'invalid' | 'unavailable'> {
  try {
    const r = await fetchFn(`${API}/models?pageSize=1`, { headers: { 'x-goog-api-key': key } });
    if (r.ok) return 'ok';
    const body = (await r.json().catch(() => ({}))) as ApiError;
    return failure(r.status, body, new Date()) instanceof KeyError ? 'invalid' : 'unavailable';
  } catch {
    return 'unavailable';
  }
}

/**
 * The key's Gemini model ids that generate content, which also checks the key: 'invalid' when
 * Google refused it, 'unavailable' when it could not answer.
 */
export async function listGeminiModels(key: string, fetchFn: typeof fetch = fetch): Promise<readonly string[] | 'invalid' | 'unavailable'> {
  try {
    const r = await fetchFn(`${API}/models?pageSize=1000`, { headers: { 'x-goog-api-key': key } });
    const body = (await r.json().catch(() => ({}))) as ApiError & { models?: { name?: string; supportedGenerationMethods?: string[] }[] };
    if (!r.ok) return failure(r.status, body, new Date()) instanceof KeyError ? 'invalid' : 'unavailable';
    return (body.models ?? []).filter((m) => m.supportedGenerationMethods?.includes('generateContent') && m.name?.startsWith('models/gemini')).map((m) => m.name!.slice('models/'.length));
  } catch {
    return 'unavailable';
  }
}

/** Sends one message to Gemini's free models (Flash, or Flash-Lite), runs the tools it asks for, and returns its answer. The free plan is lean. */
export const converseGemini = (options: ConverseOptions): Promise<string> => converseGeminiModel((options.model === 'lite' ? GEMINI_MODELS.lite : GEMINI_MODELS.flash).id, { ...options, lean: true });

/** Sends one message to a Gemini model by id (a paid key's choice included), runs the tools, and returns the answer. */
export async function converseGeminiModel(modelId: string, options: ConverseOptions): Promise<string> {
  const { key, agent, onRequest, onStep, onUsage, fetchFn = fetch, now = () => new Date() } = options;
  const model = { id: modelId };
  const input: Step[] = [...options.turns.map((t): Step => (t.role === 'user' ? { type: 'user_input', content: t.text } : { type: 'model_output', content: [{ type: 'text', text: t.text }] }))];
  const text = requestTexts(options);
  const asked = input.push({ type: 'user_input', content: text.first }) - 1;
  const run = guardedRunner(agent, !options.thorough);
  for (let request = 0; request < MAX_REQUESTS; request++) {
    onRequest();
    const config = reasoning(model.id, options.lean ?? false);
    const r = await post(
      fetchFn,
      `${API}/interactions`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({ model: model.id, store: false, system_instruction: agent.instructions(options.thorough ?? false), tools: tools(agent), input, ...config }),
      },
      now,
    );
    const body = (await r.json().catch(() => ({}))) as ApiError & {
      steps?: Step[];
      status?: string;
      usage?: { total_input_tokens?: number; total_output_tokens?: number; total_thought_tokens?: number; input_tokens?: number; output_tokens?: number; thought_tokens?: number };
    };
    // Thought tokens are billed as output; field names follow the Interactions API usage object (total_thought_tokens), absent means 0.
    if (body.usage) {
      const u = body.usage;
      onUsage?.(u.total_input_tokens ?? u.input_tokens ?? 0, (u.total_output_tokens ?? u.output_tokens ?? 0) + (u.total_thought_tokens ?? u.thought_tokens ?? 0));
    }
    // The model does not take the reasoning field: the same request goes once more without it. The id is
    // remembered, so no later request carries the field and this cannot happen twice for a model.
    if ('generation_config' in config && refusesThinking(r.status, body)) {
      refusedThinking.add(model.id);
      continue;
    }
    if (!r.ok) throw failure(r.status, body, now(), model.id);
    const steps = body.steps;
    if (!Array.isArray(steps) || steps.length === 0) throw new Error('Gemini sent no answer this editor understands. Try again in a moment.');
    if (text.later !== null) input[asked] = { type: 'user_input', content: text.later }; // a lean plan, answered once: the model list is not sent again
    input.push(...steps); // model steps go back exactly as received (thoughts included)
    const calls = steps.filter((s) => s.type === 'function_call');
    if (calls.length === 0) {
      const answer = steps
        .filter((s) => s.type === 'model_output')
        .flatMap((s) => (s.content as { type: string; text?: string }[] | undefined) ?? [])
        .map((c) => c.text ?? '')
        .join('')
        .trim();
      // Thinking can use the whole output budget and leave no text: not an answer.
      if (!answer || body.status === 'incomplete') throw new CutOffError(new Date(now().getTime() + BUSY_WAIT_MS));
      return answer;
    }
    for (const c of calls) {
      const result = await run(String(c.name), c.arguments);
      onStep?.(String(c.name), result.ok, result.text);
      input.push({ type: 'function_result', name: c.name, call_id: c.id, is_error: !result.ok, result: [{ type: 'text', text: result.text }] });
    }
  }
  throw new StepLimitError();
}
