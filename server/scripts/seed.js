// Loads topics, platforms, techniques, achievements and the starter problems.
// Safe to run many times: it never creates duplicates.
import './_env.js';
import { pathToFileURL } from 'node:url';
import { pool, withTransaction } from '../src/config/db.js';
import * as data from '../db/seedData.js';

export async function seed() {
  await withTransaction(async (db) => {
    for (const p of data.platforms) {
      await db.query('INSERT INTO platforms (name, base_url) VALUES ($1,$2) ON CONFLICT (name) DO NOTHING', [p.name, p.baseUrl]);
    }
    for (const name of data.topics) {
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      await db.query('INSERT INTO topics (name, slug) VALUES ($1,$2) ON CONFLICT (name) DO NOTHING', [name, slug]);
    }
    for (const name of data.techniques) {
      await db.query('INSERT INTO techniques (name) VALUES ($1) ON CONFLICT (name) DO NOTHING', [name]);
    }
    for (const a of data.achievements) {
      await db.query(
        `INSERT INTO achievements (code, name, description, threshold) VALUES ($1,$2,$3,$4)
         ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description`,
        [a.code, a.name, a.description, a.threshold]);
    }
    const platformIds = Object.fromEntries((await db.query('SELECT id, name FROM platforms')).rows.map((r) => [r.name, r.id]));
    const topicIds = Object.fromEntries((await db.query('SELECT id, name FROM topics')).rows.map((r) => [r.name, r.id]));

    for (const p of data.problems) {
      const { rows } = await db.query(
        `INSERT INTO problems (title, url, platform_id, difficulty) VALUES ($1,$2,$3,$4)
         ON CONFLICT (url) DO NOTHING RETURNING id`, [p.title, p.url, platformIds[p.platform], p.difficulty]);
      if (!rows[0]) continue; // already there (an admin may have edited it: leave it alone)
      for (const t of p.topicNames) {
        await db.query('INSERT INTO problem_topics (problem_id, topic_id) VALUES ($1,$2)', [rows[0].id, topicIds[t]]);
      }
    }
  });
  const { rows } = await pool.query('SELECT COUNT(*)::int AS n FROM problems');
  console.log(`Seed complete. Problems in database: ${rows[0].n}`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { await seed(); } finally { await pool.end(); }
}
