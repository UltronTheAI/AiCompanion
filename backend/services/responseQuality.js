function comparisonText(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[*_`>#-]/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function words(value) {
  return comparisonText(value).split(' ').filter(Boolean);
}

export function isValidResponse(value) {
  const text = String(value || '').trim();
  return text.length > 0 && /[\p{L}\p{N}]/u.test(text) && !/^(?:[.!?…*_\-]+)$/u.test(text);
}

export function responseSimilarity(left, right) {
  const leftWords = words(left);
  const rightWords = words(right);
  if (!leftWords.length || !rightWords.length) return 0;
  const leftSet = new Set(leftWords);
  const rightSet = new Set(rightWords);
  const overlap = [...leftSet].filter((word) => rightSet.has(word)).length;
  const jaccard = overlap / new Set([...leftSet, ...rightSet]).size;
  const lengthSimilarity = Math.min(leftWords.length, rightWords.length) / Math.max(leftWords.length, rightWords.length);
  return (jaccard * 0.7) + (lengthSimilarity * 0.3);
}

export function isNearDuplicate(candidate, previousResponses = [], threshold = 0.86) {
  const normalizedCandidate = comparisonText(candidate);
  if (!normalizedCandidate) return false;
  return previousResponses.some((previous) => {
    const normalizedPrevious = comparisonText(previous);
    if (!normalizedPrevious) return false;
    if (normalizedCandidate === normalizedPrevious) return true;
    if (normalizedCandidate.length < 40 || normalizedPrevious.length < 40) return false;
    return responseSimilarity(normalizedCandidate, normalizedPrevious) >= threshold;
  });
}

export function recentAssistantResponses(messages = [], limit = 5) {
  return messages
    .filter((message) => message?.role === 'assistant' && isValidResponse(message.content))
    .slice(-limit)
    .map((message) => message.content);
}
