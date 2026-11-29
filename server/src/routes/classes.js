// Classes module: All Classes, Add Class, class subjects, Timetable (with bell schedule),
// Teacher Availability, Period Engagement. Subjects live under Academics.
import { Router } from 'express';
import { db, tx } from '../db.js';
import { currentUser, can } from '../perms.js';
import { CLASSES, SECTIONS } from './students.js';

const r = Router();

// Access: subjects need "academics" to change (read also allowed with "classes"); everything else needs "classes".
r.use((req, res, next) => {
  const u = currentUser(req);
  if (!u) return res.status(401).json({ error: 'Not signed in.' });
  req.user = u;
  const subj = req.path.startsWith('/subjects');
  const ok = subj ? (req.method === 'GET' ? can(u, 'academics') || can(u, 'classes') : can(u, 'academics')) : can(u, 'classes');
  return ok ? next() : res.status(403).json({ error: "You don't have access to this section." });
});

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const str = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const sid = (req) => req.user.schoolId;
const ownStaff = (req, id) => (id ? db.prepare("SELECT id, name, type, status FROM staff WHERE id = ? AND school_id = ?").get(Number(id), sid(req)) : null);
const label = (c) => (c.section ? `${c.class_name} – ${c.section}` : c.class_name);

// ================= Subjects =================
r.get('/subjects', (req, res) => {
  const rows = db.prepare(`SELECT s.*, (SELECT COUNT(*) FROM class_subjects cs WHERE cs.subject_id = s.id) AS classes
                           FROM subjects s WHERE s.school_id = ? ORDER BY s.name`).all(sid(req));
  res.json(rows.map((s) => ({ id: s.id, name: s.name, code: s.code, classes: s.classes })));
});
r.post('/subjects', (req, res) => {
  const name = str(req.body?.name, 60);
  const code = str(req.body?.code, 12) || null;
  if (!name) return res.status(400).json({ error: 'Enter a subject name.' });
  if (db.prepare('SELECT 1 FROM subjects WHERE school_id = ? AND name = ? COLLATE NOCASE').get(sid(req), name)) return res.status(409).json({ error: `"${name}" already exists.` });
  const info = db.prepare('INSERT INTO subjects (school_id, name, code) VALUES (?,?,?)').run(sid(req), name, code);
  res.status(201).json({ id: Number(info.lastInsertRowid), name, code, classes: 0 });
});
r.put('/subjects/:id', (req, res) => {
  const s = db.prepare('SELECT * FROM subjects WHERE id = ? AND school_id = ?').get(Number(req.params.id), sid(req));
  if (!s) return res.status(404).json({ error: 'Subject not found.' });
  const name = str(req.body?.name, 60);
  if (!name) return res.status(400).json({ error: 'Enter a subject name.' });
  if (db.prepare('SELECT 1 FROM subjects WHERE school_id = ? AND name = ? COLLATE NOCASE AND id <> ?').get(sid(req), name, s.id)) return res.status(409).json({ error: `"${name}" already exists.` });
  db.prepare('UPDATE subjects SET name = ?, code = ? WHERE id = ?').run(name, str(req.body?.code, 12) || null, s.id);
  res.json({ ok: true });
});
r.delete('/subjects/:id', (req, res) => {
  const s = db.prepare('SELECT * FROM subjects WHERE id = ? AND school_id = ?').get(Number(req.params.id), sid(req));
  if (!s) return res.status(404).json({ error: 'Subject not found.' });
  const used = db.prepare('SELECT COUNT(*) AS n FROM class_subjects WHERE subject_id = ?').get(s.id).n;
  if (used) return res.status(409).json({ error: `${s.name} is used by ${used} class(es). Remove it from those classes first.` });
  db.prepare('DELETE FROM subjects WHERE id = ?').run(s.id);
  res.json({ ok: true });
});

// ================= Bell schedule (periods) =================
const periodsOf = (schoolId) => db.prepare('SELECT idx, label, start_time, end_time, is_break FROM periods WHERE school_id = ? ORDER BY idx').all(schoolId)
  .map((p) => ({ idx: p.idx, label: p.label, start: p.start_time, end: p.end_time, isBreak: !!p.is_break }));

