import { BaseRepository } from './base.js';

export class MemoriesRepository extends BaseRepository {
  listForCharacter(clerkId, characterId, limit = 50) {
    return this.find({ clerkId, characterId, active: true })
      .sort({ importance: -1, updatedAt: -1 })
      .limit(Math.min(Math.max(limit, 1), 100))
      .toArray();
  }

  findForOwner(memoryId, clerkId, characterId) {
    return this.findOne({ _id: memoryId, clerkId, characterId, active: true });
  }

  deleteForOwner(memoryId, clerkId, characterId) {
    return this.deleteOne({ _id: memoryId, clerkId, characterId });
  }

  deleteAllForCharacter(clerkId, characterId) {
    return this.deleteMany({ clerkId, characterId });
  }
}
