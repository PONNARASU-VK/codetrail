import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { makeUser, resetDb, startServer, shutdown, sql, problemIds, closePoolWhenDone } from './helpers.js';
import { withClient } from '../src/config/db.js';
import { getStreaks } from '../src/services/statsService.js';

closePoolWhenDone();

describe('problem tracking, XP, streaks, achievements', () => {
  let server; let ids;
  before(async () => { await resetDb(); server = await startServer(); ids = await problemIds(); });
  after(() => shutdown(server));

  const solve = (c, id, extra = {}) => c.put(`/api/progress/${id}`, { status: 'solved', ...extra });
  const dash = async (c) => (await c.get('/api/dashboard')).data;

  it('a new user starts with zeros', async () => {
    const c = await makeUser(server.base, 'fresh');
    const d = await dash(c);
    assert.equal(d.solved, 0); assert.equal(d.xp, 0);
    assert.deepEqual(d.streak, { current: 0, longest: 0 });
    assert.equal(d.totalProblems, 115);
  });

  it('solving awards XP once; repeating the update gives nothing extra', async () => {
    const c = await makeUser(server.base, 'solver');
    const first = await solve(c, ids.Easy[0], { language: 'Python', notes: 'hash map', techniqueIds: [1, 4] });
    assert.equal(first.status, 200);
    assert.equal(first.data.xpGained, 10);
    for (let i = 0; i < 3; i++) assert.equal((await solve(c, ids.Easy[0], { notes: `edit ${i}` })).data.xpGained, 0);
    const d = await dash(c);
    assert.equal(d.solved, 1); assert.equal(d.easy, 1); assert.equal(d.xp, 10);
    assert.equal(d.heatmap.length, 1);
    assert.equal(d.heatmap[0].count, 1);                 // repeated saves did not add activity credit
    assert.deepEqual(d.streak, { current: 1, longest: 1 });
    const { rows } = await sql(`SELECT COUNT(*)::int AS n FROM user_problem_progress WHERE user_id = $1`, [c.user.id]);
    assert.equal(rows[0].n, 1);                          // exactly one record per user+problem
  });

  it('XP per difficulty is 10/20/40; several solves on one day = ONE streak day', async () => {
    const c = await makeUser(server.base, 'xpuser');
    assert.equal((await solve(c, ids.Easy[1])).data.xpGained, 10);
    assert.equal((await solve(c, ids.Medium[0])).data.xpGained, 20);
    assert.equal((await solve(c, ids.Hard[0])).data.xpGained, 40);
    const d = await dash(c);
    assert.equal(d.xp, 70); assert.equal(d.solved, 3);
    assert.equal(d.heatmap[0].count, 3);                 // heatmap intensity counts all three...
    assert.deepEqual(d.streak, { current: 1, longest: 1 }); // ...but it is still one active day
  });

  it('solved -> attempted -> solved never earns credit twice', async () => {
    const c = await makeUser(server.base, 'flipper');
    await solve(c, ids.Medium[1]);
    await c.put(`/api/progress/${ids.Medium[1]}`, { status: 'attempted' });
    let d = await dash(c);
    assert.equal(d.solved, 0); assert.equal(d.xp, 0); assert.equal(d.attempted, 1);
    const again = await solve(c, ids.Medium[1]);
    assert.equal(again.data.xpGained, 0);
    d = await dash(c);
    assert.equal(d.solved, 1); assert.equal(d.xp, 20); assert.equal(d.heatmap[0].count, 1);
  });

  it('attempted/revisit do not count as solved or create streak activity', async () => {
    const c = await makeUser(server.base, 'tryer');
    await c.put(`/api/progress/${ids.Easy[2]}`, { status: 'attempted' });
    await c.put(`/api/progress/${ids.Easy[3]}`, { status: 'revisit' });
    const d = await dash(c);
    assert.equal(d.solved, 0); assert.equal(d.heatmap.length, 0); assert.equal(d.streak.current, 0);
  });

  it('the browser cannot supply XP, streaks, counts or another user id', async () => {
    const victim = await makeUser(server.base, 'victim2');
    const cheat = await makeUser(server.base, 'cheater');
    const r = await cheat.put(`/api/progress/${ids.Easy[4]}`, {
      status: 'attempted', xp: 99999, streak: 365, solved: 500, userId: victim.user.id, user_id: victim.user.id, firstSolvedAt: '2020-01-01' });
    assert.equal(r.status, 200);
    const d = await dash(cheat);
    assert.equal(d.xp, 0); assert.equal(d.solved, 0); assert.equal(d.streak.longest, 0);
    const { rows } = await sql('SELECT COUNT(*)::int AS n FROM user_problem_progress WHERE user_id = $1', [victim.user.id]);
    assert.equal(rows[0].n, 0);                          // the victim's data was never touched
  });

  it('validates progress input', async () => {
    const c = await makeUser(server.base, 'validator');
    const id = ids.Easy[5];
    const bad = [
      [{ status: 'done' }, 'status'],
      [{}, 'status'],
      [{ status: 'solved', notes: 'x'.repeat(5001) }, 'notes'],
      [{ status: 'solved', language: 'x'.repeat(31) }, 'language'],
      [{ status: 'solved', solvedDate: '2999-01-01' }, 'solvedDate'],
      [{ status: 'solved', solvedDate: '2026-02-30' }, 'solvedDate'],
      [{ status: 'solved', solvedDate: 'yesterday' }, 'solvedDate'],
      [{ status: 'solved', techniqueIds: [99999] }, 'techniqueIds'],
      [{ status: 'solved', techniqueIds: 'abc' }, 'techniqueIds'],
      [{ status: 'solved', notes: 123 }, 'notes'],
    ];
    for (const [body, field] of bad) {
      const r = await c.put(`/api/progress/${id}`, body);
      assert.equal(r.status, 400, JSON.stringify(body));
      assert.equal(r.data.field, field, JSON.stringify(body));
    }
    assert.equal((await c.put('/api/progress/999999', { status: 'solved' })).status, 404);
    assert.equal((await c.put('/api/progress/abc', { status: 'solved' })).status, 400);
    assert.equal((await dash(c)).solved, 0);             // failed requests left no trace
  });

  it('achievements are earned from verified counts, exactly once', async () => {
    const c = await makeUser(server.base, 'achiever');
    const all = [...ids.Easy, ...ids.Medium].slice(0, 12);
    let awarded = [];
    for (let i = 0; i < 12; i++) {
      const r = await solve(c, all[i]);
      awarded.push(...r.data.newAchievements.map((a) => `${i + 1}:${a.code}`));
    }
    assert.deepEqual(awarded, ['10:problem-explorer']);
    const d = await dash(c);
    assert.equal(d.achievements.filter((a) => a.earnedAt).length, 1);
    await solve(c, all[0], { notes: 'again' });          // repeat: no duplicate award
    const { rows } = await sql('SELECT COUNT(*)::int AS n FROM user_achievements WHERE user_id = $1', [c.user.id]);
    assert.equal(rows[0].n, 1);
  });

  it('deleting a solved record takes back XP and its streak credit', async () => {
    const c = await makeUser(server.base, 'deleter');
    await solve(c, ids.Easy[6]);
    assert.equal((await dash(c)).streak.current, 1);
    assert.equal((await c.del(`/api/progress/${ids.Easy[6]}`)).status, 200);
    const d = await dash(c);
    assert.equal(d.solved, 0); assert.equal(d.xp, 0); assert.equal(d.heatmap.length, 0); assert.equal(d.streak.current, 0);
    assert.equal((await c.del(`/api/progress/${ids.Easy[6]}`)).status, 404);
  });

  it('CONCURRENCY: 30 simultaneous "solved" requests for one problem = one credit', async () => {
    const c = await makeUser(server.base, 'racer');
    const results = await Promise.all(Array.from({ length: 30 }, (_, i) => solve(c, ids.Hard[1], { notes: `req ${i}` })));
    assert.ok(results.every((r) => r.status === 200));
    assert.equal(results.filter((r) => r.data.xpGained > 0).length, 1);   // exactly one request got the reward
    const d = await dash(c);
    assert.equal(d.solved, 1); assert.equal(d.xp, 40); assert.equal(d.heatmap[0].count, 1);
    const { rows } = await sql('SELECT COUNT(*)::int AS n FROM user_problem_progress WHERE user_id = $1', [c.user.id]);
    assert.equal(rows[0].n, 1);
  });

  it('CONCURRENCY: 12 simultaneous different problems are all counted, achievement awarded once', async () => {
    const c = await makeUser(server.base, 'racer2');
    const pick = [...ids.Easy.slice(0, 6), ...ids.Medium.slice(0, 6)];
    const results = await Promise.all(pick.map((id) => solve(c, id)));
    assert.ok(results.every((r) => r.status === 200));
    const d = await dash(c);
    assert.equal(d.solved, 12); assert.equal(d.xp, 6 * 10 + 6 * 20); assert.equal(d.heatmap[0].count, 12);
    assert.equal(d.streak.current, 1);
    const { rows } = await sql(`SELECT COUNT(*)::int AS n FROM user_achievements WHERE user_id = $1`, [c.user.id]);
    assert.equal(rows[0].n, 1);
    assert.equal(results.flatMap((r) => r.data.newAchievements).length, 1);
  });

  it('CONCURRENCY: many users at once do not interfere with each other', async () => {
    const users = await Promise.all(Array.from({ length: 20 }, (_, i) => makeUser(server.base, `multi${i}`)));
    await Promise.all(users.flatMap((u, i) => [ids.Easy[i % 10], ids.Medium[i % 10]].map((id) => solve(u, id))));
    const dashes = await Promise.all(users.map(dash));
    assert.ok(dashes.every((d) => d.solved === 2 && d.xp === 30));
  });

  it('problem detail returns my saved record including technique ids', async () => {
    const c = await makeUser(server.base, 'detailer');
    await solve(c, ids.Easy[7], { language: 'Java', approach: 'two pointers', timeComplexity: 'O(n)', spaceComplexity: 'O(1)', techniqueIds: [2, 5], solvedDate: '2026-01-15' });
    const r = await c.get(`/api/problems/${ids.Easy[7]}`);
    assert.equal(r.data.progress.language, 'Java');
    assert.equal(r.data.progress.solvedDate, '2026-01-15');
    assert.deepEqual(r.data.progress.techniqueIds.sort(), [2, 5]);
    assert.equal(r.data.progress.timeComplexity, 'O(n)');
  });

  it('streak calculation edge cases (IST day boundaries, grace period, broken streaks)', async () => {
    const c = await makeUser(server.base, 'streaker');
    const uid = c.user.id;
    const check = async (label, today, days, expected) => {
      await sql('DELETE FROM user_daily_activity WHERE user_id = $1', [uid]);
      for (const d of days) await sql('INSERT INTO user_daily_activity (user_id, activity_date) VALUES ($1, $2)', [uid, d]);
      const s = await withClient((cl) => getStreaks(cl, uid, today));
      assert.deepEqual(s, expected, label);
    };
    await check('no activity', '2026-12-13', [], { current: 0, longest: 0 });
    await check('today only', '2026-12-13', ['2026-12-13'], { current: 1, longest: 1 });
    await check('3 days ending today', '2026-12-13', ['2026-12-11', '2026-12-12', '2026-12-13'], { current: 3, longest: 3 });
    await check('yesterday keeps streak alive', '2026-12-13', ['2026-12-11', '2026-12-12'], { current: 2, longest: 2 });
    await check('missed a day: broken', '2026-12-13', ['2026-12-10', '2026-12-11'], { current: 0, longest: 2 });
    await check('old long run preserved', '2026-12-13', ['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-12-12', '2026-12-13'], { current: 2, longest: 5 });
    await check('month boundary', '2026-03-01', ['2026-02-27', '2026-02-28', '2026-03-01'], { current: 3, longest: 3 });
    await check('year boundary', '2027-01-01', ['2026-12-30', '2026-12-31', '2027-01-01'], { current: 3, longest: 3 });
    await check('gap in middle', '2026-12-13', ['2026-12-09', '2026-12-10', '2026-12-12', '2026-12-13'], { current: 2, longest: 2 });
  });
});
