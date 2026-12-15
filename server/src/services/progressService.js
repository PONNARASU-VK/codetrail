// Saving progress. This is the most important piece of business logic, so it is one
// transaction: either EVERYTHING below is saved, or nothing is.
import { config } from '../config/env.js';
import { withTransaction } from '../config/db.js';
import { HttpError } from '../utils/httpError.js';
import { XP_BY_DIFFICULTY } from '../utils/xp.js';
import { runExclusive } from '../utils/mutex.js';

// Public entry point: same-user requests queue up in memory first, then the database lock
// (inside) protects us if the app ever runs as several server processes.
export const saveProgress = (userId, problemId, data) =>
  runExclusive(`user:${userId}`, () => saveProgressTx(userId, problemId, data));

async function saveProgressTx(userId, problemId, data) {
  return withTransaction(async (db) => {
    // 1. Lock THIS user's row. Two requests from the same user now run one after the other,
    //    so rapid double-clicks / parallel requests can never double-count anything.
    //    Other users are not affected.
    await db.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [userId]);

    const problem = (await db.query('SELECT id, difficulty FROM problems WHERE id = $1', [problemId])).rows[0];
    if (!problem) throw new HttpError(404, 'Problem not found');

    // Only techniques that really exist are accepted
    if (data.techniqueIds.length) {
      const { rows } = await db.query('SELECT id FROM techniques WHERE id = ANY($1::int[])', [data.techniqueIds]);
      if (rows.length !== data.techniqueIds.length) throw new HttpError(400, 'Unknown technique selected', 'techniqueIds');
    }

    const before = (await db.query(
      'SELECT first_solved_at FROM user_problem_progress WHERE user_id = $1 AND problem_id = $2', [userId, problemId],
    )).rows[0];

    // 2. A problem earns credit ONCE: the first time it becomes "solved".
    const earnsCreditNow = data.status === 'solved' && !before?.first_solved_at;

    // solved_date defaults to today (IST) for solved problems; it is only a display value.
    const solvedDate = data.solvedDate
      ?? (data.status === 'solved' ? (await db.query(`SELECT (now() AT TIME ZONE $1)::date::text AS d`, [config.timezone])).rows[0].d : null);
    if (solvedDate) {
      const { rows } = await db.query(`SELECT $1::date > (now() AT TIME ZONE $2)::date AS future`, [solvedDate, config.timezone]);
      if (rows[0].future) throw new HttpError(400, 'Solved date cannot be in the future', 'solvedDate');
    }

    // 3. Insert or update the ONE row for (user, problem). first_solved_at is never overwritten.
    const progress = (await db.query(
      `INSERT INTO user_problem_progress
         (user_id, problem_id, status, language, approach, notes, time_complexity, space_complexity, solved_date, first_solved_at)
       VALUES ($1,$2,$3::varchar,$4,$5,$6,$7,$8,$9, CASE WHEN $3::varchar = 'solved' THEN now() END)
       ON CONFLICT (user_id, problem_id) DO UPDATE SET
         status = EXCLUDED.status, language = EXCLUDED.language, approach = EXCLUDED.approach,
         notes = EXCLUDED.notes, time_complexity = EXCLUDED.time_complexity,
         space_complexity = EXCLUDED.space_complexity, solved_date = EXCLUDED.solved_date,
         first_solved_at = COALESCE(user_problem_progress.first_solved_at, EXCLUDED.first_solved_at),
         updated_at = now()
       RETURNING id, status, first_solved_at`,
      [userId, problemId, data.status, data.language, data.approach, data.notes,
        data.timeComplexity, data.spaceComplexity, solvedDate],
    )).rows[0];

    // 4. Replace the technique tags
    await db.query('DELETE FROM progress_techniques WHERE progress_id = $1', [progress.id]);
    if (data.techniqueIds.length) {
      await db.query(
        'INSERT INTO progress_techniques (progress_id, technique_id) SELECT $1, UNNEST($2::int[])',
        [progress.id, data.techniqueIds],
      );
    }

    // 5. Streak credit: first-time solves only. Many solves on one day = still ONE active day.
    if (earnsCreditNow) {
      await db.query(
        `INSERT INTO user_daily_activity (user_id, activity_date, solved_count)
         VALUES ($1, (now() AT TIME ZONE $2)::date, 1)
         ON CONFLICT (user_id, activity_date) DO UPDATE SET solved_count = user_daily_activity.solved_count + 1`,
        [userId, config.timezone],
      );
    }

    // 6. Achievements come from the verified solved count in the database.
    const newlyEarned = (await db.query(
      `INSERT INTO user_achievements (user_id, achievement_id)
       SELECT $1, a.id FROM achievements a
        WHERE a.threshold <= (SELECT COUNT(*) FROM user_problem_progress WHERE user_id = $1 AND status = 'solved')
       ON CONFLICT (user_id, achievement_id) DO NOTHING
       RETURNING achievement_id`, [userId],
    )).rows;
    let achievements = [];
    if (newlyEarned.length) {
      achievements = (await db.query(
        'SELECT code, name, description, threshold FROM achievements WHERE id = ANY($1::int[]) ORDER BY threshold',
        [newlyEarned.map((r) => r.achievement_id)],
      )).rows;
    }

    return {
      progressId: progress.id,
      status: progress.status,
      xpGained: earnsCreditNow ? XP_BY_DIFFICULTY[problem.difficulty] : 0,
      newAchievements: achievements,
    };
  });
}

// Deleting a SOLVED record also takes back its streak credit, so "solve, delete, solve again
// tomorrow" cannot be used to farm extra active days.
export const deleteProgress = (userId, problemId) =>
  runExclusive(`user:${userId}`, () => deleteProgressTx(userId, problemId));

async function deleteProgressTx(userId, problemId) {
  return withTransaction(async (db) => {
    await db.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [userId]);
    const row = (await db.query(
      `DELETE FROM user_problem_progress WHERE user_id = $1 AND problem_id = $2
       RETURNING (first_solved_at AT TIME ZONE $3)::date AS day`, [userId, problemId, config.timezone],
    )).rows[0];
    if (!row) throw new HttpError(404, 'No progress record for this problem');
    if (row.day) {
      // A day with only this one solve disappears; otherwise just lower the count.
      await db.query(
        'DELETE FROM user_daily_activity WHERE user_id = $1 AND activity_date = $2 AND solved_count <= 1', [userId, row.day]);
      await db.query(
        'UPDATE user_daily_activity SET solved_count = solved_count - 1 WHERE user_id = $1 AND activity_date = $2', [userId, row.day]);
    }
  });
}
