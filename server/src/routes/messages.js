// Messages between families (student / parent app logins) and the school: a child's teachers or the school office.
// ERP side is mounted at /api/messages; the app side lives in portal.js and uses the helpers exported here.
import { Router } from 'express';
import { db, tx } from '../db.js';
import { currentUser, can, normPhone } from '../perms.js';

const r = Router();
const MAX_BODY = 2000;
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

const classOf = (s) => db.prepare("SELECT * FROM classes WHERE school_id = ? AND class_name = ? AND (section = ? OR section = '') ORDER BY section DESC LIMIT 1")
  .get(s.school_id, s.class_name, s.section || '');

/** Teachers a family can message about a student: class teacher + subject teachers, only those with an active login. */
export function teacherContacts(student) {
  const c = classOf(student);
  if (!c) return [];
  const rows = db.prepare(`SELECT st.id, st.name, GROUP_CONCAT(sub.name, ', ') AS subjects, MAX(CASE WHEN st.id = ? THEN 1 ELSE 0 END) AS class_teacher
                           FROM staff st
                           LEFT JOIN class_subjects cs ON cs.teacher_id = st.id AND cs.class_id = ?
                           LEFT JOIN subjects sub ON sub.id = cs.subject_id
                           JOIN users u ON u.staff_id = st.id AND u.active = 1
                           WHERE st.school_id = ? AND st.status = 'active' AND (st.id = ? OR cs.id IS NOT NULL)
                           GROUP BY st.id ORDER BY class_teacher DESC, st.name`)
    .all(c.class_teacher_id ?? -1, c.id, student.school_id, c.class_teacher_id ?? -1);
  return rows.map((x) => ({ staffId: x.id, name: x.name, role: [x.class_teacher ? 'Class teacher' : null, x.subjects].filter(Boolean).join(' · ') }));
}

/** Can this ERP user see / reply to the thread? */
export function staffCanSee(u, t) {
  if (t.school_id !== u.schoolId) return false;
  if (u.role === 'principal') return true;
  if (t.office) return can(u, 'communication');
  return !!u.staffId && t.staff_id === u.staffId;
}

function unreadFor(userId, threadIds) {
  if (!threadIds.length) return new Map();
  const rows = db.prepare(`SELECT m.thread_id, COUNT(*) AS n FROM messages m
                           LEFT JOIN message_reads r ON r.thread_id = m.thread_id AND r.user_id = ?
                           WHERE m.thread_id IN (${threadIds.map(() => '?').join(',')}) AND m.id > COALESCE(r.last_read, 0)
                             AND (m.sender_id IS NULL OR m.sender_id <> ?)
                           GROUP BY m.thread_id`).all(userId, ...threadIds, userId);
  return new Map(rows.map((x) => [x.thread_id, x.n]));
}

const THREAD_SQL = `SELECT t.*, s.name AS student_name, s.class_name, s.section, s.admission_no, st.name AS teacher_name,
                           fu.name AS family_name, fu.role AS family_role,
                           (SELECT body FROM messages WHERE thread_id = t.id ORDER BY id DESC LIMIT 1) AS last_body
                    FROM message_threads t JOIN students s ON s.id = t.student_id
                    LEFT JOIN staff st ON st.id = t.staff_id JOIN users fu ON fu.id = t.family_user_id`;

export function threadOut(t, unread = 0) {
  return { id: t.id, subject: t.subject, office: !!t.office, with: t.office ? 'School office' : (t.teacher_name || 'Teacher'),
    student: { id: t.student_id, name: t.student_name, className: t.class_name, section: t.section, admissionNo: t.admission_no },
    family: { name: t.family_name, role: t.family_role }, lastAt: t.last_at, lastMessage: t.last_body, unread };
}
export const getThread = (id) => db.prepare(`${THREAD_SQL} WHERE t.id = ?`).get(Number(id));

/** Messages of a thread, marking them read for `userId`. */
export function readThread(t, userId) {
  const msgs = db.prepare(`SELECT m.*, u.name AS sender_name, u.role AS sender_role FROM messages m LEFT JOIN users u ON u.id = m.sender_id
                           WHERE m.thread_id = ? ORDER BY m.id`).all(t.id);
  const last = msgs.length ? msgs[msgs.length - 1].id : 0;
  db.prepare(`INSERT INTO message_reads (thread_id, user_id, last_read) VALUES (?,?,?)
              ON CONFLICT (thread_id, user_id) DO UPDATE SET last_read = MAX(last_read, excluded.last_read)`).run(t.id, userId, last);
  return msgs.map((m) => ({ id: m.id, body: m.body, at: m.created_at, mine: m.sender_id === userId,
    sender: m.sender_name || 'Former user', fromSchool: !['student', 'parent'].includes(m.sender_role) }));
}

