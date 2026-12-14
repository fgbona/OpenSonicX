/**
 * The paid providers the tone assistant can use with the person's own key: OpenAI-style chat
 * completions with tools (openai-compat.ts), or Anthropic's Messages API (anthropic.ts). The one
 * place to add or update one. Models come
 * from the key's own model list, so new ones appear without a release; `prefer` picks a sensible
 * default (good with tools, inexpensive), which the person can change.
 */
import { loadGone } from './aiKey.ts';
import { converseClaude, listClaudeModels } from './anthropic.ts';
import { converseGeminiModel, listGeminiModels } from './gemini.ts';
import type { Converse, PaidId } from './assistant.ts';
import { converseChat, listModels } from './openai-compat.ts';

export interface PaidProvider {
  readonly id: PaidId;
  readonly name: string;
  /** Base URL of the OpenAI-style API. */
  readonly api: string;
  /** Where the person creates a key. */
  readonly keys: string;
  /** Where the person sets a spending limit. */
  readonly limits: string;
  readonly placeholder: string;
  /** Default model, first match wins; otherwise the first chat model. */
  readonly prefer: readonly RegExp[];
  /** The API's shape; OpenAI-style when not given. */
  readonly dialect?: 'anthropic' | 'gemini';
  /** A provider that also has the free setup: shown as "(paid)" next to its name. */
  readonly paidPlan?: true;
}

export const PAID: readonly PaidProvider[] = [
  {
    id: 'openrouter',
    name: 'OpenRouter',
    api: 'https://openrouter.ai/api/v1',
    keys: 'https://openrouter.ai/settings/keys',
    limits: 'https://openrouter.ai/settings/keys',
    placeholder: 'sk-or-…',
    prefer: [/^anthropic\/claude-.*haiku/, /^openai\/gpt-[\d.]+-mini$/, /^google\/gemini-[\d.]+-flash$/],
  },
  {
    id: 'anthropic',
    name: 'Claude (Anthropic)',
    api: 'https://api.anthropic.com/v1',
    keys: 'https://console.anthropic.com/settings/keys',
    limits: 'https://console.anthropic.com/settings/limits',
    placeholder: 'sk-ant-…',
    prefer: [/haiku/, /sonnet/],
    dialect: 'anthropic',
  },
  {
    id: 'openai',
    name: 'OpenAI',
    api: 'https://api.openai.com/v1',
    keys: 'https://platform.openai.com/api-keys',
    limits: 'https://platform.openai.com/settings/organization/limits',
    placeholder: 'sk-…',
    prefer: [/^gpt-[\d.]+-mini$/, /^gpt-[\d.]+$/],
  },
  {
    id: 'gemini-paid',
    name: 'Google Gemini',
    api: 'https://generativelanguage.googleapis.com/v1beta',
    keys: 'https://aistudio.google.com/apikey',
    limits: 'https://aistudio.google.com/usage',
    placeholder: 'AIza…',
    prefer: [/^gemini-[\d.]+-flash$/, /^gemini-[\d.]+-pro$/],
    dialect: 'gemini',
    paidPlan: true,
  },
  {
    id: 'groq-paid',
    name: 'Groq',
    api: 'https://api.groq.com/openai/v1',
    keys: 'https://console.groq.com/keys',
    limits: 'https://console.groq.com/settings/billing',
    placeholder: 'gsk_…',
    prefer: [/gpt-oss-120b/, /llama-[\d.]+-70b/],
    paidPlan: true,
  },
  {
    id: 'xai',
    name: 'xAI (Grok)',
    api: 'https://api.x.ai/v1',
    keys: 'https://console.x.ai',
    limits: 'https://console.x.ai',
    placeholder: 'xai-…',
    prefer: [/^grok-[\d.]+-fast/, /^grok-[\d.]+-mini/, /^grok-[\d.]+$/],
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    api: 'https://api.deepseek.com',
    keys: 'https://platform.deepseek.com/api_keys',
    limits: 'https://platform.deepseek.com/usage',
    placeholder: 'sk-…',
    prefer: [/^deepseek-chat$/],
  },
  {
    id: 'mistral',
    name: 'Mistral',
    api: 'https://api.mistral.ai/v1',
    keys: 'https://console.mistral.ai/api-keys',
    limits: 'https://console.mistral.ai/usage',
    placeholder: '…',
    prefer: [/^mistral-medium-latest$/, /^mistral-small-latest$/, /^mistral-large-latest$/],
  },
  {
    id: 'cerebras',
    name: 'Cerebras',
    api: 'https://api.cerebras.ai/v1',
    keys: 'https://cloud.cerebras.ai',
    limits: 'https://cloud.cerebras.ai',
    placeholder: 'csk-…',
    prefer: [/gpt-oss-120b/, /llama/],
  },
];

export const paidById = (id: string): PaidProvider | undefined => PAID.find((p) => p.id === id);

/**
 * Models that are not for chat or have no tool calling: embeddings, speech, images, video,
 * moderation, search, agents-in-a-box (compound, computer-use, robotics), Responses-only OpenAI
 * models (codex, -pro), completion-only ones (davinci, babbage, -instruct) and Gemma (no functions on the Gemini API).
 */
const NOT_CHAT =
  /embed|tts|orpheus|whisper|dall-e|image|audio|moderation|realtime|transcribe|search|guard|rerank|speech|ocr|allam|compound|computer-use|robotics|nano-banana|^gemma|\/gemma|native-audio|-live|imagen|veo|sora|voxtral|learnlm|deep-research|codex|^gpt-[\d.]+-pro|davinci|babbage|-instruct/i;

