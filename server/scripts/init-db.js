// Creates all tables from db/schema.sql, then loads starter data.
//   npm run db:init              create tables + seed (safe to repeat)
//   npm run db:reset             DELETE EVERYTHING, then recreate (development only!)
import './_env.js';
import { readFileSync } from 'node:fs';
import { config } from '../src/config/env.js';
import { pool } from '../src/config/db.js';
import { seed } from './seed.js';

const reset = process.argv.includes('--reset');
const skipSeed = process.argv.includes('--no-seed');

if (reset && config.isProd) {
  console.error('Refusing to --reset a production database.');
  process.exit(1);
}
try {
  if (reset) {
    await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    console.log('Schema dropped.');
  }
  await pool.query(readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8'));
  console.log('Tables ready.');
  if (!skipSeed) await seed();
} finally {
  await pool.end();
}
