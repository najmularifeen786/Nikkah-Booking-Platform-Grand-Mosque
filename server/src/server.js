import { app } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { env } from './config/env.js';
import { ensureIndexes } from './models/index.js';
import { expireDueReservations } from './services/workflowService.js';
import {
  dispatchPendingIntegrationEvents
} from './services/integrationDispatcher.js';
import { recoverPendingIntegrationIntents } from './services/integrationService.js';

let server;
let expiryTimer;
let integrationTimer;
let shuttingDown = false;

async function runIntegrationJobs() {
  await recoverPendingIntegrationIntents();
  await dispatchPendingIntegrationEvents();
}

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.info(`Received ${signal}; shutting down.`);
  if (expiryTimer) clearInterval(expiryTimer);
  if (integrationTimer) clearInterval(integrationTimer);
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
  await disconnectDatabase();
}

try {
  await connectDatabase();
  await ensureIndexes();
  await expireDueReservations();
  await runIntegrationJobs();
  expiryTimer = setInterval(() => {
    expireDueReservations().catch((error) => console.error('Reservation expiry job failed:', error));
  }, 60 * 1000);
  expiryTimer.unref();
  integrationTimer = setInterval(() => {
    runIntegrationJobs().catch((error) => console.error('Integration outbox recovery or dispatch failed:', error));
  }, 10 * 1000);
  integrationTimer.unref();
  server = app.listen(env.port, () => {
    console.info(`Nikah Booking API listening on http://localhost:${env.port}`);
  });
  process.on('SIGINT', () => shutdown('SIGINT').then(() => process.exit(0)).catch((error) => {
    console.error('Shutdown failed:', error);
    process.exit(1);
  }));
  process.on('SIGTERM', () => shutdown('SIGTERM').then(() => process.exit(0)).catch((error) => {
    console.error('Shutdown failed:', error);
    process.exit(1);
  }));
} catch (error) {
  console.error('API startup failed:', error.message);
  process.exitCode = 1;
}