/** Adds a message (and bumps the thread). Returns {error} on bad input. */
export function postMessage(t, userId, body) {
  const text = str(body, MAX_BODY + 1);
  if (!text) return { error: 'Write a message.' };
  if (text.length > MAX_BODY) return { error: `Messages can be at most ${MAX_BODY} characters.` };
  // Flood guard: 30 messages per user per day.
  const n = db.prepare("SELECT COUNT(*) AS n FROM messages WHERE sender_id = ? AND date(created_at) = date('now')").get(userId).n;
  if (n >= 30) return { error: 'Too many messages today. Please call the school office if it is urgent.', status: 429 };
  tx(() => {
    const id = Number(db.prepare('INSERT INTO messages (thread_id, sender_id, body) VALUES (?,?,?)').run(t.id, userId, text).lastInsertRowid);
    db.prepare("UPDATE message_threads SET last_at = datetime('now') WHERE id = ?").run(t.id);
    db.prepare(`INSERT INTO message_reads (thread_id, user_id, last_read) VALUES (?,?,?)
                ON CONFLICT (thread_id, user_id) DO UPDATE SET last_read = excluded.last_read`).run(t.id, userId, id);
  });
  return { ok: true };
}

export function createThread({ schoolId, studentId, familyUserId, staffId, office, subject, startedBy, body }) {
  const subj = str(subject, 120);
  if (!subj) return { error: 'Enter a subject.' };
  const text = str(body, MAX_BODY + 1);
  if (!text) return { error: 'Write a message.' };
  if (text.length > MAX_BODY) return { error: `Messages can be at most ${MAX_BODY} characters.` };
  const id = tx(() => {
    const tid = Number(db.prepare(`INSERT INTO message_threads (school_id, student_id, family_user_id, staff_id, office, subject, started_by)
                                   VALUES (?,?,?,?,?,?,?)`).run(schoolId, studentId, familyUserId, office ? null : staffId, office ? 1 : 0, subj, startedBy).lastInsertRowid);
    return tid;
  });
  const t = getThread(id);
  const res = postMessage(t, startedBy, text);
  if (res.error) { db.prepare('DELETE FROM message_threads WHERE id = ?').run(id); return res; }
  return { id };
}

/** Family threads (app). */
export function familyThreads(userId, studentId) {
  const rows = db.prepare(`${THREAD_SQL} WHERE t.family_user_id = ? AND t.student_id = ? ORDER BY t.last_at DESC LIMIT 200`).all(userId, studentId);
  const unread = unreadFor(userId, rows.map((t) => t.id));
  return rows.map((t) => threadOut(t, unread.get(t.id) || 0));
}
export function familyUnread(userId) {
  const ids = db.prepare('SELECT id FROM message_threads WHERE family_user_id = ?').all(userId).map((x) => x.id);
  return [...unreadFor(userId, ids).values()].reduce((a, b) => a + b, 0);
}

// ================= ERP =================
r.use((req, res, next) => {
  const u = currentUser(req);
  if (!u) return res.status(401).json({ error: 'Not signed in.' });
  if (!['principal', 'teacher', 'staff'].includes(u.role)) return res.status(403).json({ error: "You don't have access to this section." });
  req.user = u;
  next();
});

function visibleThreads(u) {
  const where = ['t.school_id = ?']; const args = [u.schoolId];
  if (u.role !== 'principal') {
    const parts = [];
    if (u.staffId) { parts.push('t.staff_id = ?'); args.push(u.staffId); }
    if (can(u, 'communication')) parts.push('t.office = 1');
    if (!parts.length) return [];
    where.push(`(${parts.join(' OR ')})`);
  }
  return db.prepare(`${THREAD_SQL} WHERE ${where.join(' AND ')} ORDER BY t.last_at DESC LIMIT 300`).all(...args);
}

// Unread counts only for conversations this user is expected to answer: their own (teacher) and, for the office,
// office ones. The principal can read teachers' conversations too, but they don't count as unread for them.
const answers = (u, t) => (t.office ? (u.role === 'principal' || can(u, 'communication')) : (!!u.staffId && t.staff_id === u.staffId));

r.get('/', (req, res) => {
  const rows = visibleThreads(req.user);
  const unread = unreadFor(req.user.uid, rows.filter((t) => answers(req.user, t)).map((t) => t.id));
  const items = rows.map((t) => ({ ...threadOut(t, unread.get(t.id) || 0), mine: answers(req.user, t) }));
  res.json({ unread: items.reduce((a, t) => a + t.unread, 0), items });
});

r.get('/unread', (req, res) => {
  const rows = visibleThreads(req.user).filter((t) => answers(req.user, t));
  res.json({ unread: [...unreadFor(req.user.uid, rows.map((t) => t.id)).values()].reduce((a, b) => a + b, 0) });
});

