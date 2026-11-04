import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { MongoClient } from 'mongodb';
import { LioranDBClient } from '@liorandb/driver';
import { normalizeDocument } from '../db/values.js';

const DEFAULT_COLLECTIONS = ['users', 'characters', 'conversations'];

function flag(name) {
  return process.argv.includes(name);
}

function option(name, fallback) {
  const prefix = `${name}=`;
  const argument = process.argv.find((value) => value.startsWith(prefix));
  return argument ? argument.slice(prefix.length) : fallback;
}

function requiredEnv(...names) {
  for (const name of names) {
    if (process.env[name]) return process.env[name];
  }
  throw new Error(`Missing required environment variable: ${names.join(' or ')}`);
}

function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function deterministicId(collection, document) {
  return crypto.createHash('sha256')
    .update(`${collection}:${stableStringify(document)}`)
    .digest('hex')
    .slice(0, 24);
}

function normalizeMongoDocument(collection, document) {
  const normalized = normalizeDocument(document);
  if (!normalized || typeof normalized !== 'object' || Array.isArray(normalized)) {
    throw new Error(`${collection}: document must be a plain object`);
  }
  if (normalized._id === undefined || normalized._id === null) {
    normalized._id = deterministicId(collection, normalized);
  }
  if (typeof normalized._id !== 'string' || normalized._id.length === 0) {
    throw new Error(`${collection}: _id must normalize to a non-empty string`);
  }
  return normalized;
}

function validateDocument(collection, document, userIds, characterIds) {
  if (collection === 'users' && typeof document.clerkId !== 'string') {
    throw new Error('users: clerkId is required and must be a string');
  }
  if (collection === 'characters') {
    if (typeof document.clerkId !== 'string' || typeof document.userId !== 'string') {
      throw new Error('characters: clerkId and userId are required strings');
    }
    if (!userIds.has(document.userId)) {
      throw new Error(`characters: userId ${document.userId} does not reference an imported user`);
    }
  }
  if (collection === 'conversations') {
    if (typeof document.clerkId !== 'string' || typeof document.userId !== 'string' || typeof document.characterId !== 'string') {
      throw new Error('conversations: clerkId, userId, and characterId are required strings');
    }
    if (!userIds.has(document.userId)) {
      throw new Error(`conversations: userId ${document.userId} does not reference an imported user`);
    }
    if (!characterIds.has(document.characterId)) {
      throw new Error(`conversations: characterId ${document.characterId} does not reference an imported character`);
    }
    if (document.messages !== undefined && !Array.isArray(document.messages)) {
      throw new Error('conversations: messages must be an array when present');
    }
  }
}

async function readJson(file, fallback) {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return fallback;
    throw error;
  }
}

