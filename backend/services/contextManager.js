const estimateTokens = (text) => Math.ceil(String(text || '').length / 4);

function truncateForPrompt(text, maxCharacters) {
  const value = Array.from(String(text || ''));
  if (value.length <= maxCharacters) return value.join('');
  const head = Math.max(1, Math.floor(maxCharacters * 0.7));
  const tail = Math.max(1, maxCharacters - head - 24);
  return `${value.slice(0, head).join('')} … [middle omitted] … ${value.slice(-tail).join('')}`;
}

function promptMessage(message, maxCharacters) {
  return { ...message, content: truncateForPrompt(message.content, maxCharacters) };
}

export function selectContext({ conversation = {}, memories = [], character, budget = 1200, maxMessages = 12 } = {}) {
  const allMessages = (Array.isArray(conversation.messages) ? conversation.messages : [])
    .filter((message) => (message?.role === 'user' || message?.role === 'assistant') && String(message.content || '').trim());
  const pinnedIds = new Set(Array.isArray(conversation.pinnedMessages) ? conversation.pinnedMessages : []);
  const positions = new Map(allMessages.map((message, index) => [message.id, index]));
  const pinned = allMessages
    .filter((message) => pinnedIds.has(message.id))
    .slice(-6)
    .map((message) => promptMessage(message, 900));
  const pinnedIdsIncluded = new Set(pinned.map((message) => message.id));
  const recent = [];
  let used = estimateTokens(conversation.summary || '');

  for (let index = allMessages.length - 1; index >= 0 && recent.length < maxMessages; index -= 1) {
    const message = allMessages[index];
    if (pinnedIdsIncluded.has(message.id)) continue;
    const cost = estimateTokens(message.content) + 4;
    const isLatest = index === allMessages.length - 1;
    if (used + cost > budget && recent.length > 0 && !isLatest) break;
    const remainingCharacters = Math.max(240, (budget - used - 4) * 4);
    recent.unshift(promptMessage(message, remainingCharacters));
    used += Math.min(cost, estimateTokens(recent[0].content) + 4);
  }

  const history = [...pinned, ...recent]
    .filter((message, index, list) => list.findIndex((candidate) => candidate.id === message.id) === index)
    .sort((left, right) => (positions.get(left.id) ?? 0) - (positions.get(right.id) ?? 0));

  return {
    pinned,
    recent,
    history,
    memories: memories.slice(0, 8),
    summary: String(conversation.summary || '').trim(),
    characterName: character?.name || 'Character',
  };
}

export function buildConversationSummary(messages = [], maxCharacters = 900) {
  const meaningful = messages
    .filter((message) => (message.role === 'user' || message.role === 'assistant') && String(message.content || '').trim())
    .slice(-10);
  const summary = meaningful
    .map((message) => `${message.role === 'user' ? 'User' : 'Character'}: ${message.content}`)
    .join(' | ');
  return Array.from(summary).slice(0, maxCharacters).join('');
}

export function toOllamaMessages(context, userMessage, { opening = false } = {}) {
  const messages = context.history.map((message) => ({
    role: message.role,
    content: String(message.content || '').trim(),
  }));
  const latest = String(userMessage || '').trim();
  if (opening) return messages;
  const last = messages.at(-1);
  if (latest && !(last?.role === 'user' && last.content === latest)) {
    messages.push({ role: 'user', content: latest });
  }
  return messages;
}
