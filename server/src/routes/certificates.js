// Certificates: one register for all 15 types in the live app's menu.
// "doc" types are formal letters (SLC, character, provisional, bonafide, experience);
// "award" types are decorative certificates that can be issued to many people at once.
import { Router } from 'express';
import { db, tx } from '../db.js';
import { requirePerm } from '../perms.js';
import { buildResults } from './exams.js';

const r = Router();
r.use(requirePerm('certificates'));

export const TYPES = {
  slc:                { kind: 'doc',   who: 'student', prefix: 'SLC', label: 'School Leaving Certificate' },
  character:          { kind: 'doc',   who: 'student', prefix: 'CC',  label: 'Character Certificate' },
  provisional:        { kind: 'doc',   who: 'student', prefix: 'PC',  label: 'Provisional Certificate' },
  bonafide:           { kind: 'doc',   who: 'student', prefix: 'BC',  label: 'Bonafide Student Certificate' },
  experience:         { kind: 'doc',   who: 'staff',   prefix: 'EXP', label: 'Experience Certificate' },
  merit:              { kind: 'award', who: 'student', prefix: 'MER', label: 'Certificate of Merit & Excellence' },
  high_achiever:      { kind: 'award', who: 'student', prefix: 'HA',  label: 'High Achiever Award' },
  student_of_month:   { kind: 'award', who: 'student', prefix: 'SOM', label: 'Student of the Month' },
  full_attendance:    { kind: 'award', who: 'student', prefix: 'ATT', label: '100% Attendance Award' },
  punctuality:        { kind: 'award', who: 'student', prefix: 'PUN', label: 'Punctuality Award' },
  sports:             { kind: 'award', who: 'student', prefix: 'SPO', label: 'Sports Certificate' },
  cocurricular:       { kind: 'award', who: 'student', prefix: 'COC', label: 'Co-Curricular Certificate' },
  appreciation:       { kind: 'award', who: 'student', prefix: 'APP', label: 'Certificate of Appreciation' },
  teacher_of_month:   { kind: 'award', who: 'staff',   prefix: 'TOM', label: 'Teacher of the Month' },
  staff_appreciation: { kind: 'award', who: 'staff',   prefix: 'SAP', label: 'Staff Appreciation Certificate' },
};
const CONDUCT = ['Excellent', 'Very Good', 'Good', 'Satisfactory'];

const pad = (n) => String(n).padStart(2, '0');
const localDate = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const str = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const sid = (req) => req.user.schoolId;
const ord = (n) => { const t = n % 100; return `${n}${t >= 11 && t <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`; };
const classLabel = (c, s) => (s ? `${c} – ${s}` : c);

const studentSnap = (s) => ({ id: s.id, name: s.name, fatherName: s.father_name, gender: s.gender, dob: s.dob, admissionNo: s.admission_no,
  rollNo: s.roll_no, className: s.class_name, section: s.section, classLabel: classLabel(s.class_name, s.section), admissionDate: s.admission_date, bform: s.bform });
const staffSnap = (s) => ({ id: s.id, name: s.name, fatherName: s.guardian_name, gender: s.gender, staffNo: s.staff_no, designation: s.designation,
  joiningDate: s.joining_date, cnic: s.cnic, type: s.type });

function schoolInfo(id) {
  const s = db.prepare('SELECT name, address, city, state, mobile, email FROM schools WHERE school_id = ?').get(id);
  return s ? { name: s.name, address: s.address, city: s.city, state: s.state, phone: s.mobile, email: s.email } : null;
}

const out = (c) => {
  const t = TYPES[c.type];
  return { id: c.id, type: c.type, kind: t?.kind, label: t?.label, serial: `${t?.prefix || c.type.toUpperCase()}-${String(c.serial_no).padStart(4, '0')}`,
    studentId: c.student_id, staffId: c.staff_id, subject: JSON.parse(c.subject), title: c.title, reason: c.reason, details: JSON.parse(c.details || '{}'),
    issuedOn: c.issued_on, issuedBy: c.by_name ?? null, status: c.status, cancelReason: c.cancel_reason };
};
const SELECT = 'SELECT c.*, u.name AS by_name FROM certificates c LEFT JOIN users u ON u.id = c.issued_by';

