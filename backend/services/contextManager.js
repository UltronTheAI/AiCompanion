const estimateTokens = (text) => Math.ceil(String(text || '').length / 4);

export function selectContext({ conversation = {}, memories = [], character, budget = 1450 } = {}) {
  const allMessages = Array.isArray(conversation.messages) ? conversation.messages : [];
  const pinnedIds = new Set(conversation.pinnedMessages || []);
  const pinned = allMessages.filter((message) => pinnedIds.has(message.id)).slice(-6);
  const recent = [];
  let used = estimateTokens(conversation.summary || '');
  for (let index = allMessages.length - 1; index >= 0; index -= 1) {
    const message = allMessages[index];
    if (pinnedIds.has(message.id)) continue;
    const cost = estimateTokens(message.content) + 4;
    if (used + cost > budget) break;
    recent.unshift(message);
    used += cost;
  }
  return { pinned, recent, memories: memories.slice(0, 8), summary: conversation.summary || '', characterName: character?.name || 'Character' };
}

export function buildConversationSummary(messages = [], maxCharacters = 900) {
  const meaningful = messages.filter((message) => message.role === 'user' || message.role === 'assistant').slice(-10);
  const summary = meaningful.map((message) => `${message.role === 'user' ? 'User' : 'Character'}: ${message.content}`).join(' | ');
  return Array.from(summary).slice(0, maxCharacters).join('');
}
