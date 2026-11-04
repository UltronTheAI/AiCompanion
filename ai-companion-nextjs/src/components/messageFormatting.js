function escapeRegExp(value) {
  return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function formatAssistantMessage(content, characterName) {
  let value = String(content || '').replace(/\r\n?/g, '\n').trim();
  const name = String(characterName || '').trim();
  if (!value || !name) return value;

  const characterMarker = new RegExp(`(?:^|\\n|\\s)Character\\s*:\\s*${escapeRegExp(name)}\\s*:?\\s*`, 'i');
  const namePattern = new RegExp(`^${escapeRegExp(name)}\\s*:\\s*`, 'i');
  const marker = value.match(characterMarker);
  if (marker) {
    value = value.slice((marker.index || 0) + marker[0].length).trim();
  } else if (namePattern.test(value)) {
    value = value.replace(namePattern, '');
  } else if (/^User\\s*:\\s*/i.test(value)) {
    value = value.replace(/^User\\s*:\\s*/i, '').trim();
  }

  const nextSpeaker = value.match(/(?:^|\n|\s)([A-Z][A-Za-z0-9 _-]{1,24}):\s*/);
  if (nextSpeaker) value = value.slice(0, nextSpeaker.index).trim();

  const actionPattern = /\b(?:smiles?|grins?|laughs?|chuckles?|sighs?|winks?|shrugs?|whispers?|leans?\s+in)(?:\s+[a-z]+(?:'[a-z]+)?(?:,)?){0,3}/gi;
  return value
    .split(/(\*(?!\*)[^*\n]+(?<!\*)\*(?!\*))/g)
    .map((part, index) => (index % 2 ? part : part.replace(actionPattern, (action) => {
      const capitalizedWord = action.search(/\s+[A-Z]/);
      const cleanAction = capitalizedWord > 0 ? action.slice(0, capitalizedWord) : action;
      const remainder = capitalizedWord > 0 ? action.slice(capitalizedWord) : '';
      return `*${cleanAction.trim()}*${remainder}`;
    })))
    .join(' ')
    .replace(/\s*(\*(?!\*)[^*\n]+(?<!\*)\*(?!\*))\s*/g, '\n\n$1\n\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
