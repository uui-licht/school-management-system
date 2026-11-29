// Exams & Results (Academics): exams, papers per class, marks entry, grading scale, results with positions.
import { Router } from 'express';
import { db, tx } from '../db.js';
import { requirePerm } from '../perms.js';

const r = Router();
r.use(requirePerm('academics'));

const sid = (req) => req.user.schoolId;
const str = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const label = (c) => (c.section ? `${c.class_name} – ${c.section}` : c.class_name);

// Common Pakistani board-style scale; schools can edit it.
const DEFAULT_SCALE = [
  { minPct: 90, grade: 'A+', remark: 'Outstanding' }, { minPct: 80, grade: 'A', remark: 'Excellent' },
  { minPct: 70, grade: 'B', remark: 'Very Good' }, { minPct: 60, grade: 'C', remark: 'Good' },
  { minPct: 50, grade: 'D', remark: 'Satisfactory' }, { minPct: 40, grade: 'E', remark: 'Needs Improvement' },
  { minPct: 0, grade: 'F', remark: 'Fail' },
];
function scaleOf(schoolId) {
  const rows = db.prepare('SELECT min_pct, grade, remark FROM grade_scale WHERE school_id = ? ORDER BY min_pct DESC').all(schoolId);
  return rows.length ? rows.map((x) => ({ minPct: x.min_pct, grade: x.grade, remark: x.remark })) : DEFAULT_SCALE;
}
const gradeFor = (scale, pct) => scale.find((g) => pct >= g.minPct) || scale[scale.length - 1];

// ================= Grading scale =================
r.get('/grading', (req, res) => res.json({ scale: scaleOf(sid(req)), isDefault: !db.prepare('SELECT 1 FROM grade_scale WHERE school_id = ?').get(sid(req)) }));
r.put('/grading', (req, res) => {
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  if (items.length < 2 || items.length > 15) return res.status(400).json({ error: 'Use between 2 and 15 grades.' });
  const clean = items.map((g) => ({ minPct: Number(g?.minPct), grade: str(g?.grade, 5), remark: str(g?.remark, 40) || null }));
  for (const g of clean) {
    if (!g.grade) return res.status(400).json({ error: 'Every band needs a grade.' });
    if (!(g.minPct >= 0 && g.minPct <= 100)) return res.status(400).json({ error: `Minimum % for ${g.grade} must be 0–100.` });
  }
  if (new Set(clean.map((g) => g.minPct)).size !== clean.length) return res.status(400).json({ error: 'Two grades have the same minimum %.' });
  if (!clean.some((g) => g.minPct === 0)) return res.status(400).json({ error: 'One grade must start at 0% (the lowest band).' });
  tx(() => {
    db.prepare('DELETE FROM grade_scale WHERE school_id = ?').run(sid(req));
    const ins = db.prepare('INSERT INTO grade_scale (school_id, min_pct, grade, remark) VALUES (?,?,?,?)');
    for (const g of clean) ins.run(sid(req), g.minPct, g.grade, g.remark);
  });
  res.json({ scale: scaleOf(sid(req)) });
});

// ================= Exams =================
const examOut = (e) => ({ id: e.id, name: e.name, startDate: e.start_date, endDate: e.end_date, published: !!e.published,
  papers: e.papers ?? undefined, classes: e.classes ?? undefined, marksEntered: e.marks ?? undefined });

r.get('/', (req, res) => {
  const rows = db.prepare(`SELECT e.*, (SELECT COUNT(*) FROM exam_papers p WHERE p.exam_id = e.id) AS papers,
                                 (SELECT COUNT(DISTINCT class_id) FROM exam_papers p WHERE p.exam_id = e.id) AS classes,
                                 (SELECT COUNT(*) FROM exam_marks m JOIN exam_papers p ON p.id = m.paper_id WHERE p.exam_id = e.id) AS marks
                           FROM exams e WHERE e.school_id = ? ORDER BY COALESCE(e.start_date, e.created_at) DESC`).all(sid(req));
  res.json(rows.map(examOut));
});

