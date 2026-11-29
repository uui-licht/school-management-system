// Student & parent portal (the mobile app). Read-only, and limited to the signed-in student's
// own record, or a parent's own children (active students with the parent's phone).
import { Router } from 'express';
import { join, resolve } from 'node:path';
import { db } from '../db.js';
import { currentUser, normPhone, SQL_GUARDIAN } from '../perms.js';
import { buildResults } from './exams.js';
import { parseAudience, isActive, noticeOut } from './comm.js';
import { readLeave, leaveOut, localDate as today } from './leaves.js';
import { RES_SQL, resourceOut, sendResourceFile } from './resources.js';
import { studentQuizzes, getQuiz, quizOut, quizState, expireIfDue, attemptView, resultView, startAttempt, saveAnswers, finalize } from './quizzes.js';
import { teacherContacts, familyThreads, familyUnread, getThread, readThread, postMessage, createThread, threadOut } from './messages.js';

const r = Router();
const PHOTO_DIR = resolve(process.env.PRIVATE_DIR || 'private', 'students');
const pad = (n) => String(n).padStart(2, '0');
const localDate = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

function children(u) {
  if (u.role === 'student') {
    return db.prepare("SELECT * FROM students WHERE id = ? AND school_id = ? AND status = 'active'").all(u.studentId, u.schoolId);
  }
  return db.prepare(`SELECT s.* FROM students s WHERE s.school_id = ? AND s.status = 'active' AND ${SQL_GUARDIAN} = ? ORDER BY s.name`)
    .all(u.schoolId, normPhone(u.parentPhone)).filter((s) => normPhone(s.guardian_phone) === u.parentPhone);
}
const kidOut = (s) => ({ id: s.id, name: s.name, fatherName: s.father_name, admissionNo: s.admission_no, rollNo: s.roll_no, gender: s.gender,
  className: s.class_name, section: s.section, hasPhoto: !!s.photo_file, photoVersion: s.updated_at });

r.use((req, res, next) => {
  const u = currentUser(req);
  if (!u) return res.status(401).json({ error: 'Not signed in.' });
  if (!['student', 'parent'].includes(u.role)) return res.status(403).json({ error: 'This app is for students and parents.' });
  req.user = u;
  req.kids = children(u);
  next();
});

// Every /:studentId route checks the student belongs to this login.
r.param('studentId', (req, res, next, id) => {
  const s = req.kids.find((k) => k.id === Number(id));
  if (!s) return res.status(404).json({ error: 'Student not found.' });
  req.student = s;
  next();
});

const classOf = (s) => db.prepare("SELECT * FROM classes WHERE school_id = ? AND class_name = ? AND (section = ? OR section = '') ORDER BY section DESC LIMIT 1")
  .get(s.school_id, s.class_name, s.section || '');

r.get('/me', (req, res) => {
  const school = db.prepare('SELECT name FROM schools WHERE school_id = ?').get(req.user.schoolId);
  res.json({ user: { name: req.user.name, role: req.user.role }, schoolName: school.name, children: req.kids.map(kidOut) });
});

r.get('/:studentId/photo', (req, res) => {
  if (!req.student.photo_file) return res.status(404).end();
  res.set('Cache-Control', 'private, max-age=300');
  res.sendFile(join(PHOTO_DIR, req.student.photo_file));
});

