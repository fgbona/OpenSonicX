/**
 * What the tone assistant's providers share, and the router between them. Conversations keep only
 * the texts (the person's messages and the answers); every request carries the preset as it is now,
 * so any provider can take the next message. Free quotas: Groq first (about 1,000 requests a day),
 * then Gemini Flash, then Gemini Flash-Lite; a used-up model hands the message to the next.
 */
import type { ChatTool, Difference, JsonSchema } from '@pocket-master/core';

/** Paid providers, each used with the model the person picked (providers.ts). */
export type PaidId = 'openrouter' | 'anthropic' | 'openai' | 'gemini-paid' | 'groq-paid' | 'xai' | 'mistral' | 'cerebras';
export type Provider = 'groq' | 'gemini' | PaidId;
/** A model the router can use: the free ones, or a paid provider with its picked model. */
export type AiModel = 'groq' | 'flash' | 'lite' | PaidId;
/** The free models, in the order they are tried. */
export const ROUTE: readonly AiModel[] = ['groq', 'flash', 'lite'];
export const providerOf = (model: AiModel): Provider => (model === 'flash' || model === 'lite' ? 'gemini' : model);

/** One message of the conversation as text; tool calls stay inside the request that made them. */
export interface Turn {
  readonly role: 'user' | 'assistant';
  readonly text: string;
}

// "grave" alone is also "low-pitched" in Portuguese, so it counts only as "grave no/na/em".
export const SAVE_VERB = /\b(salv\w*|save|store|gravar?|grave\s+(?:no|na|em)\b)/i;
const SLOT_WORD = /\b(?:p|preset|slot)\s*0?(\d{1,2})\b/i;
const SLOT_AFTER = /\b(?:no|na|em|in|to|into)\s+0?(\d{1,2})\b/i;
const CLAUSE_END = /[,;.!?]|\s(?:e|and|then|depois|mas|but)\s/i;

/**
 * The message from its save verb to the end of that clause, or null without one: "salva e aumenta
 * o volume em 5" saves nowhere, since "em 5" belongs to the clause after "e".
 */
export function saveClause(message: string): string | null {
  const verb = SAVE_VERB.exec(message);
  return verb ? (message.slice(verb.index).split(CLAUSE_END)[0] ?? '') : null;
}

/**
 * The user slot (0-based) a message asks to save in ("salve no p47", "save it to P45"), or null.
 * Weaker models sometimes say "saved" without proposing the save; the editor opens it instead.
 * A bare number counts only right after a preposition in the save's own clause ("grave no 38").
 */
export function askedToSave(message: string): number | null {
  const clause = saveClause(message);
  if (clause === null) return null;
  const slot = Number((SLOT_WORD.exec(message) ?? SLOT_AFTER.exec(clause))?.[1]);
  return slot >= 1 && slot <= 50 ? slot - 1 : null;
}

/** Model requests per message: a tone takes one or two; more means the model is going in circles. */
export const MAX_REQUESTS = 6;

/** The model used every request of a message without answering. */
export class StepLimitError extends Error {
  constructor() {
    super('The assistant took too many steps for one message.');
  }
}

/** A tool kept failing in one message: the message stops there, with the tool and its last error. */
export class ToolLoopError extends Error {
  readonly tool: string;
  readonly reason: string;
  constructor(tool: string, reason: string) {
    super(`${tool} kept failing: ${reason}`);
    this.tool = tool;
    this.reason = reason;
  }
}

/** Failed tool calls one message may make before it stops: a fix can take a try or two. */
export const MAX_TOOL_FAILURES = 3;

/**
 * The agent's tool runner for one message, stopped (ToolLoopError) when a tool fails again with the
 * very same error (the model resent what failed) or after MAX_TOOL_FAILURES failures: a model that
 * fixes one name and then trips on another still gets its try. `brief`: free plans, shorter tool texts.
 */
export function guardedRunner(agent: ToneAgent, brief = false): (name: string, args: unknown) => Promise<{ ok: boolean; text: string }> {
  const run = agent.runner(brief);
  const last = new Map<string, string>();
  let failures = 0;
  return async (name, args) => {
    const result = await run(name, args);
    if (!result.ok) {
      failures += 1;
      const reason = result.text.replace(/^Error:\s*/, '');
      if (last.get(name) === reason || failures >= MAX_TOOL_FAILURES) throw new ToolLoopError(name, reason);
      last.set(name, reason);
    }
    return result;
  };
}

