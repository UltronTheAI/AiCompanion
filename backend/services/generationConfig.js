const numberFromEnv = (name, fallback, { min = -Infinity, max = Infinity } = {}) => {
  const parsed = Number(process.env[name]);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
};

export function getOllamaModels() {
  return {
    primary: process.env.OLLAMA_MODEL || 'llama3.2:1b',
    alternative: process.env.OLLAMA_ALTERNATIVE_MODEL || 'qwen2.5:1.5b',
    fallback: process.env.OLLAMA_FALLBACK_MODEL || 'qwen2.5:0.5b',
  };
}

export function getDefaultGenerationConfig() {
  return Object.freeze({
    temperature: numberFromEnv('OLLAMA_TEMPERATURE', 0.72, { min: 0, max: 2 }),
    topP: numberFromEnv('OLLAMA_TOP_P', 0.9, { min: 0, max: 1 }),
    repeatPenalty: numberFromEnv('OLLAMA_REPEAT_PENALTY', 1.15, { min: 0.5, max: 2 }),
    contextWindow: Math.round(numberFromEnv('OLLAMA_CONTEXT_WINDOW', 2048, { min: 512, max: 32768 })),
    maxGeneratedTokens: Math.round(numberFromEnv('OLLAMA_MAX_TOKENS', 220, { min: 32, max: 2048 })),
    responseCharacterLimit: Math.round(numberFromEnv('OLLAMA_RESPONSE_CHAR_LIMIT', 500, { min: 80, max: 500 })),
    timeoutMs: Math.round(numberFromEnv('OLLAMA_TIMEOUT_MS', 120000, { min: 1000, max: 600000 })),
    maxContextMessages: Math.round(numberFromEnv('OLLAMA_MAX_CONTEXT_MESSAGES', 12, { min: 4, max: 30 })),
    repetitionSimilarityThreshold: numberFromEnv('OLLAMA_REPETITION_THRESHOLD', 0.86, { min: 0.65, max: 0.99 }),
  });
}

function validModel(model) {
  return typeof model === 'string' && model.trim().length > 0;
}

export function selectModel(character = {}) {
  const requested = character.generation?.model || character.personality?.model || character.model;
  return validModel(requested) ? requested.trim() : getOllamaModels().primary;
}

export function getGenerationConfig(character = {}) {
  const configured = character.generation || {};
  const defaults = getDefaultGenerationConfig();
  return {
    temperature: clamp(configured.temperature, defaults.temperature, 0, 2),
    topP: clamp(configured.topP ?? configured.top_p, defaults.topP, 0, 1),
    repeatPenalty: clamp(configured.repeatPenalty ?? configured.repeat_penalty, defaults.repeatPenalty, 0.5, 2),
    contextWindow: integer(configured.contextWindow ?? configured.num_ctx, defaults.contextWindow, 512, 32768),
    maxGeneratedTokens: integer(configured.maxGeneratedTokens ?? configured.maxTokens ?? configured.num_predict, defaults.maxGeneratedTokens, 32, 2048),
    responseCharacterLimit: integer(configured.responseCharacterLimit, defaults.responseCharacterLimit, 80, 500),
    timeoutMs: integer(configured.timeoutMs, defaults.timeoutMs, 1000, 600000),
    maxContextMessages: integer(configured.maxContextMessages, defaults.maxContextMessages, 4, 30),
    repetitionSimilarityThreshold: clamp(configured.repetitionSimilarityThreshold, defaults.repetitionSimilarityThreshold, 0.65, 0.99),
  };
}

function clamp(value, fallback, min, max) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.min(max, Math.max(min, parsed)) : fallback;
}

function integer(value, fallback, min, max) {
  return Math.round(clamp(value, fallback, min, max));
}
