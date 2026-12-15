import { Router } from 'express';
import { query, withClient } from '../config/db.js';
import { HttpError, wrap } from '../utils/httpError.js';
import { requireAuth } from '../middleware/auth.js';
import { getUserStats } from '../services/statsService.js';
import { cleanBio, cleanAvatar, cleanBool, cleanLeetcodeUrl } from '../utils/validators.js';

const settingsJson = (s) => ({
  isProfilePublic: s.is_profile_public, leetcodeUrl: s.leetcode_url, showLeetcodePublicly: s.show_leetcode_publicly,
});

async function loadOwn(userId) {
  const { rows } = await query(
    `SELECT u.id, u.username, u.email, u.role, u.bio, u.avatar_key, u.created_at,
            s.is_profile_public, s.leetcode_url, s.show_leetcode_publicly
       FROM users u JOIN user_settings s ON s.user_id = u.id WHERE u.id = $1`, [userId]);
  if (!rows[0]) throw new HttpError(404, 'Account not found');
  return rows[0];
}

// ---- Private routes: /api/profile/me (the logged-in user's OWN data only) ----
export function profileRoutes() {
  const router = Router();
  router.use(requireAuth);

  router.get('/me', wrap(async (req, res) => {
    const u = await loadOwn(req.session.userId);
    const stats = await withClient((c) => getUserStats(c, u.id));
    res.json({
      user: { id: u.id, username: u.username, email: u.email, role: u.role, bio: u.bio, avatarKey: u.avatar_key, createdAt: u.created_at },
      settings: settingsJson(u),
      stats,
    });
  }));

  // Edit bio / avatar / visibility. Only fields that are sent are changed.
  router.patch('/me', wrap(async (req, res) => {
    const b = req.body || {};
    const userId = req.session.userId;
    const userSets = []; const userVals = [];
    if (b.bio !== undefined) { userVals.push(cleanBio(b.bio)); userSets.push(`bio = $${userVals.length}`); }
    if (b.avatarKey !== undefined) { userVals.push(cleanAvatar(b.avatarKey)); userSets.push(`avatar_key = $${userVals.length}`); }
    const setSets = []; const setVals = [];
    if (b.isProfilePublic !== undefined) { setVals.push(cleanBool(b.isProfilePublic, 'isProfilePublic')); setSets.push(`is_profile_public = $${setVals.length}`); }
    if (b.showLeetcodePublicly !== undefined) { setVals.push(cleanBool(b.showLeetcodePublicly, 'showLeetcodePublicly')); setSets.push(`show_leetcode_publicly = $${setVals.length}`); }
    if (!userSets.length && !setSets.length) throw new HttpError(400, 'Nothing to update');

    // Column names above are fixed strings written by us; only the VALUES come from the user.
    if (userSets.length) await query(`UPDATE users SET ${userSets.join(', ')} WHERE id = $${userVals.length + 1}`, [...userVals, userId]);
    if (setSets.length) await query(`UPDATE user_settings SET ${setSets.join(', ')} WHERE user_id = $${setVals.length + 1}`, [...setVals, userId]);

    const u = await loadOwn(userId);
    res.json({ user: { bio: u.bio, avatarKey: u.avatar_key }, settings: settingsJson(u) });
  }));

  // LeetCode link: add / edit (PUT) and remove (DELETE). Manual URL only, nothing is fetched from LeetCode.
  router.put('/me/leetcode', wrap(async (req, res) => {
    const url = cleanLeetcodeUrl(req.body?.url);
    await query('UPDATE user_settings SET leetcode_url = $1 WHERE user_id = $2', [url, req.session.userId]);
    res.json({ leetcodeUrl: url });
  }));

  router.delete('/me/leetcode', wrap(async (req, res) => {
    await query('UPDATE user_settings SET leetcode_url = NULL, show_leetcode_publicly = false WHERE user_id = $1', [req.session.userId]);
    res.json({ leetcodeUrl: null });
  }));

  return router;
}

// ---- Public route: /api/users/:username ----
export function publicProfileRoutes() {
  const router = Router();
  router.get('/:username', wrap(async (req, res) => {
    const { rows } = await query(
      `SELECT u.id, u.username, u.bio, u.avatar_key, u.created_at,
              s.is_profile_public, s.leetcode_url, s.show_leetcode_publicly
         FROM users u JOIN user_settings s ON s.user_id = u.id WHERE lower(u.username) = lower($1)`,
      [String(req.params.username).slice(0, 30)]);
    const u = rows[0];
    const isOwner = req.session?.userId === u?.id;
    // Private (or missing) profiles look exactly the same: 404. Owners may preview their own.
    if (!u || (!u.is_profile_public && !isOwner)) throw new HttpError(404, 'Profile not found');

    const stats = await withClient((c) => getUserStats(c, u.id));
    res.json({
      user: { username: u.username, bio: u.bio, avatarKey: u.avatar_key, createdAt: u.created_at },
      // Never included: email, password hash, role, settings
      leetcodeUrl: u.show_leetcode_publicly ? u.leetcode_url : null,
      stats,
      isOwner,
      isPublic: u.is_profile_public,
    });
  }));
  return router;
}
