// Client for the school API (server/). Session lives in an httpOnly cookie;
// localStorage only caches display names so the UI can render instantly.

export async function call(method, url, body) {
  let res;
  try {
    res = await fetch(url, {
      method,
      credentials: 'same-origin',
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    return { ok: false, status: 0, data: { error: 'Cannot reach the server. Check your connection.' } };
  }
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

const CACHE = 'session';
function cacheSession(d) {
  try {
    localStorage.setItem(CACHE, JSON.stringify({
      schoolId: d.school.schoolId, schoolName: d.school.schoolName, subdomain: d.school.subdomain,
      name: d.user.name, role: d.user.role, permissions: d.user.permissions || [],
    }));
  } catch { /* ignore */ }
}
export function getSession() {
  try { return JSON.parse(localStorage.getItem(CACHE)); } catch { return null; }
}

export async function changePassword(current, next) {
  return call('POST', '/api/auth/password', { current, next });
}

// ---- staff logins & access (principal) ----
export const accessApi = {
  permissions: () => call('GET', '/api/access/permissions'),
  users: (type) => call('GET', `/api/access/users${type ? `?type=${type}` : ''}`),
  create: (body) => call('POST', '/api/access/users', body),
  update: (id, body) => call('PUT', `/api/access/users/${id}`, body),
  // student & parent logins
  students: (f = {}) => call('GET', `/api/access/students?${new URLSearchParams(Object.entries(f).filter(([, v]) => v))}`),
  createStudents: (studentIds) => call('POST', '/api/access/students', { studentIds }),
  parents: () => call('GET', '/api/access/parents'),
  createParent: (phone) => call('POST', '/api/access/parents', { phone }),
  resetPortal: (id) => call('POST', `/api/access/users/${id}/reset`, {}),
};

// ---- student/parent app ----
export const portalApi = {
  me: () => call('GET', '/api/portal/me'),
  home: (sid) => call('GET', `/api/portal/${sid}/home`),
  fees: (sid) => call('GET', `/api/portal/${sid}/fees`),
  attendance: (sid, month) => call('GET', `/api/portal/${sid}/attendance${month ? `?month=${month}` : ''}`),
  timetable: (sid) => call('GET', `/api/portal/${sid}/timetable`),
  teachers: (sid) => call('GET', `/api/portal/${sid}/teachers`),
  results: (sid) => call('GET', `/api/portal/${sid}/results`),
  photoUrl: (k) => (k?.hasPhoto ? `/api/portal/${k.id}/photo?v=${encodeURIComponent(k.photoVersion || '')}` : null),
  notices: () => call('GET', '/api/portal/notices'),
  readNotice: (id) => call('POST', `/api/portal/notices/${id}/read`, {}),
  tasks: (sid, type) => call('GET', `/api/portal/${sid}/tasks${type ? `?type=${type}` : ''}`),
  markDone: (sid, taskId, done) => call('POST', `/api/portal/${sid}/tasks/${taskId}/done`, { done }),
  complaints: (sid) => call('GET', `/api/portal/${sid}/complaints`),
  addComplaint: (sid, d) => call('POST', `/api/portal/${sid}/complaints`, d),
  leaves: (sid) => call('GET', `/api/portal/${sid}/leaves`),
  resources: (sid) => call('GET', `/api/portal/${sid}/resources`),
  quizzes: (sid) => call('GET', `/api/portal/${sid}/quizzes`),
  quiz: (sid, id) => call('GET', `/api/portal/${sid}/quizzes/${id}`),
  quizStart: (sid, id) => call('POST', `/api/portal/${sid}/quizzes/${id}/start`, {}),
  quizAnswers: (sid, id, answers) => call('PUT', `/api/portal/${sid}/quizzes/${id}/answers`, { answers }),
  quizSubmit: (sid, id, answers) => call('POST', `/api/portal/${sid}/quizzes/${id}/submit`, { answers }),
  idcard: (sid) => call('GET', `/api/portal/${sid}/idcard`),
  msgUnread: () => call('GET', '/api/portal/messages/unread'),
  msgContacts: (sid) => call('GET', `/api/portal/${sid}/messages/contacts`),
  threads: (sid) => call('GET', `/api/portal/${sid}/messages`),
  startThread: (sid, d) => call('POST', `/api/portal/${sid}/messages`, d),
  thread: (sid, id) => call('GET', `/api/portal/${sid}/messages/${id}`),
  reply: (sid, id, body) => call('POST', `/api/portal/${sid}/messages/${id}`, { body }),
  applyLeave: (sid, d) => call('POST', `/api/portal/${sid}/leaves`, d),
  cancelLeave: (sid, id) => call('POST', `/api/portal/${sid}/leaves/${id}/cancel`, {}),
};

/** School by ID, or null if not found. Throws on network/server errors. */
export async function findSchool(schoolId) {
  const r = await call('GET', `/api/schools/${encodeURIComponent(schoolId)}`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(r.data.error || 'Request failed.');
  return r.data;
}

export async function registerSchool(payload) {
  const r = await call('POST', '/api/schools', payload);
  if (r.ok) return { ok: true, school: r.data };
  return { ok: false, error: r.data.error, fields: r.data.fields || {} };
}

/** The school this installation serves ({setupNeeded, school}). */
export const getSchool = () => call('GET', '/api/school');

export async function signIn(email, password) {
  const r = await call('POST', '/api/auth/login', { email, password });
  if (!r.ok) return { ok: false, error: r.data.error, setupNeeded: !!r.data.setupNeeded };
  cacheSession(r.data);
  return { ok: true, role: r.data.user.role };
}

/** Verifies the cookie with the server; refreshes the cache. */
export async function fetchMe() {
  const r = await call('GET', '/api/auth/me');
  if (!r.ok) { try { localStorage.removeItem(CACHE); } catch { /* ignore */ } return null; }
  cacheSession(r.data);
  return r.data;
}

export async function signOut() {
  try { localStorage.removeItem(CACHE); } catch { /* ignore */ }
  await call('POST', '/api/auth/logout', {});
}

// ---- notices & complaints (ERP) ----
export const commApi = {
  notices: () => call('GET', '/api/comm/notices'),
  create: (d) => call('POST', '/api/comm/notices', d),
  update: (id, d) => call('PUT', `/api/comm/notices/${id}`, d),
  remove: (id) => call('DELETE', `/api/comm/notices/${id}`),
  myNotices: () => call('GET', '/api/comm/my-notices'),
  complaints: (status) => call('GET', `/api/comm/complaints${status ? `?status=${status}` : ''}`),
  updateComplaint: (id, d) => call('PUT', `/api/comm/complaints/${id}`, d),
  summary: () => call('GET', '/api/comm/summary'),
};

export const NOTICE_CATEGORIES = {
  notice: { label: 'Notice', tone: 'bg-brand/10 text-brand' },
  event: { label: 'Event', tone: 'bg-[#E3E6FD] text-[#4F5BD5]' },
  holiday: { label: 'Holiday', tone: 'bg-[#DFF5E6] text-kpi-green' },
  exam: { label: 'Exam', tone: 'bg-[#FFF3D6] text-[#B7791F]' },
  fee: { label: 'Fee', tone: 'bg-[#FDE2E4] text-kpi-red' },
};
export const COMPLAINT_CATEGORIES = { academic: 'Academic', fees: 'Fees', transport: 'Transport', behaviour: 'Behaviour', facilities: 'Facilities', other: 'Other' };

// ---- homework, classwork & assignments (ERP) ----
export const homeworkApi = {
  options: () => call('GET', '/api/homework/options'),
  list: (f = {}) => call('GET', `/api/homework?${new URLSearchParams(Object.entries(f).filter(([, v]) => v))}`),
  get: (id) => call('GET', `/api/homework/${id}`),
  create: (d) => call('POST', '/api/homework', d),
  update: (id, d) => call('PUT', `/api/homework/${id}`, d),
  remove: (id) => call('DELETE', `/api/homework/${id}`),
  check: (id, records) => call('PUT', `/api/homework/${id}/check`, { records }),
};
export const TASK_TYPES = {
  homework: { label: 'Homework', tone: 'bg-[#E3E6FD] text-[#4F5BD5]', color: '#7E4FE0' },
  classwork: { label: 'Classwork', tone: 'bg-[#CCFBF1] text-[#0F766E]', color: '#21B3A8' },
  assignment: { label: 'Assignment', tone: 'bg-brand/10 text-brand', color: '#2F7FEA' },
};


// ---- expenses ----
export const expensesApi = {
  list: (f = {}) => call('GET', `/api/expenses?${new URLSearchParams(Object.entries(f).filter(([, v]) => v))}`),
  create: (d) => call('POST', '/api/expenses', d),
  update: (id, d) => call('PUT', `/api/expenses/${id}`, d),
  remove: (id) => call('DELETE', `/api/expenses/${id}`),
  summary: (month) => call('GET', `/api/expenses/summary${month ? `?month=${month}` : ''}`),
  recurring: (month) => call('GET', `/api/expenses/recurring${month ? `?month=${month}` : ''}`),
  addRecurring: (d) => call('POST', '/api/expenses/recurring', d),
  updateRecurring: (id, d) => call('PUT', `/api/expenses/recurring/${id}`, d),
  removeRecurring: (id) => call('DELETE', `/api/expenses/recurring/${id}`),
  record: (month, ids) => call('POST', '/api/expenses/recurring/record', { month, ids }),
};
// Same keys as server/src/routes/expenses.js CATEGORIES.
export const EXPENSE_CATEGORIES = {
  utilities: { label: 'Utilities', color: '#F59E0B' }, rent: { label: 'Rent', color: '#7E4FE0' },
  maintenance: { label: 'Repairs & maintenance', color: '#EF4444' }, stationery: { label: 'Stationery & printing', color: '#2F7FEA' },
  transport: { label: 'Transport & fuel', color: '#21B3A8' }, internet: { label: 'Internet & phone', color: '#4F5BD5' },
  cleaning: { label: 'Cleaning & supplies', color: '#10B981' }, events: { label: 'Events & functions', color: '#EC4899' },
  furniture: { label: 'Furniture & equipment', color: '#8B5CF6' }, food: { label: 'Tea & refreshments', color: '#F97316' },
  other: { label: 'Other', color: '#64748B' },
};
export const PAY_METHODS = { cash: 'Cash', bank: 'Bank', online: 'Online' };

// ---- certificates ----
export const certificatesApi = {
  list: (f = {}) => call('GET', `/api/certificates?${new URLSearchParams(Object.entries(f).filter(([, v]) => v))}`),
  people: (f = {}) => call('GET', `/api/certificates/people?${new URLSearchParams(Object.entries(f).filter(([, v]) => v))}`),
  check: (who, id, type) => call('GET', `/api/certificates/check?${new URLSearchParams({ who, id, type })}`),
  exams: () => call('GET', '/api/certificates/exams'),
  suggest: (f) => call('GET', `/api/certificates/suggest?${new URLSearchParams(Object.entries(f).filter(([, v]) => v))}`),
  issue: (d) => call('POST', '/api/certificates', d),
  print: (ids) => call('GET', `/api/certificates/print?ids=${ids.join(',')}`),
  cancel: (id, reason) => call('POST', `/api/certificates/${id}/cancel`, { reason }),
};
// Mirrors server/src/routes/certificates.js TYPES (menu id = cert_<key>).
export const CERT_TYPES = {
  slc: { kind: 'doc', who: 'student', label: 'School Leaving Certificate' },
  character: { kind: 'doc', who: 'student', label: 'Character Certificate' },
  provisional: { kind: 'doc', who: 'student', label: 'Provisional Certificate' },
  bonafide: { kind: 'doc', who: 'student', label: 'Bonafide Student Certificate' },
  experience: { kind: 'doc', who: 'staff', label: 'Experience Certificate' },
  merit: { kind: 'award', who: 'student', label: 'Certificate of Merit & Excellence', suggest: 'exam' },
  high_achiever: { kind: 'award', who: 'student', label: 'High Achiever Award', suggest: 'exam' },
  student_of_month: { kind: 'award', who: 'student', label: 'Student of the Month' },
  full_attendance: { kind: 'award', who: 'student', label: '100% Attendance Award', suggest: 'attendance' },
  punctuality: { kind: 'award', who: 'student', label: 'Punctuality Award', suggest: 'attendance' },
  sports: { kind: 'award', who: 'student', label: 'Sports Certificate' },
  cocurricular: { kind: 'award', who: 'student', label: 'Co-Curricular Certificate' },
  appreciation: { kind: 'award', who: 'student', label: 'Certificate of Appreciation' },
  teacher_of_month: { kind: 'award', who: 'staff', label: 'Teacher of the Month' },
  staff_appreciation: { kind: 'award', who: 'staff', label: 'Staff Appreciation Certificate' },
};
export const CONDUCT = ['Excellent', 'Very Good', 'Good', 'Satisfactory'];

// ---- student leave requests (ERP) ----
export const leavesApi = {
  list: (f = {}) => call('GET', `/api/leaves?${new URLSearchParams(Object.entries(f).filter(([, v]) => v))}`),
  review: (id, status, note) => call('PUT', `/api/leaves/${id}`, { status, note }),
};
export const LEAVE_TYPES = { sick: 'Sick', family: 'Family / urgent work', travel: 'Travel', other: 'Other' };
export const LEAVE_STATUS = {
  pending: ['Pending', 'bg-[#FFF3D6] text-[#B7791F]'], approved: ['Approved', 'bg-[#DFF5E6] text-kpi-green'],
  rejected: ['Rejected', 'bg-[#FDE2E4] text-kpi-red'], cancelled: ['Withdrawn', 'bg-slate-100 text-slate-500'],
};

// ---- messages (ERP) ----
export const messagesApi = {
  list: () => call('GET', '/api/messages'),
  unread: () => call('GET', '/api/messages/unread'),
  recipients: (q) => call('GET', `/api/messages/recipients?q=${encodeURIComponent(q || '')}`),
  start: (d) => call('POST', '/api/messages', d),
  get: (id) => call('GET', `/api/messages/${id}`),
  reply: (id, body) => call('POST', `/api/messages/${id}`, { body }),
};

// ---- staff self check-in (staff home) ----
export const myAttendanceApi = {
  get: () => call('GET', '/api/my-attendance'),
  checkIn: () => call('POST', '/api/my-attendance/check-in', {}),
  checkOut: () => call('POST', '/api/my-attendance/check-out', {}),
};
