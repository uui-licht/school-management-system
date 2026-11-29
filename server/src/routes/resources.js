// Study resources (Academics → Study Resources; app Tools → Resources): files and links a teacher shares
// with one class & subject, optionally tied to a syllabus topic. Same access rule as homework:
// "academics" = any class; teachers with "homework" = the class-subjects they teach or their own class.
// Files are private: stored in PRIVATE_DIR/resources and served only to staff or that class's students/parents.
import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync, unlinkSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { db } from '../db.js';
import { requirePerm, can } from '../perms.js';
import { parseFile, FILE_TYPES } from './documents.js';

const DIR = resolve(process.env.PRIVATE_DIR || 'private', 'resources');
mkdirSync(DIR, { recursive: true });

db.exec(`CREATE TABLE IF NOT EXISTS study_resources (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  school_id   TEXT NOT NULL REFERENCES schools(school_id) ON DELETE CASCADE,
  class_id    INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  subject_id  INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  topic_id    INTEGER REFERENCES syllabus_topics(id) ON DELETE SET NULL,
  title       TEXT NOT NULL,
  description TEXT,
  kind        TEXT NOT NULL CHECK (kind IN ('file','link')),
  file        TEXT,
  file_name   TEXT,
  size        INTEGER,
  url         TEXT,
  created_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_resources_class ON study_resources (class_id, subject_id);`);

const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const label = (c) => (c.section ? `${c.class_name} – ${c.section}` : c.class_name);
const fileOk = (f) => /^[a-f0-9]{32}\.(pdf|png|jpg)$/.test(f || '');
const removeFile = (f) => { const p = join(DIR, String(f || '')); if (fileOk(f) && existsSync(p)) { try { unlinkSync(p); } catch { /* ignore */ } } };

/** Link type for the icon: youtube / drive / web. */
const linkKind = (u) => (/youtube\.com|youtu\.be/i.test(u) ? 'youtube' : /drive\.google\.com|docs\.google\.com/i.test(u) ? 'drive' : 'web');
export const resourceOut = (x) => ({ id: x.id, classId: x.class_id, subjectId: x.subject_id, subject: x.subject ?? null, classLabel: x.class_name ? label(x) : null,
  topicId: x.topic_id, topic: x.topic ?? null, title: x.title, description: x.description, kind: x.kind,
  linkType: x.kind === 'link' ? linkKind(x.url) : null, url: x.kind === 'link' ? x.url : null,
  fileName: x.file_name, size: x.size, type: x.file ? x.file.split('.').pop() : null, by: x.by_name ?? null, createdAt: x.created_at });
export const RES_SQL = `SELECT r.*, s.name AS subject, c.class_name, c.section, t.title AS topic, u.name AS by_name
                        FROM study_resources r JOIN subjects s ON s.id = r.subject_id JOIN classes c ON c.id = r.class_id
                        LEFT JOIN syllabus_topics t ON t.id = r.topic_id LEFT JOIN users u ON u.id = r.created_by`;

/** Streams a resource file (used by the ERP and by the portal after their own access checks). */
export function sendResourceFile(res, x, download) {
  if (x.kind !== 'file' || !fileOk(x.file) || !existsSync(join(DIR, x.file))) return res.status(404).json({ error: 'File not found.' });
  res.set('Content-Type', FILE_TYPES[x.file.split('.').pop()]);
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Cache-Control', 'private, no-store');
  res.set('Content-Disposition', `${download ? 'attachment' : 'inline'}; filename="${String(x.file_name || 'file').replace(/"/g, '')}"`);
  return res.sendFile(join(DIR, x.file));
}

// ================= ERP =================
const r = Router();
r.use(requirePerm('homework'));
const sid = (req) => req.user.schoolId;

function pairs(req) {
  const rows = db.prepare(`SELECT c.id AS class_id, c.class_name, c.section, c.class_teacher_id, s.id AS subject_id, s.name AS subject, cs.teacher_id
                           FROM class_subjects cs JOIN classes c ON c.id = cs.class_id JOIN subjects s ON s.id = cs.subject_id
                           WHERE cs.school_id = ? ORDER BY c.class_name, c.section, s.name`).all(sid(req));
  return can(req.user, 'academics') ? rows : rows.filter((x) => req.user.staffId && (x.teacher_id === req.user.staffId || x.class_teacher_id === req.user.staffId));
}
const pairOk = (req, classId, subjectId) => pairs(req).some((p) => p.class_id === Number(classId) && p.subject_id === Number(subjectId));

