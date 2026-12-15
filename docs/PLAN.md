# CodeTrail – Phase 1 Implementation Plan

Status: **Phase 1 (planning) was the starting point; the project is now built. See README.md for the current state.**

> Update: you chose IST for streaks, daily activity AND leaderboards, so the per-user `timezone` column was removed from the schema.

(Original Phase 1 notes follow.)

Status (original): **Phase 1 (planning) complete.** The database schema is written and was tested against a real PostgreSQL 16 server (constraints, idempotent re-run, duplicate-solve protection, streak query).

---

## 1. Stack (exactly as specified, nothing extra)

| Layer | Choice | Why |
|---|---|---|
| Database | PostgreSQL | Required. |
| Backend | Node 22 + Express, plain JavaScript (ES modules) | Required. |
| Frontend | React + Vite, plain JavaScript, plain CSS | Vite is only the dev server/bundler (replaces the deprecated Create React App). |
| Routing | React Router | Required. |
| API calls | Built-in `fetch` | You already know it; no Axios needed. |
| Auth | `express-session` + `bcrypt` | Cookie sessions, which you've studied. |

**Small supporting packages, each with a reason:**

| Package | Reason |
|---|---|
| `pg` | PostgreSQL driver with a built-in connection pool. |
| `connect-pg-simple` | Stores sessions in PostgreSQL. The default memory store forgets every login on each restart/deploy and leaks memory, so it is not safe for production. |
| `express-rate-limit` | Brute-force protection on login/register (required). |
| `helmet` | Sets safe HTTP security headers in one line. |
| `dotenv` | Loads `.env` locally. |
| `autocannon` (dev only) | Load testing. |

**Not used:** chart library (heatmap, progress bars and the difficulty ring are CSS/SVG, so zero extra dependency), animation library, Tailwind, TypeScript, Redis, Docker, ORMs.

---

## 2. Folder structure

```
codetrail/
├── server/
│   ├── db/            schema.sql, seed.sql (problems, topics, achievements)
│   ├── scripts/       create-admin.js, load-test.js
│   └── src/
│       ├── config/    env + pg Pool
│       ├── middleware/ requireAuth, requireAdmin, validate, errorHandler
│       ├── routes/    auth, profile, problems, progress, dashboard, leaderboard, admin
│       ├── services/  progressService (the transaction), statsService (streak/XP)
│       └── utils/     validators (incl. LeetCode URL), dates
├── client/
│   └── src/
│       ├── components/ ui/ (Button, Card, SpotlightCard, Counter, Skeleton, Modal…)
│       ├── pages/      Landing, Login, Register, Dashboard, Roadmap, ProblemDetail,
│       │               Profile, PublicProfile, Leaderboard, Settings, Admin*
│       ├── hooks/      useAuth (context), useFetch, useCountUp
│       └── styles/     tokens.css (design system), animations.css
└── docs/               PLAN.md, ER diagram, load-test report (later)
```

---

## 3. Database (13 tables: your 12 + `user_sessions`)

```mermaid
erDiagram
  users ||--|| user_settings : has
  users ||--o{ user_problem_progress : records
  users ||--o{ user_daily_activity : "active on"
  users ||--o{ user_achievements : earns
  achievements ||--o{ user_achievements : "earned as"
  platforms ||--o{ problems : hosts
  problems ||--o{ problem_topics : tagged
  topics ||--o{ problem_topics : tags
  problems ||--o{ user_problem_progress : "tracked in"
  user_problem_progress ||--o{ progress_techniques : uses
  techniques ||--o{ progress_techniques : "used in"
```

Files: `server/db/schema.sql`.

**Key design decision:** `user_problem_progress` has `UNIQUE (user_id, problem_id)`. Marking a problem solved twice updates the same row, so the solved count cannot inflate. A second column, `first_solved_at`, is set **once** by the server and never changes; XP, streaks and leaderboards all read from it. A CHECK constraint makes the database itself refuse a "solved" row without it.

---

## 4. Business rules (the single source of truth)

**XP:** Easy = 10, Medium = 20, Hard = 40, awarded once per unique solved problem. XP is **calculated from the database on read** (sum over solved rows), never stored, so it cannot drift or be double-awarded.

**Solving a problem** (one transaction):
1. Upsert the progress row (`ON CONFLICT (user_id, problem_id) DO UPDATE`).
2. If this is the first time it became solved → set `first_solved_at`, insert/increment today's `user_daily_activity` row (today = **IST (Asia/Kolkata)** for everyone).
3. Recount unique solved → insert any newly reached achievements (`ON CONFLICT DO NOTHING`).
4. Commit. Two simultaneous requests are serialised by the unique constraint.

**Streak:** consecutive rows in `user_daily_activity`. Current streak stays alive if the last active day is today **or yesterday** (you have until midnight). Computed with the window-function query tested in `server/db/streak_prototype.sql`.

**Leaderboard:** rank by unique solved in the window, tie-break by XP, then username. Windows use `first_solved_at` in a fixed `LEADERBOARD_TZ` (default `Asia/Kolkata`) so "today" means the same for everyone. Only users with a **public profile** appear.