r.get('/:studentId/home', (req, res) => {
  const s = req.student;
  const today = localDate();
  const att = db.prepare('SELECT status FROM student_attendance WHERE school_id = ? AND student_id = ? AND date = ?').get(s.school_id, s.id, today);
  const c = classOf(s);
  const teachers = c ? db.prepare('SELECT COUNT(DISTINCT teacher_id) AS n FROM class_subjects WHERE class_id = ? AND teacher_id IS NOT NULL').get(c.id).n : 0;
  const due = db.prepare('SELECT COALESCE(SUM(gross - discount - paid), 0) AS n FROM challans WHERE school_id = ? AND student_id = ?').get(s.school_id, s.id).n;
  const month = today.slice(0, 7);
  const mAtt = db.prepare("SELECT status, COUNT(*) AS n FROM student_attendance WHERE school_id = ? AND student_id = ? AND substr(date,1,7) = ? GROUP BY status").all(s.school_id, s.id, month);
  const count = (k) => mAtt.find((x) => x.status === k)?.n || 0;
  const marked = mAtt.reduce((a, x) => a + x.n, 0);
  const latest = db.prepare(`SELECT e.id, e.name FROM exams e WHERE e.school_id = ? AND e.published = 1
                             AND EXISTS (SELECT 1 FROM exam_papers p WHERE p.exam_id = e.id AND p.class_id = ?) ORDER BY e.id DESC LIMIT 1`).get(s.school_id, c?.id ?? -1);
  res.json({
    student: kidOut(s), className: c ? (c.section ? `${c.class_name} – ${c.section}` : c.class_name) : s.class_name,
    today: att?.status ?? null, teachers, feesDue: due,
    attendanceThisMonth: { present: count('present') + count('late'), absent: count('absent'), leave: count('leave'), marked,
      percent: marked ? Math.round(((count('present') + count('late')) / marked) * 100) : null },
    latestResult: latest ? { examId: latest.id, name: latest.name } : null,
  });
});

r.get('/:studentId/fees', (req, res) => {
  const s = req.student;
  const ch = db.prepare('SELECT * FROM challans WHERE school_id = ? AND student_id = ? ORDER BY month DESC').all(s.school_id, s.id);
  const pays = db.prepare('SELECT * FROM payments WHERE school_id = ? AND student_id = ? ORDER BY paid_on DESC, id DESC').all(s.school_id, s.id);
  res.json({
    challans: ch.map((c) => ({ id: c.id, challanNo: c.challan_no, month: c.month, items: JSON.parse(c.items), gross: c.gross, discount: c.discount, paid: c.paid,
      balance: c.gross - c.discount - c.paid, dueDate: c.due_date, overdue: c.gross - c.discount - c.paid > 0 && c.due_date < localDate() })),
    payments: pays.map((p) => ({ receiptNo: p.receipt_no, amount: p.amount, method: p.method, paidOn: p.paid_on })),
    totalDue: ch.reduce((a, c) => a + c.gross - c.discount - c.paid, 0),
  });
});

r.get('/:studentId/attendance', (req, res) => {
  const s = req.student;
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(req.query.month) ? req.query.month : localDate().slice(0, 7);
  const rows = db.prepare('SELECT date, status FROM student_attendance WHERE school_id = ? AND student_id = ? AND substr(date,1,7) = ? ORDER BY date').all(s.school_id, s.id, month);
  const [y, m] = month.split('-').map(Number);
  res.json({ month, days: new Date(y, m, 0).getDate(), records: Object.fromEntries(rows.map((x) => [Number(x.date.slice(8)), x.status])) });
});

r.get('/:studentId/timetable', (req, res) => {
  const c = classOf(req.student);
  const periods = db.prepare('SELECT idx, label, start_time, end_time, is_break FROM periods WHERE school_id = ? ORDER BY idx').all(req.student.school_id)
    .map((p) => ({ idx: p.idx, label: p.label, start: p.start_time, end: p.end_time, isBreak: !!p.is_break }));
  if (!c) return res.json({ className: null, periods, entries: [] });
  const entries = db.prepare(`SELECT t.day, t.period_idx, s.name AS subject, st.name AS teacher FROM timetable t JOIN subjects s ON s.id = t.subject_id
                              LEFT JOIN staff st ON st.id = t.teacher_id WHERE t.class_id = ?`).all(c.id);
  res.json({ className: c.section ? `${c.class_name} – ${c.section}` : c.class_name, periods,
    entries: entries.map((e) => ({ day: e.day, periodIdx: e.period_idx, subject: e.subject, teacher: e.teacher })) });
});

