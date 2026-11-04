import test from 'node:test';
import assert from 'node:assert/strict';
import { OllamaClient } from '../services/ollamaClient.js';
import { selectContext, toOllamaMessages } from '../services/contextManager.js';
import { generateCompanionResponse } from '../services/companionService.js';
import { formatCompanionResponse } from '../services/responseFormatter.js';

const character = {
  _id: 'character_1',
  name: 'Priya',
  age: 23,
  description: 'A confident, witty fictional companion.',
  interests: ['chess', 'late-night conversations'],
  scenario: 'Two people building trust through playful conversation.',
  personality: { profile: 'teasing' },
  generation: { model: 'test-model', contextWindow: 2048, maxGeneratedTokens: 220, responseCharacterLimit: 500 },
};

function repositories() {
  return {
    memories: {
      listForCharacter: async () => [],
      insertOne: async () => ({ acknowledged: true }),
    },
    characters: { updateOne: async () => ({ acknowledged: true }) },
    conversations: { updateOne: async () => ({ acknowledged: true }) },
  };
}

function conversation(messages = []) {
  return { _id: 'conversation_1', characterId: 'character_1', messages, pinnedMessages: [] };
}

function result(text, doneReason = 'stop') {
  return { text, model: 'test-model', doneReason, stats: { promptEvalCount: 20, evalCount: 12 } };
}

test('context preserves chronological roles and does not duplicate the latest user turn', () => {
  const messages = [
    { id: '1', role: 'assistant', content: 'Welcome back.' },
    { id: '2', role: 'user', content: 'I want to play chess.' },
    { id: '3', role: 'assistant', content: 'Choose your color.' },
    { id: '4', role: 'user', content: 'I want white.' },
  ];
  const context = selectContext({ conversation: conversation(messages), character, budget: 1000, maxMessages: 12 });
  const ollamaMessages = toOllamaMessages(context, 'I want white.');
  assert.deepEqual(ollamaMessages.map((message) => message.role), ['assistant', 'user', 'assistant', 'user']);
  assert.equal(ollamaMessages.filter((message) => message.content === 'I want white.').length, 1);
  assert.equal(ollamaMessages[1].content, 'I want to play chess.');
});

test('formatter removes transcript labels and preserves readable roleplay actions', () => {
  const formatted = formatCompanionResponse(
    'User: hi Character: Priya smiles sweetly, playfully I\'ve been waiting for you. laughs softly Anyway, choose your color.',
    { characterName: 'Priya' },
  );
  assert.equal(formatted, '*smiles sweetly, playfully*\n\nI\'ve been waiting for you.\n\n*laughs softly*\n\nAnyway, choose your color.');
});

test('chat client parses Ollama chat content and generation statistics', async () => {
  let request;
  const client = new OllamaClient({
    baseUrl: 'http://ollama.test',
    fetchImpl: async (url, options) => {
      request = { url, options };
      const body = [
        JSON.stringify({ message: { role: 'assistant', content: 'Hello' }, done: false }),
        JSON.stringify({ message: { role: 'assistant', content: ' there.' }, done: true, done_reason: 'stop', prompt_eval_count: 4, eval_count: 3 }),
      ].join('\n');
      return new Response(body, { status: 200, headers: { 'content-type': 'application/x-ndjson' } });
    },
  });
  const response = await client.chat({ messages: [{ role: 'user', content: 'Hi' }], character });
  const body = JSON.parse(request.options.body);
  assert.equal(request.url, 'http://ollama.test/api/chat');
  assert.equal(body.stream, true);
  assert.deepEqual(body.messages, [{ role: 'user', content: 'Hi' }]);
  assert.equal(response.text, 'Hello there.');
  assert.equal(response.stats.evalCount, 3);
});

test('empty output gets one corrective retry and only the valid response is emitted', async () => {
  const calls = [];
  const emitted = [];
  const fakeOllama = {
    chat: async ({ messages }) => {
      calls.push(messages);
      return result(calls.length === 1 ? '   ' : '*leans closer* I hear you.');
    },
  };
  const response = await generateCompanionResponse({
    repositories: repositories(),
    character,
    conversation: conversation([{ id: 'u1', role: 'user', content: 'I feel sad.' }]),
    clerkId: 'user_1',
    userMessage: 'I feel sad.',
    requestId: 'test-empty-retry',
    ollama: fakeOllama,
    onToken: (token) => emitted.push(token),
  });
  assert.equal(calls.length, 2);
  assert.match(calls[1][0].content, /Generation correction/);
  assert.equal(response.content, '*leans closer*\n\nI hear you.');
  assert.equal(emitted.join(''), response.content);
});

