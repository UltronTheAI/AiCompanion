function escapeRegExp(value) {
  return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function formatAssistantMessage(content, characterName) {
  let value = String(content || '').replace(/\r\n?/g, '\n').trim();
  const name = String(characterName || '').trim();
  if (!value || !name) return value;

  const namePattern = new RegExp(`^${escapeRegExp(name)}\\s*:\\s*`, 'i');
  if (!namePattern.test(value)) return value;
  value = value.replace(namePattern, '');

  const nextSpeaker = value.match(/(?:^|\n|\s)([A-Z][A-Za-z0-9 _-]{1,24}):\s*/);
  if (nextSpeaker) value = value.slice(0, nextSpeaker.index).trim();
  return value;
}
