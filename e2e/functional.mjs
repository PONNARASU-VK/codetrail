import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';

const BASE = 'http://localhost:5173';
const out = []; const problems = [];
const check = (name, ok, detail = '') => { out.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ args: [...chromium.args, '--no-sandbox'], executablePath: process.env.CHROME_PATH || await chromium.executablePath(), headless: 'shell', defaultViewport: { width: 1440, height: 900 } });

async function newPage(ctx = browser) {
  const page = await ctx.newPage(); page.setDefaultTimeout(25000);
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) problems.push(`console: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('response', (r) => { if (r.status() >= 500) problems.push(`HTTP ${r.status()} ${r.url()}`); });
  return page;
}
const text = (page) => page.evaluate(() => document.body.innerText);
const waitText = (page, t, timeout = 25000) => page.waitForFunction((x) => document.body.innerText.includes(x), { timeout }, t);
const clickText = async (page, sel, t) => {
  const h = await page.evaluateHandle((s, x) => [...document.querySelectorAll(s)].find((e) => e.textContent.trim().includes(x)), sel, t);
  const el = h.asElement(); if (!el) throw new Error(`no <${sel}> containing "${t}"`); await el.click();
};
const shot = (page, name) => page.screenshot({ path: `shots/${name}.png` });
const api = (page, path, opts = {}) => page.evaluate(async (p, o) => { const r = await fetch('/api' + p, { credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, ...o, body: o.body ? JSON.stringify(o.body) : undefined }); return { status: r.status, data: await r.json().catch(() => null) }; }, path, opts);
const setVal = async (page, sel, v) => { await page.click(sel); await page.keyboard.down('Control'); await page.keyboard.press('KeyA'); await page.keyboard.up('Control'); await page.keyboard.press('Backspace'); if (v) await page.type(sel, v); };

const page = await newPage();

// ---------------- Landing ----------------
await page.goto(BASE, { waitUntil: 'networkidle0' });
check('landing page renders hero', (await text(page)).includes('Track every DSA problem'));
await shot(page, 'landing-desktop');

// ---------------- Register ----------------
await page.goto(`${BASE}/register`, { waitUntil: 'networkidle0' });
await shot(page, 'register-desktop');
await page.type('#username', 'e2e_user'); await page.type('#email', 'e2e@example.com'); await page.type('#password', 'short');
await clickText(page, 'button', 'Create account');
await waitText(page, 'Password must be 8-72');
check('register shows inline validation error for weak password', (await text(page)).includes('Password must be 8-72 characters'));
await setVal(page, '#password', 'GoodPass123');
await clickText(page, 'button', 'Create account');
await page.waitForFunction(() => location.pathname === '/dashboard', { timeout: 25000 });
await waitText(page, 'Hey e2e_user');
check('register logs the user in and opens dashboard', true);
await page.waitForSelector('.stat-value');
check('new dashboard starts with zero solved', await page.$eval('.stat-value', (e) => e.textContent.trim()) === '0');

// ---------------- Roadmap: search / filter / pagination ----------------
await page.goto(`${BASE}/roadmap`, { waitUntil: 'networkidle0' });
check('roadmap shows 20 problems on first page', (await page.$$('.problem')).length === 20);
await page.type('input[aria-label="Search problems by title"]', 'two sum');
await page.waitForFunction(() => document.querySelectorAll('.problem').length > 0 && document.querySelectorAll('.problem').length < 20, { timeout: 25000 });
check('search filters the list and updates the URL', (await page.$$('.problem h3')).length >= 2 && page.url().includes('q=two+sum'));
await clickText(page, 'button', 'Clear filters');
await page.waitForFunction(() => document.querySelectorAll('.problem').length === 20);
await page.select('select[aria-label="Difficulty"]', 'Hard');
await page.waitForFunction(() => [...document.querySelectorAll('.problem .badge')].length > 0 && [...document.querySelectorAll('.problem .badge.diff-easy,.problem .badge.diff-medium')].length === 0, { timeout: 25000 });
check('difficulty filter shows only Hard problems', true);
await clickText(page, 'button', 'Clear filters');
await page.waitForFunction(() => document.querySelectorAll('.problem').length === 20);
await clickText(page, 'nav[aria-label="Pagination"] button', 'Next');
await page.waitForFunction(() => document.body.innerText.includes('Page 2 of 6'));
check('pagination moves to page 2', true);
await shot(page, 'roadmap-desktop');

// ---------------- Track a problem through the UI ----------------
await page.goto(`${BASE}/roadmap?q=Two+Sum`, { waitUntil: 'networkidle0' });
await page.waitForFunction(() => [...document.querySelectorAll('.problem h3 a')].some((a) => a.textContent === 'Two Sum'));
await (await page.evaluateHandle(() => [...document.querySelectorAll('.problem h3 a')].find((a) => a.textContent === 'Two Sum'))).asElement().click();
await page.waitForSelector('#language');
await page.type('#language', 'Python'); await page.waitForSelector('.chip');
await clickText(page, '.chip', 'Hash Map');
await page.type('#tc', 'O(n)'); await page.type('#sc', 'O(n)');
await page.type('#approach', 'Single pass with a hash map'); await page.type('#notes', 'Remember complements');
await shot(page, 'problem-desktop');
await clickText(page, 'button', 'Save progress');
await waitText(page, 'Saved. +10 XP');
check('saving a solved problem shows "+10 XP" toast', true);
await page.reload({ waitUntil: 'networkidle0' });
await page.waitForSelector('#language');
const saved = await page.evaluate(() => ({ lang: document.querySelector('#language').value, notes: document.querySelector('#notes').value, chip: [...document.querySelectorAll('.chip')].find((c) => c.textContent === 'Hash Map').getAttribute('aria-pressed') }));
check('saved record persists after reload (language, notes, technique)', saved.lang === 'Python' && saved.notes === 'Remember complements' && saved.chip === 'true', JSON.stringify(saved));
await clickText(page, 'button', 'Update progress');
await waitText(page, 'Progress saved');
const dash1 = await api(page, '/dashboard');
check('backend: solved=1, xp=10, streak=1 after UI save + re-save', dash1.data.solved === 1 && dash1.data.xp === 10 && dash1.data.streak.current === 1, JSON.stringify({ s: dash1.data.solved, xp: dash1.data.xp, st: dash1.data.streak }));

// ---------------- Achievement celebration (10th unique solve via UI) ----------------
const list = await api(page, '/problems?pageSize=50&sort=title');
const ids = list.data.items.map((p) => p.id).filter((id) => id !== list.data.items.find((p) => p.title === 'Two Sum')?.id);
for (const id of ids.slice(0, 8)) await api(page, `/progress/${id}`, { method: 'PUT', body: { status: 'solved' } });
await page.goto(`${BASE}/problems/${ids[8]}`, { waitUntil: 'networkidle0' });
await clickText(page, 'button', 'Save progress');
await waitText(page, 'Achievement unlocked');
check('10th solve opens the "Problem Explorer" achievement modal', (await text(page)).includes('Problem Explorer'));
await shot(page, 'achievement-modal');
await page.keyboard.press('Escape');
await page.waitForFunction(() => !document.querySelector('[role=dialog]'));
check('modal closes with the Escape key', true);

// ---------------- Dashboard with data ----------------
await page.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle0' });
await page.bringToFront();
await page.waitForFunction(() => document.querySelector('.stat-value')?.textContent.trim() === '10', { timeout: 25000 }).catch(async () => { console.log('DEBUG stat values:', await page.$$eval('.stat-value', (e) => e.map((x) => x.textContent))); });
const vals = await page.$$eval('.stat-value', (els) => els.map((e) => e.textContent.trim()));
check('dashboard counters animate to the real numbers', vals[0] === '10' && vals[2] === '1', vals.join(','));
await sleep(1200);
await shot(page, 'dashboard-desktop');

// ---------------- Profile, privacy, LeetCode ----------------
await page.goto(`${BASE}/profile`, { waitUntil: 'networkidle0' });
await setVal(page, '#bio', 'Learning DSA one problem a day.');
await page.click('.avatar-picker button:nth-child(3)');
await clickText(page, 'button', 'Save changes');
await waitText(page, 'Profile updated');
check('profile bio/avatar saved', true);
await setVal(page, '#lc', 'http://evil.com/u/x');
await clickText(page, 'button', 'Save link');
await waitText(page, 'must start with https');
check('invalid LeetCode URL is rejected with a message', (await text(page)).includes('must start with https://') || (await text(page)).includes('Only leetcode.com'));
await setVal(page, '#lc', 'https://leetcode.com/u/e2e_coder?tab=badges');
await clickText(page, 'button', 'Save link');
await waitText(page, 'LeetCode link saved');
const lcHref = await page.$eval('a.lc-open', (a) => ({ href: a.href, target: a.target, rel: a.rel }));
check('LeetCode card links externally with noopener', lcHref.href === 'https://leetcode.com/u/e2e_coder/' && lcHref.target === '_blank' && lcHref.rel.includes('noopener'), JSON.stringify(lcHref));
await shot(page, 'profile-desktop');

const anonCtx = await browser.createBrowserContext();
const anon = await newPage(anonCtx);
await anon.goto(`${BASE}/u/e2e_user`, { waitUntil: 'networkidle0' });
check('private profile is hidden from strangers', (await text(anon)).includes('Profile not found'));

await page.evaluate(() => [...document.querySelectorAll('.switch')].find((s) => s.textContent.includes('Public profile')).querySelector('input').click());
await waitText(page, 'Profile is now public');
await page.evaluate(() => [...document.querySelectorAll('.switch')].find((s) => s.textContent.includes('Show on my public profile')).querySelector('input').click());
await waitText(page, 'LeetCode link is visible');
await anon.goto(`${BASE}/u/e2e_user`, { waitUntil: 'networkidle0' });
const pub = await text(anon);
check('public profile shows stats, bio and LeetCode link', pub.includes('e2e_user') && pub.includes('Learning DSA') && !!(await anon.$('a.lc-open')));
check('public profile never shows the email', !pub.includes('e2e@example.com') && !pub.includes('example.com'));
await shot(anon, 'public-profile-desktop');

await anon.goto(`${BASE}/leaderboard`, { waitUntil: 'networkidle0' });
await clickText(anon, '[role=tab]', 'All time');
await waitText(anon, 'e2e_user');
check('leaderboard (as guest) lists the public user with 10 solved', (await text(anon)).includes('e2e_user'));
await shot(anon, 'leaderboard-desktop');
await page.goto(`${BASE}/leaderboard`, { waitUntil: 'networkidle0' });
await clickText(page, '[role=tab]', 'All time');
await waitText(page, 'Your rank');
check('logged-in user sees their own rank', (await text(page)).includes('Your rank: #1'));

await page.goto(`${BASE}/profile`, { waitUntil: 'networkidle0' });
await page.evaluate(() => [...document.querySelectorAll('.switch')].find((s) => s.textContent.includes('Public profile')).querySelector('input').click());
await waitText(page, 'Profile is now private');
await anon.goto(`${BASE}/u/e2e_user`, { waitUntil: 'networkidle0' });
check('making profile private hides it again immediately', (await text(anon)).includes('Profile not found'));

// ---------------- Route protection & non-admin ----------------
await anon.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle0' });
check('guest opening /dashboard is sent to login', anon.url().endsWith('/login'));
await page.goto(`${BASE}/admin`, { waitUntil: 'networkidle0' });
check('normal user opening /admin is redirected away', page.url().endsWith('/dashboard'));
const adminCall = await api(page, '/admin/topics', { method: 'POST', body: { name: 'Hack' } });
check('normal user calling the admin API gets 403', adminCall.status === 403);

// ---------------- Session expiry ----------------
await page.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle0' });
for (const c of await page.cookies()) await page.deleteCookie(c);
await clickText(page, 'a', 'My Profile');
await page.waitForFunction(() => location.pathname === '/login', { timeout: 25000 });
check('expired session redirects to login with a notice', (await text(page)).includes('session expired'));
await shot(page, 'login-desktop');

// ---------------- Wrong password, then admin ----------------
await setVal(page, '#identifier', 'boss'); await page.type('#password', 'WrongPass1');
await clickText(page, 'button', 'Log in');
await waitText(page, 'Incorrect email/username or password');
check('wrong password shows a clear error', true);
await setVal(page, '#password', 'BossPass123');
await clickText(page, 'button', 'Log in');
await page.waitForFunction(() => location.pathname === '/dashboard', { timeout: 25000 });
await clickText(page, 'a', 'Admin');
await waitText(page, 'Maintain the curated roadmap');
await page.waitForSelector('input[aria-label="Search problems"]');
await clickText(page, 'button', 'Add problem');
await page.waitForSelector('#ptitle');
await page.type('#ptitle', 'E2E Test Problem'); await page.type('#purl', 'https://leetcode.com/problems/e2e-test-problem/');
await page.select('#pdiff', 'Hard'); await clickText(page, '.chip', 'Graphs');
await clickText(page, '[role=dialog] button', 'Save problem');
await waitText(page, 'Problem added');
await page.type('input[aria-label="Search problems"]', 'E2E Test');
await waitText(page, 'E2E Test Problem');
check('admin can add a problem through the UI and find it', true);
await shot(page, 'admin-desktop');
await page.goto(`${BASE}/roadmap?q=E2E+Test`, { waitUntil: 'networkidle0' });
check('new problem is visible in the public roadmap', (await text(page)).includes('E2E Test Problem'));
await page.goto(`${BASE}/admin`, { waitUntil: 'networkidle0' });
await page.type('input[aria-label="Search problems"]', 'E2E Test');
await waitText(page, 'E2E Test Problem');
await page.click('button[aria-label="Delete E2E Test Problem"]');
await clickText(page, '[role=dialog] button', 'Delete');
await waitText(page, 'Problem deleted');
check('admin can delete a problem through the UI', true);

check('no JavaScript errors or HTTP 5xx during the whole run', problems.length === 0, problems.slice(0, 5).join(' | '));
await browser.close();
const failed = out.filter((o) => !o.ok);
console.log(`\n${out.length - failed.length}/${out.length} checks passed`);
process.exit(failed.length ? 1 : 0);