r.get('/types', (req, res) => res.json({ types: TYPES, conduct: CONDUCT }));

// People to pick from (certificate users may not have the Students/HR permission, so this is a minimal list).
r.get('/people', (req, res) => {
  const q = str(req.query.q, 60).replace(/[%_]/g, '');
  const like = `%${q}%`;
  if (req.query.who === 'staff') {
    const rows = db.prepare(`SELECT * FROM staff WHERE school_id = ? AND (? = '' OR name LIKE ? OR staff_no LIKE ?)
                             AND (? = 'all' OR status = 'active') ORDER BY type DESC, name LIMIT 300`)
      .all(sid(req), q, like, like, req.query.status === 'all' ? 'all' : 'active');
    return res.json(rows.map((s) => ({ ...staffSnap(s), status: s.status })));
  }
  const status = ['active', 'left', 'graduated', 'all'].includes(req.query.status) ? req.query.status : 'active';
  const rows = db.prepare(`SELECT * FROM students WHERE school_id = ? AND (? = 'all' OR status = ?)
                           AND (? = '' OR class_name = ?) AND (? = '' OR section = ?)
                           AND (? = '' OR name LIKE ? OR admission_no LIKE ? OR father_name LIKE ?)
                           ORDER BY class_name, section, name LIMIT 500`)
    .all(sid(req), status, status, str(req.query.className, 30), str(req.query.className, 30), str(req.query.section, 5), str(req.query.section, 5), q, like, like, like);
  res.json(rows.map((s) => ({ ...studentSnap(s), status: s.status })));
});

// Things to know before issuing a document to a student: unpaid fees, earlier certificates of this type.
r.get('/check', (req, res) => {
  const type = TYPES[req.query.type] ? req.query.type : null;
  if (req.query.who === 'staff') {
    const s = db.prepare('SELECT * FROM staff WHERE id = ? AND school_id = ?').get(Number(req.query.id), sid(req));
    if (!s) return res.status(404).json({ error: 'Staff member not found.' });
    const prev = type ? db.prepare(`${SELECT} WHERE c.school_id = ? AND c.type = ? AND c.staff_id = ? ORDER BY c.id DESC`).all(sid(req), type, s.id).map(out) : [];
    return res.json({ person: { ...staffSnap(s), status: s.status }, dues: 0, previous: prev });
  }
  const s = db.prepare('SELECT * FROM students WHERE id = ? AND school_id = ?').get(Number(req.query.id), sid(req));
  if (!s) return res.status(404).json({ error: 'Student not found.' });
  const dues = db.prepare('SELECT COALESCE(SUM(gross - discount - paid),0) AS n FROM challans WHERE school_id = ? AND student_id = ?').get(sid(req), s.id).n;
  const prev = type ? db.prepare(`${SELECT} WHERE c.school_id = ? AND c.type = ? AND c.student_id = ? ORDER BY c.id DESC`).all(sid(req), type, s.id).map(out) : [];
  res.json({ person: { ...studentSnap(s), status: s.status }, dues, previous: prev });
});

// Exams to suggest merit / high achiever from (certificate users may not have the Academics permission).
r.get('/exams', (req, res) => {
  res.json(db.prepare('SELECT id, name FROM exams WHERE school_id = ? ORDER BY COALESCE(start_date, created_at) DESC').all(sid(req)));
});

