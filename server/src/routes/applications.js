// Online Admissions (My Website → Online Admissions).
// Public side (no login) at /api/apply: the school website's admission form, and a status check.
// ERP side at /api/applications: review, shortlist, reject, or accept (which creates the student record).
import { Router } from 'express';
import { db, tx } from '../db.js';
import { requirePerm, can } from '../perms.js';
import { rateLimit } from '../security.js';
import { validate, nextAdmissionNo, CLASSES, SECTIONS } from './students.js';
import { formFields, hiddenFields, validateCustom, saveCustom } from './formfields.js';

db.exec(`CREATE TABLE IF NOT EXISTS admission_applications (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  school_id   TEXT NOT NULL REFERENCES schools(school_id) ON DELETE CASCADE,
  ref_no      INTEGER NOT NULL,
  data        TEXT NOT NULL,              -- JSON: name, fatherName, gender, dob, className, guardianPhone, …
  custom      TEXT NOT NULL DEFAULT '{}', -- JSON: {fieldId: value} from Form Builder fields
  status      TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','shortlisted','accepted','rejected')),
  note        TEXT,                       -- shown to the family on the status check
  student_id  INTEGER REFERENCES students(id) ON DELETE SET NULL,
  reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (school_id, ref_no)
);
CREATE INDEX IF NOT EXISTS idx_applications_school ON admission_applications (school_id, status);`);

const DEFAULTS = { open: false, classes: [], message: '' };
export function onlineSettings(schoolId) {
  const row = db.prepare("SELECT value FROM school_settings WHERE school_id = ? AND key = 'online_admissions'").get(schoolId);
  try { return { ...DEFAULTS, ...(row ? JSON.parse(row.value) : {}) }; } catch { return DEFAULTS; }
}
const refLabel = (n) => `APP-${String(n).padStart(4, '0')}`;
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const pad = (n) => String(n).padStart(2, '0');
const localDate = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const digits = (v) => String(v || '').replace(/\D/g, '').slice(-10); // compare phones by their last 10 digits

const school = (id) => db.prepare("SELECT school_id, name FROM schools WHERE school_id = ? AND status = 'approved'").get(String(id || ''));

// ================= Public =================
export const publicApply = Router();

publicApply.get('/:schoolId', rateLimit({ windowMs: 60_000, max: 60 }), (req, res) => {
  const s = school(req.params.schoolId);
  if (!s) return res.status(404).json({ error: 'School not found.' });
  const cfg = onlineSettings(s.school_id);
  res.json({ schoolName: s.name, open: cfg.open, message: cfg.message,
    classes: cfg.classes.length ? CLASSES.filter((c) => cfg.classes.includes(c)) : CLASSES,
    hidden: hiddenFields(s.school_id), fields: cfg.open ? formFields(s.school_id) : [] });
});

