// Homework, Classwork & Assignments (ERP side).
// The principal and users with "academics" may post for any class/subject; other users with "homework"
// (teachers) only for the class-subjects they teach or the class they are class teacher of.
import { Router } from 'express';
import { db, tx } from '../db.js';
import { requirePerm, can } from '../perms.js';

const r = Router();
r.use(requirePerm('homework'));

export const TYPES = ['homework', 'classwork', 'assignment'];
const pad = (n) => String(n).padStart(2, '0');
const localDate = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const str = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const label = (c) => (c.section ? `${c.class_name} – ${c.section}` : c.class_name);
const sid = (req) => req.user.schoolId;
const fullAccess = (u) => can(u, 'academics');

/** [{classId, classLabel, subjectId, subject}] this user may post for. */
function allowedPairs(req) {
  const rows = db.prepare(`SELECT c.id AS class_id, c.class_name, c.section, c.class_teacher_id, s.id AS subject_id, s.name AS subject, cs.teacher_id
                           FROM class_subjects cs JOIN classes c ON c.id = cs.class_id JOIN subjects s ON s.id = cs.subject_id
                           WHERE cs.school_id = ? ORDER BY c.class_name, c.section, s.name`).all(sid(req));
  const mine = fullAccess(req.user) ? rows
    : rows.filter((x) => req.user.staffId && (x.teacher_id === req.user.staffId || x.class_teacher_id === req.user.staffId));
  return mine.map((x) => ({ classId: x.class_id, classLabel: label(x), subjectId: x.subject_id, subject: x.subject }));
}
const mayPost = (req, classId, subjectId) => allowedPairs(req).some((p) => p.classId === classId && p.subjectId === subjectId);

function classStudents(classId) {
  const c = db.prepare('SELECT * FROM classes WHERE id = ?').get(classId);
  if (!c) return [];
  return db.prepare(`SELECT id, name, roll_no, admission_no FROM students WHERE school_id = ? AND status = 'active' AND class_name = ? AND (? = '' OR section = ?)
                     ORDER BY CASE WHEN roll_no GLOB '[0-9]*' THEN CAST(roll_no AS INTEGER) ELSE 1e9 END, name`).all(c.school_id, c.class_name, c.section, c.section);
}

const T_SELECT = `SELECT t.*, c.class_name, c.section, s.name AS subject, u.name AS by_name FROM tasks t
                  JOIN classes c ON c.id = t.class_id JOIN subjects s ON s.id = t.subject_id LEFT JOIN users u ON u.id = t.created_by`;
const taskOut = (t) => ({
  id: t.id, type: t.type, classId: t.class_id, classLabel: label(t), subjectId: t.subject_id, subject: t.subject, title: t.title,
  details: t.details, linkUrl: t.link_url, assignedOn: t.assigned_on, dueOn: t.due_on, by: t.by_name, createdBy: t.created_by,
});

r.get('/options', (req, res) => res.json({ pairs: allowedPairs(req), full: fullAccess(req.user) }));

// List (scoped to what the user may see: everything with "academics", else their own classes/subjects).
r.get('/', (req, res) => {
  const where = ['t.school_id = ?']; const args = [sid(req)];
  if (TYPES.includes(req.query.type)) { where.push('t.type = ?'); args.push(req.query.type); }
  if (Number(req.query.classId)) { where.push('t.class_id = ?'); args.push(Number(req.query.classId)); }
  if (isDate(req.query.from)) { where.push('t.assigned_on >= ?'); args.push(req.query.from); }
  if (isDate(req.query.to)) { where.push('t.assigned_on <= ?'); args.push(req.query.to); }
  let rows = db.prepare(`${T_SELECT} WHERE ${where.join(' AND ')} ORDER BY t.assigned_on DESC, t.id DESC LIMIT 300`).all(...args);
  if (!fullAccess(req.user)) {
    const ok = new Set(allowedPairs(req).map((p) => `${p.classId}:${p.subjectId}`));
    rows = rows.filter((t) => ok.has(`${t.class_id}:${t.subject_id}`));
  }
  const counts = db.prepare('SELECT task_id, SUM(student_done) AS student_done, SUM(CASE WHEN checked = ? THEN 1 ELSE 0 END) AS checked_done, SUM(CASE WHEN checked IS NOT NULL THEN 1 ELSE 0 END) AS checked FROM task_students GROUP BY task_id');
  const byTask = new Map(counts.all('done').map((x) => [x.task_id, x]));
  const sizes = new Map();
  res.json(rows.map((t) => {
    if (!sizes.has(t.class_id)) sizes.set(t.class_id, classStudents(t.class_id).length);
    const c = byTask.get(t.id) || {};
    return { ...taskOut(t), mine: t.created_by === req.user.uid, canEdit: fullAccess(req.user) || t.created_by === req.user.uid,
      students: sizes.get(t.class_id), studentDone: c.student_done || 0, checked: c.checked || 0, checkedDone: c.checked_done || 0 };
  }));
});

