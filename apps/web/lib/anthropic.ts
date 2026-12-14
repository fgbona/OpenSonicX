/**
 * The tone assistant's link to Claude (Anthropic Messages API), called straight from the editor
 * with the person's own paid key. The browser header is what Anthropic asks of calls made from a
 * page; the key goes only in x-api-key.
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
  QuotaError,
  requestTexts,
  toToolSchema,
  type ConverseOptions,
  type ToneAgent,
} from './assistant.ts';

const API = 'https://api.anthropic.com/v1';
/** A tone's edit list and a few sentences fit well within this. */
const MAX_TOKENS = 4096;
/** When a 429 does not say how long to wait. */
const DEFAULT_WAIT_MS = 60_000;
/** Prompt caching: what is cached is billed 1.25x once, then read at 0.1x for 5 minutes. */
const CACHE = { type: 'ephemeral' } as const;

const headers = (key: string) => ({
  'x-api-key': key,
  'anthropic-version': '2023-06-01',
  'anthropic-dangerous-direct-browser-access': 'true',
});

type Block =
  | { type: 'text'; text: string }
  | { type: 'thinking' | 'redacted_thinking' }
  | { type: 'tool_use'; id: string; name: string; input: unknown }
  | { type: 'tool_result'; tool_use_id: string; content: string; is_error?: boolean };
type Message = { role: 'user' | 'assistant'; content: string | (Block & { cache_control?: typeof CACHE })[] };
type ApiError = { error?: { type?: string; message?: string } };

type Usage = { input_tokens?: number; cache_creation_input_tokens?: number; cache_read_input_tokens?: number; output_tokens?: number };
/** Input tokens priced as uncached ones: cache writes cost 1.25x, cache reads 0.1x. */
const billedInput = (u: Usage) => (u.input_tokens ?? 0) + Math.round((u.cache_creation_input_tokens ?? 0) * 1.25 + (u.cache_read_input_tokens ?? 0) * 0.1);

const tools = (agent: ToneAgent) => agent.tools.map((t) => ({ name: t.name, description: t.description, input_schema: toToolSchema(t.parameters) }));

/** The key's model ids, which also checks the key; 'invalid' when refused, 'unavailable' when it could not answer. */
export async function listClaudeModels(key: string, fetchFn: typeof fetch = fetch): Promise<readonly string[] | 'invalid' | 'unavailable'> {
  try {
    const r = await fetchFn(`${API}/models`, { headers: headers(key) });
    if (r.status === 401 || r.status === 403) return 'invalid';
    if (!r.ok) return 'unavailable';
    const body = (await r.json().catch(() => ({}))) as { data?: { id?: unknown }[] };
    return (body.data ?? []).map((m) => m.id).filter((id): id is string => typeof id === 'string');
  } catch {
    return 'unavailable';
  }
}

/** Sends one message to Claude, runs the tools it asks for, and returns its answer. */
export async function converseClaude(model: string, options: ConverseOptions): Promise<string> {
  const { key, agent, onRequest, onStep, onUsage, fetchFn = fetch, now = () => new Date() } = options;
  const messages: Message[] = options.turns.map((t) => ({ role: t.role, content: t.text }));
  const text = requestTexts(options);
  // The model list is the bulk of every request: a block of its own, cached with the system prompt
  // and tools before it, so each tool round trip reads it instead of paying it again. The state
  // comes after, uncached: a preset that changed does not cost the cached model list. The two
  // blocks read as the one text the other providers send (text.first).
  const asked =
    messages.push({
      role: 'user',
      content: [
        { type: 'text', text: `${text.head}\n\n`, cache_control: CACHE },
        { type: 'text', text: text.asked },
      ],
    }) - 1;
  const system = [{ type: 'text', text: agent.instructions(options.thorough ?? false), cache_control: CACHE }];
  const run = guardedRunner(agent, !options.thorough);
  let signed = false;
  for (let request = 0; request < MAX_REQUESTS; request++) {
    onRequest();
    const r = await post(
      fetchFn,
      `${API}/messages`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers(key) },
        body: JSON.stringify({ model, max_tokens: MAX_TOKENS, system, tools: tools(agent), messages }),
      },
      now,
    );
    const body = (await r.json().catch(() => ({}))) as ApiError & { content?: Block[]; stop_reason?: string; usage?: Usage };
    if (body.usage) onUsage?.(billedInput(body.usage), body.usage.output_tokens ?? 0);
    if (r.status === 429) {
      const seconds = Number(r.headers.get('retry-after'));
      throw new QuotaError(new Date(now().getTime() + (Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : DEFAULT_WAIT_MS)));
    }
    if (r.status === 529 || r.status === 500 || r.status === 502 || r.status === 503 || r.status === 504) throw new BusyError(new Date(now().getTime() + BUSY_WAIT_MS));
    if (r.status === 401) throw new KeyError('anthropic', body.error?.message ?? 'Claude did not accept this key.');
    if (r.status === 404 && body.error?.type === 'not_found_error') throw new ModelGoneError(model);
    if (!r.ok) throw new Error(`Claude answered ${r.status}${body.error?.message ? `: ${body.error.message}` : ''}`);
    const content = body.content;
    if (!Array.isArray(content)) throw new Error('Claude sent no answer this editor understands. Try again in a moment.');
    // A lean plan, answered once: the model list is not sent again, unless a reply carries signed
    // thinking (Claude 4.5+ / 5.x may think unasked). That signature is bound to every message
    // before it, so rewriting the prompt then makes the API refuse the next request with 400
    // "Invalid signature".
    if (!signed && content.some((b) => b.type === 'thinking' || b.type === 'redacted_thinking')) signed = true;
    if (text.later !== null && !signed) messages[asked] = { role: 'user', content: text.later };
    const calls = content.filter((b): b is Extract<Block, { type: 'tool_use' }> => b.type === 'tool_use');
    if (calls.length === 0) {
      const answer = content
        .filter((b): b is Extract<Block, { type: 'text' }> => b.type === 'text')
        .map((b) => b.text)
        .join('\n')
        .trim();
      if (!answer || body.stop_reason === 'max_tokens') throw new CutOffError(new Date(now().getTime() + BUSY_WAIT_MS));
      return answer;
    }
    messages.push({ role: 'assistant', content });
    const results: Block[] = [];
    for (const c of calls) {
      const result = await run(c.name, c.input);
      onStep?.(c.name, result.ok, result.text);
      results.push({ type: 'tool_result', tool_use_id: c.id, content: result.text, ...(result.ok ? {} : { is_error: true }) });
    }
    messages.push({ role: 'user', content: results });
  }
  throw new StepLimitError();
}
