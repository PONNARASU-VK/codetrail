import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client, makeUser, resetDb, startServer, shutdown, sql, problemIds, closePoolWhenDone, PASSWORD } from './helpers.js';
import { createOrPromoteAdmin } from '../src/services/userService.js';

closePoolWhenDone();

describe('admin management', () => {
  let server; let admin; let user; let ids;
  const anon = () => new Client(server.base);
  const body = (o = {}) => ({ title: 'Admin Problem', url: 'https://leetcode.com/problems/admin-problem/', platformId: 1, difficulty: 'Medium', summary: 'x', topicIds: [1, 2], ...o });

  before(async () => {
    await resetDb(); server = await startServer(); ids = await problemIds();
    user = await makeUser(server.base, 'normal');
    await createOrPromoteAdmin({ username: 'boss', email: 'boss@test.dev', password: PASSWORD });
    admin = anon(); assert.equal((await admin.post('/api/auth/login', { identifier: 'boss', password: PASSWORD })).data.user.role, 'admin');
  });
  after(() => shutdown(server));

  it('anonymous users get 401 and normal users get 403 on EVERY admin route', async () => {
    const routes = [['post', '/api/admin/problems'], ['put', '/api/admin/problems/1'], ['delete', '/api/admin/problems/1'],
      ['post', '/api/admin/topics'], ['put', '/api/admin/topics/1'], ['delete', '/api/admin/topics/1'],
      ['post', '/api/admin/platforms'], ['put', '/api/admin/platforms/1'], ['delete', '/api/admin/platforms/1']];
    for (const [m, p] of routes) {
      const call = (who) => (m === 'delete' ? who.del(p) : who[m](p, body()));
      assert.equal((await call(anon())).status, 401, `anon ${m} ${p}`);
      assert.equal((await call(user)).status, 403, `user ${m} ${p}`);
    }
    const { rows } = await sql('SELECT COUNT(*)::int AS n FROM problems');
    assert.equal(rows[0].n, 115);                              // nothing was changed
  });

  it('admin can create, edit and delete problems (with topics)', async () => {
    const created = await admin.post('/api/admin/problems', body());
    assert.equal(created.status, 201);
    const id = created.data.id;
    let detail = (await anon().get(`/api/problems/${id}`)).data.problem;
    assert.equal(detail.title, 'Admin Problem'); assert.equal(detail.topics.length, 2);
    assert.equal((await admin.put(`/api/admin/problems/${id}`, body({ title: 'Renamed', difficulty: 'Hard', topicIds: [3] }))).status, 200);
    detail = (await anon().get(`/api/problems/${id}`)).data.problem;
    assert.equal(detail.title, 'Renamed'); assert.equal(detail.difficulty, 'Hard'); assert.equal(detail.topics.length, 1);
    assert.equal((await admin.del(`/api/admin/problems/${id}`)).status, 200);
    assert.equal((await anon().get(`/api/problems/${id}`)).status, 404);
    assert.equal((await admin.del(`/api/admin/problems/${id}`)).status, 404);
  });

  it('validates problem input and rejects duplicates / unknown platforms', async () => {
    const bad = [body({ title: '' }), body({ title: 'x'.repeat(201) }), body({ url: 'http://insecure.com/p' }), body({ url: 'javascript:alert(1)' }),
      body({ url: 'nope' }), body({ difficulty: 'Insane' }), body({ platformId: 'abc' }), body({ topicIds: 'x' }), body({ summary: 'x'.repeat(501) })];
    for (const b of bad) assert.equal((await admin.post('/api/admin/problems', b)).status, 400, JSON.stringify(b).slice(0, 80));
    assert.equal((await admin.post('/api/admin/problems', body({ url: 'https://leetcode.com/problems/two-sum/' }))).status, 409);   // duplicate URL
    assert.equal((await admin.post('/api/admin/problems', body({ platformId: 999, url: 'https://x.com/a' }))).status, 409);          // unknown platform
    assert.equal((await admin.post('/api/admin/problems', body({ topicIds: [9999], url: 'https://x.com/b' }))).status, 409);         // unknown topic
    const { rows } = await sql(`SELECT COUNT(*)::int AS n FROM problems WHERE url IN ('https://x.com/a','https://x.com/b')`);
    assert.equal(rows[0].n, 0);                                // the transaction rolled back completely
  });

  it('deleting a problem removes users\' progress for it', async () => {
    const created = await admin.post('/api/admin/problems', body({ url: 'https://leetcode.com/problems/temp/' }));
    await user.put(`/api/progress/${created.data.id}`, { status: 'solved' });
    assert.equal((await user.get('/api/dashboard')).data.solved, 1);
    await admin.del(`/api/admin/problems/${created.data.id}`);
    assert.equal((await user.get('/api/dashboard')).data.solved, 0);
  });

  it('admin manages topics and platforms; platforms in use cannot be deleted', async () => {
    const t = await admin.post('/api/admin/topics', { name: 'Math & Geometry' });
    assert.equal(t.status, 201);
    assert.equal((await admin.post('/api/admin/topics', { name: 'Math & Geometry' })).status, 409);
    assert.equal((await admin.put(`/api/admin/topics/${t.data.id}`, { name: 'Math' })).status, 200);
    assert.ok((await anon().get('/api/meta')).data.topics.some((x) => x.name === 'Math' && x.slug === 'math'));
    assert.equal((await admin.del(`/api/admin/topics/${t.data.id}`)).status, 200);

    const p = await admin.post('/api/admin/platforms', { name: 'CodeChef', baseUrl: 'https://www.codechef.com' });
    assert.equal(p.status, 201);
    assert.equal((await admin.post('/api/admin/platforms', { name: 'X', baseUrl: 'http://insecure.com' })).status, 400);
    assert.equal((await admin.del('/api/admin/platforms/1')).status, 409);            // LeetCode still has problems
    assert.equal((await admin.del(`/api/admin/platforms/${p.data.id}`)).status, 200);  // empty one is fine
  });

  it('admin rights are re-checked in the database on every request', async () => {
    assert.equal((await admin.post('/api/admin/topics', { name: 'Temp Topic' })).status, 201);
    await sql(`UPDATE users SET role = 'user' WHERE username = 'boss'`);               // demoted while still logged in
    assert.equal((await admin.post('/api/admin/topics', { name: 'Another Topic' })).status, 403);
  });

  it('createOrPromoteAdmin promotes an existing user (and stays idempotent)', async () => {
    const r = await createOrPromoteAdmin({ username: 'normal', email: 'normal@test.dev', password: 'NewPass123' });
    assert.equal(r.created, false);
    const c = anon();
    assert.equal((await c.post('/api/auth/login', { identifier: 'normal', password: 'NewPass123' })).data.user.role, 'admin');
  });
});
