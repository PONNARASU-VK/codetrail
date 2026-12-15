// Reads settings from environment variables (the .env file in development,
// the hosting dashboard in production). No secret is ever written in code.
import 'dotenv/config';

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable: ${name} (see .env.example)`);
  return value;
}

const isProd = process.env.NODE_ENV === 'production';
const sessionSecret = required('SESSION_SECRET');
if (isProd && sessionSecret.length < 32) {
  throw new Error('SESSION_SECRET must be at least 32 characters in production');
}

export const config = {
  isProd,
  port: Number(process.env.PORT) || 4000,
  databaseUrl: required('DATABASE_URL'),
  dbSsl: process.env.DB_SSL === 'true',
  dbPoolMax: Number(process.env.DB_POOL_MAX) || 10,
  sessionSecret,
  // Frontend origins allowed to call the API (comma separated)
  clientOrigins: (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
    .split(',').map((s) => s.trim()).filter(Boolean),
  cookieSecure: process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === 'true' : isProd,
  cookieSameSite: process.env.COOKIE_SAMESITE || 'lax',
  // How many proxies sit in front of this server (Render = 1). Needed for correct client IPs.
  trustProxyHops: Number(process.env.TRUST_PROXY_HOPS ?? (isProd ? 1 : 0)),
  // One timezone for streaks, daily activity and leaderboards: IST.
  timezone: 'Asia/Kolkata',
  bcryptRounds: 10,
  sessionDays: 7,
  // Rate limits (overridable so tests can use small numbers)
  loginMax: Number(process.env.LOGIN_MAX) || 10,       // failed logins per 15 min per IP+account
  registerMax: Number(process.env.REGISTER_MAX) || 10, // sign-ups per hour per IP
  apiMax: Number(process.env.API_MAX) || 300,          // requests per minute per user/IP
};