r.get('/periods', (req, res) => res.json({ days: DAYS, periods: periodsOf(sid(req)) }));

// Replace the day's periods: { items: [{label, start, end, isBreak}] } (in order)
r.put('/periods', (req, res) => {
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  if (items.length > 16) return res.status(400).json({ error: 'At most 16 periods a day.' });
  const clean = [];
  for (const [i, p] of items.entries()) {
    const start = str(p?.start, 5), end = str(p?.end, 5);
    if (!TIME_RE.test(start) || !TIME_RE.test(end)) return res.status(400).json({ error: `Row ${i + 1}: enter times as HH:MM.` });
    if (end <= start) return res.status(400).json({ error: `Row ${i + 1}: end time must be after start time.` });
    if (clean.length && start < clean[clean.length - 1].end) return res.status(400).json({ error: `Row ${i + 1} starts before the previous one ends.` });
    // Default labels number teaching periods only (Period 1, 2, Break, Period 3 …).
    const teachingNo = clean.filter((x) => !x.isBreak).length + 1;
    clean.push({ idx: i + 1, label: str(p?.label, 30) || (p?.isBreak ? 'Break' : `Period ${teachingNo}`), start, end, isBreak: !!p?.isBreak });
  }
  const removed = tx(() => {
    db.prepare('DELETE FROM periods WHERE school_id = ?').run(sid(req));
    const ins = db.prepare('INSERT INTO periods (school_id, idx, label, start_time, end_time, is_break) VALUES (?,?,?,?,?,?)');
    for (const p of clean) ins.run(sid(req), p.idx, p.label, p.start, p.end, p.isBreak ? 1 : 0);
    // Lessons in periods that no longer exist or became breaks are removed.
    const valid = clean.filter((p) => !p.isBreak).map((p) => p.idx);
    const del = valid.length
      ? db.prepare(`DELETE FROM timetable WHERE school_id = ? AND period_idx NOT IN (${valid.map(() => '?').join(',')})`).run(sid(req), ...valid)
      : db.prepare('DELETE FROM timetable WHERE school_id = ?').run(sid(req));
    return Number(del.changes);
  });
  res.json({ ok: true, periods: periodsOf(sid(req)), removedLessons: removed });
});

// ================= Teacher availability & engagement =================
const activeTeachers = (req) => db.prepare("SELECT id, name, staff_no, designation, subjects FROM staff WHERE school_id = ? AND status = 'active' AND type = 'teacher' ORDER BY name").all(sid(req));

// Who is free / busy in a given day + period.
r.get('/availability', (req, res) => {
  const day = Number(req.query.day), idx = Number(req.query.periodIdx);
  if (!(day >= 1 && day <= 6)) return res.status(400).json({ error: 'Select a day.' });
  const busy = new Map(db.prepare(`SELECT t.teacher_id, c.class_name, c.section, s.name AS subject FROM timetable t
                                   JOIN classes c ON c.id = t.class_id JOIN subjects s ON s.id = t.subject_id
                                   WHERE t.school_id = ? AND t.day = ? AND t.period_idx = ? AND t.teacher_id IS NOT NULL`).all(sid(req), day, idx)
    .map((b) => [b.teacher_id, { className: label(b), subject: b.subject }]));
  res.json(activeTeachers(req).map((t) => ({ id: t.id, name: t.name, staffNo: t.staff_no, subjects: t.subjects, busy: busy.get(t.id) || null })));
});

