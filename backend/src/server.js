import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import morgan from 'morgan';
import { connectDatabase } from './config/db.js';
import attendanceRoutes from './routes/attendance.js';
import authRoutes from './routes/auth.js';
import caseRoutes from './routes/cases.js';
import disasterRoutes from './routes/disasters.js';
import governanceRoutes from './routes/governance.js';
import missionRoutes from './routes/missions.js';
import organizationRoutes from './routes/organizations.js';
import volunteerRoutes from './routes/volunteers.js';
import { seedDatabase } from './seed/seed.js';

dotenv.config();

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

export function createApp() {
  const app = express();

  app.use(cors(buildCorsOptions()));
  app.use(express.json({ limit: '2mb' }));
  app.use(morgan('dev'));

  app.get('/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'suraksha-backend',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/disasters', disasterRoutes);
  app.use('/api/organizations', organizationRoutes);
  app.use('/api/volunteers', volunteerRoutes);
  app.use('/api/shifts', missionRoutes);
  app.use('/api/attendance', attendanceRoutes);
  app.use('/api/cases', caseRoutes);
  app.use('/api/governance', governanceRoutes);

  app.use((req, res) => {
    res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
  });

  app.use((err, _req, res, _next) => {
    const status = err.status || (err.name === 'ValidationError' ? 400 : 500);
    res.status(status).json({
      error: err.message || 'Internal server error',
    });
  });

  return app;
}

export async function startServer({ port } = {}) {
  const resolvedPort = Number(port ?? process.env.PORT ?? 5000);
  await connectDatabase(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/suraksha');
  console.log('Connected to MongoDB');

  if (process.env.AUTO_SEED !== 'false') {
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
  startServer().catch((err) => {
    console.error('MongoDB connection failed:', err.message);
    process.exit(1);
  });
}