r.get('/options', (req, res) => {
  const ps = pairs(req);
  const topics = ps.length ? db.prepare(`SELECT id, class_id, subject_id, unit, title FROM syllabus_topics WHERE school_id = ? ORDER BY sort_order, id`).all(sid(req)) : [];
  res.json(ps.map((p) => ({ classId: p.class_id, classLabel: label(p), subjectId: p.subject_id, subject: p.subject,
    topics: topics.filter((t) => t.class_id === p.class_id && t.subject_id === p.subject_id).map((t) => ({ id: t.id, title: t.unit ? `${t.unit} — ${t.title}` : t.title })) })));
});

r.get('/', (req, res) => {
  const ps = pairs(req);
  if (!ps.length) return res.json([]);
  const where = ['r.school_id = ?']; const args = [sid(req)];
  if (req.query.classId) { where.push('r.class_id = ?'); args.push(Number(req.query.classId)); }
  if (req.query.subjectId) { where.push('r.subject_id = ?'); args.push(Number(req.query.subjectId)); }
  const rows = db.prepare(`${RES_SQL} WHERE ${where.join(' AND ')} ORDER BY r.id DESC LIMIT 500`).all(...args)
    .filter((x) => ps.some((p) => p.class_id === x.class_id && p.subject_id === x.subject_id));
  res.json(rows.map((x) => ({ ...resourceOut(x), canDelete: req.user.role === 'principal' || can(req.user, 'academics') || x.created_by === req.user.uid })));
});

// Add: { classId, subjectId, topicId?, title, description?, kind: 'file'|'link', url? | file (dataURL) + fileName }
r.post('/', (req, res) => {
  const b = req.body || {};
  if (!pairOk(req, b.classId, b.subjectId)) return res.status(403).json({ error: 'You can only share resources with classes and subjects you teach.' });
  const title = str(b.title, 150);
  if (!title) return res.status(400).json({ error: 'Enter a title.' });
  let topicId = b.topicId ? Number(b.topicId) : null;
  if (topicId && !db.prepare('SELECT 1 FROM syllabus_topics WHERE id = ? AND class_id = ? AND subject_id = ?').get(topicId, Number(b.classId), Number(b.subjectId))) topicId = null;
  const count = db.prepare('SELECT COUNT(*) AS n FROM study_resources WHERE class_id = ? AND subject_id = ?').get(Number(b.classId), Number(b.subjectId)).n;
  if (count >= 300) return res.status(400).json({ error: 'At most 300 resources per class and subject. Delete old ones first.' });
  let file = null; let fileName = null; let size = null; let url = null;
  if (b.kind === 'link') {
    url = str(b.url, 1000);
    try { const u = new URL(url); if (!['http:', 'https:'].includes(u.protocol)) throw new Error(); } catch { return res.status(400).json({ error: 'Enter a full web link starting with https://' }); }
  } else if (b.kind === 'file') {
    const f = parseFile(b.file);
    if (f.error) return res.status(400).json({ error: f.error });
    file = `${randomBytes(16).toString('hex')}.${f.ext}`;
    writeFileSync(join(DIR, file), f.buf);
    fileName = str(b.fileName, 120).replace(/[^\w.\- ()]/g, '_') || `resource.${f.ext}`;
    size = f.buf.length;
  } else return res.status(400).json({ error: 'Choose a file or a link.' });
  const info = db.prepare(`INSERT INTO study_resources (school_id, class_id, subject_id, topic_id, title, description, kind, file, file_name, size, url, created_by)
                           VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`).run(sid(req), Number(b.classId), Number(b.subjectId), topicId, title, str(b.description, 500) || null,
    b.kind, file, fileName, size, url, req.user.uid);
  res.status(201).json(resourceOut(db.prepare(`${RES_SQL} WHERE r.id = ?`).get(Number(info.lastInsertRowid))));
});

const own = (req) => {
  const x = db.prepare(`${RES_SQL} WHERE r.id = ? AND r.school_id = ?`).get(Number(req.params.id), sid(req));
  return x && pairOk(req, x.class_id, x.subject_id) ? x : null;
};
r.get('/:id/file', (req, res) => {
  const x = own(req);
  if (!x) return res.status(404).json({ error: 'Not found.' });
  return sendResourceFile(res, x, !!req.query.download);
});
r.delete('/:id', (req, res) => {
  const x = own(req);
  if (!x) return res.status(404).json({ error: 'Not found.' });
  if (!(req.user.role === 'principal' || can(req.user, 'academics') || x.created_by === req.user.uid)) return res.status(403).json({ error: 'Only the person who shared it (or academics staff) can delete it.' });
  db.prepare('DELETE FROM study_resources WHERE id = ?').run(x.id);
  removeFile(x.file);
  res.json({ ok: true });
});

export default r;
