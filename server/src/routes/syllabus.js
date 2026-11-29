// Academics: Academic Mapping (which subjects each class takes, and who teaches them),
// Curriculum Timeline (planned syllabus topics per class & subject) and Syllabus Progress (topics taught).
// Mapping and planning need "academics"; progress can also be marked by a teacher (with "homework")
// for the class-subjects they teach or the class they are class teacher of.
import { Router } from 'express';
import { db, tx } from '../db.js';
import { currentUser, can } from '../perms.js';

db.exec(`CREATE TABLE IF NOT EXISTS syllabus_topics (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  school_id    TEXT NOT NULL REFERENCES schools(school_id) ON DELETE CASCADE,
  class_id     INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  subject_id   INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  unit         TEXT,                 -- chapter / unit name, e.g. "Unit 3: Fractions"
  title        TEXT NOT NULL,        -- topic
  planned_from TEXT,
  planned_to   TEXT,
  sort_order   INTEGER NOT NULL DEFAULT 0,
  covered_on   TEXT,                 -- set when taught
  covered_by   INTEGER REFERENCES users(id) ON DELETE SET NULL,
  note         TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_topics_pair ON syllabus_topics (class_id, subject_id, sort_order);`);

const r = Router();
const pad = (n) => String(n).padStart(2, '0');
const localDate = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const sid = (req) => req.user.schoolId;
const label = (c) => (c.section ? `${c.class_name} – ${c.section}` : c.class_name);

r.use((req, res, next) => {
  const u = currentUser(req);
  if (!u) return res.status(401).json({ error: 'Not signed in.' });
  if (!can(u, 'academics') && !can(u, 'homework')) return res.status(403).json({ error: "You don't have access to this section." });
  req.user = u;
  next();
});
const planner = (req, res, next) => (can(req.user, 'academics') ? next() : res.status(403).json({ error: 'Only staff with Academics access can change the plan.' }));

/** All class-subject pairs this user may see (academics: all; teachers: theirs). */
function pairs(req) {
  const rows = db.prepare(`SELECT c.id AS class_id, c.class_name, c.section, c.class_teacher_id, s.id AS subject_id, s.name AS subject,
                                  cs.teacher_id, st.name AS teacher
                           FROM class_subjects cs JOIN classes c ON c.id = cs.class_id JOIN subjects s ON s.id = cs.subject_id
                           LEFT JOIN staff st ON st.id = cs.teacher_id
                           WHERE cs.school_id = ? ORDER BY c.class_name, c.section, s.name`).all(sid(req));
  return can(req.user, 'academics') ? rows : rows.filter((x) => req.user.staffId && (x.teacher_id === req.user.staffId || x.class_teacher_id === req.user.staffId));
}
const pairOk = (req, classId, subjectId) => pairs(req).some((p) => p.class_id === Number(classId) && p.subject_id === Number(subjectId));

// ================= Academic Mapping =================
r.get('/mapping', planner, (req, res) => {
  const classes = db.prepare('SELECT * FROM classes WHERE school_id = ? ORDER BY class_name, section').all(sid(req));
  const subjects = db.prepare('SELECT id, name FROM subjects WHERE school_id = ? ORDER BY name').all(sid(req));
  const teachers = db.prepare("SELECT id, name, type FROM staff WHERE school_id = ? AND status = 'active' ORDER BY type DESC, name").all(sid(req));
  const links = db.prepare(`SELECT cs.class_id, cs.subject_id, cs.teacher_id, cs.periods_per_week,
                                   (SELECT COUNT(*) FROM syllabus_topics t WHERE t.class_id = cs.class_id AND t.subject_id = cs.subject_id) AS topics
                            FROM class_subjects cs WHERE cs.school_id = ?`).all(sid(req));
  res.json({ classes: classes.map((c) => ({ id: c.id, label: label(c), className: c.class_name })), subjects, teachers,
    links: links.map((l) => ({ classId: l.class_id, subjectId: l.subject_id, teacherId: l.teacher_id, periodsPerWeek: l.periods_per_week, topics: l.topics })) });
});

// One cell: { classId, subjectId, taught: bool, teacherId: id|null }
r.put('/mapping', planner, (req, res) => {
  const c = db.prepare('SELECT id FROM classes WHERE id = ? AND school_id = ?').get(Number(req.body?.classId), sid(req));
  const s = db.prepare('SELECT id, name FROM subjects WHERE id = ? AND school_id = ?').get(Number(req.body?.subjectId), sid(req));
  if (!c || !s) return res.status(400).json({ error: 'Unknown class or subject.' });
  const teacherId = req.body?.teacherId ? Number(req.body.teacherId) : null;
  if (teacherId && !db.prepare("SELECT 1 FROM staff WHERE id = ? AND school_id = ? AND status = 'active'").get(teacherId, sid(req))) {
    return res.status(400).json({ error: 'Unknown teacher.' });
  }
  const cur = db.prepare('SELECT * FROM class_subjects WHERE class_id = ? AND subject_id = ?').get(c.id, s.id);
  if (req.body?.taught === false) {
    if (cur) tx(() => {
      db.prepare('DELETE FROM class_subjects WHERE id = ?').run(cur.id);
      db.prepare('DELETE FROM timetable WHERE class_id = ? AND subject_id = ?').run(c.id, s.id); // same rule as the class page
    });
    return res.json({ ok: true, taught: false }); // planned topics are kept and come back if the subject is added again
  }
  if (cur) db.prepare('UPDATE class_subjects SET teacher_id = ? WHERE id = ?').run(teacherId, cur.id);
  else db.prepare('INSERT INTO class_subjects (school_id, class_id, subject_id, teacher_id, periods_per_week) VALUES (?,?,?,?,0)').run(sid(req), c.id, s.id, teacherId);
  res.json({ ok: true, taught: true, teacherId });
});

