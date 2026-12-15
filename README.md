# CodeTrail: DSA Progress Tracker

Track the DSA problems you solve on LeetCode / GeeksforGeeks, keep a daily streak, earn XP and badges,
write revision notes and compare yourself on leaderboards.

**Stack:** PostgreSQL · Express · React · Node.js (PERN). Plain JavaScript and plain CSS, no TypeScript, no UI framework.

## Features
Accounts (bcrypt + database-backed cookie sessions) · private-by-default developer profiles with preset avatars ·
LeetCode profile link (add / edit / remove / show publicly, validated, manual link only) · 115-problem curated roadmap
with search, filters, sorting and pagination · per-problem tracking (status, language, techniques, approach, notes,
complexities, date) · dashboard (solved by difficulty, topic progress, streaks, XP, 12-month heatmap, recent activity, badges) ·
daily / weekly / monthly / all-time leaderboards · admin page for problems, topics and platforms.

## Rules (all enforced by the server and database, never trusted from the browser)
- **One record per user per problem** (`UNIQUE (user_id, problem_id)`). Saving "solved" again never adds to the count.
- **XP:** Easy 10 · Medium 20 · Hard 40, awarded once per problem. Calculated from the database, never stored.
- **Streak:** a day is active if you *newly* solved at least one problem that day. Several solves = one active day.
  The streak survives until the end of the next day. Un-solving and re-solving gives no second credit.
- **Time zone:** everything (streaks, "today", leaderboard windows) uses **IST (Asia/Kolkata)**. Weeks start on Monday.
- **Achievements:** 10 / 20 / 30 / 40 / 50 / 100 / 200 / 500 solved, each earned once.
- **Leaderboard:** rank by unique solved in the period, then XP. Only public profiles are listed.

## Run it locally
Requirements: Node 20+, PostgreSQL 14+.

```bash
# 1. Create the databases (psql or pgAdmin). Replace the password.
psql -U postgres -c "CREATE USER codetrail WITH PASSWORD 'choose_a_password';"
psql -U postgres -c "CREATE DATABASE codetrail_dev OWNER codetrail;"
psql -U postgres -c "CREATE DATABASE codetrail_test OWNER codetrail;"   # only needed for tests

# 2. Backend
cd server
npm install
cp .env.example .env          # then edit .env: DATABASE_URL and a long random SESSION_SECRET
npm run db:init               # creates tables + loads topics, achievements and 115 problems
npm run create-admin          # asks for admin username / email / password (only way to get an admin)
npm run dev                   # API on http://localhost:4000

# 3. Frontend (new terminal)
cd client
npm install
npm run dev                   # http://localhost:5173  (proxies /api to the backend)
```
Generate a secret: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`

## Tests
```bash
cd server
cp .env.test.example .env.test     # edit DATABASE_URL (points to codetrail_test!) 
npm test                           # 56 automated tests against a real PostgreSQL database
```
`npm test` **wipes the test database** each run. Never point `.env.test` at a database you care about.
Optional real-browser tests live in [`e2e/`](e2e/README.md); the load test is described in [`docs/LOAD_TEST.md`](docs/LOAD_TEST.md).

## Folder structure
```
server/
  db/            schema.sql · seedData.js · streak_prototype.sql
  scripts/       init-db · seed · create-admin · load-test
  src/
    config/      env.js (settings) · db.js (connection pool + transactions)
    middleware/  auth (login/admin checks) · security (CORS, CSRF, rate limits) · errorHandler
    routes/      auth · profile · problems · progress · dashboard · leaderboard · admin
    services/    progressService (the solve transaction) · statsService (streak, stats) · userService
    utils/       validators · xp · mutex · httpError
  tests/         auth · progress · profile · leaderboard · admin · problems
client/
  src/
    pages/       Landing · Auth · Dashboard · Roadmap · ProblemDetail · Leaderboard · Profile · PublicProfile · Admin
    components/  Layout · stats · ui · Icon        hooks/ context/ styles/
docs/            PLAN · DEPLOYMENT · GITHUB · LOAD_TEST
e2e/             optional browser tests
```

## Libraries
**Server:** express, pg, express-session, connect-pg-simple (sessions in PostgreSQL), bcrypt, helmet, express-rate-limit, dotenv.
**Client:** react, react-dom, react-router-dom (build tool: Vite). No chart, animation or UI libraries: the heatmap, ring,
bars, counters, spotlight cards and gradient border are small CSS/JS components.

## Database (13 tables)
`users`, `user_settings`, `platforms`, `topics`, `problems`, `problem_topics`, `user_problem_progress`, `techniques`,
`progress_techniques`, `achievements`, `user_achievements`, `user_daily_activity`, plus `user_sessions` (login sessions).
ER diagram and design notes: [`docs/PLAN.md`](docs/PLAN.md). Schema: [`server/db/schema.sql`](server/db/schema.sql).

## API overview
| Area | Endpoints |
|---|---|
| Auth | `POST /api/auth/register` · `login` · `logout` · `GET /api/auth/me` |
| Profile | `GET/PATCH /api/profile/me` · `PUT/DELETE /api/profile/me/leetcode` · `GET /api/users/:username` (public) |
| Catalogue | `GET /api/meta` · `GET /api/problems?search&difficulty&topic&platform&status&sort&page&pageSize` · `GET /api/problems/:id` |
| Progress | `PUT /api/progress/:problemId` · `DELETE /api/progress/:problemId` · `GET /api/progress` |
| Dashboard | `GET /api/dashboard` |
| Leaderboard | `GET /api/leaderboard?period=daily\|weekly\|monthly\|all&page` |
| Admin | `POST/PUT/DELETE /api/admin/problems`, `/topics`, `/platforms` (administrators only) |
| Health | `GET /api/health` |

## Security summary
bcrypt (cost 10) · httpOnly, SameSite=Lax, Secure-in-production session cookie, new session id at login ·
parameterised SQL only (sort/filter values are whitelisted) · input validation on every route · per-account login lockout
(10 failed attempts / 15 min) and sign-up / general rate limits · CSRF origin check + CORS allow-list ·
admin role re-checked in the database on every admin request · private profiles return 404 · email and password hash never leave the server ·
`helmet` security headers · secrets only in environment variables.

## Known limitations
See the end of [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md#known-limitations-and-future-improvements).
