const DEFAULT_EMOTIONS = { happiness: 50, anger: 0, sadness: 0, excitement: 50, curiosity: 50 };

export function getEmotionalState(character = {}) {
  return { ...DEFAULT_EMOTIONS, ...(character.personality?.emotions || {}) };
}

export function deriveEmotionDelta(message = '') {
  const text = message.toLowerCase();
  const delta = {};
  if (/love|adore|sweet|happy|wonderful|miss you|thank/.test(text)) {
    delta.happiness = 5;
    delta.excitement = 4;
  }
  if (/kiss|date|flirt|beautiful|handsome|attracted|touch/.test(text)) {
    delta.excitement = 8;
    delta.happiness = 3;
  }
  if (/angry|hate|annoyed|betray|lie/.test(text)) delta.anger = 8;
  if (/sad|lonely|hurt|cry|lost/.test(text)) delta.sadness = 7;
  if (/why|how|tell me|curious|wonder/.test(text)) delta.curiosity = 6;
  return delta;
}

export function applyEmotionDelta(state, delta) {
  return Object.fromEntries(Object.entries(state).map(([key, value]) => {
    const change = delta[key] || 0;
    return [key, Math.min(100, Math.max(0, Number(value) + change))];
  }));
}

export function dominantEmotions(state) {
  return Object.entries(state)
    .filter(([, value]) => Number(value) >= 65)
    .sort(([, left], [, right]) => right - left)
    .slice(0, 3)
    .map(([name]) => name);
}