// Suggestions for awards: perfect attendance / punctuality over a date range, or top results in an exam.
r.get('/suggest', (req, res) => {
  const type = req.query.type;
  if (type === 'full_attendance' || type === 'punctuality') {
    const from = isDate(req.query.from) ? req.query.from : null;
    const to = isDate(req.query.to) ? req.query.to : null;
    if (!from || !to || from > to) return res.status(400).json({ error: 'Choose a valid date range.' });
    // A student qualifies when every day attendance was taken for them in the range is Present
    // (punctuality: Present and never Late; 100% attendance: Present or Late, never Absent/Leave).
    const bad = type === 'punctuality' ? "('absent','leave','late')" : "('absent','leave')";
    // classDays = days attendance was taken for anyone in the student's class & section; the student must be marked on all of them.
    const rows = db.prepare(`SELECT s.*, COUNT(a.id) AS days, SUM(CASE WHEN a.status IN ${bad} THEN 1 ELSE 0 END) AS misses,
                               (SELECT COUNT(DISTINCT a2.date) FROM student_attendance a2 JOIN students s2 ON s2.id = a2.student_id
                                 WHERE s2.school_id = s.school_id AND s2.class_name = s.class_name AND COALESCE(s2.section,'') = COALESCE(s.section,'')
                                   AND a2.date BETWEEN ? AND ?) AS class_days
                             FROM students s JOIN student_attendance a ON a.student_id = s.id AND a.date BETWEEN ? AND ?
                             WHERE s.school_id = ? AND s.status = 'active' AND (? = '' OR s.class_name = ?)
                             GROUP BY s.id HAVING misses = 0 AND days > 0 AND days = class_days ORDER BY s.class_name, s.section, s.name`)
      .all(from, to, from, to, sid(req), str(req.query.className, 30), str(req.query.className, 30));
    return res.json(rows.map((s) => ({ ...studentSnap(s), note: `${s.days} day${s.days > 1 ? 's' : ''} marked` })));
  }
  if (type === 'merit' || type === 'high_achiever') {
    const e = db.prepare('SELECT * FROM exams WHERE id = ? AND school_id = ?').get(Number(req.query.examId), sid(req));
    if (!e) return res.status(400).json({ error: 'Choose an exam.' });
    const top = Math.min(Math.max(Number(req.query.top) || 3, 1), 10);
    const minPct = Math.min(Math.max(Number(req.query.minPct) || 80, 1), 100);
    const classes = db.prepare(`SELECT DISTINCT c.* FROM classes c JOIN exam_papers p ON p.class_id = c.id WHERE p.exam_id = ? AND c.school_id = ?`).all(e.id, sid(req));
    const list = [];
    for (const c of classes) {
      if (req.query.className && c.class_name !== req.query.className) continue;
      const { rows } = buildResults(req, e, c);
      for (const x of rows) {
        if (x.result !== 'pass') continue;
        const ok = type === 'merit' ? x.position <= top : x.percentage >= minPct;
        if (!ok) continue;
        list.push({ id: x.student.id, name: x.student.name, fatherName: x.student.fatherName, admissionNo: x.student.admissionNo,
          classLabel: classLabel(c.class_name, c.section), position: x.position, percentage: x.percentage,
          note: type === 'merit' ? `${ord(x.position)} position · ${x.percentage}%` : `${x.percentage}% · grade ${x.grade}`,
          suggestedReason: type === 'merit'
            ? `for securing ${ord(x.position)} position in ${classLabel(c.class_name, c.section)} in the ${e.name}`
            : `for outstanding performance (${x.percentage}%) in the ${e.name}` });
      }
    }
    return res.json(list);
  }
  res.status(400).json({ error: 'No suggestions for this certificate.' });
});

// ---- register ----
r.get('/', (req, res) => {
  const where = ['c.school_id = ?']; const args = [sid(req)];
  if (TYPES[req.query.type]) { where.push('c.type = ?'); args.push(req.query.type); }
  const q = str(req.query.q, 60).replace(/[%_]/g, '');
  if (q) { where.push('(c.subject LIKE ? OR c.reason LIKE ?)'); args.push(`%${q}%`, `%${q}%`); }
  const rows = db.prepare(`${SELECT} WHERE ${where.join(' AND ')} ORDER BY c.id DESC LIMIT 500`).all(...args);
  res.json(rows.map((c) => ({ ...out(c), canCancel: c.status === 'issued' && (req.user.role === 'principal' || c.issued_by === req.user.uid) })));
});

