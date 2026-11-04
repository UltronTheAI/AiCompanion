import { BaseRepository } from './base.js';

export class UsersRepository extends BaseRepository {
  findByClerkId(clerkId) {
    return this.findOne({ clerkId });
  }
}