/** The chat models of a key's model list, sorted. */
export function chatModels(ids: readonly string[]): string[] {
  return ids.filter((id) => !NOT_CHAT.test(id)).sort();
}

/** The numbers of an id's version ("gemini-3.8-flash" -> [3, 8]); long digit runs are dates (20241022), not versions. */
const versionParts = (id: string): number[] => (id.match(/\d+/g) ?? []).filter((d) => d.length < 6).map(Number);

/** Numeric, newest version first; a longer list wins a tie on the shared prefix; 0 when equal. */
function newerFirst(a: string, b: string): number {
  const [x, y] = [versionParts(a), versionParts(b)];
  for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) return y[i]! - x[i]!;
  return y.length - x.length;
}

/** The ids minus the models this provider has answered are retired (its list still shows them). */
const live = (provider: PaidProvider, ids: readonly string[]) => ids.filter((id) => !loadGone(provider.id).includes(id));

/**
 * The model preselected for a provider: of the first preferred pattern the key has, the newest version
 * (older ones get retired: Google answers 404 "no longer available to new users"), else the first chat model.
 */
export function pickModel(provider: PaidProvider, ids: readonly string[]): string | null {
  const chat = chatModels(live(provider, ids));
  for (const pattern of provider.prefer) {
    const found = chat.filter((id) => pattern.test(id)).sort(newerFirst)[0]; // stable: ties keep sorted order
    if (found) return found;
  }
  return chat[0] ?? null;
}

/** The key's model ids from the provider's own list (which also checks the key). */
export const listProviderModels = (provider: PaidProvider, key: string) =>
  provider.dialect === 'anthropic' ? listClaudeModels(key) : provider.dialect === 'gemini' ? listGeminiModels(key) : listModels(provider.api, key);

/**
 * Ids of models that are fast and cheap but less reliable at building a tone chain (PLANO D5):
 * "lite", "nano", an 8B parameter count, and the older-generation "mini" (gpt-4o-mini, gpt-4.1-mini,
 * o1/o3/o4-mini; gpt-5-mini and later are standard). Conservative on purpose: anything else is standard.
 */
const LIGHT_MODEL = /lite|nano|(?:^|[^\d])8b(?![a-z])|(?:^|\/)(?:gpt-[1-4](?:\.\d+)?o?|o[1-4])-mini/i;

/**
 * The conservative known top families, by id: a `pro` segment (gemini-2.5-pro, not "professional"), opus, sonnet,
 * Mistral large, OpenAI's full gpt-N from 5 on (no mini/nano; `openai/` prefix on OpenRouter) and deepseek-reasoner.
 */
const BEST_MODEL = /(?:^|[/-])(?:pro|opus|sonnet)(?:$|-)|(?:^|\/)mistral-large|(?:^|\/)gpt-(?:[5-9]|\d{2,})(?:\.\d+)?$|^deepseek-reasoner$/i;

export type ModelTier = 'light' | 'standard' | 'best';

/** How capable a model is for tones, from its id (the provider is part of the signature for ids that need it). Light wins. */
export const modelTier = (_providerId: string, modelId: string): ModelTier => (LIGHT_MODEL.test(modelId) ? 'light' : BEST_MODEL.test(modelId) ? 'best' : 'standard');

/** The select's options from the ids to show: the provider's recommended model first, then the rest sorted, each with its tier. */
export function modelOptions(provider: PaidProvider, ids: readonly string[]): { id: string; tier: ModelTier; recommended: boolean }[] {
  const recommended = pickModel(provider, ids);
  const rest = live(provider, ids)
    .sort()
    .filter((id) => id !== recommended);
  return [...(recommended ? [recommended] : []), ...rest].map((id) => ({ id, tier: modelTier(provider.id, id), recommended: id === recommended }));
}

/**
 * What every paid provider's request is, light models included (the curated catalog is small): thorough, and
 * not lean. Reasoning is on for both tiers in the adapters (Gemini thinking_level medium, gpt-oss
 * reasoning_effort medium). Nothing sent is rewritten inside a message, so the provider's prompt cache holds.
 */
const PAID_REQUEST = { thorough: true, lean: false } as const;

/** How a message reaches a paid provider with the model the person picked. */
export function converseWith(provider: PaidProvider, model: string): Converse {
  if (provider.dialect === 'anthropic') return (options) => converseClaude(model, { ...options, ...PAID_REQUEST });
  if (provider.dialect === 'gemini') return (options) => converseGeminiModel(model, { ...options, ...PAID_REQUEST });
  // OpenRouter adds the answer's cost to its usage when asked.
  const extra = provider.id === 'openrouter' ? { usage: { include: true } } : undefined;
  // gpt-oss takes reasoning_effort (low | medium | high) on Groq and on Cerebras; their other models take other values or none.
  const oss = (provider.id === 'groq-paid' || provider.id === 'cerebras') && /gpt-oss/.test(model) ? { reasoning_effort: 'medium' } : undefined;
  return (options) => converseChat({ provider: provider.id, name: provider.name, api: provider.api, model, extra: extra ?? oss }, { ...options, ...PAID_REQUEST });
}

/** The provider's name as shown, with the "(paid)" tag for one that also has the free setup. */
export const paidName = (provider: PaidProvider, paidTag: string) => (provider.paidPlan ? `${provider.name} ${paidTag}` : provider.name);
