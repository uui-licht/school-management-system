// Staff logins & access control.
// The principal can do everything. Teacher/staff logins get a list of module permissions,
// checked against the database on EVERY request so changes and deactivation apply immediately.
import { db } from './db.js';
import { readSession } from './security.js';

// Migration: link users to staff records and store permissions.
const cols = new Set(db.prepare('PRAGMA table_info(users)').all().map((c) => c.name));
if (!cols.has('staff_id')) db.exec('ALTER TABLE users ADD COLUMN staff_id INTEGER REFERENCES staff(id)');
if (!cols.has('permissions')) db.exec("ALTER TABLE users ADD COLUMN permissions TEXT NOT NULL DEFAULT '[]'");
if (!cols.has('last_login')) db.exec('ALTER TABLE users ADD COLUMN last_login TEXT');
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_staff ON users (staff_id) WHERE staff_id IS NOT NULL');
// Student logins link to one student; parent logins are identified by the guardian phone
// and see every active student with that phone (so siblings appear automatically).
if (!cols.has('student_id')) db.exec('ALTER TABLE users ADD COLUMN student_id INTEGER REFERENCES students(id) ON DELETE CASCADE');
if (!cols.has('parent_phone')) db.exec('ALTER TABLE users ADD COLUMN parent_phone TEXT');
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_student ON users (student_id) WHERE student_id IS NOT NULL');
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_parent ON users (school_id, parent_phone) WHERE parent_phone IS NOT NULL');

/** "+92 300-1112222", "03001112222", "923001112222" → "+923001112222" (Pakistani numbers; others keep their code). */
export function normPhone(v) {
  let d = String(v || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('0')) d = `92${d.slice(1)}`;
  if (d.length === 10 && d.startsWith('3')) d = `92${d}`;
  return d.length >= 9 ? `+${d}` : '';
}
// SQL expression that normalises students.guardian_phone the same way for the common stored form "+92 3001112222".
export const SQL_GUARDIAN = "REPLACE(REPLACE(s.guardian_phone, ' ', ''), '-', '')";

// Permission keys a principal can grant. Salary/payroll and school settings stay principal-only.
export const PERMISSIONS = {
  students: 'Students & Parents (register, admissions, promotion, photos)',
  attendance: 'Attendance (students and staff)',
  fees: 'Finance (fee structure, challans, collect fee)',
  hr: 'Staff records (teachers & other staff, without salaries)',
  academics: 'Academics',
  classes: 'Classes & Timetable',
  certificates: 'Certificates',
  expenses: 'Expenses',
  website: 'My Website',
  communication: 'Communication & Social Media',
  homework: 'Homework & classwork (teachers: only classes/subjects they teach)',
};
export const cleanPerms = (list) => [...new Set((Array.isArray(list) ? list : []).filter((p) => Object.hasOwn(PERMISSIONS, p)))];

/** Loads the signed-in user fresh from the DB. Returns null if the session is no longer valid. */
export function currentUser(req) {
  const s = readSession(req);
  if (!s || s.kind !== 'user') return null;
  const u = db.prepare(`SELECT u.id, u.school_id, u.role, u.name, u.email, u.active, u.permissions, u.staff_id, u.student_id, u.parent_phone,
                               st.status AS staff_status, stu.status AS student_status, sc.status AS school_status
                        FROM users u JOIN schools sc ON sc.school_id = u.school_id
                        LEFT JOIN staff st ON st.id = u.staff_id LEFT JOIN students stu ON stu.id = u.student_id
                        WHERE u.id = ? AND u.school_id = ?`).get(s.uid, s.schoolId);
  if (!u || !u.active || u.school_status !== 'approved') return null;
  if (['teacher', 'staff'].includes(u.role) && u.staff_status !== 'active') return null; // staff member has left
  if (u.role === 'student' && u.student_status !== 'active') return null;               // student left / graduated
  let perms = [];
  try { perms = cleanPerms(JSON.parse(u.permissions)); } catch { /* ignore */ }
  // Students and parents never get ERP permissions, whatever is stored.
  if (['student', 'parent'].includes(u.role)) perms = [];
  return { uid: u.id, schoolId: u.school_id, role: u.role, name: u.name, email: u.email, staffId: u.staff_id,
    studentId: u.student_id, parentPhone: u.parent_phone, perms };
}

export const can = (user, key) => user.role === 'principal' || user.perms.includes(key);

/** Express middleware: signed in AND has the permission (principal always passes). key=null means principal only. */
export function requirePerm(key) {
  return (req, res, next) => {
    const u = currentUser(req);
    if (!u) return res.status(401).json({ error: 'Not signed in.' });
    req.user = u;
    if (key === null ? u.role !== 'principal' : !can(u, key)) {
      return res.status(403).json({ error: key === null ? 'Only the principal can do this.' : "You don't have access to this section." });
    }
    next();
  };
}
