import { newDocumentId } from '../db/values.js';

const MEMORY_PATTERNS = [
  { pattern: /(?:remember that|important:?)\s+(.+)/i, type: 'event', importance: 5 },
  { pattern: /(?:i (?:like|love|prefer|enjoy|hate|dislike))\s+(.+)/i, type: 'preference', importance: 4 },
  { pattern: /(?:my favorite (?:is|thing is))\s+(.+)/i, type: 'preference', importance: 4 },
];

export async function retrieveMemories(memoriesRepository, { clerkId, characterId, query = '' } = {}) {
  const records = await memoriesRepository.listForCharacter(clerkId, characterId, 50);
  const terms = tokenize(query);
  return records
    .map((memory) => ({ memory, score: scoreMemory(memory, terms) }))
    .sort((left, right) => right.score - left.score || Number(right.memory.importance || 0) - Number(left.memory.importance || 0))
    .slice(0, 8)
    .map(({ memory }) => memory);
}

export function extractMemoryCandidates(message) {
  return MEMORY_PATTERNS.flatMap(({ pattern, type, importance }) => {
    const match = String(message || '').match(pattern);
    if (!match?.[1]) return [];
    const content = match[0].trim().replace(/[.!?]+$/, '').slice(0, 300);
    return [{ content, type, importance }];
  });
}

export async function saveMemoryCandidates(memoriesRepository, { clerkId, characterId, conversationId, sourceMessageId, message }) {
  const candidates = extractMemoryCandidates(message);
  for (const candidate of candidates) {
    const id = newDocumentId();
    await memoriesRepository.insertOne({
      _id: id,
      clerkId,
      characterId,
      conversationId,
      sourceMessageId,
      active: true,
      keywords: tokenize(candidate.content).slice(0, 12),
      createdAt: new Date(),
      updatedAt: new Date(),
      ...candidate,
    }, { idempotencyKey: `memory:${clerkId}:${characterId}:${sourceMessageId}:${candidate.type}` });
  }
  return candidates.length;
}

function tokenize(value) {
  return [...new Set(String(value || '').toLowerCase().match(/[a-z0-9']{3,}/g) || [])];
}

function scoreMemory(memory, terms) {
  const memoryTerms = new Set([...(memory.keywords || []), ...tokenize(memory.content)]);
  return terms.reduce((score, term) => score + (memoryTerms.has(term) ? 3 : 0), Number(memory.importance || 0));
}
