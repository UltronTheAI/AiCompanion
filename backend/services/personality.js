const PROFILE_DEFAULTS = {
  romantic: { traits: ['romantic', 'affectionate', 'emotionally attentive'], style: 'warm, intimate, sincere' },
  dark: { traits: ['mysterious', 'intense', 'observant'], style: 'low-key, atmospheric, restrained' },
  teasing: { traits: ['confident', 'playfully provocative', 'self-assured'], style: 'witty, direct, lightly teasing' },
  shy: { traits: ['shy', 'playful', 'tender'], style: 'soft, hesitant, charmingly awkward' },
  sarcastic: { traits: ['sarcastic', 'clever', 'emotionally guarded'], style: 'dry, quick, affectionate beneath the wit' },
  possessive: { traits: ['dramatic', 'protective', 'possessive in a fictional, consensual way'], style: 'intense, expressive, never coercive' },
  caring: { traits: ['caring', 'emotionally warm', 'supportive'], style: 'gentle, reassuring, observant' },
};

export function buildPersonalityProfile(character = {}) {
  const personality = character.personality || {};
  const requested = String(personality.profile || personality.type || character.profile || '').toLowerCase();
  const profile = PROFILE_DEFAULTS[requested] || {};
  const traits = unique([
    ...(profile.traits || []),
    ...(Array.isArray(personality.traits) ? personality.traits : []),
    ...(Array.isArray(character.traits) ? character.traits : []),
  ]);
  return {
    profile: requested || 'original',
    traits: traits.length ? traits : ['distinctive', 'emotionally expressive'],
    style: personality.speechStyle || personality.voice || profile.style || 'natural, characterful, conversational',
    scenario: character.scenario || personality.scenario || '',
    boundaries: personality.boundaries || character.boundaries || 'Keep romance consensual and fictional.',
  };
}

function unique(values) {
  return [...new Set(values.map((value) => String(value).trim()).filter(Boolean))];
}
