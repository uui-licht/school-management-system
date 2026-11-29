// Creates server/.env for a new installation: a random sign-in secret and a one-time SETUP_CODE.
// Usage (in the server folder): node scripts/setup-env.js
// Then open the app: it shows first-run setup, which asks for the SETUP_CODE written in .env.
import { randomBytes } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';

if (existsSync('.env')) {
  console.log('.env already exists, leaving it unchanged.');
  process.exit(0);
}
writeFileSync('.env', [
  'PORT=4000',
  `JWT_SECRET=${randomBytes(48).toString('base64url')}`,
  '# One-time code asked for on the first-run setup screen (creates the school and the principal login).',
  `SETUP_CODE=${randomBytes(9).toString('base64url')}`,
  '# Optional: pin the school this installation serves (only needed if the database has more than one).',
  '# SCHOOL_ID=S-12345678',
  'DB_FILE=data/school.db',
  'UPLOAD_DIR=uploads',
  'PRIVATE_DIR=private',
  '',
].join('\n'));
console.log('Created .env. Open the app and use the SETUP_CODE from server/.env on the setup screen.');
