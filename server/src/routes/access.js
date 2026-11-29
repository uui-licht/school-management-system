// Staff App Logins, Teacher App Logins and Staff Access (permissions). Principal only.
import { Router } from 'express';
import { db } from '../db.js';
import { hashPassword } from '../security.js';
import { randomInt } from 'node:crypto';
import { requirePerm, PERMISSIONS, cleanPerms, normPhone, SQL_GUARDIAN } from '../perms.js';
import { tx } from '../db.js';

const r = Router();
r.use(requirePerm(null)); // principal only

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Sensible starting access per role (the principal can change it).
const DEFAULTS = { teacher: ['attendance', 'students', 'homework'], staff: [] };

const out = (u) => {
  let perms = [];
  try { perms = cleanPerms(JSON.parse(u.permissions)); } catch { /* ignore */ }
  return { id: u.id, staffId: u.staff_id, name: u.name, email: u.email, role: u.role, active: !!u.active, permissions: perms,
    lastLogin: u.last_login, staffNo: u.staff_no, designation: u.designation, staffType: u.type, staffStatus: u.staff_status };
};

r.get('/permissions', (req, res) => res.json(Object.entries(PERMISSIONS).map(([key, label]) => ({ key, label }))));

// Every active staff member, with their login if they have one.
r.get('/users', (req, res) => {
  const type = ['teacher', 'other'].includes(req.query.type) ? req.query.type : null;
  const rows = db.prepare(`SELECT s.id AS sid, s.name AS s_name, s.staff_no, s.designation, s.type, s.status AS staff_status, s.email AS s_email,
                                  u.id, u.staff_id, u.name, u.email, u.role, u.active, u.permissions, u.last_login
                           FROM staff s LEFT JOIN users u ON u.staff_id = s.id AND u.school_id = s.school_id
                           WHERE s.school_id = ? ${type ? 'AND s.type = ?' : ''} AND (s.status = 'active' OR u.id IS NOT NULL)
                           ORDER BY s.type DESC, s.name`).all(...[req.user.schoolId, ...(type ? [type] : [])]);
  res.json(rows.map((x) => ({
    staffId: x.sid, staffName: x.s_name, staffNo: x.staff_no, designation: x.designation, staffType: x.type, staffStatus: x.staff_status,
    suggestedEmail: x.s_email, login: x.id ? out({ ...x, staff_no: x.staff_no }) : null,
  })));
});

// Create a login for a staff member: { staffId, email, password, permissions? }
r.post('/users', (req, res) => {
  const staffId = Number(req.body?.staffId);
  const email = String(req.body?.email || '').trim().toLowerCase().slice(0, 160);
  const password = String(req.body?.password || '');
  const s = db.prepare("SELECT * FROM staff WHERE id = ? AND school_id = ? AND status = 'active'").get(staffId, req.user.schoolId);
  if (!s) return res.status(404).json({ error: 'Active staff member not found.' });
  if (db.prepare('SELECT 1 FROM users WHERE staff_id = ?').get(s.id)) return res.status(409).json({ error: `${s.name} already has a login.` });
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Enter a valid email.', fields: { email: 'Enter a valid email.' } });
  if (db.prepare('SELECT 1 FROM users WHERE school_id = ? AND email = ?').get(req.user.schoolId, email)) {
    return res.status(409).json({ error: 'This email is already used by another login in your school.', fields: { email: 'Already used.' } });
  }
  if (password.length < 8 || password.length > 128) return res.status(400).json({ error: 'Password must be at least 8 characters.', fields: { password: 'At least 8 characters.' } });
  const role = s.type === 'teacher' ? 'teacher' : 'staff';
  const perms = req.body?.permissions !== undefined ? cleanPerms(req.body.permissions) : DEFAULTS[role];
  const info = db.prepare('INSERT INTO users (school_id, role, name, email, password_hash, staff_id, permissions) VALUES (?,?,?,?,?,?,?)')
    .run(req.user.schoolId, role, s.name, email, hashPassword(password), s.id, JSON.stringify(perms));
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(info.lastInsertRowid));
  res.status(201).json(out(u));
});

// Update a staff login: { permissions?, active?, password?, email? }
r.put('/users/:id', (req, res) => {
  const u = db.prepare("SELECT * FROM users WHERE id = ? AND school_id = ? AND role <> 'principal'").get(Number(req.params.id), req.user.schoolId);
  if (!u) return res.status(404).json({ error: 'Login not found.' });
  const b = req.body || {};
  if (b.permissions !== undefined) db.prepare('UPDATE users SET permissions = ? WHERE id = ?').run(JSON.stringify(cleanPerms(b.permissions)), u.id);
  if (b.active !== undefined) db.prepare('UPDATE users SET active = ? WHERE id = ?').run(b.active ? 1 : 0, u.id);
  if (b.email !== undefined) {
    const email = String(b.email).trim().toLowerCase().slice(0, 160);
    if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Enter a valid email.' });
    if (db.prepare('SELECT 1 FROM users WHERE school_id = ? AND email = ? AND id <> ?').get(req.user.schoolId, email, u.id)) {
      return res.status(409).json({ error: 'This email is already used by another login in your school.' });
    }
    db.prepare('UPDATE users SET email = ? WHERE id = ?').run(email, u.id);
  }
  if (b.password !== undefined) {
    const pw = String(b.password);
    if (pw.length < 8 || pw.length > 128) return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(pw), u.id);
  }
  res.json(out(db.prepare('SELECT * FROM users WHERE id = ?').get(u.id)));
});

