// Notices & Communication (ERP side): notices with audiences, read tracking, complaints inbox, dashboard summary.
import { Router } from 'express';
import { db } from '../db.js';
import { currentUser, can } from '../perms.js';
import { CLASSES } from './students.js';

const r = Router();
const pad = (n) => String(n).padStart(2, '0');
export const localDate = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const str = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
export const CATEGORIES = ['notice', 'event', 'holiday', 'exam', 'fee'];
const ROLES = ['students', 'parents', 'staff'];

// Any signed-in staff member can read notices meant for staff; managing needs "communication".
r.use((req, res, next) => {
  const u = currentUser(req);
  if (!u) return res.status(401).json({ error: 'Not signed in.' });
  if (['student', 'parent'].includes(u.role)) return res.status(403).json({ error: 'Not allowed.' });
  req.user = u;
  const open = req.method === 'GET' && (req.path === '/my-notices' || req.path === '/summary');
  if (!open && !can(u, 'communication')) return res.status(403).json({ error: "You don't have access to this section." });
  next();
});

export const parseAudience = (a) => { try { const x = JSON.parse(a); return { roles: x.roles || [], classes: x.classes || [] }; } catch { return { roles: [], classes: [] }; } };
export const isActive = (n, today = localDate()) => n.publish_on <= today && (!n.expires_on || n.expires_on >= today);
export const noticeOut = (n) => ({
  id: n.id, title: n.title, body: n.body, category: n.category, audience: parseAudience(n.audience), publishOn: n.publish_on,
  expiresOn: n.expires_on, eventDate: n.event_date, pinned: !!n.pinned, createdAt: n.created_at, active: isActive(n),
});

// How many people a notice reaches, and how many have opened it (portal users only; staff read on screen).
function reach(schoolId, n) {
  const a = parseAudience(n.audience);
  const classFilter = a.classes.length ? `AND s.class_name IN (${a.classes.map(() => '?').join(',')})` : '';
  let total = 0;
  if (a.roles.includes('students')) {
    total += db.prepare(`SELECT COUNT(*) AS n FROM users u JOIN students s ON s.id = u.student_id WHERE u.school_id = ? AND u.role = 'student' AND u.active = 1 AND s.status = 'active' ${classFilter}`)
      .get(schoolId, ...a.classes).n;
  }
  if (a.roles.includes('parents')) {
    total += db.prepare(`SELECT COUNT(DISTINCT u.id) AS n FROM users u JOIN students s ON s.school_id = u.school_id AND REPLACE(REPLACE(s.guardian_phone,' ',''),'-','') = u.parent_phone
                         WHERE u.school_id = ? AND u.role = 'parent' AND u.active = 1 AND s.status = 'active' ${classFilter}`).get(schoolId, ...a.classes).n;
  }
  const read = db.prepare("SELECT COUNT(*) AS n FROM notice_reads nr JOIN users u ON u.id = nr.user_id WHERE nr.notice_id = ? AND u.role IN ('student','parent')").get(n.id).n;
  return { appUsers: total, read };
}

function readNotice(b) {
  const audience = {
    roles: (Array.isArray(b?.audience?.roles) ? b.audience.roles : []).filter((x) => ROLES.includes(x)),
    classes: (Array.isArray(b?.audience?.classes) ? b.audience.classes : []).filter((x) => CLASSES.includes(x)),
  };
  const d = {
    title: str(b?.title, 120), body: str(b?.body, 3000), category: CATEGORIES.includes(b?.category) ? b.category : 'notice',
    publishOn: str(b?.publishOn, 10) || localDate(), expiresOn: str(b?.expiresOn, 10) || null, eventDate: str(b?.eventDate, 10) || null,
    pinned: !!b?.pinned, audience,
  };
  if (!d.title) return { error: 'Enter a title.' };
  if (!d.body) return { error: 'Write the notice.' };
  if (!audience.roles.length) return { error: 'Choose who should see it (students, parents and/or staff).' };
  if (!isDate(d.publishOn)) return { error: 'Invalid publish date.' };
  if (d.expiresOn && (!isDate(d.expiresOn) || d.expiresOn < d.publishOn)) return { error: 'The expiry date must be on or after the publish date.' };
  if (d.eventDate && !isDate(d.eventDate)) return { error: 'Invalid event date.' };
  return { d };
}

// ================= Notices =================
r.get('/notices', (req, res) => {
  const rows = db.prepare('SELECT * FROM notices WHERE school_id = ? ORDER BY pinned DESC, publish_on DESC, id DESC').all(req.user.schoolId);
  res.json(rows.map((n) => ({ ...noticeOut(n), ...reach(req.user.schoolId, n) })));
});

r.post('/notices', (req, res) => {
  const { d, error } = readNotice(req.body);
  if (error) return res.status(400).json({ error });
  const info = db.prepare(`INSERT INTO notices (school_id, title, body, category, audience, publish_on, expires_on, event_date, pinned, created_by)
                           VALUES (?,?,?,?,?,?,?,?,?,?)`)
    .run(req.user.schoolId, d.title, d.body, d.category, JSON.stringify(d.audience), d.publishOn, d.expiresOn, d.eventDate, d.pinned ? 1 : 0, req.user.uid);
  const n = db.prepare('SELECT * FROM notices WHERE id = ?').get(Number(info.lastInsertRowid));
  res.status(201).json({ ...noticeOut(n), ...reach(req.user.schoolId, n) });
});

