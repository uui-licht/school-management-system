// Form Builder (Students → Form Builder): the school's own extra fields on the admission form,
// plus hiding optional built-in fields. Values are stored per student in student_field_values.
import { Router } from 'express';
import { db, tx } from '../db.js';
import { requirePerm } from '../perms.js';

db.exec(`CREATE TABLE IF NOT EXISTS school_settings (
  school_id TEXT NOT NULL REFERENCES schools(school_id) ON DELETE CASCADE,
  key       TEXT NOT NULL,
  value     TEXT NOT NULL,
  PRIMARY KEY (school_id, key)
);
CREATE TABLE IF NOT EXISTS student_form_fields (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  school_id  TEXT NOT NULL REFERENCES schools(school_id) ON DELETE CASCADE,
  label      TEXT NOT NULL,
  type       TEXT NOT NULL CHECK (type IN ('text','textarea','number','date','select','yesno')),
  options    TEXT NOT NULL DEFAULT '[]',
  required   INTEGER NOT NULL DEFAULT 0,
  help       TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS student_field_values (
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  field_id   INTEGER NOT NULL REFERENCES student_form_fields(id) ON DELETE CASCADE,
  value      TEXT NOT NULL,
  PRIMARY KEY (student_id, field_id)
);`);

/** Optional built-in admission fields a school may hide (required ones like name, class, phone can't be hidden). */
export const HIDEABLE = { rollNo: 'Roll No', bform: 'B-Form / CNIC No', bloodGroup: 'Blood Group', previousSchool: 'Previous School',
  whatsapp: 'WhatsApp', email: 'Email', address: 'Address' };
const TYPES = ['text', 'textarea', 'number', 'date', 'select', 'yesno'];
const MAX_FIELDS = 30;
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

const fieldOut = (f) => ({ id: f.id, label: f.label, type: f.type, options: JSON.parse(f.options || '[]'), required: !!f.required, help: f.help, order: f.sort_order });
export const formFields = (schoolId) => db.prepare('SELECT * FROM student_form_fields WHERE school_id = ? ORDER BY sort_order, id').all(schoolId).map(fieldOut);

export function hiddenFields(schoolId) {
  const row = db.prepare("SELECT value FROM school_settings WHERE school_id = ? AND key = 'student_form_hidden'").get(schoolId);
  try { return (row ? JSON.parse(row.value) : []).filter((k) => HIDEABLE[k]); } catch { return []; }
}

/** Validates `custom` ({fieldId: value}) from the admission form. Returns {values: Map, errors: {custom_<id>: msg}}. */
export function validateCustom(schoolId, custom) {
  const fields = formFields(schoolId);
  const input = custom && typeof custom === 'object' ? custom : {};
  const values = new Map(); const errors = {};
  for (const f of fields) {
    let v = input[f.id];
    if (f.type === 'yesno') v = v === true || v === 'yes' ? 'yes' : v === false || v === 'no' ? 'no' : '';
    else v = typeof v === 'number' ? String(v) : str(v, f.type === 'textarea' ? 1000 : 200);
    if (!v) { if (f.required) errors[`custom_${f.id}`] = 'Required.'; values.set(f.id, null); continue; }
    if (f.type === 'number' && !/^-?\d+(\.\d+)?$/.test(v)) errors[`custom_${f.id}`] = 'Enter a number.';
    if (f.type === 'date' && (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v)))) errors[`custom_${f.id}`] = 'Enter a valid date.';
    if (f.type === 'select' && !f.options.includes(v)) errors[`custom_${f.id}`] = 'Choose one of the options.';
    values.set(f.id, v);
  }
  return { values, errors };
}

export function saveCustom(studentId, values) {
  const up = db.prepare(`INSERT INTO student_field_values (student_id, field_id, value) VALUES (?,?,?)
                         ON CONFLICT (student_id, field_id) DO UPDATE SET value = excluded.value`);
  const del = db.prepare('DELETE FROM student_field_values WHERE student_id = ? AND field_id = ?');
  for (const [fid, v] of values) (v === null ? del.run(studentId, fid) : up.run(studentId, fid, v));
}

/** Custom field values of a student, in form order (only fields that still exist). */
export function customValues(schoolId, studentId) {
  const vals = new Map(db.prepare('SELECT field_id, value FROM student_field_values WHERE student_id = ?').all(studentId).map((x) => [x.field_id, x.value]));
  return formFields(schoolId).map((f) => ({ fieldId: f.id, label: f.label, type: f.type, value: vals.get(f.id) ?? null }));
}

// ================= Builder API =================
const r = Router();
r.use(requirePerm('students'));
const principalOnly = (req, res, next) => (req.user.role === 'principal' ? next() : res.status(403).json({ error: 'Only the principal can change the admission form.' }));