function readExam(b) {
  const d = { name: str(b?.name, 80), startDate: str(b?.startDate, 10) || null, endDate: str(b?.endDate, 10) || null };
  if (!d.name) return { error: 'Enter the exam name.' };
  if (d.startDate && !isDate(d.startDate)) return { error: 'Invalid start date.' };
  if (d.endDate && !isDate(d.endDate)) return { error: 'Invalid end date.' };
  if (d.startDate && d.endDate && d.endDate < d.startDate) return { error: 'End date is before start date.' };
  return { d };
}
r.post('/', (req, res) => {
  const { d, error } = readExam(req.body);
  if (error) return res.status(400).json({ error });
  if (db.prepare('SELECT 1 FROM exams WHERE school_id = ? AND name = ? COLLATE NOCASE').get(sid(req), d.name)) return res.status(409).json({ error: `"${d.name}" already exists.` });
  const info = db.prepare('INSERT INTO exams (school_id, name, start_date, end_date) VALUES (?,?,?,?)').run(sid(req), d.name, d.startDate, d.endDate);
  res.status(201).json(examOut(db.prepare('SELECT * FROM exams WHERE id = ?').get(Number(info.lastInsertRowid))));
});

const getExam = (req, id = req.params.id) => db.prepare('SELECT * FROM exams WHERE id = ? AND school_id = ?').get(Number(id), sid(req));

r.put('/:id', (req, res) => {
  const e = getExam(req);
  if (!e) return res.status(404).json({ error: 'Exam not found.' });
  if (req.body?.published !== undefined && Object.keys(req.body).length === 1) {
    db.prepare('UPDATE exams SET published = ? WHERE id = ?').run(req.body.published ? 1 : 0, e.id);
    return res.json(examOut(getExam(req)));
  }
  const { d, error } = readExam(req.body);
  if (error) return res.status(400).json({ error });
  if (db.prepare('SELECT 1 FROM exams WHERE school_id = ? AND name = ? COLLATE NOCASE AND id <> ?').get(sid(req), d.name, e.id)) return res.status(409).json({ error: `"${d.name}" already exists.` });
  db.prepare('UPDATE exams SET name = ?, start_date = ?, end_date = ? WHERE id = ?').run(d.name, d.startDate, d.endDate, e.id);
  res.json(examOut(getExam(req)));
});

r.delete('/:id', (req, res) => {
  if (req.user.role !== 'principal') return res.status(403).json({ error: 'Only the principal can delete exams.' });
  const e = getExam(req);
  if (!e) return res.status(404).json({ error: 'Exam not found.' });
  db.prepare('DELETE FROM exams WHERE id = ?').run(e.id); // papers and marks go with it
  res.json({ ok: true });
});

// Exam overview: classes and their papers.
r.get('/:id', (req, res) => {
  const e = getExam(req);
  if (!e) return res.status(404).json({ error: 'Exam not found.' });
  const classes = db.prepare('SELECT * FROM classes WHERE school_id = ?').all(sid(req));
  const papers = db.prepare(`SELECT p.*, s.name AS subject,
                               (SELECT COUNT(*) FROM exam_marks m WHERE m.paper_id = p.id) AS entered
                             FROM exam_papers p JOIN subjects s ON s.id = p.subject_id WHERE p.exam_id = ? ORDER BY s.name`).all(e.id);
  res.json({
    ...examOut(e),
    classes: classes.map((c) => ({
      id: c.id, label: label(c), className: c.class_name, section: c.section || null,
      students: classStudents(c).length,
      papers: papers.filter((p) => p.class_id === c.id).map((p) => ({ id: p.id, subjectId: p.subject_id, subject: p.subject, totalMarks: p.total_marks,
        passMarks: p.pass_marks, date: p.paper_date, entered: p.entered })),
    })),
  });
});

function classStudents(c) {
  return db.prepare(`SELECT id, admission_no, roll_no, name, father_name, gender FROM students
                     WHERE school_id = ? AND status = 'active' AND class_name = ? AND (? = '' OR section = ?)
                     ORDER BY CASE WHEN roll_no GLOB '[0-9]*' THEN CAST(roll_no AS INTEGER) ELSE 1e9 END, name`)
    .all(c.school_id, c.class_name, c.section, c.section);
}

