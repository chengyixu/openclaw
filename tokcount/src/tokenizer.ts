import { encode } from 'gpt-tokenizer';

export type ModelFamily = 'gpt-4' | 'gpt-4o' | 'gpt-3.5-turbo' | 'claude' | 'llama' | 'mistral' | 'gemini';

const MODEL_ALIASES: Record<string, ModelFamily> = {
  'gpt-4': 'gpt-4',
  'gpt4': 'gpt-4',
  'gpt-4-turbo': 'gpt-4',
  'gpt-4o': 'gpt-4o',
  'gpt4o': 'gpt-4o',
  'gpt-4o-mini': 'gpt-4o',
  'gpt-3.5-turbo': 'gpt-3.5-turbo',
  'gpt-3.5': 'gpt-3.5-turbo',
  'gpt35': 'gpt-3.5-turbo',
  'claude': 'claude',
  'claude-3': 'claude',
  'claude-3.5': 'claude',
  'claude-3-opus': 'claude',
  'claude-3-sonnet': 'claude',
  'claude-3-haiku': 'claude',
  'claude-3.5-sonnet': 'claude',
  'claude-4': 'claude',
  'llama': 'llama',
  'llama-3': 'llama',
  'llama-3.1': 'llama',
  'llama-3.2': 'llama',
  'llama-3.3': 'llama',
  'mistral': 'mistral',
  'mixtral': 'mistral',
  'gemini': 'gemini',
  'gemini-pro': 'gemini',
  'gemini-1.5': 'gemini',
};

// Token-to-word ratios differ slightly across tokenizers.
// GPT uses cl100k_base / o200k_base; Claude uses a similar BPE; Llama uses SentencePiece.
// For models without a JS tokenizer we approximate by applying a ratio to the GPT count.
const TOKEN_RATIO: Record<ModelFamily, number> = {
  'gpt-4': 1.0,
  'gpt-4o': 0.95,       // o200k_base is ~5% more efficient
  'gpt-3.5-turbo': 1.0, // same cl100k_base
  'claude': 1.02,       // Claude tokenizer is very similar, ~2% more tokens on average
  'llama': 1.10,        // SentencePiece tends to produce ~10% more tokens
  'mistral': 1.08,
  'gemini': 1.05,
};

export interface TokenResult {
  text: string;
  characters: number;
  words: number;
  lines: number;
  tokens: number;
  model: string;
  modelFamily: ModelFamily;
}

export function resolveModel(input: string): ModelFamily {
  const key = input.toLowerCase().trim();
  return MODEL_ALIASES[key] || 'gpt-4';
}

export function countTokens(text: string, model: string = 'gpt-4'): TokenResult {
  const modelFamily = resolveModel(model);
  const gptTokens = encode(text).length;
  const ratio = TOKEN_RATIO[modelFamily];
  const tokens = Math.round(gptTokens * ratio);

  const characters = text.length;
  const words = text.split(/\s+/).filter(w => w.length > 0).length;
  const lines = text.split('\n').length;

  return {
    text: text.length > 100 ? text.slice(0, 100) + '...' : text,
    characters,
    words,
    lines,
    tokens,
    model,
    modelFamily,
  };
}

export function listModels(): string[] {
  return Object.keys(MODEL_ALIASES);
}
