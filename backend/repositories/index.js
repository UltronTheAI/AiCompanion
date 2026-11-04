import { getDatabase } from '../db/connection.js';
import { UsersRepository } from './users.js';
import { CharactersRepository } from './characters.js';
import { ConversationsRepository } from './conversations.js';
import { MessagesRepository } from './messages.js';
import { MemoriesRepository } from './memories.js';

let repositoriesPromise = null;

export async function getRepositories() {
  if (!repositoriesPromise) {
    repositoriesPromise = getDatabase().then((db) => {
      const conversations = new ConversationsRepository(db.collection('conversations'));
      const repositories = {
        users: new UsersRepository(db.collection('users')),
        characters: new CharactersRepository(db.collection('characters')),
        conversations,
        messages: new MessagesRepository(conversations),
        memories: new MemoriesRepository(db.collection('memories')),
      };
      return {
        ...repositories,
        collection(name) {
          const repository = repositories[name];
          if (!repository) {
            throw new Error(`Unknown application collection: ${name}`);
          }
          return repository;
        },
      };
    }).catch((error) => {
      repositoriesPromise = null;
      throw error;
    });
  }
  return repositoriesPromise;
}

export async function ensureIndexes() {
  const { users, characters, conversations, memories } = await getRepositories();
  await users.createIndex('clerkId', { name: 'users_clerk_id_unique', unique: true });
  await characters.createIndex({
    name: 'characters_clerk_updated_idx',
    fields: [
      { field: 'clerkId', direction: 'asc' },
      { field: 'updatedAt', direction: 'desc' },
    ],
  });
  await conversations.createIndex({
    name: 'conversations_clerk_updated_idx',
    fields: [
      { field: 'clerkId', direction: 'asc' },
      { field: 'updatedAt', direction: 'desc' },
    ],
  });
  await conversations.createIndex({
    name: 'conversations_character_owner_idx',
    fields: [
      { field: 'characterId', direction: 'asc' },
      { field: 'clerkId', direction: 'asc' },
      { field: 'updatedAt', direction: 'desc' },
    ],
  });
  await memories.createIndex({
    name: 'memories_owner_character_idx',
    fields: [
      { field: 'clerkId', direction: 'asc' },
      { field: 'characterId', direction: 'asc' },
      { field: 'importance', direction: 'desc' },
      { field: 'updatedAt', direction: 'desc' },
    ],
  });
}

