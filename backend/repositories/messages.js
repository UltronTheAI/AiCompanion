import { normalizeDocument } from '../db/values.js';

export class MessagesRepository {
  constructor(conversationsRepository) {
    this.conversations = conversationsRepository;
  }

  append(conversationId, message) {
    return this.conversations.updateOne(
      { _id: conversationId },
      {
        $push: { messages: message },
        $inc: { messageCount: 1 },
        $set: { updatedAt: new Date() },
      },
    );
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
      { $set: { messages: [], messageCount: 0, updatedAt: new Date() } },
    );
  }
}

