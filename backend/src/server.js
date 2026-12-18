import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import mongoose from 'mongoose';
import morgan from 'morgan';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { createRateLimiter, securityHeadersMiddleware } from './middleware/security.js';
import attendanceRoutes from './routes/attendance.js';
import authRoutes from './routes/auth.js';
import caseRoutes from './routes/cases.js';
import disasterRoutes from './routes/disasters.js';
import governanceRoutes from './routes/governance.js';
import missionRoutes from './routes/missions.js';
import organizationRoutes from './routes/organizations.js';
import projectRoutes from './routes/projects.js';
import volunteerRoutes from './routes/volunteers.js';
import { seedDatabase } from './seed/seed.js';

dotenv.config();

const DEFAULT_PLACEHOLDER_SECRET = 'replace_with_a_strong_secret_key_later';

function buildCorsOptions() {
  const rawOrigin = process.env.CORS_ORIGIN;
  if (!rawOrigin || rawOrigin.trim() === '*') {
    return { origin: '*', credentials: false };
  }
  const origins = rawOrigin
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  return {
    origin: origins.length > 0 ? origins : '*',
    credentials: origins.length > 0,
  };
}

function buildHealthPayload() {
  const dbConnected = mongoose.connection.readyState === 1;
  return {
    ok: dbConnected || process.env.NODE_ENV !== 'production',
    service: 'suraksha-backend',
    status: dbConnected ? 'ready' : 'degraded',
    dbState: dbConnected ? 'connected' : 'disconnected',
    uptimeSeconds: Math.round(process.uptime()),
    environment: process.env.NODE_ENV || 'development',
    timestamp: new Date().toISOString(),
  };
}

export function createApp({
  authRateLimitMax = Number(
    process.env.AUTH_RATE_LIMIT_MAX || (process.env.NODE_ENV === 'production' ? 40 : 500)
  ),
  writeRateLimitMax = Number(
    process.env.WRITE_RATE_LIMIT_MAX || (process.env.NODE_ENV === 'production' ? 400 : 5000)
  ),
  apiRateLimitMax = Number(
    process.env.API_RATE_LIMIT_MAX || (process.env.NODE_ENV === 'production' ? 6000 : 30000)
  ),
} = {}) {
  const app = express();
  const isProd = process.env.NODE_ENV === 'production';

  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(securityHeadersMiddleware);
  app.use(cors(buildCorsOptions()));
  app.use(express.json({ limit: '2mb' }));

  if (process.env.SILENCE_HTTP_LOGS !== 'true') {
    app.use(morgan(isProd ? 'combined' : 'dev'));
  }

  const healthHandler = (_req, res) => {
    const payload = buildHealthPayload();
    const statusCode = isProd && payload.dbState !== 'connected' ? 503 : 200;
    return res.status(statusCode).json(payload);
  };

  app.get('/health', healthHandler);
  app.get('/api/health', healthHandler);

  const authLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: authRateLimitMax,
    keyPrefix: 'auth',
    message: 'Too many authentication attempts. Please try again in a few minutes.',
  });

  const writeLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: writeRateLimitMax,
    keyPrefix: 'write',
    message: 'Too many write requests. Please wait briefly before retrying.',
  });

  const readLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: apiRateLimitMax,
    keyPrefix: 'read',
    message: 'Rate limit exceeded. Please wait briefly before retrying.',
  });

  app.use('/api/auth/login', authLimiter);
  app.use('/api/auth/signup', authLimiter);
  app.use('/api', (req, res, next) => {
    if (req.path === '/health') return next();
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
      return readLimiter(req, res, next);
    }
    return writeLimiter(req, res, next);
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/disasters', disasterRoutes);
  app.use('/api/organizations', organizationRoutes);
  app.use('/api/projects', projectRoutes);
  app.use('/api/volunteers', volunteerRoutes);
  app.use('/api/shifts', missionRoutes);
  app.use('/api/attendance', attendanceRoutes);
  app.use('/api/cases', caseRoutes);
  app.use('/api/governance', governanceRoutes);

  if (process.env.SERVE_FRONTEND === 'true') {
    const currentDir = path.dirname(fileURLToPath(import.meta.url));
    const distDir = path.resolve(currentDir, '../../../frontend/dist');
    const indexHtml = path.join(distDir, 'index.html');
    if (fs.existsSync(indexHtml)) {
      app.use(express.static(distDir, { maxAge: '1d' }));
      app.get(/^\/(?!api|health).*/, (_req, res) => {
        res.sendFile(indexHtml);
      });
    }
  }

  app.use((req, res) => {
    res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
  });

  app.use((err, _req, res, _next) => {
    let status = err.status || (err.name === 'ValidationError' ? 400 : 500);
    let message = err.message || 'Internal server error';

    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
      status = 400;
      message = 'Invalid JSON request body.';
    } else if (err.name === 'CastError') {
      status = 400;
      message = 'Invalid identifier format.';
    } else if (err.code === 11000) {
      status = 409;
      message = 'Duplicate record conflict.';
    }

    if (status >= 500) {
      console.error('[server-error]', err.message);
      if (isProd) {
        message = 'Internal server error';
      }
    }

    res.status(status).json({ error: message });
  });

  return app;
}

export function assertProductionConfig() {
  if (process.env.NODE_ENV !== 'production') return;

  const secret = process.env.JWT_SECRET || '';
  if (secret.length < 32 || secret === DEFAULT_PLACEHOLDER_SECRET) {
    throw new Error(
      'Production startup aborted: JWT_SECRET must be set to a unique random secret of at least 32 characters.'
    );
  }
  if (!process.env.MONGODB_URI) {
    throw new Error('Production startup aborted: MONGODB_URI must be explicitly configured.');
  }
  if (!process.env.CORS_ORIGIN || process.env.CORS_ORIGIN.trim() === '*') {
    console.warn('[security] Warning: CORS_ORIGIN is set to wildcard "*" in production.');
  }
}

export async function startServer({ port } = {}) {
  assertProductionConfig();

  const resolvedPort = Number(port ?? process.env.PORT ?? 5000);
  const mongoUri =
    process.env.NODE_ENV === 'production'
      ? process.env.MONGODB_URI
      : process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/suraksha';

  await connectDatabase(mongoUri);
  console.log('Connected to MongoDB');

  const shouldSeed =
    process.env.NODE_ENV === 'production'
      ? process.env.AUTO_SEED === 'true'
      : process.env.AUTO_SEED !== 'false';

  if (shouldSeed) {
    const seedRes = await seedDatabase({ reset: false });
    if (seedRes?.seeded) {
      console.log('Auto-seeded Suraksha baseline database.');
    }
  }

  const app = createApp();
  const server = await new Promise((resolve) => {
    const s = app.listen(resolvedPort, () => {
      console.log(`Suraksha backend listening on http://localhost:${resolvedPort}`);
      resolve(s);
    });
  });

  return { app, server };
}

const isMainModule =
  Boolean(process.argv[1]) && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  let activeServer = null;
  let shuttingDown = false;

  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[shutdown] Received ${signal}; closing Suraksha backend cleanly.`);
    if (activeServer) {
      await new Promise((resolve) => activeServer.close(resolve));
    }
    await disconnectDatabase();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  startServer()
    .then(({ server }) => {
      activeServer = server;
    })
    .catch((err) => {
      console.error('Suraksha backend startup failed:', err.message);
      process.exit(1);
    });
}
