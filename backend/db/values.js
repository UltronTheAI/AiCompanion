import crypto from 'node:crypto';

export function newDocumentId() {
  return crypto.randomBytes(12).toString('hex');
}

export function toDatabaseId(value) {
  if (typeof value === 'string') {
    return value;
  }
  if (value && typeof value === 'object') {
    if (typeof value.toHexString === 'function') {
      return value.toHexString();
    }
    if ('$oid' in value && typeof value.$oid === 'string') {
      return value.$oid;
    }
  }
  return value;
}

export function isValidDocumentId(value) {
  const id = toDatabaseId(value);
  return typeof id === 'string' && /^[a-f0-9]{24}$/i.test(id);
}

export function toJsonCompatible(value) {
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (Buffer.isBuffer(value)) {
    return value.toString('base64');
  }
  if (value && typeof value === 'object' && typeof value.toHexString === 'function') {
    return value.toHexString();
  }
  if (value && typeof value === 'object' && ['Decimal128', 'Long', 'Int32', 'Double'].includes(value._bsontype)) {
    return value.toString();
  }
  if (Array.isArray(value)) {
    return value.map(toJsonCompatible);
  }
  if (value && typeof value === 'object') {
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      throw new TypeError(`Unsupported non-JSON value: ${prototype?.constructor?.name || 'object'}`);
    }
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, entry]) => entry !== undefined)
        .map(([key, entry]) => [key, toJsonCompatible(entry)]),
    );
  }
  return value;
}

export function normalizeDocument(document) {
  return toJsonCompatible(document);
}

export function ensureDocumentId(document) {
  const normalized = normalizeDocument(document);
  if (normalized._id === undefined || normalized._id === null) {
    normalized._id = newDocumentId();
  }
  return normalized;
}

