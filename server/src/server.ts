import http from 'http';
import { app } from './app';
import { env } from './config/env';
import { connectDatabase, disconnectDatabase } from './database/connect';

let server: http.Server | null = null;

async function startServer(): Promise<void> {
  await connectDatabase(env.MONGODB_URI);
  console.info('Connected to MongoDB');

  server = app.listen(env.PORT, () => {
    console.info(`EVENTLY API listening on port ${env.PORT} (${env.NODE_ENV})`);
  });
}

async function shutdown(signal: string): Promise<void> {
  console.info(`Received ${signal}. Shutting down gracefully...`);
  if (server) {
    await new Promise<void>((resolve) => {
      server?.close(() => resolve());
    });
  }
  await disconnectDatabase();
  process.exit(0);
}

process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});
process.on('SIGINT', () => {
  void shutdown('SIGINT');
});
process.on('unhandledRejection', (reason) => {
  console.error('Unhandled Promise Rejection:', reason);
});

startServer().catch((err) => {
  console.error('Failed to start EVENTLY server:', err);
  process.exit(1);
});
