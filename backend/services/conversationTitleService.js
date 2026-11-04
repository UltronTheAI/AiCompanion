import { selectModel } from './generationConfig.js';
import { ollamaClient } from './ollamaClient.js';

const activeTitleJobs = new Map();

function titleTimeoutMs() {
  const value = Number(process.env.OLLAMA_TITLE_TIMEOUT_MS || 8000);
  return Number.isFinite(value) ? Math.min(30000, Math.max(1000, Math.round(value))) : 8000;
}

function fallbackTitle(character) {
  return `Chat with ${String(character?.name || 'companion').trim()}`;
}

function deterministicTitle(message, character) {
  const normalized = String(message || '').trim().toLowerCase();
  if (/^(?:hi|hey|hello|hiya|yo)[!.?\s]*$/i.test(normalized)) return 'A Quick Hello';
  if (normalized.includes('sad') || normalized.includes('upset') || normalized.includes('difficult')) return 'A Difficult Day';
  if (normalized.includes('chess')) return 'Playing Chess Together';
  return `A Moment With ${String(character?.name || 'You').trim()}`;
}

export function normalizeConversationTitle(value, { character } = {}) {
  let title = String(value || '')
    .replace(/```(?:text|markdown)?/gi, '')
    .replace(/^\s*(?:title|conversation title)\s*:\s*/i, '')
    .replace(/["'“”‘’]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!title || /^(?:new conversation|new chat|untitled|conversation|chat)$/i.test(title)) return null;
  const words = title.split(' ').filter(Boolean).slice(0, 6);
  title = words.join(' ');
  title = Array.from(title).slice(0, 60).join('').replace(/[\s.,:;!?-]+$/g, '').trim();
  if (!title || title.length < 2) return null;
  if (title.toLowerCase() === fallbackTitle(character).toLowerCase()) return null;
  return title;
}

export async function generateConversationTitle({ character, firstUserMessage, ollama = ollamaClient } = {}) {
  const message = String(firstUserMessage || '').trim();
  if (message.length < 8) {
    return normalizeConversationTitle(deterministicTitle(message, character), { character }) || fallbackTitle(character);
  }

  const modelCharacter = {
    ...character,
    generation: {
      ...(character?.generation || {}),
      model: selectModel(character),
      maxGeneratedTokens: 32,
      responseCharacterLimit: 60,
      timeoutMs: titleTimeoutMs(),
    },
  };
  const response = await ollama.chat({
    character: modelCharacter,
    messages: [
      {
        role: 'system',
        content: 'You create conversation titles only. Do not roleplay, answer the user, or write dialogue. Return only a concise descriptive title, 2 to 6 words and at most 60 characters. Use the user\'s language where practical. Do not use quotation marks, emojis, labels, explanations, generic titles, or topics not present in the message. Avoid repeating sensitive details unnecessarily.',
      },
      {
        role: 'user',
        content: `Character context: ${String(character?.name || 'companion').slice(0, 100)}.\nFirst user message: ${message.slice(0, 1000)}`,
      },
    ],
  });
  return normalizeConversationTitle(response.text, { character });
}

function jobKey(conversationId, clerkId) {
  return `${String(clerkId)}:${String(conversationId)}`;
}

/** Queue one in-process title job; the conditional LioranDB claim protects concurrent requests/processes. */
export function scheduleConversationTitleGeneration({ repositories, conversationId, clerkId, character, firstUserMessage, requestId, ollama = ollamaClient } = {}) {
  const key = jobKey(conversationId, clerkId);
  if (activeTitleJobs.has(key)) return activeTitleJobs.get(key);

  const job = (async () => {
    let claim;
    try {
      claim = await repositories.conversations.updateOne(
        {
          _id: conversationId,
          clerkId,
          autoTitleEligible: true,
          titleSource: 'default',
          titleGenerationStatus: 'idle',
        },
        {
          $set: {
            titleGenerationStatus: 'pending',
            titleGenerationStartedAt: new Date(),
            titleGenerationRequestId: requestId || null,
          },
        },
      );
    } catch (error) {
      console.error(JSON.stringify({
        event: 'conversation_title_claim_failed',
        conversationId: String(conversationId),
        requestId: requestId || null,
        reason: error.message,
      }));
      return { queued: false, error };
    }
    if (!claim || claim.matchedCount !== 1) return { queued: false, reason: 'not-eligible' };

    try {
      const title = await generateConversationTitle({ character, firstUserMessage, ollama });
      if (!title) {
        await repositories.conversations.updateOne(
          { _id: conversationId, clerkId, titleSource: 'default', titleGenerationStatus: 'pending' },
          { $set: { titleGenerationStatus: 'failed', titleGenerationError: 'invalid_title', updatedAt: new Date() } },
        );
        return { queued: true, generated: false };
      }

      const saved = await repositories.conversations.updateOne(
        { _id: conversationId, clerkId, autoTitleEligible: true, titleSource: 'default', titleGenerationStatus: 'pending' },
        {
          $set: {
            title,
            titleSource: 'generated',
            titleGenerated: true,
            autoTitleEligible: false,
            titleGenerationStatus: 'complete',
            titleGeneratedAt: new Date(),
            updatedAt: new Date(),
          },
        },
      );
      return { queued: true, generated: Boolean(saved?.matchedCount === 1) };
    } catch (error) {
      console.error(JSON.stringify({
        event: 'conversation_title_generation_failed',
        conversationId: String(conversationId),
        requestId: requestId || null,
        code: error.code || 'TITLE_GENERATION_ERROR',
        reason: error.message,
      }));
      await repositories.conversations.updateOne(
        { _id: conversationId, clerkId, titleSource: 'default', titleGenerationStatus: 'pending' },
        { $set: { titleGenerationStatus: 'failed', titleGenerationError: error.code || 'generation_failed' } },
      ).catch(() => undefined);
      return { queued: true, generated: false, error };
    }
  })().finally(() => activeTitleJobs.delete(key));

  activeTitleJobs.set(key, job);
  return job;
}
