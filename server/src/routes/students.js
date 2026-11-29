// Students module: Student Register, New Admissions, Promote Students, Student Photos.
// Every query is scoped to the signed-in user's school (req.user.schoolId).
import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync, unlinkSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { db, tx } from '../db.js';
import { removeDocFile } from './documents.js';
import { validateCustom, saveCustom, customValues } from './formfields.js';
import { requirePerm } from '../perms.js';

const r = Router();
const PHOTO_DIR = resolve(process.env.PRIVATE_DIR || 'private', 'students');
mkdirSync(PHOTO_DIR, { recursive: true });

// Kept in sync with app/src/data/classes.js
export const CLASSES = ['Playgroup', 'Nursery', 'Prep', ...Array.from({ length: 12 }, (_, i) => `Class ${i + 1}`)];
export const SECTIONS = ['A', 'B', 'C', 'D', 'E', 'F'];
const BLOOD = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

// Principal and staff can manage students (teachers/students/parents get their own APIs later).
r.use(requirePerm('students'));

const str = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
// Server local date (set TZ=Asia/Karachi on the host if it runs in UTC).
const localDate = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const PHONE_RE = /^\+\d{1,4} \d{7,12}$/;

export function validate(body) {
  const d = {
    admission_no: str(body.admissionNo, 30),
    roll_no: str(body.rollNo, 20) || null,
    name: str(body.name, 120),
    father_name: str(body.fatherName, 120),
    gender: str(body.gender, 10).toLowerCase(),
    dob: str(body.dob, 10),
    bform: str(body.bform, 20).replace(/\D/g, '') || null,
    class_name: str(body.className, 30),
    section: str(body.section, 5) || null,
    admission_date: str(body.admissionDate, 10),
    guardian_phone: str(body.guardianPhone, 20),
    whatsapp: str(body.whatsapp, 20) || null,
    email: str(body.email, 160).toLowerCase() || null,
    address: str(body.address, 300) || null,
    previous_school: str(body.previousSchool, 160) || null,
    blood_group: str(body.bloodGroup, 3) || null,
    status: str(body.status, 12) || 'active',
  };
  const e = {};
  if (!d.name) e.name = 'Required.';
  if (!d.father_name) e.fatherName = 'Required.';
  if (!['male', 'female'].includes(d.gender)) e.gender = 'Select gender.';
  if (!isDate(d.dob)) e.dob = 'Enter a valid date.';
  else if (d.dob > localDate()) e.dob = 'Date of birth cannot be in the future.';
  if (d.bform && d.bform.length !== 13) e.bform = 'B-Form / CNIC must be 13 digits.';
  if (!CLASSES.includes(d.class_name)) e.className = 'Select a class.';
  if (d.section && !SECTIONS.includes(d.section)) e.section = 'Invalid section.';
  if (!isDate(d.admission_date)) e.admissionDate = 'Enter a valid date.';
  if (!PHONE_RE.test(d.guardian_phone)) e.guardianPhone = 'Enter a valid number.';
  if (d.whatsapp && !PHONE_RE.test(d.whatsapp)) e.whatsapp = 'Enter a valid number.';
  if (d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) e.email = 'Enter a valid email.';
  if (d.blood_group && !BLOOD.includes(d.blood_group)) e.bloodGroup = 'Invalid blood group.';
  if (!['active', 'left', 'graduated'].includes(d.status)) e.status = 'Invalid status.';
  return { d, e };
}

/** Optional photo: PNG/JPEG data URL ≤1MB. Returns {buf, ext} | null | {error}. */
function parsePhoto(v) {
  if (v === undefined || v === null || v === '') return null;
  const m = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(String(v));
  if (!m) return { error: 'Photo must be PNG or JPG.' };
  const buf = Buffer.from(m[2], 'base64');
  const isPng = buf.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  const isJpg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  if (!(isPng || isJpg)) return { error: 'Photo must be PNG or JPG.' };
  if (buf.length > 1024 * 1024) return { error: 'Photo must be 1MB or smaller.' };
  return { buf, ext: isPng ? 'png' : 'jpg' };
}
function savePhoto(photo, oldFile) {
  const name = `${randomBytes(16).toString('hex')}.${photo.ext}`;
  writeFileSync(join(PHOTO_DIR, name), photo.buf);
  if (oldFile) removePhoto(oldFile);
  return name;
}
function removePhoto(file) {
  const p = join(PHOTO_DIR, file);
  if (/^[a-f0-9]{32}\.(png|jpg)$/.test(file) && existsSync(p)) { try { unlinkSync(p); } catch { /* ignore */ } }
}

