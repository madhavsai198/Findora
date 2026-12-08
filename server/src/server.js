import http from 'http';
import { env } from './config/env.js';
import { verifySupabaseConnection } from './config/db.js';
import { initSocketServer } from './config/socket.js';
import { logger } from './config/logger.js';
import { createApp } from './app.js';

async function startServer() {
  try {
    const db = await verifySupabaseConnection();
    if (!db.connected) {
      logger.warn('Starting server while Supabase schema/health is not ready yet', db);
    }

    const app = createApp();
    const httpServer = http.createServer(app);
    initSocketServer(httpServer);

    httpServer.listen(env.PORT, () => {
      logger.info(`FINDORA backend listening on http://localhost:${env.PORT}`, {
        env: env.NODE_ENV,
        database: 'supabase',
      });
    });

    const shutdown = (signal) => {
      logger.info(`Received ${signal}; shutting down cleanly`);
      httpServer.close(() => {
        process.exit(0);
      });
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (err) {
    logger.error('Failed to start server', { error: err.message });
    process.exit(1);
  }
}

startServer();