test('near-duplicate output gets one corrective retry', async () => {
  const calls = [];
  const fakeOllama = {
    chat: async () => {
      calls.push(true);
      return result(calls.length === 1 ? 'Welcome back, Ravi. I was waiting for you tonight.' : 'Chess sounds fun. You can choose white, and I will take black.');
    },
  };
  const response = await generateCompanionResponse({
    repositories: repositories(),
    character,
    conversation: conversation([{ id: 'a1', role: 'assistant', content: 'Welcome back, Ravi. I was waiting for you tonight.' }]),
    clerkId: 'user_1',
    userMessage: 'Can we play chess?',
    requestId: 'test-repeat-retry',
    ollama: fakeOllama,
  });
  assert.equal(calls.length, 2);
  assert.match(response.content, /Chess sounds fun/);
});

test('two invalid outputs fail without producing a persistable response', async () => {
  let characterUpdates = 0;
  const repos = repositories();
  repos.characters.updateOne = async () => { characterUpdates += 1; };
  const fakeOllama = { chat: async () => result('...') };
  await assert.rejects(
    generateCompanionResponse({
      repositories: repos,
      character,
      conversation: conversation([{ id: 'u1', role: 'user', content: 'Hello' }]),
      clerkId: 'user_1',
      userMessage: 'Hello',
      requestId: 'test-invalid-failure',
      ollama: fakeOllama,
    }),
    (error) => error.code === 'COMPANION_INVALID_RESPONSE',
  );
  assert.equal(characterUpdates, 0);
});

test('scenario turns use the latest message and keep character context stable', async () => {
  const scenarios = [
    'Hi there.',
    'I kissed you.',
    'Can we play chess?',
    'I am feeling sad.',
    'What were we talking about?',
    'Let us talk about music instead.',
  ];
  const conversationState = conversation([
    { id: 'old-1', role: 'user', content: 'We were discussing chess.' },
    { id: 'old-2', role: 'assistant', content: 'You still owe me a rematch.' },
  ]);
  const fakeOllama = {
    chat: async ({ messages }) => {
      const latest = messages.at(-1);
      assert.equal(latest.role, 'user');
      assert.equal(messages.filter((message) => message.role === 'user' && message.content === latest.content).length, 1);
      assert.equal(messages[0].role, 'system');
      assert.match(messages[0].content, /Priya/);
      assert.match(messages[0].content, /confident|playfully|witty/i);
      return result(`I heard you: ${latest.content}`);
    },
  };

  for (const latestMessage of scenarios) {
    const response = await generateCompanionResponse({
      repositories: repositories(),
      character,
      conversation: conversationState,
      clerkId: 'user_1',
      userMessage: latestMessage,
      requestId: `test-scenario-${latestMessage.slice(0, 5)}`,
      ollama: fakeOllama,
    });
    assert.match(response.content, new RegExp(latestMessage.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
});

test('long conversations remain bounded while retaining the latest turn', () => {
  const messages = Array.from({ length: 40 }, (_, index) => ({
    id: `message-${index}`,
    role: index % 2 ? 'assistant' : 'user',
    content: `Turn ${index}: a concise piece of conversation context.`,
  }));
  messages.push({ id: 'latest', role: 'user', content: 'The latest question matters most.' });
  const context = selectContext({ conversation: conversation(messages), character, budget: 500, maxMessages: 8 });
  const ollamaMessages = toOllamaMessages(context, 'The latest question matters most.');
  assert.ok(ollamaMessages.length <= 9);
  assert.equal(ollamaMessages.at(-1).content, 'The latest question matters most.');
});

test('malformed Ollama streams fail clearly', async () => {
  const client = new OllamaClient({
    baseUrl: 'http://ollama.test',
    fetchImpl: async () => new Response('{not-json}\n', { status: 200 }),
  });
  await assert.rejects(
    client.chat({ messages: [{ role: 'user', content: 'Hi' }], character }),
    (error) => error.code === 'OLLAMA_PROTOCOL',
  );
});

test('Ollama connection failures are classified for the API layer', async () => {
  const client = new OllamaClient({
    baseUrl: 'http://ollama.test',
    fetchImpl: async () => { throw new Error('connection refused'); },
  });
  await assert.rejects(
    client.chat({ messages: [{ role: 'user', content: 'Hi' }], character }),
    (error) => error.code === 'OLLAMA_CONNECTION' && error.status === 503,
  );
});