r.get('/:studentId/teachers', (req, res) => {
  const c = classOf(req.student);
  if (!c) return res.json([]);
  const rows = db.prepare(`SELECT s.name AS subject, st.name AS teacher, st.id AS teacher_id FROM class_subjects cs JOIN subjects s ON s.id = cs.subject_id
                           LEFT JOIN staff st ON st.id = cs.teacher_id WHERE cs.class_id = ? ORDER BY s.name`).all(c.id);
  const classTeacher = c.class_teacher_id ? db.prepare('SELECT name FROM staff WHERE id = ?').get(c.class_teacher_id)?.name : null;
  res.json({ classTeacher, subjects: rows.map((x) => ({ subject: x.subject, teacher: x.teacher })) });
});

// Published exam results only.
r.get('/:studentId/results', (req, res) => {
  const s = req.student;
  const c = classOf(s);
  if (!c) return res.json([]);
  const exams = db.prepare(`SELECT * FROM exams e WHERE e.school_id = ? AND e.published = 1
                            AND EXISTS (SELECT 1 FROM exam_papers p WHERE p.exam_id = e.id AND p.class_id = ?) ORDER BY e.id DESC`).all(s.school_id, c.id);
  res.json(exams.map((e) => {
    const all = buildResults({ user: { schoolId: s.school_id } }, e, c);
    const mine = all.rows.find((x) => x.student.id === s.id);
    return mine ? { examId: e.id, exam: e.name, startDate: e.start_date, className: all.class.label, total: mine.total, obtained: mine.obtained,
      percentage: mine.percentage, grade: mine.grade, remark: mine.remark, result: mine.result, position: mine.position ?? null,
      classSize: all.rows.length, subjects: mine.subjects } : null;
  }).filter(Boolean));
});

// ================= Notices (Alerts) =================
// A notice reaches this login if its audience includes the role and either targets all classes
// or the class of the student (for parents: any of their children).
function myNotices(req) {
  const role = req.user.role === 'student' ? 'students' : 'parents';
  const classes = new Set(req.kids.map((k) => k.class_name));
  const reads = new Set(db.prepare('SELECT notice_id FROM notice_reads WHERE user_id = ?').all(req.user.uid).map((x) => x.notice_id));
  return db.prepare('SELECT * FROM notices WHERE school_id = ? ORDER BY pinned DESC, publish_on DESC, id DESC LIMIT 200').all(req.user.schoolId)
    .filter((n) => {
      const a = parseAudience(n.audience);
      return isActive(n) && a.roles.includes(role) && (!a.classes.length || a.classes.some((c) => classes.has(c)));
    })
    .map((n) => ({ ...noticeOut(n), read: reads.has(n.id) }));
}

r.get('/notices', (req, res) => {
  const list = myNotices(req);
  res.json({ unread: list.filter((n) => !n.read).length, notices: list });
});

r.post('/notices/:id/read', (req, res) => {
  const id = Number(req.params.id);
  if (!myNotices(req).some((n) => n.id === id)) return res.status(404).json({ error: 'Notice not found.' });
  db.prepare('INSERT OR IGNORE INTO notice_reads (notice_id, user_id) VALUES (?, ?)').run(id, req.user.uid);
  res.json({ ok: true });
});

// ================= Complaints =================
const COMPLAINT_CATS = ['academic', 'fees', 'transport', 'behaviour', 'facilities', 'other'];
const cOut = (c) => ({ id: c.id, category: c.category, subject: c.subject, message: c.message, status: c.status, response: c.response, createdAt: c.created_at, updatedAt: c.updated_at });

r.get('/:studentId/complaints', (req, res) => {
  res.json(db.prepare('SELECT * FROM complaints WHERE school_id = ? AND student_id = ? ORDER BY id DESC').all(req.student.school_id, req.student.id).map(cOut));
});

