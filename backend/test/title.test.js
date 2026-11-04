import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateConversationTitle,
  normalizeConversationTitle,
  scheduleConversationTitleGeneration,
} from '../services/conversationTitleService.js';

const character = {
  _id: 'character_1',
  name: 'Priya',
  generation: { model: 'test-model' },
};

function createRepositories(overrides = {}) {
  const state = {
    _id: 'conversation_1',
    clerkId: 'user_1',
    title: 'Chat with Priya',
    titleSource: 'default',
    autoTitleEligible: true,
    titleGenerationStatus: 'idle',
    ...overrides,
  };
  const calls = [];
  const conversations = {
    updateOne: async (filter, update) => {
      calls.push({ filter, update });
      for (const [key, value] of Object.entries(filter)) {
        if (state[key] !== value) return { matchedCount: 0 };
      }
      Object.assign(state, update.$set || {});
      return { matchedCount: 1 };
    },
  };
  return { state, calls, repositories: { conversations } };
}

test('title normalization enforces concise output and removes labels', () => {
  assert.equal(normalizeConversationTitle('Title: "Late Night With Priya"', { character }), 'Late Night With Priya');
  assert.equal(normalizeConversationTitle('New Conversation', { character }), null);
  assert.ok(normalizeConversationTitle('One two three four five six seven eight', { character }).split(' ').length <= 6);
});

test('dedicated title generation uses the first user message and no roleplay prompt', async () => {
  let request;
  const title = await generateConversationTitle({
    character,
    firstUserMessage: 'Hey Priya, are you awake at 2 AM?',
    ollama: {
      chat: async (value) => {
        request = value;
        return { text: 'Late Night With Priya' };
      },
    },
  });
  assert.equal(title, 'Late Night With Priya');
  assert.equal(request.messages[0].role, 'system');
  assert.match(request.messages[0].content, /titles only/i);
  assert.match(request.messages[1].content, /Hey Priya/);
  assert.doesNotMatch(request.messages[0].content, /You are Priya/);
});

test('very short first messages use a deterministic title without calling the model', async () => {
  let called = false;
  const title = await generateConversationTitle({
    character,
    firstUserMessage: 'hi',
    ollama: { chat: async () => { called = true; return { text: 'wrong' }; } },
  });
  assert.equal(title, 'A Quick Hello');
  assert.equal(called, false);
});

test('simultaneous first-message title jobs claim once and persist once', async () => {
  const { state, calls, repositories } = createRepositories();
  let generationCalls = 0;
  const ollama = {
    chat: async () => {
      generationCalls += 1;
      await new Promise((resolve) => setTimeout(resolve, 5));
      return { text: 'Playing Chess Together' };
    },
  };
  const options = {
    repositories,
    conversationId: 'conversation_1',
    clerkId: 'user_1',
    character,
    firstUserMessage: 'Can we play chess?',
    requestId: 'request_1',
    ollama,
  };
  await Promise.all([
    scheduleConversationTitleGeneration(options),
    scheduleConversationTitleGeneration(options),
  ]);
  assert.equal(generationCalls, 1);
  assert.equal(calls[0].filter.clerkId, 'user_1');
  assert.equal(calls.filter((call) => call.update?.$set?.titleSource === 'generated').length, 1);
  assert.equal(state.title, 'Playing Chess Together');
  assert.equal(state.titleSource, 'generated');
});

test('manual titles are never overwritten', async () => {
  const { state, repositories } = createRepositories({ title: 'My Private Chat', titleSource: 'manual', autoTitleEligible: false, titleGenerationStatus: 'cancelled' });
  const result = await scheduleConversationTitleGeneration({
    repositories,
    conversationId: 'conversation_1',
    clerkId: 'user_1',
    character,
    firstUserMessage: 'Tell me about your childhood.',
    ollama: { chat: async () => ({ text: 'Getting to Know Priya' }) },
  });
  assert.equal(result.queued, false);
  assert.equal(state.title, 'My Private Chat');
});

test('invalid title output keeps the default title and marks the job failed', async () => {
  const { state, repositories } = createRepositories();
  await scheduleConversationTitleGeneration({
    repositories,
    conversationId: 'conversation_1',
    clerkId: 'user_1',
    character,
    firstUserMessage: 'I am feeling sad today.',
    ollama: { chat: async () => ({ text: 'New Conversation' }) },
  });
  assert.equal(state.title, 'Chat with Priya');
  assert.equal(state.titleGenerationStatus, 'failed');
});

test('title timeout does not interrupt chat and leaves the default title', async () => {
  const { state, repositories } = createRepositories();
  await scheduleConversationTitleGeneration({
    repositories,
    conversationId: 'conversation_1',
    clerkId: 'user_1',
    character,
    firstUserMessage: 'Tell me about your childhood.',
    ollama: { chat: async () => { const error = new Error('timeout'); error.code = 'OLLAMA_TIMEOUT'; throw error; } },
  });
  assert.equal(state.title, 'Chat with Priya');
  assert.equal(state.titleGenerationStatus, 'failed');
});

test('claim persistence failures are contained and do not create an unhandled job failure', async () => {
  const repositories = { conversations: { updateOne: async () => { throw new Error('LioranDB unavailable'); } } };
  const result = await scheduleConversationTitleGeneration({
    repositories,
    conversationId: 'conversation_claim_failure',
    clerkId: 'user_1',
    character,
    firstUserMessage: 'Can we play chess?',
    ollama: { chat: async () => ({ text: 'Playing Chess Together' }) },
  });
  assert.equal(result.queued, false);
  assert.match(result.error.message, /LioranDB/);
});

test('legacy conversations without auto-title metadata are not renamed', async () => {
  const { state, repositories } = createRepositories({ autoTitleEligible: undefined, titleGenerationStatus: undefined });
  const result = await scheduleConversationTitleGeneration({
    repositories,
    conversationId: 'legacy_conversation',
    clerkId: 'user_1',
    character,
    firstUserMessage: 'Tell me about your childhood.',
    ollama: { chat: async () => ({ text: 'Getting to Know Priya' }) },
  });
  assert.equal(result.queued, false);
  assert.equal(state.title, 'Chat with Priya');
});
