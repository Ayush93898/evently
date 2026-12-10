import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';

async function startE2EServer(): Promise<void> {
  const port = Number(process.env.PORT || 5055);
  process.env.NODE_ENV = 'test';
  process.env.CLIENT_ORIGIN = `http://localhost:${port}`;
  process.env.JWT_SECRET =
    process.env.JWT_SECRET || 'evently-e2e-test-jwt-secret-key-minimum-32-chars';
  process.env.ADMIN_NAME = process.env.E2E_ADMIN_NAME || 'Evently Operations Admin';
  process.env.ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL || 'admin.e2e@evently.local';
  process.env.ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD || 'AdminPass!2027';

  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });
  const uri = replSet.getUri();
  process.env.MONGODB_URI = uri;

  // Dynamic imports so env vars are populated before config/env.ts parses them
  const { connectDatabase } = await import('../database/connect');
  const { seedAdminFromEnv } = await import('../database/seedAdmin');
  const { seedSampleEvents } = await import('../database/seedEvents');
  const { createApp } = await import('../app');

  await connectDatabase(uri);
  await seedAdminFromEnv();
  await seedSampleEvents();

  const app = createApp();
  const server = app.listen(port, 'localhost', () => {
    console.info(`EVENTLY E2E server listening on http://localhost:${port}`);
  });

  const shutdown = async () => {
    server.close();
    await mongoose.disconnect();
    await replSet.stop();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startE2EServer().catch((err) => {
  console.error('Failed to start E2E server:', err);
  process.exit(1);
});