r.get('/', (req, res) => {
  const fields = formFields(req.user.schoolId);
  const used = new Map(db.prepare(`SELECT v.field_id, COUNT(*) AS n FROM student_field_values v JOIN student_form_fields f ON f.id = v.field_id
                                   WHERE f.school_id = ? GROUP BY v.field_id`).all(req.user.schoolId).map((x) => [x.field_id, x.n]));
  res.json({ fields: fields.map((f) => ({ ...f, filled: used.get(f.id) || 0 })), hidden: hiddenFields(req.user.schoolId), hideable: HIDEABLE,
    canEdit: req.user.role === 'principal' });
});

function readField(b) {
  const d = { label: str(b?.label, 60), type: TYPES.includes(b?.type) ? b.type : null, required: !!b?.required, help: str(b?.help, 120) || null };
  if (!d.label) return { error: 'Enter the field name.' };
  if (!d.type) return { error: 'Choose the field type.' };
  d.options = [];
  if (d.type === 'select') {
    d.options = [...new Set((Array.isArray(b?.options) ? b.options : []).map((o) => str(o, 60)).filter(Boolean))];
    if (d.options.length < 2) return { error: 'A dropdown needs at least 2 options.' };
    if (d.options.length > 30) return { error: 'At most 30 options.' };
  }
  return { d };
}

r.post('/fields', principalOnly, (req, res) => {
  const { d, error } = readField(req.body);
  if (error) return res.status(400).json({ error });
  const n = db.prepare('SELECT COUNT(*) AS n, COALESCE(MAX(sort_order),0) AS mx FROM student_form_fields WHERE school_id = ?').get(req.user.schoolId);
  if (n.n >= MAX_FIELDS) return res.status(400).json({ error: `At most ${MAX_FIELDS} extra fields.` });
  if (db.prepare('SELECT 1 FROM student_form_fields WHERE school_id = ? AND lower(label) = lower(?)').get(req.user.schoolId, d.label)) {
    return res.status(409).json({ error: 'A field with this name already exists.' });
  }
  db.prepare('INSERT INTO student_form_fields (school_id, label, type, options, required, help, sort_order) VALUES (?,?,?,?,?,?,?)')
    .run(req.user.schoolId, d.label, d.type, JSON.stringify(d.options), d.required ? 1 : 0, d.help, n.mx + 1);
  res.status(201).json(formFields(req.user.schoolId));
});

r.put('/fields/:id', principalOnly, (req, res) => {
  const f = db.prepare('SELECT * FROM student_form_fields WHERE id = ? AND school_id = ?').get(Number(req.params.id), req.user.schoolId);
  if (!f) return res.status(404).json({ error: 'Field not found.' });
  const { d, error } = readField(req.body);
  if (error) return res.status(400).json({ error });
  // Changing the type would make saved answers meaningless.
  const filled = db.prepare('SELECT COUNT(*) AS n FROM student_field_values WHERE field_id = ?').get(f.id).n;
  if (filled && d.type !== f.type) return res.status(400).json({ error: `${filled} student(s) already have an answer, so the type can't change. Add a new field instead.` });
  if (db.prepare('SELECT 1 FROM student_form_fields WHERE school_id = ? AND lower(label) = lower(?) AND id <> ?').get(req.user.schoolId, d.label, f.id)) {
    return res.status(409).json({ error: 'A field with this name already exists.' });
  }
  db.prepare('UPDATE student_form_fields SET label=?, type=?, options=?, required=?, help=? WHERE id=?')
    .run(d.label, d.type, JSON.stringify(d.options), d.required ? 1 : 0, d.help, f.id);
  res.json(formFields(req.user.schoolId));
});

// Deleting a field deletes the answers saved in it (the page warns how many first).
r.delete('/fields/:id', principalOnly, (req, res) => {
  const f = db.prepare('SELECT * FROM student_form_fields WHERE id = ? AND school_id = ?').get(Number(req.params.id), req.user.schoolId);
  if (!f) return res.status(404).json({ error: 'Field not found.' });
  db.prepare('DELETE FROM student_form_fields WHERE id = ?').run(f.id);
  res.json(formFields(req.user.schoolId));
});

// New order: { ids: [fieldId, …] }
r.put('/order', principalOnly, (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number) : [];
  const own = new Set(formFields(req.user.schoolId).map((f) => f.id));
  if (ids.length !== own.size || ids.some((id) => !own.has(id))) return res.status(400).json({ error: 'Invalid order.' });
  tx(() => ids.forEach((id, i) => db.prepare('UPDATE student_form_fields SET sort_order = ? WHERE id = ?').run(i + 1, id)));
  res.json(formFields(req.user.schoolId));
});

// Hide optional built-in fields: { hidden: ['bloodGroup', …] }
r.put('/hidden', principalOnly, (req, res) => {
  const hidden = [...new Set((Array.isArray(req.body?.hidden) ? req.body.hidden : []).filter((k) => HIDEABLE[k]))];
  db.prepare(`INSERT INTO school_settings (school_id, key, value) VALUES (?, 'student_form_hidden', ?)
              ON CONFLICT (school_id, key) DO UPDATE SET value = excluded.value`).run(req.user.schoolId, JSON.stringify(hidden));
  res.json({ hidden });
});

export default r;