// Set a class's papers for this exam: { classId, items: [{subjectId, totalMarks, passMarks, date}] }
r.put('/:id/papers', (req, res) => {
  const e = getExam(req);
  if (!e) return res.status(404).json({ error: 'Exam not found.' });
  const c = db.prepare('SELECT * FROM classes WHERE id = ? AND school_id = ?').get(Number(req.body?.classId), sid(req));
  if (!c) return res.status(404).json({ error: 'Class not found.' });
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  if (items.length > 30) return res.status(400).json({ error: 'Too many papers.' });
  const seen = new Set();
  for (const it of items) {
    const s = db.prepare('SELECT name FROM subjects WHERE id = ? AND school_id = ?').get(Number(it?.subjectId), sid(req));
    if (!s) return res.status(400).json({ error: 'Unknown subject.' });
    if (seen.has(Number(it.subjectId))) return res.status(400).json({ error: `${s.name} is listed twice.` });
    seen.add(Number(it.subjectId));
    const t = Number(it.totalMarks), p = Number(it.passMarks);
    if (!(Number.isInteger(t) && t >= 1 && t <= 1000)) return res.status(400).json({ error: `Total marks for ${s.name} must be 1–1000.` });
    if (!(Number.isInteger(p) && p >= 0 && p <= t)) return res.status(400).json({ error: `Pass marks for ${s.name} must be 0–${t}.` });
    if (it.date && !isDate(it.date)) return res.status(400).json({ error: `Invalid date for ${s.name}.` });
  }
  const existing = db.prepare('SELECT * FROM exam_papers WHERE exam_id = ? AND class_id = ?').all(e.id, c.id);
  // Lowering total marks below marks already entered would make results wrong.
  for (const it of items) {
    const old = existing.find((x) => x.subject_id === Number(it.subjectId));
    if (old) {
      const max = db.prepare('SELECT MAX(obtained) AS m FROM exam_marks WHERE paper_id = ?').get(old.id).m;
      if (max !== null && max > Number(it.totalMarks)) return res.status(409).json({ error: `Some students already have ${max} marks in this paper, more than the new total.` });
    }
  }
  tx(() => {
    for (const old of existing) if (!seen.has(old.subject_id)) db.prepare('DELETE FROM exam_papers WHERE id = ?').run(old.id); // removes its marks
    const up = db.prepare(`INSERT INTO exam_papers (school_id, exam_id, class_id, subject_id, total_marks, pass_marks, paper_date) VALUES (?,?,?,?,?,?,?)
      ON CONFLICT (exam_id, class_id, subject_id) DO UPDATE SET total_marks = excluded.total_marks, pass_marks = excluded.pass_marks, paper_date = excluded.paper_date`);
    for (const it of items) up.run(sid(req), e.id, c.id, Number(it.subjectId), Number(it.totalMarks), Number(it.passMarks), it.date || null);
  });
  res.json({ ok: true });
});

// ================= Marks entry =================
const getPaper = (req) => db.prepare(`SELECT p.*, s.name AS subject, c.class_name, c.section, c.school_id AS c_school
                                      FROM exam_papers p JOIN subjects s ON s.id = p.subject_id JOIN classes c ON c.id = p.class_id
                                      WHERE p.id = ? AND p.school_id = ?`).get(Number(req.params.paperId), sid(req));

r.get('/papers/:paperId/marks', (req, res) => {
  const p = getPaper(req);
  if (!p) return res.status(404).json({ error: 'Paper not found.' });
  const students = classStudents({ school_id: p.c_school, class_name: p.class_name, section: p.section });
  const marks = new Map(db.prepare('SELECT student_id, obtained, absent FROM exam_marks WHERE paper_id = ?').all(p.id).map((m) => [m.student_id, m]));
  res.json({
    paper: { id: p.id, examId: p.exam_id, classId: p.class_id, subject: p.subject, className: label(p), totalMarks: p.total_marks, passMarks: p.pass_marks, date: p.paper_date },
    students: students.map((s) => ({ id: s.id, name: s.name, admissionNo: s.admission_no, rollNo: s.roll_no,
      obtained: marks.get(s.id)?.obtained ?? null, absent: !!marks.get(s.id)?.absent, entered: marks.has(s.id) })),
  });
});

// Save marks: { records: [{studentId, obtained (number|null), absent}] } — a row with neither clears that student's entry.
r.put('/papers/:paperId/marks', (req, res) => {
  const p = getPaper(req);
  if (!p) return res.status(404).json({ error: 'Paper not found.' });
  const records = Array.isArray(req.body?.records) ? req.body.records : [];
  if (records.length > 1000) return res.status(400).json({ error: 'Too many rows.' });
  const allowed = new Set(classStudents({ school_id: p.c_school, class_name: p.class_name, section: p.section }).map((s) => s.id));
  for (const x of records) {
    if (!allowed.has(Number(x?.studentId))) return res.status(400).json({ error: 'A student in the list is not in this class.' });
    if (x.absent) continue;
    if (x.obtained === null || x.obtained === '' || x.obtained === undefined) continue;
    const n = Number(x.obtained);
    if (!(Number.isFinite(n) && n >= 0 && n <= p.total_marks && Math.round(n * 2) === n * 2)) {
      return res.status(400).json({ error: `Marks must be between 0 and ${p.total_marks} (halves allowed).` });
    }
  }
  const saved = tx(() => {
    let n = 0;
    const up = db.prepare(`INSERT INTO exam_marks (school_id, paper_id, student_id, obtained, absent, entered_by) VALUES (?,?,?,?,?,?)
      ON CONFLICT (paper_id, student_id) DO UPDATE SET obtained = excluded.obtained, absent = excluded.absent, entered_by = excluded.entered_by, updated_at = datetime('now')`);
    const del = db.prepare('DELETE FROM exam_marks WHERE paper_id = ? AND student_id = ?');
    for (const x of records) {
      const blank = !x.absent && (x.obtained === null || x.obtained === '' || x.obtained === undefined);
      if (blank) del.run(p.id, Number(x.studentId));
      else { up.run(sid(req), p.id, Number(x.studentId), x.absent ? null : Number(x.obtained), x.absent ? 1 : 0, req.user.uid); n++; }
    }
    return n;
  });
  res.json({ ok: true, saved });
});