export function nextAdmissionNo(schoolId) {
  const rows = db.prepare("SELECT admission_no FROM students WHERE school_id = ? AND admission_no LIKE 'ADM-%'").all(schoolId);
  const max = rows.reduce((m, x) => Math.max(m, Number(x.admission_no.slice(4)) || 0), 0);
  return `ADM-${String(max + 1).padStart(4, '0')}`;
}

const out = (s) => s && ({
  id: s.id, admissionNo: s.admission_no, rollNo: s.roll_no, name: s.name, fatherName: s.father_name,
  gender: s.gender, dob: s.dob, bform: s.bform, className: s.class_name, section: s.section,
  admissionDate: s.admission_date, guardianPhone: s.guardian_phone, whatsapp: s.whatsapp, email: s.email,
  address: s.address, previousSchool: s.previous_school, bloodGroup: s.blood_group, status: s.status,
  hasPhoto: !!s.photo_file, photoVersion: s.updated_at, createdAt: s.created_at,
});

const getOwn = (req, id) => db.prepare('SELECT * FROM students WHERE id = ? AND school_id = ?').get(Number(id), req.user.schoolId);

// ---- list + filters ----
r.get('/', (req, res) => {
  const where = ['school_id = ?'];
  const args = [req.user.schoolId];
  const q = str(req.query.q, 80);
  if (q) {
    where.push('(name LIKE ? OR father_name LIKE ? OR admission_no LIKE ? OR roll_no LIKE ? OR guardian_phone LIKE ?)');
    const like = `%${q.replace(/[%_]/g, '')}%`;
    args.push(like, like, like, like, like);
  }
  if (CLASSES.includes(req.query.className)) { where.push('class_name = ?'); args.push(req.query.className); }
  if (SECTIONS.includes(req.query.section)) { where.push('section = ?'); args.push(req.query.section); }
  const status = req.query.status ?? 'active';
  if (['active', 'left', 'graduated'].includes(status)) { where.push('status = ?'); args.push(status); }
  if (['male', 'female'].includes(req.query.gender)) { where.push('gender = ?'); args.push(req.query.gender); }

  const limit = Math.min(Math.max(Number(req.query.limit) || 25, 1), 1000);
  const page = Math.max(Number(req.query.page) || 1, 1);
  const w = where.join(' AND ');
  const total = db.prepare(`SELECT COUNT(*) AS n FROM students WHERE ${w}`).get(...args).n;
  const order = `CASE class_name ${CLASSES.map((c, i) => `WHEN '${c}' THEN ${i}`).join(' ')} END, section, name`;
  const rows = db.prepare(`SELECT * FROM students WHERE ${w} ORDER BY ${order} LIMIT ? OFFSET ?`).all(...args, limit, (page - 1) * limit);
  res.json({ items: rows.map(out), total, page, limit });
});

// ---- school details printed on identity cards ----
r.get('/school-info', (req, res) => {
  const x = db.prepare('SELECT name, address, city, state, mobile, email FROM schools WHERE school_id = ?').get(req.user.schoolId);
  res.json({ name: x.name, address: x.address, city: x.city, state: x.state, phone: x.mobile, email: x.email });
});

