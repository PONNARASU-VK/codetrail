import { Router } from 'express';
import { config } from '../config/env.js';
import { withClient } from '../config/db.js';
import { HttpError, wrap } from '../utils/httpError.js';
import { cleanInt } from '../utils/validators.js';
import { xpCase } from '../utils/xp.js';

// Start of each period in IST. date_trunc('week') starts on Monday.
// These strings are fixed by us (a whitelist), never built from user input.
const PERIOD_START = {
  daily: `(date_trunc('day',   now() AT TIME ZONE $1) AT TIME ZONE $1)`,
  weekly: `(date_trunc('week',  now() AT TIME ZONE $1) AT TIME ZONE $1)`,
  monthly: `(date_trunc('month', now() AT TIME ZONE $1) AT TIME ZONE $1)`,
  all: null,
};

export function leaderboardRoutes() {
  const router = Router();
  router.get('/', wrap(async (req, res) => {
    const period = req.query.period ?? 'weekly';
    if (!(period in PERIOD_START)) throw new HttpError(400, 'period must be daily, weekly, monthly or all', 'period');
    const page = req.query.page ? cleanInt(req.query.page, 'page', { max: 100000 }) : 1;
    const pageSize = 20;
    const timeFilter = PERIOD_START[period] ? `AND up.first_solved_at >= ${PERIOD_START[period]}` : '';

    // Rank = unique problems solved in the period, ties broken by XP. Only PUBLIC profiles are listed.
    // The ranking is computed once in a CTE so "my rank" and the page of rows agree.
    const rankedSql = `
      WITH ranked AS (
        SELECT u.id AS user_id, u.username, u.avatar_key,
               COUNT(*)::int AS solved, SUM(${xpCase('p')})::int AS xp,
               RANK() OVER (ORDER BY COUNT(*) DESC, SUM(${xpCase('p')}) DESC) AS rank
          FROM user_problem_progress up
          JOIN problems p ON p.id = up.problem_id
          JOIN users u ON u.id = up.user_id
          JOIN user_settings s ON s.user_id = u.id AND s.is_profile_public
         WHERE up.status = 'solved' AND $1::text IS NOT NULL ${timeFilter}
         GROUP BY u.id)`;

    const out = await withClient(async (c) => {
      const rows = (await c.query(
        `${rankedSql}
         SELECT rank::int, username, avatar_key AS "avatarKey", solved, xp, COUNT(*) OVER()::int AS total
           FROM ranked ORDER BY rank, xp DESC, username LIMIT $2 OFFSET $3`,
        [config.timezone, pageSize, (page - 1) * pageSize])).rows;
      let me = null;
      if (req.session?.userId) {
        me = (await c.query(`${rankedSql} SELECT rank::int, username, "avatar_key" AS "avatarKey", solved, xp FROM ranked WHERE user_id = $2`,
          [config.timezone, req.session.userId])).rows[0] ?? null;
      }
      return { rows, me };
    });

    const total = out.rows[0]?.total ?? 0;
    res.json({
      period, page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)),
      items: out.rows.map(({ total: _t, ...r }) => r),
      me: out.me,
    });
  }));
  return router;
}