// Students this user may start a conversation about, with which family logins exist.
r.get('/recipients', (req, res) => {
  const u = req.user;
  const office = u.role === 'principal' || can(u, 'communication');
  const q = str(req.query.q, 60).replace(/[%_]/g, '');
  let rows;
  if (office) {
    rows = db.prepare(`SELECT * FROM students s WHERE s.school_id = ? AND s.status = 'active' AND (? = '' OR s.name LIKE ? OR s.admission_no LIKE ?)
                       ORDER BY s.class_name, s.section, s.name LIMIT 100`).all(u.schoolId, q, `%${q}%`, `%${q}%`);
  } else if (u.staffId) {
    rows = db.prepare(`SELECT DISTINCT s.* FROM students s JOIN classes c ON c.school_id = s.school_id AND c.class_name = s.class_name
                         AND (c.section = '' OR c.section = COALESCE(s.section, ''))
                       LEFT JOIN class_subjects cs ON cs.class_id = c.id AND cs.teacher_id = ?
                       WHERE s.school_id = ? AND s.status = 'active' AND (c.class_teacher_id = ? OR cs.id IS NOT NULL)
                         AND (? = '' OR s.name LIKE ? OR s.admission_no LIKE ?)
                       ORDER BY s.class_name, s.section, s.name LIMIT 100`).all(u.staffId, u.schoolId, u.staffId, q, `%${q}%`, `%${q}%`);
  } else rows = [];
  const out = rows.map((s) => {
    const parent = db.prepare("SELECT id FROM users WHERE school_id = ? AND role = 'parent' AND active = 1 AND parent_phone = ?").get(u.schoolId, normPhone(s.guardian_phone));
    const student = db.prepare("SELECT id FROM users WHERE school_id = ? AND role = 'student' AND active = 1 AND student_id = ?").get(u.schoolId, s.id);
    return { id: s.id, name: s.name, fatherName: s.father_name, className: s.class_name, section: s.section, admissionNo: s.admission_no,
      hasParentLogin: !!parent, hasStudentLogin: !!student };
  });
  res.json({ asOffice: office && !u.staffId, canChooseOffice: office, items: out });
});

// Start: { studentId, to: 'parent'|'student', as: 'teacher'|'office', subject, body }
r.post('/', (req, res) => {
  const u = req.user;
  const s = db.prepare("SELECT * FROM students WHERE id = ? AND school_id = ? AND status = 'active'").get(Number(req.body?.studentId), u.schoolId);
  if (!s) return res.status(400).json({ error: 'Choose a student.' });
  const officeUser = u.role === 'principal' || can(u, 'communication');
  const asOffice = req.body?.as === 'office' || !u.staffId;
  if (asOffice && !officeUser) return res.status(403).json({ error: 'Only the school office can send as the office.' });
  if (!asOffice) {
    const c = classOf(s);
    const teaches = c && (c.class_teacher_id === u.staffId
      || db.prepare('SELECT 1 FROM class_subjects WHERE class_id = ? AND teacher_id = ?').get(c.id, u.staffId));
    if (!teaches) return res.status(403).json({ error: "You can only message families of students you teach." });
  }
  const to = req.body?.to === 'student' ? 'student' : 'parent';
  const fam = to === 'parent'
    ? db.prepare("SELECT id FROM users WHERE school_id = ? AND role = 'parent' AND active = 1 AND parent_phone = ?").get(u.schoolId, normPhone(s.guardian_phone))
    : db.prepare("SELECT id FROM users WHERE school_id = ? AND role = 'student' AND active = 1 AND student_id = ?").get(u.schoolId, s.id);
  if (!fam) return res.status(400).json({ error: `This ${to} has no app login yet. Create one in ${to === 'parent' ? 'Parents → Parent Register' : 'Students → App Logins'}.` });
  const out = createThread({ schoolId: u.schoolId, studentId: s.id, familyUserId: fam.id, staffId: asOffice ? null : u.staffId, office: asOffice,
    subject: req.body?.subject, startedBy: u.uid, body: req.body?.body });
  if (out.error) return res.status(out.status || 400).json({ error: out.error });
  res.status(201).json({ id: out.id });
});

r.get('/:id', (req, res) => {
  const t = getThread(req.params.id);
  if (!t || !staffCanSee(req.user, t)) return res.status(404).json({ error: 'Conversation not found.' });
  res.json({ thread: threadOut(t), messages: readThread(t, req.user.uid) });
});

r.post('/:id', (req, res) => {
  const t = getThread(req.params.id);
  if (!t || !staffCanSee(req.user, t)) return res.status(404).json({ error: 'Conversation not found.' });
  const out = postMessage(t, req.user.uid, req.body?.body);
  if (out.error) return res.status(out.status || 400).json({ error: out.error });
  res.status(201).json({ messages: readThread(t, req.user.uid) });
});

export default r;
