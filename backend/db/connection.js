import { LioranDBClient } from '@liorandb/driver';

let client = null;
let connectPromise = null;

function readPositiveInteger(name, fallback) {
  const value = Number.parseInt(process.env[name] ?? '', 10);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

function databaseName() {
  return process.env.LIORANDB_DATABASE || 'AiCompanion';
}

function connectionUri() {
  const uri = process.env.LIORANDB_URI;
  if (!uri) {
    throw new Error('LIORANDB_URI is required. MongoDB is retained only for the migration utility.');
  }
  return uri;
}

function clientOptions() {
  return {
    transport: process.env.LIORANDB_TRANSPORT || 'grpc',
    connectTimeoutMS: readPositiveInteger('LIORANDB_CONNECT_TIMEOUT_MS', 5000),
    requestTimeoutMS: readPositiveInteger('LIORANDB_REQUEST_TIMEOUT_MS', 10000),
    grpcChannels: readPositiveInteger('LIORANDB_GRPC_CHANNELS', 4),
    autoRefreshTokens: true,
    logoutOnClose: true,
    appName: 'AiCompanion-backend',
  };
}

export async function connectDatabase() {
  if (client?.isConnected()) {
    return client;
  }

  if (connectPromise) {
    return connectPromise;
  }

  connectPromise = (async () => {
    const nextClient = new LioranDBClient(connectionUri(), clientOptions());
    try {
      // The installed official driver exposes connect() as its supported
      // connection/readiness boundary. It does not expose the older
      // waitForDataReady() helper.
      await nextClient.connect();
      client = nextClient;
      return client;
    } catch (error) {
      await nextClient.close().catch(() => undefined);
      const message = error instanceof Error ? error.message : 'Unknown LioranDB connection error';
      throw new Error(`Unable to connect to LioranDB: ${message}`);
    } finally {
      connectPromise = null;
    }
  })();

  return connectPromise;
}

export async function getDatabase() {
  const connectedClient = await connectDatabase();
  return connectedClient.db(databaseName());
}

export async function healthCheck() {
  const connectedClient = await connectDatabase();
  try {
    const ready = process.env.LIORANDB_URI?.startsWith('grpc://')
      ? { state: 'ready' }
      : await connectedClient.ready();
    return { connected: connectedClient.isConnected(), ready };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown LioranDB health-check error';
    throw new Error(`LioranDB health check failed: ${message}`);
  }
}

export async function closeDatabase() {
  if (!client) {
    return;
  }
  const currentClient = client;
  client = null;
  await currentClient.close();
}

export function getDatabaseName() {
  return databaseName();
}