function readTask(b) {
  const d = {
    type: TYPES.includes(b?.type) ? b.type : null, classId: Number(b?.classId), subjectId: Number(b?.subjectId),
    title: str(b?.title, 150), details: str(b?.details, 4000) || null, linkUrl: str(b?.linkUrl, 500) || null,
    assignedOn: str(b?.assignedOn, 10) || localDate(), dueOn: str(b?.dueOn, 10) || null,
  };
  if (!d.type) return { error: 'Choose homework, classwork or assignment.' };
  if (!d.title) return { error: 'Enter a title.' };
  if (!isDate(d.assignedOn)) return { error: 'Invalid date.' };
  if (d.dueOn && (!isDate(d.dueOn) || d.dueOn < d.assignedOn)) return { error: 'The due date must be on or after the given date.' };
  if (d.linkUrl && !/^https?:\/\/[^\s]+$/i.test(d.linkUrl)) return { error: 'The link must start with http:// or https://' };
  return { d };
}

r.post('/', (req, res) => {
  const { d, error } = readTask(req.body);
  if (error) return res.status(400).json({ error });
  if (!mayPost(req, d.classId, d.subjectId)) return res.status(403).json({ error: "You can only post for classes and subjects you teach." });
  const info = db.prepare(`INSERT INTO tasks (school_id, type, class_id, subject_id, title, details, link_url, assigned_on, due_on, created_by)
                           VALUES (?,?,?,?,?,?,?,?,?,?)`).run(sid(req), d.type, d.classId, d.subjectId, d.title, d.details, d.linkUrl, d.assignedOn, d.dueOn, req.user.uid);
  res.status(201).json(taskOut(db.prepare(`${T_SELECT} WHERE t.id = ?`).get(Number(info.lastInsertRowid))));
});

const ownTask = (req) => db.prepare(`${T_SELECT} WHERE t.id = ? AND t.school_id = ?`).get(Number(req.params.id), sid(req));
const mayEdit = (req, t) => fullAccess(req.user) || t.created_by === req.user.uid;

r.put('/:id', (req, res) => {
  const t = ownTask(req);
  if (!t) return res.status(404).json({ error: 'Not found.' });
  if (!mayEdit(req, t)) return res.status(403).json({ error: 'Only the teacher who posted it (or the principal) can edit it.' });
  const { d, error } = readTask(req.body);
  if (error) return res.status(400).json({ error });
  if (!mayPost(req, d.classId, d.subjectId)) return res.status(403).json({ error: "You can only post for classes and subjects you teach." });
  db.prepare('UPDATE tasks SET type=?, class_id=?, subject_id=?, title=?, details=?, link_url=?, assigned_on=?, due_on=? WHERE id=?')
    .run(d.type, d.classId, d.subjectId, d.title, d.details, d.linkUrl, d.assignedOn, d.dueOn, t.id);
  res.json(taskOut(ownTask(req)));
});

r.delete('/:id', (req, res) => {
  const t = ownTask(req);
  if (!t) return res.status(404).json({ error: 'Not found.' });
  if (!mayEdit(req, t)) return res.status(403).json({ error: 'Only the teacher who posted it (or the principal) can delete it.' });
  db.prepare('DELETE FROM tasks WHERE id = ?').run(t.id);
  res.json({ ok: true });
});

// One task with every student's status (for checking).
r.get('/:id', (req, res) => {
  const t = ownTask(req);
  if (!t || (!fullAccess(req.user) && !mayPost(req, t.class_id, t.subject_id))) return res.status(404).json({ error: 'Not found.' });
  const status = new Map(db.prepare('SELECT * FROM task_students WHERE task_id = ?').all(t.id).map((x) => [x.student_id, x]));
  res.json({ ...taskOut(t), students: classStudents(t.class_id).map((s) => ({ id: s.id, name: s.name, rollNo: s.roll_no, admissionNo: s.admission_no,
    studentDone: !!status.get(s.id)?.student_done, checked: status.get(s.id)?.checked ?? null, remark: status.get(s.id)?.remark ?? '' })) });
});

// Teacher checks: { records: [{studentId, checked: 'done'|'incomplete'|'not_done'|null, remark}] }
r.put('/:id/check', (req, res) => {
  const t = ownTask(req);
  if (!t || (!fullAccess(req.user) && !mayPost(req, t.class_id, t.subject_id))) return res.status(404).json({ error: 'Not found.' });
  const records = Array.isArray(req.body?.records) ? req.body.records : [];
  const ids = new Set(classStudents(t.class_id).map((s) => s.id));
  for (const x of records) {
    if (!ids.has(Number(x?.studentId))) return res.status(400).json({ error: 'A student in the list is not in this class.' });
    if (x.checked !== null && !['done', 'incomplete', 'not_done'].includes(x.checked)) return res.status(400).json({ error: 'Invalid status.' });
  }
  tx(() => {
    const up = db.prepare(`INSERT INTO task_students (task_id, student_id, checked, remark) VALUES (?,?,?,?)
      ON CONFLICT (task_id, student_id) DO UPDATE SET checked = excluded.checked, remark = excluded.remark, updated_at = datetime('now')`);
    for (const x of records) up.run(t.id, Number(x.studentId), x.checked, str(x.remark, 200) || null);
  });
  res.json({ ok: true });
});

export default r;