// Print several at once: /print?ids=1,2,3
r.get('/print', (req, res) => {
  const ids = String(req.query.ids || '').split(',').map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 300);
  if (!ids.length) return res.status(400).json({ error: 'Nothing to print.' });
  const rows = db.prepare(`${SELECT} WHERE c.school_id = ? AND c.id IN (${ids.map(() => '?').join(',')}) ORDER BY c.id`).all(sid(req), ...ids);
  res.json({ school: schoolInfo(sid(req)), items: rows.map(out) });
});

function readDetails(type, b, person) {
  const d = {};
  const conduct = CONDUCT.includes(b?.conduct) ? b.conduct : null;
  if (type === 'slc') {
    if (!isDate(b?.leavingDate)) return { error: 'Enter the leaving date.' };
    if (b.leavingDate < person.admission_date) return { error: 'Leaving date is before the admission date.' };
    if (!conduct) return { error: 'Choose the conduct.' };
    Object.assign(d, { leavingDate: b.leavingDate, reason: str(b.reason, 120) || "Parent's request", conduct,
      classStudying: str(b.classStudying, 40) || classLabel(person.class_name, person.section), duesCleared: !!b.duesCleared,
      remarks: str(b.remarks, 300) });
  } else if (type === 'character') {
    if (!conduct) return { error: 'Choose the conduct.' };
    Object.assign(d, { conduct, remarks: str(b?.remarks, 300) });
  } else if (type === 'provisional') {
    const passedClass = str(b?.passedClass, 40);
    if (!passedClass) return { error: 'Enter the class / exam passed.' };
    const obtained = b?.marksObtained === '' || b?.marksObtained == null ? null : Number(b.marksObtained);
    const total = b?.totalMarks === '' || b?.totalMarks == null ? null : Number(b.totalMarks);
    if ((obtained !== null || total !== null) && !(Number.isInteger(obtained) && Number.isInteger(total) && total > 0 && obtained >= 0 && obtained <= total)) {
      return { error: 'Marks obtained must be between 0 and total marks.' };
    }
    Object.assign(d, { passedClass, session: str(b.session, 20), marksObtained: obtained, totalMarks: total, grade: str(b.grade, 5), remarks: str(b.remarks, 300) });
  } else if (type === 'bonafide') {
    Object.assign(d, { purpose: str(b?.purpose, 120), session: str(b?.session, 20) });
  } else if (type === 'experience') {
    const toDate = b?.toDate ? b.toDate : null;
    if (toDate && !isDate(toDate)) return { error: 'Enter a valid last working day.' };
    if (toDate && toDate < person.joining_date) return { error: 'Last working day is before the joining date.' };
    if (!conduct) return { error: 'Choose the conduct.' };
    Object.assign(d, { fromDate: person.joining_date, toDate, conduct, duties: str(b.duties, 200), remarks: str(b.remarks, 300) });
  } else {
    Object.assign(d, { period: str(b?.period, 40) });
  }
  return { d };
}

