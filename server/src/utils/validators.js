// Small, readable input checks. Every function returns a CLEAN value or throws a 400.
import { fail } from './httpError.js';

export const DIFFICULTIES = ['Easy', 'Medium', 'Hard'];
export const STATUSES = ['solved', 'attempted', 'revisit'];
export const AVATARS = Array.from({ length: 8 }, (_, i) => `avatar-${i + 1}`);

const str = (v, field, label) => {
  if (typeof v !== 'string') fail(field, `${label} is required`);
  return v.trim();
};

export function cleanUsername(v) {
  const s = str(v, 'username', 'Username');
  if (!/^[A-Za-z0-9_]{3,30}$/.test(s)) fail('username', 'Username must be 3-30 characters: letters, numbers or underscore');
  return s;
}

export function cleanEmail(v) {
  const s = str(v, 'email', 'Email').toLowerCase();
  if (s.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s)) fail('email', 'Enter a valid email address');
  return s;
}

export function cleanPassword(v) {
  if (typeof v !== 'string') fail('password', 'Password is required');
  // bcrypt only reads the first 72 BYTES, so we refuse longer passwords instead of silently cutting them
  if (v.length < 8 || Buffer.byteLength(v) > 72) fail('password', 'Password must be 8-72 characters');
  if (!/[A-Za-z]/.test(v) || !/\d/.test(v)) fail('password', 'Password needs at least one letter and one number');
  return v;
}

export function cleanBio(v) {
  if (typeof v !== 'string') fail('bio', 'Bio must be text');
  const s = v.trim();
  if (s.length > 280) fail('bio', 'Bio can be at most 280 characters');
  return s;
}

export function cleanAvatar(v) {
  if (!AVATARS.includes(v)) fail('avatarKey', 'Choose one of the available avatars');
  return v;
}

export function cleanBool(v, field) {
  if (typeof v !== 'boolean') fail(field, `${field} must be true or false`);
  return v;
}

export function cleanInt(v, field, { min = 1, max = 2_147_483_647 } = {}) {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  if (!Number.isInteger(n) || n < min || n > max) fail(field, `${field} must be a whole number`);
  return n;
}

export function cleanIdList(v, field, maxItems) {
  if (v === undefined) return [];
  if (!Array.isArray(v) || v.length > maxItems) fail(field, `${field} must be a list of at most ${maxItems} ids`);
  return [...new Set(v.map((x) => cleanInt(x, field)))];
}

export function cleanText(v, field, max, { required = false } = {}) {
  if (v === undefined || v === null) {
    if (required) fail(field, `${field} is required`);
    return '';
  }
  if (typeof v !== 'string') fail(field, `${field} must be text`);
  const s = v.trim();
  if (required && !s) fail(field, `${field} is required`);
  if (s.length > max) fail(field, `${field} can be at most ${max} characters`);
  return s;
}

// YYYY-MM-DD that is a real calendar date
export function cleanDate(v, field) {
  if (v === undefined || v === null || v === '') return null;
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) fail(field, 'Date must look like 2026-12-31');
  const d = new Date(`${v}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) fail(field, 'That date does not exist');
  return v;
}

export function cleanHttpsUrl(v, field) {
  const s = str(v, field, 'URL');
  let url;
  try { url = new URL(s); } catch { fail(field, 'Enter a valid URL'); }
  if (url.protocol !== 'https:' || url.username || url.password) fail(field, 'URL must start with https://');
  if (s.length > 500) fail(field, 'URL is too long');
  return url.toString();
}

// LeetCode profile links: only https://leetcode.com/u/<name> or https://leetcode.com/<name>.
// We rebuild the URL ourselves, so query strings, fragments and tricks like
// "https://leetcode.com@evil.com" or "javascript:..." can never be stored.
const RESERVED = ['problems', 'contest', 'explore', 'discuss', 'tag', 'studyplan', 'store', 'subscribe', 'accounts', 'u'];
export function cleanLeetcodeUrl(v) {
  const s = str(v, 'url', 'LeetCode URL');
  let url;
  try { url = new URL(s); } catch { fail('url', 'Enter a valid URL, e.g. https://leetcode.com/u/yourname'); }
  if (url.protocol !== 'https:') fail('url', 'The link must start with https://');
  if (url.username || url.password) fail('url', 'That link is not allowed');
  if (!['leetcode.com', 'www.leetcode.com'].includes(url.hostname)) fail('url', 'Only leetcode.com profile links are accepted');
  const parts = url.pathname.split('/').filter(Boolean);
  let name;
  if (parts.length === 2 && parts[0] === 'u') name = parts[1];
  else if (parts.length === 1 && !RESERVED.includes(parts[0].toLowerCase())) name = parts[0];
  if (!name || !/^[A-Za-z0-9_.-]{1,40}$/.test(name)) fail('url', 'Use a profile link like https://leetcode.com/u/yourname');
  return `https://leetcode.com/u/${name}/`;
}

// Make user text safe inside ILIKE patterns: % and _ are wildcards in SQL
export const escapeLike = (s) => s.replace(/[\\%_]/g, (c) => `\\${c}`);
