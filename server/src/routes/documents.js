// Student documents (Students → Documents): B-Form, birth certificate, previous school records, etc.
// Files are private (children's records): stored outside the web root and served only to signed-in staff
// with the Students permission, of the same school.
import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync, unlinkSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { db } from '../db.js';
import { requirePerm } from '../perms.js';

const r = Router();
r.use(requirePerm('students'));

export const DOC_DIR = resolve(process.env.PRIVATE_DIR || 'private', 'documents');
mkdirSync(DOC_DIR, { recursive: true });

export const DOC_CATEGORIES = {
  bform: 'B-Form / Birth registration', birth: 'Birth certificate', slc: 'Previous school leaving certificate',
  result: 'Previous result card', guardian_cnic: "Guardian's CNIC", medical: 'Medical / vaccination record',
  photo: 'Photograph', other: 'Other',
};
const MAX_BYTES = 2 * 1024 * 1024;
export const FILE_TYPES = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg' };
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** Data URL → {buf, ext}. Checks the real file signature, not just the declared type. */
export function parseFile(v) {
  const m = /^data:([a-z/+-]+);base64,([A-Za-z0-9+/=]+)$/.exec(String(v || ''));
  if (!m) return { error: 'Choose a PDF, JPG or PNG file.' };
  const buf = Buffer.from(m[2], 'base64');
  if (!buf.length) return { error: 'The file is empty.' };
  if (buf.length > MAX_BYTES) return { error: 'Files must be 2 MB or smaller. Scan at a lower resolution or compress the PDF.' };
  let ext = null;
  if (buf.subarray(0, 5).toString('latin1') === '%PDF-') ext = 'pdf';
  else if (buf.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) ext = 'png';
  else if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) ext = 'jpg';
  if (!ext) return { error: 'Only PDF, JPG and PNG files are allowed.' };
  return { buf, ext };
}
export const fileOk = (f) => /^[a-f0-9]{32}\.(pdf|png|jpg)$/.test(f);
export function removeDocFile(f) {
  const p = join(DOC_DIR, f);
  if (fileOk(f) && existsSync(p)) { try { unlinkSync(p); } catch { /* ignore */ } }
}

const out = (d, u) => ({ id: d.id, studentId: d.student_id, category: d.category, title: d.title, fileName: d.file_name, size: d.size,
  type: d.file.split('.').pop(), uploadedBy: d.by_name ?? null, createdAt: d.created_at,
  canDelete: u.role === 'principal' || d.uploaded_by === u.uid });
const SELECT = 'SELECT d.*, u.name AS by_name FROM student_documents d LEFT JOIN users u ON u.id = d.uploaded_by';
const ownStudent = (req, id) => db.prepare('SELECT * FROM students WHERE id = ? AND school_id = ?').get(Number(id), req.user.schoolId);

// Students with how many documents they have and which categories are present (for "missing B-Form" etc.).
r.get('/students', (req, res) => {
  const where = ['s.school_id = ?']; const args = [req.user.schoolId];
  const status = ['active', 'left', 'graduated'].includes(req.query.status) ? req.query.status : 'active';
  where.push('s.status = ?'); args.push(status);
  if (req.query.className) { where.push('s.class_name = ?'); args.push(str(req.query.className, 30)); }
  if (req.query.section) { where.push('s.section = ?'); args.push(str(req.query.section, 5)); }
  const q = str(req.query.q, 60).replace(/[%_]/g, '');
  if (q) { where.push('(s.name LIKE ? OR s.admission_no LIKE ? OR s.father_name LIKE ?)'); args.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  const rows = db.prepare(`SELECT s.id, s.name, s.father_name, s.admission_no, s.class_name, s.section, s.photo_file, s.updated_at,
                                  COUNT(d.id) AS docs, GROUP_CONCAT(DISTINCT d.category) AS cats
                           FROM students s LEFT JOIN student_documents d ON d.student_id = s.id
                           WHERE ${where.join(' AND ')} GROUP BY s.id ORDER BY s.class_name, s.section, s.name LIMIT 1000`).all(...args);
  let items = rows.map((x) => ({ id: x.id, name: x.name, fatherName: x.father_name, admissionNo: x.admission_no, className: x.class_name,
    section: x.section, hasPhoto: !!x.photo_file, photoVersion: x.updated_at, docs: x.docs, categories: x.cats ? x.cats.split(',') : [] }));
  if (DOC_CATEGORIES[req.query.missing]) items = items.filter((x) => !x.categories.includes(req.query.missing));
  res.json(items);
});

r.get('/student/:id', (req, res) => {
  const s = ownStudent(req, req.params.id);
  if (!s) return res.status(404).json({ error: 'Student not found.' });
  res.json(db.prepare(`${SELECT} WHERE d.student_id = ? ORDER BY d.category, d.id DESC`).all(s.id).map((d) => out(d, req.user)));
});

// Upload: { category, title?, fileName, file: dataURL }
r.post('/student/:id', (req, res) => {
  const s = ownStudent(req, req.params.id);
  if (!s) return res.status(404).json({ error: 'Student not found.' });
  const category = DOC_CATEGORIES[req.body?.category] ? req.body.category : null;
  if (!category) return res.status(400).json({ error: 'Choose the document type.' });
  const count = db.prepare('SELECT COUNT(*) AS n FROM student_documents WHERE student_id = ?').get(s.id).n;
  if (count >= 30) return res.status(400).json({ error: 'A student can have at most 30 documents. Delete old ones first.' });
  const f = parseFile(req.body?.file);
  if (f.error) return res.status(400).json({ error: f.error });
  const name = `${randomBytes(16).toString('hex')}.${f.ext}`;
  writeFileSync(join(DOC_DIR, name), f.buf);
  const fileName = (str(req.body?.fileName, 120).replace(/[^\w.\- ()]/g, '_') || `document.${f.ext}`);
  const info = db.prepare(`INSERT INTO student_documents (school_id, student_id, category, title, file, file_name, size, uploaded_by)
                           VALUES (?,?,?,?,?,?,?,?)`).run(req.user.schoolId, s.id, category, str(req.body?.title, 120) || null, name, fileName, f.buf.length, req.user.uid);
  res.status(201).json(out(db.prepare(`${SELECT} WHERE d.id = ?`).get(Number(info.lastInsertRowid)), req.user));
});

const ownDoc = (req) => db.prepare(`${SELECT} WHERE d.id = ? AND d.school_id = ?`).get(Number(req.params.docId), req.user.schoolId);

r.get('/:docId/file', (req, res) => {
  const d = ownDoc(req);
  if (!d || !fileOk(d.file) || !existsSync(join(DOC_DIR, d.file))) return res.status(404).json({ error: 'Document not found.' });
  const ext = d.file.split('.').pop();
  res.set('Content-Type', FILE_TYPES[ext]);
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Cache-Control', 'private, no-store');
  const safe = d.file_name.replace(/"/g, '');
  res.set('Content-Disposition', `${req.query.download ? 'attachment' : 'inline'}; filename="${safe}"`);
  res.sendFile(join(DOC_DIR, d.file));
});

r.delete('/:docId', (req, res) => {
  const d = ownDoc(req);
  if (!d) return res.status(404).json({ error: 'Document not found.' });
  if (req.user.role !== 'principal' && d.uploaded_by !== req.user.uid) return res.status(403).json({ error: 'Only the person who uploaded it (or the principal) can delete it.' });
  db.prepare('DELETE FROM student_documents WHERE id = ?').run(d.id);
  removeDocFile(d.file);
  res.json({ ok: true });
});

export default r;
