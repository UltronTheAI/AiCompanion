import { limitResponse } from './responseLimit.js';

export function startResponseStream(res) {
  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  res.write(': companion stream started\n\n');
}

export function writeResponseEvent(res, event, data) {
  if (res.writableEnded) return;
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

export function createTokenSink(res, maxCharacters = 500) {
  let emitted = '';
  return (token) => {
    if (res.writableEnded || Array.from(emitted).length >= maxCharacters) return;
    const remaining = maxCharacters - Array.from(emitted).length;
    const chunk = Array.from(String(token || '')).slice(0, remaining).join('');
    emitted += chunk;
    if (chunk) writeResponseEvent(res, 'token', chunk);
  };
}

export function finalStreamText(text, maxCharacters = 500) {
  return limitResponse(text, maxCharacters);
}