async function writeJson(file, value) {
  await fs.writeFile(file, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

async function main() {
  const dryRun = flag('--dry-run');
  const batchSize = Math.max(1, Number.parseInt(option('--batch-size', process.env.MIGRATION_BATCH_SIZE || '250'), 10));
  const database = option('--database', process.env.MIGRATION_DB || process.env.LIORANDB_DATABASE || 'AiCompanion');
  const collectionNames = (option('--collections', process.env.MIGRATION_COLLECTIONS || DEFAULT_COLLECTIONS.join(',')))
    .split(',').map((value) => value.trim()).filter(Boolean);
  const checkpointPath = option('--checkpoint', process.env.MIGRATION_CHECKPOINT || path.join('.migration', 'checkpoint.json'));
  const exportDir = option('--export-dir', process.env.MIGRATION_EXPORT_DIR || path.join('.migration', `export-${Date.now()}`));
  const resetCheckpoint = flag('--reset-checkpoint');
  const sampleSize = Math.max(1, Number.parseInt(option('--verify-sample', '3'), 10));

  const mongo = new MongoClient(requiredEnv('MONGODB_URI', 'MONGO_URI'));
  const lioran = dryRun ? null : new LioranDBClient(requiredEnv('LIORANDB_URI'), {
    transport: process.env.LIORANDB_TRANSPORT || 'grpc',
    requestTimeoutMS: 30_000,
    connectTimeoutMS: 10_000,
  });

  await fs.mkdir(exportDir, { recursive: true });
  await fs.mkdir(path.dirname(checkpointPath), { recursive: true });
  const checkpoint = resetCheckpoint ? {} : await readJson(checkpointPath, {});
  const userIds = new Set();
  const userClerkIds = new Set();
  const characterIds = new Set();
  const manifest = {
    database,
    collections: {},
    dryRun,
    sourcePreserved: true,
    startedAt: new Date().toISOString(),
  };

  try {
    await mongo.connect();
    if (lioran) {
      await lioran.connect();
      await lioran.waitForDataReady(10_000);
    }

    for (const collectionName of collectionNames) {
      const source = mongo.db(database).collection(collectionName);
      const destination = lioran?.db(database).collection(collectionName);
      const sourceCount = await source.countDocuments({});
      if (collectionName !== 'users' && userIds.size === 0) {
        const sourceUsers = await mongo.db(database).collection('users').find({}, { projection: { _id: 1 } }).toArray();
        sourceUsers.forEach((document) => userIds.add(normalizeMongoDocument('users', document)._id));
      }
      if (collectionName === 'conversations' && characterIds.size === 0) {
        const sourceCharacters = await mongo.db(database).collection('characters').find({}, { projection: { _id: 1 } }).toArray();
        sourceCharacters.forEach((document) => characterIds.add(normalizeMongoDocument('characters', document)._id));
      }
      let offset = checkpoint[collectionName]?.offset || 0;
      let migrated = checkpoint[collectionName]?.migrated || 0;
      const samples = checkpoint[collectionName]?.samples || [];
      let batchNumber = Math.floor(offset / batchSize);

      console.log(`[${collectionName}] source=${sourceCount} offset=${offset} dryRun=${dryRun}`);
      while (offset < sourceCount) {
        const sourceBatch = await source.find({}).sort({ _id: 1 }).skip(offset).limit(batchSize).toArray();
        if (sourceBatch.length === 0) break;
        const documents = sourceBatch.map((document) => normalizeMongoDocument(collectionName, document));
        documents.forEach((document) => {
          validateDocument(collectionName, document, userIds, characterIds);
          if (collectionName === 'users') {
            if (userClerkIds.has(document.clerkId)) {
              throw new Error(`users: duplicate clerkId ${document.clerkId}`);
            }
            userClerkIds.add(document.clerkId);
          }
        });

        if (collectionName === 'users') documents.forEach((document) => userIds.add(document._id));
        if (collectionName === 'characters') documents.forEach((document) => characterIds.add(document._id));

        const batchFile = path.join(exportDir, `${collectionName}-${String(batchNumber).padStart(8, '0')}.ndjson`);
        await fs.writeFile(batchFile, `${documents.map((document) => JSON.stringify(document)).join('\n')}\n`, 'utf8');

        if (destination) {
          for (const document of documents) {
            const { _id, ...fields } = document;
            await destination.updateOne(
              { _id },
              { $set: fields },
              {
                upsert: true,
                idempotencyKey: `mongodb-to-liorandb:${database}:${collectionName}:${document._id}`,
              },
            );
          }
        }

        for (const document of documents.slice(0, sampleSize - samples.length)) {
          samples.push({ _id: document._id, sha256: crypto.createHash('sha256').update(stableStringify(document)).digest('hex') });
        }
        offset += sourceBatch.length;
        migrated += documents.length;
        batchNumber += 1;
        checkpoint[collectionName] = { offset, migrated, samples };
        await writeJson(checkpointPath, checkpoint);
        console.log(`[${collectionName}] migrated=${migrated}/${sourceCount}`);
      }

      const targetCount = destination ? await destination.countDocuments({}) : null;
      if (destination && targetCount < sourceCount) {
        throw new Error(`[${collectionName}] verification failed: target=${targetCount} source=${sourceCount}`);
      }
      if (destination) {
        for (const sample of samples) {
          const target = await destination.findOne({ _id: sample._id });
          const targetHash = target
            ? crypto.createHash('sha256').update(stableStringify(target)).digest('hex')
            : null;
          if (targetHash !== sample.sha256) {
            throw new Error(`[${collectionName}] sample verification failed for ${sample._id}`);
          }
        }
      }
      manifest.collections[collectionName] = {
        sourceCount,
        migrated,
        targetCount,
        samples,
      };
    }

    manifest.finishedAt = new Date().toISOString();
    await writeJson(path.join(exportDir, 'manifest.json'), manifest);
    console.log(`Migration ${dryRun ? 'dry-run validation' : 'completed'}: ${path.resolve(exportDir)}`);
  } finally {
    await lioran?.close();
    await mongo.close();
  }
}

main().catch((error) => {
  console.error(`Migration failed: ${error.message}`);
  process.exitCode = 1;
});

