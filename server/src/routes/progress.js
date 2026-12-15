import { Router } from 'express';
import { query } from '../config/db.js';
import { wrap, HttpError } from '../utils/httpError.js';
import { requireAuth } from '../middleware/auth.js';
import { saveProgress, deleteProgress } from '../services/progressService.js';
import { STATUSES, cleanInt, cleanText, cleanDate, cleanIdList } from '../utils/validators.js';

export function progressRoutes() {
  const router = Router();
  router.use(requireAuth);

  // Create or update MY record for a problem. The user id comes from the session, never from the request.
  router.put('/:problemId', wrap(async (req, res) => {
    const b = req.body || {};
    const problemId = cleanInt(req.params.problemId, 'problemId');
    if (!STATUSES.includes(b.status)) throw new HttpError(400, 'Status must be solved, attempted or revisit', 'status');
    const data = {
      status: b.status,
      language: cleanText(b.language, 'language', 30),
      approach: cleanText(b.approach, 'approach', 5000),
      notes: cleanText(b.notes, 'notes', 5000),
      timeComplexity: cleanText(b.timeComplexity, 'timeComplexity', 40),
      spaceComplexity: cleanText(b.spaceComplexity, 'spaceComplexity', 40),
      solvedDate: cleanDate(b.solvedDate, 'solvedDate'),
      techniqueIds: cleanIdList(b.techniqueIds, 'techniqueIds', 15),
    };
    const result = await saveProgress(req.session.userId, problemId, data);
    res.json(result);
  }));

  router.delete('/:problemId', wrap(async (req, res) => {
    await deleteProgress(req.session.userId, cleanInt(req.params.problemId, 'problemId'));
    res.json({ ok: true });
  }));

  // My tracked problems (paginated)
  router.get('/', wrap(async (req, res) => {
    const page = req.query.page ? cleanInt(req.query.page, 'page', { max: 100000 }) : 1;
    const pageSize = 20;
    const params = [req.session.userId];
    let statusSql = '';
    if (req.query.status) {
      if (!STATUSES.includes(req.query.status)) throw new HttpError(400, 'Unknown status', 'status');
      params.push(req.query.status); statusSql = `AND up.status = $${params.length}`;
    }
    params.push(pageSize, (page - 1) * pageSize);
    const { rows } = await query(
      `SELECT up.problem_id AS "problemId", p.title, p.difficulty, up.status, up.language,
              up.updated_at AS "updatedAt", COUNT(*) OVER()::int AS total
         FROM user_problem_progress up JOIN problems p ON p.id = up.problem_id
        WHERE up.user_id = $1 ${statusSql}
        ORDER BY up.updated_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`, params);
    const total = rows[0]?.total ?? 0;
    res.json({ items: rows.map(({ total: _t, ...r }) => r), page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) });
  }));

  return router;
}
