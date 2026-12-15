import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client, makeUser, resetDb, startServer, shutdown, sql, PASSWORD, closePoolWhenDone } from './helpers.js';

closePoolWhenDone();

describe('authentication', () => {
  let server;
  before(async () => { await resetDb(); server = await startServer(); });
  after(() => shutdown(server));

  it('registers a user, hides the hash, and sets a secure session cookie', async () => {
    const c = new Client(server.base);
    const r = await c.post('/api/auth/register', { username: 'Ravi_1', email: 'Ravi@Test.dev', password: PASSWORD });
    assert.equal(r.status, 201);
    assert.equal(r.data.user.username, 'Ravi_1');
    assert.equal(r.data.user.role, 'user');
    assert.equal(r.data.user.email, 'ravi@test.dev');           // normalised to lower case
    assert.ok(!r.raw.includes('password'));                       // no hash or password in the response
    const cookie = r.setCookies.find((x) => x.startsWith('codetrail.sid='));
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=Lax/i);
    const { rows } = await sql(`SELECT password_hash FROM users WHERE username = 'Ravi_1'`);
    assert.match(rows[0].password_hash, /^\$2[aby]\$10\$/);       // real bcrypt hash
    assert.ok(!rows[0].password_hash.includes(PASSWORD));
  });

  it('cannot create an admin through registration', async () => {
    const c = await makeUser(server.base, 'sneaky', { role: 'admin', isAdmin: true });
    assert.equal(c.user.role, 'user');
    const { rows } = await sql(`SELECT role FROM users WHERE username = 'sneaky'`);
    assert.equal(rows[0].role, 'user');
  });

  it('rejects duplicate usernames/emails (case-insensitive)', async () => {
    const c = new Client(server.base);
    const a = await c.post('/api/auth/register', { username: 'RAVI_1', email: 'other@test.dev', password: PASSWORD });
    const b = await c.post('/api/auth/register', { username: 'someoneelse', email: 'RAVI@test.dev', password: PASSWORD });
    assert.equal(a.status, 409);
    assert.equal(b.status, 409);
  });

  it('validates input with clear field errors', async () => {
    const c = new Client(server.base);
    const cases = [
      [{ username: 'ab', email: 'a@b.co', password: PASSWORD }, 'username'],
      [{ username: 'bad name!', email: 'a@b.co', password: PASSWORD }, 'username'],
      [{ username: 'okname', email: 'not-an-email', password: PASSWORD }, 'email'],
      [{ username: 'okname', email: 'a@b.co', password: 'short1' }, 'password'],
      [{ username: 'okname', email: 'a@b.co', password: 'nodigitshere' }, 'password'],
      [{ username: 'okname', email: 'a@b.co', password: 'a1' + 'x'.repeat(80) }, 'password'],   // > 72 bytes
      [{ username: 12345, email: 'a@b.co', password: PASSWORD }, 'username'],
      [{ email: 'a@b.co', password: PASSWORD }, 'username'],
    ];
    for (const [body, field] of cases) {
      const r = await c.post('/api/auth/register', body);
      assert.equal(r.status, 400, JSON.stringify(body));
      assert.equal(r.data.field, field);
    }
  });

  it('logs in by email or username; wrong credentials give the same error', async () => {
    const c = new Client(server.base);
    assert.equal((await c.post('/api/auth/login', { identifier: 'ravi@test.dev', password: PASSWORD })).status, 200);
    assert.equal((await new Client(server.base).post('/api/auth/login', { identifier: 'ravi_1', password: PASSWORD })).status, 200);
    const wrongPw = await new Client(server.base).post('/api/auth/login', { identifier: 'ravi@test.dev', password: 'Wrong123' });
    const noUser = await new Client(server.base).post('/api/auth/login', { identifier: 'ghost@test.dev', password: 'Wrong123' });
    assert.equal(wrongPw.status, 401);
    assert.equal(noUser.status, 401);
    assert.equal(wrongPw.data.error, noUser.data.error);          // cannot tell which emails exist
  });

  it('SQL injection attempts in login are harmless', async () => {
    const c = new Client(server.base);
    for (const identifier of [`' OR '1'='1`, `ravi@test.dev'; DROP TABLE users; --`, `" OR ""="`]) {
      const r = await c.post('/api/auth/login', { identifier, password: `' OR '1'='1` });
      assert.equal(r.status, 401);
    }
    const { rows } = await sql('SELECT COUNT(*)::int AS n FROM users');
    assert.ok(rows[0].n >= 2);                                     // table still exists
  });

  it('issues a NEW session id at login (session fixation defence)', async () => {
    const c = new Client(server.base);
    await c.post('/api/auth/login', { identifier: 'ravi_1', password: PASSWORD });
    const first = c.cookie;
    await c.post('/api/auth/login', { identifier: 'ravi_1', password: PASSWORD });
    assert.notEqual(c.cookie, first);
  });

  it('protects private routes and /me works only when logged in', async () => {
    const anon = new Client(server.base);
    assert.deepEqual((await anon.get('/api/auth/me')).data, { user: null });
    for (const [m, p] of [['get', '/api/dashboard'], ['get', '/api/profile/me'], ['put', '/api/progress/1'], ['patch', '/api/profile/me'], ['get', '/api/progress']]) {
      assert.equal((await anon[m](p, m === 'get' ? undefined : {})).status, 401, `${m} ${p}`);
    }
  });

  it('logout destroys the session on the server', async () => {
    const c = new Client(server.base);
    await c.post('/api/auth/login', { identifier: 'ravi_1', password: PASSWORD });
    const stolen = c.cookie;                                       // pretend someone copied the cookie
    assert.equal((await c.get('/api/dashboard')).status, 200);
    assert.equal((await c.post('/api/auth/logout')).status, 200);
    assert.equal((await c.get('/api/dashboard')).status, 401);
    const thief = new Client(server.base); thief.cookie = stolen;
    assert.equal((await thief.get('/api/dashboard')).status, 401); // old cookie is dead
  });

  it('expired sessions are rejected', async () => {
    const c = new Client(server.base);
    await c.post('/api/auth/login', { identifier: 'ravi_1', password: PASSWORD });
    assert.equal((await c.get('/api/dashboard')).status, 200);
    await sql(`UPDATE user_sessions SET expire = now() - interval '1 minute'`);
    assert.equal((await c.get('/api/dashboard')).status, 401);
    assert.deepEqual((await c.get('/api/auth/me')).data, { user: null });
  });

  it('rejects writes from foreign origins (CSRF) but allows the real frontend', async () => {
    const c = await makeUser(server.base, 'csrfuser');
    const evil = await c.patch('/api/profile/me', { bio: 'hacked' }, { Origin: 'https://evil.example' });
    assert.equal(evil.status, 403);
    const good = await c.patch('/api/profile/me', { bio: 'fine' }, { Origin: 'http://localhost:5173' });
    assert.equal(good.status, 200);
  });

  it('CORS headers are sent only for allowed origins', async () => {
    const c = new Client(server.base);
    const ok = await c.get('/api/health', { Origin: 'http://localhost:5173' });
    const bad = await c.get('/api/health', { Origin: 'https://evil.example' });
    assert.equal(ok.headers.get('access-control-allow-origin'), 'http://localhost:5173');
    assert.equal(bad.headers.get('access-control-allow-origin'), null);
  });

  it('returns 400 (not 500) for malformed JSON and 404 for unknown routes', async () => {
    const res = await fetch(server.base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{bad json' });
    assert.equal(res.status, 400);
    assert.equal((await new Client(server.base).get('/api/nope')).status, 404);
  });

  it('security headers are present and the stack is not advertised', async () => {
    const r = await new Client(server.base).get('/api/health');
    assert.equal(r.headers.get('x-powered-by'), null);
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  });
});

describe('login rate limiting', () => {
  let server;
  before(async () => { await resetDb({ withSeed: false }); server = await startServer({ loginMax: 3 }); await makeUser(server.base, 'victim'); });
  after(() => shutdown(server));

  it('blocks repeated FAILED logins for one account, but not others, and ignores successes', async () => {
    const c = new Client(server.base);
    for (let i = 0; i < 3; i++) assert.equal((await c.post('/api/auth/login', { identifier: 'victim', password: 'Wrong123' })).status, 401);
    assert.equal((await c.post('/api/auth/login', { identifier: 'victim', password: 'Wrong123' })).status, 429);
    assert.equal((await c.post('/api/auth/login', { identifier: 'victim', password: PASSWORD })).status, 429); // even the right password is blocked for now
    await makeUser(server.base, 'other');
    for (let i = 0; i < 5; i++) assert.equal((await new Client(server.base).post('/api/auth/login', { identifier: 'other', password: PASSWORD })).status, 200);
  });
});

describe('register rate limiting', () => {
  let server;
  before(async () => { await resetDb({ withSeed: false }); server = await startServer({ registerMax: 2 }); });
  after(() => shutdown(server));
  it('limits sign-ups per IP', async () => {
    await makeUser(server.base, 'rl_one'); await makeUser(server.base, 'rl_two');
    const r = await new Client(server.base).post('/api/auth/register', { username: 'rl_three', email: 'rl3@test.dev', password: PASSWORD });
    assert.equal(r.status, 429);
  });
});