r.post('/:studentId/complaints', (req, res) => {
  const category = COMPLAINT_CATS.includes(req.body?.category) ? req.body.category : null;
  const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim().slice(0, 120) : '';
  const message = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 2000) : '';
  if (!category) return res.status(400).json({ error: 'Choose a category.' });
  if (!subject) return res.status(400).json({ error: 'Enter a subject.' });
  if (message.length < 10) return res.status(400).json({ error: 'Please describe the problem (at least 10 characters).' });
  // Simple flood guard: at most 5 complaints per student per day.
  const today = db.prepare("SELECT COUNT(*) AS n FROM complaints WHERE student_id = ? AND date(created_at) = date('now')").get(req.student.id).n;
  if (today >= 5) return res.status(429).json({ error: 'Too many complaints today. Please contact the school office.' });
  const info = db.prepare('INSERT INTO complaints (school_id, student_id, user_id, category, subject, message) VALUES (?,?,?,?,?,?)')
    .run(req.student.school_id, req.student.id, req.user.uid, category, subject, message);
  res.status(201).json(cOut(db.prepare('SELECT * FROM complaints WHERE id = ?').get(Number(info.lastInsertRowid))));
});

// ================= Live Quizzes =================
const ownClassQuiz = (req) => {
  const c = classOf(req.student);
  const q = c && getQuiz(req.params.quizId);
  return q && q.class_id === c.id && q.status === 'published' ? q : null;
};
const attemptOf = (q, s) => expireIfDue(db.prepare('SELECT * FROM quiz_attempts WHERE quiz_id = ? AND student_id = ?').get(q.id, s.id));

r.get('/:studentId/quizzes', (req, res) => {
  const c = classOf(req.student);
  res.json(c ? studentQuizzes(req.student, c.id) : []);
});

// Current view of one quiz: result (if submitted), the questions (if in progress), or just the details.
r.get('/:studentId/quizzes/:quizId', (req, res) => {
  const q = ownClassQuiz(req);
  if (!q) return res.status(404).json({ error: 'Quiz not found.' });
  const a = attemptOf(q, req.student);
  if (a?.submitted_at) return res.json({ mode: 'result', ...resultView(q, a) });
  if (a) return res.json({ mode: 'taking', ...attemptView(q, a) });
  res.json({ mode: 'intro', quiz: quizOut(q), canStart: req.user.role === 'student' && quizState(q) === 'open' });
});

r.post('/:studentId/quizzes/:quizId/start', (req, res) => {
  if (req.user.role !== 'student') return res.status(403).json({ error: 'Only the student can take the quiz (parents can see the result).' });
  const q = ownClassQuiz(req);
  if (!q) return res.status(404).json({ error: 'Quiz not found.' });
  const prev = attemptOf(q, req.student);
  if (!prev && quizState(q) !== 'open') return res.status(400).json({ error: quizState(q) === 'upcoming' ? `This quiz opens at ${q.opens_at}.` : 'This quiz is closed.' });
  const a = startAttempt(q, req.student, req.user.uid);
  if (a.submitted_at) return res.json({ mode: 'result', ...resultView(q, a) });
  res.json({ mode: 'taking', ...attemptView(q, a) });
});

r.put('/:studentId/quizzes/:quizId/answers', (req, res) => {
  if (req.user.role !== 'student') return res.status(403).json({ error: 'Only the student can answer.' });
  const q = ownClassQuiz(req);
  const a = q && attemptOf(q, req.student);
  if (!a) return res.status(404).json({ error: 'Start the quiz first.' });
  const out = saveAnswers(a, req.body?.answers);
  if (out.error) return res.status(400).json({ error: out.error });
  res.json({ ok: true });
});

r.post('/:studentId/quizzes/:quizId/submit', (req, res) => {
  if (req.user.role !== 'student') return res.status(403).json({ error: 'Only the student can submit.' });
  const q = ownClassQuiz(req);
  let a = q && attemptOf(q, req.student);
  if (!a) return res.status(404).json({ error: 'Start the quiz first.' });
  if (!a.submitted_at && req.body?.answers) saveAnswers(a, req.body.answers); // last answers (ignored if time is up)
  a = finalize(db.prepare('SELECT * FROM quiz_attempts WHERE id = ?').get(a.id));
  res.json({ mode: 'result', ...resultView(q, a) });
});

