// The school, first-run setup, sign-in, sign-out, current user. (Single-school installation: see school.js.)
import { Router } from 'express';
import { writeFileSync } from 'node:fs';
import { randomInt, timingSafeEqual } from 'node:crypto';
import { join, resolve } from 'node:path';
import { db, tx } from '../db.js';
import { validateRegistration } from '../validation.js';
import { theSchool } from '../school.js';
import { currentUser, cleanPerms, PERMISSIONS, normPhone } from '../perms.js';
import {
  hashPassword, verifyPassword, burnPasswordCheck, setSession, clearSession, readSession, rateLimit,
} from '../security.js';

const r = Router();
const UPLOADS = resolve(process.env.UPLOAD_DIR || 'uploads');

const publicSchool = (s) => s && ({ schoolId: s.school_id, schoolName: s.name, subdomain: s.subdomain, status: s.status, logo: s.logo_path ? `/uploads/${s.logo_path}` : null });

// The school this installation serves (sign-in page, website). setupNeeded = first run, no school yet.
r.get('/school', rateLimit({ windowMs: 60_000, max: 60 }), (req, res) => {
  const s = theSchool();
  res.json({ setupNeeded: !s, school: s ? publicSchool(s) : null });
});

// First-run setup: create the school and the principal's login. Works once, only while no school exists,
// and only with the SETUP_CODE from server/.env (so nobody else can claim a freshly installed server).
r.post('/setup', rateLimit({ windowMs: 15 * 60_000, max: 10 }), (req, res) => {
  if (theSchool()) return res.status(409).json({ error: 'This ERP is already set up.' });
  const code = String(process.env.SETUP_CODE || '');
  if (code.length < 8) return res.status(503).json({ error: 'Setup is locked: set SETUP_CODE (8+ characters) in server/.env and restart the server.' });
  const given = String(req.body?.setupCode || '');
  if (given.length !== code.length || !timingSafeEqual(Buffer.from(given), Buffer.from(code))) {
    return res.status(403).json({ error: 'Wrong setup code.', fields: { setupCode: 'Wrong setup code.' } });
  }
  // Same checks as the old registration form; School ID and web address are generated, not typed.
  const schoolId = `S-${String(randomInt(10_000_000, 100_000_000))}`;
  const { data: d, logo, errors } = validateRegistration({ ...req.body, schoolId, subdomain: 'school' });
  if (!req.body?.logo) delete errors.logo; // logo is optional at setup (can be added in Design Center)
  if (Object.keys(errors).length) return res.status(400).json({ error: 'Please fix the highlighted fields.', fields: errors });
  const logoFile = logo ? `${schoolId}.${logo.ext}` : null;
  tx(() => {
    db.prepare(`INSERT INTO schools (school_id,name,subdomain,contact_name,country,state,city,address,email,mobile,whatsapp,logo_path,status)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?, 'approved')`)
      .run(schoolId, d.schoolName, 'school', d.contactName, d.country, d.state, d.city, d.address, d.email, d.mobile, d.whatsapp, logoFile);
    db.prepare("INSERT INTO users (school_id, role, name, email, password_hash) VALUES (?, 'principal', ?, ?, ?)")
      .run(schoolId, d.contactName, d.email, hashPassword(d.password));
  });
  if (logo) writeFileSync(join(UPLOADS, logoFile), logo.buf);
  res.status(201).json({ ok: true, school: publicSchool(db.prepare('SELECT * FROM schools WHERE school_id = ?').get(schoolId)) });
});

// Sign in with email / admission no / parent phone + password.
r.post('/auth/login',
  rateLimit({ windowMs: 15 * 60_000, max: 10, key: (q) => String(q.body?.email || '').trim().toLowerCase().slice(0, 160) }),
  (req, res) => {
    const school = theSchool();
    if (!school) return res.status(409).json({ error: 'This ERP is not set up yet.', setupNeeded: true });
    const schoolId = school.school_id;
    // "email" is the sign-in ID: staff email, a student's admission no, or a parent's phone number.
    const loginId = String(req.body?.email || '').trim().toLowerCase().slice(0, 160);
    const password = String(req.body?.password || '');
    const fail = () => res.status(401).json({ error: 'Incorrect sign-in ID or password.' });


    let u = db.prepare('SELECT * FROM users WHERE school_id = ? AND email = ? AND active = 1').get(schoolId, loginId);
    if (!u && /^[\d\s+()-]{9,20}$/.test(loginId)) {
      const phone = normPhone(loginId);
      if (phone) u = db.prepare("SELECT * FROM users WHERE school_id = ? AND parent_phone = ? AND role = 'parent' AND active = 1").get(schoolId, phone);
    }
    if (!u) { burnPasswordCheck(password); return fail(); }
    if (!verifyPassword(password, u.password_hash)) return fail();
    const disabled = () => res.status(403).json({ error: 'This login is disabled. Please contact the school.' });
    if (['teacher', 'staff'].includes(u.role) && db.prepare('SELECT status FROM staff WHERE id = ?').get(u.staff_id)?.status !== 'active') return disabled();
    if (u.role === 'student' && db.prepare('SELECT status FROM students WHERE id = ?').get(u.student_id)?.status !== 'active') return disabled();

    db.prepare("UPDATE users SET last_login = datetime('now') WHERE id = ?").run(u.id);
    setSession(res, { kind: 'user', uid: u.id, schoolId, role: u.role });
    res.json({ user: userOut(u), school: publicSchool(school) });
  });

const userOut = (u) => {
  let perms = [];
  try { perms = cleanPerms(JSON.parse(u.permissions ?? '[]')); } catch { /* ignore */ }
  if (['student', 'parent'].includes(u.role)) perms = [];
  return { name: u.name, role: u.role, email: u.email, permissions: u.role === 'principal' ? Object.keys(PERMISSIONS) : perms };
};

r.post('/auth/logout', (req, res) => {
  clearSession(res);
  res.json({ ok: true });
});

// Current signed-in user (used on every page load).
r.get('/auth/me', (req, res) => {
  const me = currentUser(req); // checks active user, approved school, staff not "left"
  if (!me) {
    clearSession(res);
    return res.status(401).json({ error: 'Session no longer valid.' });
  }
  const school = db.prepare('SELECT * FROM schools WHERE school_id = ?').get(me.schoolId);
  res.json({
    user: { name: me.name, role: me.role, email: me.email, permissions: me.role === 'principal' ? Object.keys(PERMISSIONS) : me.perms },
    school: publicSchool(school),
  });
});

// Signed-in user changes their own password.
r.post('/auth/password', rateLimit({ windowMs: 15 * 60_000, max: 10 }), (req, res) => {
  const me = currentUser(req);
  if (!me) return res.status(401).json({ error: 'Not signed in.' });
  const current = String(req.body?.current || '');
  const next = String(req.body?.next || '');
  const u = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(me.uid);
  if (!verifyPassword(current, u.password_hash)) return res.status(400).json({ error: 'Current password is incorrect.' });
  if (next.length < 8 || next.length > 128) return res.status(400).json({ error: 'New password must be at least 8 characters.' });
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(next), me.uid);
  res.json({ ok: true });
});

export default r;
