# Deployment guide: GitHub → Neon → Render → Vercel

```
Browser ──► Vercel (React site)  ──/api/* rewrite──►  Render (Express API)  ──►  Neon (PostgreSQL)
```
The browser only ever talks to **one address** (your Vercel URL). Vercel forwards `/api/*` to Render. That makes the login cookie a
normal first-party cookie, which keeps login working in browsers that block third-party cookies (Safari, Chrome's privacy settings).

> **Status:** I could not deploy this for you (I have no access to your accounts), so **the deployed app has not been tested by me.**
> Everything below is written from the platforms' current documentation. Work through the checklist in step 6 and fix anything it reveals.

## 0. Before you start
- Project is on GitHub (see [GITHUB.md](GITHUB.md)). `git ls-files | grep -i env` shows only the two `*.example` files.
- Accounts: GitHub, Neon (neon.com), Render (render.com), Vercel (vercel.com). All have free plans.

## 1. Neon: the database
1. Neon console → **Create project** → name `codetrail`, pick the region nearest your users (e.g. Singapore or Mumbai if offered).
2. Open **Connect** (connection details). You need **two** strings of the same database:
   - **Direct** (host has no `-pooler`): used from your computer to create the tables.
   - **Pooled** (host contains `-pooler`; tick *Connection pooling*): used by the Render server.
3. Keep them somewhere private (not in the repository).

## 2. Create the tables and the first admin (from your own computer)
Use the **direct** string. In the `server` folder:

macOS / Linux / Git Bash:
```bash
cd server && npm install
DATABASE_URL="postgresql://USER:PASSWORD@ep-xxxx.region.aws.neon.tech/neondb?sslmode=require" DB_SSL=true npm run db:init
DATABASE_URL="…same string…" DB_SSL=true npm run create-admin
```
Windows PowerShell:
```powershell
cd server; npm install
$env:DATABASE_URL="postgresql://USER:PASSWORD@ep-xxxx.region.aws.neon.tech/neondb?sslmode=require"; $env:DB_SSL="true"
npm run db:init
npm run create-admin
```
You should see `Tables ready.` and `Seed complete. Problems in database: 115`. If the connection errors mention `channel_binding`, delete `&channel_binding=require` from the string.
`create-admin` asks for a username, email and password (the only way to create an administrator).

## 3. Render: the API
Render dashboard → **New +** → **Web Service** → connect your GitHub repo.

| Setting | Value |
|---|---|
| Root Directory | `server` |
| Runtime | Node |
| Build Command | `npm install` |
| Start Command | `npm start` |
| Instance type | Free |
| Health Check Path (Advanced) | `/api/health` |

**Environment variables** (Render → your service → *Environment*):

| Name | Value |
|---|---|
| `NODE_ENV` | `production` |
| `NODE_VERSION` | `22` |
| `DATABASE_URL` | the **pooled** Neon string |
| `DB_SSL` | `true` |
| `SESSION_SECRET` | a new random 64-character string (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`) |
| `CLIENT_ORIGIN` | your Vercel URL, e.g. `https://codetrail.vercel.app` (no trailing slash). Set it after step 4, then Render redeploys. |
| `TRUST_PROXY_HOPS` | `2` (two proxies in front: Vercel and Render; see Troubleshooting) |
| `DB_POOL_MAX` | `5` (optional; keeps free-tier connection use small) |

Do not set `PORT` (Render provides it). Deploy and wait for "Live". Open `https://YOUR-SERVICE.onrender.com/api/health`. You should see `{"status":"ok"}`.

## 4. Vercel: the website
1. Open `client/vercel.json` and replace `YOUR-RENDER-APP.onrender.com` with your Render host. Commit and push:
   ```bash
   git add client/vercel.json && git commit -m "Point API rewrite at Render" && git push
   ```
2. Vercel → **Add New… → Project** → import the repo.

| Setting | Value |
|---|---|
| Root Directory | `client` |
| Framework Preset | Vite |
| Build Command | `npm run build` |
| Output Directory | `dist` |
| Environment variables | none needed |

3. Deploy. Copy the production URL, put it into Render's `CLIENT_ORIGIN`, and let Render redeploy.
   Vercel *preview* URLs and custom domains are different origins: add each one to `CLIENT_ORIGIN` separated by commas, or writes from them are refused (by design).

## 5. Logs
- **Render:** service → **Logs** (startup errors, "Missing environment variable", database errors).
- **Vercel:** project → **Deployments** → a deployment → **Build Logs** / **Runtime Logs**.
- **Neon:** project → **Monitoring**, and **SQL Editor** to look at tables.
- **Browser:** DevTools → **Network** tab (look at failing `/api/...` requests and their response text) and **Console**.

## 6. Test the live site (do all of these)
1. Open the Vercel URL → landing page loads. (First visit after idle can take about a minute: see limits below.)
2. Register a new account → you land on the dashboard.
3. Log out, log in again. Refresh the page: you stay logged in.
4. Roadmap → search, filter, open a problem, save progress as solved → "+XP" message; dashboard shows 1 solved.
5. Profile → add a LeetCode link, make the profile public, open `/u/yourname` in a private window: stats and link visible, email not.
6. Make the profile private again: the private window now shows "Profile not found".
7. Leaderboard → your name appears (public profile + solved problem).
8. Log in with the admin account → Admin page → add a problem, then delete it. A normal user must not see the Admin link.
9. Open the site on your phone.

## Troubleshooting
| Symptom | Likely cause and fix |
|---|---|
| Site loads, but every API call fails / 404 on `/api/...` | `vercel.json` still has the placeholder, or was not pushed. Check the Render host, push, redeploy. |
| 404 when refreshing `/dashboard` | The SPA fallback rewrite is missing from `vercel.json` (it must be the second rule). |
| Login succeeds, then you are logged out on the next page | Cookie not stored. Check Render has `NODE_ENV=production` and `TRUST_PROXY_HOPS` ≥ 1, and that the browser is calling your **Vercel** URL (not the onrender.com URL). |
| `403 Origin not allowed` | `CLIENT_ORIGIN` does not exactly match the address in the browser bar (https, spelling, no trailing slash, preview vs production URL). |
| CORS error in the console | The frontend is calling Render directly. API calls must be relative (`/api/...`), which they are unless you changed `api.js`. |
| 502 / very slow first request | Render free service was asleep; wait about a minute, then retry. |
| Render log: `Missing environment variable: …` | Add it under Environment and redeploy. |
| Render log: `password authentication failed` / `ECONNREFUSED` | Re-copy the Neon string; make sure `DB_SSL=true`. |
| Render log: `timeout exceeded when trying to connect` / pool errors | Lower `DB_POOL_MAX`; confirm you used the pooled string; Neon may be waking (retry). |
| "Too many accounts created from this network" for everyone | All visitors look like one IP to the server. Try `TRUST_PROXY_HOPS=2` (or `3`), or raise `REGISTER_MAX`. I could not verify what Vercel forwards, so check this after deploying. |
| Vercel build error `vite: not found` or missing `package.json` | Root Directory is not `client`. |

## Limits of free hosting (please read)
- **Render free web service** spins down after **15 minutes without traffic** and takes **about a minute** to wake on the next request; 750 free instance hours per month; the filesystem is wiped on restart (we store nothing on disk). Render states free instances are not meant for production.
- **Render free CPU is small** (third-party reports say about 0.1 CPU; check Render's pricing page). Password hashing is CPU-heavy: my measured login was ~60 ms on a full core, so expect it to be several times slower there.
- **Neon free** compute suspends after **5 minutes** idle and resumes in about a few hundred milliseconds on the next query; storage is limited to 1 GB per project.
- Combined effect: the **first visit after a quiet period feels slow** and the "50 concurrent users" numbers in [LOAD_TEST.md](LOAD_TEST.md) (measured on a full core, locally) will **not** carry over to the free tier. A paid Render instance removes sleeping.
- Sessions live in PostgreSQL, so restarts and redeploys do not log people out. Rate-limit counters are in memory and reset on restart.

## Known limitations and future improvements
- **Problem links were not verified.** The 115 seeded problems use LeetCode's URL slugs and I could not reach LeetCode to check them. Click a sample; fix any bad one from the Admin page. The GeeksforGeeks platform exists but has no seeded problems.
- **LeetCode is a manual link only.** No synced counts or ratings (by design; no scraping).
- **Missing account features:** no "forgot password", email verification, change-password or delete-account screens. These are the most important next additions before real public use.
- Techniques (Two Pointers, Hash Map, …) are a fixed seeded list; admins manage problems, topics and platforms only.
- Un-solving a problem keeps its streak credit by design (so flipping status cannot farm days); deleting a *solved* record removes it. An admin deleting a problem removes users' progress for it (their XP drops; past active days stay).
- Sessions last a fixed 7 days (no sliding renewal, no "log out everywhere"). Rate limits are per server process.
- No dark/light toggle; dropdowns are the browser's native selects.
- Browser tests ran in headless Chromium on Linux only (not Safari, Firefox or real phones). Automated tests cover the backend thoroughly; the React code has no unit tests, only the browser scripts.
- Ideas: password reset by email, optional LeetCode stats sync if an official API becomes available, weekly goals, problem lists/sheets, follow other developers.
