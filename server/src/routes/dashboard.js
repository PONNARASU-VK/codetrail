import { Router } from 'express';
import { withClient } from '../config/db.js';
import { wrap } from '../utils/httpError.js';
import { requireAuth } from '../middleware/auth.js';
import { getUserStats } from '../services/statsService.js';

export function dashboardRoutes() {
  const router = Router();
  router.get('/', requireAuth, wrap(async (req, res) => {
    res.json(await withClient((c) => getUserStats(c, req.session.userId)));
  }));
  return router;
}
