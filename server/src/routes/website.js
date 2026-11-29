// My Website → Blogs & News and Photo Gallery.
// ERP (perm 'website') at /api/website; public read-only (published items only) at /api/site/:schoolId.
// Images are public website content: stored in UPLOAD_DIR/website and served at /uploads/website/<file>.
import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync, unlinkSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { db, tx } from '../db.js';
import { requirePerm } from '../perms.js';
import { rateLimit } from '../security.js';

const IMG_DIR = resolve(process.env.UPLOAD_DIR || 'uploads', 'website');
mkdirSync(IMG_DIR, { recursive: true });

db.exec(`CREATE TABLE IF NOT EXISTS school_settings (
  school_id TEXT NOT NULL REFERENCES schools(school_id) ON DELETE CASCADE,
  key       TEXT NOT NULL,
  value     TEXT NOT NULL,
  PRIMARY KEY (school_id, key)
);`);
db.exec(`CREATE TABLE IF NOT EXISTS website_posts (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  school_id    TEXT NOT NULL REFERENCES schools(school_id) ON DELETE CASCADE,
  title        TEXT NOT NULL,
  category     TEXT NOT NULL CHECK (category IN ('news','event','blog')),
  summary      TEXT,
  body         TEXT NOT NULL,
  cover        TEXT,                     -- file in UPLOAD_DIR/website
  event_date   TEXT,
  status       TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
  published_on TEXT,
  created_by   INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_posts_school ON website_posts (school_id, status, published_on);
CREATE TABLE IF NOT EXISTS website_albums (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  school_id   TEXT NOT NULL REFERENCES schools(school_id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  description TEXT,
  event_date  TEXT,
  cover_id    INTEGER,
  published   INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS website_photos (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  school_id  TEXT NOT NULL REFERENCES schools(school_id) ON DELETE CASCADE,
  album_id   INTEGER NOT NULL REFERENCES website_albums(id) ON DELETE CASCADE,
  file       TEXT NOT NULL,
  caption    TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_photos_album ON website_photos (album_id, sort_order);`);

const CATS = ['news', 'event', 'blog'];
const MAX_IMG = 2 * 1024 * 1024;
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const pad = (n) => String(n).padStart(2, '0');
const localDate = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const url = (f) => (f ? `/uploads/website/${f}` : null);

/** Data URL → saved file name, or {error}. JPEG / PNG / WebP only (checked by file signature). */
function saveImage(v) {
  const m = /^data:image\/[a-z]+;base64,([A-Za-z0-9+/=]+)$/.exec(String(v || ''));
  if (!m) return { error: 'Choose a JPG, PNG or WebP image.' };
  const buf = Buffer.from(m[1], 'base64');
  if (buf.length > MAX_IMG) return { error: 'Images must be 2 MB or smaller.' };
  let ext = null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) ext = 'jpg';
  else if (buf.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) ext = 'png';
  else if (buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP') ext = 'webp';
  if (!ext) return { error: 'Only JPG, PNG and WebP images are allowed.' };
  const name = `${randomBytes(16).toString('hex')}.${ext}`;
  writeFileSync(join(IMG_DIR, name), buf);
  return { file: name };
}
function removeImage(f) {
  const p = join(IMG_DIR, String(f || ''));
  if (/^[a-f0-9]{32}\.(jpg|png|webp)$/.test(f || '') && existsSync(p)) { try { unlinkSync(p); } catch { /* ignore */ } }
}

const postOut = (p, full = true) => ({ id: p.id, title: p.title, category: p.category, summary: p.summary, ...(full && { body: p.body }),
  cover: url(p.cover), eventDate: p.event_date, status: p.status, publishedOn: p.published_on, author: p.author ?? null, updatedAt: p.updated_at });
const albumOut = (a) => ({ id: a.id, title: a.title, description: a.description, eventDate: a.event_date, published: !!a.published,
  photos: a.photos ?? 0, cover: url(a.cover_file) });
const ALBUM_SQL = `SELECT a.*, (SELECT COUNT(*) FROM website_photos p WHERE p.album_id = a.id) AS photos,
                   COALESCE((SELECT file FROM website_photos p WHERE p.id = a.cover_id AND p.album_id = a.id),
                            (SELECT file FROM website_photos p WHERE p.album_id = a.id ORDER BY sort_order, id LIMIT 1)) AS cover_file
                   FROM website_albums a`;

