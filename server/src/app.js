import express from 'express';
import helmet from 'helmet';
import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';
import { config } from './config/env.js';
import { pool, query } from './config/db.js';
import { cors, originCheck, makeLimiters } from './middleware/security.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { accountRoutes } from './routes/account.js';
import { authRoutes } from './routes/auth.js';
import { profileRoutes, publicProfileRoutes } from './routes/profile.js';
import { problemRoutes } from './routes/problems.js';
import { progressRoutes } from './routes/progress.js';
import { dashboardRoutes } from './routes/dashboard.js';
import { leaderboardRoutes } from './routes/leaderboard.js';
import { adminRoutes } from './routes/admin.js';

// createApp(overrides) lets tests change settings (like rate limits) without touching real config.
export function createApp(overrides = {}) {
  const cfg = { ...config, ...overrides };
  const app = express();

  app.disable('x-powered-by');
  if (cfg.trustProxyHops > 0) app.set('trust proxy', cfg.trustProxyHops);
  app.use(helmet());
  app.use(cors(cfg.clientOrigins));

  // Health check: before sessions, so monitoring never touches the session table.
  app.get('/api/health', async (req, res) => {
    try { await query('SELECT 1'); res.json({ status: 'ok' }); } catch { res.status(503).json({ status: 'database unavailable' }); }
  });

  app.use(express.json({ limit: '20kb' }));

  // Sessions are stored in PostgreSQL so they survive restarts.
  const PgStore = connectPgSimple(session);
  const store = new PgStore({ pool, tableName: 'user_sessions', createTableIfMissing: false, pruneSessionInterval: 60 * 60 });
  // Sessions last a fixed number of days from login. Skipping "touch" saves one database
  // write on EVERY request (a real saving under load).
  store.touch = (sid, sess, cb) => cb();
  app.use(session({
    store,
    name: 'codetrail.sid',
    secret: cfg.sessionSecret,
    resave: false,
    saveUninitialized: false,   // no cookie/session row for visitors who never log in
    cookie: {
      httpOnly: true,            // JavaScript in the page cannot read the cookie
      secure: cfg.cookieSecure,  // HTTPS only in production
      sameSite: cfg.cookieSameSite,
      maxAge: cfg.sessionDays * 24 * 60 * 60 * 1000,
    },
  }));

  app.use(originCheck(cfg.clientOrigins));
  const limiters = makeLimiters(cfg);
  app.use('/api', limiters.apiLimiter);

  app.use('/api/auth', authRoutes(limiters));
  app.use('/api/auth', accountRoutes());
  app.use('/api/profile', profileRoutes());
  app.use('/api/users', publicProfileRoutes());
  app.use('/api', problemRoutes());          // /api/meta, /api/problems, /api/problems/:id
  app.use('/api/progress', progressRoutes());
  app.use('/api/dashboard', dashboardRoutes());
  app.use('/api/leaderboard', leaderboardRoutes());
  app.use('/api/admin', adminRoutes());

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
