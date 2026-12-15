import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcrypt';
import { Client, resetDb, startServer, shutdown, sql, problemIds, closePoolWhenDone, PASSWORD } from './helpers.js';

closePoolWhenDone();

describe('leaderboards', () => {
  let server; let ids; const uid = {};
  const anon = () => new Client(server.base);

  async function addUser(name, isPublic = true) {
    const hash = await bcrypt.hash(PASSWORD, 4);
    const { rows } = await sql(`INSERT INTO users (username, email, password_hash) VALUES ($1,$2,$3) RETURNING id`, [name, `${name}@test.dev`, hash]);
    await sql('INSERT INTO user_settings (user_id, is_profile_public) VALUES ($1,$2)', [rows[0].id, isPublic]);
    uid[name] = rows[0].id;
  }
  // give a user solved rows with a chosen "time ago" (SQL interval text)
  async function solved(name, problemList, ago = '0 minutes', status = 'solved') {
    for (const pid of problemList) {
      await sql(`INSERT INTO user_problem_progress (user_id, problem_id, status, first_solved_at)
                 VALUES ($1,$2,$3::varchar, CASE WHEN $3::varchar = 'solved' THEN now() - $4::interval END)`, [uid[name], pid, status, ago]);
    }
  }

  before(async () => {
    await resetDb(); server = await startServer(); ids = await problemIds();
    for (const n of ['alice', 'bob', 'gina', 'dave', 'frank', 'hank']) await addUser(n);
    await addUser('erin', false);
    const [e0, e1, e2, e3, e4] = ids.Easy;
    await solved('alice', [ids.Easy[0], ids.Medium[0], ids.Hard[0]]);         // 3 solved, 70 xp, today
    await solved('bob', [e0, e1, e2]);                                         // 3 solved, 30 xp, today
    await solved('gina', [e0, e1, e2]);                                        // 3 solved, 30 xp (ties with bob)
    await solved('erin', [e0, e1, e2, e3, e4]);                                // PRIVATE: must never appear
    await solved('dave', [e0, e1, e2, e3, e4], '45 days');                     // all-time only
    await solved('frank', [e0, e1], '30 hours');                               // before today's IST midnight
    await solved('hank', [e0, e1, e2, e3], '0 minutes', 'attempted');          // attempted does not count
  });
  after(() => shutdown(server));

  const board = async (period, extra = '') => (await anon().get(`/api/leaderboard?period=${period}${extra}`)).data;
  const names = (b) => b.items.map((i) => i.username);

  it('daily: ranks by solved, then XP; equal scores share a rank; private/attempted excluded', async () => {
    const b = await board('daily');
    assert.deepEqual(names(b), ['alice', 'bob', 'gina']);
    assert.deepEqual(b.items.map((i) => i.rank), [1, 2, 2]);
    assert.deepEqual(b.items.map((i) => [i.solved, i.xp]), [[3, 70], [3, 30], [3, 30]]);
    assert.ok(!names(b).includes('erin') && !names(b).includes('hank') && !names(b).includes('dave') && !names(b).includes('frank'));
  });

  it('weekly/monthly exclude old activity; all-time includes everything public', async () => {
    for (const p of ['weekly', 'monthly']) {
      const b = await board(p);
      assert.ok(!names(b).includes('dave'), p);          // 45 days ago
      assert.ok(names(b).includes('alice'), p);
      assert.ok(!names(b).includes('erin'), p);
    }
    const all = await board('all');
    assert.deepEqual(names(all), ['dave', 'alice', 'bob', 'gina', 'frank']);
    assert.deepEqual(all.items.map((i) => i.rank), [1, 2, 3, 3, 5]);   // standard competition ranking (1,2,3,3,5)
  });

  it('exposes only username, avatar, solved, xp and rank', async () => {
    const b = await board('all');
    assert.deepEqual(Object.keys(b.items[0]).sort(), ['avatarKey', 'rank', 'solved', 'username', 'xp']);
    assert.ok(!JSON.stringify(b).includes('@test.dev'));
  });

  it('includes my own rank when logged in (and null when not ranked)', async () => {
    const c = anon(); await c.post('/api/auth/login', { identifier: 'bob', password: PASSWORD });
    const b = (await c.get('/api/leaderboard?period=daily')).data;
    assert.equal(b.me.username, 'bob'); assert.equal(b.me.rank, 2);
    const e = anon(); await e.post('/api/auth/login', { identifier: 'erin', password: PASSWORD });
    assert.equal((await e.get('/api/leaderboard?period=daily')).data.me, null);   // private profile is not ranked
    assert.equal((await board('daily')).me, null);
  });

  it('paginates (20 per page) and rejects bad parameters', async () => {
    for (let i = 0; i < 25; i++) { await addUser(`bulk${i}`); await solved(`bulk${i}`, [ids.Easy[0]], '0 minutes'); }
    const p1 = await board('daily', '&page=1'); const p2 = await board('daily', '&page=2');
    assert.equal(p1.items.length, 20); assert.equal(p2.items.length, 8);       // 28 ranked users
    assert.equal(p1.total, 28); assert.equal(p1.totalPages, 2);
    assert.equal(new Set([...names(p1), ...names(p2)]).size, 28);               // no overlaps between pages
    assert.equal((await anon().get('/api/leaderboard?period=yearly')).status, 400);
    assert.equal((await anon().get('/api/leaderboard?page=0')).status, 400);
    assert.equal((await anon().get(`/api/leaderboard?period=all'; DROP TABLE users;--`)).status, 400);
  });

  it('the leaderboard query uses an index-friendly plan on a larger data set', async () => {
    await sql(`INSERT INTO user_problem_progress (user_id, problem_id, status, first_solved_at)
               SELECT u.id, p.id, 'solved', now() - (random() * interval '60 days')
                 FROM (SELECT id FROM users WHERE username LIKE 'bulk%') u CROSS JOIN LATERAL
                      (SELECT id FROM problems WHERE id > 20 ORDER BY random() LIMIT 40) p ON CONFLICT DO NOTHING`);
    const t0 = Date.now();
    const b = await board('monthly');
    assert.ok(b.total > 0);
    assert.ok(Date.now() - t0 < 1000, `leaderboard took ${Date.now() - t0}ms`);
  });
});
