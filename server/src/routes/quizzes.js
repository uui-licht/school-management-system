// Live Quizzes. Teachers (ERP, /api/quizzes; same access rule as homework) create auto-graded quizzes
// for a class & subject with an open/close window and optional time limit. Students take them in the app
// (portal.js uses the helpers below). The server keeps the clock: answers are saved as the student goes,
// and anything still open after the deadline is graded with the answers saved so far.
import { Router } from 'express';
import { db, tx } from '../db.js';
import { requirePerm, can } from '../perms.js';

db.exec(`CREATE TABLE IF NOT EXISTS quizzes (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  school_id    TEXT NOT NULL REFERENCES schools(school_id) ON DELETE CASCADE,
  class_id     INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  subject_id   INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  title        TEXT NOT NULL,
  instructions TEXT,
  opens_at     TEXT NOT NULL,            -- 'YYYY-MM-DD HH:MM' school (server) local time
  closes_at    TEXT NOT NULL,
  time_limit   INTEGER,                  -- minutes; NULL = until it closes
  shuffle      INTEGER NOT NULL DEFAULT 1,
  show_answers TEXT NOT NULL DEFAULT 'after_close' CHECK (show_answers IN ('after_submit','after_close','never')),
  status       TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
  created_by   INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS quiz_questions (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  quiz_id    INTEGER NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  type       TEXT NOT NULL CHECK (type IN ('mcq','truefalse')),
  text       TEXT NOT NULL,
  options    TEXT NOT NULL,              -- JSON array of strings
  correct    INTEGER NOT NULL,           -- index into options
  marks      INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS quiz_attempts (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  quiz_id      INTEGER NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  student_id   INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  user_id      INTEGER REFERENCES users(id) ON DELETE SET NULL,
  started_at   TEXT NOT NULL,            -- ISO timestamp (UTC), server clock
  deadline     TEXT NOT NULL,            -- ISO timestamp (UTC)
  q_order      TEXT NOT NULL,            -- JSON [questionId…] as shown to this student
  answers      TEXT NOT NULL DEFAULT '{}', -- JSON {questionId: optionIndex}
  submitted_at TEXT,
  score        INTEGER,
  total        INTEGER,
  UNIQUE (quiz_id, student_id)
);`);

const pad = (n) => String(n).padStart(2, '0');
/** School local time as 'YYYY-MM-DD HH:MM' (the server runs in the school's time zone). */
export const nowLocal = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
/** 'YYYY-MM-DD HH:MM' (local) → Date */
const localToDate = (s) => { const [d, t] = s.split(' '); const [y, m, dd] = d.split('-').map(Number); const [h, mi] = t.split(':').map(Number); return new Date(y, m - 1, dd, h, mi); };
const DT_RE = /^\d{4}-\d{2}-\d{2}[ T]([01]\d|2[0-3]):[0-5]\d$/;
const normDT = (v) => (typeof v === 'string' && DT_RE.test(v.trim()) ? v.trim().replace('T', ' ') : null);
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const label = (c) => (c.section ? `${c.class_name} – ${c.section}` : c.class_name);
const GRACE_MS = 30_000; // network delay allowance when saving the last answers

export function quizState(q, now = nowLocal()) {
  if (q.status !== 'published') return 'draft';
  if (now < q.opens_at) return 'upcoming';
  if (now >= q.closes_at) return 'closed';
  return 'open';
}
const QUIZ_SQL = `SELECT q.*, s.name AS subject, c.class_name, c.section, u.name AS by_name,
                  (SELECT COUNT(*) FROM quiz_questions x WHERE x.quiz_id = q.id) AS questions,
                  (SELECT COALESCE(SUM(marks),0) FROM quiz_questions x WHERE x.quiz_id = q.id) AS total_marks
                  FROM quizzes q JOIN subjects s ON s.id = q.subject_id JOIN classes c ON c.id = q.class_id LEFT JOIN users u ON u.id = q.created_by`;
export const quizOut = (q) => ({ id: q.id, classId: q.class_id, subjectId: q.subject_id, subject: q.subject, classLabel: label(q), title: q.title,
  instructions: q.instructions, opensAt: q.opens_at, closesAt: q.closes_at, timeLimit: q.time_limit, shuffle: !!q.shuffle, showAnswers: q.show_answers,
  status: q.status, state: quizState(q), questions: q.questions, totalMarks: q.total_marks, by: q.by_name ?? null });
const questionsOf = (quizId) => db.prepare('SELECT * FROM quiz_questions WHERE quiz_id = ? ORDER BY sort_order, id').all(quizId)
  .map((x) => ({ id: x.id, type: x.type, text: x.text, options: JSON.parse(x.options), correct: x.correct, marks: x.marks }));