**Achievements:** 10/20/30/40/50/100/200/500 as specified, calculated from the solved count.

---

## 5. Decisions you should know about (and can override)

1. **Cookies and hosting.** Vercel (frontend) and Render (backend) are different domains. Browsers increasingly block cross-site cookies, which would silently break login. **Fix:** a `vercel.json` rewrite proxies `/api/*` to Render, so the browser only ever talks to one origin. This is the single most important deployment detail.
2. **Avatars:** a set of preset avatars (gradient + initial/icon), no file uploads. Free hosts have ephemeral disks, and uploads add real security risk.
3. **Private profiles return 404**, not "forbidden", so they don't reveal anything.
4. **LeetCode link:** manual URL only. Validated as `https://leetcode.com/u/<name>` (or `/<name>`), saved with a DB constraint requiring `https://`. No scraping, no unofficial API, no fake counts.
5. **Admin bootstrap:** `npm run create-admin` script run once from your own terminal. Registration can never set a role.
6. **Hand-written validation** (small helper functions) instead of a validation library, to keep every line explainable.
7. **Problem catalogue:** seeded with ~100 well-known problems. LeetCode isn't reachable from my build environment, so I can't verify each URL automatically. **You should click-check a sample**; admins can fix any via the admin page.

---

## 6. API overview

| Area | Endpoints |
|---|---|
| Auth | `POST /api/auth/register` · `POST /api/auth/login` · `POST /api/auth/logout` · `GET /api/auth/me` |
| Profile | `GET /api/profile/me` · `PATCH /api/profile/me` · `PUT/DELETE /api/profile/me/leetcode` · `GET /api/users/:username` (public) |
| Problems | `GET /api/problems?search&difficulty&topic&platform&sort&page` · `GET /api/problems/:id` · `GET /api/meta` (topics, platforms, techniques) |
| Progress | `PUT /api/progress/:problemId` (create/update) · `DELETE /api/progress/:problemId` · `GET /api/progress` |
| Dashboard | `GET /api/dashboard` (stats, topic progress, heatmap, streaks, recent, badges) |
| Leaderboard | `GET /api/leaderboard?period=daily\|weekly\|monthly\|all&page` |
| Admin | CRUD on `/api/admin/problems`, `/api/admin/topics`, `/api/admin/platforms` (all behind `requireAdmin`) |

---

## 7. UI design system and component sourcing

**Tokens:** `#080D1B` base, `#2563EB` blue, `#8B5CF6` purple, `#EC4899` pink; surfaces are slightly lighter navy with 1px low-contrast borders. One typeface family via system font stack + one display font. 4/8px spacing scale.

**What I checked and what it means:**

| Resource | Finding | How I'll use it |
|---|---|---|
| **React Bits** | Has JS + CSS variants (matches your stack). License is MIT + Commons Clause; the maintainer states that using components inside your own app is allowed (the clause restricts repackaging them as a component library). Many components need `gsap`, `three` or `motion`. | Use the *patterns* of Spotlight Card, Border Glow, Counter, Pill Nav, Animated List, Magic Bento. Build lightweight CSS/JS versions so there's **no new dependency**. Heavy ones (WebGL, 3D carousels, Fluid Glass) are skipped on purpose: they hurt mobile performance and add nothing to a DSA tracker. |
| **21st.dev** | Components are **TypeScript + Tailwind (shadcn format)**; free tier limits copies per day. | Conflicts with your "no TypeScript" rule, so **inspiration only** (sign-in layouts, stat cards, sidebar patterns). Nothing installed from it. |
| **MotionSites** | Paid prompt/template catalogue; categories include SaaS, dashboards, hero sections. Gallery isn't readable from my environment. | Reference for landing-page structure only. Nothing copied. |
| **TasteSkill** | An MIT-licensed *agent skill* (not a component library). Its useful idea is checking the finished page at desktop/tablet/phone widths. | I'll apply that discipline: verify layout at 1440 / 768 / 390 px and fix overflow and uneven margins. |

**Planned components (all CSS-first, reduced-motion aware):** animated gradient border (CSS `@property` + `conic-gradient`) on the LeetCode card · cursor-following spotlight cards · count-up numbers (small hook, `requestAnimationFrame`) · skeleton loaders · CSS-grid heatmap with hover tooltip · animated progress bars · SVG difficulty ring · route fade/slide transitions · badge unlock animation · modal/drawer transitions.

---

## 8. Git milestones (you commit; I give exact commands each time)

1. ✅ Phase 1: plan + schema ← **now**
2. Backend: auth + sessions
3. Backend: problems, progress, stats
4. Backend: leaderboard, admin, tests
5. Frontend: design system + landing + auth
6. Frontend: dashboard, roadmap, profile, leaderboard, admin
7. Load test report + polish
8. Deployment config

---

## 9. Honest constraints of my environment

- I **can** run PostgreSQL, the API, automated tests and load tests here, and report the real numbers.
- I **cannot** push to your GitHub, create your Neon/Render/Vercel accounts, or test your live deployment. Those steps are yours; I'll give exact instructions and I will not claim the deployment works until you've confirmed it.
- Load-test numbers from my sandbox are **not** what Render's free tier will give you; I'll report them labelled as such.