/** The model's free quota is used up; it takes requests again at `retryAt`. */
export class QuotaError extends Error {
  readonly retryAt: Date;
  /** The model that ran out, when one ran out after it had already changed the pedal. */
  readonly model?: AiModel;
  /** True when the sound had already changed: the request was only partly done. */
  readonly partial: boolean;
  constructor(retryAt: Date, stopped?: { model: AiModel }) {
    super('The free quota is used up for now.');
    this.retryAt = retryAt;
    this.model = stopped?.model;
    this.partial = stopped !== undefined;
  }
}

/** The model is overloaded for now (Google's "high demand", Groq's 503): it is paused like a used-up quota, briefly. */
export class BusyError extends QuotaError {
  constructor(retryAt: Date, stopped?: { model: AiModel }) {
    super(retryAt, stopped);
    this.message = 'The model is busy right now.';
  }
}

/** The model's answer ended at its length cap with nothing usable: another model gets the request. */
export class CutOffError extends BusyError {
  constructor(retryAt: Date, stopped?: { model: AiModel }) {
    super(retryAt, stopped);
    this.message = 'The answer was cut off.';
  }
}

/**
 * A short, fixed label for an error, safe to keep in the conversation history that is sent to the
 * next provider: provider messages can carry fragments of the key, so their text is never stored.
 */
export function errorClass(error: unknown): string {
  if (error instanceof CutOffError) return 'answer cut off';
  if (error instanceof BusyError) return 'model busy';
  if (error instanceof QuotaError) return 'quota used up';
  if (error instanceof KeyError) return 'key rejected';
  if (error instanceof RegionError) return 'region not supported';
  if (error instanceof ToolLoopError) return 'tool kept failing';
  if (error instanceof StepLimitError) return 'too many steps';
  return 'provider error';
}

/** How long an overloaded model is skipped. */
export const BUSY_WAIT_MS = 30_000;

/** How long one model request may take; a tone usually answers within seconds. */
export const REQUEST_TIMEOUT_MS = 60_000;

/** Sends a model request that gives up after `timeoutMs`: an overloaded provider sometimes never answers. */
export async function post(fetchFn: typeof fetch, url: string, init: RequestInit, now: () => Date, timeoutMs = REQUEST_TIMEOUT_MS): Promise<Response> {
  try {
    return await fetchFn(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'TimeoutError') throw new BusyError(new Date(now().getTime() + BUSY_WAIT_MS));
    throw error;
  }
}

/**
 * What the assistant works on: one pedal's tools, instructions and preset text, and the editor's
 * side of a message (what changed, the Save dialog). The providers and the panel only see this.
 */
export interface ToneAgent {
  readonly tools: readonly ChatTool[];
  /** Tools whose success changes the pedal (or opens the Save dialog): a request that ran one is not repeated elsewhere. */
  readonly acts: ReadonlySet<string>;
  /** The system instructions; paid providers get the thorough ones. Stable, so a provider can cache them. */
  instructions(thorough: boolean): string;
  /** The models to pick from. Stable too: it follows the rig and what the person's capture and IR slots hold, which change rarely, never the preset; a lean provider sends it once. */
  catalog(thorough: boolean): string;
  /** What every request carries, read as it is built: the rig (amp return), the loaded preset, the person's filled captures and IRs, and warnings. */
  state(): string;
  /** Said on a lean provider's follow-up messages, which carry the state but not the catalog: how this pedal's list_models is asked for the models. */
  readonly modelsHint: string;
  /** Runs the tools of one message; it refuses sound changes once the person loads another preset. `brief`: free plans (shorter lookups). */
  runner(brief?: boolean): (name: string, args: unknown) => Promise<{ ok: boolean; text: string }>;
  /** Called as a message is sent; the function it returns lists what the answer changed (undefined: another preset is loaded now). */
  watch(off: string): (moved: { loaded: boolean; saved: boolean }) => readonly Difference[] | undefined;
  /**
   * What an outside client (the desktop app's AI connection) is told after get_preset, since it never
   * sees the state: the rig, its CAB/IR warning, the player's gear and the captures with their kinds.
   */
  report?(): string;
  /** The connected pedal's name ("Smart Box"), when the agent serves more than one. */
  pedalName?(): string;
  /** The message asked to save in a slot the model did not propose: opens the Save dialog and returns the slot's label, else null. */
  offerSave(message: string): string | null;
}