/** Grades and closes an attempt (idempotent). */
export function finalize(a) {
  if (a.submitted_at) return a;
  const qs = questionsOf(a.quiz_id);
  const ans = JSON.parse(a.answers || '{}');
  const score = qs.reduce((s, q) => s + (ans[q.id] === q.correct ? q.marks : 0), 0);
  const total = qs.reduce((s, q) => s + q.marks, 0);
  const at = new Date(Math.min(Date.now(), Date.parse(a.deadline))).toISOString();
  db.prepare('UPDATE quiz_attempts SET submitted_at = ?, score = ?, total = ? WHERE id = ? AND submitted_at IS NULL').run(at, score, total, a.id);
  return db.prepare('SELECT * FROM quiz_attempts WHERE id = ?').get(a.id);
}
/** Finalizes the attempt if its time is up. */
export function expireIfDue(a) {
  if (a && !a.submitted_at && Date.now() > Date.parse(a.deadline) + GRACE_MS) return finalize(a);
  return a;
}

// ---------- student side (used by portal.js) ----------
export function studentQuizzes(student, classId) {
  const qs = db.prepare(`${QUIZ_SQL} WHERE q.class_id = ? AND q.status = 'published' ORDER BY q.opens_at DESC LIMIT 200`).all(classId);
  return qs.map((q) => {
    let a = db.prepare('SELECT * FROM quiz_attempts WHERE quiz_id = ? AND student_id = ?').get(q.id, student.id);
    a = expireIfDue(a);
    return { ...quizOut(q), attempt: a ? { started: true, submitted: !!a.submitted_at, score: a.score, total: a.total, deadline: a.deadline } : null };
  });
}

/** What the student sees while taking a quiz: questions WITHOUT the correct answers. */
export function attemptView(q, a) {
  const byId = new Map(questionsOf(q.id).map((x) => [x.id, x]));
  const order = JSON.parse(a.q_order).filter((id) => byId.has(id));
  return { quiz: quizOut(q), deadline: a.deadline, serverNow: new Date().toISOString(), answers: JSON.parse(a.answers || '{}'),
    questions: order.map((id) => { const x = byId.get(id); return { id: x.id, type: x.type, text: x.text, options: x.options, marks: x.marks }; }) };
}

/** Result after submission; correct answers only when the quiz's setting allows it. */
export function resultView(q, a) {
  const reveal = q.show_answers === 'after_submit' || (q.show_answers === 'after_close' && quizState(q) === 'closed');
  const ans = JSON.parse(a.answers || '{}');
  const byId = new Map(questionsOf(q.id).map((x) => [x.id, x]));
  const order = JSON.parse(a.q_order).filter((id) => byId.has(id));
  return { quiz: quizOut(q), score: a.score, total: a.total, submittedAt: a.submitted_at, answersShown: reveal,
    answersNote: reveal ? null : q.show_answers === 'never' ? 'Your teacher has chosen not to show the answers.' : 'Answers are shown after the quiz closes.',
    questions: order.map((id) => { const x = byId.get(id); return { id: x.id, text: x.text, options: x.options, marks: x.marks, chosen: ans[x.id] ?? null,
      ...(reveal && { correct: x.correct, right: ans[x.id] === x.correct }) }; }) };
}

export function startAttempt(q, student, userId) {
  const existing = db.prepare('SELECT * FROM quiz_attempts WHERE quiz_id = ? AND student_id = ?').get(q.id, student.id);
  if (existing) return expireIfDue(existing);
  const ids = questionsOf(q.id).map((x) => x.id);
  if (q.shuffle) for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  const start = Date.now();
  const end = Math.min(localToDate(q.closes_at).getTime(), q.time_limit ? start + q.time_limit * 60_000 : Infinity);
  const info = db.prepare('INSERT INTO quiz_attempts (quiz_id, student_id, user_id, started_at, deadline, q_order) VALUES (?,?,?,?,?,?)')
    .run(q.id, student.id, userId, new Date(start).toISOString(), new Date(end).toISOString(), JSON.stringify(ids));
  return db.prepare('SELECT * FROM quiz_attempts WHERE id = ?').get(Number(info.lastInsertRowid));
}

/** Save answers {questionId: index}. Returns {error} after the deadline. */
export function saveAnswers(a, answers) {
  if (a.submitted_at) return { error: 'This quiz is already submitted.' };
  if (Date.now() > Date.parse(a.deadline) + GRACE_MS) return { error: 'Time is up.' };
  const valid = new Map(questionsOf(a.quiz_id).map((x) => [x.id, x.options.length]));
  const cur = JSON.parse(a.answers || '{}');
  for (const [k, v] of Object.entries(answers && typeof answers === 'object' ? answers : {})) {
    const n = valid.get(Number(k));
    if (n !== undefined && Number.isInteger(v) && v >= 0 && v < n) cur[k] = v;
  }
  db.prepare('UPDATE quiz_attempts SET answers = ? WHERE id = ?').run(JSON.stringify(cur), a.id);
  return { ok: true };
}
export const getQuiz = (id) => db.prepare(`${QUIZ_SQL} WHERE q.id = ?`).get(Number(id));

