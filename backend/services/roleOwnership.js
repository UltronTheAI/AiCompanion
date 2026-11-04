const USER_ACTION_VERBS = [
  'apologizes?', 'asks?', 'backs?', 'blushes?', 'bows?', 'closes?', 'cries?', 'decides?',
  'feels?', 'grabs?', 'hugs?', 'kisses?', 'laughs?', 'leans?', 'looks?', 'moves?', 'nods?',
  'pulls?', 'reaches?', 'replies?', 'runs?', 'says?', 'sits?', 'smiles?', 'stands?',
  'steps?', 'stares?', 'thinks?', 'touches?', 'turns?', 'walks?', 'whispers?', 'winks?',
];

function escapeRegExp(value) {
  return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function usableName(value) {
  const name = String(value || '').trim();
  return name && !/^(?:the user|user|you|human)$/i.test(name) ? name : '';
}

function speakerLabels(text) {
  return [...String(text || '').matchAll(/(?:^|\n)\s*([A-Za-z][A-Za-z0-9_-]{0,30})\s*:\s+/g)]
    .map((match) => ({ name: match[1], index: match.index ?? 0 }));
}

function hasUserAction(text, userName) {
  const verbPattern = USER_ACTION_VERBS.join('|');
  const value = String(text || '');
  const name = usableName(userName);
  const subjects = [
    ...(name ? [escapeRegExp(name)] : []),
    'you',
  ];
  return subjects.some((subject) => {
    const subjectPattern = new RegExp(`(?:^|[\\n*;.!?])\\s*(?:then\\s+)?${subject}(?:\\s+|,\\s+)(?:[a-z]+,?\\s+){0,2}(?:${verbPattern})\\b`, 'i');
    return subjectPattern.test(value);
  });
}

/**
 * Conservative role-boundary validation. Mentioning Ravi as the recipient of
 * Priya's words is valid; assigning Ravi a speech turn or a new action is not.
 */
export function validateCharacterOwnership(text, { characterName, userName } = {}) {
  const value = String(text || '').trim();
  const character = usableName(characterName);
  const user = usableName(userName);
  const violations = [];
  const labels = speakerLabels(value);

  for (const label of labels) {
    if (/^(?:user|you|human)$/i.test(label.name) || (user && label.name.toLowerCase() === user.toLowerCase())) {
      violations.push('user_speaker_label');
    } else if (character && label.name.toLowerCase() !== character.toLowerCase()) {
      violations.push('unknown_speaker_label');
    }
  }

  if (user && new RegExp(`(?:^|\\n|\\s)(?:User|You|Human|${escapeRegExp(user)})\\s*:\\s+`, 'i').test(value)) {
    violations.push('user_speaker_label');
  }

  if (hasUserAction(value, user)) violations.push('user_action_narration');

  const uniqueViolations = [...new Set(violations)];
  return { valid: uniqueViolations.length === 0, violations: uniqueViolations };
}
