// Settings → Design Center: school profile (registration details), logo and theme colours.
// GET /api/design: any signed-in user of the school (ERP and app use it to apply the theme).
// PUT /api/design, PUT /api/design/profile: principal only. GET /api/design/public/:schoolId: website.
import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import { writeFileSync, unlinkSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { db } from '../db.js';
import { currentUser } from '../perms.js';
import { rateLimit } from '../security.js';

const UPLOADS = resolve(process.env.UPLOAD_DIR || 'uploads');
db.exec(`CREATE TABLE IF NOT EXISTS school_settings (
  school_id TEXT NOT NULL REFERENCES schools(school_id) ON DELETE CASCADE,
  key TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY (school_id, key)
);`);

export const DEFAULT_DESIGN = { primary: '#1F4FD6', accent: '#F2B01E', navy: '#0B1B3F' };
const HEX = /^#[0-9a-f]{6}$/i;
const PHONE_RE = /^\+\d{1,4} \d{7,12}$/; // same format as registration: "+92 3001234567"
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

function luminance(hex) {
  const n = parseInt(hex.slice(1), 16);
  const lin = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}
const contrastWhite = (hex) => 1.05 / (luminance(hex) + 0.05);

export function designOf(schoolId) {
  const row = db.prepare("SELECT value FROM school_settings WHERE school_id = ? AND key = 'design'").get(schoolId);
  const sc = db.prepare('SELECT logo_path FROM schools WHERE school_id = ?').get(schoolId);
  let d = {};
  try { d = row ? JSON.parse(row.value) : {}; } catch { /* ignore */ }
  return { ...DEFAULT_DESIGN, ...d, logo: sc?.logo_path ? `/uploads/${sc.logo_path}` : null };
}
const profileOut = (s) => ({ schoolId: s.school_id, name: s.name, subdomain: s.subdomain, contactName: s.contact_name, country: s.country, state: s.state,
  city: s.city, address: s.address, email: s.email, mobile: s.mobile, whatsapp: s.whatsapp });

const r = Router();

r.get('/public/:schoolId', rateLimit({ windowMs: 60_000, max: 120 }), (req, res) => {
  const s = db.prepare("SELECT school_id FROM schools WHERE school_id = ? AND status = 'approved'").get(String(req.params.schoolId || ''));
  if (!s) return res.status(404).json({ error: 'School not found.' });
  res.json(designOf(s.school_id));
});

r.use((req, res, next) => {
  const u = currentUser(req);
  if (!u) return res.status(401).json({ error: 'Not signed in.' });
  req.user = u;
  next();
});
const principalOnly = (req, res, next) => (req.user.role === 'principal' ? next() : res.status(403).json({ error: 'Only the principal can change the school design.' }));

r.get('/', (req, res) => {
  const d = designOf(req.user.schoolId);
  if (req.user.role !== 'principal') return res.json(d);
  const s = db.prepare('SELECT * FROM schools WHERE school_id = ?').get(req.user.schoolId);
  res.json({ ...d, profile: profileOut(s) });
});

// Colours and logo: { primary, accent, navy, logoData? }
r.put('/', principalOnly, (req, res) => {
  const b = req.body || {};
  const d = { primary: str(b.primary, 7), accent: str(b.accent, 7), navy: str(b.navy, 7) };
  for (const [k, v] of Object.entries(d)) if (!HEX.test(v)) return res.status(400).json({ error: `Choose a valid ${k} colour (#RRGGBB).` });
  // White text sits on the main and dark colours (buttons, sidebar, headers): keep them readable.
  if (contrastWhite(d.primary) < 3) return res.status(400).json({ error: 'The main colour is too light: white text on it would be hard to read. Choose a darker shade.' });
  if (contrastWhite(d.navy) < 4.5) return res.status(400).json({ error: 'The dark colour is too light for white text. Choose a darker shade.' });
  const s = db.prepare('SELECT logo_path FROM schools WHERE school_id = ?').get(req.user.schoolId);
  let logoPath = s.logo_path;
  if (String(b.logoData || '').startsWith('data:')) {
    const m = /^data:image\/[a-z]+;base64,([A-Za-z0-9+/=]+)$/.exec(b.logoData);
    const buf = m ? Buffer.from(m[1], 'base64') : Buffer.alloc(0);
    let ext = null;
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) ext = 'jpg';
    else if (buf.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) ext = 'png';
    if (!ext) return res.status(400).json({ error: 'The logo must be a PNG or JPG image.' });
    if (buf.length > 2 * 1024 * 1024) return res.status(400).json({ error: 'The logo must be 2 MB or smaller.' });
    logoPath = `${req.user.schoolId}-${randomBytes(6).toString('hex')}.${ext}`;
    writeFileSync(join(UPLOADS, logoPath), buf);
    db.prepare('UPDATE schools SET logo_path = ? WHERE school_id = ?').run(logoPath, req.user.schoolId);
    const old = s.logo_path && join(UPLOADS, s.logo_path);
    if (old && /^[\w-]+\.(png|jpg)$/.test(s.logo_path) && existsSync(old)) { try { unlinkSync(old); } catch { /* ignore */ } }
  }
  db.prepare(`INSERT INTO school_settings (school_id, key, value) VALUES (?, 'design', ?)
              ON CONFLICT (school_id, key) DO UPDATE SET value = excluded.value`).run(req.user.schoolId, JSON.stringify(d));
  res.json(designOf(req.user.schoolId));
});

// School profile: the registration details (School ID and web address can't change).
r.put('/profile', principalOnly, (req, res) => {
  const b = req.body || {};
  const p = { name: str(b.name, 120), contactName: str(b.contactName, 120), country: str(b.country, 80), state: str(b.state, 80), city: str(b.city, 80),
    address: str(b.address, 300), email: str(b.email, 160).toLowerCase(), mobile: str(b.mobile, 20), whatsapp: str(b.whatsapp, 20) };
  const e = {};
  for (const k of ['name', 'contactName', 'country', 'state', 'city', 'address']) if (!p[k]) e[k] = 'Required.';
  if (!EMAIL_RE.test(p.email)) e.email = 'Enter a valid email.';
  if (!PHONE_RE.test(p.mobile)) e.mobile = 'Enter a valid number.';
  if (!PHONE_RE.test(p.whatsapp)) e.whatsapp = 'Enter a valid number.';
  if (Object.keys(e).length) return res.status(400).json({ error: 'Please fix the highlighted fields.', fields: e });
  db.prepare('UPDATE schools SET name=?, contact_name=?, country=?, state=?, city=?, address=?, email=?, mobile=?, whatsapp=? WHERE school_id=?')
    .run(p.name, p.contactName, p.country, p.state, p.city, p.address, p.email, p.mobile, p.whatsapp, req.user.schoolId);
  res.json(profileOut(db.prepare('SELECT * FROM schools WHERE school_id = ?').get(req.user.schoolId)));
});

export default r;