// ---- dashboard numbers ----
r.get('/stats', (req, res) => {
  const s = req.user.schoolId;
  const one = (sql, ...a) => db.prepare(sql).get(s, ...a).n;
  const month = localDate().slice(0, 7);
  res.json({
    active: one("SELECT COUNT(*) AS n FROM students WHERE school_id = ? AND status = 'active'"),
    total: one('SELECT COUNT(*) AS n FROM students WHERE school_id = ?'),
    boys: one("SELECT COUNT(*) AS n FROM students WHERE school_id = ? AND status = 'active' AND gender = 'male'"),
    girls: one("SELECT COUNT(*) AS n FROM students WHERE school_id = ? AND status = 'active' AND gender = 'female'"),
    admissionsThisMonth: {
      boys: one("SELECT COUNT(*) AS n FROM students WHERE school_id = ? AND gender = 'male' AND substr(admission_date,1,7) = ?", month),
      girls: one("SELECT COUNT(*) AS n FROM students WHERE school_id = ? AND gender = 'female' AND substr(admission_date,1,7) = ?", month),
    },
    byClass: db.prepare("SELECT class_name AS className, COUNT(*) AS n FROM students WHERE school_id = ? AND status = 'active' GROUP BY class_name").all(s),
  });
});

r.get('/next-admission-no', (req, res) => res.json({ admissionNo: nextAdmissionNo(req.user.schoolId) }));

r.get('/:id', (req, res) => {
  const s = getOwn(req, req.params.id);
  if (!s) return res.status(404).json({ error: 'Student not found.' });
  res.json({ ...out(s), custom: customValues(req.user.schoolId, s.id) });
});

// Photos are private (children's images): served only to signed-in users of the same school.
r.get('/:id/photo', (req, res) => {
  const s = getOwn(req, req.params.id);
  if (!s?.photo_file) return res.status(404).end();
  res.set('Cache-Control', 'private, max-age=300');
  res.sendFile(join(PHOTO_DIR, s.photo_file));
});

