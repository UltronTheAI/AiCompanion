function escapeRegExp(value) {
  return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function speakerMatches(text) {
  return [...String(text).matchAll(/(?:^|\n|\s)([A-Z][A-Za-z0-9 _-]{1,24}):\s*/g)];
}

function wrapUnformattedActions(text) {
  const actionPattern = /\b(?:smiles?|grins?|laughs?|chuckles?|sighs?|winks?|shrugs?|whispers?|leans?\s+in)(?:\s+[a-z]+(?:'[a-z]+)?(?:,)?){0,3}/gi;
  return text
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

/** Keep a small-model response to one character turn when it emits a transcript. */
export function formatCompanionResponse(text, { characterName } = {}) {
  let value = String(text || '')
    .replace(/\r\n?/g, '\n')
    .replace(/^\s*```(?:markdown|md|text)?\s*/i, '')
    .replace(/\s*```\s*$/i, '')
    .trim();

  if (!value) return '';

  const name = String(characterName || '').trim();
  const characterMarker = name
    ? new RegExp(`(?:^|\\n|\\s)Character\\s*:\\s*${escapeRegExp(name)}\\s*:?\\s*`, 'i')
    : null;
  const leadingCharacterLabel = name
    ? new RegExp(`^${escapeRegExp(name)}\\s*:\\s*`, 'i')
    : null;

  if (characterMarker?.test(value)) {
    const marker = value.match(characterMarker);
    value = value.slice((marker?.index || 0) + (marker?.[0].length || 0)).trim();
  } else if (leadingCharacterLabel?.test(value)) {
    value = value.replace(leadingCharacterLabel, '');
  } else if (/^User\s*:\s*/i.test(value)) {
    value = value.replace(/^User\s*:\s*/i, '').trim();
  }

  const labels = speakerMatches(value);
  const nextSpeaker = labels.find((label) => !name || label[1].toLowerCase() !== name.toLowerCase());
  if (nextSpeaker) value = value.slice(0, nextSpeaker.index).trim();
  if (leadingCharacterLabel) value = value.replace(leadingCharacterLabel, '').trim();

  value = value
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return wrapUnformattedActions(value);
}