// ================= ERP (teachers) =================
const r = Router();
r.use(requirePerm('homework'));
const sid = (req) => req.user.schoolId;

function pairs(req) {
  const rows = db.prepare(`SELECT c.id AS class_id, c.class_name, c.section, c.class_teacher_id, s.id AS subject_id, s.name AS subject, cs.teacher_id
                           FROM class_subjects cs JOIN classes c ON c.id = cs.class_id JOIN subjects s ON s.id = cs.subject_id
                           WHERE cs.school_id = ? ORDER BY c.class_name, c.section, s.name`).all(sid(req));
  return can(req.user, 'academics') ? rows : rows.filter((x) => req.user.staffId && (x.teacher_id === req.user.staffId || x.class_teacher_id === req.user.staffId));
}
const pairOk = (req, c, s) => pairs(req).some((p) => p.class_id === Number(c) && p.subject_id === Number(s));
const ownQuiz = (req) => { const q = db.prepare(`${QUIZ_SQL} WHERE q.id = ? AND q.school_id = ?`).get(Number(req.params.id), sid(req)); return q && pairOk(req, q.class_id, q.subject_id) ? q : null; };
const attemptsOf = (quizId) => db.prepare('SELECT COUNT(*) AS n FROM quiz_attempts WHERE quiz_id = ?').get(quizId).n;

r.get('/options', (req, res) => res.json(pairs(req).map((p) => ({ classId: p.class_id, classLabel: label(p), subjectId: p.subject_id, subject: p.subject }))));

r.get('/', (req, res) => {
  const ps = pairs(req);
  const rows = db.prepare(`${QUIZ_SQL} WHERE q.school_id = ? ORDER BY q.opens_at DESC LIMIT 300`).all(sid(req))
    .filter((q) => ps.some((p) => p.class_id === q.class_id && p.subject_id === q.subject_id));
  res.json(rows.map((q) => ({ ...quizOut(q), attempts: attemptsOf(q.id),
    submitted: db.prepare('SELECT COUNT(*) AS n FROM quiz_attempts WHERE quiz_id = ? AND submitted_at IS NOT NULL').get(q.id).n })));
});

function readQuiz(b) {
  const d = { title: str(b?.title, 150), instructions: str(b?.instructions, 1000) || null, opensAt: normDT(b?.opensAt), closesAt: normDT(b?.closesAt),
    timeLimit: b?.timeLimit ? Number(b.timeLimit) : null, shuffle: b?.shuffle !== false,
    showAnswers: ['after_submit', 'after_close', 'never'].includes(b?.showAnswers) ? b.showAnswers : 'after_close' };
  if (!d.title) return { error: 'Enter a title.' };
  if (!d.opensAt || !d.closesAt) return { error: 'Set when the quiz opens and closes.' };
  if (d.closesAt <= d.opensAt) return { error: 'The quiz must close after it opens.' };
  if (d.timeLimit !== null && !(Number.isInteger(d.timeLimit) && d.timeLimit >= 1 && d.timeLimit <= 300)) return { error: 'Time limit must be 1–300 minutes.' };
  const qs = Array.isArray(b?.questions) ? b.questions : [];
  if (qs.length > 100) return { error: 'At most 100 questions.' };
  d.questions = [];
  for (const [i, q] of qs.entries()) {
    const type = q?.type === 'truefalse' ? 'truefalse' : 'mcq';
    const text = str(q?.text, 1000);
    const options = type === 'truefalse' ? ['True', 'False'] : (Array.isArray(q?.options) ? q.options : []).map((o) => str(o, 300)).filter(Boolean);
    const correct = Number(q?.correct); const marks = Number(q?.marks ?? 1);
    if (!text) return { error: `Question ${i + 1}: write the question.` };
    if (options.length < 2 || options.length > 6) return { error: `Question ${i + 1}: give 2–6 options.` };
    if (!(Number.isInteger(correct) && correct >= 0 && correct < options.length)) return { error: `Question ${i + 1}: choose the correct answer.` };
    if (!(Number.isInteger(marks) && marks >= 1 && marks <= 20)) return { error: `Question ${i + 1}: marks must be 1–20.` };
    d.questions.push({ type, text, options, correct, marks });
  }
  d.status = b?.status === 'published' ? 'published' : 'draft';
  if (d.status === 'published' && !d.questions.length) return { error: 'Add at least one question before publishing.' };
  return { d };
}
function writeQuestions(quizId, qs) {
  db.prepare('DELETE FROM quiz_questions WHERE quiz_id = ?').run(quizId);
  const ins = db.prepare('INSERT INTO quiz_questions (quiz_id, sort_order, type, text, options, correct, marks) VALUES (?,?,?,?,?,?,?)');
  qs.forEach((q, i) => ins.run(quizId, i + 1, q.type, q.text, JSON.stringify(q.options), q.correct, q.marks));
}

