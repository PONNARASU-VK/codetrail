// Load test: N virtual users using the app at the same time.
//   node --env-file=.env scripts/load-test.js --users 50 --duration 60 --think 800
// Each virtual user logs in once, then keeps doing realistic things (browse, open problems,
// view dashboard and leaderboard, save progress) with a random "thinking" pause between actions.
// Afterwards it fires a burst of simultaneous submissions and checks that nothing was double counted.
import './_env.js';
import bcrypt from 'bcrypt';
import { performance } from 'node:perf_hooks';
import { pool } from '../src/config/db.js';

const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > -1 ? process.argv[i + 1] : def; };
const USERS = Number(arg('users', 50));
const DURATION = Number(arg('duration', 60)) * 1000;
const THINK = Number(arg('think', 800));            // average pause between actions (ms); 0 = hammer as fast as possible
const RAMP = Number(arg('ramp', 0)) * 1000;          // spread the logins over this many seconds (0 = all at once)
const BASE = arg('base', 'http://localhost:4000');
const PASSWORD = 'LoadTest123';
const PREFIX = 'load_';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const samples = new Map();          // endpoint label -> [durations]
const errors = new Map();           // endpoint label -> count
let totalRequests = 0;

function record(label, ms, ok) {
  totalRequests++;
  if (!samples.has(label)) samples.set(label, []);
  samples.get(label).push(ms);
  if (!ok) errors.set(label, (errors.get(label) ?? 0) + 1);
}

