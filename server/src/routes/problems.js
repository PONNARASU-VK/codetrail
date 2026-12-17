import { Router } from 'express';
import { query } from '../config/db.js';
import { HttpError, wrap } from '../utils/httpError.js';
import { DIFFICULTIES, STATUSES, AVATARS, cleanInt, escapeLike } from '../utils/validators.js';

const SORTS = {
  newest: 'p.id DESC',
  title: 'p.title ASC',
  difficulty: `CASE p.difficulty WHEN 'Easy' THEN 1 WHEN 'Medium' THEN 2 ELSE 3 END ASC, p.title ASC`,
  difficulty_desc: `CASE p.difficulty WHEN 'Easy' THEN 1 WHEN 'Medium' THEN 2 ELSE 3 END DESC, p.title ASC`,
};

export function problemRoutes() {
  const router = Router();

  // Dropdown data for filters and forms
  router.get('/meta', wrap(async (req, res) => {
    const [topics, platforms, techniques] = await Promise.all([
      query('SELECT id, name, slug FROM topics ORDER BY name'),
      query('SELECT id, name, base_url AS "baseUrl" FROM platforms ORDER BY name'),
      query('SELECT id, name FROM techniques ORDER BY name'),
    ]);
    res.json({ topics: topics.rows, platforms: platforms.rows, techniques: techniques.rows,
      difficulties: DIFFICULTIES, statuses: STATUSES, avatars: AVATARS });
  }));

  router.get('/roadmap', wrap(async (req,res)=>{
    const {rows}=await query(`SELECT p.id,p.title,p.difficulty,p.url,r.category,up.status AS "myStatus" FROM roadmap_members r JOIN problems p ON p.id=r.problem_id LEFT JOIN user_problem_progress up ON up.problem_id=p.id AND up.user_id=$1 ORDER BY r.position`,[req.session?.userId??null]);
    res.json({items:rows});
  }));
  // Browse: search + filters + sort + pagination (all done inside PostgreSQL)
  router.get('/problems', wrap(async (req, res) => {
    const q = req.query;
    const page = q.page ? cleanInt(q.page, 'page', { max: 100000 }) : 1;
    const pageSize = q.pageSize ? cleanInt(q.pageSize, 'pageSize', { max: 50 }) : 20;
    const params = [req.session?.userId ?? null];   // $1 = current user (or null)
    const where = [];

    if (typeof q.search === 'string' && q.search.trim()) {
      params.push(`%${escapeLike(q.search.trim().slice(0, 100))}%`);
      where.push(`p.title ILIKE $${params.length}`);
    }
    if (q.difficulty) {
      if (!DIFFICULTIES.includes(q.difficulty)) throw new HttpError(400, 'Unknown difficulty', 'difficulty');
      params.push(q.difficulty); where.push(`p.difficulty = $${params.length}`);
    }
    if (q.platform) {
      params.push(cleanInt(q.platform, 'platform')); where.push(`p.platform_id = $${params.length}`);
    }
    if (q.topic) {
      params.push(cleanInt(q.topic, 'topic'));
      where.push(`EXISTS (SELECT 1 FROM problem_topics x WHERE x.problem_id = p.id AND x.topic_id = $${params.length})`);
    }
    if (q.status) {
      if (q.status === 'unsolved') where.push('up.id IS NULL');
      else if (STATUSES.includes(q.status)) { params.push(q.status); where.push(`up.status = $${params.length}`); }
      else throw new HttpError(400, 'Unknown status', 'status');
    }
    const orderBy = SORTS[q.sort] ?? SORTS.newest;   // whitelist: user text never reaches ORDER BY
    params.push(pageSize, (page - 1) * pageSize);

    const { rows } = await query(
      `SELECT p.id, p.title, p.url, p.difficulty, p.summary, pl.name AS platform, pl.id AS "platformId",
              COALESCE((SELECT json_agg(json_build_object('id', t.id, 'name', t.name) ORDER BY t.name)
                          FROM problem_topics pt JOIN topics t ON t.id = pt.topic_id WHERE pt.problem_id = p.id), '[]') AS topics,
              up.status AS "myStatus",
              COUNT(*) OVER()::int AS "total"
         FROM problems p
         JOIN platforms pl ON pl.id = p.platform_id
         LEFT JOIN user_problem_progress up ON up.problem_id = p.id AND up.user_id = $1
        ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
        ORDER BY ${orderBy}
        LIMIT $${params.length - 1} OFFSET $${params.length}`, params);

    const total = rows[0]?.total ?? 0;
    res.json({
      items: rows.map(({ total: _t, ...r }) => r),
      page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)),
    });
  }));

  router.get('/problems/:id', wrap(async (req, res) => {
    const id = cleanInt(req.params.id, 'id');
    const { rows } = await query(
      `SELECT p.id, p.title, p.url, p.difficulty, p.summary, pl.name AS platform,
              COALESCE((SELECT json_agg(json_build_object('id', t.id, 'name', t.name) ORDER BY t.name)
                          FROM problem_topics pt JOIN topics t ON t.id = pt.topic_id WHERE pt.problem_id = p.id), '[]') AS topics
         FROM problems p JOIN platforms pl ON pl.id = p.platform_id WHERE p.id = $1`, [id]);
    if (!rows[0]) throw new HttpError(404, 'Problem not found');

    let progress = null;
    if (req.session?.userId) {
      const r = await query(
        `SELECT up.id, up.status, up.language, up.approach, up.notes, up.time_complexity AS "timeComplexity",
                up.space_complexity AS "spaceComplexity", to_char(up.solved_date, 'YYYY-MM-DD') AS "solvedDate",
                COALESCE((SELECT json_agg(pt.technique_id) FROM progress_techniques pt WHERE pt.progress_id = up.id), '[]') AS "techniqueIds"
           FROM user_problem_progress up WHERE up.user_id = $1 AND up.problem_id = $2`, [req.session.userId, id]);
      progress = r.rows[0] ?? null;
    }
    res.json({ problem: rows[0], progress });
  }));

  return router;
}
