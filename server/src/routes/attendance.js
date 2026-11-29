// Attendance module (students): Manual Entry, QR/Barcode Scanner, Attendance Register, daily summary.
import { Router } from 'express';
import { db, tx } from '../db.js';
import { requirePerm } from '../perms.js';
import { CLASSES, SECTIONS } from './students.js';
import { onLeave } from './leaves.js';

const r = Router();
r.use(requirePerm('attendance'));

const STATUSES = ['present', 'absent', 'late', 'leave'];
const pad = (n) => String(n).padStart(2, '0');
const localDate = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const isMonth = (v) => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);

function classStudents(schoolId, className, section) {
  const args = [schoolId, className];
  let sql = "SELECT id, admission_no, roll_no, name, father_name, gender, section, photo_file, updated_at FROM students WHERE school_id = ? AND status = 'active' AND class_name = ?";
  if (section) { sql += ' AND section = ?'; args.push(section); }
  sql += " ORDER BY CASE WHEN roll_no GLOB '[0-9]*' THEN CAST(roll_no AS INTEGER) ELSE 1e9 END, name";
  return db.prepare(sql).all(...args);
}
const sOut = (s) => ({ id: s.id, admissionNo: s.admission_no, rollNo: s.roll_no, name: s.name, fatherName: s.father_name,
  gender: s.gender, section: s.section, hasPhoto: !!s.photo_file, photoVersion: s.updated_at });

// ---- Manual Entry: load a class for a date ----
r.get('/class', (req, res) => {
  const { className, section, date } = req.query;
  if (!CLASSES.includes(className)) return res.status(400).json({ error: 'Select a class.' });
  if (section && !SECTIONS.includes(section)) return res.status(400).json({ error: 'Invalid section.' });
  if (!isDate(date)) return res.status(400).json({ error: 'Select a date.' });
  const students = classStudents(req.user.schoolId, className, section);
  const marks = new Map(db.prepare('SELECT student_id, status, method FROM student_attendance WHERE school_id = ? AND date = ?')
    .all(req.user.schoolId, date).map((m) => [m.student_id, m]));
  res.json({
    date, className, section: section || null,
    saved: students.some((s) => marks.has(s.id)),
    // onLeave: approved leave request covering this date (Manual Entry pre-selects "Leave" for unmarked students).
    students: (() => { const away = onLeave(req.user.schoolId, date); return students.map((s) => ({ ...sOut(s), status: marks.get(s.id)?.status ?? null,
      method: marks.get(s.id)?.method ?? null, onLeave: away.has(s.id) })); })(),
  });
});

// ---- Manual Entry: save ----  body { date, records: [{studentId, status}] }
r.put('/class', (req, res) => {
  const date = req.body?.date;
  const records = Array.isArray(req.body?.records) ? req.body.records : [];
  if (!isDate(date)) return res.status(400).json({ error: 'Select a date.' });
  if (date > localDate()) return res.status(400).json({ error: 'Attendance cannot be marked for a future date.' });
  if (!records.length || records.length > 1000) return res.status(400).json({ error: 'Nothing to save.' });
  for (const x of records) {
    if (!Number.isInteger(x?.studentId) || !STATUSES.includes(x?.status)) return res.status(400).json({ error: 'Invalid attendance data.' });
  }
  const own = new Set(db.prepare("SELECT id FROM students WHERE school_id = ? AND status = 'active'").all(req.user.schoolId).map((s) => s.id));
  if (records.some((x) => !own.has(x.studentId))) return res.status(400).json({ error: 'Unknown student in the list.' });

  const saved = tx(() => {
    const up = db.prepare(`INSERT INTO student_attendance (school_id, student_id, date, status, method, marked_by) VALUES (?,?,?,?, 'manual', ?)
      ON CONFLICT (school_id, student_id, date) DO UPDATE SET status = excluded.status, method = 'manual', marked_by = excluded.marked_by, marked_at = datetime('now')`);
    for (const x of records) up.run(req.user.schoolId, x.studentId, date, x.status, req.user.uid);
    return records.length;
  });
  res.json({ ok: true, saved });
});

