// Student leave requests. Students/parents apply in the app (portal.js); staff with the
// Attendance permission approve or reject them here (Attendance → Leave Requests).
import { Router } from 'express';
import { db, tx } from '../db.js';
import { requirePerm } from '../perms.js';

const r = Router();

export const LEAVE_TYPES = { sick: 'Sick', family: 'Family / urgent work', travel: 'Travel', other: 'Other' };
const pad = (n) => String(n).padStart(2, '0');
export const localDate = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const days = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 864e5) + 1;

export const leaveOut = (l) => ({ id: l.id, studentId: l.student_id, fromDate: l.from_date, toDate: l.to_date, days: days(l.from_date, l.to_date),
  type: l.type, reason: l.reason, status: l.status, reviewNote: l.review_note, reviewedBy: l.reviewer ?? null, reviewedAt: l.reviewed_at,
  appliedBy: l.applicant ?? null, createdAt: l.created_at });

/** Validates an application from the app. Returns {d} or {error}. */
export function readLeave(b, studentId) {
  const d = { from: b?.fromDate, to: b?.toDate || b?.fromDate, type: LEAVE_TYPES[b?.type] ? b.type : null,
    reason: typeof b?.reason === 'string' ? b.reason.trim().slice(0, 500) : '' };
  if (!isDate(d.from) || !isDate(d.to)) return { error: 'Choose the dates.' };
  if (d.to < d.from) return { error: 'The last day is before the first day.' };
  const today = localDate();
  const weekAgo = (() => { const x = new Date(); x.setDate(x.getDate() - 7); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; })();
  if (d.from < weekAgo) return { error: 'Leave can be applied at most 7 days after it started.' };
  if (days(d.from, d.to) > 30) return { error: 'One request can be for at most 30 days.' };
  if (d.from > today && days(today, d.from) > 90) return { error: 'Leave can be applied at most 90 days in advance.' };
  if (!d.type) return { error: 'Choose the type of leave.' };
  if (d.reason.length < 5) return { error: 'Write the reason (at least 5 characters).' };
  const overlap = db.prepare(`SELECT id FROM student_leaves WHERE student_id = ? AND status IN ('pending','approved')
                              AND from_date <= ? AND to_date >= ?`).get(studentId, d.to, d.from);
  if (overlap) return { error: 'There is already a leave request for some of these days.' };
  return { d };
}

/** Student ids with approved leave on `date` (used by Manual Entry to pre-fill "Leave"). */
export function onLeave(schoolId, date) {
  return new Set(db.prepare(`SELECT student_id FROM student_leaves WHERE school_id = ? AND status = 'approved' AND from_date <= ? AND to_date >= ?`)
    .all(schoolId, date, date).map((x) => x.student_id));
}

// ================= ERP =================
r.use(requirePerm('attendance'));
const SELECT = `SELECT l.*, s.name, s.father_name, s.admission_no, s.class_name, s.section, s.guardian_phone,
                       ua.name AS applicant, ur.name AS reviewer
                FROM student_leaves l JOIN students s ON s.id = l.student_id
                LEFT JOIN users ua ON ua.id = l.applied_by LEFT JOIN users ur ON ur.id = l.reviewed_by`;
const erpOut = (l) => ({ ...leaveOut(l), student: { id: l.student_id, name: l.name, fatherName: l.father_name, admissionNo: l.admission_no,
  className: l.class_name, section: l.section, guardianPhone: l.guardian_phone } });

r.get('/', (req, res) => {
  const where = ['l.school_id = ?']; const args = [req.user.schoolId];
  const status = ['pending', 'approved', 'rejected', 'cancelled'].includes(req.query.status) ? req.query.status : null;
  if (status) { where.push('l.status = ?'); args.push(status); }
  if (typeof req.query.className === 'string' && req.query.className) { where.push('s.class_name = ?'); args.push(req.query.className); }
  const rows = db.prepare(`${SELECT} WHERE ${where.join(' AND ')}
                           ORDER BY CASE l.status WHEN 'pending' THEN 0 ELSE 1 END, l.from_date DESC, l.id DESC LIMIT 500`).all(...args);
  const pending = db.prepare("SELECT COUNT(*) AS n FROM student_leaves WHERE school_id = ? AND status = 'pending'").get(req.user.schoolId).n;
  const today = db.prepare("SELECT COUNT(*) AS n FROM student_leaves WHERE school_id = ? AND status = 'approved' AND from_date <= ? AND to_date >= ?")
    .get(req.user.schoolId, localDate(), localDate()).n;
  res.json({ pending, onLeaveToday: today, items: rows.map(erpOut) });
});

// Approve or reject a pending request: { status: 'approved'|'rejected', note }
// Approving also turns any "Absent" already marked in the leave period into "Leave".
r.put('/:id', (req, res) => {
  const l = db.prepare('SELECT * FROM student_leaves WHERE id = ? AND school_id = ?').get(Number(req.params.id), req.user.schoolId);
  if (!l) return res.status(404).json({ error: 'Leave request not found.' });
  if (l.status !== 'pending') return res.status(400).json({ error: `This request is already ${l.status}.` });
  const status = ['approved', 'rejected'].includes(req.body?.status) ? req.body.status : null;
  if (!status) return res.status(400).json({ error: 'Approve or reject.' });
  const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 300) : '';
  if (status === 'rejected' && !note) return res.status(400).json({ error: 'Give a reason for rejecting (parents will see it).' });
  const changed = tx(() => {
    db.prepare("UPDATE student_leaves SET status = ?, review_note = ?, reviewed_by = ?, reviewed_at = datetime('now') WHERE id = ?")
      .run(status, note || null, req.user.uid, l.id);
    if (status !== 'approved') return 0;
    return Number(db.prepare(`UPDATE student_attendance SET status = 'leave', marked_by = ?, marked_at = datetime('now')
                              WHERE school_id = ? AND student_id = ? AND date BETWEEN ? AND ? AND status = 'absent'`)
      .run(req.user.uid, l.school_id, l.student_id, l.from_date, l.to_date).changes);
  });
  res.json({ ok: true, attendanceUpdated: changed, item: erpOut(db.prepare(`${SELECT} WHERE l.id = ?`).get(l.id)) });
});

export default r;
