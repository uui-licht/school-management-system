// Single-school installation: this server runs the ERP for exactly one school.
// Which school: SCHOOL_ID in .env if set; otherwise the only school in the database.
// With no school yet, the app shows first-run setup (POST /api/setup, protected by SETUP_CODE).
import { db } from './db.js';

export function theSchool() {
  const pinned = (process.env.SCHOOL_ID || '').trim().toUpperCase();
  if (pinned) return db.prepare('SELECT * FROM schools WHERE school_id = ?').get(pinned) || null;
  const rows = db.prepare('SELECT * FROM schools ORDER BY created_at LIMIT 2').all();
  if (rows.length > 1) throw new Error('This database has more than one school. Set SCHOOL_ID in server/.env to the school this installation serves.');
  return rows[0] || null;
}