// Weekly load per teacher.
r.get('/engagement', (req, res) => {
  const periods = periodsOf(sid(req)).filter((p) => !p.isBreak).length;
  const rows = db.prepare('SELECT teacher_id, day, COUNT(*) AS n FROM timetable WHERE school_id = ? AND teacher_id IS NOT NULL GROUP BY teacher_id, day').all(sid(req));
  const planned = new Map(db.prepare('SELECT teacher_id, SUM(periods_per_week) AS n FROM class_subjects WHERE school_id = ? AND teacher_id IS NOT NULL GROUP BY teacher_id').all(sid(req)).map((x) => [x.teacher_id, x.n]));
  const classTeacherOf = new Map(db.prepare('SELECT class_teacher_id, class_name, section FROM classes WHERE school_id = ? AND class_teacher_id IS NOT NULL').all(sid(req)).map((c) => [c.class_teacher_id, label(c)]));
  res.json({
    periodsPerDay: periods, days: DAYS,
    teachers: activeTeachers(req).map((t) => {
      const perDay = DAYS.map((_, i) => rows.find((x) => x.teacher_id === t.id && x.day === i + 1)?.n || 0);
      const total = perDay.reduce((a, b) => a + b, 0);
      return { id: t.id, name: t.name, staffNo: t.staff_no, designation: t.designation, perDay, total, planned: planned.get(t.id) || 0,
        free: periods * DAYS.length - total, classTeacherOf: classTeacherOf.get(t.id) || null };
    }),
  });
});

// One teacher's weekly timetable.
r.get('/teacher/:staffId', (req, res) => {
  const t = ownStaff(req, req.params.staffId);
  if (!t) return res.status(404).json({ error: 'Teacher not found.' });
  const entries = db.prepare(`SELECT t.day, t.period_idx, c.class_name, c.section, c.id AS class_id, s.name AS subject FROM timetable t
                              JOIN classes c ON c.id = t.class_id JOIN subjects s ON s.id = t.subject_id
                              WHERE t.school_id = ? AND t.teacher_id = ?`).all(sid(req), t.id);
  res.json({ teacher: { id: t.id, name: t.name }, days: DAYS, periods: periodsOf(sid(req)),
    entries: entries.map((e) => ({ day: e.day, periodIdx: e.period_idx, classId: e.class_id, className: label(e), subject: e.subject })) });
});

// ================= Classes =================
function classOut(c) {
  return {
    id: c.id, className: c.class_name, section: c.section || null, label: label(c), room: c.room, capacity: c.capacity,
    classTeacher: c.class_teacher_id ? { id: c.class_teacher_id, name: c.teacher_name } : null,
    students: c.students ?? undefined, subjects: c.subject_count ?? undefined, lessons: c.lessons ?? undefined,
  };
}
const CLASS_SELECT = `SELECT c.*, st.name AS teacher_name,
  (SELECT COUNT(*) FROM students s WHERE s.school_id = c.school_id AND s.status = 'active' AND s.class_name = c.class_name
     AND (c.section = '' OR s.section = c.section)) AS students,
  (SELECT COUNT(*) FROM class_subjects cs WHERE cs.class_id = c.id) AS subject_count,
  (SELECT COUNT(*) FROM timetable t WHERE t.class_id = c.id) AS lessons
  FROM classes c LEFT JOIN staff st ON st.id = c.class_teacher_id`;

r.get('/', (req, res) => {
  const rows = db.prepare(`${CLASS_SELECT} WHERE c.school_id = ?`).all(sid(req));
  rows.sort((a, b) => CLASSES.indexOf(a.class_name) - CLASSES.indexOf(b.class_name) || a.section.localeCompare(b.section));
  res.json(rows.map(classOut));
});

function readClass(req) {
  const b = req.body || {};
  const d = { className: str(b.className, 30), section: str(b.section, 5), room: str(b.room, 30) || null,
    capacity: b.capacity === '' || b.capacity == null ? null : Number(b.capacity), classTeacherId: b.classTeacherId ? Number(b.classTeacherId) : null };
  const e = {};
  if (!CLASSES.includes(d.className)) e.className = 'Select a class.';
  if (d.section && !SECTIONS.includes(d.section)) e.section = 'Invalid section.';
  if (d.capacity !== null && !(Number.isInteger(d.capacity) && d.capacity > 0 && d.capacity <= 500)) e.capacity = 'Enter a number from 1 to 500.';
  if (d.classTeacherId) {
    const t = ownStaff(req, d.classTeacherId);
    if (!t || t.status !== 'active') e.classTeacherId = 'Select an active staff member.';
  }
  return { d, e };
}

