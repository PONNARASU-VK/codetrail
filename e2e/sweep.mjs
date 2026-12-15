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


// ---- setup: a fresh user with 10 solved problems and a public profile, created through the API ----
const sweepUser = await newPage(await browser.createBrowserContext());
await sweepUser.goto(`${BASE}/register`, { waitUntil: 'networkidle0' });
await sweepUser.type('#username', 'e2e_user'); await sweepUser.type('#email', 'e2e@example.com'); await sweepUser.type('#password', 'GoodPass123');
await clickText(sweepUser, 'button', 'Create account'); await sweepUser.waitForFunction(() => location.pathname === '/dashboard');
const list = await api(sweepUser, '/problems?pageSize=50&sort=title');
const ids = list.data.items.map((p) => p.id);
for (const id of ids.slice(0, 10)) await api(sweepUser, `/progress/${id}`, { method: 'PUT', body: { status: 'solved' } });
await api(sweepUser, '/profile/me', { method: 'PATCH', body: { isProfilePublic: true, bio: 'Sweep user' } });
await api(sweepUser, '/profile/me/leetcode', { method: 'PUT', body: { url: 'https://leetcode.com/u/e2e_coder' } });
await api(sweepUser, '/profile/me', { method: 'PATCH', body: { showLeetcodePublicly: true } });
// ---------------- Responsive sweep ----------------
const probeId = ids[0];
const pagesToSweep = ['/', '/login', '/register', '/dashboard', '/roadmap', `/problems/${probeId}`, '/leaderboard', '/profile', '/u/e2e_user'];
const sizes = [[1440, 900], [1024, 768], [768, 1024], [390, 844]];
let sweepFails = 0;
for (const [w, h] of sizes) {
  await sweepUser.setViewport({ width: w, height: h });
  for (const path of pagesToSweep) {
    await sweepUser.goto(BASE + path, { waitUntil: 'networkidle0' });
    await sleep(250);
    const bad = await sweepUser.evaluate(() => {
      const vw = document.documentElement.clientWidth; const offenders = [];
      const scrollable = (el) => { for (let p = el.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden') return true; } return false; };
      for (const el of document.querySelectorAll('body *')) {
        const r = el.getBoundingClientRect(); if (!r.width || getComputedStyle(el).position === 'fixed') continue;
        if ((r.right > vw + 1 || r.left < -1) && !scrollable(el)) offenders.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]}`);
      }
      return { pageOverflow: document.documentElement.scrollWidth > vw + 1, offenders: [...new Set(offenders)].slice(0, 5) };
    });
    if (bad.pageOverflow || bad.offenders.length) { sweepFails++; console.log(`FAIL  overflow at ${w}px ${path}: ${JSON.stringify(bad)}`); }
    if (w === 390 && ['/dashboard', '/roadmap', '/', '/profile'].includes(path)) await shot(sweepUser, `mobile-${path.replace(/\W+/g, '') || 'landing'}`);
    if (w === 768 && path === '/dashboard') await shot(sweepUser, 'tablet-dashboard');
  }
}
check(`no horizontal overflow on ${pagesToSweep.length} pages × ${sizes.length} screen sizes`, sweepFails === 0, `${sweepFails} problems`);

// ---------------- Mobile drawer ----------------
await sweepUser.setViewport({ width: 390, height: 844 });
await sweepUser.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle0' });
await sweepUser.click('button[aria-label="Open menu"]'); await sleep(500);
const drawerVisible = await sweepUser.$eval('.sidebar', (s) => s.getBoundingClientRect().left >= 0);
await shot(sweepUser, 'mobile-drawer');
await clickText(sweepUser, '.sidebar a', 'Leaderboard');
await sweepUser.waitForFunction(() => location.pathname === '/leaderboard'); await sleep(500);
const drawerClosed = await sweepUser.$eval('.sidebar', (s) => s.getBoundingClientRect().right <= 1);
check('mobile menu opens, navigates and closes', drawerVisible && drawerClosed);

// ---------------- Reduced motion ----------------
await sweepUser.setViewport({ width: 1440, height: 900 });
await sweepUser.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
await sweepUser.goto(`${BASE}/dashboard`, { waitUntil: 'domcontentloaded' });
await sweepUser.waitForSelector('.stat-value');
const rm = await sweepUser.evaluate(() => ({ dur: getComputedStyle(document.querySelector('.stat')).animationDuration, val: document.querySelector('.stat-value').textContent.trim() }));
check('reduced-motion: animations disabled and counters show final value instantly', parseFloat(rm.dur) < 0.001 && rm.val === '10', JSON.stringify(rm));
await sweepUser.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);

// ---------------- Accessibility spot checks ----------------
await sweepUser.goto(`${BASE}/profile`, { waitUntil: 'networkidle0' });
const a11y = await sweepUser.evaluate(() => {
  const bad = [];
  for (const el of document.querySelectorAll('input, select, textarea')) {
    const ok = el.getAttribute('aria-label') || el.closest('label') || (el.id && document.querySelector(`label[for="${el.id}"]`));
    if (!ok) bad.push(el.outerHTML.slice(0, 60));
  }
  for (const b of document.querySelectorAll('button, a')) { if (!b.textContent.trim() && !b.getAttribute('aria-label')) bad.push('unnamed ' + b.outerHTML.slice(0, 60)); }
  return bad;
});
check('every form control and button has an accessible name', a11y.length === 0, a11y.join(' | '));

check('no JavaScript errors or HTTP 5xx during the whole run', problems.length === 0, problems.slice(0, 5).join(' | '));
await browser.close();
const failed = out.filter((o) => !o.ok);
console.log(`\n${out.length - failed.length}/${out.length} checks passed`);
process.exit(failed.length ? 1 : 0);