/** The provider refused the key itself (wrong, deleted, or not allowed). */
export class KeyError extends Error {
  readonly provider: Provider;
  constructor(provider: Provider, message: string) {
    super(message);
    this.provider = provider;
  }
}

/** The provider answered that the model is retired or unknown: the person's choice must change. */
export class ModelGoneError extends Error {
  readonly modelId: string;
  constructor(modelId: string) {
    super(`The model ${modelId} is no longer available.`);
    this.modelId = modelId;
  }
}

/** Google does not offer the Gemini API (or its free tier) where the person is. */
export class RegionError extends Error {}

/** The new message's text, as the providers send it. */
export interface RequestTexts {
  /** The stable part, first so a provider can cache it: the catalog, or on a lean provider's follow-up the pedal's hint. */
  readonly head: string;
  /** The state and the request: what differs from one message to the next. */
  readonly asked: string;
  /** `head`, a blank line, `asked`: the whole text of the first request. */
  readonly first: string;
  /** Lean providers: what the text becomes once the model has answered the first request (the catalog leaves). null: it stays as sent. */
  readonly later: string | null;
}

/**
 * The new message's text. The state is in every request, so the rig and the person's captures and
 * IRs are never lost; it is read here, once, as the message is sent: a rig changed mid-chat is in
 * the next one, and every request of a message says the same.
 *
 * A lean provider (a free plan with few tokens a minute) sends the catalog only in the first
 * request of the first message: the model has picked by then, and list_models is there. Its
 * follow-up messages have the pedal's hint in the catalog's place. The others send the catalog in
 * every message and never change a text they sent: the request up to the catalog is the same from
 * one request to the next, which is what a provider's prompt cache needs.
 */
export function requestTexts({
  agent,
  turns,
  message,
  language,
  thorough = false,
  lean = false,
}: Pick<ConverseOptions, 'agent' | 'turns' | 'message' | 'language' | 'thorough' | 'lean'>): RequestTexts {
  const asked = `${agent.state()}\n\nRequest: ${message}${language ? `\n\nAnswer in ${language}.` : ''}`;
  const followUp = turns.length > 0;
  const head = lean && followUp ? agent.modelsHint : agent.catalog(thorough);
  return { head, asked, first: `${head}\n\n${asked}`, later: lean && !followUp ? asked : null };
}

/**
 * Tool parameters in the JSON Schema subset both APIs document: unions as anyOf, constants as
 * one-value enums. Not valid for an OpenAI-style "strict" mode (top-level anyOf, type unions).
 */
export function toToolSchema(s: JsonSchema): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (s.oneOf) out.anyOf = s.oneOf.map(toToolSchema);
  if (Array.isArray(s.type)) out.anyOf = s.type.map((type) => ({ type }));
  else if (s.type) out.type = s.type;
  if (s.const !== undefined) out.enum = [s.const];
  if (s.enum) out.enum = [...s.enum];
  if (s.description) out.description = s.description;
  if (s.properties) out.properties = Object.fromEntries(Object.entries(s.properties).map(([k, v]) => [k, toToolSchema(v)]));
  if (s.required) out.required = s.required;
  if (s.items) out.items = toToolSchema(s.items);
  if (s.minimum !== undefined) out.minimum = s.minimum;
  if (s.maximum !== undefined) out.maximum = s.maximum;
  return out;
}

