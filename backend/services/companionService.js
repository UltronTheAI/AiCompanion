import crypto from 'node:crypto';
import { getGenerationConfig, getOllamaModels, selectModel } from './generationConfig.js';
import { applyEmotionDelta, deriveEmotionDelta, getEmotionalState } from './emotionalState.js';
import { selectContext, buildConversationSummary, toOllamaMessages } from './contextManager.js';
import { buildCharacterSystemPrompt } from './promptBuilder.js';
import { retrieveMemories, saveMemoryCandidates } from './memoryService.js';
import { limitResponse } from './responseLimit.js';
import { formatCompanionResponse } from './responseFormatter.js';
import { isNearDuplicate, isValidResponse, recentAssistantResponses } from './responseQuality.js';
import { ollamaClient } from './ollamaClient.js';

function createQualityError(reason) {
  const error = new Error(`Ollama returned an unusable character response after one retry: ${reason}`);
  error.code = reason === 'repetition' ? 'COMPANION_REPETITION' : 'COMPANION_INVALID_RESPONSE';
  error.status = 502;
  return error;
}

function retryInstruction(reason) {
  if (reason === 'repetition') {
    return 'The previous draft was too similar to a recent character reply. Answer the latest user message with different wording and one concrete detail from it. Do not greet unless the user is currently greeting you.';
  }
  if (reason === 'truncated') {
    return 'The previous draft stopped prematurely. Give a complete, concise response within the character limit. Do not continue a sentence beyond the limit.';
  }
  return 'The previous draft was empty or unusable. Return one relevant, non-empty character response to the latest user message now.';
}

function emitFinalResponse(onToken, content) {
  if (!onToken) return;
  const value = String(content || '');
  for (let index = 0; index < value.length; index += 28) onToken(value.slice(index, index + 28));
}

function logGeneration({ requestId, model, attempt, durationMs, result, outcome, reason }) {
  console.info(JSON.stringify({
    event: 'companion_generation',
    requestId,
    model,
    attempt,
    durationMs,
    outcome,
    reason,
    promptTokens: result?.stats?.promptEvalCount ?? null,
    generatedTokens: result?.stats?.evalCount ?? null,
  }));
}

function buildChatRequest({ character, context, userMessage, opening, correction }) {
  const messages = [{
    role: 'system',
    content: buildCharacterSystemPrompt({ character, context, opening, correction }),
  }, ...toOllamaMessages(context, userMessage, { opening })];
  if (opening && messages.length === 1) {
    messages.push({ role: 'user', content: 'Begin the conversation naturally now.' });
  }
  return messages;
}

export async function generateCompanionResponse({
  repositories,
  character,
  conversation,
  clerkId,
  userMessage,
  signal,
  onToken,
  opening = false,
  requestId = `req_${crypto.randomUUID()}`,
  ollama = ollamaClient,
}) {
  const startedAt = Date.now();
  const memories = await retrieveMemories(repositories.memories, {
    clerkId,
    characterId: conversation.characterId,
    query: `${userMessage || ''} ${character.name || ''}`,
  });
  const config = getGenerationConfig(character);
  const baseContextBudget = Math.max(500, config.contextWindow - 800);
  const configuredModels = getOllamaModels();
  const modelCandidates = [...new Set([selectModel(character), configuredModels.alternative, configuredModels.fallback].filter(Boolean))];
  const previousAssistantResponses = recentAssistantResponses(conversation.messages);
  let lastMissingModelError;

  for (const model of modelCandidates) {
    let compactContext = false;
    let correction = '';

    for (let attempt = 1; attempt <= 2; attempt += 1) {
      const context = selectContext({
        conversation,
        memories,
        character,
        budget: compactContext ? Math.max(360, Math.floor(baseContextBudget * 0.58)) : baseContextBudget,
        maxMessages: compactContext ? Math.max(4, Math.floor(config.maxContextMessages * 0.65)) : config.maxContextMessages,
      });
      const requestMessages = buildChatRequest({ character, context, userMessage, opening, correction });
      const modelCharacter = { ...character, generation: { ...(character.generation || {}), model } };
      const attemptStartedAt = Date.now();
      let result;

      try {
        result = await ollama.chat({ messages: requestMessages, character: modelCharacter, signal });
      } catch (error) {
        if (error.code === 'OLLAMA_CONTEXT_LENGTH' && !compactContext && attempt === 1) {
          compactContext = true;
          correction = 'Use the compacted conversation context and answer the latest message directly.';
          continue;
        }
        if (signal?.aborted) throw error;
        if (error.code === 'OLLAMA_MODEL_MISSING' && model !== modelCandidates.at(-1)) {
          lastMissingModelError = error;
          break;
        }
        throw error;
      }

      const formatted = formatCompanionResponse(result.text, { characterName: character.name });
      const content = limitResponse(formatted, config.responseCharacterLimit);
      const truncated = result.doneReason === 'length' && !/[.!?…*]$/u.test(content.trim());
      const duplicate = isNearDuplicate(content, previousAssistantResponses, config.repetitionSimilarityThreshold);
      const valid = isValidResponse(content);
      const reason = !valid ? 'empty' : duplicate ? 'repetition' : truncated ? 'truncated' : null;
      logGeneration({
        requestId,
        model,
        attempt,
        durationMs: Date.now() - attemptStartedAt,
        result,
        outcome: reason ? 'retry' : 'success',
        reason,
      });

      if (valid && !duplicate && !truncated) {
        emitFinalResponse(onToken, content);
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
        console.info(JSON.stringify({
          event: 'companion_request_complete',
          requestId,
          model,
          totalDurationMs: Date.now() - startedAt,
          memoriesUsed: memories.length,
        }));
        return { content, model, memoriesUsed: memories.length, emotionState: updatedEmotions, stats: result.stats };
      }

      if (attempt === 2) throw createQualityError(reason || 'invalid');
      correction = retryInstruction(reason || 'invalid');
    }
  }

  throw lastMissingModelError || new Error('No Ollama model is configured');
}

export function deterministicMessageId(seed, prefix = 'msg') {
  return `${prefix}_${crypto.createHash('sha256').update(String(seed)).digest('hex').slice(0, 24)}`;
}