r.post('/', (req, res) => {
  const { d, e } = readClass(req);
  if (Object.keys(e).length) return res.status(400).json({ error: 'Please fix the highlighted fields.', fields: e });
  if (db.prepare('SELECT 1 FROM classes WHERE school_id = ? AND class_name = ? AND section = ?').get(sid(req), d.className, d.section)) {
    return res.status(409).json({ error: `${d.section ? `${d.className} – ${d.section}` : d.className} already exists.`, fields: { section: 'Already exists.' } });
  }
  const info = db.prepare('INSERT INTO classes (school_id, class_name, section, class_teacher_id, room, capacity) VALUES (?,?,?,?,?,?)')
    .run(sid(req), d.className, d.section, d.classTeacherId, d.room, d.capacity);
  res.status(201).json(classOut(db.prepare(`${CLASS_SELECT} WHERE c.id = ?`).get(Number(info.lastInsertRowid))));
});

const getClass = (req) => db.prepare(`${CLASS_SELECT} WHERE c.id = ? AND c.school_id = ?`).get(Number(req.params.id), sid(req));

r.get('/:id', (req, res) => {
  const c = getClass(req);
  if (!c) return res.status(404).json({ error: 'Class not found.' });
  const subjects = db.prepare(`SELECT cs.subject_id, s.name, cs.teacher_id, st.name AS teacher_name, cs.periods_per_week,
                               (SELECT COUNT(*) FROM timetable t WHERE t.class_id = cs.class_id AND t.subject_id = cs.subject_id) AS scheduled
                               FROM class_subjects cs JOIN subjects s ON s.id = cs.subject_id LEFT JOIN staff st ON st.id = cs.teacher_id
                               WHERE cs.class_id = ? ORDER BY s.name`).all(c.id);
  res.json({ ...classOut(c), subjectList: subjects.map((s) => ({ subjectId: s.subject_id, name: s.name, teacherId: s.teacher_id, teacherName: s.teacher_name,
    periodsPerWeek: s.periods_per_week, scheduled: s.scheduled })) });
});

r.put('/:id', (req, res) => {
  const c = getClass(req);
  if (!c) return res.status(404).json({ error: 'Class not found.' });
  const { d, e } = readClass(req);
  if (Object.keys(e).length) return res.status(400).json({ error: 'Please fix the highlighted fields.', fields: e });
  if (db.prepare('SELECT 1 FROM classes WHERE school_id = ? AND class_name = ? AND section = ? AND id <> ?').get(sid(req), d.className, d.section, c.id)) {
    return res.status(409).json({ error: 'That class and section already exists.', fields: { section: 'Already exists.' } });
  }
  db.prepare('UPDATE classes SET class_name = ?, section = ?, class_teacher_id = ?, room = ?, capacity = ? WHERE id = ?')
    .run(d.className, d.section, d.classTeacherId, d.room, d.capacity, c.id);
  res.json(classOut(getClass(req)));
});

r.delete('/:id', (req, res) => {
  if (req.user.role !== 'principal') return res.status(403).json({ error: 'Only the principal can delete classes.' });
  const c = getClass(req);
  if (!c) return res.status(404).json({ error: 'Class not found.' });
  db.prepare('DELETE FROM classes WHERE id = ?').run(c.id); // its subjects and timetable go with it; students are not affected
  res.json({ ok: true });
});

// Replace a class's subjects: { items: [{subjectId, teacherId, periodsPerWeek}] }
r.put('/:id/subjects', (req, res) => {
  const c = getClass(req);
  if (!c) return res.status(404).json({ error: 'Class not found.' });
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  if (items.length > 30) return res.status(400).json({ error: 'Too many subjects.' });
  const seen = new Set();
  for (const it of items) {
    const s = db.prepare('SELECT name FROM subjects WHERE id = ? AND school_id = ?').get(Number(it?.subjectId), sid(req));
    if (!s) return res.status(400).json({ error: 'Unknown subject.' });
    if (seen.has(Number(it.subjectId))) return res.status(400).json({ error: `${s.name} is listed twice.` });
    seen.add(Number(it.subjectId));
    if (it.teacherId && !ownStaff(req, it.teacherId)) return res.status(400).json({ error: `Unknown teacher for ${s.name}.` });
    const n = Number(it.periodsPerWeek ?? 0);
    if (!(Number.isInteger(n) && n >= 0 && n <= 60)) return res.status(400).json({ error: `Periods per week for ${s.name} must be 0–60.` });
  }
  tx(() => {
    db.prepare('DELETE FROM class_subjects WHERE class_id = ?').run(c.id);
    const ins = db.prepare('INSERT INTO class_subjects (school_id, class_id, subject_id, teacher_id, periods_per_week) VALUES (?,?,?,?,?)');
    for (const it of items) ins.run(sid(req), c.id, Number(it.subjectId), it.teacherId ? Number(it.teacherId) : null, Number(it.periodsPerWeek ?? 0));
    // Lessons for subjects no longer taught in this class are removed.
    const keep = [...seen];
    if (keep.length) db.prepare(`DELETE FROM timetable WHERE class_id = ? AND subject_id NOT IN (${keep.map(() => '?').join(',')})`).run(c.id, ...keep);
    else db.prepare('DELETE FROM timetable WHERE class_id = ?').run(c.id);
  });
  res.json({ ok: true });
});

