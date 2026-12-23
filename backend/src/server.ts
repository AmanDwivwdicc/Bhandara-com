import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { env } from './config/env.js';
import { expirePastEvents } from './services/expiry.service.js';

const EXPIRY_SWEEP_INTERVAL_MS = 5 * 60 * 1000;

async function main(): Promise<void> {
  await connectDatabase(env.MONGODB_URI);
  console.log('[db] Connected to MongoDB');

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    console.log(`[server] Bhandara.com API listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
    console.log(`[server] Allowed frontend origins: ${env.clientOrigins.join(', ')}`);
  });

  // Periodically mark past events as EXPIRED. Queries also filter by date,
  // so discovery is accurate even between sweeps.
  const sweep = () => {
    expirePastEvents()
      .then((count) => {
        if (count > 0) console.log(`[expiry] Marked ${count} event(s) as EXPIRED`);
      })
      .catch((error) => console.error('[expiry] Sweep failed:', error));
  };
  const expiryTimer = setInterval(sweep, EXPIRY_SWEEP_INTERVAL_MS);
  expiryTimer.unref();

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[server] ${signal} received, shutting down...`);
    clearInterval(expiryTimer);
    server.close(() => {
      disconnectDatabase()
        .catch((error) => console.error('[db] Error while disconnecting:', error))
        .finally(() => process.exit(0));
    });
    // Force exit if connections do not close in time.
    setTimeout(() => process.exit(1), 10_000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((error) => {
  console.error('[server] Failed to start:', error);
  process.exit(1);
});