// Submit. A hidden "website" field catches simple bots; 10 applications per hour per address.
publicApply.post('/:schoolId', rateLimit({ windowMs: 3600_000, max: 10 }), (req, res) => {
  const s = school(req.params.schoolId);
  if (!s) return res.status(404).json({ error: 'School not found.' });
  const cfg = onlineSettings(s.school_id);
  if (!cfg.open) return res.status(403).json({ error: 'Online admissions are closed at the moment. Please contact the school.' });
  if (req.body?.website) return res.status(201).json({ ref: 'APP-0000' }); // bot: pretend success
  const b = req.body || {};
  const { d, e } = validate({ ...b, admissionDate: localDate(), status: 'active', rollNo: '', admissionNo: '' });
  delete e.admissionNo; delete e.rollNo; delete e.status; delete e.admissionDate;
  if (cfg.classes.length && !cfg.classes.includes(d.class_name)) e.className = 'Admissions are not open for this class.';
  const custom = validateCustom(s.school_id, b.custom);
  Object.assign(e, custom.errors);
  if (Object.keys(e).length) return res.status(400).json({ error: 'Please fix the highlighted fields.', fields: e });
  // One open application per child (same name + date of birth + phone).
  const dup = db.prepare(`SELECT ref_no, data FROM admission_applications WHERE school_id = ? AND status IN ('pending','shortlisted')`).all(s.school_id)
    .find((a) => { const x = JSON.parse(a.data); return x.name.toLowerCase() === d.name.toLowerCase() && x.dob === d.dob && digits(x.guardianPhone) === digits(d.guardian_phone); });
  if (dup) return res.status(409).json({ error: `An application for this child is already being processed (${refLabel(dup.ref_no)}).` });
  const data = { name: d.name, fatherName: d.father_name, gender: d.gender, dob: d.dob, bform: d.bform, className: d.class_name,
    guardianPhone: d.guardian_phone, whatsapp: d.whatsapp, email: d.email, address: d.address, previousSchool: d.previous_school, bloodGroup: d.blood_group };
  const ref = tx(() => {
    const n = db.prepare('SELECT COALESCE(MAX(ref_no),0) + 1 AS n FROM admission_applications WHERE school_id = ?').get(s.school_id).n;
    db.prepare('INSERT INTO admission_applications (school_id, ref_no, data, custom) VALUES (?,?,?,?)')
      .run(s.school_id, n, JSON.stringify(data), JSON.stringify(Object.fromEntries([...custom.values].filter(([, v]) => v !== null))));
    return n;
  });
  res.status(201).json({ ref: refLabel(ref) });
});

// Status check: reference + guardian phone (so a reference number alone reveals nothing).
publicApply.post('/:schoolId/status', rateLimit({ windowMs: 15 * 60_000, max: 20 }), (req, res) => {
  const s = school(req.params.schoolId);
  if (!s) return res.status(404).json({ error: 'School not found.' });
  const m = /^APP-?(\d{1,6})$/i.exec(str(req.body?.ref, 20));
  const a = m && db.prepare('SELECT * FROM admission_applications WHERE school_id = ? AND ref_no = ?').get(s.school_id, Number(m[1]));
  const data = a && JSON.parse(a.data);
  if (!a || !digits(req.body?.phone) || digits(data.guardianPhone) !== digits(req.body.phone)) {
    return res.status(404).json({ error: 'No application found with this reference and phone number.' });
  }
  res.json({ ref: refLabel(a.ref_no), name: data.name, className: data.className, status: a.status, note: a.note, submittedOn: a.created_at.slice(0, 10) });
});

// ================= ERP =================
const r = Router();
r.use(requirePerm('website'));

const out = (a) => ({ id: a.id, ref: refLabel(a.ref_no), ...JSON.parse(a.data), custom: JSON.parse(a.custom || '{}'), status: a.status,
  note: a.note, studentId: a.student_id, reviewedBy: a.reviewer ?? null, reviewedAt: a.reviewed_at, createdAt: a.created_at });
const SELECT = 'SELECT a.*, u.name AS reviewer FROM admission_applications a LEFT JOIN users u ON u.id = a.reviewed_by';

r.get('/', (req, res) => {
  const where = ['a.school_id = ?']; const args = [req.user.schoolId];
  if (['pending', 'shortlisted', 'accepted', 'rejected'].includes(req.query.status)) { where.push('a.status = ?'); args.push(req.query.status); }
  const rows = db.prepare(`${SELECT} WHERE ${where.join(' AND ')} ORDER BY a.id DESC LIMIT 500`).all(...args).map(out);
  const counts = Object.fromEntries(db.prepare('SELECT status, COUNT(*) AS n FROM admission_applications WHERE school_id = ? GROUP BY status').all(req.user.schoolId).map((x) => [x.status, x.n]));
  res.json({ counts, settings: onlineSettings(req.user.schoolId), fields: formFields(req.user.schoolId), canAccept: can(req.user, 'students'), items: rows });
});

