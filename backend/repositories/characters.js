import { BaseRepository } from './base.js';

export class CharactersRepository extends BaseRepository {
  findById(id, clerkId) {
    return this.findOne({ _id: id, ...(clerkId ? { clerkId } : {}) });
  }

  listByClerkId(clerkId) {
    return this.find({ clerkId }).sort({ updatedAt: -1 }).toArray();
  }
}

