import { getGenerationConfig, selectModel } from './generationConfig.js';

const DEFAULT_BASE_URL = 'http://127.0.0.1:11434';

export class OllamaError extends Error {
  constructor(message, { code = 'OLLAMA_ERROR', status = 502, cause, details } = {}) {
    super(message, { cause });
    this.name = 'OllamaError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

function getBaseUrl(instance) {
  return (instance.baseUrl || process.env.OLLAMA_BASE_URL || process.env.OLLAMA_ENDPOINT || DEFAULT_BASE_URL).replace(/\/$/, '');
}

function generationOptions(config) {
  return {
    temperature: config.temperature,
    top_p: config.topP,
    repeat_penalty: config.repeatPenalty,
    num_ctx: config.contextWindow,
    num_predict: config.maxGeneratedTokens,
  };
}

function classifyHttpError(status, body, model) {
  if (status === 404 || /not found|pull the model/i.test(body)) {
    return new OllamaError(`Ollama model “${model}” is not installed. Run: ollama pull ${model}`, {
      code: 'OLLAMA_MODEL_MISSING', status: 503,
    });
  }
  if (/context length|maximum context|prompt is too long|input length/i.test(body)) {
    return new OllamaError('The Ollama prompt is larger than the selected model context window.', {
      code: 'OLLAMA_CONTEXT_LENGTH', status: 400,
    });
  }
  return new OllamaError(`Ollama returned HTTP ${status}: ${body.slice(0, 300)}`, {
    code: 'OLLAMA_HTTP', status: 502,
  });
}

export class OllamaClient {
  constructor({ baseUrl, fetchImpl = fetch } = {}) {
    this.baseUrl = baseUrl ? baseUrl.replace(/\/$/, '') : null;
    this.fetch = fetchImpl;
  }

  async streamRequest({ endpoint, body, character, signal, onToken, readContent }) {
    const config = getGenerationConfig(character);
    const model = selectModel(character);
    const baseUrl = getBaseUrl(this);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), config.timeoutMs);
    const abortFromCaller = () => controller.abort();
    signal?.addEventListener('abort', abortFromCaller, { once: true });

    try {
      let response;
      try {
        response = await this.fetch(`${baseUrl}${endpoint}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
          signal: controller.signal,
        });
      } catch (error) {
        if (controller.signal.aborted && signal?.aborted) throw error;
        if (controller.signal.aborted) {
          throw new OllamaError(`Ollama timed out after ${config.timeoutMs}ms at ${baseUrl}`, {
            code: 'OLLAMA_TIMEOUT', status: 504, cause: error,
          });
        }
        throw new OllamaError(`Unable to connect to Ollama at ${baseUrl}. Start Ollama with “ollama serve”.`, {
          code: 'OLLAMA_CONNECTION', status: 503, cause: error,
        });
      }

      if (!response.ok) {
        const responseBody = await response.text().catch(() => '');
        throw classifyHttpError(response.status, responseBody, model);
      }
      if (!response.body) throw new OllamaError('Ollama returned an empty response body', { code: 'OLLAMA_PROTOCOL' });

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let result = '';
      let stats = {};
      let doneReason;

      const consume = (line) => {
        if (!line.trim()) return false;
        let chunk;
        try {
          chunk = JSON.parse(line);
        } catch (error) {
          throw new OllamaError('Ollama returned invalid streaming JSON', { code: 'OLLAMA_PROTOCOL', cause: error });
        }
        if (chunk.error) {
          const contextError = /context length|maximum context|prompt is too long|input length/i.test(chunk.error);
          throw new OllamaError(chunk.error, {
            code: contextError ? 'OLLAMA_CONTEXT_LENGTH' : 'OLLAMA_GENERATION',
            status: contextError ? 400 : 502,
          });
        }
        const content = readContent(chunk);
        if (typeof content === 'string' && content) {
          result += content;
          onToken?.(content);
        }
        if (chunk.done) {
          doneReason = chunk.done_reason;
          stats = {
            totalDuration: chunk.total_duration,
            loadDuration: chunk.load_duration,
            promptEvalCount: chunk.prompt_eval_count,
            promptEvalDuration: chunk.prompt_eval_duration,
            evalCount: chunk.eval_count,
            evalDuration: chunk.eval_duration,
          };
        }
        return Boolean(chunk.done);
      };

      let done = false;
      while (!done) {
        const { value, done: streamDone } = await reader.read();
        buffer += decoder.decode(value || new Uint8Array(), { stream: !streamDone });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const line of lines) {
          if (consume(line)) {
            done = true;
            break;
          }
        }
        if (streamDone) {
          if (buffer.trim()) consume(buffer);
          done = true;
        }
      }
      return { text: result, model, stats, doneReason };
    } catch (error) {
      if (error instanceof OllamaError || signal?.aborted) throw error;
      if (controller.signal.aborted) {
        throw new OllamaError(`Ollama timed out after ${config.timeoutMs}ms at ${baseUrl}`, {
          code: 'OLLAMA_TIMEOUT', status: 504, cause: error,
        });
      }
      throw new OllamaError(`Ollama generation failed: ${error.message}`, { code: 'OLLAMA_PROTOCOL', cause: error });
    } finally {
      clearTimeout(timeout);
      signal?.removeEventListener('abort', abortFromCaller);
    }
  }

  async chat({ messages, character, signal, onToken } = {}) {
    if (!Array.isArray(messages) || !messages.length) {
      throw new OllamaError('Ollama chat requires at least one message', { code: 'OLLAMA_INVALID_REQUEST', status: 400 });
    }
    const config = getGenerationConfig(character);
    return this.streamRequest({
      endpoint: '/api/chat',
      body: { model: selectModel(character), messages, stream: true, options: generationOptions(config) },
      character,
      signal,
      onToken,
      readContent: (chunk) => chunk.message?.content,
    });
  }

  // Retained for the character generator endpoint, which requests structured JSON.
  async generate({ prompt, character, signal, onToken, format } = {}) {
    const config = getGenerationConfig(character);
    return this.streamRequest({
      endpoint: '/api/generate',
      body: {
        model: selectModel(character),
        prompt,
        stream: true,
        ...(format ? { format } : {}),
        options: generationOptions(config),
      },
      character,
      signal,
      onToken,
      readContent: (chunk) => chunk.response,
    });
  }

  async listModels({ signal } = {}) {
    const baseUrl = getBaseUrl(this);
    try {
      const response = await this.fetch(`${baseUrl}/api/tags`, { signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      return (data.models || []).map((model) => model.name).filter(Boolean);
    } catch (error) {
      if (error instanceof OllamaError) throw error;
      throw new OllamaError(`Unable to inspect Ollama models at ${baseUrl}`, { code: 'OLLAMA_CONNECTION', status: 503, cause: error });
    }
  }
}

export const ollamaClient = new OllamaClient();