// ---- QR / barcode scan: marks the student present today ----  body { code }
// The code is the student's admission number (what ID cards will encode). Scanning twice is harmless.
r.post('/scan', (req, res) => {
  const code = typeof req.body?.code === 'string' ? req.body.code.trim().slice(0, 60) : '';
  if (!code) return res.status(400).json({ error: 'Empty code.' });
  const s = db.prepare('SELECT * FROM students WHERE school_id = ? AND UPPER(admission_no) = UPPER(?)').get(req.user.schoolId, code);
  if (!s) return res.status(404).json({ error: `No student with admission no "${code}".` });
  if (s.status !== 'active') return res.status(409).json({ error: `${s.name} is not an active student (${s.status}).` });
  const today = localDate();
  const prev = db.prepare('SELECT status FROM student_attendance WHERE school_id = ? AND student_id = ? AND date = ?').get(req.user.schoolId, s.id, today);
  if (prev && ['present', 'late'].includes(prev.status)) {
    return res.json({ already: true, status: prev.status, student: { ...sOut(s), className: s.class_name } });
  }
  db.prepare(`INSERT INTO student_attendance (school_id, student_id, date, status, method, marked_by) VALUES (?,?,?, 'present', 'qr', ?)
    ON CONFLICT (school_id, student_id, date) DO UPDATE SET status = 'present', method = 'qr', marked_by = excluded.marked_by, marked_at = datetime('now')`)
    .run(req.user.schoolId, s.id, today, req.user.uid);
  res.json({ already: false, status: 'present', student: { ...sOut(s), className: s.class_name } });
});

// ---- Attendance Register: one month for a class ----
r.get('/register', (req, res) => {
  const { className, section, month } = req.query;
  if (!CLASSES.includes(className)) return res.status(400).json({ error: 'Select a class.' });
  if (section && !SECTIONS.includes(section)) return res.status(400).json({ error: 'Invalid section.' });
  if (!isMonth(month)) return res.status(400).json({ error: 'Select a month.' });
  const [y, m] = month.split('-').map(Number);
  const days = new Date(y, m, 0).getDate();
  const students = classStudents(req.user.schoolId, className, section);
  const ids = new Set(students.map((s) => s.id));
  const rows = db.prepare('SELECT student_id, date, status FROM student_attendance WHERE school_id = ? AND substr(date,1,7) = ?').all(req.user.schoolId, month)
    .filter((x) => ids.has(x.student_id));
  const byStudent = new Map();
  for (const x of rows) {
    if (!byStudent.has(x.student_id)) byStudent.set(x.student_id, {});
    byStudent.get(x.student_id)[Number(x.date.slice(8))] = x.status;
  }
  const markedDays = [...new Set(rows.map((x) => Number(x.date.slice(8))))].sort((a, b) => a - b);
  res.json({
    month, className, section: section || null, days, markedDays,
    students: students.map((s) => {
      const d = byStudent.get(s.id) || {};
      const count = (st) => Object.values(d).filter((v) => v === st).length;
      const present = count('present') + count('late');
      return { ...sOut(s), days: d, totals: { present: count('present'), late: count('late'), absent: count('absent'), leave: count('leave'),
        percent: markedDays.length ? Math.round((present / markedDays.length) * 100) : null } };
    }),
  });
});

// ---- Daily summary (dashboard) ----
r.get('/summary', (req, res) => {
  const date = isDate(req.query.date) ? req.query.date : localDate();
  const s = req.user.schoolId;
  const counts = Object.fromEntries(STATUSES.map((x) => [x, 0]));
  for (const row of db.prepare(`SELECT a.status, COUNT(*) AS n FROM student_attendance a JOIN students st ON st.id = a.student_id
                                WHERE a.school_id = ? AND a.date = ? AND st.status = 'active' GROUP BY a.status`).all(s, date)) counts[row.status] = row.n;
  const active = db.prepare("SELECT COUNT(*) AS n FROM students WHERE school_id = ? AND status = 'active'").get(s).n;
  const byClass = db.prepare(`SELECT st.class_name AS className, COUNT(*) AS total,
        SUM(CASE WHEN a.id IS NOT NULL THEN 1 ELSE 0 END) AS marked,
        SUM(CASE WHEN a.status IN ('present','late') THEN 1 ELSE 0 END) AS present
      FROM students st LEFT JOIN student_attendance a ON a.student_id = st.id AND a.date = ? AND a.school_id = st.school_id
      WHERE st.school_id = ? AND st.status = 'active' GROUP BY st.class_name`).all(date, s);
  const marked = counts.present + counts.absent + counts.late + counts.leave;
  res.json({ date, active, marked, notMarked: active - marked, ...counts, presentTotal: counts.present + counts.late,
    byClass: byClass.sort((a, b) => CLASSES.indexOf(a.className) - CLASSES.indexOf(b.className)) });
});

export default r;
