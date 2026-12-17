import { Router } from 'express';
import { query, withTransaction } from '../config/db.js';
import { HttpError, wrap } from '../utils/httpError.js';
import { requireAdmin } from '../middleware/auth.js';
import { DIFFICULTIES, cleanInt, cleanText, cleanHttpsUrl, cleanIdList } from '../utils/validators.js';

const slugify = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function cleanProblem(b = {}) {
  if (!DIFFICULTIES.includes(b.difficulty)) throw new HttpError(400, 'Difficulty must be Easy, Medium or Hard', 'difficulty');
  return {
    title: cleanText(b.title, 'title', 200, { required: true }),
    url: cleanHttpsUrl(b.url, 'url'),
    platformId: cleanInt(b.platformId, 'platformId'),
    difficulty: b.difficulty,
    summary: cleanText(b.summary, 'summary', 500),
    topicIds: cleanIdList(b.topicIds, 'topicIds', 10),
  };
}

// Give friendly messages for the two common database refusals
async function guarded(fn) {
  try { return await fn(); } catch (err) {
    if (err.code === '23505') throw new HttpError(409, 'That name or URL already exists');
    if (err.code === '23503' || err.code === '23001') throw new HttpError(409, 'Something you referenced does not exist, or is still in use');
    throw err;
  }
}

async function writeTopics(db, problemId, topicIds) {
  await db.query('DELETE FROM problem_topics WHERE problem_id = $1', [problemId]);
  if (topicIds.length) {
    await db.query('INSERT INTO problem_topics (problem_id, topic_id) SELECT $1, UNNEST($2::int[])', [problemId, topicIds]);
  }
}

export function adminRoutes() {
  const router = Router();
  router.use(requireAdmin);   // EVERY route below needs an administrator

  // ----- problems -----
  router.post('/problems', wrap(async (req, res) => {
    const p = cleanProblem(req.body);
    const id = await guarded(() => withTransaction(async (db) => {
      const { rows } = await db.query(
        `INSERT INTO problems (title, url, platform_id, difficulty, summary) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
        [p.title, p.url, p.platformId, p.difficulty, p.summary]);
      await writeTopics(db, rows[0].id, p.topicIds);
      return rows[0].id;
    }));
    res.status(201).json({ id });
  }));

  router.put('/problems/:id', wrap(async (req, res) => {
    const id = cleanInt(req.params.id, 'id');
    const p = cleanProblem(req.body);
    await guarded(() => withTransaction(async (db) => {
      const r = await db.query(
        `UPDATE problems SET title=$1, url=$2, platform_id=$3, difficulty=$4, summary=$5 WHERE id=$6`,
        [p.title, p.url, p.platformId, p.difficulty, p.summary, id]);
      if (!r.rowCount) throw new HttpError(404, 'Problem not found');
      await writeTopics(db, id, p.topicIds);
    }));
    res.json({ ok: true });
  }));

  router.delete('/problems/:id', wrap(async (req, res) => {
    const r = await query('DELETE FROM problems WHERE id = $1', [cleanInt(req.params.id, 'id')]);
    if (!r.rowCount) throw new HttpError(404, 'Problem not found');
    res.json({ ok: true });
  }));

  // ----- topics -----
  router.post('/topics', wrap(async (req, res) => {
    const name = cleanText(req.body?.name, 'name', 60, { required: true });
    const slug = slugify(name);
    if (!slug) throw new HttpError(400, 'Name must contain letters or numbers', 'name');
    const { rows } = await guarded(() => query('INSERT INTO topics (name, slug) VALUES ($1,$2) RETURNING id', [name, slug]));
    res.status(201).json({ id: rows[0].id });
  }));
  router.put('/topics/:id', wrap(async (req, res) => {
    const name = cleanText(req.body?.name, 'name', 60, { required: true });
    const r = await guarded(() => query('UPDATE topics SET name=$1, slug=$2 WHERE id=$3', [name, slugify(name), cleanInt(req.params.id, 'id')]));
    if (!r.rowCount) throw new HttpError(404, 'Topic not found');
    res.json({ ok: true });
  }));
  router.delete('/topics/:id', wrap(async (req, res) => {
    const r = await query('DELETE FROM topics WHERE id = $1', [cleanInt(req.params.id, 'id')]);
    if (!r.rowCount) throw new HttpError(404, 'Topic not found');
    res.json({ ok: true });
  }));

  // ----- platforms -----
  router.post('/platforms', wrap(async (req, res) => {
    const name = cleanText(req.body?.name, 'name', 50, { required: true });
    const baseUrl = req.body?.baseUrl ? cleanHttpsUrl(req.body.baseUrl, 'baseUrl') : null;
    const { rows } = await guarded(() => query('INSERT INTO platforms (name, base_url) VALUES ($1,$2) RETURNING id', [name, baseUrl]));
    res.status(201).json({ id: rows[0].id });
  }));
  router.put('/platforms/:id', wrap(async (req, res) => {
    const name = cleanText(req.body?.name, 'name', 50, { required: true });
    const baseUrl = req.body?.baseUrl ? cleanHttpsUrl(req.body.baseUrl, 'baseUrl') : null;
    const r = await guarded(() => query('UPDATE platforms SET name=$1, base_url=$2 WHERE id=$3', [name, baseUrl, cleanInt(req.params.id, 'id')]));
    if (!r.rowCount) throw new HttpError(404, 'Platform not found');
    res.json({ ok: true });
  }));
  router.delete('/platforms/:id', wrap(async (req, res) => {
    // problems.platform_id is ON DELETE RESTRICT: a platform that still has problems cannot be deleted
    const r = await guarded(() => query('DELETE FROM platforms WHERE id = $1', [cleanInt(req.params.id, 'id')]));
    if (!r.rowCount) throw new HttpError(404, 'Platform not found');
    res.json({ ok: true });
  }));

  return router;
}