// ================= Public =================
export const publicSite = Router();
publicSite.use(rateLimit({ windowMs: 60_000, max: 120 }));
const approved = (id) => db.prepare("SELECT school_id FROM schools WHERE school_id = ? AND status = 'approved'").get(String(id || ''));

publicSite.get('/:schoolId/posts', (req, res) => {
  if (!approved(req.params.schoolId)) return res.status(404).json({ error: 'School not found.' });
  const cat = CATS.includes(req.query.category) ? req.query.category : null;
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);
  const rows = db.prepare(`SELECT * FROM website_posts WHERE school_id = ? AND status = 'published' AND published_on <= ? ${cat ? 'AND category = ?' : ''}
                           ORDER BY published_on DESC, id DESC LIMIT ?`).all(...[req.params.schoolId, localDate(), ...(cat ? [cat] : []), limit]);
  res.json(rows.map((p) => postOut(p, false)));
});
publicSite.get('/:schoolId/posts/:id', (req, res) => {
  const p = db.prepare("SELECT * FROM website_posts WHERE id = ? AND school_id = ? AND status = 'published' AND published_on <= ?")
    .get(Number(req.params.id), String(req.params.schoolId), localDate());
  if (!p) return res.status(404).json({ error: 'Post not found.' });
  res.json(postOut(p));
});
publicSite.get('/:schoolId/albums', (req, res) => {
  if (!approved(req.params.schoolId)) return res.status(404).json({ error: 'School not found.' });
  const rows = db.prepare(`${ALBUM_SQL} WHERE a.school_id = ? AND a.published = 1 ORDER BY COALESCE(a.event_date, a.created_at) DESC`).all(req.params.schoolId);
  res.json(rows.filter((a) => a.photos > 0).map(albumOut));
});
publicSite.get('/:schoolId/albums/:id', (req, res) => {
  const a = db.prepare(`${ALBUM_SQL} WHERE a.id = ? AND a.school_id = ? AND a.published = 1`).get(Number(req.params.id), String(req.params.schoolId));
  if (!a) return res.status(404).json({ error: 'Album not found.' });
  const photos = db.prepare('SELECT id, file, caption FROM website_photos WHERE album_id = ? ORDER BY sort_order, id').all(a.id);
  res.json({ ...albumOut(a), items: photos.map((p) => ({ id: p.id, src: url(p.file), caption: p.caption })) });
});

// ================= ERP =================
const r = Router();
r.use(requirePerm('website'));
const sid = (req) => req.user.schoolId;

// ---- posts ----
r.get('/posts', (req, res) => {
  const rows = db.prepare(`SELECT p.*, u.name AS author FROM website_posts p LEFT JOIN users u ON u.id = p.created_by
                           WHERE p.school_id = ? ORDER BY p.status, COALESCE(p.published_on, p.created_at) DESC, p.id DESC LIMIT 500`).all(sid(req));
  res.json(rows.map((p) => postOut(p)));
});

function readPost(b) {
  const d = { title: str(b?.title, 150), category: CATS.includes(b?.category) ? b.category : null, summary: str(b?.summary, 300) || null,
    body: str(b?.body, 20000), eventDate: b?.eventDate || null, status: b?.status === 'published' ? 'published' : 'draft',
    publishedOn: b?.publishedOn || null };
  if (!d.title) return { error: 'Enter a title.' };
  if (!d.category) return { error: 'Choose News, Event or Blog.' };
  if (d.body.length < 10) return { error: 'Write the post (at least a sentence).' };
  if (d.eventDate && !isDate(d.eventDate)) return { error: 'Enter a valid event date.' };
  if (d.publishedOn && !isDate(d.publishedOn)) return { error: 'Enter a valid publish date.' };
  if (d.status === 'published' && !d.publishedOn) d.publishedOn = localDate();
  return { d };
}

