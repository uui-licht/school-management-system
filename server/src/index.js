import express from 'express';
import cookieParser from 'cookie-parser';
import { mkdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import './db.js';
import publicRoutes from './routes/public.js';
import studentRoutes from './routes/students.js';
import financeRoutes from './routes/finance.js';
import attendanceRoutes from './routes/attendance.js';
import staffRoutes from './routes/staff.js';
import accessRoutes from './routes/access.js';
import classRoutes from './routes/classes.js';
import examRoutes from './routes/exams.js';
import portalRoutes from './routes/portal.js';
import commRoutes from './routes/comm.js';
import homeworkRoutes from './routes/homework.js';
import expenseRoutes from './routes/expenses.js';
import certificateRoutes from './routes/certificates.js';
import leaveRoutes from './routes/leaves.js';
import messageRoutes from './routes/messages.js';
import documentRoutes from './routes/documents.js';
import myAttendanceRoutes from './routes/myattendance.js';
import staffDocRoutes from './routes/staffdocs.js';
import formBuilderRoutes from './routes/formfields.js';
import applicationRoutes, { publicApply } from './routes/applications.js';
import websiteRoutes, { publicSite } from './routes/website.js';
import syllabusRoutes from './routes/syllabus.js';
import resourceRoutes from './routes/resources.js';
import quizRoutes from './routes/quizzes.js';
import designRoutes from './routes/design.js';

const app = express();
const PORT = Number(process.env.PORT || 4000);
const UPLOADS = resolve(process.env.UPLOAD_DIR || 'uploads');
mkdirSync(UPLOADS, { recursive: true });

app.disable('x-powered-by');
app.set('trust proxy', 'loopback');
app.use(express.json({ limit: '3mb' })); // logo arrives as a ≤2MB data URL
app.use(cookieParser());

// Basic security headers
app.use((req, res, next) => {
  res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin' });
  next();
});

// Block cross-site form posts: state-changing requests must be JSON from our own pages.
app.use('/api', (req, res, next) => {
  // (DELETE has no body; browsers can't send it cross-site without a CORS preflight, which we never allow.)
  if (['POST', 'PUT', 'PATCH'].includes(req.method) && !req.is('application/json')) return res.status(415).json({ error: 'JSON required.' });
  next();
});

app.get('/api/health', (req, res) => res.json({ ok: true }));
app.use('/api', publicRoutes);
app.use('/api/students', studentRoutes);
app.use('/api/finance', financeRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/staff', staffRoutes);
app.use('/api/access', accessRoutes);
app.use('/api/classes', classRoutes);
app.use('/api/exams', examRoutes);
app.use('/api/portal', portalRoutes);
app.use('/api/comm', commRoutes);
app.use('/api/homework', homeworkRoutes);
app.use('/api/expenses', expenseRoutes);
app.use('/api/certificates', certificateRoutes);
app.use('/api/leaves', leaveRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/my-attendance', myAttendanceRoutes);
app.use('/api/staff-documents', staffDocRoutes);
app.use('/api/form-builder', formBuilderRoutes);
app.use('/api/apply', publicApply);
app.use('/api/applications', applicationRoutes);
app.use('/api/website', websiteRoutes);
app.use('/api/site', publicSite);
app.use('/api/syllabus', syllabusRoutes);
app.use('/api/resources', resourceRoutes);
app.use('/api/quizzes', quizRoutes);
app.use('/api/design', designRoutes);
app.use('/uploads', express.static(UPLOADS, { maxAge: '1d', index: false }));

// In production, serve the built front end from ../app/dist
const DIST = resolve('../app/dist');
if (process.env.NODE_ENV === 'production' && existsSync(DIST)) {
  app.use(express.static(DIST, { index: false }));
  app.get(/^(?!\/api|\/uploads).*/, (req, res) => res.sendFile(resolve(DIST, 'index.html')));
}

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));
app.use((err, req, res, _next) => {
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Upload too large (max 2MB logo).' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON.' });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong. Please try again.' });
});

app.listen(PORT, () => console.log(`API listening on http://localhost:${PORT}`));