// ================= Timetable =================
r.get('/:id/timetable', (req, res) => {
  const c = getClass(req);
  if (!c) return res.status(404).json({ error: 'Class not found.' });
  const entries = db.prepare(`SELECT t.day, t.period_idx, t.subject_id, s.name AS subject, t.teacher_id, st.name AS teacher FROM timetable t
                              JOIN subjects s ON s.id = t.subject_id LEFT JOIN staff st ON st.id = t.teacher_id WHERE t.class_id = ?`).all(c.id);
  res.json({ class: classOut(c), days: DAYS, periods: periodsOf(sid(req)),
    entries: entries.map((e) => ({ day: e.day, periodIdx: e.period_idx, subjectId: e.subject_id, subject: e.subject, teacherId: e.teacher_id, teacher: e.teacher })) });
});

// Set or clear one cell: { day, periodIdx, subjectId (null clears), teacherId }
r.put('/:id/timetable/cell', (req, res) => {
  const c = getClass(req);
  if (!c) return res.status(404).json({ error: 'Class not found.' });
  const day = Number(req.body?.day), idx = Number(req.body?.periodIdx);
  const p = db.prepare('SELECT * FROM periods WHERE school_id = ? AND idx = ?').get(sid(req), idx);
  if (!(day >= 1 && day <= 6) || !p) return res.status(400).json({ error: 'Invalid day or period.' });
  if (p.is_break) return res.status(400).json({ error: 'No lessons in a break.' });
  if (!req.body?.subjectId) {
    db.prepare('DELETE FROM timetable WHERE class_id = ? AND day = ? AND period_idx = ?').run(c.id, day, idx);
    return res.json({ ok: true, cleared: true });
  }
  const subjectId = Number(req.body.subjectId);
  if (!db.prepare('SELECT 1 FROM class_subjects WHERE class_id = ? AND subject_id = ?').get(c.id, subjectId)) {
    return res.status(400).json({ error: "That subject isn't assigned to this class. Add it in the class's subjects first." });
  }
  const teacherId = req.body.teacherId ? Number(req.body.teacherId) : null;
  if (teacherId) {
    const t = ownStaff(req, teacherId);
    if (!t || t.status !== 'active') return res.status(400).json({ error: 'Select an active teacher.' });
    const clash = db.prepare(`SELECT c.class_name, c.section FROM timetable t JOIN classes c ON c.id = t.class_id
                              WHERE t.school_id = ? AND t.teacher_id = ? AND t.day = ? AND t.period_idx = ? AND t.class_id <> ?`).get(sid(req), teacherId, day, idx, c.id);
    if (clash) return res.status(409).json({ error: `${t.name} already teaches ${label(clash)} in this period.` });
  }
  db.prepare(`INSERT INTO timetable (school_id, class_id, day, period_idx, subject_id, teacher_id) VALUES (?,?,?,?,?,?)
              ON CONFLICT (class_id, day, period_idx) DO UPDATE SET subject_id = excluded.subject_id, teacher_id = excluded.teacher_id`)
    .run(sid(req), c.id, day, idx, subjectId, teacherId);
  res.json({ ok: true });
});

export default r;