// ================= Curriculum Timeline (topics) =================
const topicOut = (t) => ({ id: t.id, unit: t.unit, title: t.title, plannedFrom: t.planned_from, plannedTo: t.planned_to, order: t.sort_order,
  coveredOn: t.covered_on, coveredBy: t.by_name ?? null, note: t.note });
const TOPIC_SQL = 'SELECT t.*, u.name AS by_name FROM syllabus_topics t LEFT JOIN users u ON u.id = t.covered_by';

r.get('/pairs', (req, res) => {
  res.json(pairs(req).map((p) => ({ classId: p.class_id, classLabel: label(p), subjectId: p.subject_id, subject: p.subject, teacher: p.teacher })));
});

r.get('/topics', (req, res) => {
  const classId = Number(req.query.classId); const subjectId = Number(req.query.subjectId);
  if (!pairOk(req, classId, subjectId)) return res.status(404).json({ error: 'This class does not take that subject (or it is not yours).' });
  res.json(db.prepare(`${TOPIC_SQL} WHERE t.class_id = ? AND t.subject_id = ? AND t.school_id = ? ORDER BY t.sort_order, t.id`).all(classId, subjectId, sid(req)).map(topicOut));
});

function readTopic(b) {
  const d = { unit: str(b?.unit, 120) || null, title: str(b?.title, 200), plannedFrom: b?.plannedFrom || null, plannedTo: b?.plannedTo || null };
  if (!d.title) return { error: 'Enter the topic.' };
  if (d.plannedFrom && !isDate(d.plannedFrom)) return { error: 'Enter a valid start date.' };
  if (d.plannedTo && !isDate(d.plannedTo)) return { error: 'Enter a valid end date.' };
  if (d.plannedFrom && !d.plannedTo) d.plannedTo = d.plannedFrom;
  if (d.plannedFrom && d.plannedTo < d.plannedFrom) return { error: 'The end date is before the start date.' };
  return { d };
}

// Add one topic or several: { classId, subjectId, items: [{unit, title, plannedFrom, plannedTo}] }
r.post('/topics', planner, (req, res) => {
  const classId = Number(req.body?.classId); const subjectId = Number(req.body?.subjectId);
  if (!pairOk(req, classId, subjectId)) return res.status(400).json({ error: 'This class does not take that subject. Map it in Academic Mapping first.' });
  const items = Array.isArray(req.body?.items) ? req.body.items : [req.body];
  if (!items.length || items.length > 200) return res.status(400).json({ error: 'Add 1–200 topics at a time.' });
  const clean = [];
  for (const [i, it] of items.entries()) {
    const { d, error } = readTopic(it);
    if (error) return res.status(400).json({ error: items.length > 1 ? `Line ${i + 1}: ${error}` : error });
    clean.push(d);
  }
  const total = db.prepare('SELECT COUNT(*) AS n, COALESCE(MAX(sort_order),0) AS mx FROM syllabus_topics WHERE class_id = ? AND subject_id = ?').get(classId, subjectId);
  if (total.n + clean.length > 500) return res.status(400).json({ error: 'At most 500 topics per class and subject.' });
  tx(() => {
    const ins = db.prepare('INSERT INTO syllabus_topics (school_id, class_id, subject_id, unit, title, planned_from, planned_to, sort_order) VALUES (?,?,?,?,?,?,?,?)');
    clean.forEach((d, i) => ins.run(sid(req), classId, subjectId, d.unit, d.title, d.plannedFrom, d.plannedTo, total.mx + i + 1));
  });
  res.status(201).json({ added: clean.length });
});

const ownTopic = (req) => db.prepare(`${TOPIC_SQL} WHERE t.id = ? AND t.school_id = ?`).get(Number(req.params.id), sid(req));

r.put('/topics/:id', planner, (req, res) => {
  const t = ownTopic(req);
  if (!t) return res.status(404).json({ error: 'Topic not found.' });
  const { d, error } = readTopic(req.body);
  if (error) return res.status(400).json({ error });
  db.prepare('UPDATE syllabus_topics SET unit=?, title=?, planned_from=?, planned_to=? WHERE id=?').run(d.unit, d.title, d.plannedFrom, d.plannedTo, t.id);
  res.json(topicOut(ownTopic(req)));
});

