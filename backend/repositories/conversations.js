import { BaseRepository } from './base.js';

export class ConversationsRepository extends BaseRepository {
  findByIdForOwner(id, clerkId) {
    return this.findOne({ _id: id, clerkId });
  }

  listByOwner(clerkId, characterId) {
    const filter = { clerkId, ...(characterId ? { characterId } : {}) };
    return this.find(filter, {
      projection: {
        _id: 1,
        userId: 1,
        clerkId: 1,
        characterId: 1,
        title: 1,
        titleSource: 1,
        titleGenerated: 1,
        autoTitleEligible: 1,
        titleGenerationStatus: 1,
        createdAt: 1,
        updatedAt: 1,
        messageCount: 1,
        pinnedMessages: 1,
      },
      sort: { updatedAt: -1 },
    }).toArray();
  }
}

