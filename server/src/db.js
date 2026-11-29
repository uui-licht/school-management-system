// SQLite database using Node's built-in driver (no native build, no external server).
// For a larger deployment this module is the only place to swap in PostgreSQL.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const file = resolve(process.env.DB_FILE || 'data/school.db');
mkdirSync(dirname(file), { recursive: true });

export const db = new DatabaseSync(file);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS schools (
  school_id    TEXT PRIMARY KEY,              -- "S-12345678"
  name         TEXT NOT NULL,
  subdomain    TEXT NOT NULL UNIQUE,
  contact_name TEXT NOT NULL,
  country      TEXT NOT NULL,
  state        TEXT NOT NULL,
  city         TEXT NOT NULL,
  address      TEXT NOT NULL,
  email        TEXT NOT NULL,
  mobile       TEXT NOT NULL,
  whatsapp     TEXT NOT NULL,
  logo_path    TEXT,
  status       TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  reviewed_at  TEXT
);

CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  school_id     TEXT NOT NULL REFERENCES schools(school_id) ON DELETE CASCADE,
  role          TEXT NOT NULL CHECK (role IN ('principal','staff','teacher','student','parent')),
  name          TEXT NOT NULL,
  email         TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  active        INTEGER NOT NULL DEFAULT 1,
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (school_id, email)
);

CREATE TABLE IF NOT EXISTS students (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  school_id       TEXT NOT NULL REFERENCES schools(school_id) ON DELETE CASCADE,
  admission_no    TEXT NOT NULL,
  roll_no         TEXT,
  name            TEXT NOT NULL,
  father_name     TEXT NOT NULL,
  gender          TEXT NOT NULL CHECK (gender IN ('male','female')),
  dob             TEXT NOT NULL,                 -- YYYY-MM-DD
  bform           TEXT,                          -- B-Form / CNIC, 13 digits
  class_name      TEXT NOT NULL,
  section         TEXT,
  admission_date  TEXT NOT NULL,                 -- YYYY-MM-DD
  guardian_phone  TEXT NOT NULL,
  whatsapp        TEXT,
  email           TEXT,
  address         TEXT,
  previous_school TEXT,
  blood_group     TEXT,
  photo_file      TEXT,                          -- random name in PRIVATE_DIR/students
  status          TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','left','graduated')),
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (school_id, admission_no)
);
CREATE INDEX IF NOT EXISTS idx_students_school_class ON students (school_id, class_name, section);

-- ---------- Finance ----------
-- Monthly fee heads per class (e.g. Tuition Fee 3000 for Class 1).
CREATE TABLE IF NOT EXISTS fee_structure (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  school_id  TEXT NOT NULL REFERENCES schools(school_id) ON DELETE CASCADE,
  class_name TEXT NOT NULL,
  head       TEXT NOT NULL,
  amount     INTEGER NOT NULL CHECK (amount >= 0),   -- whole rupees
  UNIQUE (school_id, class_name, head)
);

-- One challan (fee voucher) per student per month.
CREATE TABLE IF NOT EXISTS challans (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  school_id   TEXT NOT NULL REFERENCES schools(school_id) ON DELETE CASCADE,
  challan_no  INTEGER NOT NULL,                       -- per-school running number
  student_id  INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  month       TEXT NOT NULL,                          -- YYYY-MM
  class_name  TEXT NOT NULL,                          -- class at time of billing
  section     TEXT,
  items       TEXT NOT NULL,                          -- JSON [{head, amount}]
  gross       INTEGER NOT NULL CHECK (gross >= 0),
  discount    INTEGER NOT NULL DEFAULT 0 CHECK (discount >= 0),
  paid        INTEGER NOT NULL DEFAULT 0 CHECK (paid >= 0),
  issue_date  TEXT NOT NULL,
  due_date    TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (school_id, challan_no),
  UNIQUE (school_id, student_id, month),
  CHECK (discount <= gross),
  CHECK (paid <= gross - discount)
);
CREATE INDEX IF NOT EXISTS idx_challans_school_month ON challans (school_id, month);

