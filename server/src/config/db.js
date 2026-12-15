// One shared connection pool for the whole app (never one connection per request).
import pg from 'pg';
import { config } from './env.js';

export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  max: config.dbPoolMax,                 // at most this many connections open at once
  idleTimeoutMillis: 30_000,             // close connections idle for 30 s
  connectionTimeoutMillis: 8_000,        // fail (instead of hanging) if the pool is exhausted
  statement_timeout: 10_000,             // kill any query that runs longer than 10 s
  ssl: config.dbSsl ? { rejectUnauthorized: false } : undefined, // Neon requires SSL
});

pool.on('error', (err) => console.error('Idle database client error:', err.message));

export const query = (text, params) => pool.query(text, params);

// Borrow ONE connection for several queries, then always give it back.
export async function withClient(fn) {
  const client = await pool.connect();
  try {
    return await fn(client);
  } finally {
    client.release();
  }
}

// Run several statements as one all-or-nothing unit (BEGIN ... COMMIT / ROLLBACK).
export async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
