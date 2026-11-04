import crypto from 'node:crypto';
import { getGenerationConfig, getOllamaModels, selectModel } from './generationConfig.js';
import { applyEmotionDelta, deriveEmotionDelta, getEmotionalState } from './emotionalState.js';
import { selectContext, buildConversationSummary } from './contextManager.js';
import { buildCharacterPrompt } from './promptBuilder.js';
import { retrieveMemories, saveMemoryCandidates } from './memoryService.js';
import { limitResponse } from './responseLimit.js';
import { formatCompanionResponse } from './responseFormatter.js';
import { ollamaClient } from './ollamaClient.js';

export async function generateCompanionResponse({ repositories, character, conversation, clerkId, userMessage, signal, onToken, opening = false }) {
  const memories = await retrieveMemories(repositories.memories, {
    clerkId,
    characterId: conversation.characterId,
    query: `${userMessage || ''} ${character.name || ''}`,
  });
  const config = getGenerationConfig(character);
  const context = selectContext({ conversation, memories, character, budget: Math.max(400, config.contextWindow - 500) });
  const prompt = buildCharacterPrompt({ character, context, userMessage, opening });
  let streamed = '';
  const configuredModels = getOllamaModels();
  const modelCandidates = [...new Set([selectModel(character), configuredModels.alternative, configuredModels.fallback].filter(Boolean))];
  let result;
  let lastMissingModelError;
  for (const model of modelCandidates) {
    try {
      result = await ollamaClient.generate({
        prompt,
        character: { ...character, generation: { ...(character.generation || {}), model } },
        signal,
        onToken: (token) => {
          streamed += token;
          onToken?.(token);
        },
      });
      break;
    } catch (error) {
      if (signal?.aborted || error.code !== 'OLLAMA_MODEL_MISSING' || model === modelCandidates.at(-1)) throw error;
      lastMissingModelError = error;
    }
  }
  if (!result) throw lastMissingModelError || new Error('No Ollama model is configured');
  const content = limitResponse(
    formatCompanionResponse(result.text || streamed, { characterName: character.name }),
    config.responseCharacterLimit,
  );
  if (!content) throw new Error('Ollama returned an empty character response');

  const updatedEmotions = applyEmotionDelta(getEmotionalState(character), deriveEmotionDelta(userMessage));
  await repositories.characters.updateOne(
    { _id: character._id, clerkId },
    { $set: { 'personality.emotions': updatedEmotions, lastInteraction: new Date(), updatedAt: new Date() } },
  );
  if (!opening && userMessage) {
    await saveMemoryCandidates(repositories.memories, {
      clerkId,
      characterId: conversation.characterId,
      conversationId: conversation._id,
      sourceMessageId: conversation.messages?.at(-1)?.id,
      message: userMessage,
    });
  }
  if (conversation.messages?.length >= 18 && conversation.messages.length % 6 === 0) {
    await repositories.conversations.updateOne(
      { _id: conversation._id, clerkId },
      { $set: { summary: buildConversationSummary(conversation.messages), summaryUpdatedAt: new Date() } },
    );
  }
  return { content, model: result.model, memoriesUsed: memories.length, emotionState: updatedEmotions };
}

export function deterministicMessageId(seed, prefix = 'msg') {
  return `${prefix}_${crypto.createHash('sha256').update(String(seed)).digest('hex').slice(0, 24)}`;
}