// ================= Study resources & digital ID card =================
r.get('/:studentId/resources', (req, res) => {
  const c = classOf(req.student);
  if (!c) return res.json([]);
  res.json(db.prepare(`${RES_SQL} WHERE r.class_id = ? ORDER BY s.name, r.id DESC LIMIT 500`).all(c.id).map(resourceOut));
});
r.get('/:studentId/resources/:resId/file', (req, res) => {
  const c = classOf(req.student);
  const x = c && db.prepare(`${RES_SQL} WHERE r.id = ? AND r.class_id = ?`).get(Number(req.params.resId), c.id);
  if (!x) return res.status(404).json({ error: 'Not found.' });
  return sendResourceFile(res, x, !!req.query.download);
});
r.get('/:studentId/idcard', (req, res) => {
  const s = req.student;
  const sc = db.prepare('SELECT name, city, mobile, address FROM schools WHERE school_id = ?').get(s.school_id);
  res.json({ ...kidOut(s), dob: s.dob, bloodGroup: s.blood_group, guardianPhone: s.guardian_phone,
    school: { name: sc.name, city: sc.city, phone: sc.mobile, address: sc.address } });
});

// ================= Messages =================
r.get('/messages/unread', (req, res) => res.json({ unread: familyUnread(req.user.uid) }));

r.get('/:studentId/messages/contacts', (req, res) => {
  res.json([{ to: 'office', name: 'School office', role: 'Principal & admin' },
    ...teacherContacts(req.student).map((t) => ({ to: String(t.staffId), name: t.name, role: t.role }))]);
});

r.get('/:studentId/messages', (req, res) => res.json(familyThreads(req.user.uid, req.student.id)));

// Start a conversation: { to: 'office' | '<staffId>', subject, body }
r.post('/:studentId/messages', (req, res) => {
  const to = String(req.body?.to || '');
  const office = to === 'office';
  const staffId = office ? null : Number(to);
  if (!office && !teacherContacts(req.student).some((t) => t.staffId === staffId)) return res.status(400).json({ error: 'Choose who to message.' });
  const out = createThread({ schoolId: req.student.school_id, studentId: req.student.id, familyUserId: req.user.uid, staffId, office,
    subject: req.body?.subject, startedBy: req.user.uid, body: req.body?.body });
  if (out.error) return res.status(out.status || 400).json({ error: out.error });
  res.status(201).json({ id: out.id });
});

const ownThread = (req) => {
  const t = getThread(req.params.threadId);
  return t && t.family_user_id === req.user.uid && t.student_id === req.student.id ? t : null;
};
r.get('/:studentId/messages/:threadId', (req, res) => {
  const t = ownThread(req);
  if (!t) return res.status(404).json({ error: 'Conversation not found.' });
  res.json({ thread: threadOut(t), messages: readThread(t, req.user.uid) });
});
r.post('/:studentId/messages/:threadId', (req, res) => {
  const t = ownThread(req);
  if (!t) return res.status(404).json({ error: 'Conversation not found.' });
  const out = postMessage(t, req.user.uid, req.body?.body);
  if (out.error) return res.status(out.status || 400).json({ error: out.error });
  res.status(201).json({ messages: readThread(t, req.user.uid) });
});

// ================= Leaves =================
r.get('/:studentId/leaves', (req, res) => {
  const rows = db.prepare(`SELECT l.*, ua.name AS applicant, ur.name AS reviewer FROM student_leaves l
                           LEFT JOIN users ua ON ua.id = l.applied_by LEFT JOIN users ur ON ur.id = l.reviewed_by
                           WHERE l.school_id = ? AND l.student_id = ? ORDER BY l.from_date DESC, l.id DESC LIMIT 100`).all(req.student.school_id, req.student.id);
  res.json(rows.map(leaveOut));
});

