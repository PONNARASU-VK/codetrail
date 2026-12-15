import { createApp } from './app.js';
import { config } from './config/env.js';
import { pool } from './config/db.js';

const app = createApp();
const server = app.listen(config.port, () => {
  console.log(`CodeTrail API listening on port ${config.port} (${config.isProd ? 'production' : 'development'})`);
});

// Finish in-flight requests and close DB connections when the host stops us (deploys, Ctrl+C)
async function shutdown(signal) {
  console.log(`${signal} received, shutting down`);
  server.close(async () => { await pool.end(); process.exit(0); });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
