# Load test report: 50 simultaneous users

All numbers below were **measured**, copied from the tool's output. Reproduce with `server/scripts/load-test.js`.

## Test environment (be aware of what this is)
| | |
|---|---|
| Machine | 1 CPU core, 4 GB RAM (a sandbox VM). **The API, PostgreSQL 16 and the load generator all shared that one core.** |
| Software | Node 22, PostgreSQL 16 (local, default settings), Express in `NODE_ENV=production` |
| Database pool | 10 connections (`DB_POOL_MAX` default) |
| Network | localhost (no network latency) |
| Data | 115 problems, 50 test users with public profiles (created by the script, deleted afterwards) |
| Server settings for the test | rate limits raised (`API_MAX`, `LOGIN_MAX`) so the limiter did not stop the load; everything else as in production |

## What each virtual user does
Logs in once through the real `/api/auth/login` (bcrypt), then repeats random actions with a random pause: dashboard (25%), browse problems (20%), filter/search (12%),
problem detail (10%), leaderboard (10%), save progress (20%), meta (3%). After the steady phase, a **burst**: every user fires **10 simultaneous "solved" requests for the same problem**
(500 requests at once). Finally the script checks the database for double counting.

## Results
| Run | Users | Duration | Think time | Login timing | Requests | Req/s | Failed | Overall p95 | Max DB connections |
|---|---|---|---|---|---|---|---|---|---|
| A: realistic, logins all at the same instant | 50 | 60 s | ~0.8 s | simultaneous | 4,089 | 65 | **0 (0%)** | 1,204 ms* | 11 (10 pool + 1 monitor) |
| B: realistic, logins spread over 15 s | 50 | 60 s | ~0.8 s | ramp 15 s | 3,318 | 53 | **0 (0%)** | 1,223 ms* | 11 |
| C: stress (8× faster clicking) | 50 | 45 s | ~0.1 s | ramp 15 s | 11,927 | 257 | **0 (0%)** | 130 ms | 11 |

\* The overall p95 in A and B is dominated by the deliberate 500-request burst (below). Steady-state endpoints are far lower.

### Per endpoint p95 (milliseconds)
| Endpoint | A | B | C (stress) |
|---|---|---|---|
| GET /dashboard | 14 | 13 | 91 |
| GET /problems (browse) | 9 | 8 | 55 |
| GET /problems (filter/search) | 6 | 7 | 56 |
| GET /problems/:id | 7 | 10 | 73 |
| GET /leaderboard | 11 | 11 | 65 |
| PUT /progress/:id | 14 | 13 | 101 |
| POST /auth/login | **2,879** | 64 | 66 |
| PUT /progress/:id burst (500 at once) | 1,476 | 1,494 | 1,045 |

### Findings
1. **Ordinary operations are fast**, even at 257 requests/second on a single shared core (p95 ≤ 101 ms).
2. **Login is the slowest operation when everyone logs in at the same instant** (run A: average 1.7 s, p95 2.9 s, which is *above* the 2 s target). Cause: bcrypt is deliberately CPU-expensive and 50 hashes queue on one core. With realistic arrival (run B) login p95 is 64 ms. I did **not** weaken password hashing to improve the number. On weaker hosting (e.g. Render free CPU) expect logins to be slower.
3. **The 500-request same-problem burst** completed with 0 failures (p95 about 1.0 to 1.5 s). Requests from one user are queued in memory so they do not each hold a database connection while waiting.
4. **Database connections never exceeded the pool size** (11 observed = 10 pool + the monitor). No uncontrolled growth.
5. **No server errors** appeared in the API log in the runs checked.

### Data integrity after the load (checked in the database)
In all three runs: 0 duplicate progress rows · every one of the 50 users had exactly 1 row for the burst problem · for every user, active-day credits equalled the number of problems that had earned credit (no double XP / streak credit) · 0 duplicate achievements · no achievement earned above the credited count.

### Targets
| Target | Result |
|---|---|
| ≥ 50 concurrent virtual users | Met (50) |
| < 1% failed requests | Met (0%) |
| p95 < 2 s for ordinary operations | Met for all steady-state endpoints; **login missed it (2.9 s) in the simultaneous-login test** and met it with staggered logins |
| No crash / uncontrolled connection growth | Met |
| No duplicate XP or solved credit under concurrency | Met |

### Limitations of this report
- One core shared by server, database and load generator is pessimistic for CPU but optimistic for network (localhost, no latency).
- Neon adds network latency to each query (a request can run 1 to 6 queries), and free tiers have far less CPU. **Deployed numbers will differ**; re-run the script against your deployment (`--base https://your-app.vercel.app` after creating test users there) before relying on it.
- Test users were inserted directly into the database (login still used the real API). Traffic is synthetic.
- Runs were 45 to 60 seconds, not hours. No memory-growth test was done.

## Reproduce
```bash
cd server
npm run db:init
NODE_ENV=production COOKIE_SECURE=false API_MAX=100000 LOGIN_MAX=100000 npm start      # terminal 1 (raised limits for the test only)
node --env-file=.env scripts/load-test.js --users 50 --duration 60 --think 800 --ramp 15   # terminal 2
```
Options: `--users --duration (s) --think (ms, 0 = no pause) --ramp (s) --base URL --keep`.
