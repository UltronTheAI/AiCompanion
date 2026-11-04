import { ensureDocumentId, normalizeDocument } from '../db/values.js';

export class BaseRepository {
  constructor(collection) {
    this.collection = collection;
  }

  findOne(filter, options) {
    return this.collection.findOne(normalizeDocument(filter), options);
  }

  find(filter, options) {
    return this.collection.find(normalizeDocument(filter), options);
  }

  countDocuments(filter) {
    return this.collection.countDocuments(normalizeDocument(filter));
  }

  async insertOne(document, options) {
    const normalized = ensureDocumentId(document);
    return this.collection.insertOne(normalized, options);
  }

  async insertMany(documents, options) {
    return this.collection.insertMany(documents.map(ensureDocumentId), options);
  }

  updateOne(filter, update, options) {
    return this.collection.updateOne(normalizeDocument(filter), normalizeDocument(update), options);
  }

  updateMany(filter, update, options) {
    return this.collection.updateMany(normalizeDocument(filter), normalizeDocument(update), options);
  }

  deleteOne(filter, options) {
    return this.collection.deleteOne(normalizeDocument(filter), options);
  }

  deleteMany(filter, options) {
    return this.collection.deleteMany(normalizeDocument(filter), options);
  }

  createIndex(definition, options) {
    return this.collection.createIndex(definition, options);
  }
}

