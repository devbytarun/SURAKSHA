import mongoose from 'mongoose';

let memoryServer = null;

function isLocalhostUri(uri) {
  return typeof uri === 'string' && /^mongodb(?:\+srv)?:\/\/(?:[^@]+@)?(?:127\.0\.0\.1|localhost)(?::|\/|$)/i.test(uri.trim());
}

function isConnectionRefusedError(err) {
  const msg = String(err?.message || '');
  return (
    err?.name === 'MongooseServerSelectionError' ||
    err?.name === 'MongoNetworkError' ||
    err?.code === 'ECONNREFUSED' ||
    err?.cause?.code === 'ECONNREFUSED' ||
    /ECONNREFUSED|Server selection timed out/i.test(msg)
  );
}

async function startMemoryFallback(notice) {
  const { MongoMemoryServer } = await import('mongodb-memory-server');
  if (!memoryServer) {
    memoryServer = await MongoMemoryServer.create();
  }
  await mongoose.connect(memoryServer.getUri('suraksha'));
  console.warn(notice);
  return mongoose.connection;
}

export async function connectDatabase(mongoUri) {
  mongoose.set('strictQuery', true);

  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  const isProd = process.env.NODE_ENV === 'production';

  if (!mongoUri) {
    if (isProd) {
      throw new Error('MONGODB_URI is missing in .env');
    }
    return startMemoryFallback('[db] MONGODB_URI not set; started mongodb-memory-server fallback');
  }

  const connectOptions = !isProd && isLocalhostUri(mongoUri) ? { serverSelectionTimeoutMS: 2000 } : {};

  try {
    await mongoose.connect(mongoUri, connectOptions);
    return mongoose.connection;
  } catch (err) {
    if (!isProd && isLocalhostUri(mongoUri) && isConnectionRefusedError(err)) {
      return startMemoryFallback('[db] Local MongoDB unavailable; started mongodb-memory-server fallback');
    }
    throw err;
  }
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}
