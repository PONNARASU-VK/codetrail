// Shared test tools: start the real app on a random port, talk to it with fetch,
// and reset the TEST database. Tests use real PostgreSQL, no mocks.
import { after } from 'node:test';
import { createApp } from '../src/app.js';
import { pool } from '../src/config/db.js';
import { seed } from '../scripts/seed.js';

export const sql = (text, params) => pool.query(text, params);

export async function resetDb({ withSeed = true } = {}) {
  await sql(`TRUNCATE users, platforms, topics, techniques, achievements, problems, user_sessions RESTART IDENTITY CASCADE`);
  if (withSeed) {
    const log = console.log; console.log = () => {};   // keep test output clean
    try { await seed(); } finally { console.log = log; }
  }
}

export async function startServer(overrides = {}) {
  const app = createApp(overrides);
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  return {
    base: `http://127.0.0.1:${server.address().port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

export const shutdown = (server) => server.close();

// Call once at the top of each test file: closes the database pool after ALL its tests.
export function closePoolWhenDone() { after(() => pool.end()); }

// A tiny browser: remembers the session cookie between requests.
export class Client {
  constructor(base) { this.base = base; this.cookie = ''; }

  async request(method, path, body, headers = {}) {
    const res = await fetch(this.base + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(this.cookie ? { Cookie: this.cookie } : {}), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const setCookies = res.headers.getSetCookie();
    for (const c of setCookies) {
      const [pair] = c.split(';');
      this.cookie = /expires=Thu, 01 Jan 1970/i.test(c) ? '' : pair;
    }
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    return { status: res.status, data, setCookies, headers: res.headers, raw: text };
  }
  get(p, h) { return this.request('GET', p, undefined, h); }
  post(p, b, h) { return this.request('POST', p, b ?? {}, h); }
  put(p, b, h) { return this.request('PUT', p, b ?? {}, h); }
  patch(p, b, h) { return this.request('PATCH', p, b ?? {}, h); }
  del(p, h) { return this.request('DELETE', p, undefined, h); }
}

export const PASSWORD = 'Password1';

export async function makeUser(base, name, extra = {}) {
  const c = new Client(base);
  const r = await c.post('/api/auth/register', { username: name, email: `${name}@test.dev`, password: PASSWORD, ...extra });
  if (r.status !== 201) throw new Error(`register ${name} failed: ${r.status} ${r.raw}`);
  c.user = r.data.user;
  return c;
}

// problem ids grouped by difficulty, e.g. ids.Easy[0]
export async function problemIds() {
  const { rows } = await sql('SELECT id, difficulty FROM problems ORDER BY id');
  const out = { Easy: [], Medium: [], Hard: [] };
  for (const r of rows) out[r.difficulty].push(r.id);
  return out;
}
