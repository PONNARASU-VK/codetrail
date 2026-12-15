// Everything the dashboard / profile needs, calculated from the database.
// We never accept stats from the browser.
import { config } from '../config/env.js';
import { calcXp } from '../utils/xp.js';

// Streak = consecutive active days. "Gaps and islands" trick: inside one run of consecutive
// days, (date - row_number) is the same number, so grouping by it gives each run.
// $1 = user id, $2 = today (IST). The current streak survives until midnight of the next
// day: if your last active day was yesterday, it is still alive.
const STREAK_SQL = `
  WITH days AS (
    SELECT activity_date AS d,
           activity_date - (ROW_NUMBER() OVER (ORDER BY activity_date))::int AS grp
    FROM user_daily_activity WHERE user_id = $1
  ), runs AS (
    SELECT MAX(d) AS run_end, COUNT(*)::int AS len FROM days GROUP BY grp
  )
  SELECT COALESCE(MAX(len), 0)::int AS longest,
         COALESCE(MAX(len) FILTER (WHERE run_end >= $2::date - 1), 0)::int AS current
  FROM runs`;

export async function getTodayIST(client) {
  const { rows } = await client.query(`SELECT (now() AT TIME ZONE $1)::date::text AS today`, [config.timezone]);
  return rows[0].today;
}

export async function getStreaks(client, userId, today) {
  const { rows } = await client.query(STREAK_SQL, [userId, today]);
  return { current: rows[0].current, longest: rows[0].longest };
}

// Uses ONE borrowed connection for all queries (so one request = one pool slot).
export async function getUserStats(client, userId) {
  const today = await getTodayIST(client);

  const counts = (await client.query(
    `SELECT COUNT(*) FILTER (WHERE up.status = 'solved' AND p.difficulty = 'Easy')::int   AS easy,
            COUNT(*) FILTER (WHERE up.status = 'solved' AND p.difficulty = 'Medium')::int AS medium,
            COUNT(*) FILTER (WHERE up.status = 'solved' AND p.difficulty = 'Hard')::int   AS hard,
            COUNT(*) FILTER (WHERE up.status = 'attempted')::int AS attempted,
            COUNT(*) FILTER (WHERE up.status = 'revisit')::int   AS revisit
       FROM user_problem_progress up JOIN problems p ON p.id = up.problem_id
      WHERE up.user_id = $1`, [userId])).rows[0];

  const totals = (await client.query(
    `SELECT COUNT(*)::int AS all,
            COUNT(*) FILTER (WHERE difficulty = 'Easy')::int   AS easy,
            COUNT(*) FILTER (WHERE difficulty = 'Medium')::int AS medium,
            COUNT(*) FILTER (WHERE difficulty = 'Hard')::int   AS hard
       FROM problems`)).rows[0];

  const topics = (await client.query(
    `SELECT t.id, t.name, t.slug,
            COUNT(pt.problem_id)::int AS total,
            COUNT(up.id) FILTER (WHERE up.status = 'solved')::int AS solved
       FROM topics t
       LEFT JOIN problem_topics pt ON pt.topic_id = t.id
       LEFT JOIN user_problem_progress up ON up.problem_id = pt.problem_id AND up.user_id = $1
      GROUP BY t.id ORDER BY t.name`, [userId])).rows;

  const heatmap = (await client.query(
    `SELECT to_char(activity_date, 'YYYY-MM-DD') AS date, solved_count AS count
       FROM user_daily_activity
      WHERE user_id = $1 AND activity_date > $2::date - 365 ORDER BY activity_date`, [userId, today])).rows;

  const recent = (await client.query(
    `SELECT up.problem_id AS "problemId", p.title, p.difficulty, up.status, up.updated_at AS "updatedAt"
       FROM user_problem_progress up JOIN problems p ON p.id = up.problem_id
      WHERE up.user_id = $1 ORDER BY up.updated_at DESC LIMIT 8`, [userId])).rows;

  const achievements = (await client.query(
    `SELECT a.code, a.name, a.description, a.threshold, ua.earned_at AS "earnedAt"
       FROM achievements a
       LEFT JOIN user_achievements ua ON ua.achievement_id = a.id AND ua.user_id = $1
      ORDER BY a.threshold`, [userId])).rows;

  const streak = await getStreaks(client, userId, today);
  const solved = counts.easy + counts.medium + counts.hard;

  return {
    today,
    solved,
    easy: counts.easy, medium: counts.medium, hard: counts.hard,
    attempted: counts.attempted, revisit: counts.revisit,
    totalProblems: totals.all,
    totalByDifficulty: { easy: totals.easy, medium: totals.medium, hard: totals.hard },
    xp: calcXp(counts),
    streak,
    topics, heatmap, recent, achievements,
  };
}