r.post('/', (req, res) => {
  const b = req.body || {};
  if (!pairOk(req, b.classId, b.subjectId)) return res.status(403).json({ error: 'You can only create quizzes for classes and subjects you teach.' });
  const { d, error } = readQuiz(b);
  if (error) return res.status(400).json({ error });
  const id = tx(() => {
    const qid = Number(db.prepare(`INSERT INTO quizzes (school_id, class_id, subject_id, title, instructions, opens_at, closes_at, time_limit, shuffle, show_answers, status, created_by)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`).run(sid(req), Number(b.classId), Number(b.subjectId), d.title, d.instructions, d.opensAt, d.closesAt, d.timeLimit,
      d.shuffle ? 1 : 0, d.showAnswers, d.status, req.user.uid).lastInsertRowid);
    writeQuestions(qid, d.questions);
    return qid;
  });
  res.status(201).json(quizOut(getQuiz(id)));
});

r.get('/:id', (req, res) => {
  const q = ownQuiz(req);
  if (!q) return res.status(404).json({ error: 'Quiz not found.' });
  res.json({ ...quizOut(q), attempts: attemptsOf(q.id), items: questionsOf(q.id) });
});

// Edit. Once students have started, only times, instructions and the answer setting can change (questions are locked).
r.put('/:id', (req, res) => {
  const q = ownQuiz(req);
  if (!q) return res.status(404).json({ error: 'Quiz not found.' });
  const { d, error } = readQuiz(req.body);
  if (error) return res.status(400).json({ error });
  const started = attemptsOf(q.id) > 0;
  tx(() => {
    db.prepare(`UPDATE quizzes SET title=?, instructions=?, opens_at=?, closes_at=?, time_limit=?, shuffle=?, show_answers=?, status=? WHERE id=?`)
      .run(d.title, d.instructions, d.opensAt, d.closesAt, started ? q.time_limit : d.timeLimit, d.shuffle ? 1 : 0, d.showAnswers, started ? 'published' : d.status, q.id);
    if (!started) writeQuestions(q.id, d.questions);
  });
  res.json({ ...quizOut(getQuiz(q.id)), questionsLocked: started });
});

r.delete('/:id', (req, res) => {
  const q = ownQuiz(req);
  if (!q) return res.status(404).json({ error: 'Quiz not found.' });
  if (attemptsOf(q.id) && req.user.role !== 'principal') return res.status(400).json({ error: 'Students have taken this quiz. Only the principal can delete it.' });
  db.prepare('DELETE FROM quizzes WHERE id = ?').run(q.id);
  res.json({ ok: true });
});

// Results: every student of the class with their attempt, plus how many got each question right.
r.get('/:id/results', (req, res) => {
  const q = ownQuiz(req);
  if (!q) return res.status(404).json({ error: 'Quiz not found.' });
  const students = db.prepare(`SELECT s.id, s.name, s.admission_no, s.roll_no FROM students s
                               WHERE s.school_id = ? AND s.status = 'active' AND s.class_name = ? AND (? = '' OR s.section = ?)
                               ORDER BY CASE WHEN s.roll_no GLOB '[0-9]*' THEN CAST(s.roll_no AS INTEGER) ELSE 1e9 END, s.name`)
    .all(sid(req), q.class_name, q.section || '', q.section || '');
  const attempts = new Map(db.prepare('SELECT * FROM quiz_attempts WHERE quiz_id = ?').all(q.id).map((a) => [a.student_id, expireIfDue(a)]));
  const qs = questionsOf(q.id);
  const done = [...attempts.values()].filter((a) => a.submitted_at);
  const stats = qs.map((x, i) => {
    const right = done.filter((a) => JSON.parse(a.answers)[x.id] === x.correct).length;
    return { n: i + 1, text: x.text, correct: x.options[x.correct], right, of: done.length, percent: done.length ? Math.round((right / done.length) * 100) : null };
  });
  res.json({ quiz: quizOut(q), questionStats: stats,
    average: done.length ? Math.round((done.reduce((s, a) => s + a.score / (a.total || 1), 0) / done.length) * 100) : null,
    students: students.map((s) => { const a = attempts.get(s.id); return { id: s.id, name: s.name, admissionNo: s.admission_no, rollNo: s.roll_no,
      status: !a ? 'not_started' : a.submitted_at ? 'submitted' : 'in_progress', score: a?.score ?? null, total: a?.total ?? null, submittedAt: a?.submitted_at ?? null }; }) });
});

export default r;