r.post('/', (req, res) => {
  const { d, e } = validate(req.body || {});
  const photo = parsePhoto(req.body?.photo);
  if (photo?.error) e.photo = photo.error;
  const custom = validateCustom(req.user.schoolId, req.body?.custom);
  Object.assign(e, custom.errors);
  if (Object.keys(e).length) return res.status(400).json({ error: 'Please fix the highlighted fields.', fields: e });

  const result = tx(() => {
    const admissionNo = d.admission_no || nextAdmissionNo(req.user.schoolId);
    if (db.prepare('SELECT 1 FROM students WHERE school_id = ? AND admission_no = ?').get(req.user.schoolId, admissionNo)) {
      return { taken: true };
    }
    const info = db.prepare(`INSERT INTO students (school_id, admission_no, roll_no, name, father_name, gender, dob, bform, class_name, section,
        admission_date, guardian_phone, whatsapp, email, address, previous_school, blood_group, status)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(req.user.schoolId, admissionNo, d.roll_no, d.name, d.father_name, d.gender, d.dob, d.bform, d.class_name, d.section,
        d.admission_date, d.guardian_phone, d.whatsapp, d.email, d.address, d.previous_school, d.blood_group, d.status);
    const id = Number(info.lastInsertRowid);
    saveCustom(id, custom.values);
    return { id };
  });
  if (result.taken) return res.status(409).json({ error: 'Please fix the highlighted fields.', fields: { admissionNo: 'This admission number is already used.' } });
  if (photo) db.prepare('UPDATE students SET photo_file = ? WHERE id = ?').run(savePhoto(photo), result.id);
  res.status(201).json(out(db.prepare('SELECT * FROM students WHERE id = ?').get(result.id)));
});

r.put('/:id', (req, res) => {
  const cur = getOwn(req, req.params.id);
  if (!cur) return res.status(404).json({ error: 'Student not found.' });
  const { d, e } = validate({ ...req.body, admissionNo: req.body?.admissionNo || cur.admission_no });
  const photo = parsePhoto(req.body?.photo);
  if (photo?.error) e.photo = photo.error;
  // Custom fields are only checked/saved when the form sends them (other screens update students without them).
  const custom = req.body?.custom !== undefined ? validateCustom(req.user.schoolId, req.body.custom) : null;
  if (custom) Object.assign(e, custom.errors);
  if (Object.keys(e).length) return res.status(400).json({ error: 'Please fix the highlighted fields.', fields: e });
  if (d.admission_no !== cur.admission_no &&
      db.prepare('SELECT 1 FROM students WHERE school_id = ? AND admission_no = ? AND id <> ?').get(req.user.schoolId, d.admission_no, cur.id)) {
    return res.status(409).json({ error: 'Please fix the highlighted fields.', fields: { admissionNo: 'This admission number is already used.' } });
  }
  let photoFile = cur.photo_file;
  if (photo) photoFile = savePhoto(photo, cur.photo_file);
  else if (req.body?.removePhoto === true && cur.photo_file) { removePhoto(cur.photo_file); photoFile = null; }

  db.prepare(`UPDATE students SET admission_no=?, roll_no=?, name=?, father_name=?, gender=?, dob=?, bform=?, class_name=?, section=?,
      admission_date=?, guardian_phone=?, whatsapp=?, email=?, address=?, previous_school=?, blood_group=?, status=?, photo_file=?,
      updated_at=datetime('now') WHERE id=? AND school_id=?`)
    .run(d.admission_no, d.roll_no, d.name, d.father_name, d.gender, d.dob, d.bform, d.class_name, d.section, d.admission_date,
      d.guardian_phone, d.whatsapp, d.email, d.address, d.previous_school, d.blood_group, d.status, photoFile, cur.id, req.user.schoolId);
  if (custom) saveCustom(cur.id, custom.values);
  res.json(out(getOwn(req, cur.id)));
});

// Photo only (used by the Student Photos page).
r.put('/:id/photo', (req, res) => {
  const cur = getOwn(req, req.params.id);
  if (!cur) return res.status(404).json({ error: 'Student not found.' });
  const photo = parsePhoto(req.body?.photo);
  if (!photo || photo.error) return res.status(400).json({ error: photo?.error || 'Photo required.' });
  db.prepare("UPDATE students SET photo_file = ?, updated_at = datetime('now') WHERE id = ?").run(savePhoto(photo, cur.photo_file), cur.id);
  res.json(out(getOwn(req, cur.id)));
});

// Principal only: permanent delete (for records entered by mistake). Normal leaving uses status = 'left'.
r.delete('/:id', (req, res) => {
  if (req.user.role !== 'principal') return res.status(403).json({ error: 'Only the principal can delete records.' });
  const cur = getOwn(req, req.params.id);
  if (!cur) return res.status(404).json({ error: 'Student not found.' });
  // Never lose money records: a student with fee payments can only be marked "Left".
  if (db.prepare('SELECT 1 FROM payments WHERE student_id = ? AND school_id = ? LIMIT 1').get(cur.id, req.user.schoolId)) {
    return res.status(409).json({ error: 'This student has fee payments, so the record cannot be deleted. Set status to "Left school" instead.' });
  }
  // Remove the student's uploaded document files too (rows go with ON DELETE CASCADE).
  const docFiles = db.prepare('SELECT file FROM student_documents WHERE student_id = ?').all(cur.id).map((x) => x.file);
  db.prepare('DELETE FROM students WHERE id = ? AND school_id = ?').run(cur.id, req.user.schoolId);
  docFiles.forEach(removeDocFile);
  if (cur.photo_file) removePhoto(cur.photo_file);
  res.json({ ok: true });
});

// Promote Students: move selected students to a new class/section, or mark them graduated.
r.post('/promote', (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? [...new Set(req.body.ids.map(Number).filter(Number.isInteger))] : [];
  const graduate = req.body?.graduate === true;
  const toClass = str(req.body?.toClass, 30);
  const toSection = str(req.body?.toSection, 5) || null;
  if (!ids.length) return res.status(400).json({ error: 'Select at least one student.' });
  if (ids.length > 2000) return res.status(400).json({ error: 'Too many students at once.' });
  if (!graduate && !CLASSES.includes(toClass)) return res.status(400).json({ error: 'Select the class to promote to.' });
  if (toSection && !SECTIONS.includes(toSection)) return res.status(400).json({ error: 'Invalid section.' });

  const changed = tx(() => {
    let n = 0;
    const st = graduate
      ? db.prepare("UPDATE students SET status='graduated', updated_at=datetime('now') WHERE id=? AND school_id=? AND status='active'")
      : db.prepare("UPDATE students SET class_name=?, section=?, updated_at=datetime('now') WHERE id=? AND school_id=? AND status='active'");
    for (const id of ids) n += Number((graduate ? st.run(id, req.user.schoolId) : st.run(toClass, toSection, id, req.user.schoolId)).changes);
    return n;
  });
  res.json({ ok: true, changed });
});

export default r;
