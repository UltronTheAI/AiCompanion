import { normalizeDocument } from '../db/values.js';

export class MessagesRepository {
  constructor(conversationsRepository) {
    this.conversations = conversationsRepository;
  }

  append(conversationId, message, options) {
    const update = {
      $push: { messages: message },
      $inc: { messageCount: 1 },
      $set: { updatedAt: new Date() },
    };
    return options
      ? this.conversations.updateOne({ _id: conversationId }, update, options)
      : this.conversations.updateOne({ _id: conversationId }, update);
  }

  async updateAt(conversationId, messages) {
    return this.conversations.updateOne(
      { _id: conversationId },
      { $set: { messages: normalizeDocument(messages), updatedAt: new Date() } },
    );
  }

  clear(conversationId) {
    return this.conversations.updateOne(
      { _id: conversationId },
      {
        $set: { messages: [], messageCount: 0, updatedAt: new Date() },
        $unset: { summary: true, summaryUpdatedAt: true },
      },
    );
  }
}

