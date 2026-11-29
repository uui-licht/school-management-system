// Staff documents (HR & Payroll → Staff Documents): CNIC, CV, degrees, experience letters, contract…
// Private files, same storage and checks as student documents; needs the HR permission.
import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import { writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { db } from '../db.js';
import { requirePerm } from '../perms.js';
import { DOC_DIR, parseFile, fileOk, removeDocFile, FILE_TYPES } from './documents.js';

db.exec(`CREATE TABLE IF NOT EXISTS staff_documents (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  school_id   TEXT NOT NULL REFERENCES schools(school_id) ON DELETE CASCADE,
  staff_id    INTEGER NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  category    TEXT NOT NULL,
  title       TEXT,
  file        TEXT NOT NULL,
  file_name   TEXT NOT NULL,
  size        INTEGER NOT NULL,
  expires_on  TEXT,
  uploaded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_staff_documents ON staff_documents (staff_id);`);

const r = Router();
r.use(requirePerm('hr'));

export const STAFF_DOC_CATEGORIES = {
  cnic: 'CNIC', cv: 'CV / resume', education: 'Degree / educational certificate', experience: 'Experience letter',
  contract: 'Appointment letter / contract', police: 'Police character certificate', medical: 'Medical certificate',
  photo: 'Photograph', other: 'Other',
};
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const pad = (n) => String(n).padStart(2, '0');
const localDate = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

const out = (d, u) => ({ id: d.id, staffId: d.staff_id, category: d.category, title: d.title, fileName: d.file_name, size: d.size,
  type: d.file.split('.').pop(), expiresOn: d.expires_on, expired: !!d.expires_on && d.expires_on < localDate(),
  uploadedBy: d.by_name ?? null, createdAt: d.created_at, canDelete: u.role === 'principal' || d.uploaded_by === u.uid });
const SELECT = 'SELECT d.*, u.name AS by_name FROM staff_documents d LEFT JOIN users u ON u.id = d.uploaded_by';
const ownStaff = (req, id) => db.prepare('SELECT * FROM staff WHERE id = ? AND school_id = ?').get(Number(id), req.user.schoolId);

r.get('/staff', (req, res) => {
  const where = ['s.school_id = ?']; const args = [req.user.schoolId];
  const status = ['active', 'left'].includes(req.query.status) ? req.query.status : 'active';
  where.push('s.status = ?'); args.push(status);
  if (['teacher', 'other'].includes(req.query.type)) { where.push('s.type = ?'); args.push(req.query.type); }
  const q = str(req.query.q, 60).replace(/[%_]/g, '');
  if (q) { where.push('(s.name LIKE ? OR s.staff_no LIKE ? OR s.designation LIKE ?)'); args.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  const rows = db.prepare(`SELECT s.id, s.name, s.staff_no, s.designation, s.type, COUNT(d.id) AS docs, GROUP_CONCAT(DISTINCT d.category) AS cats,
                                  SUM(CASE WHEN d.expires_on IS NOT NULL AND d.expires_on < ? THEN 1 ELSE 0 END) AS expired
                           FROM staff s LEFT JOIN staff_documents d ON d.staff_id = s.id
                           WHERE ${where.join(' AND ')} GROUP BY s.id ORDER BY s.type DESC, s.name LIMIT 1000`).all(localDate(), ...args);
  let items = rows.map((x) => ({ id: x.id, name: x.name, staffNo: x.staff_no, designation: x.designation, type: x.type, docs: x.docs,
    expired: x.expired || 0, categories: x.cats ? x.cats.split(',') : [] }));
  if (STAFF_DOC_CATEGORIES[req.query.missing]) items = items.filter((x) => !x.categories.includes(req.query.missing));
  if (req.query.expired === '1') items = items.filter((x) => x.expired > 0);
  res.json(items);
});

r.get('/staff/:id', (req, res) => {
  const s = ownStaff(req, req.params.id);
  if (!s) return res.status(404).json({ error: 'Staff member not found.' });
  res.json(db.prepare(`${SELECT} WHERE d.staff_id = ? ORDER BY d.category, d.id DESC`).all(s.id).map((d) => out(d, req.user)));
});

// Upload: { category, title?, expiresOn?, fileName, file: dataURL }
r.post('/staff/:id', (req, res) => {
  const s = ownStaff(req, req.params.id);
  if (!s) return res.status(404).json({ error: 'Staff member not found.' });
  const category = STAFF_DOC_CATEGORIES[req.body?.category] ? req.body.category : null;
  if (!category) return res.status(400).json({ error: 'Choose the document type.' });
  const expiresOn = req.body?.expiresOn || null;
  if (expiresOn && !isDate(expiresOn)) return res.status(400).json({ error: 'Enter a valid expiry date.' });
  const count = db.prepare('SELECT COUNT(*) AS n FROM staff_documents WHERE staff_id = ?').get(s.id).n;
  if (count >= 40) return res.status(400).json({ error: 'A staff member can have at most 40 documents. Delete old ones first.' });
  const f = parseFile(req.body?.file);
  if (f.error) return res.status(400).json({ error: f.error });
  const name = `${randomBytes(16).toString('hex')}.${f.ext}`;
  writeFileSync(join(DOC_DIR, name), f.buf);
  const fileName = str(req.body?.fileName, 120).replace(/[^\w.\- ()]/g, '_') || `document.${f.ext}`;
  const info = db.prepare(`INSERT INTO staff_documents (school_id, staff_id, category, title, file, file_name, size, expires_on, uploaded_by)
                           VALUES (?,?,?,?,?,?,?,?,?)`).run(req.user.schoolId, s.id, category, str(req.body?.title, 120) || null, name, fileName, f.buf.length, expiresOn, req.user.uid);
  res.status(201).json(out(db.prepare(`${SELECT} WHERE d.id = ?`).get(Number(info.lastInsertRowid)), req.user));
});

const ownDoc = (req) => db.prepare(`${SELECT} WHERE d.id = ? AND d.school_id = ?`).get(Number(req.params.docId), req.user.schoolId);

r.get('/:docId/file', (req, res) => {
  const d = ownDoc(req);
  if (!d || !fileOk(d.file) || !existsSync(join(DOC_DIR, d.file))) return res.status(404).json({ error: 'Document not found.' });
  res.set('Content-Type', FILE_TYPES[d.file.split('.').pop()]);
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Cache-Control', 'private, no-store');
  res.set('Content-Disposition', `${req.query.download ? 'attachment' : 'inline'}; filename="${d.file_name.replace(/"/g, '')}"`);
  res.sendFile(join(DOC_DIR, d.file));
});

r.delete('/:docId', (req, res) => {
  const d = ownDoc(req);
  if (!d) return res.status(404).json({ error: 'Document not found.' });
  if (req.user.role !== 'principal' && d.uploaded_by !== req.user.uid) return res.status(403).json({ error: 'Only the person who uploaded it (or the principal) can delete it.' });
  db.prepare('DELETE FROM staff_documents WHERE id = ?').run(d.id);
  removeDocFile(d.file);
  res.json({ ok: true });
});

export default r;