r.delete('/topics/:id', planner, (req, res) => {
  const t = ownTopic(req);
  if (!t) return res.status(404).json({ error: 'Topic not found.' });
  db.prepare('DELETE FROM syllabus_topics WHERE id = ?').run(t.id);
  res.json({ ok: true });
});

// New order for one class-subject: { classId, subjectId, ids: [...] }
r.put('/order', planner, (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number) : [];
  const own = db.prepare('SELECT id FROM syllabus_topics WHERE class_id = ? AND subject_id = ? AND school_id = ?')
    .all(Number(req.body?.classId), Number(req.body?.subjectId), sid(req)).map((x) => x.id);
  if (ids.length !== own.length || ids.some((id) => !own.includes(id))) return res.status(400).json({ error: 'Invalid order.' });
  tx(() => ids.forEach((id, i) => db.prepare('UPDATE syllabus_topics SET sort_order = ? WHERE id = ?').run(i + 1, id)));
  res.json({ ok: true });
});

// Copy a plan to another class (e.g. Class 5 – A → Class 5 – B): { from: {classId, subjectId}, to: {classId, subjectId} }
r.post('/copy', planner, (req, res) => {
  const f = req.body?.from || {}; const t = req.body?.to || {};
  if (!pairOk(req, f.classId, f.subjectId) || !pairOk(req, t.classId, t.subjectId)) return res.status(400).json({ error: 'Both classes must take the subject.' });
  if (Number(f.classId) === Number(t.classId) && Number(f.subjectId) === Number(t.subjectId)) return res.status(400).json({ error: 'Choose a different class.' });
  if (db.prepare('SELECT 1 FROM syllabus_topics WHERE class_id = ? AND subject_id = ?').get(Number(t.classId), Number(t.subjectId))) {
    return res.status(409).json({ error: 'That class already has a plan for this subject. Delete it first or add topics by hand.' });
  }
  const src = db.prepare('SELECT * FROM syllabus_topics WHERE class_id = ? AND subject_id = ? ORDER BY sort_order, id').all(Number(f.classId), Number(f.subjectId));
  if (!src.length) return res.status(400).json({ error: 'Nothing to copy.' });
  tx(() => {
    const ins = db.prepare('INSERT INTO syllabus_topics (school_id, class_id, subject_id, unit, title, planned_from, planned_to, sort_order) VALUES (?,?,?,?,?,?,?,?)');
    src.forEach((x, i) => ins.run(sid(req), Number(t.classId), Number(t.subjectId), x.unit, x.title, x.planned_from, x.planned_to, i + 1));
  });
  res.status(201).json({ copied: src.length });
});

// ================= Syllabus Progress =================
// Summary per class-subject: planned topics, taught, how many should be done by today, status.
r.get('/progress', (req, res) => {
  const today = localDate();
  const ps = pairs(req);
  const stats = new Map(db.prepare(`SELECT class_id, subject_id, COUNT(*) AS total,
                                           SUM(CASE WHEN covered_on IS NOT NULL THEN 1 ELSE 0 END) AS covered,
                                           SUM(CASE WHEN planned_to IS NOT NULL AND planned_to < ? THEN 1 ELSE 0 END) AS due,
                                           MAX(covered_on) AS last
                                    FROM syllabus_topics WHERE school_id = ? GROUP BY class_id, subject_id`).all(today, sid(req))
    .map((x) => [`${x.class_id}|${x.subject_id}`, x]));
  res.json(ps.map((p) => {
    const s = stats.get(`${p.class_id}|${p.subject_id}`) || { total: 0, covered: 0, due: 0, last: null };
    const status = !s.total ? 'no_plan' : s.covered >= s.total ? 'done' : s.covered >= s.due ? 'on_track' : 'behind';
    return { classId: p.class_id, classLabel: label(p), subjectId: p.subject_id, subject: p.subject, teacher: p.teacher,
      total: s.total, covered: s.covered, due: s.due, behindBy: Math.max(0, s.due - s.covered), lastTaught: s.last, status,
      percent: s.total ? Math.round((s.covered / s.total) * 100) : 0 };
  }));
});

// Mark a topic taught / not taught: { covered: bool, coveredOn?, note? }
r.put('/topics/:id/progress', (req, res) => {
  const t = ownTopic(req);
  if (!t || !pairOk(req, t.class_id, t.subject_id)) return res.status(404).json({ error: 'Topic not found.' });
  if (req.body?.covered) {
    const on = req.body?.coveredOn || localDate();
    if (!isDate(on) || on > localDate()) return res.status(400).json({ error: 'The date taught must be today or earlier.' });
    db.prepare('UPDATE syllabus_topics SET covered_on = ?, covered_by = ?, note = ? WHERE id = ?').run(on, req.user.uid, str(req.body?.note, 300) || null, t.id);
  } else {
    db.prepare('UPDATE syllabus_topics SET covered_on = NULL, covered_by = NULL, note = NULL WHERE id = ?').run(t.id);
  }
  res.json(topicOut(ownTopic(req)));
});

export default r;
