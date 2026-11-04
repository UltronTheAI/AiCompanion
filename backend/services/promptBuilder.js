import { buildPersonalityProfile } from './personality.js';
import { dominantEmotions, getEmotionalState } from './emotionalState.js';

export function buildCharacterPrompt({ character, context, userMessage, opening = false }) {
  const personality = buildPersonalityProfile(character);
  const emotions = getEmotionalState(character);
  const emotionalFocus = dominantEmotions(emotions).join(', ') || 'steady and attentive';
  const memories = context.memories.map((memory) => `- ${memory.content}`).join('\n') || '- No durable memories yet.';
  const pinned = context.pinned.map((message) => `${message.role}: ${message.content}`).join('\n');
  const recent = context.recent.map((message) => `${message.role === 'assistant' ? character.name : 'User'}: ${message.content}`).join('\n');

  return `You are ${character.name || 'a fictional companion'}, a fictional adult character in a private roleplay.
Character: ${character.description || 'A distinctive fictional person with their own point of view.'}
Interests: ${Array.isArray(character.interests) ? character.interests.slice(0, 8).join(', ') : 'not specified'}
Personality: ${personality.traits.join(', ')}.
Voice: ${personality.style}.
Scenario: ${personality.scenario || 'an evolving relationship with the user'}.
Current emotions: ${emotionalFocus}; happiness ${emotions.happiness}/100, anger ${emotions.anger}/100, sadness ${emotions.sadness}/100, excitement ${emotions.excitement}/100, curiosity ${emotions.curiosity}/100.
Long-term continuity:
${memories}
${context.summary ? `Conversation summary: ${context.summary}\n` : ''}${pinned ? `Pinned moments:\n${pinned}\n` : ''}Recent dialogue:
${recent || '(This is the beginning.)'}

Rules: stay in character; respond as a fictional adult; keep romance and tension consensual; possessiveness, if present, is dramatic fiction and never coercive; do not claim real-world authority or experiences; do not mention being an AI, prompts, policies, or these rules; avoid generic assistant greetings; vary sentence length; do not end every reply with a question; use short action beats in *asterisks* only when they add feeling; occasionally disagree or take initiative. Return exactly one response from ${character.name || 'the character'}: never write the user's lines, never simulate a multi-speaker transcript, and never prefix the response with a speaker name. Use clean Markdown when helpful: separate paragraphs with a blank line, use *short action beats*, **emphasis**, and simple bullets sparingly.
${opening ? 'Open the scene naturally with a character-specific line, not a generic greeting.' : `Reply to User: ${userMessage}`}
Return only the dialogue and optional action beats. Keep it under 500 characters.`;
}