r.put('/settings', (req, res) => {
  const b = req.body || {};
  const cfg = { open: !!b.open, classes: (Array.isArray(b.classes) ? b.classes : []).filter((c) => CLASSES.includes(c)), message: str(b.message, 300) };
  db.prepare(`INSERT INTO school_settings (school_id, key, value) VALUES (?, 'online_admissions', ?)
              ON CONFLICT (school_id, key) DO UPDATE SET value = excluded.value`).run(req.user.schoolId, JSON.stringify(cfg));
  res.json(cfg);
});

const own = (req) => db.prepare(`${SELECT} WHERE a.id = ? AND a.school_id = ?`).get(Number(req.params.id), req.user.schoolId);

// Shortlist (e.g. called for test/interview) or reject: { status, note }
r.put('/:id', (req, res) => {
  const a = own(req);
  if (!a) return res.status(404).json({ error: 'Application not found.' });
  if (a.status === 'accepted') return res.status(400).json({ error: 'This application was already accepted.' });
  const status = ['pending', 'shortlisted', 'rejected'].includes(req.body?.status) ? req.body.status : null;
  if (!status) return res.status(400).json({ error: 'Invalid status.' });
  const note = str(req.body?.note, 300) || null;
  if (status === 'rejected' && !note) return res.status(400).json({ error: 'Give a reason (the family sees it when they check their status).' });
  db.prepare("UPDATE admission_applications SET status = ?, note = ?, reviewed_by = ?, reviewed_at = datetime('now') WHERE id = ?").run(status, note, req.user.uid, a.id);
  res.json(out(own(req)));
});

// Accept: creates the student. Body { className?, section?, admissionDate?, note? } (class can differ from the one applied for).
r.post('/:id/accept', (req, res) => {
  if (!can(req.user, 'students')) return res.status(403).json({ error: 'Accepting creates a student record, which needs access to Students.' });
  const a = own(req);
  if (!a) return res.status(404).json({ error: 'Application not found.' });
  if (a.status === 'accepted') return res.status(400).json({ error: 'Already accepted.' });
  if (a.status === 'rejected') return res.status(400).json({ error: 'This application was rejected. Move it back to pending first.' });
  const data = JSON.parse(a.data);
  const b = req.body || {};
  const { d, e } = validate({ ...data, className: b.className || data.className, section: b.section || '', admissionDate: b.admissionDate || localDate(),
    status: 'active', admissionNo: '', rollNo: '' });
  delete e.admissionNo;
  if (b.section && !SECTIONS.includes(b.section)) e.section = 'Invalid section.';
  if (Object.keys(e).length) return res.status(400).json({ error: `Please check: ${Object.entries(e).map(([k, v]) => `${k} — ${v}`).join('; ')}`, fields: e });
  const custom = validateCustom(req.user.schoolId, JSON.parse(a.custom || '{}'));
  const studentId = tx(() => {
    const admissionNo = nextAdmissionNo(req.user.schoolId);
    const id = Number(db.prepare(`INSERT INTO students (school_id, admission_no, roll_no, name, father_name, gender, dob, bform, class_name, section,
        admission_date, guardian_phone, whatsapp, email, address, previous_school, blood_group, status) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?, 'active')`)
      .run(req.user.schoolId, admissionNo, null, d.name, d.father_name, d.gender, d.dob, d.bform, d.class_name, d.section, d.admission_date,
        d.guardian_phone, d.whatsapp, d.email, d.address, d.previous_school, d.blood_group).lastInsertRowid);
    saveCustom(id, new Map([...custom.values].filter(([, v]) => v !== null))); // required-field errors are ignored here: the family can't fix them now
    db.prepare("UPDATE admission_applications SET status = 'accepted', student_id = ?, note = ?, reviewed_by = ?, reviewed_at = datetime('now') WHERE id = ?")
      .run(id, str(b.note, 300) || null, req.user.uid, a.id);
    return id;
  });
  res.json({ ...out(own(req)), studentId });
});

export default r;
