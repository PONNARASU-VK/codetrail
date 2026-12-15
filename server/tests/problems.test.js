import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client, makeUser, resetDb, startServer, shutdown, problemIds, closePoolWhenDone, sql } from './helpers.js';

closePoolWhenDone();

describe('problem catalogue', () => {
  let server; let ids;
  const anon = () => new Client(server.base);
  const list = async (qs = '', c = anon()) => (await c.get(`/api/problems${qs}`)).data;
  before(async () => { await resetDb(); server = await startServer(); ids = await problemIds(); });
  after(() => shutdown(server));

  it('paginates: 20 per page by default, pages add up to the total, no duplicates', async () => {
    const p1 = await list();
    assert.equal(p1.total, 115); assert.equal(p1.items.length, 20); assert.equal(p1.totalPages, 6);
    const seen = new Set();
    for (let p = 1; p <= 6; p++) (await list(`?page=${p}`)).items.forEach((i) => seen.add(i.id));
    assert.equal(seen.size, 115);
    assert.equal((await list('?page=99')).items.length, 0);
    assert.equal((await list('?pageSize=50')).items.length, 50);
    assert.equal((await anon().get('/api/problems?pageSize=51')).status, 400);
    assert.equal((await anon().get('/api/problems?page=-1')).status, 400);
  });

  it('search by title is case-insensitive and treats % and _ literally', async () => {
    const r = await list('?search=TWO%20sum');
    assert.ok(r.items.some((i) => i.title === 'Two Sum'));
    assert.ok(r.items.every((i) => /two sum/i.test(i.title)));
    assert.equal((await list('?search=%25')).total, 0);          // a literal "%" matches nothing
    assert.equal((await list('?search=_')).total, 0);
    assert.equal((await list(`?search=${encodeURIComponent("'; DROP TABLE problems;--")}`)).total, 0);
    assert.equal((await list()).total, 115);                    // table intact
  });

  it('filters by difficulty, topic and platform, and combines them', async () => {
    assert.equal((await list('?difficulty=Hard')).total, 12);
    assert.equal((await list('?difficulty=Easy&pageSize=50')).items.every((i) => i.difficulty === 'Easy'), true);
    const meta = (await anon().get('/api/meta')).data;
    const dp = meta.topics.find((t) => t.name === 'Dynamic Programming');
    const byTopic = await list(`?topic=${dp.id}&pageSize=50`);
    assert.ok(byTopic.total > 5); assert.ok(byTopic.items.every((i) => i.topics.some((t) => t.id === dp.id)));
    const combo = await list(`?topic=${dp.id}&difficulty=Medium&pageSize=50`);
    assert.ok(combo.total > 0 && combo.total < byTopic.total);
    assert.equal((await list(`?platform=${meta.platforms.find((p) => p.name === 'GeeksforGeeks').id}`)).total, 0);
    assert.equal((await list(`?platform=${meta.platforms.find((p) => p.name === 'LeetCode').id}`)).total, 115);
    assert.equal((await anon().get('/api/problems?difficulty=Insane')).status, 400);
    assert.equal((await anon().get('/api/problems?topic=abc')).status, 400);
  });

  it('sorts by title and difficulty; unknown sort values are ignored safely', async () => {
    const t = (await list('?sort=title&pageSize=50')).items.map((i) => i.title);
    const { rows } = await sql('SELECT title FROM problems ORDER BY title ASC LIMIT 50');
    assert.deepEqual(t, rows.map((r) => r.title));
    const d = (await list('?sort=difficulty&pageSize=50')).items.map((i) => i.difficulty);
    assert.equal(d[0], 'Easy');
    const rank = { Easy: 1, Medium: 2, Hard: 3 };
    assert.ok(d.every((x, i) => i === 0 || rank[d[i - 1]] <= rank[x]));
    assert.equal((await anon().get(`/api/problems?sort=${encodeURIComponent('id; DROP TABLE users')}`)).status, 200);
  });

  it('shows my status per problem when logged in and can filter by it', async () => {
    const c = await makeUser(server.base, 'browser');
    await c.put(`/api/progress/${ids.Easy[0]}`, { status: 'solved' });
    await c.put(`/api/progress/${ids.Easy[1]}`, { status: 'revisit' });
    const all = await list('?pageSize=50&sort=difficulty', c);
    assert.equal(all.items.find((i) => i.id === ids.Easy[0]).myStatus, 'solved');
    assert.equal((await list('?status=solved', c)).total, 1);
    assert.equal((await list('?status=revisit', c)).total, 1);
    assert.equal((await list('?status=unsolved', c)).total, 113);
    assert.equal((await list('?pageSize=50')).items.every((i) => i.myStatus === null), true);  // anonymous sees none
    const mine = (await c.get('/api/progress')).data;
    assert.equal(mine.total, 2);
  });

  it('problem detail: 404 for unknown, 400 for malformed id, topics included', async () => {
    assert.equal((await anon().get('/api/problems/999999')).status, 404);
    assert.equal((await anon().get('/api/problems/abc')).status, 400);
    const r = await anon().get(`/api/problems/${ids.Easy[0]}`);
    assert.equal(r.data.problem.platform, 'LeetCode'); assert.ok(r.data.problem.topics.length >= 1); assert.equal(r.data.progress, null);
  });

  it('meta lists topics, platforms, techniques and avatars', async () => {
    const m = (await anon().get('/api/meta')).data;
    assert.equal(m.topics.length, 17); assert.equal(m.platforms.length, 2); assert.equal(m.techniques.length, 22);
    assert.equal(m.avatars.length, 8);
  });
});