r.post('/posts', (req, res) => {
  const { d, error } = readPost(req.body);
  if (error) return res.status(400).json({ error });
  let cover = null;
  if (String(req.body?.cover || "").startsWith("data:")) { const img = saveImage(req.body.cover); if (img.error) return res.status(400).json({ error: img.error }); cover = img.file; }
  const info = db.prepare(`INSERT INTO website_posts (school_id, title, category, summary, body, cover, event_date, status, published_on, created_by)
                           VALUES (?,?,?,?,?,?,?,?,?,?)`).run(sid(req), d.title, d.category, d.summary, d.body, cover, d.eventDate, d.status, d.publishedOn, req.user.uid);
  res.status(201).json(postOut(db.prepare('SELECT * FROM website_posts WHERE id = ?').get(Number(info.lastInsertRowid))));
});

const ownPost = (req) => db.prepare('SELECT * FROM website_posts WHERE id = ? AND school_id = ?').get(Number(req.params.id), sid(req));

// Body may include cover (new data URL) or removeCover: true.
r.put('/posts/:id', (req, res) => {
  const p = ownPost(req);
  if (!p) return res.status(404).json({ error: 'Post not found.' });
  const { d, error } = readPost(req.body);
  if (error) return res.status(400).json({ error });
  let cover = p.cover;
  if (String(req.body?.cover || "").startsWith("data:")) { const img = saveImage(req.body.cover); if (img.error) return res.status(400).json({ error: img.error }); removeImage(p.cover); cover = img.file; }
  else if (req.body?.removeCover) { removeImage(p.cover); cover = null; }
  db.prepare(`UPDATE website_posts SET title=?, category=?, summary=?, body=?, cover=?, event_date=?, status=?, published_on=?, updated_at=datetime('now') WHERE id=?`)
    .run(d.title, d.category, d.summary, d.body, cover, d.eventDate, d.status, d.publishedOn, p.id);
  res.json(postOut(ownPost(req)));
});

r.delete('/posts/:id', (req, res) => {
  const p = ownPost(req);
  if (!p) return res.status(404).json({ error: 'Post not found.' });
  db.prepare('DELETE FROM website_posts WHERE id = ?').run(p.id);
  removeImage(p.cover);
  res.json({ ok: true });
});

// ---- albums & photos ----
r.get('/albums', (req, res) => {
  res.json(db.prepare(`${ALBUM_SQL} WHERE a.school_id = ? ORDER BY COALESCE(a.event_date, a.created_at) DESC`).all(sid(req)).map(albumOut));
});

function readAlbum(b) {
  const d = { title: str(b?.title, 120), description: str(b?.description, 500) || null, eventDate: b?.eventDate || null, published: !!b?.published };
  if (!d.title) return { error: 'Enter the album name.' };
  if (d.eventDate && !isDate(d.eventDate)) return { error: 'Enter a valid date.' };
  return { d };
}
r.post('/albums', (req, res) => {
  const { d, error } = readAlbum(req.body);
  if (error) return res.status(400).json({ error });
  const info = db.prepare('INSERT INTO website_albums (school_id, title, description, event_date, published) VALUES (?,?,?,?,?)')
    .run(sid(req), d.title, d.description, d.eventDate, d.published ? 1 : 0);
  res.status(201).json(albumOut(db.prepare(`${ALBUM_SQL} WHERE a.id = ?`).get(Number(info.lastInsertRowid))));
});

const ownAlbum = (req) => db.prepare(`${ALBUM_SQL} WHERE a.id = ? AND a.school_id = ?`).get(Number(req.params.id), sid(req));

r.get('/albums/:id', (req, res) => {
  const a = ownAlbum(req);
  if (!a) return res.status(404).json({ error: 'Album not found.' });
  const photos = db.prepare('SELECT * FROM website_photos WHERE album_id = ? ORDER BY sort_order, id').all(a.id);
  res.json({ ...albumOut(a), coverId: a.cover_id, items: photos.map((p) => ({ id: p.id, src: url(p.file), caption: p.caption })) });
});

r.put('/albums/:id', (req, res) => {
  const a = ownAlbum(req);
  if (!a) return res.status(404).json({ error: 'Album not found.' });
  const { d, error } = readAlbum(req.body);
  if (error) return res.status(400).json({ error });
  const coverId = req.body?.coverId ? Number(req.body.coverId) : a.cover_id;
  if (coverId && !db.prepare('SELECT 1 FROM website_photos WHERE id = ? AND album_id = ?').get(coverId, a.id)) return res.status(400).json({ error: 'Cover photo not in this album.' });
  db.prepare('UPDATE website_albums SET title=?, description=?, event_date=?, published=?, cover_id=? WHERE id=?')
    .run(d.title, d.description, d.eventDate, d.published ? 1 : 0, coverId || null, a.id);
  res.json(albumOut(ownAlbum(req)));
});