// ================= Results =================
export function buildResults(req, e, c) {
  const scale = scaleOf(sid(req));
  const papers = db.prepare(`SELECT p.*, s.name AS subject FROM exam_papers p JOIN subjects s ON s.id = p.subject_id
                             WHERE p.exam_id = ? AND p.class_id = ? ORDER BY s.name`).all(e.id, c.id);
  const students = classStudents(c);
  const marks = papers.length
    ? db.prepare(`SELECT paper_id, student_id, obtained, absent FROM exam_marks WHERE paper_id IN (${papers.map(() => '?').join(',')})`).all(...papers.map((p) => p.id))
    : [];
  const total = papers.reduce((a, p) => a + p.total_marks, 0);
  const rows = students.map((s) => {
    let obtained = 0; let failed = 0; let missing = 0;
    const subjects = papers.map((p) => {
      const m = marks.find((x) => x.paper_id === p.id && x.student_id === s.id);
      if (!m) { missing++; return { paperId: p.id, subject: p.subject, total: p.total_marks, pass: p.pass_marks, obtained: null, absent: false, status: 'missing' }; }
      const got = m.absent ? 0 : m.obtained;
      obtained += got;
      const pass = !m.absent && got >= p.pass_marks;
      if (!pass) failed++;
      const pct = (got / p.total_marks) * 100;
      return { paperId: p.id, subject: p.subject, total: p.total_marks, pass: p.pass_marks, obtained: m.absent ? null : got, absent: !!m.absent,
        status: pass ? 'pass' : 'fail', grade: m.absent ? 'Abs' : gradeFor(scale, pct).grade };
    });
    const pct = total ? Math.round((obtained / total) * 10000) / 100 : 0;
    const g = gradeFor(scale, pct);
    return { student: { id: s.id, name: s.name, fatherName: s.father_name, admissionNo: s.admission_no, rollNo: s.roll_no },
      subjects, obtained, total, percentage: pct, grade: missing ? null : g.grade, remark: missing ? null : g.remark,
      result: missing ? 'incomplete' : failed ? 'fail' : 'pass', failedSubjects: failed, missing };
  });
  // Position by total among complete results (ties share a position: 1, 2, 2, 4).
  const ranked = rows.filter((x) => x.result !== 'incomplete').sort((a, b) => b.obtained - a.obtained);
  ranked.forEach((x, i) => { x.position = i > 0 && ranked[i - 1].obtained === x.obtained ? ranked[i - 1].position : i + 1; });
  const complete = rows.filter((x) => x.result !== 'incomplete');
  return {
    exam: examOut(e), class: { id: c.id, label: label(c) }, papers: papers.map((p) => ({ id: p.id, subject: p.subject, total: p.total_marks, pass: p.pass_marks })),
    total, scale, rows,
    summary: { students: rows.length, complete: complete.length, passed: complete.filter((x) => x.result === 'pass').length,
      failed: complete.filter((x) => x.result === 'fail').length,
      average: complete.length ? Math.round((complete.reduce((a, x) => a + x.percentage, 0) / complete.length) * 100) / 100 : null,
      highest: complete.length ? Math.max(...complete.map((x) => x.percentage)) : null },
  };
}

r.get('/:id/results', (req, res) => {
  const e = getExam(req);
  if (!e) return res.status(404).json({ error: 'Exam not found.' });
  const c = db.prepare('SELECT * FROM classes WHERE id = ? AND school_id = ?').get(Number(req.query.classId), sid(req));
  if (!c) return res.status(404).json({ error: 'Class not found.' });
  res.json(buildResults(req, e, c));
});

export default r;