// Issue. Documents: one person ({personId}). Awards: one or many ({personIds: []}, max 200).
r.post('/', (req, res) => {
  const b = req.body || {};
  const t = TYPES[b.type];
  if (!t) return res.status(400).json({ error: 'Unknown certificate type.' });
  const issuedOn = b.issuedOn || localDate();
  if (!isDate(issuedOn) || issuedOn > localDate()) return res.status(400).json({ error: 'Issue date must be today or earlier.' });
  const ids = t.kind === 'award' && Array.isArray(b.personIds) ? [...new Set(b.personIds.map(Number))] : [Number(b.personId)];
  if (!ids.length || ids.some((n) => !Number.isInteger(n) || n <= 0)) return res.status(400).json({ error: `Choose the ${t.who === 'staff' ? 'staff member' : 'student'}.` });
  if (ids.length > 200) return res.status(400).json({ error: 'Up to 200 certificates at a time.' });
  const table = t.who === 'staff' ? 'staff' : 'students';
  const people = ids.map((id) => db.prepare(`SELECT * FROM ${table} WHERE id = ? AND school_id = ?`).get(id, sid(req)));
  if (people.some((p) => !p)) return res.status(400).json({ error: `A ${t.who === 'staff' ? 'staff member' : 'student'} in the list was not found.` });

  const title = t.kind === 'award' ? (str(b.title, 80) || t.label) : null;
  const reason = str(b.reason, 300) || null;
  if (t.kind === 'award' && !reason) return res.status(400).json({ error: 'Write what the certificate is awarded for.' });
  // Per-person reasons (from suggestions) override the shared one.
  const reasons = b.reasons && typeof b.reasons === 'object' ? b.reasons : {};

  const details = [];
  for (const p of people) {
    const { d, error } = readDetails(b.type, b.details || {}, p);
    if (error) return res.status(400).json({ error });
    details.push(d);
  }
  if (b.type === 'slc') {
    const p = people[0];
    const dup = db.prepare("SELECT id FROM certificates WHERE school_id = ? AND type = 'slc' AND student_id = ? AND status = 'issued'").get(sid(req), p.id);
    if (dup) return res.status(409).json({ error: 'This student already has a leaving certificate. Cancel it first to issue a new one.' });
  }

  const created = tx(() => {
    let serial = db.prepare('SELECT COALESCE(MAX(serial_no),0) AS n FROM certificates WHERE school_id = ? AND type = ?').get(sid(req), b.type).n;
    const ins = db.prepare(`INSERT INTO certificates (school_id, type, serial_no, student_id, staff_id, subject, title, reason, details, issued_on, issued_by)
                            VALUES (?,?,?,?,?,?,?,?,?,?,?)`);
    const newIds = people.map((p, i) => {
      serial += 1;
      const snap = t.who === 'staff' ? staffSnap(p) : studentSnap(p);
      const own = str(reasons[p.id], 300);
      return Number(ins.run(sid(req), b.type, serial, t.who === 'student' ? p.id : null, t.who === 'staff' ? p.id : null, JSON.stringify(snap),
        title, own || reason, JSON.stringify(details[i]), issuedOn, req.user.uid).lastInsertRowid);
    });
    // Leaving certificate can also mark the student as Left (they can no longer sign in to the app).
    if (b.type === 'slc' && b.markLeft) {
      db.prepare("UPDATE students SET status = 'left', updated_at = datetime('now') WHERE id = ? AND status = 'active'").run(people[0].id);
    }
    return newIds;
  });
  res.status(201).json({ ids: created });
});

r.get('/:id', (req, res) => {
  const c = db.prepare(`${SELECT} WHERE c.id = ? AND c.school_id = ?`).get(Number(req.params.id), sid(req));
  if (!c) return res.status(404).json({ error: 'Certificate not found.' });
  res.json({ school: schoolInfo(sid(req)), item: out(c) });
});

// Certificates are never deleted (serial numbers must not be reused); they are cancelled with a reason.
r.post('/:id/cancel', (req, res) => {
  const c = db.prepare('SELECT * FROM certificates WHERE id = ? AND school_id = ?').get(Number(req.params.id), sid(req));
  if (!c) return res.status(404).json({ error: 'Certificate not found.' });
  if (c.status === 'cancelled') return res.status(400).json({ error: 'Already cancelled.' });
  if (req.user.role !== 'principal' && c.issued_by !== req.user.uid) return res.status(403).json({ error: 'Only the person who issued it (or the principal) can cancel it.' });
  const why = str(req.body?.reason, 200);
  if (!why) return res.status(400).json({ error: 'Give a reason for cancelling.' });
  db.prepare("UPDATE certificates SET status = 'cancelled', cancel_reason = ? WHERE id = ?").run(why, c.id);
  res.json({ ok: true });
});

export default r;