r.delete('/albums/:id', (req, res) => {
  const a = ownAlbum(req);
  if (!a) return res.status(404).json({ error: 'Album not found.' });
  const files = db.prepare('SELECT file FROM website_photos WHERE album_id = ?').all(a.id).map((x) => x.file);
  db.prepare('DELETE FROM website_albums WHERE id = ?').run(a.id);
  files.forEach(removeImage);
  res.json({ ok: true });
});

// Add one photo: { image: dataURL, caption? }  (the page uploads several one after another)
r.post('/albums/:id/photos', (req, res) => {
  const a = ownAlbum(req);
  if (!a) return res.status(404).json({ error: 'Album not found.' });
  if (a.photos >= 300) return res.status(400).json({ error: 'An album can have at most 300 photos.' });
  const img = saveImage(req.body?.image);
  if (img.error) return res.status(400).json({ error: img.error });
  const info = db.prepare('INSERT INTO website_photos (school_id, album_id, file, caption, sort_order) VALUES (?,?,?,?,?)')
    .run(sid(req), a.id, img.file, str(req.body?.caption, 200) || null, a.photos + 1);
  res.status(201).json({ id: Number(info.lastInsertRowid), src: url(img.file), caption: str(req.body?.caption, 200) || null });
});

const ownPhoto = (req) => db.prepare('SELECT * FROM website_photos WHERE id = ? AND school_id = ?').get(Number(req.params.photoId), sid(req));
r.put('/photos/:photoId', (req, res) => {
  const p = ownPhoto(req);
  if (!p) return res.status(404).json({ error: 'Photo not found.' });
  db.prepare('UPDATE website_photos SET caption = ? WHERE id = ?').run(str(req.body?.caption, 200) || null, p.id);
  res.json({ ok: true });
});
r.delete('/photos/:photoId', (req, res) => {
  const p = ownPhoto(req);
  if (!p) return res.status(404).json({ error: 'Photo not found.' });
  tx(() => {
    db.prepare('DELETE FROM website_photos WHERE id = ?').run(p.id);
    db.prepare('UPDATE website_albums SET cover_id = NULL WHERE id = ? AND cover_id = ?').run(p.album_id, p.id);
  });
  removeImage(p.file);
  res.json({ ok: true });
});

// ================= Website Editor: page content =================
// Stored per school in school_settings ('website_content'). Anything not saved falls back to the
// defaults in app/src/config/site.js on the front end.
const FEATURE_ICONS = ['GraduationCap', 'BookOpenText', 'Trophy', 'Users', 'Medal', 'Flask', 'Bus', 'Heart'];
const s = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const list = (v, max, fn) => (Array.isArray(v) ? v.slice(0, max).map(fn).filter(Boolean) : []);

function getContent(schoolId) {
  const row = db.prepare("SELECT value FROM school_settings WHERE school_id = ? AND key = 'website_content'").get(schoolId);
  try { return row ? JSON.parse(row.value) : {}; } catch { return {}; }
}
const contentOut = (c) => {
  const { heroFile, logoFile, ...rest } = c;
  return { ...rest, heroImage: url(heroFile), logo: url(logoFile) };
};