r.post('/:studentId/leaves', (req, res) => {
  const { d, error } = readLeave(req.body, req.student.id);
  if (error) return res.status(400).json({ error });
  const recent = db.prepare("SELECT COUNT(*) AS n FROM student_leaves WHERE student_id = ? AND date(created_at) = date('now')").get(req.student.id).n;
  if (recent >= 5) return res.status(429).json({ error: 'Too many requests today. Please contact the school office.' });
  const info = db.prepare('INSERT INTO student_leaves (school_id, student_id, from_date, to_date, type, reason, applied_by) VALUES (?,?,?,?,?,?,?)')
    .run(req.student.school_id, req.student.id, d.from, d.to, d.type, d.reason, req.user.uid);
  res.status(201).json(leaveOut(db.prepare('SELECT * FROM student_leaves WHERE id = ?').get(Number(info.lastInsertRowid))));
});

// Withdraw a request that is still pending, or an approved one that hasn't started yet.
r.post('/:studentId/leaves/:leaveId/cancel', (req, res) => {
  const l = db.prepare('SELECT * FROM student_leaves WHERE id = ? AND student_id = ?').get(Number(req.params.leaveId), req.student.id);
  if (!l) return res.status(404).json({ error: 'Leave request not found.' });
  const ok = l.status === 'pending' || (l.status === 'approved' && l.from_date > today());
  if (!ok) return res.status(400).json({ error: 'This request can no longer be withdrawn.' });
  db.prepare("UPDATE student_leaves SET status = 'cancelled' WHERE id = ?").run(l.id);
  res.json({ ok: true });
});

// ================= Homework, Classwork & Assignments =================
// Tasks for the student's class from the last 60 days (and anything still due).
r.get('/:studentId/tasks', (req, res) => {
  const c = classOf(req.student);
  if (!c) return res.json({ tasks: [] });
  const type = ['homework', 'classwork', 'assignment'].includes(req.query.type) ? req.query.type : null;
  const since = new Date(); since.setDate(since.getDate() - 60);
  const sinceIso = `${since.getFullYear()}-${pad(since.getMonth() + 1)}-${pad(since.getDate())}`;
  const rows = db.prepare(`SELECT t.*, s.name AS subject, u.name AS by_name, ts.student_done, ts.checked, ts.remark
      FROM tasks t JOIN subjects s ON s.id = t.subject_id LEFT JOIN users u ON u.id = t.created_by
      LEFT JOIN task_students ts ON ts.task_id = t.id AND ts.student_id = ?
      WHERE t.school_id = ? AND t.class_id = ? ${type ? 'AND t.type = ?' : ''} AND (t.assigned_on >= ? OR t.due_on >= ?) AND t.assigned_on <= ?
      ORDER BY COALESCE(t.due_on, t.assigned_on) DESC, t.id DESC`)
    .all(...[req.student.id, req.student.school_id, c.id, ...(type ? [type] : []), sinceIso, localDate(), localDate()]);
  const today = localDate();
  res.json({ tasks: rows.map((t) => ({ id: t.id, type: t.type, subject: t.subject, title: t.title, details: t.details, linkUrl: t.link_url,
    assignedOn: t.assigned_on, dueOn: t.due_on, by: t.by_name, done: !!t.student_done, checked: t.checked, remark: t.remark,
    overdue: !!t.due_on && t.due_on < today && !t.student_done && t.checked !== 'done' })) });
});

// The student ticks a task as done (parents can view but not tick).
r.post('/:studentId/tasks/:taskId/done', (req, res) => {
  if (req.user.role !== 'student') return res.status(403).json({ error: 'Only the student can mark work as done.' });
  const c = classOf(req.student);
  const t = c && db.prepare('SELECT id FROM tasks WHERE id = ? AND class_id = ? AND school_id = ?').get(Number(req.params.taskId), c.id, req.student.school_id);
  if (!t) return res.status(404).json({ error: 'Not found.' });
  const done = req.body?.done === false ? 0 : 1;
  db.prepare(`INSERT INTO task_students (task_id, student_id, student_done) VALUES (?,?,?)
    ON CONFLICT (task_id, student_id) DO UPDATE SET student_done = excluded.student_done, updated_at = datetime('now')`).run(t.id, req.student.id, done);
  res.json({ ok: true, done: !!done });
});

export default r;
