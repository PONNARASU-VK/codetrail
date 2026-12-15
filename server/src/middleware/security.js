import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import { HttpError } from '../utils/httpError.js';

// CORS: only the configured frontend origins may call the API from a browser.
export function cors(allowedOrigins) {
  return (req, res, next) => {
    const origin = req.get('origin');
    if (origin && allowedOrigins.includes(origin)) {
      res.set({
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Credentials': 'true',
        Vary: 'Origin',
      });
      if (req.method === 'OPTIONS') {
        res.set({
          'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE',
          'Access-Control-Allow-Headers': 'Content-Type',
        });
        return res.sendStatus(204);
      }
    }
    next();
  };
}

// CSRF defence: browsers always attach an Origin header to cross-site writes.
// If one is present on a write request, it must be our own frontend.
export function originCheck(allowedOrigins) {
  return (req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    const origin = req.get('origin');
    if (origin && !allowedOrigins.includes(origin)) return next(new HttpError(403, 'Origin not allowed'));
    next();
  };
}

const tooMany = (message) => (req, res) => res.status(429).json({ error: message });

export function makeLimiters(cfg) {
  return {
    // Counts only FAILED logins, per IP + account name, so one attacker cannot lock everyone out.
    loginLimiter: rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: cfg.loginMax,
      skipSuccessfulRequests: true,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      keyGenerator: (req) => `${ipKeyGenerator(req.ip)}|${String(req.body?.identifier ?? '').toLowerCase().slice(0, 100)}`,
      handler: tooMany('Too many failed login attempts. Try again in 15 minutes.'),
    }),
    registerLimiter: rateLimit({
      windowMs: 60 * 60 * 1000,
      limit: cfg.registerMax,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      keyGenerator: (req) => ipKeyGenerator(req.ip),
      handler: tooMany('Too many accounts created from this network. Try again later.'),
    }),
    // General brake for every API call: per logged-in user, or per IP when logged out.
    apiLimiter: rateLimit({
      windowMs: 60 * 1000,
      limit: cfg.apiMax,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      keyGenerator: (req) => (req.session?.userId ? `u:${req.session.userId}` : ipKeyGenerator(req.ip)),
      handler: tooMany('Too many requests. Please slow down.'),
    }),
  };
}