r.put('/notices/:id', (req, res) => {
  const n = db.prepare('SELECT * FROM notices WHERE id = ? AND school_id = ?').get(Number(req.params.id), req.user.schoolId);
  if (!n) return res.status(404).json({ error: 'Notice not found.' });
  const { d, error } = readNotice(req.body);
  if (error) return res.status(400).json({ error });
  db.prepare('UPDATE notices SET title=?, body=?, category=?, audience=?, publish_on=?, expires_on=?, event_date=?, pinned=? WHERE id=?')
    .run(d.title, d.body, d.category, JSON.stringify(d.audience), d.publishOn, d.expiresOn, d.eventDate, d.pinned ? 1 : 0, n.id);
  const u = db.prepare('SELECT * FROM notices WHERE id = ?').get(n.id);
  res.json({ ...noticeOut(u), ...reach(req.user.schoolId, u) });
});

r.delete('/notices/:id', (req, res) => {
  const n = db.prepare('SELECT * FROM notices WHERE id = ? AND school_id = ?').get(Number(req.params.id), req.user.schoolId);
  if (!n) return res.status(404).json({ error: 'Notice not found.' });
  db.prepare('DELETE FROM notices WHERE id = ?').run(n.id);
  res.json({ ok: true });
});

// Notices addressed to staff (any signed-in staff member).
r.get('/my-notices', (req, res) => {
  const rows = db.prepare('SELECT * FROM notices WHERE school_id = ? ORDER BY pinned DESC, publish_on DESC, id DESC LIMIT 100').all(req.user.schoolId)
    .filter((n) => isActive(n) && parseAudience(n.audience).roles.includes('staff'));
  res.json(rows.map(noticeOut));
});

// ================= Complaints =================
const complaintOut = (c) => ({
  id: c.id, category: c.category, subject: c.subject, message: c.message, status: c.status, response: c.response,
  createdAt: c.created_at, updatedAt: c.updated_at,
  ...(c.s_name !== undefined && { student: { id: c.student_id, name: c.s_name, className: c.s_class, section: c.s_section, admissionNo: c.s_adm },
    raisedBy: c.u_role ? { role: c.u_role, name: c.u_name } : null }),
});
const C_JOIN = `SELECT c.*, s.name AS s_name, s.class_name AS s_class, s.section AS s_section, s.admission_no AS s_adm, u.role AS u_role, u.name AS u_name
                FROM complaints c JOIN students s ON s.id = c.student_id LEFT JOIN users u ON u.id = c.user_id`;

r.get('/complaints', (req, res) => {
  const st = ['open', 'in_progress', 'closed'].includes(req.query.status) ? req.query.status : null;
  const rows = db.prepare(`${C_JOIN} WHERE c.school_id = ? ${st ? 'AND c.status = ?' : ''} ORDER BY CASE c.status WHEN 'open' THEN 0 WHEN 'in_progress' THEN 1 ELSE 2 END, c.id DESC`)
    .all(...[req.user.schoolId, ...(st ? [st] : [])]);
  res.json(rows.map(complaintOut));
});

r.put('/complaints/:id', (req, res) => {
  const c = db.prepare('SELECT * FROM complaints WHERE id = ? AND school_id = ?').get(Number(req.params.id), req.user.schoolId);
  if (!c) return res.status(404).json({ error: 'Complaint not found.' });
  const status = ['open', 'in_progress', 'closed'].includes(req.body?.status) ? req.body.status : c.status;
  const response = req.body?.response !== undefined ? str(req.body.response, 2000) || null : c.response;
  if (status === 'closed' && !response) return res.status(400).json({ error: 'Write a reply before closing the complaint.' });
  db.prepare("UPDATE complaints SET status = ?, response = ?, responded_by = ?, updated_at = datetime('now') WHERE id = ?").run(status, response, req.user.uid, c.id);
  res.json(complaintOut(db.prepare(`${C_JOIN} WHERE c.id = ?`).get(c.id)));
});

// ================= Dashboard summary =================
r.get('/summary', (req, res) => {
  const s = req.user.schoolId;
  const today = localDate();
  const notices = db.prepare('SELECT * FROM notices WHERE school_id = ? ORDER BY publish_on DESC, id DESC LIMIT 50').all(s).filter((n) => isActive(n, today));
  const events = db.prepare("SELECT * FROM notices WHERE school_id = ? AND category IN ('event','holiday','exam') AND COALESCE(event_date, publish_on) >= ? ORDER BY COALESCE(event_date, publish_on) LIMIT 5")
    .all(s, today).filter((n) => !n.expires_on || n.expires_on >= today);
  const count = (st) => db.prepare('SELECT COUNT(*) AS n FROM complaints WHERE school_id = ? AND status = ?').get(s, st).n;

  // Birthdays in the next 7 days (staff and students), by month-day.
  const upcoming = new Map();
  for (let i = 0; i < 7; i++) {
    const d = new Date(); d.setDate(d.getDate() + i);
    upcoming.set(`${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, i);
  }
  const people = [
    ...db.prepare("SELECT name, dob, designation AS info, 'staff' AS kind FROM staff WHERE school_id = ? AND status = 'active' AND dob IS NOT NULL").all(s),
    ...db.prepare("SELECT name, dob, class_name || CASE WHEN section IS NOT NULL THEN ' – ' || section ELSE '' END AS info, 'student' AS kind FROM students WHERE school_id = ? AND status = 'active'").all(s),
  ];
  const birthdays = people
    .filter((p) => upcoming.has(p.dob.slice(5)))
    .map((p) => ({ name: p.name, info: p.info, kind: p.kind, inDays: upcoming.get(p.dob.slice(5)), turning: new Date().getFullYear() - Number(p.dob.slice(0, 4)) }))
    .sort((a, b) => a.inDays - b.inDays || a.name.localeCompare(b.name));

  res.json({
    alerts: notices.slice(0, 5).map(noticeOut),
    events: events.map(noticeOut),
    complaints: { open: count('open') + count('in_progress'), closed: count('closed') },
    birthdays: birthdays.slice(0, 8),
  });
});

export default r;