class VirtualUser {
  constructor(i) { this.name = `${PREFIX}${i}`; this.cookie = ''; }
  async call(label, method, path, body) {
    const t0 = performance.now();
    let ok = false; let status = 0; let data = null;
    try {
      const res = await fetch(BASE + path, {
        method,
        headers: { 'Content-Type': 'application/json', ...(this.cookie ? { Cookie: this.cookie } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
      status = res.status;
      const sc = res.headers.getSetCookie?.() ?? [];
      if (sc.length) this.cookie = sc[0].split(';')[0];
      const text = await res.text();
      try { data = JSON.parse(text); } catch { /* not json */ }
      ok = res.status >= 200 && res.status < 300;
    } catch { ok = false; }
    record(label, performance.now() - t0, ok);
    return { ok, status, data };
  }
  login() { return this.call('POST /auth/login', 'POST', '/api/auth/login', { identifier: this.name, password: PASSWORD }); }
}

const WORDS = ['sum', 'tree', 'array', 'string', 'list', 'path', 'sub', 'max', 'binary', 'island'];
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

function makeActions(problemIds, topicIds) {
  return [
    [25, 'GET /dashboard', (u) => u.call('GET /dashboard', 'GET', '/api/dashboard')],
    [20, 'GET /problems (browse)', (u) => u.call('GET /problems (browse)', 'GET', `/api/problems?page=${1 + Math.floor(Math.random() * 5)}&sort=${pick(['title', 'difficulty', ''])}`)],
    [12, 'GET /problems (filter/search)', (u) => u.call('GET /problems (filter/search)', 'GET', `/api/problems?difficulty=${pick(['Easy', 'Medium', 'Hard'])}&topic=${pick(topicIds)}&search=${Math.random() < 0.5 ? pick(WORDS) : ''}`)],
    [10, 'GET /problems/:id', (u) => u.call('GET /problems/:id', 'GET', `/api/problems/${pick(problemIds)}`)],
    [10, 'GET /leaderboard', (u) => u.call('GET /leaderboard', 'GET', `/api/leaderboard?period=${pick(['daily', 'weekly', 'monthly', 'all'])}`)],
    [20, 'PUT /progress/:id', (u) => u.call('PUT /progress/:id', 'PUT', `/api/progress/${pick(problemIds.slice(0, 40))}`, { status: pick(['solved', 'solved', 'solved', 'attempted', 'revisit']), language: 'Python', notes: 'load test note', approach: 'load test' })],
    [3, 'GET /meta', (u) => u.call('GET /meta', 'GET', '/api/meta')],
  ];
}
function chooseAction(actions) {
  let r = Math.random() * actions.reduce((s, a) => s + a[0], 0);
  for (const a of actions) { r -= a[0]; if (r <= 0) return a[2]; }
  return actions[0][2];
}

const pct = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];

async function main() {
  // ---------- setup: create users directly in the database (fast; logging in still uses the real API) ----------
  const hash = await bcrypt.hash(PASSWORD, 10);
  await pool.query(`DELETE FROM users WHERE username LIKE $1`, [`${PREFIX}%`]);
  for (let i = 0; i < USERS; i++) {
    const { rows } = await pool.query(`INSERT INTO users (username, email, password_hash) VALUES ($1,$2,$3) RETURNING id`, [`${PREFIX}${i}`, `${PREFIX}${i}@load.test`, hash]);
    await pool.query('INSERT INTO user_settings (user_id, is_profile_public) VALUES ($1, true)', [rows[0].id]);
  }
  const problemIds = (await pool.query('SELECT id FROM problems ORDER BY id')).rows.map((r) => r.id);
  const topicIds = (await pool.query('SELECT id FROM topics')).rows.map((r) => r.id);
  const actions = makeActions(problemIds, topicIds);
  const users = Array.from({ length: USERS }, (_, i) => new VirtualUser(i));

  // ---------- monitor database connections while the test runs ----------
  let maxConns = 0; let stopMonitor = false; const connSamples = [];
  const monitor = (async () => {
    while (!stopMonitor) {
      const { rows } = await pool.query(`SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database()`);
      connSamples.push(rows[0].n); maxConns = Math.max(maxConns, rows[0].n);
      await sleep(500);
    }
  })();

  console.log(`Starting: ${USERS} virtual users, ${DURATION / 1000}s, think time ~${THINK}ms, login ramp ${RAMP / 1000}s, target ${BASE}`);
  const t0 = performance.now();
  const deadline = Date.now() + DURATION;

  // ---------- phase 1: everyone logs in at the same moment ----------
  const loginResults = await Promise.all(users.map(async (u, i) => { if (RAMP) await sleep((i / USERS) * RAMP); return u.login(); }));
  const loginFailures = loginResults.filter((r) => !r.ok).length;

  // ---------- phase 2: sustained realistic usage ----------
  await Promise.all(users.map(async (u, idx) => {
    await sleep(Math.random() * 1000);                      // users do not all click in the same millisecond
    while (Date.now() < deadline) {
      await chooseAction(actions)(u);
      if (THINK > 0) await sleep(THINK * (0.5 + Math.random()));
    }
  }));
  const mainSeconds = (performance.now() - t0) / 1000;

  // ---------- phase 3: burst of simultaneous submissions ----------
  const burstProblem = problemIds[0];
  const before = totalRequests;
  const burst = await Promise.all(users.flatMap((u) => Array.from({ length: 10 }, () =>
    u.call('PUT /progress/:id (burst)', 'PUT', `/api/progress/${burstProblem}`, { status: 'solved', notes: 'burst' }))));
  const burstFailures = burst.filter((r) => !r.ok).length;

  stopMonitor = true; await monitor;

  // ---------- phase 4: verify data integrity in the database ----------
  const integrity = {};
  integrity.duplicateRows = (await pool.query(`SELECT COUNT(*)::int AS n FROM (SELECT user_id, problem_id FROM user_problem_progress GROUP BY 1,2 HAVING COUNT(*) > 1) d`)).rows[0].n;
  // every user: activity-day credits must equal the number of problems that ever earned credit
  integrity.usersWithCreditMismatch = (await pool.query(
    `SELECT COUNT(*)::int AS n FROM users u WHERE u.username LIKE $1 AND
       COALESCE((SELECT SUM(solved_count) FROM user_daily_activity a WHERE a.user_id = u.id), 0)
       <> (SELECT COUNT(*) FROM user_problem_progress p WHERE p.user_id = u.id AND p.first_solved_at IS NOT NULL)`, [`${PREFIX}%`])).rows[0].n;
  integrity.burstProblemSolvedRowsPerUser = (await pool.query(
    `SELECT COUNT(*)::int AS users, MAX(c)::int AS maxRows FROM (SELECT COUNT(*) AS c FROM user_problem_progress WHERE problem_id = $1 AND user_id IN (SELECT id FROM users WHERE username LIKE $2) GROUP BY user_id) x`, [burstProblem, `${PREFIX}%`])).rows[0];
  integrity.achievementDuplicates = (await pool.query(`SELECT COUNT(*)::int AS n FROM (SELECT user_id, achievement_id FROM user_achievements GROUP BY 1,2 HAVING COUNT(*) > 1) d`)).rows[0].n;
  integrity.achievementsAboveCredit = (await pool.query(
    `SELECT COUNT(*)::int AS n FROM user_achievements ua JOIN achievements a ON a.id = ua.achievement_id
      WHERE ua.user_id IN (SELECT id FROM users WHERE username LIKE $1)
        AND a.threshold > (SELECT COUNT(*) FROM user_problem_progress p WHERE p.user_id = ua.user_id AND p.first_solved_at IS NOT NULL)`, [`${PREFIX}%`])).rows[0].n;

  // ---------- report ----------
  const all = [...samples.values()].flat().sort((a, b) => a - b);
  const totalErrors = [...errors.values()].reduce((a, b) => a + b, 0);
  console.log('\nEndpoint'.padEnd(34) + 'count'.padStart(7) + 'avg'.padStart(8) + 'p50'.padStart(8) + 'p95'.padStart(8) + 'p99'.padStart(8) + 'max'.padStart(8) + 'errors'.padStart(8));
  const rows = [...samples.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  const report = [];
  for (const [label, arr] of rows) {
    const s = [...arr].sort((a, b) => a - b);
    const r = { label, count: s.length, avg: s.reduce((a, b) => a + b, 0) / s.length, p50: pct(s, 50), p95: pct(s, 95), p99: pct(s, 99), max: s[s.length - 1], errors: errors.get(label) ?? 0 };
    report.push(r);
    console.log(label.padEnd(33) + String(r.count).padStart(7) + r.avg.toFixed(0).padStart(8) + r.p50.toFixed(0).padStart(8) + r.p95.toFixed(0).padStart(8) + r.p99.toFixed(0).padStart(8) + r.max.toFixed(0).padStart(8) + String(r.errors).padStart(8));
  }
  const overall = { requests: totalRequests, errors: totalErrors, errorRatePct: (totalErrors / totalRequests) * 100,
    avg: all.reduce((a, b) => a + b, 0) / all.length, p50: pct(all, 50), p95: pct(all, 95), p99: pct(all, 99), max: all[all.length - 1],
    rps: totalRequests / ((performance.now() - t0) / 1000), mainPhaseSeconds: mainSeconds, maxDbConnections: maxConns };
  console.log('\n=== SUMMARY ===');
  console.log(JSON.stringify({ users: USERS, thinkMs: THINK, rampSeconds: RAMP / 1000, loginFailures, burstRequests: burst.length, burstFailures, ...overall, integrity }, (k, v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v), 2));
  const pass = overall.errorRatePct < 1 && overall.p95 < 2000 && integrity.duplicateRows === 0 && integrity.usersWithCreditMismatch === 0 && integrity.achievementDuplicates === 0 && integrity.achievementsAboveCredit === 0 && integrity.burstProblemSolvedRowsPerUser.maxrows === 1;
  console.log(`\nTargets: error rate < 1%  p95 < 2000ms  no duplicate credit  =>  ${pass ? 'MET' : 'NOT MET'}`);

  if (!process.argv.includes('--keep')) await pool.query(`DELETE FROM users WHERE username LIKE $1`, [`${PREFIX}%`]);
  await pool.end();
  process.exit(pass ? 0 : 2);
}
main().catch(async (e) => { console.error(e); await pool.end().catch(() => {}); process.exit(1); });