// ======================= Student & parent logins =======================
// Readable temporary password (no 0/O, 1/l/I).
const PW_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
const tempPassword = () => Array.from({ length: 8 }, () => PW_CHARS[randomInt(PW_CHARS.length)]).join('');
const loginOut = (u) => (u ? { id: u.id, loginId: u.role === 'parent' ? u.parent_phone : u.email, active: !!u.active, lastLogin: u.last_login } : null);

// Students (active) with their login, optionally filtered by class/section.
r.get('/students', (req, res) => {
  const args = [req.user.schoolId];
  let where = "s.school_id = ? AND s.status = 'active'";
  if (req.query.className) { where += ' AND s.class_name = ?'; args.push(String(req.query.className)); }
  if (req.query.section) { where += ' AND s.section = ?'; args.push(String(req.query.section)); }
  const rows = db.prepare(`SELECT s.id, s.name, s.admission_no, s.roll_no, s.class_name, s.section, u.id AS uid, u.email, u.active, u.last_login, u.role
                           FROM students s LEFT JOIN users u ON u.student_id = s.id
                           WHERE ${where} ORDER BY s.class_name, s.section, s.name`).all(...args);
  res.json(rows.map((x) => ({ studentId: x.id, name: x.name, admissionNo: x.admission_no, rollNo: x.roll_no, className: x.class_name, section: x.section,
    login: x.uid ? loginOut({ id: x.uid, email: x.email, active: x.active, last_login: x.last_login, role: 'student' }) : null })));
});

// Create logins for several students at once: { studentIds: [] }. Sign-in ID = admission no.
// Returns each new temporary password ONCE (for printing slips).
r.post('/students', (req, res) => {
  const ids = Array.isArray(req.body?.studentIds) ? [...new Set(req.body.studentIds.map(Number).filter(Number.isInteger))] : [];
  if (!ids.length || ids.length > 500) return res.status(400).json({ error: 'Select between 1 and 500 students.' });
  const created = tx(() => {
    const out = [];
    const ins = db.prepare("INSERT INTO users (school_id, role, name, email, password_hash, student_id, permissions) VALUES (?, 'student', ?, ?, ?, ?, '[]')");
    for (const id of ids) {
      const s = db.prepare("SELECT * FROM students WHERE id = ? AND school_id = ? AND status = 'active'").get(id, req.user.schoolId);
      if (!s || db.prepare('SELECT 1 FROM users WHERE student_id = ?').get(s.id)) continue;
      const loginId = s.admission_no.toLowerCase();
      if (db.prepare('SELECT 1 FROM users WHERE school_id = ? AND email = ?').get(req.user.schoolId, loginId)) continue;
      const password = tempPassword();
      ins.run(req.user.schoolId, s.name, loginId, hashPassword(password), s.id);
      out.push({ studentId: s.id, name: s.name, admissionNo: s.admission_no, className: s.class_name, section: s.section, loginId: s.admission_no, password });
    }
    return out;
  });
  res.status(201).json({ created });
});

// Parents = distinct guardian phones of active students, with their children and login.
r.get('/parents', (req, res) => {
  const kids = db.prepare(`SELECT s.id, s.name, s.father_name, s.class_name, s.section, s.guardian_phone, ${SQL_GUARDIAN} AS phone
                           FROM students s WHERE s.school_id = ? AND s.status = 'active' ORDER BY s.father_name, s.name`).all(req.user.schoolId);
  const logins = new Map(db.prepare("SELECT * FROM users WHERE school_id = ? AND role = 'parent'").all(req.user.schoolId).map((u) => [u.parent_phone, u]));
  const groups = new Map();
  for (const k of kids) {
    const phone = normPhone(k.phone);
    if (!phone) continue;
    if (!groups.has(phone)) groups.set(phone, { phone, displayPhone: k.guardian_phone, parentName: k.father_name, children: [] });
    groups.get(phone).children.push({ id: k.id, name: k.name, className: k.class_name, section: k.section });
  }
  res.json([...groups.values()].map((g) => ({ ...g, login: loginOut(logins.get(g.phone)) })));
});

// Create a parent login: { phone }. Sign-in ID = the phone number.
r.post('/parents', (req, res) => {
  const phone = normPhone(req.body?.phone);
  if (!phone) return res.status(400).json({ error: 'Enter a valid phone number.' });
  const child = db.prepare(`SELECT s.father_name FROM students s WHERE s.school_id = ? AND s.status = 'active' AND ${SQL_GUARDIAN} = ?`).get(req.user.schoolId, phone);
  if (!child) return res.status(404).json({ error: 'No active student has this guardian phone.' });
  if (db.prepare("SELECT 1 FROM users WHERE school_id = ? AND parent_phone = ?").get(req.user.schoolId, phone)) return res.status(409).json({ error: 'This parent already has a login.' });
  const password = tempPassword();
  const info = db.prepare("INSERT INTO users (school_id, role, name, email, password_hash, parent_phone, permissions) VALUES (?, 'parent', ?, ?, ?, ?, '[]')")
    .run(req.user.schoolId, child.father_name, `parent${phone}`, hashPassword(password), phone);
  res.status(201).json({ id: Number(info.lastInsertRowid), loginId: phone, password, name: child.father_name });
});

// Reset a student/parent password to a new generated one (returned once).
r.post('/users/:id/reset', (req, res) => {
  const u = db.prepare("SELECT * FROM users WHERE id = ? AND school_id = ? AND role IN ('student','parent')").get(Number(req.params.id), req.user.schoolId);
  if (!u) return res.status(404).json({ error: 'Login not found.' });
  const password = tempPassword();
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(password), u.id);
  res.json({ loginId: u.role === 'parent' ? u.parent_phone : u.email.toUpperCase(), password });
});

export default r;
