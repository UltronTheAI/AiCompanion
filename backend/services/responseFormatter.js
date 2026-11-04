function escapeRegExp(value) {
  return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function speakerMatches(text) {
  return [...String(text).matchAll(/(?:^|\n|\s)([A-Z][A-Za-z0-9 _-]{1,24}):\s*/g)];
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
  const hadCharacterLabel = Boolean(name && new RegExp(`^${escapeRegExp(name)}\\s*:\\s*`, 'i').test(value));
  if (hadCharacterLabel) value = value.replace(new RegExp(`^${escapeRegExp(name)}\\s*:\\s*`, 'i'), '');

  const labels = speakerMatches(value);
  if (hadCharacterLabel && labels.length >= 1) {
    value = value.slice(0, labels[0].index).trim();
  }

  if (name) value = value.replace(new RegExp(`^${escapeRegExp(name)}\\s*:\\s*`, 'i'), '');

  return value
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
