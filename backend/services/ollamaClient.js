import { getGenerationConfig, selectModel } from './generationConfig.js';

const DEFAULT_BASE_URL = 'http://127.0.0.1:11434';

export class OllamaError extends Error {
  constructor(message, { code = 'OLLAMA_ERROR', status = 502, cause } = {}) {
    super(message, { cause });
    this.name = 'OllamaError';
    this.code = code;
    this.status = status;
  }
}

export class OllamaClient {
  constructor({ baseUrl, fetchImpl = fetch } = {}) {
    this.baseUrl = baseUrl ? baseUrl.replace(/\/$/, '') : null;
    this.fetch = fetchImpl;
  }

  async generate({ prompt, character, signal, onToken, format } = {}) {
    const config = getGenerationConfig(character);
    const model = selectModel(character);
    const baseUrl = this.baseUrl || (process.env.OLLAMA_BASE_URL || process.env.OLLAMA_ENDPOINT || DEFAULT_BASE_URL).replace(/\/$/, '');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), config.timeoutMs);
    const abortFromCaller = () => controller.abort();
    signal?.addEventListener('abort', abortFromCaller, { once: true });

    try {
      let response;
      try {
        response = await this.fetch(`${baseUrl}/api/generate`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            model,
            prompt,
            stream: true,
            ...(format ? { format } : {}),
            options: {
              temperature: config.temperature,
              top_p: config.topP,
              repeat_penalty: config.repeatPenalty,
              num_ctx: config.contextWindow,
              num_predict: config.maxGeneratedTokens,
            },
          }),
          signal: controller.signal,
        });
      } catch (error) {
        if (controller.signal.aborted && signal?.aborted) throw error;
        if (controller.signal.aborted) {
          throw new OllamaError(`Ollama timed out after ${config.timeoutMs}ms at ${this.baseUrl}`, {
            code: 'OLLAMA_TIMEOUT', status: 504, cause: error,
          });
        }
        throw new OllamaError(`Unable to connect to Ollama at ${baseUrl}. Start Ollama with “ollama serve”.`, {
          code: 'OLLAMA_CONNECTION', status: 503, cause: error,
        });
      }

      if (!response.ok) {
        const body = await response.text().catch(() => '');
        const notInstalled = response.status === 404 || /not found|pull the model/i.test(body);
        if (notInstalled) {
          throw new OllamaError(`Ollama model “${model}” is not installed. Run: ollama pull ${model}`, {
            code: 'OLLAMA_MODEL_MISSING', status: 503,
          });
        }
        throw new OllamaError(`Ollama returned HTTP ${response.status}: ${body.slice(0, 300)}`, {
          code: 'OLLAMA_HTTP', status: 502,
        });
      }

      if (!response.body) throw new OllamaError('Ollama returned an empty response body');
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let result = '';

      const consume = (line) => {
        if (!line.trim()) return false;
        let chunk;
        try {
          chunk = JSON.parse(line);
        } catch (error) {
          throw new OllamaError('Ollama returned invalid streaming JSON', { code: 'OLLAMA_PROTOCOL', cause: error });
        }
        if (chunk.error) throw new OllamaError(chunk.error, { code: 'OLLAMA_GENERATION' });
        if (typeof chunk.response === 'string') {
          result += chunk.response;
          onToken?.(chunk.response);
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
      return { text: result, model };
    } finally {
      clearTimeout(timeout);
      signal?.removeEventListener('abort', abortFromCaller);
    }
  }

  async listModels({ signal } = {}) {
    const baseUrl = this.baseUrl || (process.env.OLLAMA_BASE_URL || process.env.OLLAMA_ENDPOINT || DEFAULT_BASE_URL).replace(/\/$/, '');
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
