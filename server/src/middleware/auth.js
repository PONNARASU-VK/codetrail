import { query } from '../config/db.js';
import { HttpError, wrap } from '../utils/httpError.js';

// The session cookie holds only a random id; the user id lives in the database-backed session.
export function requireAuth(req, res, next) {
  if (!req.session?.userId) return next(new HttpError(401, 'Please log in to continue'));
  next();
}

// Admin check ALWAYS asks the database (never trusts a role stored in the session).
export const requireAdmin = wrap(async (req, res, next) => {
  if (!req.session?.userId) throw new HttpError(401, 'Please log in to continue');
  const { rows } = await query('SELECT role FROM users WHERE id = $1', [req.session.userId]);
  if (rows[0]?.role !== 'admin') throw new HttpError(403, 'Administrator access required');
  next();
});
