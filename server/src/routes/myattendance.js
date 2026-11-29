// Staff self check-in / check-out (from the staff home page), plus the shared settings it uses.
// Mounted at /api/my-attendance. Only works when the principal has turned self check-in on.
import { Router } from 'express';
import { db } from '../db.js';
import { currentUser } from '../perms.js';

// ---- one-time migrations: check-in/out times on staff_attendance, and a small per-school settings table ----
const cols = new Set(db.prepare('PRAGMA table_info(staff_attendance)').all().map((c) => c.name));
if (!cols.has('check_in')) db.exec('ALTER TABLE staff_attendance ADD COLUMN check_in TEXT');   // HH:MM local time
if (!cols.has('check_out')) db.exec('ALTER TABLE staff_attendance ADD COLUMN check_out TEXT');
if (!cols.has('method')) db.exec("ALTER TABLE staff_attendance ADD COLUMN method TEXT NOT NULL DEFAULT 'manual'"); // manual | self
db.exec(`CREATE TABLE IF NOT EXISTS school_settings (
  school_id TEXT NOT NULL REFERENCES schools(school_id) ON DELETE CASCADE,
  key       TEXT NOT NULL,
  value     TEXT NOT NULL,
  PRIMARY KEY (school_id, key)
)`);

const DEFAULTS = { selfCheckIn: false, startTime: '08:00', graceMinutes: 10 };
export function staffAttendanceSettings(schoolId) {
  const row = db.prepare("SELECT value FROM school_settings WHERE school_id = ? AND key = 'staff_attendance'").get(schoolId);
  try { return { ...DEFAULTS, ...(row ? JSON.parse(row.value) : {}) }; } catch { return DEFAULTS; }
}
export function saveStaffAttendanceSettings(schoolId, b) {
  const s = { selfCheckIn: !!b?.selfCheckIn, startTime: /^([01]\d|2[0-3]):[0-5]\d$/.test(b?.startTime) ? b.startTime : null,
    graceMinutes: Number(b?.graceMinutes) };
  if (!s.startTime) return { error: 'Enter the start time as HH:MM.' };
  if (!(Number.isInteger(s.graceMinutes) && s.graceMinutes >= 0 && s.graceMinutes <= 120)) return { error: 'Grace time must be 0–120 minutes.' };
  db.prepare(`INSERT INTO school_settings (school_id, key, value) VALUES (?, 'staff_attendance', ?)
              ON CONFLICT (school_id, key) DO UPDATE SET value = excluded.value`).run(schoolId, JSON.stringify(s));
  return { settings: s };
}

const pad = (n) => String(n).padStart(2, '0');
const now = () => { const d = new Date(); return { date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` }; };
const minutes = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

const r = Router();
r.use((req, res, next) => {
  const u = currentUser(req);
  if (!u) return res.status(401).json({ error: 'Not signed in.' });
  if (!['teacher', 'staff', 'principal'].includes(u.role) || !u.staffId) return res.status(403).json({ error: 'Your login is not linked to a staff record.' });
  req.user = u;
  next();
});

function today(req) {
  const { date } = now();
  const row = db.prepare('SELECT status, check_in, check_out, method FROM staff_attendance WHERE school_id = ? AND staff_id = ? AND date = ?')
    .get(req.user.schoolId, req.user.staffId, date);
  const month = date.slice(0, 7);
  const counts = Object.fromEntries(db.prepare(`SELECT status, COUNT(*) AS n FROM staff_attendance WHERE school_id = ? AND staff_id = ? AND substr(date,1,7) = ? GROUP BY status`)
    .all(req.user.schoolId, req.user.staffId, month).map((x) => [x.status, x.n]));
  const s = staffAttendanceSettings(req.user.schoolId);
  return { enabled: s.selfCheckIn, startTime: s.startTime, graceMinutes: s.graceMinutes, date,
    today: row ? { status: row.status, checkIn: row.check_in, checkOut: row.check_out, method: row.method } : null, month: { month, ...counts } };
}

r.get('/', (req, res) => res.json(today(req)));

r.post('/check-in', (req, res) => {
  const s = staffAttendanceSettings(req.user.schoolId);
  if (!s.selfCheckIn) return res.status(403).json({ error: 'Self check-in is turned off. Your attendance is marked by the office.' });
  const { date, time } = now();
  const row = db.prepare('SELECT * FROM staff_attendance WHERE school_id = ? AND staff_id = ? AND date = ?').get(req.user.schoolId, req.user.staffId, date);
  if (row?.check_in) return res.status(400).json({ error: `You already checked in at ${row.check_in}.` });
  if (row && ['leave', 'absent'].includes(row.status)) return res.status(400).json({ error: `The office has marked you ${row.status} today. Please speak to the office.` });
  const status = row?.status === 'late' ? 'late' : (minutes(time) > minutes(s.startTime) + s.graceMinutes ? 'late' : 'present');
  db.prepare(`INSERT INTO staff_attendance (school_id, staff_id, date, status, check_in, method, marked_by) VALUES (?,?,?,?,?, 'self', ?)
              ON CONFLICT (school_id, staff_id, date) DO UPDATE SET status = excluded.status, check_in = excluded.check_in, marked_at = datetime('now')`)
    .run(req.user.schoolId, req.user.staffId, date, status, time, req.user.uid);
  res.json(today(req));
});

r.post('/check-out', (req, res) => {
  const s = staffAttendanceSettings(req.user.schoolId);
  if (!s.selfCheckIn) return res.status(403).json({ error: 'Self check-in is turned off.' });
  const { date, time } = now();
  const row = db.prepare('SELECT * FROM staff_attendance WHERE school_id = ? AND staff_id = ? AND date = ?').get(req.user.schoolId, req.user.staffId, date);
  if (!row?.check_in) return res.status(400).json({ error: 'Check in first.' });
  if (row.check_out) return res.status(400).json({ error: `You already checked out at ${row.check_out}.` });
  db.prepare('UPDATE staff_attendance SET check_out = ? WHERE id = ?').run(time, row.id);
  res.json(today(req));
});

export default r;
