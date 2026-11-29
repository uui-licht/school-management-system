import { scryptSync, randomBytes, timingSafeEqual } from 'node:crypto';
import jwt from 'jsonwebtoken';

const SECRET = process.env.JWT_SECRET;
if (!SECRET || SECRET.length < 32) {
  throw new Error('JWT_SECRET must be set (32+ chars). Copy .env.example to .env.');
}
const COOKIE = 'sid';
const MAX_AGE_MS = 7 * 24 * 3600 * 1000;

// ---- passwords (scrypt, per-user salt) ----
export function hashPassword(pw) {
  const salt = randomBytes(16);
  const hash = scryptSync(pw, salt, 64);
  return `scrypt$${salt.toString('base64')}$${hash.toString('base64')}`;
}
export function verifyPassword(pw, stored) {
  const [, s, h] = String(stored).split('$');
  if (!s || !h) return false;
  const expected = Buffer.from(h, 'base64');
  const actual = scryptSync(pw, Buffer.from(s, 'base64'), expected.length);
  return timingSafeEqual(actual, expected);
}
// Used when the email is unknown, so response time doesn't reveal which emails exist.
const DUMMY = hashPassword(randomBytes(12).toString('hex'));
export const burnPasswordCheck = (pw) => verifyPassword(pw, DUMMY);

// ---- sessions (signed JWT in an httpOnly cookie) ----
export function setSession(res, payload) {
  const token = jwt.sign(payload, SECRET, { expiresIn: Math.floor(MAX_AGE_MS / 1000) });
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: MAX_AGE_MS,
    path: '/',
  });
}
export function clearSession(res) {
  res.clearCookie(COOKIE, { path: '/' });
}
export function readSession(req) {
  const t = req.cookies?.[COOKIE];
  if (!t) return null;
  try { return jwt.verify(t, SECRET); } catch { return null; }
}

export function requireUser(req, res, next) {
  const s = readSession(req);
  if (!s || s.kind !== 'user') return res.status(401).json({ error: 'Not signed in.' });
  req.user = s;
  next();
}
export function requireAdmin(req, res, next) {
  const s = readSession(req);
  if (!s || s.kind !== 'admin') return res.status(401).json({ error: 'Admin sign-in required.' });
  req.admin = s;
  next();
}

// ---- simple in-memory rate limiter (per IP + key) ----
const hits = new Map();
let limiterSeq = 0;
export function rateLimit({ windowMs, max, key = () => '' }) {
  const ns = ++limiterSeq; // each limiter counts separately
  return (req, res, next) => {
    const k = `${ns}|${req.ip}|${key(req)}`;
    const now = Date.now();
    const arr = (hits.get(k) || []).filter((t) => now - t < windowMs);
    if (arr.length >= max) {
      res.set('Retry-After', String(Math.ceil(windowMs / 1000)));
      return res.status(429).json({ error: 'Too many attempts. Please wait and try again.' });
    }
    arr.push(now);
    hits.set(k, arr);
    next();
  };
}
setInterval(() => {
  const now = Date.now();
  for (const [k, arr] of hits) if (!arr.some((t) => now - t < 3600_000)) hits.delete(k);
}, 600_000).unref();