/** Validates editor input. Returns {c} (clean content) or {error}. */
function readContent(b, prev) {
  const c = {
    heroTitle: s(b?.heroTitle, 120), heroSubtitle: s(b?.heroSubtitle, 250),
    // wa.me needs the international number without + or 00: "0092 300…" / "0300…" → "92300…"
    whatsapp: s(b?.whatsapp, 20).replace(/\D/g, '').replace(/^00/, '').replace(/^0(3\d{9})$/, '92$1') || null,
    features: list(b?.features, 3, (f) => (s(f?.title, 60) ? { icon: FEATURE_ICONS.includes(f?.icon) ? f.icon : 'GraduationCap', title: s(f.title, 60), text: s(f?.text, 300) } : null)),
    about: { intro: s(b?.about?.intro, 3000), mission: s(b?.about?.mission, 1000), vision: s(b?.about?.vision, 1000) },
    academics: list(b?.academics, 10, (a) => (s(a?.level, 60) ? { level: s(a.level, 60), classes: s(a?.classes, 60), text: s(a?.text, 1000) } : null)),
    admissions: { status: s(b?.admissions?.status, 60), text: s(b?.admissions?.text, 2000), steps: list(b?.admissions?.steps, 6, (x) => s(x, 80) || null) },
    faq: list(b?.faq, 20, (f) => (s(f?.q, 200) && s(f?.a, 1000) ? { q: s(f.q, 200), a: s(f.a, 1000) } : null)),
    contact: { address: s(b?.contact?.address, 200), phone: s(b?.contact?.phone, 60), email: s(b?.contact?.email, 120), hours: s(b?.contact?.hours, 120),
      mapUrl: s(b?.contact?.mapUrl, 500) || null },
    heroFile: prev.heroFile || null, logoFile: prev.logoFile || null,
  };
  if (!c.heroTitle) return { error: 'Enter the home page title.' };
  if (c.whatsapp && (c.whatsapp.length < 10 || c.whatsapp.length > 15)) return { error: 'WhatsApp number: country code + number, e.g. 923001234567.' };
  if (c.contact.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.contact.email)) return { error: 'Enter a valid contact email.' };
  // Only Google Maps embed links are allowed in the contact-page map frame.
  if (c.contact.mapUrl && !/^https:\/\/(www\.)?google\.com\/maps\/embed\?/.test(c.contact.mapUrl)) return { error: 'Map: paste the "Embed a map" link from Google Maps (starts with https://www.google.com/maps/embed?).' };
  return { c };
}

publicSite.get('/:schoolId/content', (req, res) => {
  const sc = db.prepare("SELECT school_id, name FROM schools WHERE school_id = ? AND status = 'approved'").get(String(req.params.schoolId || ''));
  if (!sc) return res.status(404).json({ error: 'School not found.' });
  res.json({ schoolName: sc.name, ...contentOut(getContent(sc.school_id)) });
});

r.get('/content', (req, res) => {
  const sc = db.prepare('SELECT name FROM schools WHERE school_id = ?').get(sid(req));
  res.json({ schoolName: sc.name, saved: !!db.prepare("SELECT 1 FROM school_settings WHERE school_id = ? AND key = 'website_content'").get(sid(req)),
    icons: FEATURE_ICONS, ...contentOut(getContent(sid(req))) });
});

// Save all text; images: heroImageData / logoData (data URL) to replace, removeHero / removeLogo to clear.
r.put('/content', (req, res) => {
  const prev = getContent(sid(req));
  const { c, error } = readContent(req.body, prev);
  if (error) return res.status(400).json({ error });
  const old = [];
  for (const [field, key, rm] of [['heroImageData', 'heroFile', 'removeHero'], ['logoData', 'logoFile', 'removeLogo']]) {
    if (String(req.body?.[field] || '').startsWith('data:')) {
      const img = saveImage(req.body[field]);
      if (img.error) return res.status(400).json({ error: img.error });
      if (c[key]) old.push(c[key]);
      c[key] = img.file;
    } else if (req.body?.[rm] && c[key]) { old.push(c[key]); c[key] = null; }
  }
  db.prepare(`INSERT INTO school_settings (school_id, key, value) VALUES (?, 'website_content', ?)
              ON CONFLICT (school_id, key) DO UPDATE SET value = excluded.value`).run(sid(req), JSON.stringify(c));
  old.forEach(removeImage);
  const sc = db.prepare('SELECT name FROM schools WHERE school_id = ?').get(sid(req));
  res.json({ schoolName: sc.name, saved: true, icons: FEATURE_ICONS, ...contentOut(c) });
});

// Reset to the sample content (deletes saved text and images).
r.delete('/content', (req, res) => {
  const prev = getContent(sid(req));
  db.prepare("DELETE FROM school_settings WHERE school_id = ? AND key = 'website_content'").run(sid(req));
  [prev.heroFile, prev.logoFile].filter(Boolean).forEach(removeImage);
  res.json({ ok: true });
});

export default r;
