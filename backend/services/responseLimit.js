export function limitResponse(text, maxCharacters = 500) {
  const normalized = String(text || '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  const value = Array.from(normalized);
  if (value.length <= maxCharacters) return value.join('');

  const allowed = Math.max(1, maxCharacters - 1);
  const candidate = value.slice(0, allowed).join('');
  const boundary = Math.max(
    candidate.search(/[.!?…](?=[^.!?…]*$)/),
    candidate.lastIndexOf(' '),
  );
  const clipped = boundary > Math.floor(allowed * 0.55)
    ? candidate.slice(0, boundary + (/[.!?…]/.test(candidate[boundary]) ? 1 : 0))
    : candidate;
  return `${clipped.replace(/[\s*]+$/, '').trim()}…`;
}