export interface ConverseOptions {
  readonly key: string;
  readonly model: AiModel;
  readonly turns: readonly Turn[];
  readonly message: string;
  readonly agent: ToneAgent;
  /** The editor's language; models otherwise drift to English, the language of the preset text. */
  readonly language?: string;
  /** Pauses inside a message (a short per-minute limit); tests pass a fake. */
  readonly wait?: (ms: number) => Promise<void>;
  /** Paid providers: the full model descriptions and the more thorough instructions (no free-plan token budget). */
  readonly thorough?: boolean;
  /**
   * A free plan with few tokens a minute (free Groq, Gemini's free plan): the catalog leaves after a
   * message's first request, and follow-up messages have the pedal's hint instead. Set by the
   * provider (groq.ts, gemini.ts, providers.ts). The others never rewrite what they sent.
   */
  readonly lean?: boolean;
  /** Each request's token usage, and its cost in US dollars when the provider reports it. */
  readonly onUsage?: (input: number, output: number, cost?: number) => void;
  readonly fetchFn?: typeof fetch;
  /** Called before every request, for the usage meter. */
  readonly onRequest: () => void;
  /** Called after each tool the model ran, with whether it worked. */
  readonly onStep?: (tool: string, ok: boolean, text: string) => void;
  /** Requests left today and the daily limit, when the provider says. */
  readonly onLimits?: (remaining: number, limit: number) => void;
  readonly now?: () => Date;
}

/** One provider's conversation loop for one message: returns the answer text. */
export type Converse = (options: ConverseOptions) => Promise<string>;

export type Cooldown = Readonly<Partial<Record<AiModel, Date>>>;

/**
 * Sends the message to the first model with a key that is not cooling down; a used-up quota moves
 * on to the next model, a refused key to the next provider. Any other error stops: the person sees it.
 */
export async function ask(
  options: Omit<ConverseOptions, 'key' | 'model' | 'onRequest' | 'onLimits'> & {
    readonly keys: Readonly<Partial<Record<Provider, string>>>;
    readonly cooldown: Cooldown;
    readonly converse: Readonly<Partial<Record<AiModel, Converse>>>;
    /** The models to try, in order; the free ones when not given. */
    readonly route?: readonly AiModel[];
    readonly onRequest: (model: AiModel) => void;
    readonly onLimits?: (model: AiModel, remaining: number, limit: number) => void;
    /** Each request's token usage, by the model that made it (and its cost, when the provider says). */
    readonly onModelUsage?: (model: AiModel, input: number, output: number, cost?: number) => void;
    /** Called with the pauses as soon as one changes, so they survive any error. */
    readonly onCooldown?: (cooldown: Cooldown) => void;
  },
): Promise<{ reply: string; model: AiModel; cooldown: Cooldown; badKeys: Provider[] }> {
  const now = (options.now ?? (() => new Date()))();
  let cooldown: Cooldown = options.cooldown;
  const badKeys: Provider[] = [];
  let keyError: KeyError | null = null;
  let busy = false;
  let cutOff = false;
  const candidates = (options.route ?? ROUTE).filter((m) => options.keys[providerOf(m)] && options.converse[m]);
  if (candidates.length === 0) throw new Error('No AI key is set up.');
  for (const model of candidates) {
    const key = options.keys[providerOf(model)]!;
    if (badKeys.includes(providerOf(model)) || (cooldown[model] && cooldown[model]! > now)) continue;
    let acted = false;
    try {
      const reply = await options.converse[model]!({
        ...options,
        key,
        model,
        onRequest: () => options.onRequest(model),
        onLimits: (remaining, limit) => options.onLimits?.(model, remaining, limit),
        onUsage: (input, output, cost) => options.onModelUsage?.(model, input, output, cost),
        onStep: (tool, ok, text) => {
          if (ok && options.agent.acts.has(tool)) acted = true;
          options.onStep?.(tool, ok, text);
        },
      });
      return { reply, model, cooldown, badKeys };
    } catch (error) {
      if (error instanceof QuotaError) {
        cutOff ||= error instanceof CutOffError;
        busy ||= error instanceof BusyError;
        cooldown = { ...cooldown, [model]: error.retryAt };
        options.onCooldown?.(cooldown);
        // Part of the request is already on the pedal: another model would do it again ("more gain" twice).
        if (acted) throw error instanceof BusyError ? new BusyError(error.retryAt, { model }) : new QuotaError(error.retryAt, { model });
      } else if (error instanceof KeyError) {
        badKeys.push(error.provider);
        keyError = error;
      } else throw error;
    }
  }
  if (keyError && candidates.every((m) => badKeys.includes(providerOf(m)))) throw keyError;
  const waits = candidates.map((m) => cooldown[m]).filter((d): d is Date => d !== undefined);
  const first = new Date(Math.min(...waits.map((d) => d.getTime())));
  throw cutOff ? new CutOffError(first) : busy ? new BusyError(first) : new QuotaError(first);
}
