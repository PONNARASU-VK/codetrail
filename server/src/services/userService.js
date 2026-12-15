import bcrypt from 'bcrypt';
import { config } from '../config/env.js';
import { withTransaction } from '../config/db.js';

// Used by `npm run create-admin` (and tests). Registration can NEVER create an admin.
export async function createOrPromoteAdmin({ username, email, password }) {
  const hash = await bcrypt.hash(password, config.bcryptRounds);
  return withTransaction(async (db) => {
    const existing = (await db.query('SELECT id FROM users WHERE lower(email) = lower($1)', [email])).rows[0];
    if (existing) {
      await db.query(`UPDATE users SET role = 'admin', password_hash = $2 WHERE id = $1`, [existing.id, hash]);
      return { id: existing.id, created: false };
    }
    const { rows } = await db.query(
      `INSERT INTO users (username, email, password_hash, role) VALUES ($1, lower($2), $3, 'admin') RETURNING id`,
      [username, email, hash],
    );
    await db.query('INSERT INTO user_settings (user_id) VALUES ($1)', [rows[0].id]);
    return { id: rows[0].id, created: true };
  });
}
