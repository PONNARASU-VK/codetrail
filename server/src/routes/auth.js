import { Router } from 'express';
import bcrypt from 'bcrypt';
import { config } from '../config/env.js';
import { query, withTransaction } from '../config/db.js';
import { HttpError, wrap } from '../utils/httpError.js';
import { cleanUsername, cleanEmail, cleanPassword } from '../utils/validators.js';

// A fake hash: when the account does not exist we still run bcrypt, so "wrong user" and
// "wrong password" take the same time and attackers cannot discover which emails exist.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password-1', config.bcryptRounds);

const userJson = (u) => ({
  id: u.id, username: u.username, email: u.email, role: u.role, avatarKey: u.avatar_key, bio: u.bio,
});

// New session id on every login (prevents "session fixation" attacks).
const startSession = (req, userId) => new Promise((resolve, reject) => {
  req.session.regenerate((err) => {
    if (err) return reject(err);
    req.session.userId = userId;
    req.session.save((err2) => (err2 ? reject(err2) : resolve()));
  });
});

export function authRoutes({ loginLimiter, registerLimiter }) {
  const router = Router();

  router.post('/register', registerLimiter, wrap(async (req, res) => {
    const body = req.body || {};
    const username = cleanUsername(body.username);
    const email = cleanEmail(body.email);
    const password = cleanPassword(body.password);
    const hash = await bcrypt.hash(password, config.bcryptRounds);

    let user;
    try {
      user = await withTransaction(async (db) => {
        const { rows } = await db.query(
          `INSERT INTO users (username, email, password_hash) VALUES ($1, $2, $3)
           RETURNING id, username, email, role, avatar_key, bio`, [username, email, hash]);
        await db.query('INSERT INTO user_settings (user_id) VALUES ($1)', [rows[0].id]);
        return rows[0];
      });
    } catch (err) {
      if (err.code === '23505') throw new HttpError(409, 'That username or email is already registered');
      throw err;
    }
    await startSession(req, user.id);
    res.status(201).json({ user: userJson(user) });
  }));

  router.post('/login', loginLimiter, wrap(async (req, res) => {
    const { identifier, password } = req.body || {};
    if (typeof identifier !== 'string' || typeof password !== 'string' || !identifier || !password
      || identifier.length > 255 || password.length > 200) {
      throw new HttpError(400, 'Enter your email (or username) and password');
    }
    const { rows } = await query(
      `SELECT id, username, email, role, avatar_key, bio, password_hash FROM users
        WHERE lower(email) = lower($1) OR lower(username) = lower($1)`, [identifier.trim()]);
    const user = rows[0];
    const ok = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);
    if (!user || !ok) throw new HttpError(401, 'Incorrect email/username or password');

    await startSession(req, user.id);
    res.json({ user: userJson(user) });
  }));

  router.post('/logout', (req, res, next) => {
    req.session.destroy((err) => {
      if (err) return next(err);
      res.clearCookie('codetrail.sid');
      res.json({ ok: true });
    });
  });

  // Who am I? The frontend calls this on page load to restore the login state.
  router.get('/me', wrap(async (req, res) => {
    if (!req.session?.userId) return res.json({ user: null });
    const { rows } = await query(
      'SELECT id, username, email, role, avatar_key, bio FROM users WHERE id = $1', [req.session.userId]);
    if (!rows[0]) { // account no longer exists
      return req.session.destroy(() => res.json({ user: null }));
    }
    res.json({ user: userJson(rows[0]) });
  }));

  return router;
}