CREATE TABLE IF NOT EXISTS payments (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  school_id   TEXT NOT NULL REFERENCES schools(school_id) ON DELETE CASCADE,
  receipt_no  INTEGER NOT NULL,
  challan_id  INTEGER NOT NULL REFERENCES challans(id) ON DELETE CASCADE,
  student_id  INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  amount      INTEGER NOT NULL CHECK (amount > 0),
  method      TEXT NOT NULL CHECK (method IN ('cash','bank','online')),
  paid_on     TEXT NOT NULL,                          -- YYYY-MM-DD
  note        TEXT,
  received_by INTEGER REFERENCES users(id),
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (school_id, receipt_no)
);
CREATE INDEX IF NOT EXISTS idx_payments_school_date ON payments (school_id, paid_on);

-- ---------- Attendance ----------
CREATE TABLE IF NOT EXISTS student_attendance (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  school_id  TEXT NOT NULL REFERENCES schools(school_id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  date       TEXT NOT NULL,                                   -- YYYY-MM-DD
  status     TEXT NOT NULL CHECK (status IN ('present','absent','late','leave')),
  method     TEXT NOT NULL DEFAULT 'manual' CHECK (method IN ('manual','qr')),
  marked_at  TEXT NOT NULL DEFAULT (datetime('now')),
  marked_by  INTEGER REFERENCES users(id),
  UNIQUE (school_id, student_id, date)
);
CREATE INDEX IF NOT EXISTS idx_att_school_date ON student_attendance (school_id, date);

-- ---------- HR & Payroll ----------
CREATE TABLE IF NOT EXISTS staff (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  school_id     TEXT NOT NULL REFERENCES schools(school_id) ON DELETE CASCADE,
  staff_no      TEXT NOT NULL,                       -- EMP-0001
  type          TEXT NOT NULL CHECK (type IN ('teacher','other')),
  name          TEXT NOT NULL,
  guardian_name TEXT,                                -- father / husband
  gender        TEXT NOT NULL CHECK (gender IN ('male','female')),
  cnic          TEXT,                                -- 13 digits
  dob           TEXT,
  phone         TEXT NOT NULL,
  email         TEXT,
  address       TEXT,
  designation   TEXT NOT NULL,                       -- e.g. Teacher, Accountant, Peon
  subjects      TEXT,                                -- teachers: free text, e.g. "Maths, Physics"
  qualification TEXT,
  joining_date  TEXT NOT NULL,
  basic_salary  INTEGER NOT NULL DEFAULT 0 CHECK (basic_salary >= 0),
  allowances    INTEGER NOT NULL DEFAULT 0 CHECK (allowances >= 0),   -- fixed monthly
  bank_account  TEXT,
  status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','left')),
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (school_id, staff_no)
);

CREATE TABLE IF NOT EXISTS staff_attendance (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  school_id TEXT NOT NULL REFERENCES schools(school_id) ON DELETE CASCADE,
  staff_id  INTEGER NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  date      TEXT NOT NULL,
  status    TEXT NOT NULL CHECK (status IN ('present','absent','late','leave')),
  marked_by INTEGER REFERENCES users(id),
  marked_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (school_id, staff_id, date)
);

CREATE TABLE IF NOT EXISTS payslips (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  school_id        TEXT NOT NULL REFERENCES schools(school_id) ON DELETE CASCADE,
  staff_id         INTEGER NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  month            TEXT NOT NULL,                    -- YYYY-MM
  basic            INTEGER NOT NULL CHECK (basic >= 0),
  allowances       INTEGER NOT NULL DEFAULT 0 CHECK (allowances >= 0),
  absent_days      INTEGER NOT NULL DEFAULT 0 CHECK (absent_days >= 0),
  absent_deduction INTEGER NOT NULL DEFAULT 0 CHECK (absent_deduction >= 0),
  deductions       INTEGER NOT NULL DEFAULT 0 CHECK (deductions >= 0),  -- other (advance, fine…)
  note             TEXT,
  status           TEXT NOT NULL DEFAULT 'unpaid' CHECK (status IN ('unpaid','paid')),
  paid_on          TEXT,
  method           TEXT CHECK (method IN ('cash','bank','online')),
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (school_id, staff_id, month),
  CHECK (absent_deduction + deductions <= basic + allowances)
);

-- ---------- Classes, Subjects & Timetable ----------
-- A class-section the school runs, e.g. "Class 3 – A". class_name comes from the fixed class list.
CREATE TABLE IF NOT EXISTS classes (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  school_id        TEXT NOT NULL REFERENCES schools(school_id) ON DELETE CASCADE,
  class_name       TEXT NOT NULL,
  section          TEXT NOT NULL DEFAULT '',           -- '' = no section
  class_teacher_id INTEGER REFERENCES staff(id) ON DELETE SET NULL,
  room             TEXT,
  capacity         INTEGER CHECK (capacity IS NULL OR capacity > 0),
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (school_id, class_name, section)
);

CREATE TABLE IF NOT EXISTS subjects (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  school_id TEXT NOT NULL REFERENCES schools(school_id) ON DELETE CASCADE,
  name      TEXT NOT NULL,
  code      TEXT,
  UNIQUE (school_id, name)
);

-- Which subjects a class studies, who teaches them, and how many periods a week.
CREATE TABLE IF NOT EXISTS class_subjects (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  school_id        TEXT NOT NULL REFERENCES schools(school_id) ON DELETE CASCADE,
  class_id         INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  subject_id       INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  teacher_id       INTEGER REFERENCES staff(id) ON DELETE SET NULL,
  periods_per_week INTEGER NOT NULL DEFAULT 0 CHECK (periods_per_week BETWEEN 0 AND 60),
  UNIQUE (class_id, subject_id)
);

-- Bell schedule: the school's daily periods (same for every teaching day).
CREATE TABLE IF NOT EXISTS periods (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  school_id  TEXT NOT NULL REFERENCES schools(school_id) ON DELETE CASCADE,
  idx        INTEGER NOT NULL,                        -- order in the day, 1..n
  label      TEXT NOT NULL,                           -- "Period 1", "Break"
  start_time TEXT NOT NULL,                           -- HH:MM
  end_time   TEXT NOT NULL,
  is_break   INTEGER NOT NULL DEFAULT 0,
  UNIQUE (school_id, idx)
);

CREATE TABLE IF NOT EXISTS timetable (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  school_id  TEXT NOT NULL REFERENCES schools(school_id) ON DELETE CASCADE,
  class_id   INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  day        INTEGER NOT NULL CHECK (day BETWEEN 1 AND 6),   -- 1 = Monday … 6 = Saturday
  period_idx INTEGER NOT NULL,
  subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  teacher_id INTEGER REFERENCES staff(id) ON DELETE SET NULL,
  UNIQUE (class_id, day, period_idx)
);
CREATE INDEX IF NOT EXISTS idx_tt_teacher ON timetable (school_id, teacher_id, day, period_idx);

-- ---------- Exams & Results ----------
CREATE TABLE IF NOT EXISTS exams (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  school_id  TEXT NOT NULL REFERENCES schools(school_id) ON DELETE CASCADE,
  name       TEXT NOT NULL,                         -- "Mid Term 2026"
  start_date TEXT,
  end_date   TEXT,
  published  INTEGER NOT NULL DEFAULT 0,            -- results visible to students/parents (later)
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (school_id, name)
);

-- One paper = one subject of one class in an exam.
CREATE TABLE IF NOT EXISTS exam_papers (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  school_id   TEXT NOT NULL REFERENCES schools(school_id) ON DELETE CASCADE,
  exam_id     INTEGER NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  class_id    INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  subject_id  INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  total_marks INTEGER NOT NULL CHECK (total_marks BETWEEN 1 AND 1000),
  pass_marks  INTEGER NOT NULL CHECK (pass_marks >= 0),
  paper_date  TEXT,
  UNIQUE (exam_id, class_id, subject_id),
  CHECK (pass_marks <= total_marks)
);

CREATE TABLE IF NOT EXISTS exam_marks (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  school_id  TEXT NOT NULL REFERENCES schools(school_id) ON DELETE CASCADE,
  paper_id   INTEGER NOT NULL REFERENCES exam_papers(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  obtained   REAL,                                   -- NULL when absent
  absent     INTEGER NOT NULL DEFAULT 0,
  entered_by INTEGER REFERENCES users(id),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (paper_id, student_id)
);

-- School grading scale (percentage bands). Defaults are used when a school has none.
CREATE TABLE IF NOT EXISTS grade_scale (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  school_id TEXT NOT NULL REFERENCES schools(school_id) ON DELETE CASCADE,
  min_pct   REAL NOT NULL CHECK (min_pct BETWEEN 0 AND 100),
  grade     TEXT NOT NULL,
  remark    TEXT,
  UNIQUE (school_id, min_pct)
);

-- ---------- Notices & Communication ----------
CREATE TABLE IF NOT EXISTS notices (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  school_id  TEXT NOT NULL REFERENCES schools(school_id) ON DELETE CASCADE,
  title      TEXT NOT NULL,
  body       TEXT NOT NULL,
  category   TEXT NOT NULL DEFAULT 'notice' CHECK (category IN ('notice','event','holiday','exam','fee')),
  audience   TEXT NOT NULL,                          -- JSON {roles:[students,parents,staff], classes:[...]} (no classes = all)
  publish_on TEXT NOT NULL,                          -- YYYY-MM-DD (scheduled notices appear on this date)
  expires_on TEXT,
  event_date TEXT,
  pinned     INTEGER NOT NULL DEFAULT 0,
  created_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_notices_school ON notices (school_id, publish_on);

CREATE TABLE IF NOT EXISTS notice_reads (
  notice_id INTEGER NOT NULL REFERENCES notices(id) ON DELETE CASCADE,
  user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  read_at   TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (notice_id, user_id)
);

CREATE TABLE IF NOT EXISTS complaints (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  school_id   TEXT NOT NULL REFERENCES schools(school_id) ON DELETE CASCADE,
  student_id  INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  user_id     INTEGER REFERENCES users(id) ON DELETE SET NULL,   -- student or parent who raised it
  category    TEXT NOT NULL CHECK (category IN ('academic','fees','transport','behaviour','facilities','other')),
  subject     TEXT NOT NULL,
  message     TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_progress','closed')),
  response    TEXT,
  responded_by INTEGER REFERENCES users(id),
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_complaints_school ON complaints (school_id, status);

-- ---------- Homework, Classwork & Assignments ----------
CREATE TABLE IF NOT EXISTS tasks (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  school_id   TEXT NOT NULL REFERENCES schools(school_id) ON DELETE CASCADE,
  type        TEXT NOT NULL CHECK (type IN ('homework','classwork','assignment')),
  class_id    INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  subject_id  INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  details     TEXT,
  link_url    TEXT,                                  -- optional reference link (video, worksheet)
  assigned_on TEXT NOT NULL,                         -- YYYY-MM-DD
  due_on      TEXT,                                  -- homework/assignment due date
  created_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_tasks_class ON tasks (school_id, class_id, assigned_on);

-- Per-student progress: the student can tick "done"; the teacher checks it.
CREATE TABLE IF NOT EXISTS task_students (
  task_id      INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  student_id   INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  student_done INTEGER NOT NULL DEFAULT 0,
  checked      TEXT CHECK (checked IN ('done','incomplete','not_done')),
  remark       TEXT,
  updated_at   TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (task_id, student_id)
);

-- ---------- Expenses ----------
-- Monthly templates (rent, internet, …) that are recorded once per month.
CREATE TABLE IF NOT EXISTS recurring_expenses (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  school_id   TEXT NOT NULL REFERENCES schools(school_id) ON DELETE CASCADE,
  category    TEXT NOT NULL,
  description TEXT NOT NULL,
  amount      INTEGER NOT NULL CHECK (amount > 0),
  day_of_month INTEGER NOT NULL CHECK (day_of_month BETWEEN 1 AND 28),
  paid_to     TEXT,
  method      TEXT NOT NULL DEFAULT 'cash' CHECK (method IN ('cash','bank','online')),
  active      INTEGER NOT NULL DEFAULT 1,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS expenses (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  school_id    TEXT NOT NULL REFERENCES schools(school_id) ON DELETE CASCADE,
  date         TEXT NOT NULL,                        -- YYYY-MM-DD
  category     TEXT NOT NULL,
  description  TEXT NOT NULL,
  amount       INTEGER NOT NULL CHECK (amount > 0),  -- whole rupees
  method       TEXT NOT NULL CHECK (method IN ('cash','bank','online')),
  paid_to      TEXT,
  reference    TEXT,                                 -- bill / receipt no
  recurring_id INTEGER REFERENCES recurring_expenses(id) ON DELETE SET NULL,
  month_key    TEXT,                                 -- YYYY-MM, set when created from a recurring template
  created_by   INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_expenses_school_date ON expenses (school_id, date);
CREATE UNIQUE INDEX IF NOT EXISTS idx_expenses_recurring_month ON expenses (recurring_id, month_key) WHERE recurring_id IS NOT NULL;

-- ---------- Certificates ----------
-- One register for every certificate type. "subject" is a snapshot of the student/staff details at issue time,
-- so a printed certificate never changes later.
CREATE TABLE IF NOT EXISTS certificates (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  school_id  TEXT NOT NULL REFERENCES schools(school_id) ON DELETE CASCADE,
  type       TEXT NOT NULL,
  serial_no  INTEGER NOT NULL,                      -- running number per school + type
  student_id INTEGER REFERENCES students(id) ON DELETE SET NULL,
  staff_id   INTEGER REFERENCES staff(id) ON DELETE SET NULL,
  subject    TEXT NOT NULL,                         -- JSON snapshot
  title      TEXT,
  reason     TEXT,
  details    TEXT NOT NULL DEFAULT '{}',            -- JSON, type-specific fields
  issued_on  TEXT NOT NULL,
  issued_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  status     TEXT NOT NULL DEFAULT 'issued' CHECK (status IN ('issued','cancelled')),
  cancel_reason TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (school_id, type, serial_no)
);
CREATE INDEX IF NOT EXISTS idx_certificates_school_type ON certificates (school_id, type, issued_on);

-- ---------- Student leave requests (from the app) ----------
CREATE TABLE IF NOT EXISTS student_leaves (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  school_id    TEXT NOT NULL REFERENCES schools(school_id) ON DELETE CASCADE,
  student_id   INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  from_date    TEXT NOT NULL,
  to_date      TEXT NOT NULL,
  type         TEXT NOT NULL CHECK (type IN ('sick','family','travel','other')),
  reason       TEXT NOT NULL,
  applied_by   INTEGER REFERENCES users(id) ON DELETE SET NULL,
  status       TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','cancelled')),
  review_note  TEXT,
  reviewed_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at  TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (to_date >= from_date)
);
CREATE INDEX IF NOT EXISTS idx_student_leaves_school ON student_leaves (school_id, status, from_date);

-- ---------- Messages (app <-> teachers / school office) ----------
-- A thread is between one family login (student or parent, about one child) and either a teacher (staff_id)
-- or the school office (office = 1: principal and staff with the Communication permission).
CREATE TABLE IF NOT EXISTS message_threads (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  school_id      TEXT NOT NULL REFERENCES schools(school_id) ON DELETE CASCADE,
  student_id     INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  family_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  staff_id       INTEGER REFERENCES staff(id) ON DELETE SET NULL,
  office         INTEGER NOT NULL DEFAULT 0,
  subject        TEXT NOT NULL,
  started_by     INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  last_at        TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_threads_family ON message_threads (family_user_id, last_at);
CREATE INDEX IF NOT EXISTS idx_threads_school ON message_threads (school_id, last_at);

CREATE TABLE IF NOT EXISTS messages (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  thread_id  INTEGER NOT NULL REFERENCES message_threads(id) ON DELETE CASCADE,
  sender_id  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  body       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_messages_thread ON messages (thread_id, id);

-- ---------- Student documents (private files) ----------
CREATE TABLE IF NOT EXISTS student_documents (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  school_id   TEXT NOT NULL REFERENCES schools(school_id) ON DELETE CASCADE,
  student_id  INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  category    TEXT NOT NULL,
  title       TEXT,
  file        TEXT NOT NULL,          -- random name in PRIVATE_DIR/documents
  file_name   TEXT NOT NULL,          -- original name, for downloads
  size        INTEGER NOT NULL,
  uploaded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_student_documents ON student_documents (student_id);

CREATE TABLE IF NOT EXISTS message_reads (
  thread_id INTEGER NOT NULL REFERENCES message_threads(id) ON DELETE CASCADE,
  user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  last_read INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (thread_id, user_id)
);
`);

/** Run several statements atomically. */
export function tx(fn) {
  db.exec('BEGIN');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
