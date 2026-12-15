# Browser end-to-end tests (optional)

These scripts drive a real headless Chrome against the running app: registering, tracking problems,
privacy, admin, session expiry (`functional.mjs`) and layout overflow at 4 screen sizes, mobile menu,
reduced motion and accessibility names (`sweep.mjs`).

They assume a **fresh, seeded database with an admin `boss` / `BossPass123`** and the stack running:

```bash
cd server && npm run db:reset && ADMIN_USERNAME=boss ADMIN_EMAIL=boss@example.com ADMIN_PASSWORD='BossPass123' npm run create-admin
npm run dev                         # terminal 1 (API on :4000)
cd ../client && npm run build && npx vite preview --port 5173   # terminal 2
cd ../e2e && npm install && npm run functional && npm run sweep   # terminal 3
```
Run `db:reset` again before each script (they create the same users). On Windows/macOS, set `CHROME_PATH` to your Chrome executable if the bundled Linux Chromium does not start.
**Never run these against a real database: `db:reset` deletes everything.**
